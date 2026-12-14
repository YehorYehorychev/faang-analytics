import { expect, test } from "vitest";
import { placeNumbers, type BadgeOffsets } from "../../src/replay/badges";
import { trackLabel, conflict, type Box } from "../../src/replay/radar";
import { silhouettes, iconType } from "../../src/replay/gear";
import { aliveChange } from "../../src/replay/motion";
import { heat, defaults, routes, openingLoss } from "../../src/replay/heat";
import {
  effects,
  carried,
  itemName,
  utilitySlots,
  utilityOf,
} from "../../src/replay/loadout";
import { lossMoney } from "../../src/replay/parse";
import type { Replay, Round, Marker } from "../../src/replay/types";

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

const death = (t: number, by: number, target: number): Marker => ({
  t,
  by,
  target,
  x: 200,
  y: 400,
  z: 0,
  kind: "death",
});
const roundWith = (...events: Marker[]): Round => ({
  events,
  duration: 40,
  side: 2,
  winner: 3,
  frames: [
    {
      t: 14.9,
      players: Array.from({ length: 10 }, () => ({
        hp: 100,
        yaw: 0,
        x: 200,
        y: 400,
        z: 0,
        place: "Middle",
      })),
    },
  ],
});

test("a response is from a teammate, against the same opponent, up to five seconds later", () => {
  const loss = death(15, 6, 1);
  expect(
    openingLoss(roundWith(loss, death(15.2, 2, 5), death(20, 3, 6)))?.answer,
  ).toBe(5);
  for (const other of [
    death(20.01, 3, 6),
    death(16, 7, 6),
    death(16, 1, 6),
    death(16, 3, 7),
    death(16, -1, 6),
  ]) {
    expect(openingLoss(roundWith(loss, other))?.answer).toBeUndefined();
  }
  for (const first of [
    death(1, 2, 1),
    death(1, -1, 4),
    death(1, 6, -1),
    death(15, 2, 5),
  ]) {
    expect(openingLoss(roundWith(first, loss))).toBeUndefined();
  }
});
test("opening deaths are selected before applying player, time, side and floor filters", () => {
  const game: Replay = {
    map: "de_nuke",
    me: 1,
    names: [],
    rounds: [
      roundWith(death(15, 6, 1), death(18, 3, 6)),
      roundWith(death(12, 1, 6), death(14, 8, 1)),
      { ...roundWith(death(11, 6, 1)), side: 3 },
    ],
  };
  const filter = {
    ...defaults,
    kind: "deaths" as const,
    opening: true,
    until: 15,
    side: 2,
    player: 10,
  };
  const d = heat(game, filter, (p) => p);
  expect(d.count).toBe(2);
  expect(d.eventRounds).toBe(1);
  expect(d.moments).toMatchObject([
    { answer: 3, round: 0, player: 1, won: false },
  ]);
  expect(heat(game, filter, (p) => p, "lower").eventRounds).toBe(0);
  const both = heat(game, { ...filter, player: -1, group: -1 }, (p) => p);
  expect(both.moments.map((x) => x.won)).toEqual([false, true]);
  const enemy = heat(
    game,
    { ...filter, player: -1, side: 3, group: 1 },
    (p) => p,
  );
  expect(enemy.moments).toMatchObject([
    { round: 1, player: 6, won: true, answer: 2 },
  ]);
  expect(heat(game, { ...filter, opening: false }, (p) => p).eventRounds).toBe(
    2,
  );
});
test("alive counts use all losses between frames and group equal timestamps", () => {
  const rd = roundWith(death(14.92, 1, 5), death(15, 3, 6), death(15, 7, 0));
  expect(aliveChange(rd, 15)).toEqual({ before: [5, 4], after: [4, 3] });
  expect(aliveChange(rd, 14)).toBeUndefined();
  expect(aliveChange(roundWith(death(15, -1, -1)), 15)).toBeUndefined();
  expect(aliveChange(roundWith(death(16, 3, 6)), 16)).toBeUndefined();
});

test("a stale plate returns to its moving player without a long leader", () => {
  let last: Box = {
    x: 300,
    y: 340,
    w: 86,
    h: 22,
    time: 0,
    anchor: { x: 300, y: 500 },
    opacity: 1,
  };
  for (let tick = 1; tick <= 90; tick++) {
    const p = { x: 300 + tick, y: 500, w: 24, h: 24 };
    last = trackLabel(p, 86, 22, [p], 29, last, tick / 60);
    if (last.opacity)
      expect(
        Math.hypot(
          Math.max(0, Math.abs(last.x - p.x) - 43),
          Math.max(0, Math.abs(last.y - p.y) - 11),
        ),
      ).toBeLessThanOrEqual(2.8 * 22);
  }
  expect(last).toMatchObject({ x: 390, y: 471, opacity: 1 });
});

test("spectator glyphs are distinct and unknown items never borrow an icon", () => {
  expect(new Set(Object.values(silhouettes).map(([, d]) => d)).size).toBe(40);
  expect(new Set(Object.values(effects).map((e) => e.shape)).size).toBe(6);
  for (const id of Object.keys(silhouettes))
    expect(iconType("weapon_" + id)).toBe(id);
  expect(iconType("weapon_knife_t")).toBe("knife");
  expect(iconType("weapon_unknown")).toBeNull();
});

test("overlapping numbers separate without moving the replay samples or drifting on pause", () => {
  const players = Array.from({ length: 5 }, (_, i) => ({
    point: { x: 400, y: 410 },
    i,
  }));
  const memory: BadgeOffsets = new Map();
  const shown = placeNumbers(players, 1, 0, 1, memory);
  expect(shown[0]).toEqual(players[0].point);
  for (const [i, p] of shown.entries()) {
    expect(players[i].point).toEqual({ x: 400, y: 410 });
    expect(Math.hypot(p.x - 400, p.y - 410)).toBeLessThanOrEqual(31.001);
    for (const q of shown.slice(0, i))
      expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(17);
  }
  expect(placeNumbers(players, 1, 0, 1, memory)).toEqual(shown);
  const separated = players.map(({ i }) => ({
    i,
    point: { x: 400 + i * 80, y: 410 },
  }));
  for (let j = 1; j <= 45; j++)
    placeNumbers(separated, 1, 0, 1 + j / 60, memory);
  expect(placeNumbers(separated, 1, 0, 1.8, memory)).toEqual(
    separated.map((m) => m.point),
  );
});
