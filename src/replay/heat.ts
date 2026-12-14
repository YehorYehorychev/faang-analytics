import type { Replay, Round, Point, Position } from "./types";
import { interpolate } from "./motion";
import { W, H, type Project, visible, type Level } from "./map";
export type Filter = {
  round?: number;
  group: number;
  side: number;
  until: number;
  player: number;
  arrows?: boolean;
  opening?: boolean;
  kind: "presence" | "contact" | "kills" | "deaths";
};
export const defaults: Filter = {
  group: 0,
  side: 0,
  until: 0,
  player: -1,
  kind: "presence",
};
export type Visit = {
  lead?: number;
  level?: Level;
  from?: string;
  opponent?: number;
  answer?: number;
  initiator?: number;
  round: number;
  t: number;
  player: number;
  won: boolean;
};
type Site = {
  count: number;
  seconds: number;
  first: Visit[];
  x: number;
  y: number;
};
const step = 5,
  width = W / step,
  height = H / step;
// Measure only an observed response to the first death in the round.
// The time window for the opening never truncates the follow-up.
export function openingLoss(rd: Round) {
  const first = rd.events.find((e) => e.kind === "death");
  if (
    !first ||
    first.by < 0 ||
    first.target < 0 ||
    first.by < 5 === first.target < 5 ||
    rd.events.some((e) => e !== first && e.kind === "death" && e.t === first.t)
  )
    return;
  const response = rd.events.find(
    (e) =>
      e.kind === "death" &&
      e.t > first.t &&
      e.t <= first.t + 5 &&
      e.target === first.by &&
      e.by >= 0 &&
      e.by !== first.target &&
      e.by < 5 === first.target < 5,
  );
  return { first, answer: response ? response.t - first.t : undefined };
}

export function heat(
  game: Replay,
  f: Filter,
  project: Project,
  level: Level = "all",
) {
  const vectors = new Map<
    number,
    {
      x: number;
      y: number;
      dx: number;
      dy: number;
      length: number;
      last: number;
      rounds: number;
    }
  >();
  const grid = new Float32Array(width * height);
  const sites = new Map<string, Site>();
  const eventRounds = new Set<number>();
  const moments: (Visit & { place?: string })[] = [];
  // Coarse lookup for clicks on observed events. Keep all co-located callouts.
  const samples = new Map<number, Set<string>>();
  let count = 0;
  const opening = f.kind === "deaths" && !!f.opening;
  const player = f.player === 10 ? game.me : f.player;
  const group = player >= 0 ? Number(player >= 5) : f.group;
  for (const [round, rd] of game.rounds.entries()) {
    if (f.round != null && f.round !== round) continue;
    const side = group === 1 ? 5 - rd.side : rd.side;
    if (f.side && side !== f.side) continue;
    const lastPlace = new Map<
      number,
      { name: string; since: number; prior?: string }
    >();
    count++;
    const loss = opening ? openingLoss(rd) : undefined;
    if (opening && !loss) continue;
    function record(
      i: number,
      p: Position,
      t: number,
      weight: number,
      opponent?: number,
      initiator?: number,
      next?: Position | null,
    ) {
      if (
        !weight ||
        i < 0 ||
        (player >= 0 && i !== player) ||
        (player < 0 && f.group !== -1 && f.group !== Number(i >= 5))
      )
        return;
      let from: string | undefined;
      if (f.kind === "presence" && p.place) {
        const prev = lastPlace.get(i);
        if (!prev || prev.name !== p.place) {
          // Only the same entrant's previous stable callout is a route.
          from = prev && t - prev.since >= 0.4 ? prev.name : prev?.prior;
          lastPlace.set(i, { name: p.place, since: t, prior: from });
        } else from = prev.prior;
      }
      if (!visible(level, p, game.map)) return;
      const pt = project(p),
        x = Math.round(pt.x / step),
        y = Math.round(pt.y / step);
      if (x < 0 || x >= width || y < 0 || y >= height) return;
      grid[y * width + x] += weight;
      // Count affected rounds across the whole map before grouping by area.
      // First contact has two participants. A multi-kill still counts once.
      if (f.kind !== "presence") {
        eventRounds.add(round);
        if (player >= 0 || opening)
          moments.push({
            answer: loss?.answer,
            round,
            level,
            t,
            player: i,
            opponent,
            initiator,
            won:
              rd.winner ===
              (opening && group === -1 && i >= 5 ? 5 - rd.side : side),
            place: p.place,
          });
      }
      if (f.arrows && next && visible(level, next, game.map)) {
        const q = project(next),
          dx = q.x - pt.x,
          dy = q.y - pt.y,
          d = Math.hypot(dx, dy);
        // Ignore stationary jitter, teleports and gaps, then accumulate net flow.
        if (d > 0.45 && d < 16) {
          const key = Math.floor(pt.x / 70) + 16 * Math.floor(pt.y / 70);
          const v = vectors.get(key) ?? {
            x: 0,
            y: 0,
            dx: 0,
            dy: 0,
            length: 0,
            last: -1,
            rounds: 0,
          };
          v.x += pt.x * d;
          v.y += pt.y * d;
          v.dx += dx;
          v.dy += dy;
          v.length += d;
          if (round !== v.last) {
            v.rounds++;
            v.last = round;
          }
          vectors.set(key, v);
        }
      }
      if (!p.place) return;
      const cell = y * width + x;
      let names = samples.get(cell);
      if (!names) {
        names = new Set();
        samples.set(cell, names);
      }
      names.add(p.place);
      const v = sites.get(p.place) ?? {
        count: 0,
        seconds: 0,
        first: [],
        x: 0,
        y: 0,
      };
      v.count++;
      v.seconds += weight;
      v.x += pt.x;
      v.y += pt.y;
      if (v.first.at(-1)?.round !== round)
        v.first.push({
          level,
          round,
          t,
          player: i,
          opponent,
          initiator,
          from: from !== p.place ? from : undefined,
          won:
            rd.winner ===
            (opening && group === -1 && i >= 5 ? 5 - rd.side : side),
        });
      sites.set(p.place, v);
    }
    if (f.kind === "presence") {
      const end = Math.min(rd.duration, f.until || Infinity);
      for (let j = 0; j < rd.frames.length; j++) {
        const frame = rd.frames[j];
        if (frame.t >= end) break;
        const dt = Math.min(end, rd.frames[j + 1]?.t ?? end) - frame.t;
        frame.players.forEach((p, i) => {
          if (p)
            record(
              i,
              p,
              frame.t,
              dt,
              undefined,
              undefined,
              rd.frames[j + 1]?.t <= end ? rd.frames[j + 1].players[i] : null,
            );
        });
      }
    } else if (f.kind === "contact") {
      // The first opposing HP loss is common to both views. Apply team,
      // player, time and elevation filters only after finding that event.
      const e = rd.events.find(
        (ev) =>
          ev.kind === "hit" &&
          (ev.amount ?? 0) > 0 &&
          ev.by >= 0 &&
          ev.target >= 0 &&
          ev.by < 5 !== ev.target < 5 &&
          ev.dest,
      );
      if (!e?.dest || (f.until && e.t > f.until)) continue;
      const people = interpolate(rd.frames, Math.max(0, e.t - 0.065));
      const participant = (i: number, other: number, point: Point) => {
        const pos = people[i];
        if (pos)
          record(
            i,
            { ...pos, x: point.x, y: point.y, z: point.z ?? pos.z },
            e.t,
            1,
            other,
            e.by,
          );
      };
      participant(e.by, e.target, e);
      participant(e.target, e.by, e.dest);
    } else
      for (const e of rd.events) {
        if (e.kind !== "death" || (f.until && e.t > f.until)) continue;
        if (loss && e !== loss.first) continue;
        const killed = f.kind === "deaths",
          i = killed ? e.target : e.by;
        if (!killed && (e.by < 0 || e.target < 0 || e.by < 5 === e.target < 5))
          continue;
        const pos = interpolate(rd.frames, Math.max(0, e.t - 0.065))[i];
        if (killed) {
          // A death marker can fall between two sampled frames.
          record(
            i,
            { yaw: 0, hp: 0, ...pos, x: e.x, y: e.y, z: e.z ?? pos?.z },
            e.t,
            1,
          );
        } else if (pos) record(i, pos, e.t, 1);
      }
  }
  // Gaussian smoothing of real player-seconds or events per eligible round.
  const smooth = new Float32Array(grid.length);
  let peak = 0;
  for (let i = 0; i < grid.length; i++)
    if (grid[i] > 0) {
      const cx = i % width,
        cy = Math.floor(i / width);
      for (let y = Math.max(0, cy - 9); y <= Math.min(height - 1, cy + 9); y++)
        for (
          let x = Math.max(0, cx - 9);
          x <= Math.min(width - 1, cx + 9);
          x++
        ) {
          const d = (x - cx) ** 2 + (y - cy) ** 2;
          if (d > 81) continue;
          const j = y * width + x;
          smooth[j] += (grid[i] * Math.exp(-d / 10)) / count;
          peak = Math.max(peak, smooth[j]);
        }
    }
  const arrows: { x: number; y: number; angle: number }[] = [];
  for (const v of [...vectors.values()].sort((a, b) => b.length - a.length)) {
    if (
      v.rounds < 2 ||
      v.length < 42 ||
      Math.hypot(v.dx, v.dy) < 0.68 * v.length
    )
      continue;
    const x = v.x / v.length,
      y = v.y / v.length;
    if (arrows.some((p) => Math.hypot(p.x - x, p.y - y) < 61)) continue;
    arrows.push({ x, y, angle: Math.atan2(v.dy, v.dx) });
    if (arrows.length >= 18) break;
  }
  return {
    smooth,
    grid,
    count,
    peak,
    sites,
    samples,
    eventRounds: eventRounds.size,
    moments,
    arrows,
    group,
    opening,
    kind: f.kind,
  };
}
export type Density = ReturnType<typeof heat>;
// Prefer the closest recorded cell over a geographic guess. Allow cycling
// when two observed levels or named volumes project to the same location.
export function observedAt(samples: Density["samples"], p: Point) {
  const cx = Math.round(p.x / step),
    cy = Math.round(p.y / step);
  let best = 13,
    found: Set<string> | undefined;
  for (let y = Math.max(0, cy - 3); y <= Math.min(height - 1, cy + 3); y++)
    for (let x = Math.max(0, cx - 3); x <= Math.min(width - 1, cx + 3); x++) {
      const names = samples.get(y * width + x);
      if (!names) continue;
      const d = Math.hypot(p.x - x * step, p.y - y * step);
      if (d < best) {
        best = d;
        found = names;
      }
    }
  return found;
}
export function routes(first: Visit[]) {
  const grouped = new Map<string, Visit[]>();
  for (const v of first)
    if (v.from) {
      const list = grouped.get(v.from) ?? [];
      list.push(v);
      grouped.set(v.from, list);
    }
  return [...grouped.entries()].sort(
    ([a, x], [b, y]) => y.length - x.length || a.localeCompare(b),
  );
}
export function sharedSites(views: Density[]) {
  const sites = new Map<string, Point>();
  for (const view of views)
    for (const [name, site] of view.sites) {
      const p = { x: site.x / site.count, y: site.y / site.count };
      const other = sites.get(name);
      sites.set(
        name,
        other ? { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 } : p,
      );
    }
  return sites;
}
export const ramp = [
  [28, 103, 241],
  [43, 205, 255],
  [40, 235, 175],
  [254, 226, 86],
  [255, 111, 38],
  [238, 32, 41],
];
// Successive stops increase in every channel. The brightest areas remain
// the most frequent, even without hue, with the same scale for both games.
export const brightRamp = [
  [89, 72, 156],
  [106, 108, 184],
  [129, 154, 198],
  [165, 196, 202],
  [214, 226, 204],
  [255, 255, 214],
];
export function tint(v: number, palette = ramp) {
  const f = Math.max(0, Math.min(1, v)) * (palette.length - 1);
  const index = Math.min(palette.length - 2, Math.floor(f));
  return palette[index].map((a, i) =>
    Math.round(a + (palette[index + 1][i] - a) * (f - index)),
  );
}
export function drawHeat(
  c: CanvasRenderingContext2D,
  bg: HTMLCanvasElement,
  data: Density,
  max: number,
  s?: Point,
  boundary?: Path2D,
  contrast = false,
) {
  c.drawImage(bg, 0, 0, W, H);
  if (contrast) {
    c.save();
    c.fillStyle = "rgba(2,5,14,0.56)";
    c.fillRect(0, 0, W, H);
    c.restore();
  }
  if (!max && !s) return;
  const el = document.createElement("canvas");
  el.width = width;
  el.height = height;
  const pen = el.getContext("2d")!,
    pixels = pen.createImageData(width, height);
  pen.drawImage(bg, 0, 0, width, height);
  const base = pen.getImageData(0, 0, width, height).data;
  for (let i = 0; i < data.smooth.length; i++) {
    const sum = data.smooth[i];
    if (!sum) continue;
    const v =
      data.kind === "presence"
        ? Math.log1p((55 * sum) / max) / Math.log(56)
        : Math.sqrt(sum / max);
    // Suppress only the blurred halo on empty background. Preserve measured samples.
    const outside =
      !data.grid[i] &&
      base[i * 4] === 13 &&
      base[i * 4 + 1] === 18 &&
      base[i * 4 + 2] === 27;
    pixels.data.set(
      [
        ...tint(v, contrast ? brightRamp : ramp),
        (contrast
          ? Math.min(254, 365 * Math.sqrt(v))
          : Math.min(214, 275 * Math.sqrt(v))) * (outside ? 0.18 : 1),
      ],
      i * 4,
    );
  }
  pen.putImageData(pixels, 0, 0);
  c.drawImage(el, 0, 0, W, H);
  for (const a of data.arrows) {
    if (s && Math.hypot(s.x - a.x, s.y - a.y) < 46) continue;
    c.save();
    c.translate(a.x, a.y);
    c.rotate(a.angle);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(-13, 0);
    c.lineTo(13, 0);
    c.lineTo(3, -9);
    c.moveTo(13, 0);
    c.lineTo(3, 9);
    c.strokeStyle = "#081524df";
    c.lineWidth = 8;
    c.stroke();
    c.strokeStyle = "white";
    c.lineWidth = 3.5;
    c.stroke();
    c.restore();
  }
  if (boundary) {
    c.save();
    c.fillStyle = "#ffffff0d";
    c.fill(boundary, "evenodd");
    c.lineJoin = "round";
    c.lineWidth = 6;
    c.strokeStyle = "#0c121cc4";
    c.stroke(boundary);
    c.lineWidth = 2.6;
    c.strokeStyle = "#fff";
    c.stroke(boundary);
    c.restore();
  } else if (s) {
    const { x, y } = s;
    c.save();
    c.strokeStyle = "#0c121c";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(x, y, 36, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = "white";
    c.stroke();
    c.restore();
  }
}
export function median(visits: Visit[]) {
  const times = visits.map((v) => v.t).sort((a, b) => a - b);
  const m = Math.floor(times.length / 2);
  return times.length ? (times[m] + times[times.length - 1 - m]) / 2 : null;
}
