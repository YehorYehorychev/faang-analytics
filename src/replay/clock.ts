import type { Round } from "./types";

function minutes(n: number) {
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
export const tenths = (n: number) =>
  (Math.ceil(Math.max(0, n) * 10 - 1e-8) / 10).toFixed(1);

// This function depends only on replay time. The displayed outcome and
// interrupted attempts must never leak ahead of the playhead.
export type RoundClock = {
  mode: "roundClock" | "elapsedTime" | "plantClock";
  display: string;
  placing?: boolean;
  outcome?: "defused" | "exploded";
  attempt?: {
    player: number;
    interrupted: boolean;
    progress?: number;
    left?: string;
    margin?: number;
  };
};
export function clockAt(round: Round, t: number): RoundClock {
  const { limit, plant } = round;
  if (!plant || t < plant.at) {
    const timer: RoundClock = {
      mode: limit ? "roundClock" : "elapsedTime",
      display: limit
        ? minutes(Math.ceil(Math.max(0, limit - t)))
        : "+" + minutes(Math.floor(t)),
    };
    const placements = round.placements;
    if (!placements) return timer;
    let i = placements.length - 1;
    while (i >= 0 && placements[i].at > t) i--;
    const a = placements[i];
    if (!a || (a.stopped == null && !a.length)) return timer;
    const interrupted = a.stopped != null && a.stopped <= t;
    if (interrupted && t - a.stopped! > 1.3) return timer;
    // Keep the cancellation hidden until its recorded time. Missing duration
    // means status only, never a countdown with a guessed starting value.
    timer.placing = true;
    timer.attempt = {
      player: a.player,
      interrupted,
      progress: a.length ? Math.min(1, (t - a.at) / a.length) : undefined,
      left: a.length ? tenths(a.at + a.length - t) : undefined,
    };
    return timer;
  }
  const deadline = plant.length != null ? plant.at + plant.length : undefined;
  const outcome =
    plant.outcome && t >= plant.outcome.at ? plant.outcome.kind : undefined;
  const remaining =
    deadline != null ? deadline - (outcome ? plant.outcome!.at : t) : undefined;
  const display = remaining == null ? "C4" : tenths(remaining);
  let i = plant.attempts.length - 1;
  while (i >= 0 && plant.attempts[i].at > t) i--;
  const attempt = plant.attempts[i];
  const timer = { mode: "plantClock" as const, display, outcome };
  if (!attempt) return timer;
  const interrupted = attempt.stopped != null && attempt.stopped <= t;
  if (interrupted && (outcome || t - attempt.stopped! > 1.3)) return timer;
  const until =
    attempt.length != null ? attempt.at + attempt.length : undefined;
  const at = interrupted ? attempt.stopped! : t;
  const margin =
    until != null && deadline != null ? deadline - until : undefined;
  return {
    ...timer,
    attempt: {
      player: attempt.player,
      interrupted,
      progress: attempt.length
        ? Math.min(1, (at - attempt.at) / attempt.length)
        : undefined,
      left: until != null ? tenths(until - at) : undefined,
      margin,
    },
  };
}
