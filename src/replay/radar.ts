import type { Replay, Point, Round, Marker } from "./types";
import { W, H, visible, type Level, type Project } from "./map";
import { interpolate } from "./motion";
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
export type Box = Point & { w: number; h: number; anchor?: Point };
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
  timers: { p: Point; label: string; color: string }[],
) {
  const age = t - e.t;
  if (age < 0) return;
  const p = project(e);
  if (e.kind === "arc" && e.path?.length && t <= (e.end ?? e.t)) {
    const path = e.path;
    let i = 0;
    while (i < path.length && path[i].t < t) i++;
    const a = i ? project(path[i - 1]) : p,
      b = project(path[i] ?? path.at(-1)!);
    const from = path[i - 1]?.t ?? e.t;
    const k = cap((t - from) / Math.max(0.001, (path[i]?.t ?? t) - from), 0, 1);
    const now = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    const color = e.item?.includes("smoke")
      ? "#c8ddee"
      : e.item?.includes("flash")
        ? "#fff6a3"
        : "#ff9765";
    c.save();
    c.strokeStyle = color;
    c.setLineDash([5, 4]);
    c.lineWidth = 2.5;
    c.beginPath();
    for (let j = Math.max(0, i - 10); j < i; j++) {
      const q = project(path[j]);
      c.lineTo(q.x, q.y);
    }
    c.lineTo(now.x, now.y);
    c.stroke();
    c.restore();
    dot(c, now, 7, "#0c111d");
    dot(c, now, 5, color);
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
      c.strokeStyle = g;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(q.x, q.y);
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
      hue = flash ? "#fffad0" : "#ff8546";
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
  } else if (e.kind === "smoke" || e.kind === "burn") {
    const smoke = e.kind === "smoke";
    const remaining = (e.end ?? Infinity) - t;
    if (remaining < 0) return;
    const radius = (smoke ? 32 : 26) * cap(0.3 + age * 1.6, 0.2, 1);
    const color = smoke ? "#b2c3d3" : "#ff9550";
    c.save();
    c.globalAlpha = Math.min(1, remaining) * 0.77;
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
      label: e.end ? Math.ceil(remaining) + "s" : smoke ? "S" : "F",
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
) {
  const css =
    Math.min(c.canvas.clientWidth, (c.canvas.clientHeight * W) / H) || 850;
  const scale = cap(850 / css, 1, 1.78) / zoom;
  c.save();
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
  const players = interpolate(round.frames, t);
  const center =
    follow >= 0 && players[follow]
      ? project(players[follow]!)
      : { x: W / 2, y: H / 2 };
  const dx = cap(W / 2 - zoom * center.x, W * (1 - zoom), 0),
    dy = cap(H / 2 - zoom * center.y, H * (1 - zoom), 0);
  c.translate(dx, dy);
  c.scale(zoom, zoom);
  c.drawImage(bg, 0, 0, W, H);
  const timers: { p: Point; label: string; color: string }[] = [];
  const blinded = new Map<number, number>();
  for (const e of round.events) {
    if (e.t > t || !visible(level, e) || (e.dest && !visible(level, e.dest)))
      continue;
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
      effect(c, e, t, project, timers);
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
    if (!p || !visible(level, p)) continue;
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
  for (const { i, p, hue } of markers) {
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
  for (const { i, p, hue } of markers) {
    const label = game.names[i],
      height = 21 * size;
    c.font = "bold " + 15 * size + "px Arial";
    const width = Math.min(165 * size, c.measureText(label).width + 14 * size);
    const last = previous.get(i);
    const up = r + height * 0.5 + 6;
    const dx = p.x - (last?.anchor?.x ?? p.x),
      dy = p.y - (last?.anchor?.y ?? p.y);
    const carried =
      last && Math.hypot(dx, dy) < 64 * size
        ? { x: last.x + dx, y: last.y + dy, w: width, h: height }
        : undefined;
    let tag: Box | undefined;
    if (
      carried &&
      carried.x > width / 2 &&
      carried.x < W - width / 2 &&
      carried.y > height / 2 &&
      carried.y < H - height / 2 &&
      !used.some((a) => conflict(a, carried))
    ) {
      const eased = {
        ...carried,
        x: carried.x + (p.x - carried.x) * 0.11,
        y: carried.y + (p.y - up - carried.y) * 0.11,
      };
      tag = used.some((a) => conflict(a, eased)) ? carried : eased;
      used.push(tag);
    } else tag = arrange(p, width, height, used, up, carried);
    if (!tag) continue;
    previous.set(i, { ...tag, anchor: { x: p.x, y: p.y } });
    line(c, { x: p.x, y: p.y + Math.sign(tag.y - p.y) * r }, tag, 1.6, hue);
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
  }
  for (const timer of timers) {
    const p = screen(timer.p);
    if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) continue;
    const b = arrange(p, 34 * size, 19 * size, used, 0);
    if (!b) continue;
    if (b.y !== p.y) line(c, p, b, 1, timer.color);
    box(c, b, "#0c1421e8");
    c.font = "bold " + 14 * size + "px Arial";
    c.fillStyle = timer.color;
    c.fillText(timer.label, b.x, b.y);
  }
  c.restore();
  return used;
}
