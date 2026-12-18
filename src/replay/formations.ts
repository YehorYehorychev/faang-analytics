import { slug } from "./map";
import { playerSide, type Side } from "./sides";
import type { Point, Replay, Round, Position } from "./types";

// Keep ambiguous callouts separate. Only group approaches with clear map semantics.
const lanes: Record<string, Record<string, string>> = {
  mirage: {
    PalaceAlley: "A",
    PalaceInterior: "A",
    TRamp: "A",
    Scaffolding: "A",
    Apartments: "B",
    Shop: "B",
    SnipersNest: "Mid",
    Underpass: "Mid",
  },
  anubis: {
    Main: "A",
    Heaven: "A",
    Walkway: "A",
    OutsideLong: "B",
    Bricks: "B",
    Bridge: "Mid",
  },
  dust2: {
    LongDoors: "A",
    OutsideLong: "A",
    ShortStairs: "A",
    UpperTunnel: "B",
    LowerTunnel: "Mid",
  },
  inferno: { Banana: "B", Apartments: "A", Pit: "A" },
  cache: { Checkers: "B", SunRoom: "B" },
};
export function hasLaneAliases(map: string) {
  return Object.hasOwn(lanes, slug(map));
}
export function lane(map: string, place: string) {
  if (/^(Bombsite|Backof|Long|Outside|Under|Extended)[AB]$/.test(place))
    return place.slice(-1);
  if (/^[AB](Ramp|Main|Doors|Halls|Platform|Boost|Stairs)$/.test(place))
    return place[0];
  if (/^(Middle|Mid|MidDoors|TopofMid|LowerMid|SecondMid|MidRoof)$/.test(place))
    return "Mid";
  if (place === "NearA" || place === "NearB") return place.slice(-1);
  const aliases = lanes[slug(map)];
  return aliases && Object.hasOwn(aliases, place) ? aliases[place] : place;
}
export type Snapshot = {
  round: number;
  places: string[];
  points: (Point | null)[];
};
const dist = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
// m_szLastPlaceName can cover a long stretch outside the start cluster.
// Use actual starting coordinates, never a callout alone, for spawn claims.
function spawnZone(game: Replay, rd: Round) {
  const start = rd.frames.find((f) => f.t <= grace);
  return (p: Position) => {
    const place = p.place?.trim() ?? "";
    if (place !== "CTSpawn" && place !== "TSpawn") return place;
    const side = place === "CTSpawn" ? 3 : 2;
    if (
      start?.players.some(
        (q, index) =>
          q && playerSide(rd.side, index) === side && dist(p, q) <= 300,
      )
    )
      return place;
    const { A, B } = game.centers ?? {};
    if (A && B) {
      const a = dist(p, A),
        b = dist(p, B);
      if (Math.min(a, b) <= 700 && Math.abs(a - b) >= 200)
        return a < b ? "NearA" : "NearB";
    }
    return "Unresolved";
  };
}
export const setupSeconds = [15, 20, 25, 30];
export const dwellSeconds = 5;
type Pattern = { groups: [string, number][]; examples: Snapshot[] };
const grace = 0.25;
function grouping(map: string, places: string[]) {
  const n = new Map<string, number>();
  for (const place of places) {
    if (!place || place === "Unresolved") continue;
    const label = lane(map, place);
    n.set(label, 1 + (n.get(label) ?? 0));
  }
  return [...n].sort(([a], [b]) => a.localeCompare(b, "en"));
}
// Opening previews and the aggregate both use the last observed frame at or before the cut.
export function openingSlots(
  game: Replay,
  round: number,
  at: number,
  squad?: 0 | 1,
) {
  const rd = game.rounds[round];
  const zoneAt = spawnZone(game, rd);
  let frame: Round["frames"][number] | undefined;
  if (rd.duration >= at)
    for (const f of rd.frames) {
      if (f.t > at) break;
      frame = f;
    }
  const observed = !!frame && at - frame.t <= grace;
  const slots = Array.from({ length: squad === undefined ? 10 : 5 }, (_, j) => {
    const index = (squad ?? 0) * 5 + j;
    const p = observed ? frame?.players[index] : null;
    const dead =
      (!!p && p.hp <= 0) ||
      rd.events.some(
        (e) => e.kind === "death" && e.target === index && e.t <= at,
      );
    const point = dead ? null : (p ?? null);
    return { index, dead, point, place: point ? zoneAt(point) : "" };
  });
  return { slots, observed };
}
export function openingAt(
  game: Replay,
  round: number,
  squad: 0 | 1,
  at: number,
) {
  const { slots } = openingSlots(game, round, at, squad);
  return {
    slots,
    groups: grouping(
      game.map,
      slots.map((p) => p.place),
    ),
    short: game.rounds[round].duration < at,
  };
}
export function formations(game: Replay, squad: 0 | 1, side: Side, at: number) {
  const players = Array.from({ length: 5 }, (_, i) => ({
    index: i + squad * 5,
    seconds: new Map<string, number>(),
  }));
  const counts = new Map<string, Pattern>();
  const partial = new Map<string, Pattern>();
  const losses: { round: number; t: number; player: number; won: boolean }[] =
    [];
  let total = 0,
    complete = 0,
    short = 0,
    dead = 0,
    missing = 0;
  game.rounds.forEach((rd, round) => {
    if (playerSide(rd.side, squad * 5) !== side) return;
    total++;
    const end = Math.min(at, rd.duration);
    const zoneAt = spawnZone(game, rd);
    const begin = Math.max(0, at - dwellSeconds);
    const until = players.map(
      ({ index }) =>
        rd.events.find((e) => e.kind === "death" && e.target === index)?.t ??
        Infinity,
    );
    let sample;
    for (let k = 0; k < rd.frames.length; k++) {
      const f = rd.frames[k];
      if (f.t > end) break;
      if (f.t + grace < begin) continue;
      sample = f;
      const next = Math.min(end, rd.frames[k + 1]?.t ?? f.t, f.t + grace);
      // Integrate observed time instead of counting frames. Never bridge long gaps.
      players.forEach(({ index, seconds }, i) => {
        const p = f.players[index],
          zone = p && zoneAt(p);
        const dt = Math.min(next, until[i]) - Math.max(begin, f.t);
        if (zone && p && p.hp > 0 && dt > 0)
          seconds.set(zone, (seconds.get(zone) ?? 0) + dt);
      });
    }
    if (rd.duration < at) {
      short++;
      return;
    }
    if (until.some((t) => t <= at)) {
      const t = Math.min(...until);
      losses.push({
        round,
        t,
        player: players[until.indexOf(t)].index,
        won: rd.winner === side,
      });
      dead++;
      return;
    }
    if (!sample || at - sample.t > grace) {
      missing++;
      return;
    }
    const places = players.map(({ index }) => {
      const p = sample.players[index];
      return p && p.hp > 0 ? zoneAt(p) : "";
    });
    const known = places.filter((p) => p && p !== "Unresolved");
    if (known.length === 5) complete++;
    else missing++;
    if (known.length < 4) return;
    const pool = known.length === 5 ? counts : partial;
    const groups = grouping(game.map, known);
    const key = JSON.stringify(groups);
    let entry = pool.get(key);
    if (!entry) {
      entry = { groups, examples: [] };
      pool.set(key, entry);
    }
    entry.examples.push({
      round,
      places,
      points: players.map(({ index }) => sample.players[index] ?? null),
    });
  });
  const patterns = [...counts.values()].sort(
    (a, b) => b.examples.length - a.examples.length,
  );
  // A recurring distribution in one area needn't imply the whole five repeated.
  const areas = new Map<
    string,
    { area: string; size: number; count: number }
  >();
  for (const pattern of patterns) {
    for (const [area, size] of pattern.groups) {
      if (area.endsWith("Spawn")) continue;
      const key = JSON.stringify([area, size]);
      const value = areas.get(key) ?? { area, size, count: 0 };
      value.count += pattern.examples.length;
      areas.set(key, value);
    }
  }
  const repeats = [...areas.values()]
    .filter((v) => v.count >= 2 && v.count * 2 > complete)
    .sort((a, b) => b.count - a.count);
  return {
    repeats,
    losses,
    total,
    complete,
    short,
    dead,
    missing,
    patterns,
    partial: [...partial.values()].sort(
      (a, b) => b.examples.length - a.examples.length,
    ),
    players: players.map(({ index, seconds }) => ({
      index,
      zones: [...seconds].sort((a, b) => b[1] - a[1]),
    })),
  };
}
