import { DemoReader, EntityMode } from "cs2parser/browser";
import { consumeDemo } from "./archive.ts";
import {
  fingerprint,
  type Verification,
  type Replay,
  type Round,
  type Marker,
  type Point,
  type Frame,
} from "./types.ts";

function valid(pt: Point | null | undefined): pt is Point {
  return !!pt && Math.abs(pt.x) < 32768 && Math.abs(pt.y) < 32768;
}
export async function parse(
  file: Blob,
  expected: Verification,
  progress: (fraction: number) => void,
): Promise<Replay> {
  const r = new DemoReader({ entities: EntityMode.GAMEPLAY });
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
    map = (h.map_name ?? "").replace(/^de_/, "").toLowerCase();
    if (map !== expected.map.toLowerCase()) mismatch();
  });
  r.gameEvents.on("round_freeze_end", () => {
    current = undefined;
    const rules = r.gameRules;
    if (!rules || rules.isWarmup) return;
    if (!identities.length) {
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
    current = {
      side: ref.teamNumber,
      frames: [],
      events: [],
      duration: 0,
      winner: 0,
    };
  });
  function sample() {
    if (!current) return;
    const t = time();
    const previous = current.frames.at(-1);
    if (previous && t - previous.t < 0.125) return;
    if (++frameCount > 48000) throw Error("large");
    const players: Frame["players"] = Array(10).fill(null);
    for (const p of r.playerControllers) {
      const i = index(p.steamId);
      if (i < 0 || !p.isAlive) continue;
      const pos = p.position;
      if (valid(pos))
        players[i] = {
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          hp: p.health,
          yaw: Math.round(p.eyeAngles?.yaw ?? 0),
        };
    }
    current.frames.push({ t, players });
  }
  r.on("tickend", sample);
  function mark(
    kind: Marker["kind"],
    pos: Point | null | undefined,
    by = -1,
    target = -1,
  ) {
    if (!current || !valid(pos)) return;
    if (++events > 80000) throw Error("large");
    current.events.push({ t: time(), kind, x: pos.x, y: pos.y, by, target });
  }
  r.gameEvents.on("player_death", (e) =>
    mark(
      "death",
      e.player?.position,
      index(e.attackerPlayer?.steamId),
      index(e.player?.steamId),
    ),
  );
  r.gameEvents.on("weapon_fire", (e) =>
    mark("fire", e.player?.position, index(e.player?.steamId)),
  );
  r.gameEvents.on("smokegrenade_detonate", (e) =>
    mark("smoke", e, index(e.player?.steamId)),
  );
  r.gameEvents.on("flashbang_detonate", (e) =>
    mark("flash", e, index(e.player?.steamId)),
  );
  r.gameEvents.on("hegrenade_detonate", (e) =>
    mark("he", e, index(e.player?.steamId)),
  );
  r.gameEvents.on("bomb_planted", (e) =>
    mark("bomb", e.player?.position, index(e.player?.steamId)),
  );
  r.gameEvents.on("round_end", (e) => {
    if (!current) return;
    sample();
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
  return { map: expected.map, names: expected.names, me: expected.me, rounds };
}
