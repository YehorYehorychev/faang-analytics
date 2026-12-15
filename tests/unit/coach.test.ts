import { describe, it, expect } from "vitest";
import { copy, languages, translate } from "../../src/i18n";
import { clockAt } from "../../src/replay/clock";
import {
  empty,
  place,
  changeHistory,
  validShape,
  type Shape,
} from "../../src/replay/strategies";
import { playerSide, sideColor, smokePaint } from "../../src/replay/sides";
import type { Round } from "../../src/replay/types";
const round: Round = {
  events: [],
  frames: [],
  winner: 3,
  side: 2,
  limit: 115,
  duration: 105,
  plant: {
    at: 68,
    length: 40,
    attempts: [
      { at: 92, player: 7, length: 5, stopped: 94 },
      { at: 100, player: 9, length: 5 },
    ],
    outcome: { kind: "defused", at: 105 },
  },
};
describe("Replay clock", () => {
  it("starts at the recorded time, not the duration of the clip", () => {
    expect(clockAt(round, 0).display).toBe("1:55");
    expect(clockAt(round, 16).display).toBe("1:39");
    expect(clockAt(round, 66.7).display).toBe("0:49");
    expect(clockAt(round, 68).display).toBe("40.0");
    expect(clockAt({ ...round, limit: undefined }, 9).display).toBe("+0:09");
  });
  it("tracks aborted and completed placements across backward seeks without moving the round clock", () => {
    const demo = {
      ...round,
      placements: [
        { at: 40, player: 3, stopped: 41, length: 3 },
        { at: 65, player: 7, length: 3 },
      ],
    };
    expect(clockAt(demo, 39).placing).toBeUndefined();
    expect(clockAt(demo, 40.2).attempt).toMatchObject({
      interrupted: false,
      left: "2.8",
    });
    expect(clockAt(demo, 41).attempt?.interrupted).toBe(true);
    expect(clockAt(demo, 43).attempt).toBeUndefined();
    expect(clockAt(demo, 66.5)).toMatchObject({
      display: "0:49",
      placing: true,
      attempt: { player: 7, progress: 0.5, left: "1.5" },
    });
    expect(clockAt(demo, 68).mode).toBe("plantClock");
    expect(clockAt(demo, 63).attempt).toBeUndefined();
    expect(clockAt(demo, 106).display).toBe("3.0");
  });
  it("shows the current attempt only, even when seeking backwards", () => {
    expect(clockAt(round, 105).outcome).toBe("defused");
    expect(clockAt(round, 103).attempt).toMatchObject({
      player: 9,
      progress: 0.6,
      left: "2.0",
      margin: 3,
    });
    expect(clockAt(round, 103).outcome).toBeUndefined();
    expect(clockAt(round, 97).attempt).toBeUndefined();
    expect(clockAt(round, 94).attempt?.interrupted).toBe(true);
    expect(clockAt(round, 93).attempt?.interrupted).toBe(false);
    expect(clockAt(round, 5).attempt).toBeUndefined();
  });
  it("distinguishes a negative margin from the actual explosion event", () => {
    const late: Round = {
      ...round,
      duration: 109,
      plant: {
        at: 68,
        length: 40,
        attempts: [{ at: 102, player: 4, length: 10 }],
        outcome: { kind: "exploded", at: 109 },
      },
    };
    expect(clockAt(late, 106).attempt?.margin).toBe(-4);
    expect(clockAt(late, 108.5)).toMatchObject({
      display: "0.0",
      outcome: undefined,
    });
    expect(clockAt(late, 109).outcome).toBe("exploded");
    const missing = {
      ...round,
      plant: { at: 68, attempts: [{ player: 3, at: 69 }] },
    };
    expect(clockAt(missing, 80).display).toBe("C4");
    expect(clockAt(missing, 80).attempt?.progress).toBeUndefined();
    expect(clockAt(missing, 80).outcome).toBeUndefined();
  });
});
it("moves a player without duplicating them and restores cleared drawings", () => {
  const p: Shape = { kind: "drawPlayer", slot: 3, points: [{ x: 45, y: 17 }] };
  const board = changeHistory(empty, [p]);
  const second = place(board.list[1], { ...p, points: [{ x: 10, y: 40 }] });
  expect(second).toHaveLength(1);
  expect(second[0].points[0].x).toBe(10);
  expect(p.points[0].x).toBe(45);
  const clear = changeHistory(changeHistory(board, second), []);
  expect(changeHistory(clear, -1).at).toBe(2);
  expect(changeHistory(changeHistory(clear, -1), 1).at).toBe(3);
  expect(changeHistory(changeHistory(clear, -1), [p]).list).toEqual([
    [],
    [p],
    second,
    [p],
  ]);
});
it("uses EN UA RU menu order independently of translation indices and follows product copy rules", () => {
  expect(Object.keys(languages)).toEqual(["en", "uk", "ru"]);
  expect(translate("uk")("title")).toBe("Твоя гра");
  expect(translate("ru")("title")).toBe("Твоя игра");
  for (const translations of Object.values(copy))
    for (const value of translations) expect(value).not.toMatch(/[\u2014;]/);
  for (const key of [
    "title",
    "accent",
    "tagline",
    "secure",
    "matchesDesc",
    "mapsDesc",
    "compareDesc",
    "tacticIntro",
  ] as const)
    for (const value of copy[key]) expect(value).not.toMatch(/\.$/);
});

describe("Round side cues", () => {
  it("changes both teams at half time and handles missing throwers", () => {
    for (const slot of [0, 4, 5, 9]) {
      expect(playerSide(3, slot)).toBe(slot < 5 ? 3 : 2);
      expect(playerSide(2, slot)).toBe(slot < 5 ? 2 : 3);
    }
    expect(playerSide(2, -1)).toBeUndefined();
    expect(playerSide(3, 10)).toBeUndefined();
    expect(playerSide(0, 1)).toBeUndefined();
    expect(new Set([sideColor(), sideColor(2), sideColor(3)]).size).toBe(3);
    expect(smokePaint(2).base).not.toBe(smokePaint(3).base);
    expect(smokePaint().base).not.toBe(smokePaint(2).base);
  });
  it("accepts unassigned smoke on older sheets but rejects invalid assignments", () => {
    const smoke: Shape = { kind: "drawSmoke", points: [{ x: 13, y: 32 }] };
    expect(validShape(smoke)).toBe(true);
    expect(validShape({ ...smoke, smokeSide: 2 })).toBe(true);
    expect(validShape({ ...smoke, smokeSide: 3 })).toBe(true);
    expect(
      validShape(
        JSON.parse(
          '{"kind":"drawSmoke","points":[{"x":13,"y":32}],"smokeSide":4}',
        ),
      ),
    ).toBe(false);
    expect(validShape({ ...smoke, kind: "drawFire", smokeSide: 3 })).toBe(
      false,
    );
  });
});
