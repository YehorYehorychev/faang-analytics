import type { Point } from "./types";
import { W, H } from "./map";

type Offset = Point & { time: number; c4Slot?: number };
export type BadgeOffsets = Map<number, Offset>;

// Positions and view cones always use the demo coordinates. Only the number
// badges separate. Work in screen space to keep the spacing stable at zoom.
export function placeNumbers(
  markers: readonly { i: number; point: Point }[],
  unit: number,
  me: number,
  time: number,
  offsets: BadgeOffsets,
  ground?: Point,
  carrier?: number,
) {
  // A loose C4 is fixed at the recorded location. Number tags can yield
  // space to it, including the highlighted player standing directly over it.
  const items = ground ? [{ i: -1, point: ground }, ...markers] : markers;
  const nodes = items.map(({ i, point }) => {
    const prev = offsets.get(i);
    const dt = prev ? time - prev.time : Infinity;
    const prior = prev && dt >= 0 && dt < 0.28 ? prev : undefined;
    const decay = prior ? Math.exp(-dt * 18) : 0;
    const rim =
      (i === -1 ? 16 : i === carrier ? 19 : i === me ? 17 : 12) * unit;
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
        const share = b.i === -1 ? 1 : a.i === me ? 0 : b.i === me ? 1 : 0.5;
        a.x += px * share;
        a.y += py * share;
        b.x -= px * (1 - share);
        b.y -= py * (1 - share);
        moved = true;
      }
    }
    if (!moved) break;
  }
  if (ground) nodes.shift();
  offsets.clear();
  const placed = nodes.map(({ point, i, x, y, prior, dt, rim }) => {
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
    offsets.set(i, {
      x: dx,
      y: dy,
      time,
      c4Slot: i === carrier ? prior?.c4Slot : undefined,
    });
    return {
      x: Math.max(rim, Math.min(W - rim, point.x + dx)),
      y: Math.max(rim, Math.min(H - rim, point.y + dy)),
    };
  });
  if (ground) clearGlyph(placed, ground, unit, 23);
  return placed;
}

// A fresh drop can appear under a number faster than the eased offsets
// can move. Protect the digits without moving the item or the view cone.
function clearGlyph(
  numbers: readonly Point[],
  center: Point,
  unit: number,
  gap: number,
  owner?: Point,
) {
  for (const p of numbers) {
    if (p === owner) continue;
    const dx = p.x - center.x,
      dy = p.y - center.y;
    if (Math.hypot(dx, dy) >= gap * unit) continue;
    const angle = Math.atan2(dy, dx);
    const margin = 12 * unit;
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = angle + (turn * Math.PI) / 4;
      const x = center.x + gap * unit * Math.cos(a);
      const y = center.y + gap * unit * Math.sin(a);
      if (x >= margin && x <= W - margin && y >= margin && y <= H - margin) {
        p.x = x;
        p.y = y;
        break;
      }
    }
  }
}

// Prefer the lower right so the name above the marker stays in place.
// Keep a clear slot until another number or the viewport forces a change.
const slots = [
  [14, 13],
  [-14, 13],
  [14, -13],
  [-14, -13],
  [20, 0],
  [-20, 0],
  [0, 20],
  [0, -20],
];
export function carrierBadge(
  owner: Point,
  others: readonly Point[],
  unit: number,
  offset?: Offset,
) {
  let best = 0,
    score = -Infinity;
  const at = (i: number) => ({
    x: owner.x + slots[i][0] * unit,
    y: owner.y + slots[i][1] * unit,
  });
  for (let i = 0; i < slots.length; i++) {
    const { x, y } = at(i);
    let gap = Math.min(x, y, W - x, H - y) / unit - 11;
    for (const other of others) {
      if (other !== owner)
        gap = Math.min(gap, Math.hypot(x - other.x, y - other.y) / unit - 25);
    }
    const fit = Math.min(gap, 0) + (offset?.c4Slot === i ? 1.5 : 0);
    if (fit > score) {
      score = fit;
      best = i;
    }
  }
  if (offset) offset.c4Slot = best;
  const icon = at(best);
  clearGlyph(others, icon, unit, 20, owner);
  return icon;
}
