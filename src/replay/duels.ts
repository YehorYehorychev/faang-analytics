import type { Marker, Round } from "./types";

export const tradeSeconds = 5;
export const entrySeconds = 10;

export function enemyKill(e: Marker) {
  return (
    e.kind === "death" &&
    e.by >= 0 &&
    e.by < 10 &&
    e.target >= 0 &&
    e.target < 10 &&
    e.by < 5 !== e.target < 5
  );
}

// The parser emits events in tick order. An ambiguous first tick cannot
// become an opening for a later player, even if we filter by that player.
export function openingKill(rd: Round) {
  const first = rd.events.find((e) => e.kind === "death");
  if (
    first &&
    enemyKill(first) &&
    !rd.events.some((e) => e !== first && e.kind === "death" && e.t === first.t)
  )
    return first;
}

export function tradeDelay(rd: Round, loss: Marker) {
  if (!enemyKill(loss)) return;
  const response = rd.events.find(
    (e) =>
      enemyKill(e) &&
      e.t > loss.t &&
      e.t <= loss.t + tradeSeconds &&
      e.target === loss.by &&
      e.by !== loss.target,
  );
  return response ? response.t - loss.t : undefined;
}
