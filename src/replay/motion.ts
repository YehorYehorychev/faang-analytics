import type { Frame, Round } from "./types";
export function interpolate(frames: Frame[], t: number) {
  let lo = 0,
    hi = frames.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = frames[lo],
    b = frames[hi];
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

// Use all events, even when the feed is filtered to a single duel. Treat
// simultaneous losses as one change. Omit ambiguous or missing snapshots.
export function aliveChange(rd: Round, at: number) {
  let frame = rd.frames.length - 1;
  while (frame >= 0 && rd.frames[frame].t >= at) frame--;
  const prior = rd.frames[frame];
  if (!prior || at - prior.t > 0.25) return;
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
