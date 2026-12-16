import { openingLoss, type Visit } from "./heat";
import { interpolate } from "./motion";
import { floorCut, slug, type Level, visible } from "./map";
import { maxItems, validShape, type Shape } from "./strategies";
import type { Replay, Round, Point, Marker } from "./types";

function lastWhere<T>(items: T[], predicate: (v: T) => boolean) {
  for (let i = items.length - 1; i >= 0; i--)
    if (predicate(items[i])) return items[i];
}
const team = (id: number) => (id < 5 ? 0 : 1);
function onSide(rd: Round, player: number) {
  return team(player) ? 5 - rd.side : rd.side;
}
function floor(game: Replay, point?: Point): Level | undefined {
  if (floorCut(game.map) == null) return "all";
  if (point?.z != null)
    return visible("lower", point, game.map) ? "lower" : "upper";
}
function value(rd: Round, player: number) {
  const base = team(player) * 5;
  const squad = rd.economy?.players.slice(base, base + 5);
  if (squad?.length !== 5 || !squad.every((p) => p?.equipment != null)) return;
  return squad.reduce((n, p) => n + p!.equipment!, 0);
}
export type Moment = { round: number; t: number };
export function syncOffsets(pair?: [Moment, Moment]) {
  if (!pair) return [0, 0];
  const before = Math.min(3, pair[0].t, pair[1].t);
  return pair.map((v) => v.t - before);
}

function openings(game: Replay, side: number) {
  return game.rounds.flatMap((rd, round) => {
    const result = openingLoss(rd);
    if (!result || (side && rd.side !== side)) return [];
    const { first, answer } = result;
    const ours = first.by < 5;
    const player = ours ? first.by : first.target;
    const players = interpolate(rd.frames, Math.max(0, first.t - 0.15));
    const point = players[player] ?? first;
    return [
      {
        round,
        t: first.t,
        won: rd.winner === rd.side,
        player,
        opponent: ours ? first.target : first.by,
        ours,
        answer,
        side: rd.side,
        level: floor(game, point),
        zone: players[player]?.place,
        point,
        buy: value(rd, 0),
      },
    ];
  });
}
type Opening = ReturnType<typeof openings>[number];
// Cross-match pairs describe similar situations, not a claim about the cause of a loss.
function distance(a: Opening, b: Opening) {
  if (a.side !== b.side || a.level !== b.level) return Infinity;
  const separation = Math.hypot(a.point.x - b.point.x, a.point.y - b.point.y);
  const sameZone = a.zone && a.zone === b.zone;
  if (!sameZone && separation > 720) return Infinity;
  const gap = Math.abs(a.t - b.t);
  const buyGap =
    a.buy != null && b.buy != null ? Math.abs(a.buy - b.buy) : undefined;
  if (gap > 35 || (buyGap != null && buyGap > 9000)) return Infinity;
  return (
    (sameZone ? 0 : 1) + separation / 720 + gap / 24 + (buyGap ?? 6000) / 6000
  );
}
export function coachRows(game: Replay, win = game, side = 0) {
  const lost = openings(game, side).filter(
    (m) => !m.won && !m.ours && m.answer == null,
  );
  const wins =
    slug(game.map) === slug(win.map)
      ? openings(win, side).filter((m) => m.won && (m.ours || m.answer != null))
      : [];
  return lost
    .map((loss) => {
      const match = wins
        .map((w) => ({ w, d: distance(loss, w) }))
        .filter((m) => Number.isFinite(m.d))
        .sort((a, b) => a.d - b.d)[0];
      return { loss, match: match?.w, score: match?.d ?? Infinity };
    })
    .sort((a, b) => a.score - b.score || a.loss.t - b.loss.t)
    .slice(0, 3);
}

export function patternRows(
  game: Replay,
  player: number,
  side: number,
  until: number,
  buy: string,
) {
  return game.rounds.flatMap((rd, round) => {
    const actual = onSide(rd, player);
    if (side && side !== actual) return [];
    const equipment = value(rd, player);
    if (
      buy !== "all" &&
      (equipment == null || (buy === "low") !== equipment < 15000)
    )
      return [];
    const contact = rd.events.find(
      (e) =>
        (e.kind === "hit" || e.kind === "death") &&
        e.by >= 0 &&
        e.target >= 0 &&
        team(e.by) !== team(e.target) &&
        (e.by === player || e.target === player),
    );
    const limit = Math.min(
      rd.duration,
      until,
      rd.events.find((e) => e.kind === "death" && e.target === player)?.t ??
        Infinity,
    );
    const path = rd.frames
      .filter((f) => f.t <= limit)
      .map((f) => f.players[player]);
    const first = path.find((p) => p != null),
      last = lastWhere(path, (p) => p != null);
    const t = contact && contact.t <= limit ? contact.t : undefined;
    const atContact =
      t != null
        ? interpolate(rd.frames, Math.max(0, t - 0.15))[player]
        : undefined;
    if (!last) return [];
    return [
      {
        round,
        won: rd.winner === actual,
        side: actual,
        player,
        equipment,
        path,
        start: first?.place,
        zone: last?.place,
        contact: t,
        contactZone: atContact?.place,
        contactLevel: atContact ? floor(game, atContact) : undefined,
        t: limit,
        level: floor(game, last ?? undefined),
      },
    ];
  });
}
export type Episode = Visit & {
  enemy: number;
  friendly: number;
  friendlySeconds: number;
  enemySeconds: number;
  self: number;
  contact?: number;
  kills: number;
  he: number;
  burn: number;
};
export function utilityRows(game: Replay, side = 0) {
  const rows: Episode[] = [];
  game.rounds.forEach((rd, round) => {
    const relevant = (e: Marker) =>
      e.by >= 0 && (!side || side === onSide(rd, e.by));
    const flashes = rd.events.filter((e) => e.kind === "flash" && relevant(e));
    const blinds = rd.events.filter(
      (e) =>
        e.kind === "blind" && e.target >= 0 && e.end != null && e.end > e.t,
    );
    const hits = rd.events.filter(
      (e) =>
        ["hit", "death"].includes(e.kind) &&
        e.by >= 0 &&
        e.target >= 0 &&
        team(e.by) !== team(e.target),
    );
    function row(e: Marker): Episode {
      return {
        round,
        t: e.t,
        level: floor(game, e),
        player: e.by,
        won: rd.winner === onSide(rd, e.by),
        enemy: 0,
        friendly: 0,
        friendlySeconds: 0,
        enemySeconds: 0,
        self: 0,
        kills: 0,
        he: 0,
        burn: 0,
      };
    }
    const effects = flashes.map(row);
    const seen = effects.map(() => new Set<number>());
    const active: { blind: Marker; episode: Episode }[] = [];
    for (const b of blinds) {
      // Only associate events at detonation. Entity numbers can be reused later in the same round.
      const ids = flashes.flatMap((f, i) =>
        f.by === b.by &&
        Math.abs(f.t - b.t) <= 0.08 &&
        (b.id == null || f.id == null || b.id === f.id)
          ? [i]
          : [],
      );
      if (ids.length !== 1) continue;
      const index = ids[0],
        e = effects[index];
      if (seen[index].has(b.target)) continue;
      seen[index].add(b.target);
      if (b.target === b.by) e.self++;
      else if (team(b.target) === team(b.by)) {
        e.friendly++;
        e.friendlySeconds += b.end! - b.t;
      } else {
        e.enemy++;
        e.enemySeconds += b.end! - b.t;
        active.push({ blind: b, episode: e });
      }
    }
    for (const h of hits) {
      // If effects overlap, credit only the last recorded flash.
      const latest = lastWhere(
        active,
        ({ blind: b }) => b.target === h.target && h.t >= b.t && h.t < b.end!,
      );
      if (latest) {
        latest.episode.contact ??= h.t;
        if (h.kind === "death") latest.episode.kills++;
      }
    }
    rows.push(...effects);
    const damage: Episode[] = [];
    for (const h of hits) {
      if (
        !relevant(h) ||
        h.kind !== "hit" ||
        !h.amount ||
        !["hegrenade", "inferno"].includes(h.item ?? "")
      )
        continue;
      const kind = h.item === "hegrenade" ? "he" : "burn";
      let e = lastWhere(
        damage,
        (s) =>
          s.player === h.by &&
          s[kind] > 0 &&
          h.t - s.t < (kind === "he" ? 0.2 : 8),
      );
      if (!e) {
        e = row(h);
        damage.push(e);
      }
      e[kind] += h.amount;
    }
    rows.push(...damage);
  });
  return rows.sort((a, b) => a.round - b.round || a.t - b.t);
}
export function totals(rows: Episode[]) {
  const sum = (key: "enemy" | "friendly" | "self" | "kills" | "he" | "burn") =>
    rows.reduce((s, r) => s + r[key], 0);
  const flashes = rows.filter((r) => !r.he && !r.burn);
  return {
    flashes: flashes.length,
    effective: flashes.filter((r) => r.enemy > 0).length,
    enemy: sum("enemy"),
    friendly: sum("friendly"),
    self: sum("self"),
    contacts: flashes.filter((r) => r.contact != null).length,
    kills: sum("kills"),
    he: sum("he"),
    burn: sum("burn"),
  };
}

export type Bookmark = Visit & { note: string; items: Shape[]; level: Level };
export function readBookmarks(json: string | null, game: Replay): Bookmark[] {
  const rows: unknown = JSON.parse(json ?? "[]");
  if (!Array.isArray(rows)) throw Error("Invalid bookmarks");
  const valid = (n: number) =>
    Number.isInteger(n) && n >= -1 && n < game.names.length;
  return rows.filter(
    (b: Bookmark) =>
      b &&
      Number.isInteger(b.round) &&
      game.rounds[b.round] &&
      Number.isFinite(b.t) &&
      b.t >= 0 &&
      b.t <= game.rounds[b.round].duration &&
      valid(b.player) &&
      valid(b.opponent ?? -1) &&
      (floorCut(game.map) == null
        ? b.level === "all"
        : b.level === "upper" || b.level === "lower") &&
      typeof b.note === "string" &&
      b.note.length <= 240 &&
      Array.isArray(b.items) &&
      b.items.length <= maxItems &&
      b.items.every(validShape),
  );
}
