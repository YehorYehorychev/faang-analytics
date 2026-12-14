import { afterEach, expect, test, vi } from "vitest";
import { createHash } from "node:crypto";
import hosted from "../../netlify/functions/faceit";
import { fingerprint } from "../../src/replay/types";

const match = "1-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const roster = Array.from({ length: 10 }, (_, i) => ({
  player_id: "00000000-0000-0000-0000-00000000000" + i,
  nickname: "player-" + i,
  game_player_id: "1234567890123456" + i,
}));
function fixture() {
  const teams = [roster.slice(0, 5), roster.slice(5)];
  const room = {
    match_id: match,
    game: "cs2",
    status: "FINISHED",
    teams: { a: { roster: teams[0] }, b: { roster: teams[1] } },
    demo_url: ["private-url"],
  };
  const round = {
    match_id: match,
    round_stats: { Map: "de_mirage" },
    teams: teams.map((players, i) => ({
      team_stats: { "Final Score": i === 0 ? "4" : "13" },
      players,
    })),
  };
  const stats = { rounds: [round] };
  vi.stubEnv("FACEIT_API_KEY", "fixture");
  vi.stubEnv(
    "FAANG_INVITE_SHA256",
    createHash("sha256").update("invite").digest("hex"),
  );
  const upstream = vi.fn(async (url: string) =>
    Response.json(url.endsWith("/stats") ? stats : room),
  );
  vi.stubGlobal("fetch", upstream);
  const request = (playerId?: string, code = "invite") =>
    hosted(
      new Request("https://example.invalid/api/faceit", {
        method: "POST",
        headers: { "content-type": "application/json", "x-faang-invite": code },
        body: JSON.stringify({ type: "board", match, playerId }),
      }),
    );
  return { room, stats, request, upstream };
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
test("invited match review follows the selected team's perspective and never returns Steam IDs or URLs", async () => {
  const { request, upstream } = fixture();
  expect((await request(roster[0].player_id, "bad")).status).toBe(401);
  expect((await request("invalid")).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  for (const i of [1, 7]) {
    const response = await request(roster[i].player_id);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const payload = await response.json();
    const check = payload.review;
    expect(check).toMatchObject({
      playerId: roster[i].player_id,
      me: i % 5,
      score: i < 5 ? [4, 13] : [13, 4],
      map: "Mirage",
    });
    expect(check.names[check.me]).toBe(roster[i].nickname);
    expect(check.hashes[check.me]).toEqual(
      await fingerprint(check.salt, roster[i].game_player_id),
    );
    expect(JSON.stringify(payload)).not.toContain("private-url");
    for (const p of roster)
      expect(JSON.stringify(payload)).not.toContain(p.game_player_id);
  }
  const read = async () =>
    (await (await request(roster[0].player_id)).json()).review;
  expect((await read()).salt).not.toBe((await read()).salt);
});
test("manual review requires the chosen player and one unambiguous finished map", async () => {
  const { request, room, stats } = fixture();
  const review = async (player?: string) =>
    (await (await request(player)).json()).review;
  const id = roster[3].player_id;
  expect(await review()).toBeUndefined();
  expect(await review("00000000-0000-0000-0000-000000000099")).toBeUndefined();
  stats.rounds.push(stats.rounds[0]);
  expect(await review(id)).toBeUndefined();
  stats.rounds.pop();
  room.teams.a.roster = [...room.teams.a.roster, roster[1]];
  expect(await review(id)).toBeUndefined();
  room.status = "ONGOING";
  expect((await request(id)).status).toBe(404);
});
