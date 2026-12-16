import type { Replay, Point, Round, Marker } from "./types";
import { W, H, visible, type Level, type Project } from "./map";
import { c4At, interpolate } from "./motion";
import { playerSide, sideColor, smokePaint, type Side } from "./sides";
import { drawC4 } from "./c4";
import { carrierBadge, placeNumbers, type BadgeOffsets } from "./badges";
import { effects, utilityOf } from "./loadout";
type Timer = { p: Point; label: string; color: string };
export { interpolate } from "./motion";
export { transform } from "./map";
export { defaults, heat } from "./heat";
const tau = Math.PI * 2;

type Pen = CanvasRenderingContext2D;
function dot(c: Pen, p: Point, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, tau);
  c.fill();
}
function line(c: Pen, a: Point, b: Point, w: number, color: string) {
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}
function glow(c: Pen, p: Point, r: number, color: string) {
  const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  g.addColorStop(0, color + "e0");
  g.addColorStop(0.64, color + "80");
  g.addColorStop(1, color + "00");
  c.fillStyle = g;
  c.fillRect(p.x - r, p.y - r, r * 2, r * 2);
}
const cap = (n: number, l: number, h: number) => Math.max(l, Math.min(h, n));
export type Box = Point & {
  w: number;
  h: number;
  anchor?: Point;
  time?: number;
  opacity?: number;
};
export function conflict(a: Box, b: Box) {
  return (
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 3 &&
    Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 3
  );
}
export function arrange(
  p: Point,
  w: number,
  h: number,
  used: Box[],
  up: number,
  prior?: Point,
) {
  let best: Box | undefined,
    score = Infinity;
  for (let r = 0; r <= 32; r++) {
    for (const sign of [-1, 1]) {
      const y = p.y + sign * (up + r * (h + 4));
      if (y < h / 2 + 2 || y > H - h / 2 - 2) continue;
      for (const dx of [0, -0.55, 0.55, -1.05, 1.05, -1.62, 1.62, -2.2, 2.2]) {
        const x = cap(p.x + dx * w, w / 2 + 3, W - w / 2 - 3);
        const b = { x, y, w, h };
        const cost =
          Math.hypot(x - p.x, y - p.y) +
          (sign === 1 ? 11 : 0) +
          (prior
            ? Math.min(36, Math.hypot(x - prior.x, y - prior.y)) * 0.66
            : 0);
        if (cost < score && !used.some((a) => conflict(a, b))) {
          score = cost;
          best = b;
        }
      }
    }
    if (score <= up + (r + 1) * (h + 4)) break;
  }
  if (best) used.push(best);
  return best;
}
// Keep the visible edge of the name close to its marker, even if the text
// is wide. A slot on the side can be closer than the next row above.
export function trackLabel(
  p: Point,
  w: number,
  h: number,
  used: Box[],
  up: number,
  last: Box | undefined,
  t: number,
): Box {
  const dt = t - (last?.time ?? -1);
  const anchor = { x: p.x, y: p.y };
  const at = (x: number, y: number): Box => ({
    x: cap(x, w / 2 + 3, W - w / 2 - 3),
    y: cap(y, h / 2 + 3, H - h / 2 - 3),
    w,
    h,
  });
  const gap = (b: Box) =>
    Math.hypot(
      Math.max(0, Math.abs(b.x - p.x) - w / 2),
      Math.max(0, Math.abs(b.y - p.y) - h / 2),
    );
  const maxGap = 2.8 * h;
  const free = (b: Box) => !used.some((a) => conflict(a, b));
  const ideal = at(p.x, p.y - up);
  const moving =
    last?.anchor &&
    w === last.w &&
    h === last.h &&
    dt >= 0 &&
    dt <= 0.28 &&
    Math.hypot(p.x - last.anchor.x, p.y - last.anchor.y) <= 90;
  const start =
    moving && last?.anchor
      ? at(p.x + (last.x - last.anchor.x), p.y + (last.y - last.anchor.y))
      : undefined;
  const visible = (b: Box, opacity: number) => {
    if (opacity > 0) used.push(b);
    return { ...b, anchor, time: t, opacity };
  };
  if ((!start || (start.x === ideal.x && start.y === ideal.y)) && free(ideal))
    return visible(
      ideal,
      start ? Math.min(1, (last?.opacity ?? 1) + dt * 10) : 1,
    );

  // Always score from the player. History breaks close ties but cannot
  // permanently pin a plate in a distant row after the crowd disperses.
  let best: Box | undefined,
    score = Infinity;
  const consider = (x: number, y: number) => {
    const b = at(x, y);
    const edge = gap(b);
    if (edge > maxGap) return;
    const cost =
      edge +
      0.37 * Math.hypot(b.x - p.x, b.y - p.y) +
      (b.y > p.y ? 0.3 * h : 0) +
      (start ? 1.5 * Math.hypot(b.x - start.x, b.y - start.y) : 0);
    if (cost < score && free(b)) {
      best = b;
      score = cost;
    }
  };
  consider(ideal.x, ideal.y);
  consider(p.x, p.y + up);

  for (const s of [-1, 1]) {
    const side = p.x + s * (w / 2 + up - h / 2);
    consider(side, p.y);
    for (const k of [-1, 1]) {
      consider(p.x + s * w * 0.46, p.y + k * up);
      consider(side, p.y + k * (h + 4));
    }
  }
  for (const b of used) {
    if (
      Math.abs(b.x - p.x) > b.w / 2 + w + maxGap ||
      Math.abs(b.y - p.y) > b.h / 2 + h + maxGap
    )
      continue;
    for (const s of [-1, 1]) {
      const x = b.x + s * ((w + b.w) / 2 + 4);
      const y = b.y + s * ((h + b.h) / 2 + 4);
      consider(p.x, y);
      consider(x, p.y);
      consider(x, p.y - up);
      consider(x, p.y + up);
      if (start) {
        consider(start.x, y);
        consider(x, start.y);
      }
    }
  }
  if (start) {
    const rest =
      Math.abs(start.y - p.y) >= h || Math.abs(start.x - p.x) < w / 2
        ? start.y <= p.y
          ? ideal
          : at(p.x, p.y + up)
        : at(p.x + Math.sign(start.x - p.x) * (w / 2 + up - h / 2), p.y);
    if (free(rest)) best = rest;
  }
  if (!best) return visible(start ?? ideal, 0);
  if (!start) return visible(best, 1);
  const distance = Math.hypot(best.x - start.x, best.y - start.y);
  const step = Math.min(dt, 0.045) * h * 12;
  const k = distance ? Math.min(1, step / distance) : 1;
  let next = at(
    start.x + (best.x - start.x) * k,
    start.y + (best.y - start.y) * k,
  );
  if ((!free(next) || gap(next) > maxGap) && distance > 0) {
    let closest = Infinity;
    for (let i = 0; i < 16; i++) {
      const angle = (i * tau) / 16;
      const b = at(
        start.x + step * Math.cos(angle),
        start.y + step * Math.sin(angle),
      );
      const d = Math.hypot(b.x - best.x, b.y - best.y);
      if (d < closest && d < distance - 0.01 && gap(b) <= maxGap && free(b)) {
        closest = d;
        next = b;
      }
    }
  }
  if (
    (!free(next) || gap(next) > maxGap) &&
    free(start) &&
    gap(start) <= maxGap
  )
    next = start;
  const alpha =
    free(next) && gap(next) <= maxGap
      ? Math.min(1, (last?.opacity ?? 1) + dt * 10)
      : 0;
  return visible(next, alpha);
}
function box(c: Pen, b: Box, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 5);
  c.fill();
}
function effect(
  c: Pen,
  e: Marker,
  t: number,
  project: Project,
  level: Level,
  map: string,
  timers: Timer[],
  me: number,
  scale: number,
  side?: Side,
) {
  const age = t - e.t;
  if (age < 0) return;
  const p = project(e);
  if (e.kind === "arc" && e.path?.length && t <= (e.end ?? e.t)) {
    const path = e.path;
    let i = 0;
    while (i < path.length && path[i].t < t) i++;
    if (!visible(level, path[Math.max(0, i - 1)] ?? e, map)) return;
    const a = i ? project(path[i - 1]) : p,
      b = project(path[i] ?? path.at(-1)!);
    const from = path[i - 1]?.t ?? e.t;
    const k = cap((t - from) / Math.max(0.001, (path[i]?.t ?? t) - from), 0, 1);
    const now = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    const utility = utilityOf(e.item);
    const color =
      utility === "SM"
        ? smokePaint(side).edge
        : utility
          ? effects[utility].color
          : "#e2e7ec";
    c.save();
    // The trail belongs to the thrower. Only the leading dot identifies the item.
    const trailScale = cap(scale, 0.38, 2.25);
    c.setLineDash([6 * trailScale, 5 * trailScale]);
    c.lineCap = "round";
    c.beginPath();
    for (let j = Math.max(0, i - 10); j < i; j++) {
      if (!visible(level, path[j], map)) continue;
      const q = project(path[j]);
      c.lineTo(q.x, q.y);
    }
    c.lineTo(now.x, now.y);
    c.strokeStyle = "#07101d99";
    c.lineWidth = 5 * trailScale;
    c.stroke();
    c.strokeStyle = sideColor(side);
    c.lineWidth = 2.8 * trailScale;
    c.stroke();
    c.restore();
    dot(c, now, 7 * trailScale, "#0c111d");
    dot(c, now, 5 * trailScale, color);
  } else if (e.kind === "fire" && age < 0.16) {
    const angle = (-(e.angle ?? 0) * Math.PI) / 180;
    const along = (n: number) => ({
      x: p.x + n * Math.cos(angle),
      y: p.y + n * Math.sin(angle),
    });
    const phase = age / 0.16;
    const tip = along(24 + 79 * (1 - (1 - phase) ** 3)),
      tail = along(12 + phase * 47);
    c.save();
    c.globalAlpha = (1 - phase) ** 0.72;
    const streak = c.createLinearGradient(tail.x, tail.y, tip.x, tip.y);
    streak.addColorStop(0, "#ffc46412");
    streak.addColorStop(0.82, "#ffcd62");
    streak.addColorStop(1, "#fffce6");
    c.lineCap = "round";
    c.strokeStyle = streak;
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(tail.x, tail.y);
    c.lineTo(tip.x, tip.y);
    c.stroke();
    glow(c, along(18), 18 * (1 - phase), "#ffbc5b");
    dot(c, tip, 2.4, "#ffeec5");
    c.restore();
  } else if (e.kind === "hit" && age < 0.32 && e.dest) {
    const q = project(e.dest);
    c.save();
    c.globalAlpha = 1 - age / 0.32;
    if (!/grenade|inferno|world|fall/.test(e.item ?? "")) {
      const g = c.createLinearGradient(p.x, p.y, q.x, q.y);
      g.addColorStop(0, "#fff0ba22");
      g.addColorStop(1, "#fff4c8");
      const travel = Math.min(1, age / 0.055);
      dot(
        c,
        { x: p.x + (q.x - p.x) * travel, y: p.y + (q.y - p.y) * travel },
        3.2,
        "#fffbed",
      );
      c.strokeStyle = g;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x + (q.x - p.x) * travel, p.y + (q.y - p.y) * travel);
      c.stroke();
    }
    glow(c, q, 26, "#ff5a40");
    const radius = 15 + age * 42;
    c.beginPath();
    c.lineWidth = 2.8;
    c.strokeStyle = "#ff8960";
    c.arc(q.x, q.y, radius, 0, tau);
    c.stroke();
    c.restore();
  } else if (e.kind === "death") {
    c.save();
    const k = Math.max(0.7, scale * 0.86);
    c.translate(p.x, p.y);
    c.scale(k, k);
    c.translate(-p.x, -p.y);
    if (e.target === me) {
      dot(c, p, 18, "#08111b");
      dot(c, p, 16, "white");
    }
    dot(c, p, 13, "#08111b");
    c.lineCap = "round";
    for (const dir of [-1, 1])
      line(
        c,
        { x: p.x - 7, y: p.y - 7 * dir },
        { x: p.x + 7, y: p.y + 7 * dir },
        4,
        sideColor(side),
      );
    c.restore();
  } else if (
    (e.kind === "flash" && age < 0.85) ||
    (e.kind === "he" && age < 0.72)
  ) {
    const flash = e.kind === "flash",
      utility = flash ? "FB" : "HE",
      hue = effects[utility].color;
    const progress = cap(age / (flash ? 0.85 : 0.72), 0, 1),
      wave = 1 - (1 - progress) ** 3;
    c.save();
    c.globalAlpha = (1 - progress) ** 1.2;
    glow(c, p, (flash ? 54 : 66) * wave + 10, hue);
    const radius = (flash ? 46 : 59) * wave + 6;
    c.lineWidth = 2.7;
    c.strokeStyle = hue;
    c.beginPath();
    c.arc(p.x, p.y, radius, 0, tau);
    c.stroke();
    if (flash) {
      for (let i = 0; i < 8; i++) {
        const angle = (i * tau) / 8,
          radial = (n: number) => ({
            x: p.x + n * Math.cos(angle),
            y: p.y + n * Math.sin(angle),
          });
        line(
          c,
          radial(4),
          radial((i % 2 ? 22 : 36) * (1 - progress) + 5),
          2.6,
          "#ffffe7",
        );
      }
    } else {
      for (let i = 0; i < 13; i++) {
        const angle = i * 2.4,
          radial = (n: number) => ({
            x: p.x + n * Math.cos(angle),
            y: p.y + n * Math.sin(angle),
          });
        const d = radius * (1 - 0.08 * (i % 6));
        line(
          c,
          radial(d * 0.69),
          radial(d),
          2.5,
          i % 3 ? "#ffca65" : "#fff3c8",
        );
      }
    }
    c.restore();
  } else if (e.kind === "decoy" && age < 1) {
    const color = effects.DC.color;
    c.save();
    // Staggered ripples read as sound even without the purple hue.
    c.lineWidth = 2.4;
    c.strokeStyle = color;
    for (const delay of [0, 0.22, 0.44]) {
      const phase = (age - delay) / 0.56;
      if (phase < 0 || phase >= 1) continue;
      c.globalAlpha = 1 - phase;
      c.beginPath();
      c.arc(p.x, p.y, 4 + 32 * phase, 0, tau);
      c.stroke();
    }
    c.restore();
  } else if (e.kind === "smoke" || e.kind === "burn") {
    const smoke = e.kind === "smoke";
    const remaining = (e.end ?? Infinity) - t;
    if (remaining <= 0) return;
    const grow = cap(0.3 + age * 1.6, 0.2, 1);
    const unit = Math.abs(project({ x: e.x + 20, y: e.y }).x - p.x);
    const radius = (smoke ? 8 : 6.5) * unit * grow;
    const cloud = smokePaint(side);
    const color = smoke ? cloud.edge : effects.MO.color;
    c.save();
    c.globalAlpha = Math.min(1, remaining) * 0.77;
    if (smoke && e.smokeCells?.length) {
      c.save();
      c.beginPath();
      for (const cell of e.smokeCells) {
        const q = project(cell);
        const x = p.x + (q.x - p.x) * grow,
          y = p.y + (q.y - p.y) * grow;
        c.moveTo(x + unit * grow, y);
        c.arc(x, y, unit * grow, 0, tau);
      }
      c.fillStyle = cloud.base + "c9";
      c.fill();
      c.clip();
      glow(c, p, radius * 1.25, cloud.light);
      c.restore();
    } else {
      for (let j = 0; j < 9; j++) {
        const a = (tau * j) / 9 + Math.sin(t * 0.7) * 0.12;
        glow(
          c,
          {
            x: p.x + radius * 0.53 * Math.cos(a),
            y: p.y + radius * 0.53 * Math.sin(a),
          },
          radius * (0.77 + 0.14 * Math.sin(j * 7 + t * (smoke ? 2 : 7))),
          smoke ? cloud.base : j % 2 ? "#ffcd52" : "#ff5d28",
        );
      }
      if (smoke) glow(c, p, radius * 0.9, cloud.light);
    }
    // A broken rim also identifies T smoke without relying on the tint.
    if (smoke && side === 2) c.setLineDash([7, 4]);
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(
      p.x,
      p.y,
      radius,
      -Math.PI / 2,
      -Math.PI / 2 + tau * (e.end ? remaining / (e.end - e.t) : 1),
    );
    c.stroke();
    c.restore();
    if (e.end != null)
      timers.push({ p, label: Math.ceil(remaining) + "s", color });
  } else if (e.kind === "bomb") {
    glow(c, p, 22 + 6 * Math.cos(age * 6), "#ff4a45");
    timers.push({ p, label: "C4", color: "#ff9393" });
  }
}
// Freeze a representative frame of the same FX pass used during playback.
// A plan has no recorded cloud cells, so use the replay's estimated footprint.
export function previewEffect(
  kind: "smoke" | "burn" | "flash" | "he",
  units: number,
  side?: Side,
) {
  const output = document.createElement("canvas");
  output.width = output.height = 400;
  const ctx = output.getContext("2d")!;
  ctx.scale(2, 2);
  effect(
    ctx,
    { kind, t: 0, by: -1, target: -1, x: 0, y: 0 },
    kind === "flash" || kind === "he" ? 0.24 : 1,
    ({ x, y }) => ({ x: 100 + x * units, y: 100 + y * units }),
    "all",
    "",
    [],
    -1,
    1,
    side,
  );
  return output.toDataURL();
}
export function cameraView(
  players: ReturnType<typeof interpolate>,
  round: Round,
  t: number,
  follow: number,
  project: Project,
  target: Point | undefined,
  zoom: number,
) {
  const tracked =
    players[follow] ??
    (follow >= 0
      ? round.events.find(
          (e) => e.kind === "death" && e.target === follow && e.t <= t,
        )
      : null);
  const center = tracked
    ? project(tracked)
    : (target ?? { x: W / 2, y: H / 2 });
  const dx = cap(W / 2 - zoom * center.x, W * (1 - zoom), 0),
    dy = cap(H / 2 - zoom * center.y, H * (1 - zoom), 0);
  return { dx, dy };
}
export function draw(
  c: Pen,
  bg: HTMLCanvasElement,
  project: Project,
  game: Replay,
  round: Round,
  t: number,
  follow: number,
  rival: number,
  previous: Map<number, Box>,
  zoom = 1,
  level: Level = "all",
  target?: Point,
  selfLabel = "You",
  showNames = true,
  offsets: BadgeOffsets = new Map(),
  planning = false,
) {
  const css =
    Math.min(c.canvas.clientWidth, (c.canvas.clientHeight * W) / H) || 850;
  const scale = cap(850 / css, 1, zoom > 1 ? 4.3 : 3.4) / zoom;
  c.save();
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
  const players = interpolate(round.frames, t);
  const { dx, dy } = cameraView(
    players,
    round,
    t,
    follow,
    project,
    target,
    zoom,
  );
  c.translate(dx, dy);
  c.scale(zoom, zoom);
  c.drawImage(bg, 0, 0, W, H);
  const timers: Timer[] = [];
  const blinded = new Map<number, number>();
  const confirmed = new Set(
    round.events
      .filter(
        (e) =>
          e.kind === "hit" &&
          e.by >= 0 &&
          e.t <= t &&
          t - e.t < 0.18 &&
          !/grenade|inferno|world|fall/.test(e.item ?? ""),
      )
      .map((e) => e.by),
  );
  for (const e of round.events) {
    if (
      e.t > t ||
      (e.kind !== "arc" && !visible(level, e, game.map)) ||
      (e.dest && !visible(level, e.dest, game.map))
    )
      continue;
    if (
      e.kind === "bomb" &&
      round.plant?.outcome &&
      round.plant.outcome.at <= t
    ) {
      const p = project(e),
        exploded = round.plant.outcome.kind === "exploded";
      glow(c, p, exploded ? 68 : 34, exploded ? "#ff8433" : "#5df5bc");
      c.beginPath();
      c.arc(p.x, p.y, exploded ? 49 : 24, 0, tau);
      c.strokeStyle = exploded ? "#ffb862" : "#5df5bc";
      c.lineWidth = 3;
      c.stroke();
      continue;
    }
    if (e.kind === "fire" && confirmed.has(e.by)) continue;
    if (e.kind === "blind" && e.end && e.end > t)
      blinded.set(e.target, (e.end - t) / (e.end - e.t));
    if (
      e.kind === "death" ||
      e.kind === "bomb" ||
      (e.end && e.end > t) ||
      t - e.t < 1 ||
      e.kind === "smoke" ||
      e.kind === "burn"
    )
      effect(
        c,
        e,
        t,
        project,
        level,
        game.map,
        timers,
        game.me,
        scale,
        playerSide(round.side, e.kind === "death" ? e.target : e.by),
      );
  }
  c.restore();
  c.save();
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
  const screen = (p: Point) => ({ x: p.x * zoom + dx, y: p.y * zoom + dy });
  const used: Box[] = [];
  const size = scale * zoom,
    r = 12 * size;
  const priority = (i: number) =>
    i === game.me ? 3 : i === follow ? 2 : i === rival ? 1 : 0;
  const ordered = players
    .map((p, i) => ({ p, i }))
    .filter((x) => x.p)
    .sort((a, b) => priority(b.i) - priority(a.i));
  const markers: { i: number; p: Box; point: Point; hue: string }[] = [];
  for (const { p, i } of ordered) {
    if (planning || !p || !visible(level, p, game.map)) continue;
    const pt = screen(project(p));
    if (pt.x < 0 || pt.x > W || pt.y < 0 || pt.y > H) continue;
    const d = 2 * r + (i === game.me ? 10 : 4) * size;
    const spot = { ...pt, w: d, h: d };
    const hue = sideColor(playerSide(round.side, i));
    markers.push({ i, p: spot, point: pt, hue });

    c.save();
    c.translate(spot.x, spot.y);
    c.rotate((-p.yaw * Math.PI) / 180);
    c.fillStyle = hue + "52";
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 46 * size, -0.4, 0.4);
    c.fill();
    c.fillStyle = hue;
    c.beginPath();
    c.moveTo(r, -6 * size);
    c.lineTo(22 * size, 0);
    c.lineTo(r, 6 * size);
    c.fill();
    c.restore();
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  const bomb = planning ? undefined : c4At(round, t);
  const dropped = bomb?.dropped;
  const raw =
    dropped && visible(level, dropped, game.map)
      ? screen(project(dropped))
      : undefined;
  const ground =
    raw && raw.x >= 0 && raw.x <= W && raw.y >= 0 && raw.y <= H
      ? raw
      : undefined;
  const positions = placeNumbers(
    markers,
    size,
    game.me,
    t,
    offsets,
    ground,
    bomb?.carrier,
  );
  const owner = markers.findIndex((m) => m.i === bomb?.carrier);
  const badge =
    owner >= 0
      ? carrierBadge(
          positions[owner],
          positions,
          size,
          offsets.get(markers[owner].i),
        )
      : ground;
  if (badge) {
    const d = (ground ? 35 : 25) * size;
    used.push({ ...badge, w: d, h: d });
  }
  markers.forEach(({ p, point, hue }, j) => {
    const badge = positions[j];
    p.x = badge.x;
    p.y = badge.y;
    used.push(p);
    if (Math.hypot(p.x - point.x, p.y - point.y) > r) {
      line(c, point, p, 3.8 * size, "#08111b");
      line(c, point, p, 1.8 * size, hue);
      dot(c, point, 3.4 * size, "#08111b");
      dot(c, point, 2.2 * size, hue);
      used.push({ ...point, w: 6 * size, h: 6 * size });
    }
  });
  // Resolve the complete layout first. Draw all leaders under the markers
  // and plates so that a late label cannot cross another player's text.
  const textFor = (i: number) =>
    i === game.me ? selfLabel + " · " + game.names[i] : game.names[i];
  const labels: { i: number; tag: Box; hue: string }[] = [];
  const badges: (Timer & { b: Box })[] = [];
  if (showNames)
    for (const { i, p, hue } of markers) {
      const label = textFor(i),
        height = 21 * size;
      c.font = "bold " + 15 * size + 'px "Onest Variable", Arial';
      const width = Math.min(
        165 * size,
        c.measureText(label).width + 14 * size,
      );
      const tag = trackLabel(
        p,
        width,
        height,
        used,
        r + height * 0.5 + 9,
        previous.get(i),
        t,
      );
      previous.set(i, tag);
      if (!tag.opacity) continue;
      labels.push({ i, tag, hue });
      c.save();
      c.globalAlpha = tag.opacity * 0.7;
      const edge = {
        x: cap(p.x, tag.x - width / 2 + 4, tag.x + width / 2 - 4),
        y: cap(p.y, tag.y - height / 2 + 3, tag.y + height / 2 - 3),
      };
      line(c, p, edge, 1.35, hue);
      c.restore();
    }
  for (const timer of timers) {
    const p = screen(timer.p);
    if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) continue;
    // Reserve a stable footprint as the countdown goes from 10 to 9.
    const b = arrange(p, 30 * size, 17 * size, used, 0);
    if (!b) continue;
    if (b.y !== p.y || b.x !== p.x) line(c, p, b, 1, timer.color);
    badges.push({ b, ...timer });
  }
  for (const { i, p, hue } of [...markers].reverse()) {
    const nearest = markers.reduce(
      (best, m) =>
        m.i === i ? best : Math.min(best, Math.hypot(p.x - m.p.x, p.y - m.p.y)),
      Infinity,
    );
    const radius = Math.max(r * 0.78, Math.min(r, nearest / 2 - size));
    if (i === game.me) {
      dot(c, p, radius + 6 * size, "#08111b");
      dot(c, p, radius + 4.6 * size, "white");
    }
    if (i !== game.me && (follow === i || rival === i)) {
      dot(c, p, radius + 4 * size, "#fff");
    }
    dot(c, p, radius + 1.9 * size, "#08111b");
    dot(c, p, radius, blinded.has(i) ? "#fffde0" : hue);
    c.font = "800 " + 1.18 * radius + 'px "Exo 2 Variable", Arial';
    c.fillStyle = "#071522";
    c.fillText(String(i + 1), p.x, p.y + 1);
    if (blinded.has(i)) {
      c.lineWidth = 2;
      c.strokeStyle = "#fff";
      c.beginPath();
      c.arc(p.x, p.y, r + 6, -tau / 4, tau * blinded.get(i)! - tau / 4);
      c.stroke();
    }
  }
  if (badge) drawC4(c, badge, size, !!ground);
  c.font = "bold " + 15 * size + 'px "Onest Variable", Arial';
  for (const { i, tag, hue } of labels) {
    const { w: width, h: height } = tag;
    const label = textFor(i);
    c.save();
    c.globalAlpha = tag.opacity ?? 1;
    const selected = follow === i || rival === i;
    if (selected)
      box(
        c,
        { ...tag, w: width + 2.8 * size, h: height + 2.8 * size },
        "white",
      );
    box(c, tag, i === game.me ? "#ffffff" : "#080e18");
    c.fillStyle = i === game.me ? "#08111b" : hue;
    c.fillText(label, tag.x, tag.y, width - 7);
    c.fillStyle =
      i === game.me
        ? players[i]!.hp < 25
          ? "#ab1724"
          : "#00679d"
        : players[i]!.hp < 25
          ? "#ff776b"
          : hue;
    c.fillRect(
      tag.x - width / 2 + 2,
      tag.y + height / 2 - 1,
      ((width - 4) * players[i]!.hp) / 100,
      2.3,
    );
    c.restore();
  }
  // A small text halo keeps the timer legible over smoke and floor textures.
  c.font = "bold " + 14 * size + 'px "Onest Variable", Arial';
  c.lineJoin = "round";
  c.lineWidth = 3.6 * size;
  c.strokeStyle = "#07101d";
  for (const { b, label, color } of badges) {
    c.fillStyle = color;
    c.strokeText(label, b.x, b.y + size * 0.55);
    c.fillText(label, b.x, b.y + size * 0.55);
  }
  c.restore();
  return used;
}
