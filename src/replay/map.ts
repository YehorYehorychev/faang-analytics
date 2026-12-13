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
export const calibration = (map: string) =>
  Object.hasOwn(maps, slug(map)) ? maps[slug(map)] : undefined;
export type Level = "all" | "upper" | "lower";
export function visible(level: Level, p: { z?: number }) {
  return (
    level === "all" ||
    (p.z != null && Number.isFinite(p.z) && p.z < -495 === (level === "lower"))
  );
}
function rect(map: string) {
  const size = slug(map) === "mirage" ? 1000 : H;
  return { size, left: (W - size) / 2, top: (H - size) / 2 };
}
export function transform(games: Replay[]): Project {
  const map = games[0].map,
    meta = calibration(map);
  if (meta) {
    const { size, left, top } = rect(map),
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
// An unillustrated layer shows only the named areas observed in the recording.
// Never infer obstacles, walls, or player paths from their coordinates.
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
          if (p?.place && visible(level, p)) {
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
  c.font = "650 15px Inter Variable, Arial";
  c.fillStyle = "#9daabf";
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
) {
  const el = document.createElement("canvas");
  el.width = W * 2;
  el.height = H * 2;
  const c = el.getContext("2d")!;
  c.scale(2, 2);
  c.fillStyle = "#0d121b";
  c.fillRect(0, 0, W, H);
  if (image) {
    const { left, top, size } = rect(games[0].map);
    c.drawImage(image, left, top, size, size);
  } else zones(c, games, project, level);
  return el;
}
