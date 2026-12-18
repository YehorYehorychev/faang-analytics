import type { Point } from "./types";

// Separate dense groups on small radars. Callers draw a leader back to the
// true coordinate. Never change the points used by heatmaps or predictions.
export function spreadPins(
  points: (Point | null)[],
  width: number,
  height: number,
  gap: number,
) {
  const pins = points.map((p) => (p ? { x: p.x, y: p.y } : null));
  const edge = gap / 2;
  for (let step = 0; step < 24; step++) {
    let moved = false;
    for (const [i, a] of pins.entries()) {
      if (!a) continue;
      for (const b of pins.slice(i + 1)) {
        if (!b) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy);
        if (d >= gap - 0.01) continue;
        const shift = (gap - d) / 2;
        const x = d ? dx / d : 1,
          y = d ? dy / d : 0;
        a.x -= x * shift;
        a.y -= y * shift;
        b.x += x * shift;
        b.y += y * shift;
        moved = true;
      }
      a.x = Math.min(width - edge, Math.max(edge, a.x));
      a.y = Math.min(height - edge, Math.max(edge, a.y));
    }
    if (!moved) break;
  }
  return pins;
}
