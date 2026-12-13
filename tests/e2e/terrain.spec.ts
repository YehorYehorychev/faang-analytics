import { test, expect } from "@playwright/test";
import { maps } from "../../src/replay/map";
import type { Atlas } from "../../src/replay/terrain";

test("each calibrated map has readable contours on every floor", async ({
  page,
}) => {
  await page.goto("/");
  const counts = await page.evaluate(async (keys) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    const c = canvas.getContext("2d", { willReadFrequently: true })!;
    const floors = [];
    for (const key of keys) {
      const response = await fetch("/terrain/" + key + ".json");
      if (!response.ok) throw Error(key);
      const atlas: Atlas = await response.json();
      for (const level of [atlas.all, atlas.lower, atlas.upper]) {
        if (!level) continue;
        c.clearRect(0, 0, 1024, 1024);
        const path = new Path2D();
        path.addPath(new Path2D(level.floor), new DOMMatrix());
        c.fill(path, "evenodd");
        const rgba = c.getImageData(0, 0, 1024, 1024).data;
        let n = 0;
        for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 127) n++;
        floors.push([key, n] as const);
        for (const zone of ["BombsiteA", "BombsiteB"]) {
          const marker = level.zones[zone];
          if (!marker) continue;
          const [x, y, d] = marker;
          if (!c.isPointInPath(new Path2D(d), x, y, "evenodd"))
            throw Error(key + " · " + zone);
        }
      }
    }
    return floors;
  }, Object.keys(maps));
  expect(counts).toHaveLength(16);
  for (const [key, n] of counts) {
    expect(n, key).toBeGreaterThan(2000);
    expect(n, key).toBeLessThan(950000);
  }
});
