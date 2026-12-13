import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import {
  maps,
  radarName,
  floorCut,
  rect,
  visible,
  transform,
  H,
  W,
  type Level,
} from "../../src/replay/map";
import { terrainBuild, type Atlas } from "../../src/replay/terrain";
import { observedAt } from "../../src/replay/heat";
import { interpolate } from "../../src/replay/motion";
import type { Replay } from "../../src/replay/types";

for (const [key, meta] of Object.entries(maps)) {
  test(
    key + " has calibrated terrain within the viewport on every level",
    () => {
      const atlas: Atlas = JSON.parse(
        readFileSync("public/terrain/" + key + ".json", "utf8"),
      );
      expect(atlas.build).toBe(terrainBuild);
      expect(atlas.projection).toEqual(meta.slice(0, 3));
      expect(atlas.split).toBe(floorCut(key));
      const floors: Level[] =
        atlas.split == null ? ["all"] : ["lower", "upper"];
      const game: Replay = { map: key, me: 0, names: [], rounds: [] };
      for (const level of floors) {
        const field = atlas[level]!;
        expect(field.floor.length).toBeGreaterThan(30);
        const [x, y, s] = atlas.projection;
        const project = transform([game, game], level);
        const { left, top, size } = rect(key, level);
        const vertices = [...field.floor.matchAll(/(-?\d+) (-?\d+)/g)];
        expect(vertices.length).toBeGreaterThan(10);
        let deviation = 0,
          margin = Infinity;
        for (const [, a, b] of vertices) {
          const p = project({ x: x + Number(a) * s, y: y - Number(b) * s });
          deviation = Math.max(
            deviation,
            Math.abs(p.x - (left + (Number(a) * size) / 1024)),
            Math.abs(p.y - (top + (Number(b) * size) / 1024)),
          );
          margin = Math.min(margin, p.x, p.y, W - p.x, H - p.y);
        }
        expect(deviation).toBeLessThan(0.001);
        expect(margin).toBeGreaterThanOrEqual(0);
      }
    },
  );
}
test("the altitude threshold belongs to the upper level, even across a ramp", () => {
  for (const [key, z] of [
    ["de_nuke", -495],
    ["Vertigo", 11700],
    ["Train", -50],
  ] as const) {
    expect(visible("upper", { z }, key)).toBe(true);
    expect(visible("lower", { z: z - 0.01 }, key)).toBe(true);
    expect(visible("upper", {}, key)).toBe(false);
    const frames = [0, 1].map((t) => ({
      t,
      players: [{ x: 1, y: 2, hp: 90, yaw: 0, z: z - 8 + 16 * t }],
    }));
    expect(interpolate(frames, 0.5)[0]?.z).toBe(z);
  }
});
test("radar filenames preserve map and level", () => {
  expect(radarName("Mirage", "all")).toBe("de_mirage.png");
  expect(radarName("Dust II", "all")).toBe("de_dust2.png");
  expect(radarName("Nuke", "lower")).toBe("de_nuke_lower.png");
  expect(radarName("cs_office", "all")).toBe("cs_office.png");
  expect(radarName("Cobblestone", "all")).toBe("de_cbble.png");
});
test("zone lookup avoids distant hotspots and retains overlapping callouts", () => {
  const grid = new Map([
    [200 * 10 + 10, new Set(["Bridge", "Canal"])],
    [200 * 10 + 13, new Set(["Outside"])],
  ]);
  expect([...(observedAt(grid, { x: 52, y: 50 }) ?? [])]).toEqual([
    "Bridge",
    "Canal",
  ]);
  expect(observedAt(grid, { x: 0, y: 0 })).toBeUndefined();
});
