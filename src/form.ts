import { summary, type Match, type Member, kd, kda } from "./model";

// Product guideposts for a sample, never a FACEIT percentile or a skill rank.
// The lower threshold of each successive band. AVG depends on game length,
// so compare kills per round for that label, while still showing kills/game.
export const guide = {
  winrate: [40, 45, 55, 65],
  avg: [0.5, 0.6, 0.75, 0.9],
  kd: [0.75, 0.9, 1.1, 1.4],
  kda: [0.95, 1.15, 1.4, 1.8],
  adr: [55, 65, 80, 95],
} as const;
export type MetricKey = keyof typeof guide;
export const bands = [
  "below",
  "building",
  "solid",
  "strong",
  "excellent",
] as const;
export const fields = Object.keys(guide) as MetricKey[];
export const digits = (key: MetricKey) =>
  key === "winrate" ? 0 : key === "avg" || key === "adr" ? 1 : 2;
export function band(key: MetricKey, value: number | null) {
  if (value == null || !Number.isFinite(value)) return null;
  const i = guide[key].filter((x) => value >= x).length;
  return bands[i];
}
export function assess(rows: Match[], filtered: boolean) {
  const s = summary(rows);
  const combat = rows.filter(
    (m) => m.kills != null && m.deaths != null && m.assists != null,
  );
  const allowed =
    !filtered &&
    rows.length >= 5 &&
    rows.every((m) => m.win !== null && !m.series);
  const sample = (key: MetricKey) =>
    key === "winrate" ? s.played : key === "adr" ? s.damaged : combat.length;
  const grade = (key: MetricKey) => {
    if (!allowed || sample(key) < 5) return null;
    if (
      key === "avg" &&
      rows.some(
        (m) =>
          m.kills != null &&
          (!m.rounds || m.deaths == null || m.assists == null),
      )
    )
      return null;
    const n = key === "avg" ? s.kr : s[key];
    // Match the precision of the displayed value, including at cutoffs.
    return band(
      key,
      n == null ? null : +n.toFixed(key === "avg" ? 2 : digits(key)),
    );
  };
  return { s, sample, grade };
}

// Use disjoint, equal windows. Refuse selective samples (such as wins only).
export function recentForm(rows: Match[]) {
  const sorted = rows
    .filter((m) => m.time > 0 && !m.series && m.win != null)
    .sort((a, b) => b.time - a.time)
    .slice(0, 20);
  if (sorted.length !== 20 || new Set(sorted.map((m) => m.id)).size !== 20)
    return null;
  const first = sorted.slice(0, 10),
    prev = sorted.slice(10);
  const read = (games: Match[]) => {
    const ratings = summary(games);
    const complete = games.every(
      (m) => m.kills != null && m.deaths != null && m.assists != null,
    );
    return {
      ...ratings,
      avg: complete ? ratings.avg : null,
      kd: complete ? ratings.kd : null,
      kda: complete ? ratings.kda : null,
      adr: ratings.damaged === 10 ? ratings.adr : null,
    };
  };
  return { current: read(first), prior: read(prev) };
}
export function lobbyContext(me: Member, players: Member[]) {
  if (
    players.length !== 10 ||
    new Set(players.map((p) => p.id)).size !== 10 ||
    !players.some((p) => p.id === me.id)
  )
    return [];
  const others = players.filter((p) => p.id !== me.id);
  return (
    [
      ["K/D", kd],
      ["KDA", kda],
      ["ADR", (p: Member) => p.adr],
    ] as const
  ).flatMap(([label, read]) => {
    const values = others.map(read);
    const v = read(me);
    if (v == null || values.some((n) => n == null)) return [];
    const sorted = values.map((x) => x!).sort((a, b) => a - b);
    return [{ label, v, median: sorted[4] }];
  });
}
