import { DemoReader, EntityMode, entityIdFromHandle } from "cs2parser/browser";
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
  const identities: string[] = [];
  let current: Round | undefined;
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
    const n = rules.roundsPlayed;
    if (!Number.isInteger(n) || n < 0 || n > 100 || n > rounds.length)
      mismatch();
    // Restarts (including FACEIT knife rounds) supersede earlier copies.
    rounds.length = n;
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
      const base =
        ent.className +
        ".CBodyComponentBaseAnimGraph.m_skeletonInstance.m_vecOrigin.";
      const props = ent.properties as Record<string, unknown>;
      const coord = (d: string) =>
        Number(props[base + "m_cell" + d]) * 512 -
        16384 +
        Number(props[base + "m_vec" + d] ?? 0);
      const point = { t, x: coord("X"), y: coord("Y"), z: coord("Z") };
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
        players[i] = {
          x: pos.x,
          y: pos.y,
          held: inv?.activeItem?.name?.slice(0, 36),
          carried: inv ? carried(inv.items) : undefined,
          armor: p.armor,
          helmet: p.hasHelmet,
          kit: p.hasDefuser,
          zeus: inv?.items.some((item) => item.name === "taser"),
          c4: inv?.items.some((item) => item.name === "c4"),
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
    current.frames.push({ t, players });
  }
  r.on("tickend", () => sample());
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
    const a = e.attackerPlayer?.position,
      b = e.player?.position;
    if (valid(a) && valid(b))
      mark(
        "hit",
        a,
        index(e.attackerPlayer?.steamId),
        index(e.player?.steamId),
        {
          amount: e.dmg_health,
          dest: { x: b.x, y: b.y, z: b.z },
          item: e.weapon,
        },
      );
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
  r.gameEvents.on("bomb_planted", (e) => {
    mark("bomb", e.player?.position, index(e.player?.steamId));
  });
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
  // Put the profile's team first. Resolve the side separately after each swap.
  const refInOurTeam = remap(0) < 5;
  for (const round of rounds) {
    if (round.economy) {
      const buys = round.economy.players;
      round.economy.players = order.map((i) => buys[i]);
    }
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
