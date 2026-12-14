import { expect, test } from "vitest";
import {
  levelInfo,
  diff,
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
  clutches: 0,
  played1v1: 1,
  won1v1: 0,
}));
test("CS2 levels use the source level, not inferred leaderboard ranks", () => {
  expect(levelInfo(6, 1250)?.remaining).toBe(101);
  expect(levelInfo(9, 2000)?.remaining).toBe(1);
  expect(levelInfo(10, 2600)?.remaining).toBeNull();
  expect(levelInfo(6, 1900)?.remaining).toBeNull();
  expect(levelInfo(null, 1000)).toBeNull();
  expect(levelInfo(11, 3100)).toBeNull();
  expect(
    new Set(Array.from({ length: 10 }, (_, i) => levelInfo(i + 1, null)?.color))
      .size,
  ).toBe(5);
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
    expect(signedPercent(swingPercent(invalid))).toBe("—");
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
    rating: 1.1,
    swing: -1.22,
    won1v1: 2,
    played1v1: 3,
  });
  expect(stats[1]).toMatchObject({ rating: null, swing: null });
});
test("partial totals stay unknown without hiding other metrics", () => {
  const side = players.slice(0, 5);
  expect(teamPerformance(side)).toMatchObject({
    entries: 10,
    attempts: 20,
    utility: 50,
    flashed: 15,
    won1v1: 0,
    played1v2: null,
  });
  expect(teamPerformance(side.slice(1)).utility).toBeNull();
  expect(
    teamPerformance(side.map((p, i) => (i ? p : { ...p, utility: null }))),
  ).toMatchObject({ utility: null, flashed: 15 });
});
test("net kills keep the sign and missing data", () => {
  expect([diff(15, 11), diff(9, 14), diff(13, 13), diff(null, 3)]).toEqual([
    "+4",
    "−5",
    "0",
    "—",
  ]);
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
