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
  if (n == null) return "—";
  const v = Math.abs(n).toFixed(2);
  return (v === "0.00" ? "" : n < 0 ? "−" : "+") + v + "%";
}

export function levelInfo(level: number | null, elo: number | null) {
  if (!level || !Number.isInteger(level) || level < 1 || level > 10)
    return null;
  // Only the official skill level determines the badge. Challenger requires a leaderboard rank.
  const floors = [0, 100, 501, 751, 901, 1051, 1201, 1351, 1531, 1751, 2001];
  const limit = floors[level + 1];
  return {
    color:
      level === 1
        ? "#f7faff"
        : level <= 3
          ? "#52fa85"
          : level <= 7
            ? "#ffdf3d"
            : level <= 9
              ? "#ff9738"
              : "#ff5555",
    remaining:
      elo != null && elo >= floors[level] && elo < limit ? limit - elo : null,
  };
}

export function diff(k: number | null, d: number | null) {
  if (k == null || d == null) return "—";
  return k === d ? "0" : (k > d ? "+" : "−") + Math.abs(k - d);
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
    flashed: sum("flashed"),
  };
}
