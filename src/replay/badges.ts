import type { Point } from "./types";
import { W, H } from "./map";

type Offset = Point & { time: number };
export type BadgeOffsets = Map<number, Offset>;

// Positions and view cones always use the demo coordinates. Only the number
// badges separate. Work in screen space to keep the spacing stable at zoom.
export function placeNumbers(
  markers: readonly { i: number; point: Point }[],
  unit: number,
  me: number,
  time: number,
  offsets: BadgeOffsets,
) {
  const nodes = markers.map(({ i, point }) => {
    const prev = offsets.get(i);
    const dt = prev ? time - prev.time : Infinity;
    const prior = prev && dt >= 0 && dt < 0.28 ? prev : undefined;
    const decay = prior ? Math.exp(-dt * 18) : 0;
    const rim = (i === me ? 17 : 12) * unit;
    return {
      point,
      i,
      prior,
      dt,
      rim,
      x: point.x + (prior?.x ?? 0) * decay,
      y: point.y + (prior?.y ?? 0) * decay,
    };
  });
  // Start from the last offset so two players crossing do not swap badges
  // in a single frame. Break exact ties deterministically (e.g. at spawn).
  for (let k = 0; k < 8; k++) {
    let moved = false;
    for (let j = 0; j < nodes.length; j++) {
      const a = nodes[j];
      for (let n = 0; n < j; n++) {
        const b = nodes[n];
        const dx = a.x - b.x,
          dy = a.y - b.y;
        const min = a.rim + b.rim;
        if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue;
        const distance = Math.hypot(dx, dy);
        if (distance >= min - 0.02) continue;
        const angle = (a.i * 11 + b.i) * 2.4;
        const px =
          (distance ? dx / distance : Math.cos(angle)) * (min - distance);
        const py =
          (distance ? dy / distance : Math.sin(angle)) * (min - distance);
        const share = a.i === me ? 0 : b.i === me ? 1 : 0.5;
        a.x += px * share;
        a.y += py * share;
        b.x -= px * (1 - share);
        b.y -= py * (1 - share);
        moved = true;
      }
    }
    if (!moved) break;
  }
  offsets.clear();
  return nodes.map(({ point, i, x, y, prior, dt, rim }) => {
    let dx = x - point.x,
      dy = y - point.y;
    const len = Math.hypot(dx, dy);
    const fraction = len > 0 ? Math.min(1, (31 * unit) / len) : 1;
    dx *= fraction;
    dy *= fraction;
    if (prior) {
      const step = Math.hypot(dx - prior.x, dy - prior.y);
      const move = step > 0 ? Math.min(1, (dt * 225 * unit) / step) : 1;
      dx = prior.x + (dx - prior.x) * move;
      dy = prior.y + (dy - prior.y) * move;
    }
    if (Math.hypot(dx, dy) < 0.05) dx = dy = 0;
    offsets.set(i, { x: dx, y: dy, time });
    return {
      x: Math.max(rim, Math.min(W - rim, point.x + dx)),
      y: Math.max(rim, Math.min(H - rim, point.y + dy)),
    };
  });
}
