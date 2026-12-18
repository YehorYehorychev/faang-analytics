import type { ScoutGame } from "../lobby";
import {
  hasLaneAliases,
  lane as setupLane,
  openingSlots,
  setupSeconds,
} from "./formations";
import { playerSide } from "./sides";
import type { Position, Replay, Round } from "./types";

export const checkpoints = [10, ...setupSeconds, 60];

// Sample one recent frame per round and checkpoint, never the closest later one.
// Keep only the spatial fields. The full replay stays inside the worker.
export function snapshots(game: Replay) {
  return game.rounds.map((rd, round) => ({
    side: rd.side,
    deaths: rd.events
      .filter((e) => e.kind === "death" && e.target >= 0)
      .map(({ target, x, y, z, t }) => ({ target, x, y, z, t })),
    samples: checkpoints.map((second) => {
      if (rd.duration <= second) return null;
      const { observed, slots } = openingSlots(game, round, second);
      if (!observed) return null;
      return slots.map(({ point, place }) => {
        if (!point) return null;
        const { x, y, z, hp, yaw } = point;
        return {
          x,
          y,
          z,
          hp,
          yaw,
          place: place && place !== "Unresolved" ? place : undefined,
        };
      });
    }),
  }));
}

export type Scouted = {
  slots: number[];
  names: string[];
  rounds: ReturnType<typeof snapshots>;
  score?: number[];
};
export function candidates(
  history: ScoutGame[],
  room: string,
  cutoff: number,
  team: number,
  map: string,
) {
  return history
    .filter((g) => g.id !== room && g.at < cutoff && g.map === map)
    .map((g) => ({
      ...g,
      slots: g.slots.filter((slot) => Math.floor(slot / 5) === team),
    }))
    .filter((g) => g.slots.length)
    .sort((a, b) => b.slots.length - a.slots.length || b.at - a.at);
}

// Match the replay viewer. Neutral areas remain visible on the radar,
// but do not count towards an A, Mid or B allocation.
export function lane(map: string, name?: string) {
  if (!name) return;
  const area = setupLane(map, name);
  return area === "A" || area === "Mid" || area === "B" ? area : undefined;
}

export type Period =
  "first" | "pistol" | "second" | "third" | "opening" | "all";
export function inPeriod(round: number, period: Period) {
  if (period === "first") return round === 1;
  if (period === "all") return true;
  if (round > 24 || round < 1) return false;
  const offset = (round - 1) % 12;
  return period === "opening"
    ? offset < 3
    : offset === ["pistol", "second", "third"].indexOf(period);
}
function lineupDistribution(map: string, rounds: Round[]) {
  const counts = new Map<string, number>();
  const sums = [0, 0, 0, 0];
  const supported = hasLaneAliases(map);
  for (const rd of rounds) {
    const labels = rd.frames[0].players.map((p) =>
      supported ? lane(map, p?.place) : p?.place,
    );
    const distribution = ["A", "Mid", "B", undefined].map(
      (k) => labels.filter((r) => r === k).length,
    );
    if (supported)
      distribution.forEach((n, i) => {
        sums[i] += n;
      });
    const parts = supported
      ? ["A", "Mid", "B"].map((k, i) => distribution[i] + " " + k)
      : [...new Set(labels)]
          .filter(Boolean)
          .sort()
          .map((k) => labels.filter((r) => r === k).length + " " + k);
    if (distribution[3]) parts.push(distribution[3] + " ?");
    const shape = parts.join(" · ");
    counts.set(shape, (counts.get(shape) ?? 0) + 1);
  }
  return {
    total: rounds.length,
    sums,
    rows: [...counts].sort((a, b) => b[1] - a[1]),
    supported,
  };
}

function rosterIndices(g: ScoutGame, data: Scouted, team: number) {
  return Array.from({ length: 5 }, (_, i) => {
    const slot = team * 5 + i;
    return g.slots.includes(slot) ? data.slots.indexOf(slot) : -1;
  });
}

// Keep current players' marker numbers stable. Fill the other numbers with
// their actual teammates from this demo, using the verified board order.
// If opponents played against one another, expose each lineup separately.
export function historicalTeams(g: ScoutGame, data: Scouted, team: number) {
  // A teammate can be in the verified lobby even when this match fell
  // outside their personal last 30. That player's forecast stays bounded.
  const eligible = rosterIndices(g, data, team);
  const ids = Array.from({ length: 5 }, (_, i) =>
    data.slots.indexOf(team * 5 + i),
  );
  return [0, 5]
    .flatMap((start) => {
      const board = Array.from({ length: 5 }, (_, i) => start + i);
      if (!eligible.some((id) => board.includes(id))) return [];
      const count = ids.filter((id) => board.includes(id)).length;
      const teammates = board.filter((id) => !ids.includes(id));
      const players = ids.map((id) => {
        const current = board.includes(id);
        const index = current ? id : teammates.shift()!;
        return { index, current, name: data.names[index] };
      });
      return [{ players, count, flip: start === 5 }];
    })
    .sort((a, b) => b.count - a.count);
}

export function teamSnapshot(
  lineup: ReturnType<typeof historicalTeams>[number],
  rd: Scouted["rounds"][number],
  second: number,
) {
  const frame = rd.samples[checkpoints.indexOf(second)];
  if (!frame) return null;
  return lineup.players.map(({ index }) => {
    const point = frame[index];
    if (point) return { ...point, dead: false };
    const marker = rd.deaths.find((e) => e.target === index && e.t <= second);
    return marker
      ? { x: marker.x, y: marker.y, z: marker.z, place: undefined, dead: true }
      : null;
  });
}

export function fullLineup(
  g: ScoutGame,
  data: Scouted | undefined,
  team: number,
) {
  if (!data) return false;
  const ids = rosterIndices(g, data, team);
  return ids.every(
    (id) => id >= 0 && Math.floor(id / 5) === Math.floor(ids[0] / 5),
  );
}

export function scoutReport(
  games: ScoutGame[],
  records: Map<string, Scouted>,
  names: string[],
  team: number,
  map: string,
  side: number,
  second: number,
  period: Period,
  togetherOnly: boolean,
) {
  const rounds: Round[] = [];
  let firstRounds = 0;
  const together: Round[] = [];
  const index = checkpoints.indexOf(second);
  const players = names.map((name, i) => ({
    name,
    slot: 5 * team + i,
    spots: [] as Position[],
  }));
  const seen = new Set<string>();
  for (const g of games) {
    if (g.map !== map || seen.has(g.id)) continue;
    seen.add(g.id);
    const data = records.get(g.id);
    if (!data || index < 0) continue;
    const ids = rosterIndices(g, data, team);
    const full = fullLineup(g, data, team);
    if (togetherOnly && !full) continue;
    for (const [round, r] of data.rounds.entries()) {
      if (!inPeriod(round + 1, period)) continue;
      const frame = r.samples[index];
      if (!frame) continue;
      const points = ids.map((id, i) => {
        if (id < 0 || playerSide(r.side, id) !== side) return null;
        const p = frame[id];
        if (p) players[i].spots.push(p);
        return p ?? null;
      });
      if (!points.some(Boolean)) continue;
      // An equal one-unit weight per observation for the existing presence heat layer.
      const sample = {
        side,
        duration: 1,
        winner: 0,
        events: [],
        frames: [{ t: 0, players: points }],
      };
      rounds.push(sample);
      if (round === 0) firstRounds++;
      if (full) together.push(sample);
    }
  }
  const roster = players.map((p) => {
    const counts = new Map<string, number>();
    for (const { place } of p.spots)
      if (place) counts.set(place, (counts.get(place) ?? 0) + 1);
    const [top] = [...counts].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
    return { ...p, place: top?.[0], hits: top?.[1] ?? 0 };
  });
  // Give every opponent one unit of weight, regardless of games played.
  // Unobserved players and ambiguous callouts have their own bucket.
  const estimate = [0, 0, 0, 0];
  for (const { spots } of roster) {
    if (!spots.length) estimate[3]++;
    for (const p of spots) {
      const index = ["A", "Mid", "B", undefined].indexOf(lane(map, p.place));
      estimate[index] += 1 / spots.length;
    }
  }
  const replay: Replay = { map, names, me: 0, rounds };
  return {
    roster,
    replay,
    estimate,
    firstRounds,
    formations: lineupDistribution(map, together),
  };
}

// Each player contributes one vote. Compare approaches when the map has
// known lanes, otherwise keep the original callouts. Never break a tie by
// inventing a preference. The pin is a real example within the leading area.
export function pistolForecast(report: ReturnType<typeof scoutReport>) {
  const { map, rounds } = report.replay;
  const players = report.roster.map(({ name, spots }) => {
    const groups = new Map<string, Position[]>();
    for (const spot of spots) {
      if (!spot.place) continue;
      const key = lane(map, spot.place) ?? spot.place;
      const points = groups.get(key) ?? [];
      points.push(spot);
      groups.set(key, points);
    }
    const ranked = [...groups].sort((a, b) => b[1].length - a[1].length);
    const [first, second] = ranked;
    const tied = !!second && second[1].length === first[1].length;
    const best = tied ? undefined : first;
    const group = best?.[1] ?? [];
    const counts = new Map<string | undefined, number>();
    for (const p of group) counts.set(p.place, (counts.get(p.place) ?? 0) + 1);
    const example =
      group.find((p) => counts.get(p.place) === Math.max(...counts.values())) ??
      null;
    return {
      name,
      area: best?.[0] ?? null,
      example,
      hits: group.length,
      total: spots.length,
      tied,
      frequencies: ranked.map(([area, points]) => ({
        area,
        count: points.length,
      })),
    };
  });
  const labels = players.map((p) =>
    report.formations.supported
      ? (lane(map, p.example?.place) ?? "?")
      : (p.area ?? "?"),
  );
  const keys = report.formations.supported
    ? ["A", "Mid", "B"]
    : [...new Set(labels.filter((k) => k !== "?"))];
  if (labels.includes("?")) keys.push("?");
  const shape = keys
    .map((k) => labels.filter((label) => label === k).length + " " + k)
    .join(" · ");
  return {
    players,
    shape,
    rounds: rounds.length,
    firstRounds: report.firstRounds,
    together: report.formations.total,
  };
}

// Convert the score and opening side from the verified board to the
// selected players' perspective only when they were actually teammates.
export function previousGame(g: ScoutGame, data: Scouted, team: number) {
  const ids = rosterIndices(g, data, team).filter((i) => i >= 0);
  if (
    !ids.length ||
    !ids.every((i) => Math.floor(i / 5) === Math.floor(ids[0] / 5))
  )
    return;
  const flip = ids[0] >= 5;
  const side = data.rounds[0]?.side;
  return {
    score: flip ? data.score?.slice().reverse() : data.score,
    side: side && playerSide(side, ids[0]),
  };
}
