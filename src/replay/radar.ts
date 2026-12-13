import type { Replay, Point, Round, Marker } from "./types";
import { W, H, visible, type Level, type Project } from "./map";
import { interpolate } from "./motion";
import { effects, utilityOf, type Utility } from "./loadout";
type Tag = {
  p: Point;
  label: string;
  color: string;
  utility?: Utility;
  centered?: boolean;
  owner?: number;
};
const glyphs = new Map<Utility, Path2D>();
function paintTag(c: Pen, id: Utility, b: Box, size: number) {
  let icon = glyphs.get(id);
  if (!icon) {
    icon = new Path2D(effects[id].shape);
    glyphs.set(id, icon);
  }
  c.save();
  c.translate(b.x - b.w / 2 + 4 * size, b.y - 8 * size);
  c.scale((16 * size) / 24, (16 * size) / 24);
  c.strokeStyle = effects[id].color;
  c.lineWidth = 2.6;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke(icon);
  c.restore();
}
export { interpolate } from "./motion";
export { transform } from "./map";
export { defaults, heat } from "./heat";
const tau = Math.PI * 2;
const ink = ["#63caff", "#ffb954"];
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
// Carry a tag with its owner. Push it only as far as the nearest free edge.
// Never jump across a teammate just because the default slot became occupied.
export function trackLabel(
  p: Point,
  w: number,
  h: number,
  used: Box[],
  up: number,
  last: Box | undefined,
  t: number,
): Box | undefined {
  const dt = t - (last?.time ?? -1);
  const anchor = { x: p.x, y: p.y };
  if (
    !last?.anchor ||
    dt < 0 ||
    dt > 0.28 ||
    Math.hypot(p.x - last.anchor.x, p.y - last.anchor.y) > 90
  ) {
    const box = arrange(p, w, h, used, up);
    return box && { ...box, anchor, time: t, opacity: 1 };
  }
  const start = {
    x: last.x + p.x - last.anchor.x,
    y: last.y + p.y - last.anchor.y,
    w,
    h,
  };
  const clamp = (a: Box) => ({
    ...a,
    x: cap(a.x, w / 2 + 3, W - w / 2 - 3),
    y: cap(a.y, h / 2 + 3, H - h / 2 - 3),
  });
  const ease = 1 - Math.exp(-4 * dt);
  const ideal = { x: p.x, y: p.y - up };
  const near = clamp({
    ...start,
    x: start.x + (ideal.x - start.x) * ease,
    y: start.y + (ideal.y - start.y) * ease,
  });
  const open = (q: Box) => !used.some((b) => conflict(b, q));
  // Start moving before a name actually collides. Leave the final few
  // pixels as a buffer while easing toward a free slot.
  const tight = (b: Box, q: Box) =>
    Math.abs(b.x - q.x) < (b.w + q.w) / 2 + 7 &&
    Math.abs(b.y - q.y) < (b.h + q.h) / 2 + 7;
  const spacious = (q: Box) => !used.some((b) => tight(b, q));
  let goal: Box | undefined;
  if (spacious(near)) goal = near;
  else {
    const options = [clamp(start)];
    for (const b of used) {
      if (!tight(b, near) && !tight(b, start)) continue;
      for (const d of [-1, 1]) {
        options.push(
          clamp({ ...near, x: b.x + d * ((b.w + w) / 2 + 7.5) }),
          clamp({ ...near, y: b.y + d * ((b.h + h) / 2 + 7.5) }),
        );
      }
    }
    const cost = (a: Box) =>
      Math.hypot(a.x - start.x, a.y - start.y) +
      0.15 * Math.hypot(a.x - ideal.x, a.y - ideal.y);
    goal =
      options.filter(spacious).sort((a, b) => cost(a) - cost(b))[0] ??
      options.filter(open).sort((a, b) => cost(a) - cost(b))[0] ??
      arrange(p, w, h, [...used], up, start);
  }
  if (!goal) return;
  const dist = Math.hypot(goal.x - start.x, goal.y - start.y);
  const ratio = dist ? Math.min(1, (Math.min(dt, 0.045) * h * 12) / dist) : 1;
  let next = clamp({
    ...start,
    x: start.x + (goal.x - start.x) * ratio,
    y: start.y + (goal.y - start.y) * ratio,
  });
  // If a straight path to the slot crosses another name, slide along the
  // available edge first. Never displace player coordinates to make room.
  if (!open(next) && dist > 0) {
    const step = ratio * dist;
    let best = Infinity;
    for (let i = 0; i < 16; i++) {
      const angle = (i * tau) / 16;
      const candidate = clamp({
        ...start,
        x: start.x + step * Math.cos(angle),
        y: start.y + step * Math.sin(angle),
      });
      if (!open(candidate)) continue;
      const cost = Math.hypot(candidate.x - goal.x, candidate.y - goal.y);
      if (cost < best) {
        next = candidate;
        best = cost;
      }
    }
  }
  const free = open(next);
  const opacity = free ? Math.min(1, (last.opacity ?? 1) + dt * 9) : 0;
  if (free) used.push(next);
  return { ...next, anchor, opacity, time: t };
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
  timers: Tag[],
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
    const color = utility ? effects[utility].color : "#e2e7ec";
    c.save();
    c.strokeStyle = color;
    c.setLineDash([5, 4]);
    c.lineWidth = 2.5;
    c.beginPath();
    for (let j = Math.max(0, i - 10); j < i; j++) {
      if (!visible(level, path[j], map)) continue;
      const q = project(path[j]);
      c.lineTo(q.x, q.y);
    }
    c.lineTo(now.x, now.y);
    c.stroke();
    c.restore();
    dot(c, now, 7, "#0c111d");
    dot(c, now, 5, color);
    if (utility)
      timers.push({
        p: now,
        color,
        label: effects[utility].label,
        utility,
        owner: e.by >= 0 ? e.by : undefined,
      });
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
    c.globalAlpha = age < 3 ? 1 : 0.66;
    dot(c, p, 13, "#121824");
    c.lineCap = "round";
    for (const dir of [-1, 1])
      line(
        c,
        { x: p.x - 7, y: p.y - 7 * dir },
        { x: p.x + 7, y: p.y + 7 * dir },
        4,
        ink[Number(e.target >= 5)],
      );
    c.restore();
  } else if (
    (e.kind === "flash" && age < 0.85) ||
    (e.kind === "he" && age < 0.72)
  ) {
    const flash = e.kind === "flash",
      utility = flash ? "FB" : "HE",
      hue = effects[utility].color;
    timers.push({ p, color: hue, label: effects[utility].label, utility });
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
    timers.push({ p, color, label: effects.DC.label, utility: "DC" });
    c.save();
    c.globalAlpha = 1 - age;
    c.lineWidth = 2;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(p.x, p.y, 4 + 32 * age, 0, tau);
    c.stroke();
    c.restore();
  } else if (e.kind === "smoke" || e.kind === "burn") {
    const smoke = e.kind === "smoke";
    const remaining = (e.end ?? Infinity) - t;
    if (remaining < 0) return;
    const grow = cap(0.3 + age * 1.6, 0.2, 1);
    const unit = Math.abs(project({ x: e.x + 20, y: e.y }).x - p.x);
    const radius = (smoke ? 8 : 6.5) * unit * grow;
    const utility = smoke ? "SM" : "MO";
    const color = effects[utility].color;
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
      c.fillStyle = "#acbfd1ba";
      c.fill();
      c.clip();
      glow(c, p, radius * 1.25, "#cedce9");
      c.restore();
    } else
      for (let j = 0; j < 9; j++) {
        const a = (tau * j) / 9 + Math.sin(t * 0.7) * 0.12;
        glow(
          c,
          {
            x: p.x + radius * 0.53 * Math.cos(a),
            y: p.y + radius * 0.53 * Math.sin(a),
          },
          radius * (0.77 + 0.14 * Math.sin(j * 7 + t * (smoke ? 2 : 7))),
          smoke ? "#afbecd" : j % 2 ? "#ffcd52" : "#ff5d28",
        );
      }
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
    timers.push({
      p,
      utility,
      centered: age >= 1.1,
      label:
        (age < 1.1 || !e.end ? (smoke ? "SMOKE" : "FIRE") : "") +
        (e.end ? " " + Math.ceil(remaining) + "s" : ""),
      color,
    });
  } else if (e.kind === "bomb") {
    glow(c, p, 22 + 6 * Math.cos(age * 6), "#ff4a45");
    timers.push({ p, label: "C4", color: "#ff9393" });
  }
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
) {
  const css =
    Math.min(c.canvas.clientWidth, (c.canvas.clientHeight * W) / H) || 850;
  const scale = cap(850 / css, 1, 1.78) / zoom;
  c.save();
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
  const players = interpolate(round.frames, t);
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
  c.translate(dx, dy);
  c.scale(zoom, zoom);
  c.drawImage(bg, 0, 0, W, H);
  const timers: Tag[] = [];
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
      effect(c, e, t, project, level, game.map, timers);
  }
  c.restore();
  c.save();
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
  const screen = (p: Point) => ({ x: p.x * zoom + dx, y: p.y * zoom + dy });
  const used: Box[] = [];
  const size = scale * zoom,
    r = 12 * size;
  const ordered = players
    .map((p, i) => ({ p, i }))
    .filter((x) => x.p)
    .sort(
      (a, b) =>
        Number(b.i === follow || b.i === game.me) -
        Number(a.i === follow || a.i === game.me),
    );
  const markers: { i: number; p: Box; point: Point; hue: string }[] = [];
  for (const { p, i } of ordered) {
    if (!p || !visible(level, p, game.map)) continue;
    const pt = screen(project(p));
    if (pt.x < 0 || pt.x > W || pt.y < 0 || pt.y > H) continue;
    const d = 2 * r + 2;
    const spot = { ...pt, w: d, h: d };
    used.push(spot);
    const hue = ink[Number(i >= 5)];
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
  // Resolve the complete layout first. Draw all leaders under the markers
  // and plates so that a late label cannot cross another player's text.
  const labels: { i: number; tag: Box; hue: string }[] = [];
  const badges: (Tag & { b: Box })[] = [];
  for (const { i, p, hue } of markers) {
    const label = game.names[i],
      height = 21 * size;
    c.font = "bold " + 15 * size + "px Arial";
    const width = Math.min(165 * size, c.measureText(label).width + 14 * size);
    const tag = trackLabel(
      p,
      width,
      height,
      used,
      r + height * 0.5 + 9,
      previous.get(i),
      t,
    );
    if (!tag) continue;
    previous.set(i, tag);
    if (!tag.opacity) continue;
    labels.push({ i, tag, hue });
    c.save();
    c.globalAlpha = tag.opacity * 0.7;
    line(c, p, tag, 1.35, hue);
    c.restore();
  }
  for (const timer of timers) {
    const p = screen(timer.p);
    if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) continue;
    c.font = "bold " + 14 * size + "px Arial";
    const w =
      c.measureText(timer.label.trim()).width +
      ((timer.utility ? 28 : 13) + (timer.owner == null ? 0 : 19)) * size;
    const b = arrange(
      p,
      w,
      22 * size,
      used,
      timer.utility && !timer.centered ? 23 * size : 0,
    );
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
    const radius = Math.max(r * 0.7, Math.min(r, nearest / 2 - 1));
    const highlight = follow === i || rival === i;
    if (highlight || i === game.me)
      dot(c, p, radius + 4, highlight ? "#ffffff" : "#fafafaab");
    dot(c, p, radius + 2, "#08111b");
    dot(c, p, radius, blinded.has(i) ? "#fffde0" : hue);
    c.font = "800 " + 1.18 * radius + "px Arial";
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
  c.font = "bold " + 15 * size + "px Arial";
  for (const { i, tag, hue } of labels) {
    const { w: width, h: height } = tag;
    const label = game.names[i];
    c.save();
    c.globalAlpha = tag.opacity ?? 1;
    box(c, tag, follow === i ? "#f6f9ff" : "#080e18f2");
    c.fillStyle = follow === i ? "#101823" : hue;
    c.fillText(label, tag.x, tag.y, width - 7);
    c.fillStyle = players[i]!.hp < 25 ? "#ff6054" : hue;
    c.fillRect(
      tag.x - width / 2 + 2,
      tag.y + height / 2 - 1,
      ((width - 4) * players[i]!.hp) / 100,
      2.3,
    );
    c.restore();
  }
  for (const { b, label, color, utility, owner } of badges) {
    box(c, b, "#09111bf5");
    c.strokeStyle = color + "a8";
    c.lineWidth = 1.15 * size;
    c.stroke();
    if (utility) paintTag(c, utility, b, size);
    c.font = "bold " + 14 * size + "px Arial";
    c.fillStyle = color;
    c.fillText(
      label.trim(),
      b.x + (owner != null ? -0.5 : utility ? 9 : 0) * size,
      b.y + size * 0.55,
    );
    if (owner != null) {
      const pos = { x: b.x + b.w / 2 - 12 * size, y: b.y };
      dot(c, pos, 8 * size, ink[Number(owner >= 5)]);
      c.font = "bold " + 11.75 * size + "px Arial";
      c.fillStyle = "#08111a";
      c.fillText(String(owner + 1), pos.x, pos.y + 0.4 * size);
    }
  }
  c.restore();
  return used;
}
