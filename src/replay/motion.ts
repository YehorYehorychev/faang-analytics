import type { Frame, Round } from "./types";
function frameIndex(frames: Frame[], t: number) {
  let lo = 0,
    hi = frames.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Ownership is discrete. Interpolate only between consecutive loose samples,
// never towards the player who will pick the item up.
export function c4At(round: Round, t: number) {
  if ((round.plant && t >= round.plant.at) || !round.frames.length) return;
  const i = frameIndex(round.frames, t);
  const frame = round.frames[i];
  if (t < frame.t) return;
  const carrier = frame.players.findIndex((p) => p?.c4);
  if (carrier >= 0) return { carrier };
  const a = frame.droppedC4;
  if (!a) return;
  const next = round.frames[i + 1],
    b = next?.droppedC4;
  if (
    !b ||
    next.t <= frame.t ||
    next.t - frame.t > 0.25 ||
    Math.hypot(a.x - b.x, a.y - b.y) > 100
  )
    return { dropped: a };
  const k = (t - frame.t) / (next.t - frame.t);
  return {
    dropped: {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      z: a.z != null && b.z != null ? a.z + (b.z - a.z) * k : a.z,
    },
  };
}

export function interpolate(frames: Frame[], t: number) {
  const lo = frameIndex(frames, t);
  const a = frames[lo],
    b = frames[lo + 1];
  if (!b) return a.players;
  const k = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)));
  return a.players.map((p, i) => {
    const q = b.players[i];
    if (!p || !q || Math.hypot(p.x - q.x, p.y - q.y) > 100) return p;
    return {
      ...p,
      x: p.x + (q.x - p.x) * k,
      y: p.y + (q.y - p.y) * k,
      z: p.z != null && q.z != null ? p.z + (q.z - p.z) * k : p.z,
      hp: p.hp,
      yaw: p.yaw + (((q.yaw - p.yaw + 540) % 360) - 180) * k,
    };
  });
}

// Use the last recent frame strictly before the event. The tick of a
// death can already have removed the player from the live roster.
export function frameBefore(rd: Round, at: number) {
  let lo = 0,
    hi = rd.frames.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rd.frames[mid].t < at) lo = mid + 1;
    else hi = mid;
  }
  const prior = rd.frames[lo - 1];
  if (prior && at - prior.t <= 0.25) return prior;
}

// Use all events, even when the feed is filtered to a single duel. Treat
// simultaneous losses as one change. Omit ambiguous or missing snapshots.
export function aliveChange(rd: Round, at: number) {
  const prior = frameBefore(rd, at);
  if (!prior) return;
  const alive = prior.players.map(Boolean);
  const count = () => [
    alive.slice(0, 5).filter(Boolean).length,
    alive.slice(5).filter(Boolean).length,
  ];
  const losses = new Set<number>();
  for (const event of rd.events) {
    if (event.kind !== "death" || event.t < prior.t || event.t > at) continue;
    if (event.target < 0) return;
    if (event.t < at) alive[event.target] = false;
    else losses.add(event.target);
  }
  if (!losses.size) return;
  const before = count();
  for (const i of losses) {
    if (!alive[i]) return;
    alive[i] = false;
  }
  return { before, after: count() };
}
