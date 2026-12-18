export type Values = {
  rating?: number | null;
  swing?: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  adr: number | null;
  hs: number | null;
  rounds: number | null;
};
export type Match = Values & {
  id: string;
  finished?: boolean;
  map: string;
  time: number;
  win: boolean | null;
  score: [number, number] | null;
  series: boolean;
};
export type Profile = {
  name: string;
  id: string;
  level: number | null;
  elo: number | null;
  region: string;
  avatar: string;
};
export type HistoryPage = {
  player: Profile;
  matches: Match[];
  next: { before: number; offset: number } | null;
  partial: boolean;
};
export type Member = Values & {
  id: string;
  name: string;
  entries: number | null;
  attempts: number | null;
  utility: number | null;
  utilityThrows?: number | null;
  utilitySuccesses?: number | null;
  flashSuccesses?: number | null;
  flashes: number | null;
  flashed: number | null;
  clutches: number | null;
  won1v1?: number | null;
  played1v1?: number | null;
  won1v2?: number | null;
  played1v2?: number | null;
};
export type Board = {
  map: string;
  teams: { score: number | null; players: Member[] }[];
};
export type Detail = {
  boards: Board[];
  review?: import("./replay/types").Verification;
};
export function nickname(raw: string) {
  const s = raw.trim();
  const nick = /^[a-zA-Z0-9_-]{2,32}$/;
  if (nick.test(s)) return s;
  try {
    const u = new URL(s.includes("://") ? s : "https://" + s);
    if (
      !/^https?:$/.test(u.protocol) ||
      !["www.faceit.com", "faceit.com"].includes(u.hostname) ||
      u.username ||
      u.password ||
      u.port
    )
      return "";
    const path =
      /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?players\/([^/]+)(?:\/.*)?$/i.exec(
        u.pathname,
      );
    const name = decodeURIComponent(path?.[1] || "");
    return nick.test(name) ? name : "";
  } catch {
    return "";
  }
}
export function ratio(k: number | null, d: number | null) {
  return k == null || !d ? null : k / d;
}
export const kd = (m: Values) => ratio(m.kills, m.deaths);
export const kda = (m: Values) =>
  ratio(
    m.kills === null || m.assists === null ? null : m.kills + m.assists,
    m.deaths,
  );
export function summary(rows: Match[]) {
  const valid = rows.filter((m) => m.win !== null);
  const wins = valid.filter((m) => m.win).length;
  const combat = rows.filter(
    (m) => m.kills != null && m.deaths != null && m.assists != null,
  );
  const sum = (k: "kills" | "deaths" | "assists") =>
    combat.reduce((a, m) => a + (m[k] ?? 0), 0);
  const killsPerRound = rows.filter(
    (m) => m.kills != null && m.rounds && !m.series,
  );
  const damage = rows.filter((m) => m.adr != null && m.rounds);
  const rounds = damage.reduce((n, m) => n + (m.rounds ?? 0), 0);
  return {
    wins,
    losses: valid.length - wins,
    played: valid.length,
    covered: combat.filter((m) => m.adr != null && m.rounds).length,
    damaged: damage.length,
    winrate: valid.length ? (wins * 100) / valid.length : null,
    kr: ratio(
      killsPerRound.reduce((n, m) => n + m.kills!, 0),
      killsPerRound.reduce((n, m) => n + m.rounds!, 0),
    ),
    avg: ratio(sum("kills"), combat.length),
    kd: ratio(sum("kills"), sum("deaths")),
    kda: ratio(sum("kills") + sum("assists"), sum("deaths")),
    adr: ratio(
      damage.reduce((n, m) => n + m.adr! * m.rounds!, 0),
      rounds,
    ),
  };
}
export function mapGroups(rows: Match[]) {
  const groups = new Map<string, Match[]>();
  for (const row of rows) {
    if (!row.map || row.series) continue;
    const group = groups.get(row.map) ?? [];
    group.push(row);
    groups.set(row.map, group);
  }
  return [...groups]
    .map(([name, list]) => ({ name, list, stats: summary(list) }))
    .sort(
      (a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name),
    );
}
export function merge(page: HistoryPage, more: HistoryPage) {
  if (page.player.id !== more.player.id) throw Error("unavailable");
  const items = new Map(page.matches.map((m) => [m.id, m]));
  for (const m of more.matches) if (!items.has(m.id)) items.set(m.id, m);
  return {
    ...page,
    matches: [...items.values()],
    next: items.size === page.matches.length ? null : more.next,
    partial: page.partial || more.partial,
  };
}
