import { expect, test } from "vitest";
import {
  levelInfo,
  duelResult,
  signedPercent,
  swingPercent,
  teamPerformance,
} from "../../src/performance";
import { board } from "../../server/normalize";

import type { Member } from "../../src/model";

const players: Member[] = Array.from({ length: 10 }, (_, i) => ({
  id: "u" + i,
  name: "test" + i,
  kills: 18 - i,
  deaths: 13,
  assists: 2,
  rounds: 20,
  hs: 50,
  adr: 90,
  entries: 2,
  attempts: 4,
  utility: 10,
  flashed: 3,
  flashes: 2,
  clutches: 0,
  played1v1: 1,
  won1v1: 0,
}));
test("CS2 levels use the source level, not inferred leaderboard ranks", () => {
  expect(levelInfo(6, 1250)?.remaining).toBe(101);
  expect(levelInfo(6, 1201)?.progress).toBe(0);
  expect(levelInfo(6, 1276)?.progress).toBe(0.5);
  expect(levelInfo(6, null)?.progress).toBeNull();
  expect(levelInfo(8, 1400)?.progress).toBeNull();
  expect(levelInfo(10, 2600)?.progress).toBeNull();
  expect(levelInfo(9, 2000)?.remaining).toBe(1);
  expect(levelInfo(10, 2600)?.remaining).toBeNull();
  expect(levelInfo(6, 1900)?.remaining).toBeNull();
  expect(levelInfo(null, 1000)).toBeNull();
  expect(levelInfo(11, 3100)).toBeNull();
  for (let i = 1; i <= 10; i++) expect(levelInfo(i, null)?.level).toBe(i);
  expect(levelInfo(0, 3100)).toBeNull();
});
test("signed Swing values keep units, zero and missing states separate", () => {
  expect(signedPercent(swingPercent("−2,40 %"))).toBe("−2.40%");
  expect(signedPercent(swingPercent("0"))).toBe("0.00%");
  expect(signedPercent(swingPercent("+1.23%"))).toBe("+1.23%");
  for (const invalid of [
    null,
    "",
    "  ",
    true,
    "5e1",
    "13/17",
    "0.5%%",
    NaN,
    Infinity,
    -101,
  ])
    expect(signedPercent(swingPercent(invalid))).toBe("N/A");
});
test("official fields map to the player, with no fallback to RWS", () => {
  const stats = board(
    { game: "cs2", status: "finished", match_id: "m" },
    {
      rounds: [
        {
          match_id: "m",
          teams: [
            {
              players: [
                {
                  player_stats: {
                    "FACEIT Rating": "1.10",
                    "Round Swing": "-1.22%",
                    "Flash Count": "0",
                    "Enemies Flashed": "0",
                    "1v1Wins": "2",
                    "1v1Count": "3",
                  },
                },
                { player_stats: { RWS: "5", Rating: "1450" } },
              ],
            },
          ],
        },
      ],
    },
  ).boards[0].teams[0].players;
  expect(stats[0]).toMatchObject({
    flashes: 0,
    flashed: 0,
    rating: 1.1,
    swing: -1.22,
    won1v1: 2,
    played1v1: 3,
  });
  expect(stats[1]).toMatchObject({ rating: null, swing: null, flashes: null });
});
test("partial totals stay unknown without hiding other metrics", () => {
  const side = players.slice(0, 5);
  expect(teamPerformance(side)).toMatchObject({
    entries: 10,
    attempts: 20,
    utility: 50,
    flashed: 15,
    flashes: 10,
    won1v1: 0,
    played1v2: null,
  });
  expect(teamPerformance(side.slice(1)).utility).toBeNull();
  expect(
    teamPerformance(side.map((p, i) => (i ? p : { ...p, utility: null }))),
  ).toMatchObject({ utility: null, flashed: 15 });
});
test("duel counts separate no attempts, losses and missing observations", () => {
  expect(duelResult(0, 0)).toEqual({ count: "0 / 0", rate: null });
  expect(duelResult(0, 3)?.rate).toBe("0%");
  expect(duelResult(2, 3)?.rate).toBe("67%");
  expect(duelResult(3, 2)).toBeNull();
  expect(duelResult(null, 1)).toBeNull();
  const side = players
    .slice(0, 5)
    .map((p, i) => (i ? p : { ...p, entries: 0, attempts: 1, flashes: null }));
  const team = teamPerformance(side);
  expect(team.flashes).toBeNull();
  expect(duelResult(team.entries, team.attempts)).toEqual({
    count: "8 / 17",
    rate: "47%",
  });
});
test("hosted statistics require a configured invitation before any upstream call", async () => {
  const { default: hosted } = await import("../../netlify/functions/faceit");
  const { createHash } = await import("node:crypto");
  const { vi } = await import("vitest");
  const upstream = vi.fn();
  const request = (v: string) =>
    new Request("https://pilot.invalid/api/faceit", {
      method: "POST",
      headers: { "x-faang-invite": v, "content-type": "application/json" },
      body: "{}",
    });
  vi.stubGlobal("fetch", upstream);
  try {
    vi.stubEnv("FAANG_INVITE_SHA256", undefined);
    expect((await hosted(request("x"))).status).toBe(503);
    vi.stubEnv(
      "FAANG_INVITE_SHA256",
      createHash("sha256").update("test-only").digest("hex"),
    );
    vi.stubEnv("FACEIT_API_KEY", "test");
    for (const code of ["", "invalid"]) {
      const result = await hosted(request(code));
      expect(result.status).toBe(401);
      expect(result.headers.get("cache-control")).toContain("no-store");
    }
    expect((await hosted(request("test-only"))).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
