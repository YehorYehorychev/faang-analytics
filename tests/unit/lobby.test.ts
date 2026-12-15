import { expect, test } from "vitest";
import { lobby, prior, shared, meetings } from "../../server/lobby";
import {
  vetoSignal,
  estimate,
  roomId,
  familiarity,
  metrics,
  againstCurrentOpponents,
} from "../../src/lobby";
import { api } from "../../server/api";
const uid = (n: number) =>
  "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const id = "1-" + uid(101);
const when = 1700000000000;
const sample = (i: number, k: number) => ({
  "Match Id": "1-" + uid(30 + k),
  "Player Id": uid(i),
  Game: "cs2",
  "Game Mode": "5v5",
  "Best Of": "1",
  "Match Finished At": when - k * 1000,
  Map: "de_mirage",
  Team: i < 5 ? "blue" : "orange",
  Kills: 14 + i,
  Deaths: 12,
  Assists: 4,
  Rounds: 20,
  ADR: 65 + 3 * i,
  Result: i < 5 ? "1" : "0",
});
const squad = (n: number) => ({
  name: n ? "B" : "A",
  roster: Array.from({ length: 5 }, (_, i) => ({
    player_id: uid(i + n),
    game_skill_level: 6,
    nickname: "player" + (n + i),
  })),
  stats: { rating: 1100, winProbability: n ? 0.51 : 0.49 },
});
function room() {
  return {
    match_id: id,
    game: "cs2",
    status: "VOTING",
    best_of: 1,
    configured_at: when / 1000,
    teams: { faction1: squad(0), faction2: squad(5) },
  };
}
const run = (m = room(), counts: number[] = [], errs: number[] = []) =>
  lobby(
    id,
    async (path) => {
      if (path === "/matches/" + id) return m;
      const pid = path.split("/")[2],
        i = Number(pid.slice(-2));
      if (path.endsWith("/stats/cs2"))
        return {
          lifetime: {
            Matches: "120",
            "Flashes per Round": "0.41",
            "Enemies Flashed per Round": "0.32",
          },
        };
      if (path === "/players/" + pid)
        return {
          player_id: pid,
          games: { cs2: { skill_level: 6, faceit_elo: 1240 } },
        };
      expect(
        path.endsWith("to=" + ((m.configured_at ? when : when + 25000) - 1)),
      ).toBeTruthy();
      if (errs.includes(i)) throw new Error("unavailable");
      return {
        items: Array.from({ length: counts[i] ?? 10 }, (_, k) => ({
          stats: sample(i, k + 1),
        })),
      };
    },
    new AbortController().signal,
    when + 25000,
  );
test("room links are strict and distinct from profiles", () => {
  for (const path of [
    "www.faceit.com/en/cs2/room/",
    "https://faceit.com/uk/cs2/room/",
    "https://faceit.com/cs2/room/",
  ])
    expect(roomId(path + id + "/scoreboard?tab=1")).toBe(id);
  for (const path of [
    "https://faceit.com.bad/",
    "https://evil@faceit.com/",
    "https://faceit.com:123/",
    "file://faceit.com/",
    "https://faceit.com/players/",
  ])
    expect(roomId(path + "cs2/room/" + id)).toBe("");
});
test("only strictly earlier unique CS2 matches on the correct account count", () => {
  const s = sample(0, 1),
    other = sample(0, 2);
  const items = [
    s,
    s,
    { ...other, "Match Id": id },
    { ...other, "Player Id": uid(1) },
    { ...other, ADR: null },
    { ...other, "Match Finished At": when },
    { ...other, "Match Finished At": when + 1 },
    { ...other, "Match Finished At": when - 91 * 86400000 },
    { ...other, "Game Mode": "1v1" },
    { ...other, "Best Of": 3 },
  ].map((stats) => ({ stats }));
  expect(prior({ items }, uid(0), id, when)).toHaveLength(1);
});
test("lobby uses only pre-match form and room data, mirrored sides sum to one", async () => {
  const m = room(),
    d = (await run(m))!;
  expect(d.official).toBe(0.49);
  expect(d.meetings).toHaveLength(10);
  const encounters = againstCurrentOpponents(d.meetings, 0);
  expect(encounters).toHaveLength(10);
  expect(encounters[0]).toMatchObject({ won: true, rivals: [5, 6, 7, 8, 9] });
  expect(againstCurrentOpponents(d.meetings, 5)[0]).toMatchObject({
    won: false,
    rivals: [0, 1, 2, 3, 4],
  });
  expect(d.teams[0].players[0]).toMatchObject({
    elo: 1240,
    streak: 10,
    total: 120,
    utility: { flash: 0.41, blind: 0.32 },
  });
  expect(d.teams[1].players[0].streak).toBe(-10);
  const row = d.maps[0];
  expect(row.samples[1]).toMatchObject({
    games: 50,
    unique: 10,
    players: 5,
    established: 5,
  });
  const sample = { ...row.samples[1], medianAdr: 80, balancedRate: 0.6 };
  const testRow = {
    ...row,
    samples: [
      sample,
      { ...sample, medianAdr: 77, balancedRate: 0.55 },
    ] as typeof row.samples,
  };
  expect(vetoSignal(testRow, 0)).toBe("keep");
  expect(vetoSignal(testRow, 1)).toBe("ban");
  sample.medianAdr = 65;
  expect(vetoSignal(testRow, 0)).toBe("even");
  sample.unique = 7;
  expect(vetoSignal(testRow, 1)).toBe("thin");
  sample.unique = 10;
  sample.established = 2;
  expect(vetoSignal(testRow, 0)).toBe("thin");
  expect(d.estimate.p).toBeGreaterThan(0.5);
  expect(
    estimate([d.teams[1], d.teams[0]], true).p! + d.estimate.p!,
  ).toBeCloseTo(1);
  expect(estimate([d.teams[0], d.teams[0]], true).p).toBe(0.5);
  expect(metrics(d.teams[0].players[0].form).adr).toBe(65);
  m.teams.faction1.stats.winProbability = 0.95;
  m.status = "FINISHED";
  const a = (await run(m))!;
  expect(a.official).toBeNull();
  expect(a.estimate).toEqual(d.estimate);
  expect(a.teams[0].players[0].elo).toBeNull();
  expect(JSON.stringify(d)).not.toContain(uid(0));
});
test("hidden levels, partial history, broken upstream, insufficient histories and BO3", async () => {
  const m = room();
  m.teams.faction1.roster[0].game_skill_level = 0;
  m.teams.faction1.stats.rating = 2000;
  const d = (await run(m))!;
  expect(d.estimate.ranked).toBe(false);
  expect(d.teams[0].players[0].elo).toBeNull();
  expect(d.teams[0].players[0].level).toBeNull();
  m.teams.faction1.stats.rating = 100;
  expect((await run(m))!.estimate).toEqual(d.estimate);
  const incomplete = (await run(m, [1]))!;
  expect(incomplete.estimate.coverage).toBe(9);
  expect(incomplete.estimate.p).not.toBeNull();
  const absent = (await run(m, [], [0, 1]))!;
  expect(absent.estimate.p).toBeNull();
  expect(absent.official).toBe(0.49);
  expect(absent.teams[0].players[0].failed).toBe(true);
  m.best_of = 3;
  expect((await run(m))!.estimate.reason).toBe("format");
});
test("full parties are never inferred, overlapping opponents are not teammates", async () => {
  const d = (await run())!;
  expect(d.teams[0].cores).toEqual([
    { members: [0, 1, 2, 3, 4], games: 10, wins: 10 },
  ]);
  expect(familiarity(d.teams[0])).toBeCloseTo(10 / 15);
  expect(
    shared(
      [0, 1, 6].map((i) =>
        prior({ items: [{ stats: sample(i, 1) }] }, uid(i), id, when),
      ),
    ),
  ).toEqual([{ members: [0, 1], games: 1, wins: 1 }]);
});
test("incomplete and duplicate rosters fail before player fanout, no client endpoints", async () => {
  const m = room();
  m.teams.faction1.roster[1].player_id = uid(0);
  expect(await run(m)).toBeNull();
  m.teams.faction1.roster.pop();
  expect(await run(m)).toBeNull();
  let calls = 0;
  const req = (match: string) =>
    new Request("https://example.test/api/faceit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "lobby", match }),
    });
  const reply = await api(req(id), "test", async () => {
    calls++;
    return Response.json(m);
  });
  expect(reply.status).toBe(422);
  expect(
    (
      await api(req("https://bad.invalid"), "test", async () => {
        calls++;
        return Response.json(m);
      })
    ).status,
  ).toBe(400);
  expect(calls).toBe(1);
});
test("throttling stops the queue and still preserves the room probability", async () => {
  let n = 0;
  const d = await lobby(
    id,
    async (path) => {
      if (path.startsWith("/matches/")) return room();
      n++;
      throw Object.assign(new Error("limit"), { code: "limit" });
    },
    new AbortController().signal,
    when + 2000,
  );
  expect(n).toBeLessThanOrEqual(4);
  expect(d?.official).toBe(0.49);
  expect(d?.limited).toBe(true);
  expect(d?.estimate.p).toBeNull();
});
test("no retrospective results or lifetime totals enter the calculation and shifts are symmetric", async () => {
  const draft = room();
  const left = (await run(draft))!;
  const right = estimate([left.teams[1], left.teams[0]], true);
  expect(left.estimate.shifts!.form).toBeCloseTo(-right.shifts!.form);
  const team = left.teams[0];
  team.players[0].total = 999999;
  team.players[0].elo = 9999;
  team.players[0].utility!.damage = 100;
  expect(estimate(left.teams, true)).toEqual(left.estimate);
  team.cores = [];
  expect(estimate(left.teams, true).p!).toBeLessThan(left.estimate.p!);
  expect(estimate(left.teams, true).shifts!.shared).toBeLessThan(0);
});
test("live veto without a configured timestamp uses the current request time only for pending rooms", async () => {
  const m = room();
  m.configured_at = 0;
  const active = (await run(m))!;
  expect(active.cutoff).toBe(when + 25000);
  expect(active.estimate.p).not.toBeNull();
  m.status = "FINISHED";
  expect(await run(m)).toBeNull();
});

test("past opponents require two histories on opposing sides with consistent results", () => {
  const game = (i: number, patch: Record<string, unknown> = {}) =>
    prior(
      { items: [{ stats: { ...sample(i, 1), ...patch } }] },
      uid(i),
      id,
      when,
    );
  const roomWith = (p: ReturnType<typeof prior>) =>
    meetings([game(0), [], [], [], [], p]);
  for (const patch of [
    { Team: "blue" },
    { Team: "" },
    { Result: "1" },
    { Map: "de_ancient" },
    { "Match Finished At": when - 2000 },
    { "Match Id": id },
  ]) {
    expect(roomWith(game(5, patch))).toEqual([]);
  }
  expect(meetings([game(0), game(5)])).toEqual([]);
  const mixed = meetings([
    game(0),
    game(1, { Team: "orange", Result: "0" }),
    [],
    [],
    [],
    game(5),
    game(6, { Team: "blue", Result: "1" }),
  ]);
  expect(againstCurrentOpponents(mixed, 0)[0].rivals).toEqual([5]);
  expect(againstCurrentOpponents(mixed, 6)[0].rivals).toEqual([1]);
  expect(againstCurrentOpponents(mixed, 3)).toEqual([]);
});

test("an old history can explain zero coverage without counting later or older games", async () => {
  const old = when - 92 * 86400000;
  const data = await lobby(
    id,
    async (path) => {
      if (path === "/matches/" + id) return room();
      const i = Number(path.split("/")[2].slice(-2));
      if (!path.includes("games/cs2/stats")) return {};
      return {
        items: [
          old,
          when,
          old - 100000,
          when + 20000,
          ...(i ? [when - 10000] : []),
        ].map((at, k) => ({
          stats: { ...sample(i, k), "Match Finished At": at },
        })),
      };
    },
    new AbortController().signal,
    when + 1000,
  );
  expect(data!.teams[0].players[0]).toMatchObject({
    previousAt: old,
    failed: false,
    form: { games: 0 },
  });
  expect(data!.teams[0].players[1].previousAt).toBeUndefined();
  expect(data!.teams[0].players[1].form.games).toBe(1);
});
