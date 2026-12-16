import { paintTerrain, type Terrain } from "./terrain";
import type { Point, Replay } from "./types";
export const W = 1000,
  H = 900;
export type Project = (p: Point) => Point;
// Radar convention: the scale is in world units per pixel at 1024px.
// Calibration from https://github.com/setposgg/cs2-minimaps (CC BY 4.0)
// Supplemental origins: https://cs2opendev.github.io/CS2OpenDev-Docs/maps/
export const maps: Record<string, [number, number, number, boolean]> = {
  mirage: [-3230, 1713, 5, true],
  dust2: [-2476, 3239, 4.4, true],
  anubis: [-2796, 3328, 5.22, true],
  inferno: [-2087, 3870, 4.9, true],
  ancient: [-2953, 2164, 5, true],
  nuke: [-3453, 2887, 7, true],
  cache: [-2000, 3250, 5.5, true],
  cobblestone: [-3615, 2712, 4.724792, true],
  overpass: [-4831, 1781, 5.2, false],
  vertigo: [-3168, 1762, 4, false],
  train: [-2308, 2078, 4.082077, false],
  office: [-1838, 1858, 4.1, false],
  italy: [-2647, 2592, 4.6, false],
};
export function slug(map: string) {
  const key = map
    .toLowerCase()
    .replace(/^(de|cs)_/, "")
    .replace(/ /g, "");
  return key === "cbble" ? "cobblestone" : key === "dustii" ? "dust2" : key;
}
export function radarName(map: string, level: Level) {
  const name = slug(map);
  const base =
    name === "office" || name === "italy"
      ? "cs_" + name
      : "de_" + (name === "cobblestone" ? "cbble" : name);
  return base + (level === "lower" ? "_lower" : "") + ".png";
}
export const calibration = (map: string) =>
  Object.hasOwn(maps, slug(map)) ? maps[slug(map)] : undefined;
export type Level = "all" | "upper" | "lower";
const levels: Record<string, number> = {
  nuke: -495,
  train: -50,
  vertigo: 11700,
};
export function floorCut(map: string) {
  const name = slug(map);
  return Object.hasOwn(levels, name) ? levels[name] : undefined;
}
export function visible(level: Level, p: { z?: number }, map = "nuke") {
  if (level === "all") return true;
  const split = floorCut(map);
  return (
    split !== undefined &&
    p.z != null &&
    Number.isFinite(p.z) &&
    p.z < split === (level === "lower")
  );
}
// Replay, local radar, heatmaps and hit testing share this exact crop.
const crops: Record<string, [number, number, number]> = {
  mirage: [1160, 512, 512],
  ancient: [965, 512, 500],
  cache: [975, 490, 512],
  inferno: [988, 522, 510],
  nuke: [1060, 530, 523],
  vertigo: [1190, 475, 495],
  train: [1390, 520, 578],
  overpass: [872, 550, 518],
  dust2: [895, 515, 514],
  italy: [862, 530, 512],
  cobblestone: [882, 489, 495],
  anubis: [910, 518, 506],
};
const lowerCrops: Record<string, [number, number, number]> = {
  nuke: [1810, 613, 548],
  vertigo: [1690, 410, 610],
  train: [970, 517, 510],
};
export function rect(map: string, level: Level) {
  const key = slug(map),
    config = level === "lower" ? lowerCrops : crops;
  const [size, cx, cy] = Object.hasOwn(config, key)
    ? config[key]
    : [H, 512, 512];
  return {
    size,
    left: W / 2 - (cx * size) / 1024,
    top: H / 2 - (cy * size) / 1024,
  };
}
export function transform(games: Replay[], level: Level = "all"): Project {
  const map = games[0].map,
    meta = calibration(map);
  if (meta) {
    const { size, left, top } = rect(map, level),
      [x, y, scale] = meta;
    const k = size / (1024 * scale);
    return (p) => ({ x: left + (p.x - x) * k, y: top + (y - p.y) * k });
  }
  let l = Infinity,
    r = -Infinity,
    b = Infinity,
    t = -Infinity;
  for (const game of games)
    for (const rd of game.rounds)
      for (const frame of rd.frames)
        for (const p of frame.players)
          if (p) {
            l = Math.min(l, p.x);
            r = Math.max(r, p.x);
            t = Math.max(t, p.y);
            b = Math.min(b, p.y);
          }
  const scale = Math.min(
    (W - 115) / Math.max(1, r - l),
    (H - 115) / Math.max(1, t - b),
  );
  return (p) => ({
    x: W / 2 + (p.x - (l + r) / 2) * scale,
    y: H / 2 - (p.y - (b + t) / 2) * scale,
  });
}
export function nameOf(zone: string) {
  return zone
    .replace(/^TopofMid$/i, "Top Mid")
    .replace(/^TRamp$/, "T Ramp")
    .replace(/^SnipersNest$/, "Sniper’s Nest")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])Spawn/, "$1 Spawn");
}
// Binary occupancy only. It deliberately carries no time, team or frequency.
// A uniform silhouette is kept separate from the heat layer and cover.
function observed(
  c: CanvasRenderingContext2D,
  games: Replay[],
  project: Project,
  level: Level,
) {
  const res = 2,
    width = W / res,
    height = H / res;
  const mask = new Uint16Array(width * height);
  const distance = new Uint16Array(mask.length).fill(65535);
  const names = [""];
  const ids = new Map<string, number>();
  const range = level === "lower" ? 6 : 4;
  for (const game of games)
    for (const rd of game.rounds)
      for (const frame of rd.frames)
        for (const p of frame.players) {
          if (!p || !visible(level, p, game.map)) continue;
          const q = project(p),
            x = Math.floor(q.x / res),
            y = Math.floor(q.y / res);
          if (
            x < 0 ||
            x >= width ||
            y < 0 ||
            y >= height ||
            distance[y * width + x] === 0
          )
            continue;
          const name = p.place ?? "";
          if (!ids.has(name) && ids.size < 256) {
            ids.set(name, names.length);
            names.push(name);
          }
          const id = ids.get(name) ?? 1;
          for (
            let j = Math.max(0, y - range);
            j <= Math.min(height - 1, y + range);
            j++
          )
            for (
              let i = Math.max(0, x - range);
              i <= Math.min(width - 1, x + range);
              i++
            ) {
              const d = (i - x) ** 2 + (j - y) ** 2,
                index = j * width + i;
              if (d <= range * range + 1 && d < distance[index]) {
                mask[index] = id;
                distance[index] = d;
              }
            }
        }
  {
    // Where callouts meet, remove one-sample label changes from the schematic.
    // The raw positions and analytics always keep the recorded callout.
    const source = mask.slice(),
      votes = new Uint8Array(names.length);
    for (let y = 3; y < height - 3; y++)
      for (let x = 3; x < width - 3; x++) {
        const k = y * width + x;
        if (!source[k]) continue;
        let winner = source[k];
        votes.fill(0);
        for (let dy = -3; dy <= 3; dy++)
          for (let dx = -3; dx <= 3; dx++) {
            const id = source[k + dy * width + dx];
            if (id && ++votes[id] > votes[winner]) winner = id;
          }
        mask[k] = winner;
      }
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const pixels = ctx.createImageData(width, height);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const edge =
      !mask[i - 1] || !mask[i + 1] || !mask[i - width] || !mask[i + width];
    const zone = names[mask[i]];
    const boundary = mask[i - 1] !== mask[i] || mask[i - width] !== mask[i];
    const tint = /^Bombsite/.test(zone)
      ? [86, 56, 65]
      : zone.endsWith("Spawn")
        ? [55, 67, 80]
        : [43, 53, 65];
    const color = edge ? [116, 129, 141] : boundary ? [54, 65, 79] : tint;
    pixels.data.set([...color, 255], 4 * i);
  }
  ctx.putImageData(pixels, 0, 0);
  c.drawImage(canvas, 0, 0, W, H);
}
function zones(
  c: CanvasRenderingContext2D,
  games: Replay[],
  project: Project,
  level: Level,
) {
  const labels = new Map<string, { x: number; y: number; n: number }>();
  for (const game of games)
    for (const rd of game.rounds)
      for (const f of rd.frames)
        for (const p of f.players)
          if (p?.place && visible(level, p, game.map)) {
            const { x, y } = project(p),
              v = labels.get(p.place) ?? { x: 0, y: 0, n: 0 };
            v.x += x;
            v.y += y;
            v.n++;
            labels.set(p.place, v);
          }
  const used: Point[] = [];
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "650 15px Onest Variable, Arial";
  c.fillStyle = "#b0bfd0";
  for (const [name, v] of [...labels].sort((a, b) => b[1].n - a[1].n)) {
    const x = v.x / v.n,
      y = v.y / v.n;
    if (used.some((o) => Math.abs(o.x - x) < 136 && Math.abs(o.y - y) < 46))
      continue;
    used.push({ x, y });
    c.fillText(nameOf(name).toUpperCase(), x, y, 128);
  }
}
export function background(
  games: Replay[],
  project: Project,
  level: Level,
  image?: CanvasImageSource,
  terrain?: Terrain,
  pending = false,
) {
  const el = document.createElement("canvas");
  el.width = W * 2;
  el.height = H * 2;
  const c = el.getContext("2d")!;
  c.scale(2, 2);
  c.fillStyle = "#0d121b";
  c.fillRect(0, 0, W, H);
  if (image) {
    const { left, top, size } = rect(games[0].map, level);
    c.imageSmoothingQuality = "high";
    c.drawImage(image, left, top, size, size);
  } else if (terrain) {
    const markers: Partial<Record<"A" | "B", Point>> = {};
    for (const id of ["A", "B"] as const) {
      const center = games[0].centers?.[id];
      if (center && visible(level, center, games[0].map))
        markers[id] = project(center);
    }
    paintTerrain(c, terrain, markers);
  } else if (!pending) {
    observed(c, games, project, level);
    zones(c, games, project, level);
  }
  return el;
}
