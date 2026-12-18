import { expect, test } from "vitest";
import { openingAt, setupSeconds } from "../../src/replay/formations";
import { spreadPins } from "../../src/replay/teamPins";
import { findDemos, fileStamp } from "../../src/replay/demoFolder";
import {
  candidates,
  checkpoints,
  lane,
  historicalTeams,
  teamSnapshot,
  previousGame,
  pistolForecast,
  inPeriod,
  scoutReport,
  snapshots,
  type Scouted,
} from "../../src/replay/scouting";
import type { Replay, Round } from "../../src/replay/types";
import { scoutGames, prior } from "../../server/lobby";
import { api } from "../../server/api";

const names = ["a", "b", "c", "d", "e"];
const id = "1-00000000-0000-0000-0000-000000000001";
const game = { id, map: "dust2", at: 10, slots: [5, 6, 7, 8, 9] };
const slots = [5, 6, 7, 8, 9, -1, -1, -1, -1, -1];
const frame = (t: number, zone = "LongA") => ({
  t,
  players: [
    zone,
    "ShortStairs",
    "BombsiteA",
    "MidDoors",
    "BombsiteB",
    zone,
    "ShortStairs",
    "BombsiteA",
    "MidDoors",
    "BombsiteB",
  ].map((place) => ({ x: 1, y: 2, hp: 100, yaw: 0, place, held: "ignored" })),
});
const round = (side: number): Round => ({
  duration: 80,
  events: [],
  side,
  winner: 2,
  frames: [frame(9.94), frame(10.1, "BombsiteB"), frame(15, "BombsiteB")],
});
const replay: Replay = {
  names,
  me: 0,
  map: "dust2",
  rounds: Array.from({ length: 30 }, (_, i) => round(i < 12 ? 3 : 2)),
};
const boardNames = Array.from({ length: 10 }, (_, i) => "Player" + i);
const data: Scouted = { slots, names: boardNames, rounds: snapshots(replay) };
test("show five actual teammates while keeping each player's personal history separate", () => {
  const sample = { ...data, slots: [-1, -1, -1, -1, -1, 9, 6, -1, 5, -1] };
  const g = { ...game, slots: [5, 9] };
  const [lineup] = historicalTeams(g, sample, 1);
  expect(lineup.flip).toBe(true);
  expect(lineup.count).toBe(3);
  expect(lineup.players.map((p) => p.name)).toEqual([
    "Player8",
    "Player6",
    "Player7",
    "Player9",
    "Player5",
  ]);
  expect(lineup.players.map((p) => p.current)).toEqual([
    true,
    true,
    false,
    false,
    true,
  ]);
  expect(
    teamSnapshot(lineup, sample.rounds[0], 10)?.map((p) => p?.place),
  ).toEqual(["MidDoors", "ShortStairs", "BombsiteA", "BombsiteB", "LongA"]);
  const forecast = pistolForecast(
    scoutReport(
      [g],
      new Map([[g.id, sample]]),
      names,
      1,
      "dust2",
      2,
      10,
      "first",
      false,
    ),
  );
  expect(forecast.players.map((p) => p.total)).toEqual([1, 0, 0, 0, 1]);
  expect(forecast.together).toBe(0);
});
test("separate opposing lineups, show recorded deaths only after they occur and never fill a missing position", () => {
  const r = round(3);
  r.events.push({ kind: "death", t: 12, by: 0, target: 5, x: 21, y: 34 });
  r.frames[2].players[6] = null;
  const sample = {
    ...data,
    slots: [5, 6, -1, 8, -1, 7, -1, -1, -1, 9],
    rounds: snapshots({ ...replay, rounds: [r] }),
  };
  const teams = historicalTeams(game, sample, 1);
  expect(teams.map((g) => g.count)).toEqual([3, 2]);
  expect(teams[0].players.every((p) => p.index < 5)).toBe(true);
  expect(teams[1].players.every((p) => p.index >= 5)).toBe(true);
  expect(teamSnapshot(teams[1], sample.rounds[0], 10)?.[2]?.dead).toBe(false);
  const frame = teamSnapshot(teams[1], sample.rounds[0], 15);
  expect(frame?.[2]).toMatchObject({ x: 21, y: 34, dead: true });
  expect(frame?.[0]).toBeNull();
  expect(teamSnapshot(teams[1], sample.rounds[0], 30)).toBeNull();
});
test("overlapping markers separate without changing demo coordinates", () => {
  const points = [
    { x: 150, y: 100 },
    { x: 150, y: 100 },
    null,
    { x: 151, y: 100 },
  ];
  const pins = spreadPins(points, 350, 350, 24);
  expect(pins[2]).toBeNull();
  expect(points[0]?.x).toBe(150);
  for (const a of pins)
    for (const b of pins)
      if (a && b && a !== b)
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(23.9);
});
test("R1 by starting side, separate R13, no duplicate votes or map leakage", () => {
  const predict = (side: number, include13 = false) =>
    pistolForecast(
      scoutReport(
        [game, game, { ...game, id: "other", map: "nuke" }],
        new Map([
          [id, data],
          ["other", data],
        ]),
        names,
        1,
        "dust2",
        side,
        10,
        include13 ? "pistol" : "first",
        false,
      ),
    );
  expect(predict(3)).toMatchObject({
    shape: "3 A · 1 Mid · 1 B",
    rounds: 1,
    firstRounds: 1,
    together: 1,
  });
  expect(predict(2)).toMatchObject({ rounds: 0, together: 0 });
  expect(predict(2, true)).toMatchObject({
    rounds: 1,
    firstRounds: 0,
    together: 1,
  });
  expect(predict(3).players[0]).toMatchObject({ area: "A", hits: 1, total: 1 });
});
test("partial lineups use one vote per person, leave ties and gaps unresolved", () => {
  const other = { ...game, id: "other", slots: [5, 6] };
  const second = round(3);
  second.frames[0].players[0]!.place = "BombsiteB";
  const records = new Map([
    [id, data],
    [
      other.id,
      {
        slots,
        names: boardNames,
        rounds: snapshots({ ...replay, rounds: [second] }),
      },
    ],
  ]);
  const prediction = pistolForecast(
    scoutReport(
      [{ ...game, slots: [5, 6, 7, 8] }, other],
      records,
      names,
      1,
      "dust2",
      3,
      10,
      "first",
      false,
    ),
  );
  expect(prediction.shape).toBe("2 A · 1 Mid · 0 B · 2 ?");
  expect(prediction.players[0]).toMatchObject({
    tied: true,
    example: null,
    area: null,
    total: 2,
  });
  expect(prediction.players[1]).toMatchObject({ hits: 2, total: 2 });
  expect(prediction.players[4]).toMatchObject({ area: null, total: 0 });
  expect(prediction.together).toBe(0);
});
test("previous scores and side follow teammates, never combine opposing players", () => {
  const sample = { ...data, score: [13, 7] };
  expect(previousGame(game, sample, 1)).toEqual({ score: [13, 7], side: 3 });
  expect(
    previousGame(game, { ...sample, slots: [...slots].reverse() }, 1),
  ).toEqual({ score: [7, 13], side: 2 });
  expect(
    previousGame(
      game,
      { ...sample, slots: [5, 6, 7, 8, -1, 9, -1, -1, -1, -1] },
      1,
    ),
  ).toBeUndefined();
});
test("only exact local demo names are queried, no repeats, cancellation and permission errors propagate", async () => {
  const file = new File(["demo"], id + "-1-1.dem.gz");
  const names: string[] = [];
  const folder = {
    getFileHandle: async (name: string) => {
      names.push(name);
      if (name !== file.name)
        throw new DOMException("missing", "NotFoundError");
      return { getFile: async () => file };
    },
  } as FileSystemDirectoryHandle;
  const read = (
    seen = new Map<string, string>(),
    signal = new AbortController().signal,
  ) => findDemos(folder, [id, id, "../elsewhere"], seen, signal);
  expect(await read()).toEqual([{ id, file }]);
  expect(names).toEqual([id + "-1-1.dem.zst", file.name]);
  expect(await read(new Map([[id, fileStamp(file)]]))).toEqual([]);
  await expect(read(undefined, AbortSignal.abort())).rejects.toMatchObject({
    name: "AbortError",
  });
  folder.getFileHandle = async () => {
    throw new DOMException("denied", "NotAllowedError");
  };
  await expect(read()).rejects.toMatchObject({ name: "NotAllowedError" });
});
const report = (record = data, side = 3, together = false) =>
  scoutReport(
    [game],
    new Map([[id, record]]),
    names,
    1,
    "dust2",
    side,
    10,
    "pistol",
    together,
  );
test("regulation half openings exclude overtime and half starts are independent", () => {
  const rounds = replay.rounds.map((_, i) => i + 1);
  expect(rounds.filter((i) => inPeriod(i, "pistol"))).toEqual([1, 13]);
  expect(rounds.filter((i) => inPeriod(i, "second"))).toEqual([2, 14]);
  expect(rounds.filter((i) => inPeriod(i, "third"))).toEqual([3, 15]);
  expect(rounds.filter((i) => inPeriod(i, "opening"))).toEqual([
    1, 2, 3, 13, 14, 15,
  ]);
  expect(rounds.filter((i) => inPeriod(i, "all"))).toHaveLength(30);
});
test("snapshots exclude future frames, stale data, expired rounds and deaths at the checkpoint", () => {
  const r = round(3);
  r.events.push({ kind: "death", t: 10, target: 1, by: 8, x: 1, y: 1 });
  const samples = snapshots({
    ...replay,
    rounds: [r, { ...r, duration: 10 }, { ...r, frames: [] }],
  });
  expect(samples[0].samples[0]?.[0]?.place).toBe("LongA");
  expect(samples[0].samples[0]?.[0]).not.toHaveProperty("held");
  expect(samples[0].samples[0]?.[1]).toBeNull();
  expect(samples[0].samples[1]?.[0]?.place).toBe("BombsiteB");
  expect(samples[0].samples[checkpoints.indexOf(30)]).toBeNull();
  expect(samples[1].samples[0]).toBeNull();
  expect(samples[2].samples[0]).toBeNull();
});
test("joint 3-1-1 is a single observation per side with verified player order", () => {
  const result = report();
  expect(result.formations.rows).toEqual([["3 A · 1 Mid · 1 B", 1]]);
  expect(result.roster[3].place).toBe("MidDoors");
  expect(report(data, 2).formations.total).toBe(1);
  const reversed = {
    names: boardNames,
    slots: [...slots.slice(5), ...slots.slice(0, 5).reverse()],
    rounds: data.rounds.slice(0, 12),
  };
  expect(report(reversed, 2).roster[0].place).toBe("BombsiteB");
  expect(report(reversed, 3).formations.total).toBe(0);
});
test("incomplete rosters or players on opposite teams never become a formation", () => {
  for (const subset of [
    [5, 6, 7, 8, -1, -1, -1, -1, -1, -1],
    [5, 6, 7, 8, -1, 9, -1, -1, -1, -1],
  ]) {
    const sample = { ...data, slots: subset };
    expect(report(sample).formations.total).toBe(0);
    expect(report(sample).roster[0].hits).toBe(1);
    expect(report(sample, 3, true).replay.rounds).toHaveLength(0);
  }
});
test("missing position and neutral callouts stay separate from assigned lanes", () => {
  const r = round(3);
  r.frames[0].players[0]!.place = "CTSpawn";
  r.frames[0].players[1]!.hp = 0;
  const result = report({
    slots,
    names: boardNames,
    rounds: snapshots({ ...replay, rounds: [r] }),
  });
  expect(result.formations.sums).toEqual([1, 1, 1, 2]);
  expect(result.formations.rows[0][0]).toContain("2 ?");
});
test("one demo per unique match, same map and prior cutoff, most opponents first", () => {
  const sample = { key: id, at: 10, map: "dust2" } as ReturnType<
    typeof prior
  >[number];
  const games = scoutGames([
    [sample],
    [],
    [],
    [],
    [],
    [sample, { ...sample, key: "other", at: 12 }],
    [sample],
  ]);
  expect(games).toHaveLength(2);
  expect(
    candidates(
      [
        ...games,
        { ...game, id: "late", at: 20 },
        { ...game, id: "wrong", map: "nuke" },
        { ...game, id: "room" },
      ],
      "room",
      20,
      1,
      "dust2",
    ),
  ).toEqual([
    { ...game, slots: [5, 6] },
    { ...game, id: "other", at: 12, slots: [5] },
  ]);
});
test("scouting requires manual review access and a distinct, valid room", async () => {
  let count = 0;
  const send = async () => {
    count++;
    return Response.json({});
  };
  for (const [room, enabled] of [
    [id, true],
    ["bad", true],
    [id.slice(0, -1) + "2", false],
  ] as const) {
    const r = await api(
      new Request("https://local.test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "scout", match: id, room }),
      }),
      "test",
      send,
      enabled,
    );
    expect(r.status).toBe(400);
  }
  expect(count).toBe(0);
});

test("scout review resolves historical roster order, excludes outsiders and enforces kickoff", async () => {
  const room = id.slice(0, -1) + "2";
  const people = Array.from({ length: 11 }, (_, i) => ({
    player_id: "00000000-0000-0000-0000-" + String(100 + i).padStart(12, "0"),
    game_player_id: "765611900000000" + String(i).padStart(2, "0"),
    nickname: "nickname" + i,
  }));
  const teams = (players: typeof people) => ({
    faction1: { roster: players.slice(0, 5) },
    faction2: { roster: players.slice(5) },
  });
  const kickoff = 1700000000;
  const current = {
    game: "cs2",
    match_id: room,
    configured_at: kickoff,
    teams: teams(people.slice(0, 10)),
  };
  const old = [...people.slice(1)].reverse();
  const match = {
    game: "cs2",
    match_id: id,
    best_of: 1,
    status: "FINISHED",
    finished_at: kickoff - 60,
    teams: teams(old),
  };
  const stats = {
    rounds: [
      {
        match_id: id,
        round_stats: { Map: "de_dust2" },
        teams: Object.values(match.teams).map(({ roster }, i) => ({
          team_stats: { "Final Score": i ? 8 : 13 },
          players: roster,
        })),
      },
    ],
  };
  const query = () =>
    api(
      new Request("https://local.test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "scout", room, match: id }),
      }),
      "test",
      async (input) => {
        const path = String(input);
        return Response.json(
          path.endsWith(room)
            ? current
            : path.endsWith("/stats")
              ? stats
              : match,
        );
      },
      true,
    );
  const response = await query();
  expect(response.status).toBe(200);
  const data = await response.json();
  expect(data.slots).toEqual([-1, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  expect(data.review.score).toEqual([13, 8]);
  expect(data.review.hashes).toHaveLength(10);
  expect(JSON.stringify(data)).not.toContain(people[1].game_player_id);
  expect(JSON.stringify(data)).not.toContain(people[1].player_id);
  match.finished_at = kickoff;
  expect((await query()).status).toBe(404);
});

test("scouting uses the replay's lane definitions and verified spawn positions", () => {
  expect(lane("de_anubis", "Walkway")).toBe("A");
  expect(lane("anubis", "Ruins")).toBeUndefined();
  expect(lane("Mirage", "SnipersNest")).toBe("Mid");
  expect(lane("inferno", "Banana")).toBe("B");
  const rd = round(3);
  rd.frames = [frame(0), ...setupSeconds.map((t) => frame(t, "CTSpawn"))];
  for (const f of rd.frames.slice(1)) {
    f.players[0]!.x = 1000;
    f.players[5]!.x = 3200;
  }
  const demo = {
    ...replay,
    map: "de_anubis",
    rounds: [rd],
    centers: { A: { x: 1000, y: 0 }, B: { x: 2000, y: 0 } },
  };
  const [result] = snapshots(demo);
  for (const at of setupSeconds) {
    const sample = result.samples[checkpoints.indexOf(at)];
    expect(sample?.[0]?.place).toBe("NearA");
    expect(sample?.[5]?.place).toBeUndefined();
    for (const squad of [0, 1] as const) {
      for (const { index, place } of openingAt(demo, 0, squad, at).slots)
        expect(sample?.[index]?.place).toBe(
          place === "Unresolved" ? undefined : place,
        );
    }
  }
});
