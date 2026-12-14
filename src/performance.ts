import type { Member } from "./model.ts";

export type PerformanceRow = { rating: number; swing: number };
export type PerformanceBoard = Record<string, PerformanceRow>;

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

// Read only a complete, manually pasted overall scoreboard. Reject a different
// roster or half, duplicate rows and disagreements with an existing score.
// Assists and ADR can differ between FACEIT's site and its Data API.
export function parseScoreboard(
  text: string,
  players: Member[],
): PerformanceBoard | null {
  if (text.length > 64000 || players.length !== 10) return null;
  const roster = new Map(players.map((p) => [p.name.toLowerCase(), p]));
  if (roster.size !== 10 || new Set(players.map((p) => p.id)).size !== 10)
    return null;
  const tokens = text
    .replace(/[\u200b-\u200f\u2066-\u2069]/g, "")
    .trim()
    .split(/\s+/);
  const board: PerformanceBoard = Object.create(null);
  for (let i = 0; i < tokens.length - 5; i++) {
    const player = roster.get(tokens[i].toLowerCase());
    if (!player || !player.id) continue;
    // Nickname, rank/Elo (or ---), rating, signed Swing %, K, D.
    const [rank, grade, percent, kills, deaths] = tokens.slice(i + 1, i + 6);
    if (
      !/^(?:\d{1,5}|\d{1,2}[.,]\d{3}|---|—)$/.test(rank) ||
      !/^\d{1,2}[.,]\d{2}$/.test(grade) ||
      !percent.endsWith("%")
    )
      continue;
    const swing = swingPercent(percent);
    const rating = Number(grade.replace(",", "."));
    if (
      swing == null ||
      board[player.id] ||
      player.kills == null ||
      player.deaths == null ||
      kills !== String(player.kills) ||
      deaths !== String(player.deaths) ||
      (player.rating != null &&
        player.rating.toFixed(2) !== rating.toFixed(2)) ||
      (player.swing != null &&
        signedPercent(player.swing) !== signedPercent(swing))
    )
      return null;
    board[player.id] = { rating, swing };
  }
  return Object.keys(board).length === 10 ? board : null;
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
