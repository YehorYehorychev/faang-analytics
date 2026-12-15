import { expect, test } from "vitest";
import { estimate, type Squad } from "../../src/lobby";

function team(strong: boolean): Squad {
  return {
    name: strong ? "A" : "B",
    rating: strong ? 1600 : 1500,
    cores: strong ? [{ members: [0, 1, 2], games: 4, wins: 3 }] : [],
    players: Array.from({ length: 5 }, (_, index) => ({
      name: String(index),
      level: 7,
      elo: null,
      streak: 0,
      total: null,
      utility: null,
      failed: false,
      form: {
        games: 10,
        rounds: 200,
        wins: strong ? 7 : 4,
        kills: strong ? 180 : 140,
        deaths: 160,
        assists: strong ? 50 : 30,
        damage: strong ? 18000 : 14000,
        rating: null,
      },
    })),
  };
}

function contributions(a: Squad, b: Squad) {
  const { p, drivers } = estimate([a, b], true);
  expect(drivers).toBeDefined();
  const sum = Object.values(drivers!).reduce<number>((s, x) => s + (x ?? 0), 0);
  expect(0.5 + sum).toBeCloseTo(p!, 13);
  return drivers!;
}

test("drivers reconstruct both directions including the probability cap", () => {
  const a = team(true),
    b = team(false);
  for (const rating of [1600, 3500]) {
    a.rating = rating;
    const positive = contributions(a, b),
      negative = contributions(b, a);
    for (const key of Object.keys(positive) as (keyof typeof positive)[]) {
      expect(positive[key]).toBeGreaterThan(0);
      expect(negative[key]).toBeCloseTo(-positive[key]!, 13);
    }
  }
});

test("drivers separate excluded inputs from neutral inputs", () => {
  const a = team(true),
    b = team(false);
  expect(Object.values(contributions(a, a))).toEqual([0, 0, 0, 0, 0, 0]);
  b.players[0].level = null;
  const unranked = contributions(a, b);
  expect(unranked.strength).toBeNull();
  expect(unranked.shared).toBeGreaterThan(0);
  b.players[0].level = 7;
  b.players[0].form.games = 4;
  const partial = contributions(a, b),
    reversed = contributions(b, a);
  expect(partial.strength).toBeNull();
  expect(partial.shared).toBeNull();
  for (const key of ["wr", "kd", "adr", "assists"] as const) {
    expect(partial[key]).toBeGreaterThan(0);
    expect(reversed[key]).toBeCloseTo(-partial[key], 13);
  }
  b.players[1].form.games = 4;
  expect(estimate([a, b], true).drivers).toBeUndefined();
  expect(estimate([a, a], false).drivers).toBeUndefined();
});
