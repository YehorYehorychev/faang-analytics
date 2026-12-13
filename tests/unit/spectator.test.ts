import { expect, test } from "vitest";
import { trackLabel, conflict, type Box } from "../../src/replay/radar";
import { heat, defaults, routes } from "../../src/replay/heat";
import {
  carried,
  itemName,
  utilitySlots,
  utilityOf,
} from "../../src/replay/loadout";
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
test("personal event shortcuts count rounds once and include unnamed places", () => {
  const round: Replay["rounds"][number] = {
    winner: 3,
    side: 3,
    duration: 45,
    frames: [
      {
        t: 0,
        players: Array.from({ length: 10 }, (_, i) => ({
          x: 100 + i * 5,
          y: 80,
          yaw: 0,
          hp: 100,
        })),
      },
    ],
    events: [
      { kind: "death", by: 0, target: 5, x: 125, y: 80, t: 11 },
      { kind: "death", by: 0, target: 6, x: 130, y: 80, t: 12 },
      { kind: "death", by: 7, target: 0, x: 100, y: 80, t: 35 },
    ],
  };
  const game: Replay = {
    names: [],
    me: 0,
    map: "test",
    rounds: [round, { ...round, events: [] }, { ...round, side: 2 }],
  };
  const selected = { ...defaults, side: 3, player: 10, until: 30 };
  const kills = heat(game, { ...selected, kind: "kills" }, (p) => p);
  expect(kills.count).toBe(2);
  expect(kills.eventRounds).toBe(1);
  expect(kills.sites.size).toBe(0);
  expect(kills.moments.map((m) => [m.round, m.t, m.player])).toEqual([
    [0, 11, 0],
    [0, 12, 0],
  ]);
  expect(
    heat(game, { ...selected, kind: "deaths" }, (p) => p).eventRounds,
  ).toBe(0);
  expect(
    heat(game, { ...selected, kind: "deaths", until: 0 }, (p) => p).moments,
  ).toHaveLength(1);
  const team = heat(game, { ...defaults, kind: "kills" }, (p) => p);
  expect(team.eventRounds).toBe(2);
  expect(team.moments).toEqual([]);
});
test("live slots keep the primary through switches and retain both flashes", () => {
  expect(
    carried([
      { name: "knife" },
      { name: "glock" },
      { name: "c4" },
      { name: "ak47" },
    ]),
  ).toBe("ak47");
  expect(carried([{ name: "flashbang" }, { name: "usp_silencer" }])).toBe(
    "usp_silencer",
  );
  expect(carried([{ name: "knife" }, { name: "c4" }])).toBeUndefined();
  expect(utilityOf("weapon_incgrenade")).toBe("IN");
  expect(utilityOf("weapon_unknown")).toBeUndefined();
  expect(utilitySlots("FB×2 HE DC")).toEqual(["FB", "FB", "HE", "DC"]);
  expect(utilitySlots("")).toEqual([]);
  expect(itemName("m4a1")).toBe("M4A4");
  expect(itemName("m4a1_silencer")).toBe("M4A1-S");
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
