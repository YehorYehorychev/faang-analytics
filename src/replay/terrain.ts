import type { Level } from "./map";
import type { Point } from "./types";

export type Survey = {
  floor: string;
  bands: string[];
  stack: string;
  zones: Record<string, [number, number, string]>;
};
export type Atlas = {
  build: number;
  projection: [number, number, number];
  split?: number;
} & Partial<Record<Level, Survey>>;

export const terrainBuild = 2000952;
const cache = new Map<string, Promise<Atlas>>();
export function surveyFor(
  name: string,
  calibration: [number, number, number],
  split?: number,
) {
  const pending = cache.get(name);
  if (pending) return pending;
  const request = fetch(`/terrain/${name}.json?v=${terrainBuild}`, {
    credentials: "omit",
  })
    .then(async (r) => {
      if (!r.ok) throw Error("Missing terrain");
      const data: Atlas = await r.json();
      if (
        data.build !== terrainBuild ||
        split !== data.split ||
        data.projection.length !== 3 ||
        data.projection.some((v, i) => v !== calibration[i])
      )
        throw Error("Terrain calibration mismatch");
      return data;
    })
    .catch((err) => {
      cache.delete(name);
      throw err;
    });
  cache.set(name, request);
  return request;
}

// All layers, including the click targets, use the same 1024-unit projection.
// Build paths once per floor. Camera transforms are only applied at draw time.
export function compile(
  survey: Survey,
  frame: { left: number; top: number; size: number },
) {
  const { left, top, size } = frame;
  const k = size / 1024,
    matrix = new DOMMatrix([k, 0, 0, k, left, top]);
  function convert(d: string) {
    const out = new Path2D();
    if (d) out.addPath(new Path2D(d), matrix);
    return out;
  }
  const zones = new Map(
    Object.entries(survey.zones).map(
      ([name, [x, y, d]]) =>
        [name, { x: x * k + left, y: y * k + top, path: convert(d) }] as const,
    ),
  );
  return {
    floor: convert(survey.floor),
    bands: survey.bands.map(convert),
    stack: convert(survey.stack),
    zones,
  };
}
export type Terrain = ReturnType<typeof compile>;
export function paintTerrain(
  c: CanvasRenderingContext2D,
  chart: Terrain,
  markers: Partial<Record<"A" | "B", Point>>,
) {
  c.save();
  c.lineJoin = "round";
  c.fillStyle = "#263448";
  c.fill(chart.floor, "evenodd");
  c.save();
  c.clip(chart.floor, "evenodd");
  chart.bands.forEach((path, i) => {
    const shade = Math.round((40 * (i + 1)) / chart.bands.length);
    c.fillStyle = `rgb(${38 + shade},${52 + shade},${72 + shade})`;
    c.fill(path, "evenodd");
    c.lineWidth = 1.1;
    c.strokeStyle = "#b2cce834";
    c.stroke(path);
  });
  // Indicate superposed navigable levels without adding speculative cover.
  c.save();
  c.clip(chart.stack, "evenodd");
  c.beginPath();
  for (let x = -900; x < 1000; x += 9) {
    c.moveTo(x, 900);
    c.lineTo(x + 900, 0);
  }
  c.strokeStyle = "#c7e7ff66";
  c.lineWidth = 1.6;
  c.stroke();
  c.restore();
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const letter of ["A", "B"] as const) {
    const site = chart.zones.get("Bombsite" + letter);
    if (!site) continue;
    c.fillStyle = "#ff926429";
    c.fill(site.path, "evenodd");
    c.strokeStyle = "#ffc59a8a";
    c.lineWidth = 1.4;
    c.stroke(site.path);
    const label = markers[letter] ?? site;
    c.font = "800 26px Exo 2 Variable, Arial";
    c.lineWidth = 5;
    c.strokeStyle = "#261c2a66";
    c.strokeText(letter, label.x, label.y);
    c.fillStyle = "#ffe1c3dd";
    c.fillText(letter, label.x, label.y);
  }
  c.restore();
  c.strokeStyle = "#92a9bd";
  c.lineWidth = 1.9;
  c.stroke(chart.floor);
  c.restore();
}
