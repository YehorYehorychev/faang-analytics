import { expect, test } from "vitest";
import {
  analyzeReplay,
  lastMatches,
  summarizeInsights,
} from "../../src/replay/insights";
import type { Marker, Round } from "../../src/replay/types";
import type { Match } from "../../src/model";

const me = 3;
const death = (t: number, by: number, target: number): Marker => ({
  kind: "death",
  t,
  by,
  target,
  x: 0,
  y: 0,
});
const round = (...events: Marker[]): Round => ({
  events,
  side: 2,
  duration: 60,
  winner: 3,
  frames: [],
});
const analyze = (...rounds: Round[]) =>
  analyzeReplay({ map: "Mirage", me, rounds, names: [] });
const match = (time: number): Match => ({
  id: String(time),
  time,
  win: true,
  map: "Mirage",
  score: [13, 9],
  series: false,
  kills: null,
  deaths: null,
  assists: null,
  adr: null,
  rounds: 22,
  hs: null,
});

test("a unique opposing first kill starts a 10 second window in the same round", () => {
  const entry = death(2, me, 8);
  const stats = analyze(
    round(entry, death(12, 7, me)),
    round(entry, death(12.01, 7, me)),
    round(entry),
    round(death(3, 7, me)),
    round(death(1, 2, 6), entry, death(3, 7, me)),
    round(death(1, -1, 7), entry),
    round(death(1, me, 1), entry),
    round(entry, death(2, 7, 4)),
  );
  expect(stats).toMatchObject({ entries: 3, earlyDeaths: 1, deaths: 4 });
  expect(stats.T.size).toBe(0);
});

test("trades cover every enemy death and require a teammate to kill the same opponent", () => {
  const loss = death(10, 8, me);
  const stats = analyze(
    round(death(2, 4, 7), loss, death(11, 4, 9), death(15, 1, 8)),
    round(loss, death(15.01, 0, 8)),
    round(loss, death(10, 2, 8)),
    round(loss, death(11, me, 8)),
    round(loss, death(11, 9, 8)),
    round(loss, death(11, -1, 8)),
    round(loss, death(11, 2, 5)),
    round(loss),
    round(death(11, 2, 8)),
    round(death(2, me, me), death(3, -1, me), death(4, 1, me)),
  );
  expect(stats).toMatchObject({ deaths: 8, traded: 1, entries: 0 });
});

function duel(place: string, side: number, died = false) {
  const rd = round(died ? death(3, 5, me) : death(3, me, 5));
  rd.side = side;
  const people = Array.from({ length: 10 }, (_, i) => ({
    hp: 100,
    yaw: 0,
    x: 0,
    y: 0,
    place: i === me ? place : "Elsewhere",
  }));
  rd.frames = [
    { t: 2.95, players: people },
    { t: 3, players: people.map(() => null) },
  ];
  return rd;
}

test("sum each callout before ranking K−D separately by map and actual side", () => {
  const a = analyze(
    duel("Mid", 2),
    duel("Mid", 2),
    duel("Ramp", 2),
    duel("Vent", 3, true),
    duel("Cave", 3, true),
  );
  const b = analyze(
    duel("Mid", 2, true),
    duel("Mid", 2, true),
    duel("Ramp", 2),
    duel("Vent", 3, true),
    duel("   ", 3),
  );
  const c = { ...analyze(duel("Mid", 3)), map: "Nuke" };
  const records = new Map([
    ["1", a],
    ["2", b],
    ["3", c],
  ]);
  const stats = summarizeInsights(
    [match(1), match(2), match(3), match(4)],
    records,
  );
  expect(stats).toMatchObject({
    analyzed: 3,
    entries: 6,
    deaths: 5,
    traded: 0,
    earlyDeaths: 0,
    maps: [
      {
        map: "Mirage",
        games: 2,
        T: { name: "Ramp", kills: 2, deaths: 0 },
        CT: { name: "Cave", kills: 0, deaths: 1 },
      },
      {
        map: "Nuke",
        games: 1,
        T: undefined,
        CT: { name: "Mid", kills: 1, deaths: 0 },
      },
    ],
  });
  expect(a.T.get("Mid")?.deaths).toBe(0);
});

test("ties favor more kills then name, and stale positions are skipped", () => {
  const stale = duel("Missing", 2);
  stale.frames[0].t = 1;
  const game = analyze(
    duel("A", 2),
    duel("B", 2),
    duel("B", 2),
    duel("B", 2, true),
    duel("B", 3),
    duel("A", 3),
    stale,
  );
  expect(game.T.has("Missing")).toBe(false);
  const { maps } = summarizeInsights([match(1)], new Map([["1", game]]));
  expect(maps[0]).toMatchObject({ T: { name: "B" }, CT: { name: "A" } });
});

test("use the latest 30 distinct finished games, even if some cannot be analyzed", () => {
  const history = Array.from({ length: 31 }, (_, i) => match(i));
  const recent = lastMatches([
    ...history,
    match(30),
    { ...match(31), win: null, finished: false },
    { ...match(32), win: null, finished: true, series: true },
  ]);
  expect(recent).toHaveLength(30);
  expect(recent[0].id).toBe("32");
  expect(recent.at(-1)?.id).toBe("2");
  const records = new Map([
    ["1", analyze(duel("Old", 2))],
    ["2", analyze(duel("New", 3))],
  ]);
  records.set("2", analyze(duel("New", 2, true)));
  expect(summarizeInsights(recent, records)).toMatchObject({
    analyzed: 1,
    deaths: 1,
    entries: 0,
    maps: [{ T: { name: "New" }, CT: undefined }],
  });
  expect(summarizeInsights([], records)).toMatchObject({
    analyzed: 0,
    maps: [],
  });
});

test("a player in the second lineup uses the opposite side for area rankings", () => {
  const rd = duel("Mid", 2);
  rd.events = [death(3, 8, 3)];
  rd.frames[0].players[8]!.place = "Window";
  const stats = analyzeReplay({
    map: "Mirage",
    me: 8,
    rounds: [rd],
    names: [],
  });
  expect(stats.T.size).toBe(0);
  expect(stats.CT.get("Window")).toMatchObject({ kills: 1, deaths: 0 });
});
