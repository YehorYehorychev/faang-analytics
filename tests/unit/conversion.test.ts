import { describe, expect, it } from "vitest";
import type { Match } from "../../src/model";
import { mapTrend, situations } from "../../src/replay/conversion";
import type {
  Economy,
  Frame,
  Marker,
  Replay,
  Round,
} from "../../src/replay/types";

function start(): Frame {
  return {
    t: 0,
    players: Array.from({ length: 10 }, () => ({
      x: 1,
      y: 1,
      yaw: 0,
      hp: 100,
    })),
  };
}
function round(extra: Partial<Round> = {}): Round {
  return {
    side: 3,
    winner: 3,
    duration: 70,
    events: [],
    frames: [start()],
    ...extra,
  };
}
function game(...rounds: Round[]): Replay {
  return { names: [], map: "test", me: 1, rounds };
}
function death(target: number, t: number): Marker {
  return { target, t, by: -1, x: 0, y: 0, kind: "death" };
}
function equipment(ours: number, theirs: number): Economy {
  return {
    losses: [0, 0],
    players: Array.from({ length: 10 }, (_, index) => ({
      cash: 0,
      spent: 0,
      armor: 0,
      helmet: false,
      kit: false,
      items: [],
      utility: "",
      equipment: index < 5 ? ours : theirs,
    })),
  };
}

describe("Round conversion", () => {
  it("orders events and counts each real advantage once, even with duplicate deaths", () => {
    const events = [
      death(9, 10),
      death(7, 7),
      death(7, 8),
      death(6, 12),
      death(1, 13),
    ];
    const { results } = situations([game(round({ events, winner: 2 }))]);
    expect(results.lead[0]).toEqual([
      { source: 0, round: 0, side: 3, t: 7, won: false },
    ]);
    expect(results.behind[1]).toMatchObject([{ t: 7, side: 2, won: true }]);
    expect(results.double[0]).toMatchObject([{ t: 10, won: false }]);
    expect(results.lead[1]).toHaveLength(0);
    expect(events[0].t).toBe(10);
  });

  it("does not invent an intermediate 5v4 for simultaneous deaths", () => {
    const { results } = situations([
      game(
        round({ events: [death(4, 3), death(5, 3), death(6, 4)] }),
        round({ events: [death(0, 6), death(3, 6)] }),
      ),
    ]);
    expect(results.lead).toEqual([[], []]);
    expect(results.behind).toEqual([[], []]);
    expect(results.double[1]).toMatchObject([{ round: 1, t: 6, won: false }]);
  });

  it("skips unconfirmed 5v5s and stops when the order of casualties becomes unknown", () => {
    const missing = start();
    missing.players[9] = null;
    const dead = start();
    dead.players[1]!.hp = 0;
    const events = [death(7, 9)];
    const report = situations([
      game(
        round({ frames: [], events }),
        round({ frames: [missing], events }),
        round({ frames: [dead], events }),
        round({ frames: [{ ...start(), t: 2 }], events }),
        round({ events: [death(-1, 2), ...events] }),
        round({ winner: 0, events }),
      ),
    ]);
    expect(report.partialStarts).toBe(4);
    expect(report.results.lead).toEqual([[], []]);
    expect(report.results.ct[0]).toHaveLength(5);
  });

  it("ignores deaths on the resolving tick, and outside the live interval", () => {
    const { results } = situations([
      game(
        round({ events: [death(1, -1), death(8, 70), death(2, 72)] }),
        round({
          plant: {
            at: 20,
            attempts: [],
            outcome: { kind: "exploded", at: 60 },
          },
          events: [death(1, 60), death(2, 61)],
          winner: 2,
        }),
      ),
    ]);
    expect(results.lead).toEqual([[], []]);
    expect(results.double).toEqual([[], []]);
  });

  it("does not attribute plants outside the round to either team", () => {
    const { results, unknownSites } = situations([
      game(
        round({ plant: { at: -2, attempts: [], site: "A" } }),
        round({ plant: { at: 80, attempts: [] } }),
      ),
    ]);
    expect(results.post).toEqual([[], []]);
    expect(results.retake).toEqual([[], []]);
    expect(unknownSites).toBe(0);
  });

  it("keeps the replay and team identity across side swaps and multiple sources", () => {
    const { results, unknownSites } = situations([
      game(
        round({ plant: { at: 31, site: "A", attempts: [] } }),
        round({ side: 2, plant: { at: 20, site: "B", attempts: [] } }),
      ),
      game(
        round({
          side: 2,
          winner: 2,
          plant: { at: 24, attempts: [] },
          events: [death(3, 9)],
        }),
      ),
    ]);
    expect(results.ct[0]).toHaveLength(1);
    expect(results.t[0]).toHaveLength(2);
    expect(results.defendA[0]).toMatchObject([{ t: 31, won: true }]);
    expect(results.plantA[1]).toMatchObject([{ t: 31, won: false }]);
    expect(results.defendB[1]).toMatchObject([{ t: 20, won: true }]);
    expect(results.plantB[0]).toMatchObject([{ t: 20, won: false }]);
    expect(results.post[0]).toMatchObject([
      { source: 0, round: 1, t: 20, won: false },
      { source: 1, round: 0, t: 24, won: true },
    ]);
    expect(results.retake[1]).toHaveLength(2);
    expect(results.lead[1]).toEqual([
      { source: 1, round: 0, t: 9, won: false, side: 3 },
    ]);
    expect(unknownSites).toBe(1);
  });

  it("counts pistol rounds in regulation only, even when overtime swaps sides", () => {
    const rounds = Array.from({ length: 30 }, (_, i) =>
      round({
        side: i < 12 || (i >= 24 && i < 27) ? 3 : 2,
        economy: equipment(4000, 4000),
      }),
    );
    const { results } = situations([game(...rounds)]);
    expect(results.pistol[0].map((v) => v.round)).toEqual([0, 12]);
    expect(results.pistol[1]).toHaveLength(2);
    expect(results.full[0]).toHaveLength(28);
  });

  it("compares opening gear including the thresholds and skips incomplete economies", () => {
    const missing = equipment(1000, 4000);
    missing.players[4]!.equipment = undefined;
    const { results, missingGear } = situations([
      game(
        round(),
        round({ economy: equipment(1000, 4000) }),
        round({ economy: equipment(4000, 1000) }),
        round({ economy: equipment(1001, 3999) }),
        round({ economy: equipment(4000, 4001) }),
        round({ economy: missing }),
        round(),
      ),
    ]);
    expect(results.eco[0]).toMatchObject([{ round: 1 }]);
    expect(results.anti[1]).toMatchObject([{ round: 1 }]);
    expect(results.eco[1]).toMatchObject([{ round: 2 }]);
    expect(results.anti[0]).toMatchObject([{ round: 2 }]);
    expect(results.full[0]).toMatchObject([{ round: 4 }]);
    expect(missingGear).toBe(2);
  });
});

function match(time: number): Match {
  return {
    id: String(time),
    map: "test",
    time,
    win: time > 3,
    score: null,
    series: false,
    kills: time * 2,
    deaths: 2,
    assists: 0,
    rounds: time,
    adr: time * 10,
    hs: null,
  };
}

describe("Map trends", () => {
  it("requires six finished single-map matches and compares equal windows in chronological order", () => {
    const list = [1, 5, 3, 4, 2].map(match);
    expect(
      mapTrend([
        ...list,
        { ...match(9), win: null },
        { ...match(10), series: true },
      ]).windows,
    ).toEqual([]);
    const trend = mapTrend([...list, match(6)]);
    expect(trend.count).toBe(3);
    expect(trend.windows[0]).toMatchObject({ wins: 0, kd: 2 });
    expect(trend.windows[1]).toMatchObject({ wins: 3, kd: 5 });
    expect(trend.windows[1].adr).toBeCloseTo((160 + 250 + 360) / 15);
  });

  it("caps each window at five, uses only the ten latest results and leaves the history untouched", () => {
    const list = Array.from({ length: 12 }, (_, i) => match(i + 1));
    const { recent, count, windows } = mapTrend(list);
    expect(recent).toHaveLength(10);
    expect(recent.at(-1)?.time).toBe(3);
    expect(count).toBe(5);
    expect(windows.map((w) => w.kd)).toEqual([5, 10]);
    expect(list[0].time).toBe(1);
  });
});
