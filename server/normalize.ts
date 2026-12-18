import type {
  Values,
  Member,
  Match,
  HistoryPage,
  Profile,
  Detail,
} from "../src/model.ts";
import { swingPercent } from "../src/performance.ts";
type Dict = Record<string, unknown>;
export const obj = (v: unknown): Dict =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Dict) : {};
const array = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 80) : "");
export const number = (v: unknown) =>
  (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) &&
  Number.isFinite(+v) &&
  +v >= 0
    ? +v
    : null;
function mapName(v: unknown) {
  const map = text(v).toLowerCase().replace(/^de_/, "");
  return map ? map[0].toUpperCase() + map.slice(1) : "";
}
export function profile(raw: unknown): Profile {
  const p = obj(raw),
    cs = obj(obj(p.games).cs2);
  const avatar =
    typeof p.avatar === "string" &&
    /^https:\/\/[\w.-]+\.(?:faceit-cdn\.net|faceit\.com)\//i.test(p.avatar)
      ? p.avatar
      : "";
  return {
    id: text(p.player_id),
    name: text(p.nickname),
    level: number(cs.skill_level),
    elo: number(cs.faceit_elo),
    avatar,
    region: text(cs.region),
  };
}
function values(s: Dict): Values {
  return {
    kills: number(s.Kills),
    rating: number(s["FACEIT Rating"]),
    swing: swingPercent(
      s["Round Swing %"] ?? s["Round Swing"] ?? s["Swing %"] ?? s.Swing,
    ),
    deaths: number(s.Deaths),
    assists: number(s.Assists),
    hs: number(s["Headshots %"]),
    adr: number(s.ADR),
    rounds: number(s.Rounds),
  };
}
export const pageSize = 30;
export function history(
  p: Profile,
  raw: unknown,
  rawStats: unknown,
  before: number,
  offset: number,
): HistoryPage {
  const list = array(obj(raw).items);
  const stats = new Map<string, Dict[]>();
  for (const item of array(obj(rawStats).items)) {
    const s = obj(item.stats);
    if (s["Player Id"] && s["Player Id"] !== p.id) continue;
    const id = text(s["Match Id"]);
    if (id) stats.set(id, [...(stats.get(id) || []), s]);
  }
  const matches: Match[] = [];
  let partial = rawStats === null;
  for (const row of list) {
    const id = text(row.match_id);
    if (!id || row.game_id !== "cs2") continue;
    const results = obj(row.results),
      teams = obj(row.teams);
    const faction = Object.keys(teams).find((t) =>
      array(obj(teams[t]).players).some((x) => x.player_id === p.id),
    );
    const opponent = Object.keys(teams).find((t) => t !== faction);
    const score = obj(results.score);
    const left = faction ? number(score[faction]) : null,
      right = opponent ? number(score[opponent]) : null;
    const finished = text(row.status).toLowerCase() === "finished";
    const win =
      finished &&
      faction &&
      opponent &&
      (results.winner === faction || results.winner === opponent)
        ? results.winner === faction
        : null;
    const records = stats.get(id) ?? [];
    const series =
      records.length > 1 || (number(records[0]?.["Best Of"]) ?? 1) > 1;
    const s = series ? {} : (records[0] ?? {});
    if (!records.length && finished) partial = true;
    matches.push({
      id,
      finished,
      win,
      series,
      score: left != null && right != null ? [left, right] : null,
      time: number(row.finished_at) ?? number(row.started_at) ?? 0,
      map: mapName(s.Map),
      ...values(s),
    });
  }
  const oldest = Math.min(...matches.map((m) => m.time));
  return {
    player: p,
    matches,
    partial,
    next:
      list.length === pageSize && matches.length > 0 && oldest > 1
        ? offset + pageSize <= 1000
          ? { before, offset: offset + pageSize }
          : { before: oldest - 1, offset: 0 }
        : null,
  };
}
function member(player: Dict): Member {
  const s = obj(player.player_stats);
  const count = (key: string) => {
    const n = number(s[key]);
    return Number.isSafeInteger(n) ? n : null;
  };
  const successes = (key: string, total: number | null) => {
    const n = count(key);
    return total != null && n != null && n <= total ? n : null;
  };
  const flashes = count("Flash Count");
  const utilityThrows = count("Utility Count");
  return {
    id: text(player.player_id),
    name: text(player.nickname),
    ...values(s),
    entries: number(s["Entry Wins"]),
    attempts: number(s["Entry Count"]),
    utility: number(s["Utility Damage"]),
    utilityThrows,
    utilitySuccesses: successes("Utility Successes", utilityThrows),
    flashes,
    flashSuccesses: successes("Flash Successes", flashes),
    flashed: count("Enemies Flashed"),
    clutches: number(s["Clutch Kills"]),
    won1v1: number(s["1v1Wins"]),
    played1v1: number(s["1v1Count"]),
    won1v2: number(s["1v2Wins"]),
    played1v2: number(s["1v2Count"]),
  };
}
export function board(match: unknown, result: unknown): Detail {
  const m = obj(match);
  if (m.game !== "cs2" || text(m.status).toLowerCase() !== "finished")
    return { boards: [] };
  const boards = array(obj(result).rounds)
    .filter((r) => r.match_id === m.match_id)
    .map((r) => ({
      map: mapName(obj(r.round_stats).Map),
      teams: array(r.teams).map((t) => ({
        score: number(obj(t.team_stats)["Final Score"]),
        players: array(t.players)
          .map(member)
          .sort((a, b) => (b.kills ?? -1) - (a.kills ?? -1)),
      })),
    }));
  return { boards };
}

import { fingerprint, type Verification } from "../src/replay/types.ts";
import type { Board } from "../src/model.ts";

// The selected participant sets the perspective. This does not authenticate the visitor.
// Per-request salting prevents stable identifiers in the replay payload.
export async function verifyRoster(
  board: Board,
  raw: unknown,
  playerId: string,
): Promise<Verification | undefined> {
  const rosters = Object.values(obj(obj(raw).teams)).flatMap((t) =>
    array(obj(t).roster),
  );
  if (
    !board.map ||
    board.teams.length !== 2 ||
    board.teams.some(
      (t) =>
        t.players.length !== 5 ||
        t.score === null ||
        !Number.isSafeInteger(t.score),
    )
  )
    return;
  const teams = board.teams
    .slice()
    .sort(
      (a, b) =>
        Number(b.players.some((p) => p.id === playerId)) -
        Number(a.players.some((p) => p.id === playerId)),
    );
  const people = teams.flatMap((t) => t.players);
  const links = new Map(rosters.map((r) => [r.player_id, r.game_player_id]));
  if (
    rosters.length !== 10 ||
    links.size !== 10 ||
    new Set(people.map((p) => p.id)).size !== 10
  )
    return;
  const me = people.findIndex((p) => p.id === playerId);
  const ids = people.map((p) => text(links.get(p.id)));
  if (
    me < 0 ||
    me >= 5 ||
    new Set(ids).size !== 10 ||
    ids.some((s) => !/^\d{17}$/.test(s))
  )
    return;
  const salt = crypto.randomUUID();
  return {
    playerId,
    salt,
    me,
    map: board.map,
    score: teams.map((t) => t.score!),
    names: people.map((p) => p.name),
    hashes: await Promise.all(ids.map((s) => fingerprint(salt, s))),
  };
}
