import type { Replay, Point, Frame, Round, Marker } from "./types";
const S = 900;
const colors = ["#52d7ff", "#ffae54"];
const tau = Math.PI * 2;
type Pen = CanvasRenderingContext2D;
export type Filter = {
  group: number;
  side: number;
  until: number;
  player: number;
  kind: "presence" | "kills" | "deaths";
};
export const defaults: Filter = {
  group: -1,
  side: 0,
  until: 0,
  player: -1,
  kind: "presence",
};
export function transform(games: Replay[]) {
  let l = Infinity,
    r = -Infinity,
    b = Infinity,
    t = -Infinity;
  for (const game of games)
    for (const round of game.rounds)
      for (const frame of round.frames)
        for (const p of frame.players)
          if (p) {
            l = Math.min(l, p.x);
            r = Math.max(r, p.x);
            t = Math.max(t, p.y);
            b = Math.min(b, p.y);
          }
  const scale = (S - 96) / Math.max(r - l, t - b, 1);
  return (p: Point) => ({
    x: S / 2 + (p.x - (l + r) / 2) * scale,
    y: S / 2 - (p.y - (b + t) / 2) * scale,
  });
}
type Project = ReturnType<typeof transform>;
function dot(c: Pen, p: Point, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, tau);
  c.fill();
}
function surface() {
  const el = document.createElement("canvas");
  el.width = el.height = S;
  return el.getContext("2d")!;
}
// Trace positions only. Gaps on the board mean unobserved space.
export function background(games: Replay[], project: Project) {
  const c = surface();
  c.fillStyle = "#090e14";
  c.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 30)
    for (let y = 0; y < S; y += 30) dot(c, { x, y }, 1.3, "#28303a");
  const path = new Path2D();
  for (const game of games)
    for (const rd of game.rounds)
      for (let i = 0; i < 10; i++) {
        let last: Point | undefined;
        for (const f of rd.frames) {
          const p = f.players[i];
          if (!p) {
            last = undefined;
            continue;
          }
          const pt = project(p);
          if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 3) continue;
          if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 60)
            path.moveTo(pt.x, pt.y);
          else path.lineTo(pt.x, pt.y);
          last = pt;
        }
      }
  c.lineCap = c.lineJoin = "round";
  for (const [width, color] of [
    [34, "#404b59"],
    [31, "#202a34"],
    [12, "#2a3744"],
    [1.6, "#344250"],
  ] as const) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(path);
  }
  return c.canvas;
}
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
      x: p.x + (q.x - p.x) * k,
      y: p.y + (q.y - p.y) * k,
      hp: p.hp,
      yaw: p.yaw + (((q.yaw - p.yaw + 540) % 360) - 180) * k,
    };
  });
}
function event(c: Pen, e: Marker, age: number, project: Project) {
  const life = { death: 4, fire: 0.2, he: 1, flash: 0.7, smoke: 18, bomb: 45 }[
    e.kind
  ];
  if (age < 0 || age > life) return;
  const p = project(e);
  c.save();
  c.globalAlpha = Math.min(1, ((life - age) * 3) / life);
  if (e.kind === "death" || e.kind === "bomb") {
    c.fillStyle = e.kind === "death" ? "#ff7676" : "#ffda66";
    c.font = "bold 34px Arial";
    c.fillText(e.kind === "death" ? "×" : "◆", p.x - 10, p.y + 10);
  } else {
    const hue = {
      smoke: "#d4ddef77",
      fire: "#fff2b19a",
      he: "#ff7744bb",
      flash: "#ffffffbf",
    }[e.kind];
    dot(c, p, e.kind === "smoke" ? 32 : 18 + age * 42, hue);
  }
  c.restore();
}
export function draw(
  c: Pen,
  bg: HTMLCanvasElement,
  project: Project,
  game: Replay,
  round: Round,
  t: number,
  follow: number,
  rival = -1,
) {
  c.drawImage(bg, 0, 0);
  for (const e of round.events) event(c, e, t - e.t, project);
  const players = interpolate(round.frames, t);
  if (follow >= 0) {
    c.beginPath();
    let first = true;
    for (const f of round.frames) {
      if (f.t < t - 7 || f.t > t) continue;
      const p = f.players[follow];
      if (!p) continue;
      const pos = project(p);
      if (first) c.moveTo(pos.x, pos.y);
      else c.lineTo(pos.x, pos.y);
      first = false;
    }
    c.strokeStyle = colors[Number(follow >= 5)];
    c.lineWidth = 4;
    c.stroke();
  }
  players.forEach((p, i) => {
    if (!p) return;
    const pt = project(p),
      color = colors[Number(i >= 5)];
    c.save();
    if (follow >= 0 && i !== follow && i !== rival) c.globalAlpha = 0.36;
    c.translate(pt.x, pt.y);
    c.rotate((-p.yaw * Math.PI) / 180);
    c.fillStyle = color + "66";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(54, -25);
    c.lineTo(54, 25);
    c.fill();
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(13, -8);
    c.lineTo(28, 0);
    c.lineTo(13, 8);
    c.fill();
    c.restore();
  });
  players.forEach((p, i) => {
    if (!p) return;
    const pt = project(p),
      color = colors[Number(i >= 5)];
    c.save();
    if (follow >= 0 && i !== follow && i !== rival) c.globalAlpha = 0.5;
    if (game.me === i || follow === i) dot(c, pt, 22, "#ffffff");
    dot(c, pt, 19, "#081019");
    dot(c, pt, 16, color);
    c.textAlign = "center";
    c.font = "bold 22px Arial";
    c.fillStyle = "#091018";
    c.fillText(String(i + 1), pt.x, pt.y + 8);
    if (follow === i) {
      c.font = "bold 22px Arial";
      const name = game.names[i] + " · " + p.hp;
      const width = c.measureText(name).width + 16;
      const x = Math.max(width / 2, Math.min(S - width / 2, pt.x));
      c.fillStyle = "#080a0dee";
      c.fillRect(x - width / 2, pt.y - 59, width, 32);
      c.fillStyle = "white";
      c.fillText(name, x, pt.y - 35);
    }
    c.restore();
  });
}
export function heat(game: Replay, filter: Filter, project: Project) {
  const cells = [new Map<number, number>(), new Map<number, number>()];
  let count = 0;
  function add(player: number, pos: Point) {
    if (player < 0 || (filter.player >= 0 && filter.player !== player)) return;
    const team = Number(player >= 5);
    if (filter.group !== -1 && team !== filter.group) return;
    const p = project(pos);
    const key = Math.round(p.x / 10) + Math.round(p.y / 10) * 100;
    cells[team].set(key, (cells[team].get(key) ?? 0) + 1);
  }
  for (const round of game.rounds) {
    if (filter.side && filter.side !== round.side) continue;
    count++;
    if (filter.kind === "presence") {
      for (const f of round.frames) {
        if (filter.until && f.t > filter.until) break;
        f.players.forEach((p, i) => {
          if (p) add(i, p);
        });
      }
    } else
      for (const e of round.events) {
        if (e.kind !== "death" || (filter.until && e.t > filter.until))
          continue;
        if (filter.kind === "deaths") add(e.target, e);
        else if (e.by >= 0 && e.target >= 0 && e.by < 5 !== e.target < 5) {
          const p = interpolate(round.frames, e.t)[e.by];
          if (p) add(e.by, p);
        }
      }
  }

  // Smooth counts first. Stacking one transparent circle per sample saturates
  // high-traffic areas and makes two otherwise comparable games look alike.
  let peak = 0;
  const layers = cells.map((group) => {
    const grid = new Float32Array(225 * 225);
    for (const [key, total] of group) {
      const cx = (key % 100) * 2.5,
        cy = Math.floor(key / 100) * 2.5;
      for (
        let y = Math.max(0, Math.floor(cy) - 7);
        y <= Math.min(224, cy + 7);
        y++
      )
        for (
          let x = Math.max(0, Math.floor(cx) - 7);
          x <= Math.min(224, cx + 7);
          x++
        ) {
          const d = (x - cx) ** 2 + (y - cy) ** 2;
          if (d > 49) continue;
          const i = y * 225 + x;
          grid[i] += (total / count) * Math.exp(-d / 10);
          peak = Math.max(peak, grid[i]);
        }
    }
    return grid;
  });
  return { layers, count, peak };
}
export function drawHeat(
  c: Pen,
  bg: HTMLCanvasElement,
  data: ReturnType<typeof heat>,
  max: number,
) {
  c.drawImage(bg, 0, 0);
  if (!max) return;
  const el = document.createElement("canvas");
  el.width = el.height = 225;
  const pen = el.getContext("2d")!;
  const pixels = pen.createImageData(225, 225);
  const [a, b] = data.layers;
  for (let i = 0; i < a.length; i++) {
    const sum = a[i] + b[i];
    if (!sum) continue;
    const v = Math.min(1, Math.log1p((32 * sum) / max) / Math.log(33));
    const ratio = b[i] / sum,
      mix = 1 - Math.abs(2 * ratio - 1);
    const base = [28 + 225 * ratio, 182 - 70 * ratio, 252 - 225 * ratio];
    const overlap = [183, 103, 252];
    for (let k = 0; k < 3; k++)
      pixels.data[4 * i + k] =
        (base[k] * (1 - mix) + overlap[k] * mix) * (0.78 + v * 0.32) +
        v ** 3 * 44;
    pixels.data[4 * i + 3] = Math.min(246, 305 * Math.sqrt(v));
  }
  pen.putImageData(pixels, 0, 0);
  c.drawImage(el, 0, 0, S, S);
}
