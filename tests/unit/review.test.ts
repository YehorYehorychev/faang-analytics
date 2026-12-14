import { expect, test } from "vitest";
import {
  coachRows,
  patternRows,
  readBookmarks,
  syncOffsets,
  totals,
  utilityRows,
} from "../../src/replay/review";
import type { Replay, Round, Marker } from "../../src/replay/types";
import { winsChange } from "../../src/FormStats";

function event(
  kind: Marker["kind"],
  t: number,
  by: number,
  target: number,
  extra: Partial<Marker> = {},
): Marker {
  return { kind, t, by, target, x: 0, y: 0, ...extra };
}
function round(events: Marker[], extra: Partial<Round> = {}): Round {
  return {
    side: 2,
    winner: 3,
    events,
    duration: 40,
    frames: [0, 9, 14].map((t) => ({
      t,
      players: Array.from({ length: 10 }, (_, n) => ({
        x: n,
        y: 0,
        z: 0,
        hp: 100,
        yaw: 0,
        place: t ? "B" : "Spawn",
      })),
    })),
    ...extra,
  };
}
const match = (...rounds: Round[]): Replay => ({
  names: Array.from({ length: 10 }, (_, i) => "P" + i),
  me: 2,
  map: "mirage",
  rounds,
});
test("explain a change in win rate using the actual wins", () => {
  expect(winsChange(2, "ru")).toBe("На 2 победы больше");
  expect(winsChange(-1, "uk")).toBe("На 1 перемогу менше");
  expect(winsChange(5, "en")).toBe("5 more wins");
});
test("coach compares only eligible rounds and synchronizes the first kill, including very short rounds", () => {
  const first = event("death", 11, 6, 2);
  const loss = round([first]);
  const win = round([event("death", 14, 2, 6)], { winner: 2 });
  const traded = round([first, event("death", 16, 1, 6)]);
  const tied = round([first, event("death", 11, 1, 7)]);
  const game = match(loss, traded, tied, win);
  const moments = coachRows(game);
  expect(moments).toHaveLength(1);
  expect(moments[0].match?.round).toBe(3);
  expect(coachRows(game, game, 3)).toHaveLength(0);
  expect(coachRows(game, { ...game, map: "dust2" })[0].match).toBeUndefined();
  expect(
    coachRows(game, match({ ...win, side: 3, winner: 3 }))[0].match,
  ).toBeUndefined();
  expect(syncOffsets([moments[0].loss, moments[0].match!])).toEqual([8, 11]);
  expect(
    syncOffsets([
      { round: 0, t: 2 },
      { round: 2, t: 14 },
    ]),
  ).toEqual([0, 12]);
  expect(syncOffsets()).toEqual([0, 0]);
});
test("routes and contacts use the tracked side, stop at death and exclude teammates", () => {
  const rd = round([event("hit", 1, 5, 7), event("death", 11, 3, 7)]);
  const game = match(rd, { ...rd, side: 3 });
  const [r] = patternRows(game, 7, 3, 20, "all");
  expect(r).toMatchObject({
    round: 0,
    side: 3,
    t: 11,
    contact: 11,
    zone: "B",
    won: true,
  });
  expect(r.path).toHaveLength(2);
  expect(patternRows(game, 7, 2, 10, "all")[0].contact).toBeUndefined();
  expect(patternRows(game, 7, 0, 20, "low")).toHaveLength(0);
});
test("blind windows, deduplication, friendly and self events, overlapping flashes and damage", () => {
  const flash = event("flash", 10, 2, -1, { id: 4 });
  const blind = event("blind", 10, 2, 8, { id: 4, end: 14 });
  const game = match(
    round([
      flash,
      blind,
      blind,
      { ...blind, target: 2 },
      { ...blind, target: 3 },
      { ...blind, id: 9, target: 7 },
      event("hit", 10.8, 4, 8),
      { ...flash, t: 11, by: 3, id: 6 },
      { ...blind, t: 11, by: 3, id: 6 },
      event("death", 12, 0, 8),
      event("death", 14, 1, 8),
      event("hit", 14, 2, 6, { item: "hegrenade", amount: 32 }),
      event("hit", 14, 2, 3, { item: "hegrenade", amount: 50 }),
      event("hit", 18, 3, 7, { item: "inferno", amount: 9 }),
    ]),
  );
  const rows = utilityRows(game, 2);
  expect(totals(rows)).toEqual({
    flashes: 2,
    effective: 2,
    enemy: 2,
    friendly: 1,
    self: 1,
    contacts: 2,
    kills: 1,
    he: 32,
    burn: 9,
  });
  expect(rows[0].contact).toBe(10.8);
  expect(rows[1].kills).toBe(1);
  expect(utilityRows(game, 3)).toEqual([]);
});
test("bookmarks only restore in-range event coordinates, time and player slots", () => {
  const b = {
    round: 0,
    t: 10,
    level: "all",
    player: 3,
    note: "round",
    items: [{ kind: "drawPen", points: [{ x: 5, y: 6 }] }],
  };
  const json = JSON.stringify([
    b,
    null,
    { ...b, items: [{}] },
    { ...b, player: 10 },
    { ...b, round: 10 },
    { ...b, t: 41 },
    { ...b, level: "upper" },
    { ...b, note: "a".repeat(245) },
  ]);
  expect(readBookmarks(json, match(round([])))).toEqual([b]);
});
