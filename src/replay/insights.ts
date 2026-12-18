import type { Match } from "../model";
import { enemyKill, entrySeconds, openingKill, tradeDelay } from "./duels";
import { playerSide } from "./sides";
import { frameBefore } from "./motion";
import type { Replay } from "./types";

export const windowSize = 30;

// Fix the window before considering filters, supported formats or available
// demos. Missing recordings must never be replaced with older matches.
export function lastMatches(matches: Match[]) {
  const recent = matches
    .filter((m) => m.finished ?? m.win !== null)
    .sort((a, b) => b.time - a.time);
  const unique = new Map<string, Match>();
  for (const match of recent) {
    if (!unique.has(match.id)) unique.set(match.id, match);
    if (unique.size === windowSize) break;
  }
  return [...unique.values()];
}

export type Area = { name: string; kills: number; deaths: number };
type Areas = Map<string, Area>;
const sides = () => ({
  T: new Map<string, Area>(),
  CT: new Map<string, Area>(),
});
const counts = () => ({ entries: 0, earlyDeaths: 0, deaths: 0, traded: 0 });

function add(areas: Areas, name: string, kills: number, deaths: number) {
  const area = areas.get(name) ?? { name, kills: 0, deaths: 0 };
  area.kills += kills;
  area.deaths += deaths;
  areas.set(name, area);
}

export type MatchInsights = ReturnType<typeof analyzeReplay>;

export function analyzeReplay({ map, me, rounds }: Replay) {
  const stats = { map, ...counts(), ...sides() };
  for (const rd of rounds) {
    const first = openingKill(rd);
    if (first?.by === me) {
      stats.entries++;
      if (
        rd.events.some(
          (e) =>
            e.kind === "death" &&
            e.target === me &&
            e.t > first.t &&
            e.t <= first.t + entrySeconds,
        )
      )
        stats.earlyDeaths++;
    }

    const side = playerSide(rd.side, me);
    const areas = side === 2 ? stats.T : side === 3 ? stats.CT : undefined;
    for (const e of rd.events) {
      if (!enemyKill(e) || (e.target !== me && e.by !== me)) continue;
      const died = e.target === me;
      if (died) {
        stats.deaths++;
        if (tradeDelay(rd, e) !== undefined) stats.traded++;
      }
      const name = frameBefore(rd, e.t)?.players[me]?.place?.trim();
      if (name && areas) add(areas, name, died ? 0 : 1, died ? 1 : 0);
    }
  }
  return stats;
}

function best(areas: Areas): Area | undefined {
  return [...areas.values()].sort(
    (a, b) =>
      b.kills - b.deaths - (a.kills - a.deaths) ||
      b.kills - a.kills ||
      a.name.localeCompare(b.name, "en"),
  )[0];
}

export function summarizeInsights(
  recent: Match[],
  records: Map<string, MatchInsights>,
) {
  const total = counts();
  const groups = new Map<
    string,
    ReturnType<typeof sides> & { games: number }
  >();
  let analyzed = 0;
  for (const match of recent) {
    const stats = records.get(match.id);
    if (!stats) continue;
    analyzed++;
    total.entries += stats.entries;
    total.earlyDeaths += stats.earlyDeaths;
    total.deaths += stats.deaths;
    total.traded += stats.traded;
    const group = groups.get(stats.map) ?? { ...sides(), games: 0 };
    group.games++;
    for (const side of ["T", "CT"] as const)
      for (const area of stats[side].values())
        add(group[side], area.name, area.kills, area.deaths);
    groups.set(stats.map, group);
  }
  const maps = [...groups]
    .map(([map, group]) => ({
      map,
      games: group.games,
      T: best(group.T),
      CT: best(group.CT),
    }))
    .sort((a, b) => b.games - a.games || a.map.localeCompare(b.map));
  return { ...total, analyzed, maps };
}
