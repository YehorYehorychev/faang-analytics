import type { Replay, Round } from "./types";
import { playerSide } from "./sides";
import { slug } from "./map";
export const sites = ["A", "B"] as const;
export type Site = (typeof sites)[number];
export type SiteEvent = {
  round: number;
  t: number;
  won: boolean;
  player?: number;
};
const windowSeconds = 5;
// Callouts cover the site and can extend beyond the plantable floor.
// Only count two distinct attackers in the named site zone within 5 s.
function firstEntries(rd: Round, squad: 0 | 1) {
  const recent = { A: new Map<number, number>(), B: new Map<number, number>() };
  const found: Partial<Record<Site, number>> = {};
  const stop = Math.min(rd.plant?.at ?? Infinity, rd.duration);
  const died = new Map<number, number>();
  for (const e of rd.events)
    if (e.kind === "death" && !died.has(e.target)) died.set(e.target, e.t);
  for (const f of rd.frames) {
    if (f.t > stop || (found.A != null && found.B != null)) break;
    for (let i = squad * 5; i < squad * 5 + 5; i++) {
      const p = f.players[i];
      if (!p || p.hp <= 0 || (died.get(i) ?? Infinity) <= f.t) continue;
      const site =
        p.place === "BombsiteA" ? "A" : p.place === "BombsiteB" ? "B" : null;
      if (!site || found[site] != null) continue;
      const visitors = recent[site];
      for (const [other, time] of visitors) {
        if (other !== i && f.t - time <= windowSeconds) {
          found[site] = f.t;
          break;
        }
      }
      visitors.set(i, f.t);
    }
  }
  return found;
}
function siteLine() {
  return { entries: [] as SiteEvent[], plants: [] as SiteEvent[] };
}
export function siteReport(game: Replay, squad: 0 | 1) {
  const data = { A: siteLine(), B: siteLine() };
  const unknown: SiteEvent[] = [];
  let rounds = 0,
    plantCount = 0,
    located = 0;
  const supported = new Set<Site>();
  game.rounds.forEach((rd, round) => {
    if (playerSide(rd.side, 5 * squad) !== 2) return;
    rounds++;
    const won = rd.winner === 2;
    // A missing callout channel must not be shown as zero attempts.
    for (const f of rd.frames) {
      if (supported.size === 2) break;
      for (const p of f.players) {
        if (p?.place === "BombsiteA") supported.add("A");
        if (p?.place === "BombsiteB") supported.add("B");
      }
    }
    const entries = firstEntries(rd, squad);
    for (const key of sites) {
      const t = entries[key];
      if (t != null) data[key].entries.push({ round, t, won });
    }
    if (!rd.plant) return;
    plantCount++;
    const e: SiteEvent = { round, t: rd.plant.at, won };
    const marker = rd.events.find((m) => m.kind === "bomb" && m.t === e.t);
    if (marker && playerSide(rd.side, marker.by) === 2) e.player = marker.by;
    const key = rd.plant.site;
    if (key === "A" || key === "B") {
      located++;
      data[key].plants.push(e);
    } else unknown.push(e);
  });
  const applicable =
    !["office", "italy"].includes(slug(game.map)) || plantCount > 0;
  return { applicable, rounds, data, plantCount, located, unknown, supported };
}

// Keep entry and plant independent. A rotation can put them at different sites,
// a solo plant has no group entry, and several players may visit the site.
export function siteRounds(line: ReturnType<typeof siteLine>) {
  type Row = {
    round: number;
    won: boolean;
    entry?: SiteEvent;
    plant?: SiteEvent;
  };
  const rows = new Map<number, Row>();
  for (const entry of line.entries)
    rows.set(entry.round, { round: entry.round, won: entry.won, entry });
  for (const plant of line.plants)
    rows.set(plant.round, {
      ...rows.get(plant.round),
      round: plant.round,
      won: plant.won,
      plant,
    });
  return [...rows.values()].sort((a, b) => a.round - b.round);
}
