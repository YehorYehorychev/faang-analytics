import type { Match } from "../model";
import { summary } from "../model";
import type { Replay, Round } from "./types";

export const conversions = [
  "lead",
  "behind",
  "double",
  "post",
  "retake",
] as const;
export const mapMetrics = [
  "ct",
  "t",
  "plantA",
  "plantB",
  "defendA",
  "defendB",
  "pistol",
  "eco",
  "anti",
  "full",
] as const;
export type Situation =
  (typeof conversions)[number] | (typeof mapMetrics)[number];
export type Occurrence = {
  source: number;
  round: number;
  t: number;
  won: boolean;
  side: number;
};
type Pair = [Occurrence[], Occurrence[]];

function buy(rd: Round, index: number) {
  const lineup = rd.economy?.players.slice(index * 5, index * 5 + 5);
  if (lineup?.length !== 5) return;
  let cost = 0;
  for (const p of lineup) {
    if (
      p?.equipment == null ||
      !Number.isFinite(p.equipment) ||
      p.equipment < 0
    )
      return;
    cost += p.equipment;
  }
  // Descriptive thresholds on total starting equipment, not money spent.
  return cost <= 5000 ? "eco" : cost >= 20000 ? "full" : "other";
}

export function situations(games: Replay[]) {
  const results = Object.fromEntries(
    [...conversions, ...mapMetrics].map((k) => [k, [[], []] as Pair]),
  ) as Record<Situation, Pair>;
  let unknownSites = 0,
    partialStarts = 0,
    missingGear = 0;
  games.forEach((game, source) =>
    game.rounds.forEach((rd, round) => {
      if (![2, 3].includes(rd.side) || ![2, 3].includes(rd.winner)) return;
      const ct = rd.side === 3 ? 0 : 1,
        attack = 1 - ct;
      const record = (key: Situation, index: number, t = 0) => {
        const side = index === 0 ? rd.side : 5 - rd.side;
        results[key][index].push({
          source,
          round,
          t,
          side,
          won: rd.winner === side,
        });
      };
      record("ct", ct);
      record("t", attack);
      // Only the two regulation halves have pistol rounds. OT also changes sides.
      if (round === 0 || (round === 12 && rd.side !== game.rounds[11].side)) {
        record("pistol", 0);
        record("pistol", 1);
      } else {
        const a = buy(rd, 0),
          b = buy(rd, 1);
        if (!a || !b) missingGear++;
        else {
          if (a === "eco") record("eco", 0);
          if (b === "eco") record("eco", 1);
          if (a === "full" && b === "eco") record("anti", 0);
          if (b === "full" && a === "eco") record("anti", 1);
          if (a === "full" && b === "full") {
            record("full", 0);
            record("full", 1);
          }
        }
      }
      if (rd.plant && rd.plant.at >= 0 && rd.plant.at < rd.duration) {
        const { site, at } = rd.plant;
        record("post", attack, at);
        record("retake", ct, at);
        if (site === "A" || site === "B") {
          record(site === "A" ? "plantA" : "plantB", attack, at);
          record(site === "A" ? "defendA" : "defendB", ct, at);
        } else unknownSites++;
      }
      const start = rd.frames[0];
      if (
        !start ||
        start.players.length !== 10 ||
        start.players.filter((p) => p && p.hp > 0).length !== 10 ||
        !Number.isFinite(start.t) ||
        start.t < 0 ||
        start.t > 0.5
      ) {
        partialStarts++;
        return;
      }
      const dead = new Set<number>(),
        alive = [5, 5];
      // A death on the resolving tick (such as an explosion) leaves no
      // playable advantage. End the interval before that tick.
      const end = Math.min(rd.plant?.outcome?.at ?? rd.duration, rd.duration);
      const deaths = rd.events
        .filter((e) => e.kind === "death" && e.t >= 0 && e.t < end)
        .sort((a, b) => a.t - b.t);
      for (let i = 0; i < deaths.length;) {
        const time = deaths[i].t;
        let changed = false;
        // Simultaneous deaths do not create a playable intermediate advantage.
        while (i < deaths.length && deaths[i].t === time) {
          const target = deaths[i++].target;
          if (!Number.isInteger(target) || target < 0 || target > 9) return;
          if (dead.has(target)) continue;
          dead.add(target);
          alive[target < 5 ? 0 : 1]--;
          changed = true;
        }
        if (!changed) continue;
        if (alive[0] < 5 && alive[1] < 5) break;
        const ahead = alive[0] === 5 ? 0 : 1;
        if (alive[1 - ahead] === 4) {
          record("lead", ahead, time);
          record("behind", 1 - ahead, time);
        } else if (alive[1 - ahead] === 3) record("double", ahead, time);
      }
    }),
  );
  return { results, unknownSites, partialStarts, missingGear };
}

export function mapTrend(list: Match[]) {
  const history = list
    .filter((m) => m.win !== null && !m.series)
    .sort((a, b) => b.time - a.time);
  const count = Math.min(5, Math.floor(history.length / 2));
  return {
    recent: history.slice(0, 10),
    count,
    windows:
      count >= 3
        ? [
            summary(history.slice(count, count * 2)),
            summary(history.slice(0, count)),
          ]
        : [],
  };
}
