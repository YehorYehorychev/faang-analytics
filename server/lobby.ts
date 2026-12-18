import { number, obj } from "./normalize.ts";
import {
  roomPattern,
  estimate,
  type Form,
  type MapSample,
  type Squad,
  type Utility,
  type LobbyData,
  type Meeting,
  type ScoutGame,
} from "../src/lobby.ts";
type Row = Record<string, unknown>;
const rows = (x: unknown) => (Array.isArray(x) ? x.map(obj) : []);
const text = (x: unknown) =>
  typeof x === "string" ? x.trim().slice(0, 64) : "";
const id = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const count = (v: unknown) => {
  const n = number(v);
  return n !== null && Number.isSafeInteger(n) ? n : null;
};
const mapName = (x: unknown) => text(x).toLowerCase().replace(/^de_/, "");
export function prior(
  raw: unknown,
  player: string,
  match: string,
  cutoff: number,
  older?: (at: number) => void,
) {
  const seen = new Set<string>();
  return rows(obj(raw).items)
    .map((r) => obj(r.stats))
    .flatMap((s) => {
      const key = text(s["Match Id"]).toLowerCase();
      const time = number(s["Match Finished At"]);
      const at = time !== null && time < 1e11 ? time * 1000 : time;
      const kills = count(s.Kills),
        deaths = count(s.Deaths),
        assists = count(s.Assists),
        rounds = count(s.Rounds),
        adr = number(s.ADR),
        wins = count(s.Result);
      if (
        !roomPattern.test(key) ||
        key === match.toLowerCase() ||
        seen.has(key) ||
        s["Player Id"] !== player ||
        s.Game !== "cs2" ||
        s["Game Mode"] !== "5v5" ||
        count(s["Best Of"]) !== 1 ||
        !at ||
        at >= cutoff ||
        !rounds ||
        kills === null ||
        deaths === null ||
        assists === null ||
        adr === null ||
        wins === null ||
        wins > 1
      )
        return [];
      if (at < cutoff - 90 * 86400000) {
        // Only the timestamp can explain a gap. Never include the old result in form.
        older?.(at);
        return [];
      }
      seen.add(key);
      return [
        {
          key,
          team: text(s.Team),
          at,
          map: mapName(s.Map),
          wins,
          kills,
          deaths,
          assists,
          rounds,
          damage: adr * rounds,
          rating: number(s["FACEIT Rating"]),
        },
      ];
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 30);
}
export function mapSample(
  histories: ReturnType<typeof prior>[],
  map: string,
): MapSample {
  const byPlayer = histories.map((h) => h.filter((g) => g.map === map));
  const games = byPlayer.flat();
  const present = byPlayer.filter((h) => h.length > 0).map(sum);
  const adrs = present.map((p) => p.damage / p.rounds).sort((a, b) => a - b);
  const middle = Math.floor(adrs.length / 2);
  // A neutral prior of five wins and five losses shrinks sparse personal records.
  const rates = present.map((p) => (p.wins + 5) / (p.games + 10));
  return {
    ...sum(games),
    unique: new Set(games.map((g) => g.key)).size,
    players: present.length,
    established: present.filter((p) => p.games >= 3).length,
    medianAdr: adrs.length
      ? (adrs[middle] + adrs[Math.floor((adrs.length - 1) / 2)]) / 2
      : null,
    balancedRate: rates.length
      ? rates.reduce((a, b) => a + b, 0) / rates.length
      : null,
  };
}
function sum(games: ReturnType<typeof prior>): Form {
  const result: Form = {
    games: games.length,
    wins: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    damage: 0,
    rounds: 0,
    rating: null,
  };
  for (const g of games)
    for (const k of [
      "wins",
      "kills",
      "deaths",
      "assists",
      "damage",
      "rounds",
    ] as const)
      result[k] += g[k];
  if (games.length && games.every((g) => g.rating !== null))
    result.rating = games.reduce((n, g) => n + g.rating!, 0) / games.length;
  return result;
}
// Only same side, same match and result count. A shared game is not proof of a party.
export function shared(histories: ReturnType<typeof prior>[]) {
  const groups = new Map<string, { members: number[]; won: number }>();
  histories.forEach((history, i) =>
    history.forEach((g) => {
      if (!g.team) return;
      const id = JSON.stringify([g.key, g.team, g.wins]);
      const group = groups.get(id) ?? { members: [], won: g.wins };
      group.members.push(i);
      groups.set(id, group);
    }),
  );
  const cohorts = new Map<
    string,
    { members: number[]; games: number; wins: number }
  >();
  for (const { members, won } of groups.values()) {
    if (members.length < 2) continue;
    const k = members.join(",");
    const item = cohorts.get(k) ?? { members, games: 0, wins: 0 };
    item.games++;
    item.wins += won;
    cohorts.set(k, item);
  }
  return [...cohorts.values()].sort(
    (a, b) => b.members.length - a.members.length || b.games - a.games,
  );
}
// prior() has already validated each ID, excluded this room, and applied
// the pre-match cutoff. Reject conflicting evidence rather than guess sides.
export function meetings(histories: ReturnType<typeof prior>[]): Meeting[] {
  type Row = ReturnType<typeof prior>[number];
  const games = new Map<string, { slot: number; game: Row }[]>();
  histories.forEach((history, slot) =>
    history.forEach((game) => {
      if (!game.team) return;
      const rows = games.get(game.key) ?? [];
      rows.push({ slot, game });
      games.set(game.key, rows);
    }),
  );
  const result: Meeting[] = [];
  for (const [id, rows] of games) {
    const first = rows[0].game;
    const bySide = [new Set<string>(), new Set<string>()];
    if (rows.some(({ game }) => game.map !== first.map || game.at !== first.at))
      continue;
    for (const { game } of rows) bySide[game.wins].add(game.team.toLowerCase());
    if (
      bySide.some((s) => s.size !== 1) ||
      new Set([...bySide[0], ...bySide[1]]).size !== 2
    )
      continue;
    const slots = (won: number) =>
      rows.filter(({ game }) => game.wins === won).map(({ slot }) => slot);
    const winners = slots(1),
      losers = slots(0);
    if (!winners.some((i) => losers.some((j) => i < 5 !== j < 5))) continue;
    result.push({ id, at: first.at, map: first.map, winners, losers });
  }
  return result.sort((a, b) => b.at - a.at);
}
export function roomContext(m: Row, match: string, now = Date.now()) {
  if (m.match_id !== match || m.game !== "cs2") return null;
  const status = text(m.status).toUpperCase();
  const archive = status === "FINISHED" || !!number(m.finished_at);
  const bounds = [number(m.configured_at), number(m.started_at)].filter(
    (x): x is number => !!x && x > 0 && x * 1000 <= now,
  );
  if (
    !bounds.length &&
    (archive ||
      !["VOTING", "CONFIGURING", "READY", "CREATED", "CHECK_IN"].includes(
        status,
      ))
  )
    return null;
  const cutoff = bounds.length ? Math.min(...bounds) * 1000 : now;
  const sides = [obj(obj(m.teams).faction1), obj(obj(m.teams).faction2)];
  const rosters = sides.map((t) => rows(t.roster));
  const ids = rosters.flat().map((p) => text(p.player_id));
  if (
    rosters.some((r) => r.length !== 5) ||
    ids.some((x) => !id.test(x)) ||
    new Set(ids.map((x) => x.toLowerCase())).size !== 10
  )
    return null;
  return { archive, cutoff, sides, rosters, ids };
}

// Reuse the bounded, pre-kickoff histories. A shared match is one file.
export function scoutGames(histories: ReturnType<typeof prior>[]) {
  const games = new Map<string, ScoutGame>();
  histories.forEach((history, slot) => {
    for (const { key, map, at } of history) {
      if (!/^[a-z0-9_]{1,36}$/.test(map)) continue;
      const game: ScoutGame = games.get(key) ?? { id: key, at, map, slots: [] };
      if (game.map === map && game.at === at) game.slots.push(slot);
      games.set(key, game);
    }
  });
  return [...games.values()].sort((a, b) => b.at - a.at);
}

export async function lobby(
  match: string,
  call: (path: string) => Promise<Row>,
  signal: AbortSignal,
  now = Date.now(),
  manual = false,
): Promise<LobbyData | null> {
  const m = await call("/matches/" + match);
  const room = roomContext(m, match, now);
  if (!room) return null;
  const { archive, cutoff, sides, rosters, ids } = room;
  const [a, b] = sides.map((t) => number(obj(t.stats).winProbability));
  const official =
    a !== null &&
    b !== null &&
    a <= 1 &&
    b <= 1 &&
    Math.abs(a + b - 1) < 0.00001
      ? a
      : null;
  let limited = false,
    stop = false;
  const utility = ids.map((): Utility | null => null),
    elos = ids.map((): number | null => null);
  const histories = ids.map(() => [] as ReturnType<typeof prior>),
    previous = ids.map(() => 0),
    failed = ids.map(() => true),
    totals = ids.map((): number | null => null);
  // Bounded fanout, history before optional lifetime totals. Never fetch a client-provided player URL.
  let next = 0;
  async function worker() {
    while (next < (archive ? 20 : 30) && !stop && !signal.aborted) {
      const item = next++,
        i = item % 10,
        player = ids[i],
        path = "/players/" + player;
      try {
        if (item < 10) {
          const data = await call(
            path + "/games/cs2/stats?limit=30&to=" + (cutoff - 1),
          );
          histories[i] = prior(data, player, match, cutoff, (at) => {
            previous[i] = Math.max(previous[i], at);
          });
          failed[i] = !Array.isArray(data.items);
        } else if (item < 20) {
          const lifetime = obj((await call(path + "/stats/cs2")).lifetime);
          totals[i] =
            count(lifetime.Matches) ?? count(lifetime["Total Matches"]);
          const success = number(lifetime["Flash Success Rate"]);
          utility[i] = {
            flash: number(lifetime["Flashes per Round"]),
            blind: number(lifetime["Enemies Flashed per Round"]),
            usage: number(lifetime["Utility Usage per Round"]),
            damage: number(lifetime["Utility Damage per Round"]),
            success: success !== null && success <= 1 ? success : null,
          };
        } else {
          const rank = count(
            rosters[Math.floor(i / 5)][i % 5].game_skill_level,
          );
          if (rank && rank <= 10) {
            const raw = await call(path);
            const cs = obj(obj(raw.games).cs2);
            if (
              raw.player_id === player &&
              count(cs.skill_level) === rank &&
              count(cs.faceit_elo)
            )
              elos[i] = count(cs.faceit_elo);
          }
        }
      } catch (e) {
        const code = obj(e).code;
        if (code === "limit" || code === "denied") {
          limited = code === "limit";
          stop = true;
        }
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  const teams = sides.map((t, j) => {
    const rating = number(obj(t.stats).rating);
    return {
      cores: shared(histories.slice(j * 5, j * 5 + 5)),
      name: text(t.name) || String(j + 1),
      rating: rating && rating > 0 ? rating : null,
      players: rosters[j].map((r, k) => {
        const i = 5 * j + k,
          level = count(r.game_skill_level);
        const history = histories[i];
        let streak = 0;
        for (const game of history) {
          if (game.wins !== history[0].wins) break;
          streak += game.wins ? 1 : -1;
        }
        return {
          streak,
          utility: utility[i],
          elo: elos[i],
          name: text(r.nickname) || String(i + 1),
          level: level && level <= 10 ? level : null,
          total: totals[i],
          form: sum(histories[i]),
          failed: failed[i],
          ...(!history.length && previous[i] && !failed[i]
            ? { previousAt: previous[i] }
            : {}),
        };
      }),
    };
  }) as [Squad, Squad];
  const voting = obj(obj(m.voting).map);
  const picks = voting.pick;
  const chosen =
    Array.isArray(picks) && picks.length === 1 ? mapName(picks[0]) : "";
  const pool = rows(voting.entities)
    .map((x) => mapName(x.game_map_id ?? x.class_name ?? x.guid))
    .filter((x) => /^[a-z0-9_]{1,36}$/.test(x));
  const maps = [
    ...new Set(
      pool.length
        ? pool
        : histories
            .flat()
            .map((x) => x.map)
            .filter(Boolean),
    ),
  ]
    .slice(0, 20)
    .map((map) => ({
      map: map[0].toUpperCase() + map.slice(1),
      samples: [
        mapSample(histories.slice(0, 5), map),
        mapSample(histories.slice(5), map),
      ] as [MapSample, MapSample],
    }));
  return {
    id: match,
    scouting: manual
      ? {
          pick: /^[a-z0-9_]{1,36}$/.test(chosen) ? chosen : "",
          games: scoutGames(histories),
        }
      : undefined,
    archive,
    cutoff,
    official,
    meetings: meetings(histories),
    teams,
    estimate: estimate(teams, count(m.best_of) === 1),
    maps,
    roomPool: pool.length > 0,
    limited,
  };
}
