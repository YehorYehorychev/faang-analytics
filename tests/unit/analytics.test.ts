import { test, expect, vi } from "vitest";
import {
  nickname,
  summary,
  mapGroups,
  kda,
  merge,
  type Match,
} from "../../src/model";
import { profile, history, board, number } from "../../server/normalize";
import { api, attachRatings } from "../../server/api";

const row: Match = {
  id: "a",
  win: true,
  map: "Delta",
  time: 10,
  score: [13, 7],
  kills: 20,
  deaths: 10,
  assists: 4,
  adr: 70,
  rounds: 20,
  hs: 40,
  series: false,
};
const player = profile({
  player_id: "local",
  nickname: "test",
  games: { cs2: {} },
});
const item = {
  match_id: "x",
  status: "finished",
  game_id: "cs2",
  teams: {
    faction1: { players: [] },
    faction2: { players: [{ player_id: "local" }] },
  },
  results: { score: { faction1: 7, faction2: 13 }, winner: "faction2" },
};
const stats = {
  stats: { "Match Id": "x", Kills: "10", Deaths: "0", Map: "de_delta" },
};
test("parse nickname without following a link", () => {
  expect(
    nickname(" https://www.faceit.com/uk/players/Name_-/stats?game=cs2 "),
  ).toBe("Name_-");
  expect(nickname("name_")).toBe("name_");
});
test.each([
  "https://faceit.com.invalid/players/n",
  "https://x@faceit.com/players/abc",
  "https://faceit.com/players/%2Fa",
  "file:///tmp/abc",
  "https://faceit.com/somewhere",
  "",
])("reject malformed or unrelated input %s", (input) =>
  expect(nickname(input)).toBe(""),
);
test("weight ADR by rounds and K/D by deaths", () => {
  const s = summary([
    row,
    { ...row, id: "b", kills: 10, deaths: 5, rounds: 10, adr: 100, win: false },
  ]);
  expect(s).toMatchObject({
    wins: 1,
    losses: 1,
    adr: 80,
    avg: 15,
    kd: 2,
    winrate: 50,
  });
  expect(s.kda).toBeCloseTo(38 / 15);
});
test("unknown, zero and missing values stay distinct", () => {
  expect(kda({ ...row, deaths: 0 })).toBeNull();
  expect(number("0")).toBe(0);
  expect(number("  ")).toBeNull();
  expect(summary([]).avg).toBeNull();
  expect(
    summary([{ ...row, win: null, adr: null, kills: null }]),
  ).toMatchObject({ avg: null, adr: null, winrate: null });
});
test("join by match and player, orient score from faction2", () => {
  const page = history(
    player,
    { items: [item] },
    { items: [{ stats: { "Match Id": "z" } }, stats] },
    1000,
    0,
  );
  expect(page.matches[0]).toMatchObject({
    win: true,
    score: [13, 7],
    kills: 10,
    map: "Delta",
    deaths: 0,
    adr: null,
  });
  expect(
    history(
      player,
      { items: [item] },
      { items: [{ stats: { ...stats.stats, "Player Id": "else" } }] },
      1000,
      0,
    ).matches[0].kills,
  ).toBeNull();
});
test("preserve unknown, missing stats and series", () => {
  const page = history(
    player,
    { items: [{ ...item, teams: {} }] },
    null,
    100,
    0,
  );
  expect(page.matches[0].win).toBeNull();
  expect(page.partial).toBe(true);
  const multi = history(
    player,
    { items: [item] },
    { items: [stats, stats] },
    1000,
    0,
  );
  expect(multi.matches[0].series).toBe(true);
  expect(mapGroups(multi.matches)).toEqual([]);
  expect(
    mapGroups([row, { ...row, id: "b", win: false }])[0].stats.winrate,
  ).toBe(50);
});
test("halt on duplicate page, reject mismatched profile", () => {
  const page = {
    matches: [row],
    player,
    next: { before: 100, offset: 20 },
    partial: false,
  };
  expect(merge(page, page)).toEqual({ ...page, next: null });
  expect(() =>
    merge(page, { ...page, player: { ...player, id: "different" } }),
  ).toThrow();
});
test("only completed matching CS2 scoreboards", () => {
  const match = { game: "cs2", status: "FINISHED", match_id: "a" };
  const rounds = [
    { match_id: "a", teams: [], round_stats: { Map: "de_delta" } },
    { match_id: "b" },
  ];
  expect(board(match, { rounds }).boards).toHaveLength(1);
  expect(
    board({ ...match, status: "ONGOING" }, { rounds }).boards,
  ).toHaveLength(0);
});
const post = (data: unknown) =>
  new Request("https://app.example/api/faceit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
const valid = { type: "history", name: "Tester" };
test("no credential and invalid requests cannot reach upstream", async () => {
  const send = vi.fn();
  expect((await api(post(valid), undefined, send)).status).toBe(503);
  for (const bad of [
    { ...valid, offset: -1 },
    { ...valid, name: "https://example.org" },
    { type: "board", match: "nope" },
    { ...valid, before: "1" },
  ])
    expect((await api(post(bad), "unit", send)).status).toBe(400);
  expect(send).not.toHaveBeenCalled();
});
test("strip secrets and raw responses, preserve retry-after", async () => {
  const r = await api(
    post(valid),
    "unit",
    async () =>
      new Response("sensitive", {
        status: 429,
        headers: { "retry-after": "12" },
      }),
  );
  expect(r.status).toBe(429);
  expect(r.headers.get("retry-after")).toBe("12");
  expect(r.headers.get("cache-control")).toContain("no-store");
  expect(await r.json()).toEqual({ error: "limit" });
});
test("history and statistics use different time units and offsets", async () => {
  const calls: URL[] = [];
  const send: typeof fetch = async (input, init) => {
    const u = new URL(String(input));
    calls.push(u);
    expect(u.origin).toBe("https://open.faceit.com");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer unit");
    if (u.pathname.endsWith("/players"))
      return Response.json({
        nickname: "Tester",
        games: { cs2: {} },
        player_id: "0".repeat(8) + "-0000-0000-0000-" + "0".repeat(12),
        private: "omitted",
      });
    if (u.pathname.endsWith("/history"))
      return Response.json({ items: [{ ...item, finished_at: 1234 }] });
    return Response.json({ items: [stats] });
  };
  const r = await api(
    post({ ...valid, offset: 20, before: 9999 }),
    "unit",
    send,
  );
  expect(r.status).toBe(200);
  expect(calls[1].searchParams.get("offset")).toBe("20");
  expect(calls[1].searchParams.get("to")).toBe("9999");
  expect(calls[2].searchParams.get("to")).toBe("1234999");
  expect(await r.text()).not.toContain("omitted");
});
test("local profile rating requires a current, exact window and the same owner", () => {
  const matches = Array.from({ length: 30 }, (_, i) => ({
    ...row,
    id: String(i),
  }));
  const sheet = {
    owner: player.id,
    ratings: Object.fromEntries(matches.map((m) => [m.id, 1.24])),
    summary: 1.31,
    checked: 100000000,
  };
  const make = () => ({
    player: { ...player },
    matches: structuredClone(matches),
    next: null,
    partial: false,
  });
  const fresh = make();
  attachRatings(fresh, sheet, sheet.checked);
  expect(fresh.player.rating30).toBe(1.31);
  expect(fresh.matches[0].rating).toBe(1.24);
  const other = make();
  attachRatings(other, { ...sheet, owner: "different" }, sheet.checked);
  attachRatings(other, sheet, sheet.checked + 86400001);
  expect(other.player.rating30).toBeUndefined();
  expect(other.matches[0].rating).toBeUndefined();
  other.matches[0].id = "new";
  attachRatings(other, sheet, sheet.checked);
  expect(other.player.rating30).toBeUndefined();
  expect(other.matches[0].rating).toBeUndefined();
  expect(other.matches[1].rating).toBe(1.24);
});
