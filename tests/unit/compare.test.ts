import { describe, it, expect } from "vitest";
import { comparePair, duel, matchLine } from "../../src/compare";
import type { Member } from "../../src/model";

const player = (i: number): Member => ({
  id: String(i),
  name: "player" + i,
  kills: 10,
  deaths: i === 0 ? 0 : 5,
  assists: 2,
  hs: null,
  adr: 70 + i,
  rounds: 20,
  flashes: 4,
  flashed: 6,
  entries: 1,
  attempts: 2,
  utility: 20,
  clutches: 0,
});
const team = Array.from({ length: 5 }, (_, i) => player(i));

describe("side-by-side metrics", () => {
  it("reverses the highlight when columns swap, without hiding real zeroes", () => {
    expect(comparePair([0, 0.6], "%")).toEqual([
      { value: 0, text: "0%", edge: "behind" },
      { value: 60, text: "60%", edge: "ahead" },
    ]);
    expect(comparePair([0.6, 0], "%").map((r) => r.edge)).toEqual([
      "ahead",
      "behind",
    ]);
  });
  it("does not separate identical displayed values or incomplete pairs", () => {
    for (const values of [
      [0.921, 0.922],
      [null, 1],
      [NaN, 0],
      [1, Infinity],
      [0, 0],
    ]) {
      expect(comparePair(values, 2).every((p) => !p.edge)).toBe(true);
    }
    expect(comparePair([0.504, 0.501], "%").every((p) => !p.edge)).toBe(true);
    expect(comparePair([72, 13], 0, "neutral").every((p) => !p.edge)).toBe(
      true,
    );
  });
  it("adds raw counts before dividing and separates flash effects from throws", () => {
    expect(matchLine(team, false)).toMatchObject({
      adr: 72,
      kd: 2.5,
      kda: 3,
      assists: 10,
      flashes: 20,
      blinds: 30,
      perFlash: 1.5,
      damage: 100,
      openings: { count: "5 / 10", rate: 0.5 },
    });
    expect(matchLine([player(0)], true)).toMatchObject({
      kd: null,
      kda: null,
      adr: 70,
    });
    expect(matchLine([{ ...player(1), flashes: 0 }], true).perFlash).toBeNull();
    expect(duel(0, 0)).toEqual({ count: "0 / 0", rate: null });
    expect(duel(3, 2).rate).toBeNull();
    expect(duel(0, 2).rate).toBe(0);
  });
  it("keeps missing team stats out of comparisons independently", () => {
    for (const list of [team.slice(1), [team[1], ...team.slice(1)]]) {
      expect(matchLine(list, false)).toMatchObject({
        adr: null,
        kd: null,
        blinds: null,
        damage: null,
      });
    }
    expect(
      matchLine([{ ...player(0), flashed: null }, ...team.slice(1)], false),
    ).toMatchObject({ blinds: null, perFlash: null, adr: 72, flashes: 20 });
  });
});
