import { kd, kda, ratio, type Member } from "./model";
import { duelResult, teamPerformance } from "./performance";

export type Value = number | null | undefined;
export type Direction = "higher" | "neutral";
export type Precision = 0 | 1 | 2 | "%";
export type Edge = "ahead" | "behind" | undefined;

// Compare what a player can see. A hidden fraction must never break a tie.
export function reading(value: Value, precision: Precision) {
  if (value == null || !Number.isFinite(value))
    return { text: "N/A", value: null };
  const text =
    precision === "%"
      ? String(Math.round(value * 100))
      : value.toFixed(precision);
  return { text: precision === "%" ? text + "%" : text, value: Number(text) };
}

export function comparePair(
  values: Value[],
  precision: Precision,
  direction: Direction = "higher",
) {
  const pair = [reading(values[0], precision), reading(values[1], precision)];
  const [a, b] = pair.map((v) => v.value);
  const lead =
    direction === "neutral" || a === null || b === null || a === b
      ? null
      : a > b
        ? 0
        : 1;
  return pair.map((v, i) => ({
    ...v,
    edge: (lead === null ? undefined : i === lead ? "ahead" : "behind") as Edge,
  }));
}

// Ratios are taken from summed counts. A zero-death player still contributes
// kills and assists to the team. Missing one field only hides that metric.
export function matchLine(players: Member[], individual: boolean) {
  const valid =
    players.length === (individual ? 1 : 5) &&
    new Set(players.map((p) => p.id)).size === players.length;
  function sum(key: "kills" | "deaths" | "assists" | "adr" | "rating") {
    if (
      !valid ||
      players.some((p) => p[key] == null || !Number.isFinite(p[key]))
    )
      return null;
    return players.reduce((n, p) => n + p[key]!, 0);
  }
  const kills = sum("kills"),
    deaths = sum("deaths"),
    assists = sum("assists");
  const combat = { kills, deaths, assists, adr: null, hs: null, rounds: null };
  const utility =
    individual && valid
      ? players[0]
      : teamPerformance(individual ? [] : players);
  return {
    adr: ratio(sum("adr"), players.length),
    rating: ratio(sum("rating"), players.length),
    kd: kd(combat),
    kda: kda(combat),
    assists,
    flashes: utility.flashes,
    blinds: utility.flashed,
    damage: utility.utility,
    perFlash: ratio(utility.flashed, utility.flashes),
    openings: duel(utility.entries, utility.attempts),
    solo: duel(utility.won1v1, utility.played1v1),
    oneTwo: duel(utility.won1v2, utility.played1v2),
  };
}
export function duel(won: Value, attempts: Value) {
  const valid = duelResult(won, attempts);
  return {
    rate: valid && attempts ? won! / attempts : null,
    count: valid?.count,
  };
}
