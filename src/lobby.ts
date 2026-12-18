export const roomPattern =
  /^\d{1,4}-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export function roomId(raw: string) {
  try {
    const trimmed = raw.trim();
    const url = new URL(
      /^https:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed,
    );
    if (
      !/^(www\.)?faceit\.com$/i.test(url.hostname) ||
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port
    )
      return "";
    const id =
      url.pathname.match(
        /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?cs2\/room\/([^/]+)(?:\/(?:scoreboard|overview))?\/?$/i,
      )?.[1] ?? "";
    return roomPattern.test(id) ? id.toLowerCase() : "";
  } catch {
    return "";
  }
}
export type Form = {
  games: number;
  wins: number;
  rounds: number;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  rating: number | null;
};
export type Utility = {
  flash: number | null;
  blind: number | null;
  damage: number | null;
  usage: number | null;
  success: number | null;
};
export type MemberForm = {
  elo: number | null;
  streak: number;
  utility: Utility | null;
  name: string;
  level: number | null;
  total: number | null;
  form: Form;
  failed: boolean;
  previousAt?: number;
};
export type Core = { members: number[]; games: number; wins: number };
export type Squad = {
  name: string;
  players: MemberForm[];
  rating: number | null;
  cores: Core[];
};
export type Forecast = {
  p: number | null;
  ranked: boolean;
  coverage: number;
  // Signed contributions to team 0's probability, measured from 0.5.
  drivers?: {
    wr: number;
    kd: number;
    adr: number;
    assists: number;
    shared: number | null;
    strength: number | null;
  };
  shifts?: { form: number; shared: number | null; strength: number | null };
  reason: "sample" | "format" | null;
};
// Indices refer to this room's two rosters in order. No historic player IDs.
export type Meeting = {
  id: string;
  map: string;
  at: number;
  winners: number[];
  losers: number[];
};
export function againstCurrentOpponents(meetings: Meeting[], slot: number) {
  return meetings.flatMap((game) => {
    const won = game.winners.includes(slot);
    if (!won && !game.losers.includes(slot)) return [];
    const rivals = (won ? game.losers : game.winners).filter(
      (i) => i < 5 !== slot < 5,
    );
    return rivals.length ? [{ game, won, rivals }] : [];
  });
}
export type MapSample = Form & {
  unique?: number;
  players?: number;
  established?: number;
  medianAdr?: number | null;
  balancedRate?: number | null;
};
export type MapRow = { map: string; samples: [MapSample, MapSample] };

// A shortlist for discussion. Both indicators must agree on the same
// direction. It does not modify the match prediction.
export function vetoSignal(
  row: MapRow,
  own: number,
): "thin" | "keep" | "ban" | "even" {
  const a = row.samples[own],
    b = row.samples[1 - own];
  if (
    [a, b].some((x) => (x.unique ?? 0) < 8 || (x.established ?? 0) < 3) ||
    a.balancedRate == null ||
    b.balancedRate == null ||
    a.medianAdr == null ||
    b.medianAdr == null
  )
    return "thin";
  const edge = Math.round((a.balancedRate - b.balancedRate) * 1e10) / 1e10;
  const adr = a.medianAdr - b.medianAdr;
  if (edge >= 0.05 && adr >= 3) return "keep";
  if (edge <= -0.05 && adr <= -3) return "ban";
  return "even";
}
export type ScoutGame = {
  id: string;
  map: string;
  at: number;
  slots: number[];
};
export type ScoutReview = {
  review: import("./replay/types").Verification;
  // Indices into this lobby in verified demo order. -1 is not in this room.
  slots: number[];
};
export type LobbyData = {
  scouting?: { pick: string; games: ScoutGame[] };
  id: string;
  archive: boolean;
  cutoff: number;
  teams: [Squad, Squad];
  meetings: Meeting[];
  official: number | null;
  estimate: Forecast;
  maps: MapRow[];
  roomPool?: boolean;
  limited: boolean;
};
export const mean = (values: number[]) =>
  values.reduce((s, x) => s + x, 0) / values.length;
export function metrics(f: Form) {
  return {
    avg: f.games ? f.kills / f.games : null,
    kd: f.deaths ? f.kills / f.deaths : null,
    kda: f.deaths ? (f.kills + f.assists) / f.deaths : null,
    adr: f.rounds ? f.damage / f.rounds : null,
    wr: f.games ? f.wins / f.games : null,
    rating: f.rating,
  };
}
// Average pair familiarity. A 5-person group contributes to 10 pairs, a duo to one.
export function familiarity(t: Squad) {
  const counts = new Map<number, number>();
  for (const group of t.cores)
    for (const i of group.members)
      for (const j of group.members)
        if (i < j)
          counts.set(i * 5 + j, (counts.get(i * 5 + j) || 0) + group.games);
  return [...counts.values()].reduce((a, n) => a + n / (n + 5), 0) / 10;
}
export const hasFormSample = (s: Squad) =>
  s.players.filter((p) => p.form.games >= 5).length >= 4;

// Experimental v0.3. Only pre-room observations. No live account totals, match outcome,
// veto outcome or FACEIT probabilities are inputs. Both sides share the prior.
export function estimate(teams: [Squad, Squad], bo1: boolean): Forecast {
  const players = teams.flatMap((t) => t.players);
  const coverage = players.filter((p) => p.form.games >= 5).length;
  const ranked = teams.every(
    (t) =>
      t.rating !== null &&
      t.rating > 0 &&
      t.players.every((p) => p.level !== null && p.level > 0),
  );
  if (!bo1 || teams.some((t) => t.players.length !== 5))
    return { p: null, ranked, coverage, reason: "format" };
  if (!teams.every(hasFormSample))
    return { p: null, ranked, coverage, reason: "sample" };
  const pool = players.map((p) => p.form).filter((f) => f.games >= 5);
  const total = (
    key: "kills" | "deaths" | "assists" | "damage" | "rounds" | "games",
  ) => pool.reduce((s, x) => s + x[key], 0);
  const games = total("games");
  const rounds = total("rounds");
  if (!rounds || !games) return { p: null, ranked, coverage, reason: "sample" };
  const prior = 20;
  const smoothed = (
    f: Form,
    key: "kills" | "deaths" | "assists" | "damage" | "rounds",
  ) => f[key] + (prior * total(key)) / games + 1;
  const teamForm = (t: Squad) =>
    t.players
      .filter((p) => p.form.games >= 5)
      .map(({ form: f }) => {
        const win = Math.log(
          (f.wins + prior / 2) / (f.games - f.wins + prior / 2),
        );
        const perRound = (key: "damage" | "assists") =>
          Math.log(smoothed(f, key) / smoothed(f, "rounds"));
        const kd = Math.log(smoothed(f, "kills") / smoothed(f, "deaths"));
        const adr = perRound("damage");
        const assists = perRound("assists");
        return {
          win,
          kd,
          adr,
          assists,
          score: 0.5 * win + (0.5 * (kd + adr + assists)) / 3,
        };
      });
  const [a, b] = teams;
  const strength =
    ranked && coverage === 10 ? (Math.LN10 * (a.rating! - b.rating!)) / 800 : 0;
  // When one player on a side has insufficient history, reduce both sides equally.
  const left = teamForm(a),
    right = teamForm(b);
  const delta = (key: keyof (typeof left)[number]) =>
    (mean(left.map((v) => v[key])) - mean(right.map((v) => v[key]))) *
    (coverage / 10);
  const form = delta("score");
  const shared = coverage === 10 ? 0.2 * (familiarity(a) - familiarity(b)) : 0;
  const score = strength + form + shared;
  const cap = (x: number) => Math.max(-2, Math.min(2, x));
  const z = cap(score);
  const p = 1 / (1 + Math.exp(-z));
  const shift = (component: number) =>
    p - 1 / (1 + Math.exp(-cap(score - component)));
  // Integrate the capped sigmoid along the straight path from neutral.
  // Use the derivative at zero when the components cancel.
  const scale = Math.abs(score) < 1e-8 ? 0.25 : (p - 0.5) / score;
  return {
    p,
    drivers: {
      wr: (delta("win") / 2) * scale,
      kd: (delta("kd") / 6) * scale,
      adr: (delta("adr") / 6) * scale,
      assists: (delta("assists") / 6) * scale,
      shared: coverage === 10 ? shared * scale : null,
      strength: ranked && coverage === 10 ? strength * scale : null,
    },
    // Individual counterfactuals, not a decomposition that can be summed.
    shifts: {
      form: shift(form),
      shared: coverage === 10 ? shift(shared) : null,
      strength: ranked && coverage === 10 ? shift(strength) : null,
    },
    ranked: ranked && coverage === 10,
    coverage,
    reason: null,
  };
}
