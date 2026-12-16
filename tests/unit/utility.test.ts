import { expect, test } from "vitest";
import { board } from "../../server/normalize";
import { healthLoss } from "../../src/replay/health";
import { siteReport, siteRounds } from "../../src/replay/siteReport";
import { formations, lane, openingAt } from "../../src/replay/formations";
import type { Marker, Replay, Round } from "../../src/replay/types";
import { demoUtility, faceitUtility, damageBand } from "../../src/utility";

function event(
  kind: Marker["kind"],
  by: number,
  target: number,
  t: number,
  extra: Partial<Marker> = {},
): Marker {
  return { kind, by, target, t, x: 0, y: 0, ...extra };
}
const names = Array.from({ length: 10 }, (_, i) => "p" + i);
const match = (...rounds: Round[]): Replay => ({
  names,
  rounds,
  map: "mirage",
  me: 2,
});
const places = [
  "BombsiteA",
  "PalaceInterior",
  "BombsiteB",
  "BombsiteB",
  "Apartments",
];
function round(side = 2, locations = places, events: Marker[] = []): Round {
  const frames = [0, 0.15, 0.2, 0.4, 14.85, 15].map((t) => ({
    t,
    players: names.map((_, i) => ({
      x: 2,
      y: 3,
      yaw: 0,
      hp: 100,
      place: i < 5 ? locations[i] : "Middle",
    })),
  }));
  return { events, frames, side, winner: 2, duration: 75 };
}
test("FACEIT counters are ratios of sums and unknown values are never filled", () => {
  const rows = [
    ["2", "1", "2"],
    ["8", "2", "0"],
    ["0", "0", "0"],
    ["1", "2", null],
    ["-1", null, "2.5"],
  ];
  const players = board(
    { status: "finished", game: "cs2", match_id: "m" },
    {
      rounds: [
        {
          match_id: "m",
          teams: [
            {
              players: rows.map(([n, s, f]) => ({
                player_stats: {
                  "Utility Count": n,
                  "Utility Successes": s,
                  "Flash Count": f,
                  "Flash Successes": f,
                },
              })),
            },
          ],
        },
      ],
    },
  ).boards[0].teams[0].players;
  const a = faceitUtility(players.slice(0, 3));
  expect(a.grenades).toEqual({ count: 10, success: 3, rate: 0.3 });
  expect(a.flashes.rate).toBe(1);
  expect(a.dealt).toBeNull();
  expect(faceitUtility([players[2]]).grenades).toEqual({
    count: 0,
    success: 0,
    rate: null,
  });
  expect(faceitUtility([players[3]]).grenades).toEqual({
    count: 1,
    success: null,
    rate: null,
  });
  expect(faceitUtility(players).flashes.count).toBeNull();
  expect(faceitUtility(players).grenades.count).toBeNull();
});
test("damage stops at the victim's remaining health after any earlier damage", () => {
  const hp = [100, 100];
  expect(healthLoss(hp, 0, 79, 21)).toBe(79);
  expect(healthLoss(hp, 0, 59, 0)).toBe(21);
  expect(healthLoss(hp, 0, 1, 0)).toBe(0);
  expect(healthLoss(hp, 1, 153, 0)).toBe(100);
});
test("enemy HE, fire ticks, early damage, teammate and self damage stay separate across swaps", () => {
  const g = match(
    round(2, places, [
      event("hit", 5, 0, 1, { amount: 14, item: "hegrenade" }),
      event("hit", 6, 0, 20, { amount: 6, item: "inferno" }),
      event("hit", 6, 0, 21, { amount: 4, item: "inferno" }),
      event("hit", 0, 1, 3, { amount: 8, item: "inferno" }),
      event("hit", 0, 0, 4, { amount: 2, item: "hegrenade" }),
      event("hit", -1, 0, 6, { amount: 25, item: "hegrenade" }),
      event("hit", 7, 0, 7, { amount: 1, item: "other" }),
    ]),
    round(3, places, [event("hit", 0, 5, 4, { amount: 7, item: "hegrenade" })]),
  );
  const { lines, mean, unknown } = demoUtility(g);
  expect(unknown).toBe(1);
  expect(mean).toBe(31 / 20);
  expect(lines[0]).toMatchObject({
    taken: 24,
    dealt: 7,
    early: 14,
    he: 14,
    fire: 10,
    friendlyDamage: 8,
    selfDamage: 2,
  });
  expect(lines[0].moments).toMatchObject([
    { round: 0, hp: 24, player: 0, t: 1 },
  ]);
  expect(lines[1].teamReceived).toBe(8);
  expect(demoUtility(g, 3).lines[0]).toMatchObject({
    rounds: 1,
    taken: 0,
    dealt: 7,
  });
  expect(demoUtility(g, 2).lines[5]).toMatchObject({
    rounds: 1,
    taken: 7,
    dealt: 0,
  });
  expect(lines.reduce((s, l) => s + l.dealt, 0)).toBe(
    lines.reduce((s, l) => s + l.taken, 0),
  );
});
test("a flash can affect multiple teammates but each victim counts only once", () => {
  const g = match(
    round(2, places, [
      event("arc", 0, -1, 1, { item: "flashbang" }),
      event("flash", 0, -1, 2, { id: 1 }),
      ...[0, 1, 1, 2, 6].map((target) =>
        event("blind", 0, target, 2, { end: 3.5, id: 1 }),
      ),
    ]),
  );
  expect(demoUtility(g).lines[0]).toMatchObject({
    throws: 1,
    items: { FB: 1 },
    friendlyFlashes: 1,
    teamBlinds: 2,
    friendlySeconds: 3,
    enemy: 1,
    enemySeconds: 1.5,
    selfBlinds: 1,
    effective: 1,
  });
  expect(demoUtility(g, 3).lines[0].teamBlinds).toBe(0);
});
test("exposure is relative to the observed lobby with explicit boundaries", () => {
  expect([0, 2, 3, 5, 6, 8].map((n) => damageBand(n, 4))).toEqual([
    "exposureNone",
    "exposureLow",
    "exposureMid",
    "exposureMid",
    "exposureHigh",
    "exposureVeryHigh",
  ]);
  expect(damageBand(0, 0)).toBe("exposureNone");
});
test("lineups use the current side and count equivalent setups regardless of player order", () => {
  const g = match(
    round(),
    round(2, places.slice().reverse()),
    round(3),
    round(2, ["Mid", "Mid", "BombsiteB", "BombsiteB", "BombsiteB"]),
  );
  const a = formations(g, 0, 2, 15);
  expect(a.complete).toBe(3);
  expect(a.patterns[0].groups).toEqual([
    ["A", 2],
    ["B", 3],
  ]);
  expect(a.patterns[0].examples.map((s) => s.round)).toEqual([0, 1]);
  expect(formations(g, 1, 3, 15).patterns[0].groups).toEqual([["Mid", 5]]);
  expect(formations(g, 0, 3, 15).total).toBe(1);
  expect(lane("de_nuke", "Ramp")).toBe("Ramp");
  expect(lane("unknown", "Connector")).toBe("Connector");
});
test("missing snapshots, early deaths and short rounds never turn into five-person setups or phantom time", () => {
  const g = match(
    round(2, places, [event("death", 5, 0, 0.18)]),
    { ...round(), duration: 2 },
    round(2, places.slice(0, 4)),
    { ...round(), frames: [] },
  );
  const s = formations(g, 0, 2, 15);
  expect(s).toMatchObject({
    total: 4,
    complete: 0,
    short: 1,
    dead: 1,
    missing: 2,
    patterns: [],
  });
  expect(s.partial).toHaveLength(1);
  expect(s.partial[0].examples[0].round).toBe(2);
  expect(formations(match(g.rounds[0]), 0, 2, 15).players[0].zones).toEqual([]);
  expect(s.losses).toMatchObject([{ round: 0, player: 0, t: 0.18 }]);
  expect(
    formations(match(round()), 0, 2, 15).players[1].zones[0][1],
  ).toBeCloseTo(0.15);
});

test("a recurring area can appear in distinct full lineups, excluding spawns and incomplete samples", () => {
  const g = match(
    round(),
    round(2, ["AMain", "BombsiteA", "Middle", "BombsiteB", "BMain"]),
    round(2, ["BMain", "BMain", "BombsiteA", "Middle", "Connector"]),
  );
  const s = formations(g, 0, 2, 15);
  expect(s.patterns).toHaveLength(3);
  expect(s.repeats).toContainEqual({ area: "A", size: 2, count: 2 });
  expect(s.repeats).toContainEqual({ area: "Mid", size: 1, count: 2 });
  expect(formations(match(round()), 0, 2, 15).repeats).toEqual([]);
});
test("missing players do not dilute per-player exposure or remove their team's round", () => {
  const r = round();
  for (const frame of r.frames) frame.players[0] = null;
  const stats = demoUtility(match(r), 2);
  expect(stats.lines[0].rounds).toBe(0);
  expect(stats.teamRounds).toEqual([1, 0]);
});
test("the snapshot uses recorded spawn coordinates and separates nearby and uncertain callouts", () => {
  const r = round(3, ["CTSpawn", "CTSpawn", "CTSpawn", "Middle", "BombsiteB"]);
  const g = match(r);
  g.centers = { A: { x: 1300, y: 0 }, B: { x: 3400, y: 0 } };
  const last = r.frames.at(-1)!;
  last.players[0]!.x = 1000;
  last.players[1]!.x = 2230;
  const s = formations(g, 0, 3, 15);
  expect(s.complete).toBe(0);
  expect(s.partial[0].examples[0].places).toEqual([
    "NearA",
    "Unresolved",
    "CTSpawn",
    "Middle",
    "BombsiteB",
  ]);
  expect(s.partial[0].groups).toContainEqual(["A", 1]);
  expect(s.partial[0].groups).toContainEqual(["CTSpawn", 1]);
  delete g.centers;
  expect(formations(g, 0, 3, 15).partial).toHaveLength(0);
});
test("only the observed 5 s window is integrated, clipped at first death", () => {
  const r = round(2, places, [
    event("death", 5, 0, 14.95),
    event("death", 6, 2, 15),
  ]);
  const data = formations(match(r), 0, 2, 15);
  expect(data.players[0].zones[0][1]).toBeCloseTo(0.1);
  expect(data.losses).toMatchObject([{ t: 14.95, player: 0, round: 0 }]);
  expect(data.dead).toBe(1);
});
test("site report distinguishes group presence from plant, accounts for rotations, switches and missing sites", () => {
  const r = round(2, Array(5).fill("Middle"));
  const at = (t: number, site: string, ids: number[]) => ({
    t,
    players: r.frames[0].players.map(
      (p, i) => p && { ...p, place: ids.includes(i) ? site : "Middle" },
    ),
  });
  r.frames = [
    at(0, "BombsiteA", [0]),
    at(1, "BombsiteA", [0]),
    at(6, "BombsiteA", [3]),
    at(7, "BombsiteA", [0, 1]),
    at(8, "BombsiteB", [2, 4]),
  ];
  r.plant = { at: 10, site: "B", attempts: [] };
  const solo = {
    ...r,
    winner: 3,
    frames: [
      at(1, "BombsiteA", [0]),
      at(6.1, "BombsiteA", [1]),
      at(10.1, "BombsiteB", [1, 2]),
    ],
  };
  const other = { ...r, side: 3, frames: [at(4, "BombsiteA", [5, 6])] };
  const unknown = {
    ...r,
    plant: { at: 9, attempts: [] },
    frames: [at(7, "BombsiteB", [0, 1])],
  };
  unknown.frames[0].players[1]!.hp = 0;
  const g = match(r, solo, other, unknown);
  const a = siteReport(g, 0);
  expect(a).toMatchObject({
    rounds: 3,
    plantCount: 3,
    located: 2,
    unknown: [{ round: 3, t: 9 }],
  });
  expect(a.data.A.entries).toMatchObject([{ round: 0, t: 6 }]);
  expect(a.data.B.entries).toMatchObject([{ round: 0, t: 8 }]);
  expect(a.data.A.plants).toEqual([]);
  expect(a.data.B.plants).toMatchObject([
    { round: 0, won: true },
    { round: 1, won: false },
  ]);
  expect(siteReport(g, 1).data.A.entries).toMatchObject([{ round: 2, t: 4 }]);
  expect(siteReport(g, 1).supported.has("B")).toBe(false);
  const eliminated = {
    ...r,
    frames: [at(5, "BombsiteA", [0, 1])],
    events: [event("death", 5, 1, 4.9)],
  };
  expect(siteReport(match(eliminated), 0).data.A.entries).toHaveLength(0);
  expect(
    siteReport({ ...match(round()), map: "cs_office" }, 1).applicable,
  ).toBe(false);
});

test("map previews follow the replay numbers and the last live sample, even when a player dies", () => {
  const r = round(3, places, [event("death", 0, 5, 14.99)]);
  const game = match(r);
  const ct = openingAt(game, 0, 0, 15);
  expect(ct.groups).toEqual(formations(game, 0, 3, 15).patterns[0].groups);
  const t = openingAt(game, 0, 1, 15);
  expect(t.slots[0]).toMatchObject({ index: 5, point: null, dead: true });
  expect(t.groups).toEqual([["Mid", 4]]);
  expect(openingAt(game, 0, 0, 20).slots.every((s) => s.point == null)).toBe(
    true,
  );
  r.duration = 14;
  expect(openingAt(game, 0, 0, 15)).toMatchObject({ short: true, groups: [] });
});
test("entry, plant and planter belong to the same site and round", () => {
  const r = round(2, places, [event("bomb", 4, -1, 24)]);
  r.plant = { at: 24, attempts: [], site: "B" };
  const b = siteReport(
    match(r, { ...r, side: 3 }, { ...r, events: [], plant: undefined }),
    0,
  ).data.B;
  const rows = siteRounds(b);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    round: 0,
    entry: { round: 0 },
    plant: { player: 4, t: 24 },
  });
  expect(rows[1].plant).toBeUndefined();
  expect(
    siteReport(match({ ...r, side: 3 }), 1).data.B.plants[0].player,
  ).toBeUndefined();
});
