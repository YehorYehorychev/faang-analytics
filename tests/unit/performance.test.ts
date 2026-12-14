import { expect, test } from "vitest";
import {
  levelInfo,
  parseScoreboard,
  signedPercent,
  swingPercent,
  teamPerformance,
} from "../../src/performance";
import { board, history, profile } from "../../server/normalize";
import { attachBoardScores, attachRatings } from "../../server/api";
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
const lines = players.map((p, i) =>
  [
    p.name,
    i % 2 ? "---" : "1,200",
    "1.14",
    i % 2 ? "−2,54%" : "+2.54%",
    p.kills,
    p.deaths,
    2,
    90,
  ].join("\n\t"),
);
const input = lines.join("\n\n");
test("CS2 levels use the source level, not inferred leaderboard ranks", () => {
  expect(levelInfo(6, 1259)?.remaining).toBe(92);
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
test("scoreboard matches all names and kills/deaths independent of order", () => {
  const values = parseScoreboard(
    "Player Rank Rating Swing K D A\n" + input,
    [...players].reverse(),
  );
  expect(values?.u1).toEqual({ rating: 1.14, swing: -2.54 });
  expect(values?.u0).toEqual({ rating: 1.14, swing: 2.54 });
  expect(Object.keys(values!)).toHaveLength(10);
  for (const wrong of [
    lines.slice(0, 9).join("\n"),
    input + "\n" + lines[1],
    input.replace("test1", "test2"),
    input.replace("18", "17"),
    input.replace("+2.54%", "1000%"),
    "x".repeat(64001) + input,
  ])
    expect(parseScoreboard(wrong, players)).toBeNull();
  expect(
    parseScoreboard(
      input,
      players.map((p) => ({ ...p, rating: 2 })),
    ),
  ).toBeNull();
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
test("local scores are bound to the owner, roster, match and time", () => {
  const data = parseScoreboard(input, players)!;
  const sheet = { owner: "u0", checked: 250, scoreboards: { m: data } };
  const make = () => ({
    map: "Map",
    teams: [
      { score: 13, players: structuredClone(players.slice(0, 5)) },
      { score: 7, players: structuredClone(players.slice(5)) },
    ],
  });
  for (const [who, key, time] of [
    ["u1", "m", 250],
    ["u0", "other", 250],
    ["u0", "m", 86400251],
    ["u0", "m", 0],
  ] as const) {
    const b = make();
    attachBoardScores(b, sheet, key, who, time);
    expect(b.teams[0].players[0].swing).toBeUndefined();
  }
  const b = make();
  b.teams[0].players[1].rating = 1.8;
  attachBoardScores(b, sheet, "m", "u0", 251);
  expect(b.teams[0].players[1]).toMatchObject({ swing: -2.54, rating: 1.8 });
  const mismatch = make();
  mismatch.teams[1].players[2].id = "other";
  attachBoardScores(mismatch, sheet, "m", "u0", 251);
  expect(mismatch.teams[0].players[0].swing).toBeUndefined();
  const page = history(
    profile({ player_id: "u0" }),
    { items: [{ game_id: "cs2", match_id: "m" }] },
    null,
    0,
    0,
  );
  attachRatings(page, sheet, 251);
  expect(page.matches[0]).toMatchObject({ rating: 1.14, swing: 2.54 });
  expect(page.player.swing30).toBeUndefined();
});
