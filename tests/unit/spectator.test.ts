import { expect, test } from "vitest";
import { trackLabel, conflict, type Box } from "../../src/replay/radar";
import { heat, defaults, routes } from "../../src/replay/heat";
import { lossMoney } from "../../src/replay/parse";
import type { Replay } from "../../src/replay/types";

test("labels stay separate at a crossing and their offsets are speed limited", () => {
  const last = new Map<number, Box>();
  let visible = 0;
  for (let j = 0; j <= 240; j++) {
    const players = Array.from({ length: 10 }, (_, i) => ({
      x: 500 + (i % 2 === 0 ? 1 : -1) * (j - 120) * 1.7,
      y: 410 + 15 * Math.floor(i / 2),
      w: 24,
      h: 24,
    }));
    const used = [...players] as Box[];
    players.forEach((p, i) => {
      const prior = last.get(i);
      const next = trackLabel(p, 86, 22, used, 29, prior, j / 60)!;
      expect(next).toBeDefined();
      if (prior?.anchor) {
        const dx = next.x - p.x - (prior.x - prior.anchor.x),
          dy = next.y - p.y - (prior.y - prior.anchor.y);
        expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(4.401);
      }
      if (next.opacity) {
        expect(used.slice(0, -1).some((other) => conflict(next, other))).toBe(
          false,
        );
        visible++;
      }
      last.set(i, next);
    });
  }
  expect(visible / 2410).toBeGreaterThan(0.9);
});
test("side, win and previous zone all follow the selected team including after swaps", () => {
  const frame = (t: number, place: string) => ({
    t,
    players: Array.from({ length: 10 }, (_, i) => ({
      x: 100 + 20 * i,
      y: 80,
      hp: 100,
      yaw: 0,
      place: i === 5 ? place : i === 6 ? "BombsiteA" : "TSpawn",
    })),
  });
  const r = {
    winner: 2,
    side: 3,
    events: [],
    duration: 6,
    frames: [
      frame(0, "Tunnel"),
      frame(1, "Steps"),
      frame(1.2, "BombsiteB"),
      frame(2, "Middle"),
      frame(3, "BombsiteB"),
    ],
  };
  const game: Replay = {
    names: [],
    me: 0,
    map: "test",
    rounds: [r, r, { ...r, side: 2 }],
  };
  const f = { ...defaults, group: 1, side: 2 };
  const v = heat(game, f, (p) => p);
  expect(v.count).toBe(2);
  const first = v.sites.get("BombsiteB")!.first;
  expect(first.map((v) => v.won)).toEqual([true, true]);
  expect(routes(first)[0][0]).toBe("Tunnel");
  expect(first[0].t).toBe(1.2);
  expect(
    heat(game, { ...f, side: 3 }, (p) => p).sites.get("BombsiteB")!.first[0]
      .won,
  ).toBe(false);
  expect(heat(game, { ...f, until: 1 }, (p) => p).sites.has("BombsiteB")).toBe(
    false,
  );
  expect(heat(game, { ...f, group: 0, player: 5 }, (p) => p).count).toBe(2);
  expect(heat(game, { ...f, group: -1 }, (p) => p).count).toBe(1);
});
test("missing loss counters are not zero, and the standard bonus has a ceiling", () => {
  expect([undefined, NaN, -1, 0, 1, 4, 9].map(lossMoney)).toEqual([
    null,
    null,
    null,
    1400,
    1900,
    3400,
    3400,
  ]);
});
