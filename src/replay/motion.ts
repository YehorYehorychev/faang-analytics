import type { Frame } from "./types";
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
