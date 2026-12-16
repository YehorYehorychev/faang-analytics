import { DemoReader, EntityMode, entityIdFromHandle } from "cs2parser/browser";
import { healthLoss } from "./health.ts";
import { consumeDemo } from "./archive.ts";
import {
  fingerprint,
  type Economy,
  type Verification,
  type Replay,
  type Round,
  type Marker,
  type Point,
  type Frame,
} from "./types.ts";

import { utilities, carried } from "./loadout.ts";
function grenades(items: readonly { name: string; quantity: number }[]) {
  return items
    .flatMap((it) => {
      const tag = utilities.get(it.name);
      return tag ? [tag + (it.quantity > 1 ? "×" + it.quantity : "")] : [];
    })
    .join(" ");
}
export function lossMoney(counter: unknown) {
  return typeof counter === "number" &&
    Number.isInteger(counter) &&
    counter >= 0
    ? 1400 + 500 * Math.min(counter, 4)
    : null;
}
function valid(pt: Point | null | undefined): pt is Point {
  return !!pt && Math.abs(pt.x) < 32768 && Math.abs(pt.y) < 32768;
}
// World-space origins use the same cell encoding for loose items and projectiles.
function origin(name: string, props: Record<string, unknown>) {
  const base =
    name + ".CBodyComponentBaseAnimGraph.m_skeletonInstance.m_vecOrigin.";
  const coord = (axis: string) =>
    Number(props[base + "m_cell" + axis]) * 512 -
    16384 +
    Number(props[base + "m_vec" + axis] ?? 0);
  return { x: coord("X"), y: coord("Y"), z: coord("Z") };
}

export function droppedPosition(
  props: Record<string, unknown>,
): Point | undefined {
  const owner = props["CC4.m_hOwnerEntity"];
  if (typeof owner !== "number" || entityIdFromHandle(owner) !== null) return;
  const pt = origin("CC4", props);
  if (valid(pt) && Math.abs(pt.z) < 32768 && (pt.x || pt.y || pt.z)) return pt;
}

export async function parse(
  file: Blob,
  expected: Verification,
  progress: (fraction: number) => void,
): Promise<Replay> {
  const r = new DemoReader({
    entities: EntityMode.gameplayWith(["CCSPlayerResource"]),
  });
  const centers: NonNullable<Replay["centers"]> = {};
  let map = "",
    start = 0,
    frameCount = 0,
    events = 0;
  const rounds: Round[] = [];
  const health: number[] = Array(10).fill(100);
  const identities: string[] = [];
  let current: Round | undefined;
  let c4Id = -1;
  let ownershipChanged = false;
  const index = (id: string | undefined) => (id ? identities.indexOf(id) : -1);
  const time = () => r.currentTime - start;
  function mismatch(): never {
    throw Error("mismatch");
  }
  r.on("header", (h) => {
    map = (h.map_name ?? "").replace(/^(de|cs)_/, "").toLowerCase();
    if (map !== expected.map.toLowerCase().replace(/^(de|cs)_/, "")) mismatch();
  });
  r.gameEvents.on("round_freeze_end", () => {
    current = undefined;
    placementId = undefined;
    airborne.clear();
    clouds.clear();
    const rules = r.gameRules;
    if (!rules || rules.isWarmup) return;
    if (!identities.length) {
      const resource = Object.values(r.entities).find(
        (entity) => entity?.className === "CCSPlayerResource",
      );
      const props = resource?.properties as Record<string, unknown> | undefined;
      for (const site of ["A", "B"] as const) {
        const v = props?.["CCSPlayerResource.m_bombsiteCenter" + site];
        if (
          Array.isArray(v) &&
          v.length === 3 &&
          v.every((d) => Number.isFinite(d) && Math.abs(d) < 32768) &&
          (v[0] || v[1])
        ) {
          centers[site] = { x: v[0], y: v[1], z: v[2] };
        }
      }
      for (const p of r.playerControllers) {
        if (
          (p.teamNumber === 2 || p.teamNumber === 3) &&
          !p.isHLTV &&
          p.isConnected &&
          p.steamId !== "0"
        )
          identities.push(p.steamId);
      }
      if (identities.length !== 10 || new Set(identities).size !== 10)
        mismatch();
    }
    // The opening drop may already have happened during freeze time.
    c4Id = r.entities.findIndex((entity) => entity?.className === "CC4");
    ownershipChanged = false;
    const n = rules.roundsPlayed;
    if (!Number.isInteger(n) || n < 0 || n > 100 || n > rounds.length)
      mismatch();
    // Restarts (including FACEIT knife rounds) supersede earlier copies.
    rounds.length = n;
    health.fill(100);
    start = r.currentTime;
    const ref = [...r.playerControllers].find((p) => index(p.steamId) === 0);
    if (!ref || ![2, 3].includes(ref.teamNumber)) mismatch();
    const counters = Object.entries(rules.entity?.properties ?? {});
    const economy: Economy = {
      players: Array(10).fill(null),
      losses: ["Terrorist", "CT"].map((team) =>
        lossMoney(
          counters.find(([key]) =>
            key.endsWith("m_iNumConsecutive" + team + "Loses"),
          )?.[1],
        ),
      ),
    };
    for (const p of r.playerControllers) {
      const i = index(p.steamId);
      if (i < 0 || !p.isConnected) continue;
      const items = p.inventory?.items ?? [];
      economy.players[i] = {
        cash: p.money,
        spent: p.cashSpentThisRound,
        armor: p.armor,
        helmet: p.hasHelmet,
        kit: p.hasDefuser,
        equipment:
          p.pawn?.entity?.properties[
            "CCSPlayerPawn.m_unFreezetimeEndEquipmentValue"
          ],
        items: items
          .filter(
            (it) =>
              !utilities.has(it.name) &&
              !it.name.includes("knife") &&
              !it.name.includes("bayonet"),
          )
          .map((it) => it.name.slice(0, 36)),
        utility: grenades(items),
      };
    }
    current = {
      limit: seconds(rules.roundTime),
      economy,
      side: ref.teamNumber,
      frames: [],
      events: [],
      duration: 0,
      winner: 0,
    };
  });
  const clouds = new Map<number, Marker>();
  let cloudCount = 0;
  const airborne = new Map<number, Marker>();
  function sample(force = false) {
    if (!current) return;
    const t = time();
    const previous = current.frames.at(-1);
    if (!force && previous && t - previous.t < 0.0625) return;
    // One bounded footprint per cloud, sampled after the initial expansion.
    for (const [id, cloud] of clouds) {
      if (t - cloud.t < 1) continue;
      clouds.delete(id);
      if (++cloudCount > 600) continue;
      try {
        const smoke = r.getSmoke(id);
        if (!smoke?.hasVoxelData) continue;
        const cells = new Map<string, Point>();
        for (const pt of smoke.voxels)
          if (valid(pt) && Math.hypot(pt.x - cloud.x, pt.y - cloud.y) < 420) {
            cells.set(Math.round(pt.x) + "," + Math.round(pt.y), {
              x: pt.x,
              y: pt.y,
            });
            if (cells.size >= 512) break;
          }
        if (cells.size) cloud.smokeCells = [...cells.values()];
      } catch {
        /* Older builds can lack a readable density journal. */
      }
    }
    for (const [id, flight] of airborne) {
      const ent = r.entities[id];
      if (!ent?.className.endsWith("Projectile")) {
        airborne.delete(id);
        continue;
      }
      const point = {
        t,
        ...origin(ent.className, ent.properties as Record<string, unknown>),
      };
      if (valid(point) && flight.path && flight.path.length < 140) {
        const last = flight.path.at(-1);
        if (!last || Math.hypot(point.x - last.x, point.y - last.y) > 0.5) {
          flight.path.push(point);
          flight.end = t;
        }
      }
    }

    if (++frameCount > 96000) throw Error("large");
    const players: Frame["players"] = Array(10).fill(null);
    for (const p of r.playerControllers) {
      const i = index(p.steamId);
      if (i < 0 || !p.isAlive) continue;
      const pos = p.position;
      if (valid(pos)) {
        const inv = p.inventory;
        const c4 = inv?.items.find((item) => item.name === "c4");
        if (c4) c4Id = c4.entityId;
        players[i] = {
          x: pos.x,
          y: pos.y,
          held: inv?.activeItem?.name?.slice(0, 36),
          carried: inv ? carried(inv.items) : undefined,
          armor: p.armor,
          helmet: p.hasHelmet,
          kit: p.hasDefuser,
          zeus: inv?.items.some((item) => item.name === "taser"),
          c4: !!c4 && !current.plant,
          utility: grenades(inv?.items ?? []),
          hp: p.health,
          z: Math.round(pos.z),
          cash: p.money,
          place: p.pawn?.entity?.properties[
            "CCSPlayerPawn.m_szLastPlaceName"
          ]?.slice(0, 48),
          yaw: p.eyeAngles?.yaw ?? 0,
        };
      }
    }
    const frame: Frame = { t, players };
    const item = r.entities[c4Id];
    if (
      !current.plant &&
      item?.className === "CC4" &&
      !players.some((p) => p?.c4)
    ) {
      frame.droppedC4 = droppedPosition(
        item.properties as Record<string, unknown>,
      );
    }
    current.frames.push(frame);
  }
  let placementId: number | undefined;
  let plantedId: number | null = null;
  const seconds = (n: unknown) =>
    typeof n === "number" && Number.isFinite(n) && n > 0 && n < 3600
      ? n
      : undefined;
  function interrupt() {
    const last = current?.plant?.attempts.at(-1);
    if (last && last.stopped == null) last.stopped = time();
  }
  // Some replays omit abort events. Read the entity between frame samples
  // so even very short attempts survive pausing or seeking backwards.
  r.on("tickend", () => {
    // Include short handoffs between two regular (16 Hz) samples.
    sample(ownershipChanged);
    ownershipChanged = false;
    if (placementId != null && current && !current.plant) {
      const item = r.entities[placementId];
      if (
        item?.className === "CC4" &&
        (item.properties as Record<string, unknown>)["CC4.m_bStartedArming"] ===
          false
      )
        stopPlacement();
    }
    const plant = current?.plant;
    if (!plant || plant.outcome || plantedId == null) return;
    const entity = r.entities[plantedId];
    if (entity?.className !== "CPlantedC4") return;
    const props = entity.properties as Record<string, unknown>;
    const site = props["CPlantedC4.m_nBombSite"];
    if (site === 0 || site === 1) plant.site = site === 0 ? "A" : "B";
    plant.length ??= seconds(props["CPlantedC4.m_flTimerLength"]);
    const last = plant.attempts.at(-1);
    if (!last || last.stopped != null) return;
    if (props["CPlantedC4.m_bBeingDefused"] === true) {
      last.length ??= seconds(props["CPlantedC4.m_flDefuseLength"]);
    } else if (
      props["CPlantedC4.m_bBeingDefused"] === false &&
      !props["CPlantedC4.m_bBombDefused"] &&
      time() > last.at
    ) {
      interrupt();
    }
  });
  function mark(
    kind: Marker["kind"],
    pos: Point | null | undefined,
    by = -1,
    target = -1,
    extra: Partial<Marker> = {},
  ) {
    if (!current || !valid(pos)) return;
    if (++events > 80000) throw Error("large");
    const m = {
      t: time(),
      kind,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      by,
      target,
      ...extra,
    };
    current.events.push(m);
    return m;
  }
  function stop(id: number, kind: Marker["kind"]) {
    if (!current) return;
    for (let i = current.events.length - 1; i >= 0; i--) {
      const m = current.events[i];
      if (m.id === id && m.kind === kind && !m.end) {
        m.end = time();
        break;
      }
    }
  }
  r.gameEvents.on("player_death", (e) => {
    if (current?.placements?.at(-1)?.player === index(e.player?.steamId))
      stopPlacement();
    mark(
      "death",
      e.player?.position,
      index(e.attackerPlayer?.steamId),
      index(e.player?.steamId),
      { head: e.headshot, item: e.weapon.slice(0, 36) },
    );
  });
  // Use the game's own shot signal. A direction is not a recorded impact.
  r.on("GE_FireBulletsId", (e) => {
    if (!current || e.player == null) return;
    const id = entityIdFromHandle(e.player);
    const actor = r.playerControllers.find((p) => p.pawnEntityId === id);
    const origin = e.origin;
    const pos =
      origin?.x != null && origin.y != null
        ? { x: origin.x, y: origin.y, z: actor?.position?.z }
        : actor?.position;
    const angle = e.angles?.y ?? actor?.eyeAngles.yaw;
    if (angle != null && Number.isFinite(angle))
      mark("fire", pos, index(actor?.steamId), -1, { angle });
  });
  r.gameEvents.on("player_hurt", (e) => {
    if (!current) return;
    const a = e.attackerPlayer?.position,
      b = e.player?.position;
    const target = index(e.player?.steamId);
    const amount = healthLoss(health, target, e.dmg_health, e.health);
    if (valid(a) && valid(b))
      mark("hit", a, index(e.attackerPlayer?.steamId), target, {
        amount,
        dest: { x: b.x, y: b.y, z: b.z },
        item: e.weapon,
      });
  });
  r.gameEvents.on("grenade_thrown", (e) => {
    if (e.entityid == null || airborne.size >= 50) return;
    const m = mark("arc", e.player?.position, index(e.player?.steamId), -1, {
      id: e.entityid,
      item: e.weapon,
      path: [],
    });
    if (m) airborne.set(e.entityid, m);
  });
  r.gameEvents.on("grenade_flight_end", (e) => airborne.delete(e.entityid));
  r.gameEvents.on("smokegrenade_detonate", (e) => {
    const cloud = mark("smoke", e, index(e.player?.steamId), -1, {
      id: e.entityid,
    });
    if (cloud && clouds.size < 20) clouds.set(e.entityid, cloud);
  });
  r.gameEvents.on("smokegrenade_expired", (e) => stop(e.entityid, "smoke"));
  r.gameEvents.on("flashbang_detonate", (e) => {
    mark("flash", e, index(e.player?.steamId), -1, { id: e.entityid });
  });
  r.gameEvents.on("hegrenade_detonate", (e) => {
    mark("he", e, index(e.player?.steamId));
  });
  r.gameEvents.on("decoy_started", (e) => {
    mark("decoy", e, index(e.player?.steamId));
  });
  r.gameEvents.on("inferno_startburn", (e) => {
    mark("burn", e, -1, -1, { id: e.entityid });
  });
  r.gameEvents.on("inferno_expire", (e) => stop(e.entityid, "burn"));
  r.gameEvents.on("inferno_extinguish", (e) => stop(e.entityid, "burn"));
  r.gameEvents.on("player_blind", (e) => {
    mark(
      "blind",
      e.player?.position,
      index(e.attackerPlayer?.steamId),
      index(e.player?.steamId),
      { id: e.entityid, end: time() + Math.min(15, e.blind_duration) },
    );
  });
  function stopPlacement() {
    placementId = undefined;
    const a = current?.placements?.at(-1);
    if (a && a.stopped == null && a.length == null) a.stopped = time();
  }
  r.gameEvents.on("bomb_dropped", (e) => {
    if (!current || current.plant) return;
    c4Id = e.entindex;
    ownershipChanged = true;
  });
  r.gameEvents.on("bomb_pickup", () => {
    ownershipChanged = true;
  });
  r.gameEvents.on("bomb_beginplant", (e) => {
    if (!current || current.plant) return;
    if (++events > 80000) throw Error("large");
    stopPlacement();
    placementId = e.player?.inventory?.items.find(
      (item) => item.name === "c4",
    )?.entityId;
    (current.placements ??= []).push({
      at: time(),
      player: index(e.player?.steamId),
    });
  });
  r.gameEvents.on("bomb_abortplant", stopPlacement);
  r.gameEvents.on("bomb_planted", (e) => {
    if (!current) return;
    const placing = current.placements?.at(-1);
    if (
      placing &&
      placing.stopped == null &&
      placing.player === index(e.player?.steamId)
    )
      placing.length = seconds(time() - placing.at);
    placementId = undefined;
    plantedId = entityIdFromHandle(e.c4);
    ownershipChanged = true;
    current.plant = { at: time(), attempts: [] };
    mark("bomb", e.player?.position, index(e.player?.steamId));
  });
  r.gameEvents.on("bomb_begindefuse", (e) => {
    const plant = current?.plant;
    if (!plant || plant.outcome) return;
    if (++events > 80000) throw Error("large");
    interrupt();
    plant.attempts.push({ at: time(), player: index(e.player?.steamId) });
  });
  r.gameEvents.on("bomb_abortdefuse", interrupt);
  for (const [event, kind] of [
    ["bomb_defused", "defused"],
    ["bomb_exploded", "exploded"],
  ] as const) {
    r.gameEvents.on(event, () => {
      const plant = current?.plant;
      if (plant && !plant.outcome) plant.outcome = { kind, at: time() };
    });
  }
  r.gameEvents.on("round_end", (e) => {
    if (!current) return;
    sample(true);
    current.duration = time();
    current.winner = e.winner;
    if (
      current.duration > 0 &&
      current.frames.length &&
      [2, 3].includes(e.winner)
    )
      rounds.push(current);
    current = undefined;
  });
  const result = await consumeDemo(file, progress, (stream) =>
    r.parseDemo(stream),
  );
  if (result.status !== "complete") throw Error("broken");
  if (
    !map ||
    !rounds.some((round) =>
      round.frames.some((f) => f.players.some(Boolean)),
    ) ||
    rounds.length !== expected.score[0] + expected.score[1] ||
    !rounds.length
  )
    mismatch();
  const hashes = await Promise.all(
    identities.map((id) => fingerprint(expected.salt, id)),
  );
  const order = expected.hashes.map((h) => hashes.indexOf(h));
  if (order.length !== 10 || order.includes(-1) || new Set(order).size !== 10)
    mismatch();
  const remap = (i: number) => (i < 0 ? -1 : order.indexOf(i));
  // Some captures have no abort event. Use the recorded state change above.
  // A cancelled placement can share the measured duration only if successful
  // placements in this demo agree within two samples at 64 ticks per second.
  const lengths = rounds.flatMap((round) =>
    (round.placements ?? []).flatMap((a) => (a.length ? [a.length] : [])),
  );
  const typical =
    lengths.length && Math.max(...lengths) - Math.min(...lengths) <= 2 / 64
      ? lengths[0]
      : undefined;
  // Put the profile's team first. Resolve the side separately after each swap.
  const refInOurTeam = remap(0) < 5;
  for (const round of rounds) {
    if (round.economy) {
      const buys = round.economy.players;
      round.economy.players = order.map((i) => buys[i]);
    }
    for (const a of round.placements ?? []) {
      a.player = remap(a.player);
      if (a.stopped != null && typical && a.stopped - a.at < typical)
        a.length = typical;
    }
    for (const attempt of round.plant?.attempts ?? [])
      attempt.player = remap(attempt.player);
    if (!refInOurTeam) round.side = 5 - round.side;
    for (const frame of round.frames)
      frame.players = order.map((i) => frame.players[i]);
    for (const e of round.events) {
      e.by = remap(e.by);
      e.target = remap(e.target);
    }
  }
  if (rounds.filter((rd) => rd.side === rd.winner).length !== expected.score[0])
    mismatch();
  return {
    centers,
    map: expected.map,
    names: expected.names,
    me: expected.me,
    rounds,
  };
}
