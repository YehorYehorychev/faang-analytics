import type { Member } from "./model.ts";

// Percentage points as displayed on FACEIT. RWS, Elo and unlabelled fractions
// have different units. Keep true zeroes distinct from missing observations.
export function swingPercent(value: unknown): number | null {
  if (typeof value === "number")
    return Number.isFinite(value) && Math.abs(value) <= 100 ? value : null;
  if (typeof value !== "string") return null;
  const match = /^([+\-−]?\d{1,3}(?:[.,]\d{1,4})?)\s*%?$/.exec(value.trim());
  if (!match) return null;
  return swingPercent(Number(match[1].replace("−", "-").replace(",", ".")));
}

export function signedPercent(n?: number | null) {
  if (n == null) return "N/A";
  const v = Math.abs(n).toFixed(2);
  return (v === "0.00" ? "" : n < 0 ? "−" : "+") + v + "%";
}

export function levelInfo(level: number | null, elo: number | null) {
  if (!level || !Number.isInteger(level) || level < 1 || level > 10)
    return null;
  // Only the official skill level determines the badge. Challenger requires a leaderboard rank.
  const floors = [0, 100, 501, 751, 901, 1051, 1201, 1351, 1531, 1751, 2001];
  const limit = floors[level + 1];
  const start = floors[level];
  const ranked = limit != null && elo != null && elo >= start && elo < limit;
  return {
    level,
    remaining: ranked ? limit - elo : null,
    progress: ranked ? (elo - start) / (limit - start) : null,
  };
}

export function duelResult(won?: number | null, attempts?: number | null) {
  if (
    won == null ||
    attempts == null ||
    !Number.isInteger(won) ||
    !Number.isInteger(attempts) ||
    won < 0 ||
    won > attempts
  )
    return null;
  return {
    count: won + " / " + attempts,
    rate: attempts ? Math.round((100 * won) / attempts) + "%" : null,
  };
}

export type DuelStats = Pick<
  Member,
  | "entries"
  | "attempts"
  | "won1v1"
  | "played1v1"
  | "won1v2"
  | "played1v2"
  | "utility"
  | "flashes"
  | "flashed"
>;
export function teamPerformance(players: Member[]): DuelStats {
  // Require complete, unique 5v5 line-ups. Partial totals can mislead.
  const complete =
    players.length === 5 && new Set(players.map((p) => p.id)).size === 5;
  function sum(field: keyof DuelStats) {
    if (!complete || players.some((p) => p[field] == null)) return null;
    return players.reduce((total, p) => total + p[field]!, 0);
  }
  return {
    entries: sum("entries"),
    attempts: sum("attempts"),
    won1v1: sum("won1v1"),
    played1v1: sum("played1v1"),
    won1v2: sum("won1v2"),
    played1v2: sum("played1v2"),
    utility: sum("utility"),
    flashes: sum("flashes"),
    flashed: sum("flashed"),
  };
}
