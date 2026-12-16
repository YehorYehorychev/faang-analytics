import { utilityOf, type Utility } from "./replay/loadout";
import { playerSide } from "./replay/sides";
import type { Member } from "./model";
import type { Visit } from "./replay/heat";
import type { Replay } from "./replay/types";
import { utilityRows } from "./replay/review";
import { clockAt } from "./replay/clock";

export function faceitUtility(players: Member[]) {
  // A partial team total would look like a low-performing team.
  function sum(
    key:
      | "utility"
      | "utilityThrows"
      | "utilitySuccesses"
      | "flashes"
      | "flashSuccesses"
      | "flashed",
  ) {
    if (!players.length) return null;
    let total = 0;
    for (const p of players) {
      const n = p[key];
      if (n == null || !Number.isFinite(n) || n < 0) return null;
      total += n;
    }
    return total;
  }
  function attempts(count: number | null, success: number | null) {
    if (count == null || success == null || success > count)
      return { count, success: null, rate: null };
    return { count, success, rate: count > 0 ? success / count : null };
  }
  return {
    dealt: sum("utility"),
    enemy: sum("flashed"),
    grenades: attempts(sum("utilityThrows"), sum("utilitySuccesses")),
    flashes: attempts(sum("flashes"), sum("flashSuccesses")),
  };
}

export function damageBand(taken: number, mean: number) {
  if (!taken) return "exposureNone";
  if (taken < mean * 0.75) return "exposureLow";
  if (taken <= mean * 1.25) return "exposureMid";
  if (taken < mean * 2) return "exposureHigh";
  return "exposureVeryHigh";
}

type DamageRound = Visit & { zone?: string; display: string; hp: number };
function newLine() {
  return {
    rounds: 0,
    early: 0,
    teamReceived: 0,
    friendlySeconds: 0,
    enemySeconds: 0,
    dealt: 0,
    taken: 0,
    he: 0,
    fire: 0,
    dealtHe: 0,
    dealtFire: 0,
    friendlyDamage: 0,
    selfDamage: 0,
    teamBlinds: 0,
    selfBlinds: 0,
    enemy: 0,
    friendlyFlashes: 0,
    effective: 0,
    flashes: 0,
    throws: 0,
    items: {} as Partial<Record<Utility, number>>,
    moments: [] as DamageRound[],
  };
}
export type UtilityLine = ReturnType<typeof newLine>;

export function demoUtility(game: Replay, side = 0) {
  const lines = game.names.map(newLine);
  const teamRounds = [0, 0];
  const valid = (n: number) =>
    Number.isInteger(n) && n >= 0 && n < lines.length;
  const friendly = (a: number, b: number) => a < 5 === b < 5;
  let unknown = 0;
  game.rounds.forEach((rd, round) => {
    const active = (i: number) =>
      valid(i) && (!side || playerSide(rd.side, i) === side);
    lines.forEach((l, i) => {
      if (!active(i)) return;
      if (i === 0 || i === 5) teamRounds[i / 5]++;
      if (
        rd.frames.some((f) => f.players[i]) ||
        rd.events.some((e) => e.by === i || e.target === i)
      )
        l.rounds++;
    });
    for (const e of rd.events) {
      const { by, target, item, amount } = e;
      const key = e.kind === "arc" ? utilityOf(item) : undefined;
      if (key && active(by)) {
        const line = lines[by];
        line.throws++;
        line.items[key] = (line.items[key] ?? 0) + 1;
      }
      if (
        e.kind !== "hit" ||
        (item !== "hegrenade" && item !== "inferno") ||
        !amount ||
        amount <= 0 ||
        !Number.isFinite(amount)
      )
        continue;
      if (!valid(by) || !valid(target)) {
        unknown++;
        continue;
      }
      const a = lines[by],
        b = lines[target];
      if (by === target) {
        if (active(by)) a.selfDamage += amount;
        continue;
      }
      if (friendly(by, target)) {
        if (active(by)) {
          a.friendlyDamage += amount;
          b.teamReceived += amount;
        }
        continue;
      }
      // T/CT applies to the player being measured, independently for both ends.
      if (active(by)) {
        a.dealt += amount;
        if (item === "hegrenade") a.dealtHe += amount;
        else a.dealtFire += amount;
      }
      if (!active(target)) continue;
      b.taken += amount;
      if (e.t < 20) b.early += amount;
      if (item === "hegrenade") b.he += amount;
      else b.fire += amount;
      // Hold one jump per affected round, even for repeated fire damage ticks.
      const last = b.moments.at(-1);
      if (last?.round === round) {
        last.hp += amount;
        continue;
      }
      const next = rd.frames.findIndex((f) => f.t >= e.t);
      const frame =
        rd.frames[next < 0 ? rd.frames.length - 1 : Math.max(0, next - 1)];
      b.moments.push({
        round,
        player: target,
        t: e.t,
        lead: 3,
        zone: frame?.players[target]?.place,
        display: clockAt(rd, e.t).display,
        won: rd.winner === (target < 5 ? rd.side : 5 - rd.side),
        hp: amount,
      });
    }
  });
  // Same event identity and victim de-duplication as the replay's Utility Impact panel.
  for (const f of utilityRows(game, side)) {
    if (!valid(f.player)) continue;
    const line = lines[f.player];
    line.teamBlinds += f.friendly;
    line.friendlySeconds += f.friendlySeconds;
    line.enemySeconds += f.enemySeconds;
    line.friendlyFlashes += Number(f.friendly > 0);
    line.selfBlinds += f.self;
    line.enemy += f.enemy;
    if (!f.he && !f.burn) line.flashes++;
    line.effective += Number(f.enemy > 0);
  }
  const rates = lines.filter((l) => l.rounds).map((l) => l.taken / l.rounds);
  return {
    lines,
    teamRounds,
    unknown,
    mean: rates.reduce((s, v) => s + v, 0) / (rates.length || 1),
    peak: Math.max(1, ...rates),
  };
}
