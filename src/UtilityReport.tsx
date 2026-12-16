import { useMemo, useState } from "react";
import { ChevronDown, Play } from "lucide-react";
import { ComparisonRow } from "./Comparison";
import type { Board } from "./model";
import { useUI } from "./ui";
import {
  damageBand,
  demoUtility,
  faceitUtility,
  type UtilityLine,
} from "./utility";
import type { Replay } from "./replay/types";
import type { Visit } from "./replay/heat";
import { nameOf } from "./replay/map";
import { effects, type Utility } from "./replay/loadout";
import { Token } from "./replay/Hud";
import { Setups } from "./replay/Setups";
import "./utility.css";

type Jump = (v: Visit) => void;
function Names({ names }: { names: string[] }) {
  return (
    <div className="edgeNames">
      {names.map((name, i) => (
        <div key={i}>
          <strong>{name}</strong>
        </div>
      ))}
    </div>
  );
}
function PlayerName({ name, self }: { name: string; self: boolean }) {
  const { t } = useUI();
  return (
    <strong className="utilPlayerName">
      {self && <span>{t("yourself")}</span>}
      {name}
    </strong>
  );
}
type Throws = ReturnType<typeof faceitUtility>["grenades"];
function ThrowValue({ stat }: { stat: Throws }) {
  return (
    <span className="utilThrows">
      {stat.count === null
        ? "N/A"
        : stat.count === 0
          ? "0"
          : (stat.success ?? "N/A") + " / " + stat.count}
      {stat.rate !== null && <small>{Math.round(stat.rate * 100)}%</small>}
    </span>
  );
}
export default function UtilityReport({
  teams,
  names,
  id,
}: {
  teams: Board["teams"];
  names: string[];
  id: string;
}) {
  const { t } = useUI();
  const totals = teams.map((team) =>
    faceitUtility(team.players.length === 5 ? team.players : []),
  );
  const played = teams.every((team) => team.score !== null)
    ? teams.reduce((s, team) => s + team.score!, 0)
    : 0;
  function rates(key: "grenades" | "flashes") {
    const values = totals.map((o) => o[key]);
    return (
      <ComparisonRow
        label={t(key === "grenades" ? "utilityGrenades" : "utilityFlashes")}
        values={values.map((v) => v.rate)}
        precision="%"
        notes={values.map((v) =>
          v.success !== null ? v.success + " / " + v.count : undefined,
        )}
      />
    );
  }
  return (
    <section className="utilityReport" aria-label={t("utilityReport")}>
      <div className="utilHeading">
        <h3>{t("utilityReport")}</h3>
        <span>{t("source")}</span>
      </div>
      {teams.length === 2 && (
        <div className="matchComparison">
          <Names names={names} />
          <ComparisonRow
            label={t("utility")}
            values={totals.map((o) => o.dealt)}
          />
          <ComparisonRow
            label={t("utilityPerPlayer")}
            precision={1}
            values={totals.map((o) => (o.dealt === null ? null : o.dealt / 5))}
          />
          {!!played && (
            <ComparisonRow
              label={t("utilityPerRound")}
              precision={1}
              values={totals.map((o) =>
                o.dealt === null ? null : o.dealt / played,
              )}
            />
          )}
          <ComparisonRow
            label={t("utilityAllGrenades")}
            direction="neutral"
            values={totals.map((o) => o.grenades.count)}
          />
          {rates("grenades")}
          <ComparisonRow
            label={t("flashes")}
            direction="neutral"
            values={totals.map((o) => o.flashes.count)}
          />
          {rates("flashes")}
          <ComparisonRow
            label={t("flashed")}
            values={totals.map((o) => o.enemy)}
          />
        </div>
      )}
      <p>{t("utilityApiNote")}</p>
      {teams.map((team, i) => (
        <section key={i} className="utilRoster">
          <h3>{names[i]}</h3>
          <div className="utilGrid apiLine utilHeaders" aria-hidden="true">
            <span>{t("player")}</span>
            <span>{t("utilityDealt")} · HP</span>
            <span>{t("utilityGrenades")}</span>
            <span>{t("utilityFlashes")}</span>
            <span>{t("flashed")}</span>
          </div>
          {team.players.map((p) => {
            const v = faceitUtility([p]);
            return (
              <div
                className="utilGrid apiLine"
                key={p.id}
                data-self={p.id === id}
              >
                <PlayerName name={p.name} self={p.id === id} />
                <span>
                  <small>{t("utilityDealt")} · HP</small>
                  {v.dealt ?? "N/A"}
                </span>
                <span>
                  <small>{t("utilityGrenades")}</small>
                  <ThrowValue stat={v.grenades} />
                </span>
                <span>
                  <small>{t("utilityFlashes")}</small>
                  <ThrowValue stat={v.flashes} />
                </span>
                <span>
                  <small>{t("flashed")}</small>
                  {v.enemy ?? "N/A"}
                </span>
              </div>
            );
          })}
        </section>
      ))}
    </section>
  );
}
function Breakdown({ line, jump }: { line: UtilityLine; jump: Jump }) {
  const { t } = useUI();
  const seconds = (n: number) => n.toFixed(1) + " " + t("utilitySeconds");
  const stats = [
    [
      t("utilityFromEnemy"),
      line.taken + " HP",
      "HE " + line.he + " · " + t("utilityFire") + " " + line.fire,
    ],
    [
      t("utilityToEnemy"),
      line.dealt + " HP",
      "HE " + line.dealtHe + " · " + t("utilityFire") + " " + line.dealtFire,
    ],
    [t("utilityFirst"), line.early + " HP"],
    [t("utilityHitRounds"), line.moments.length + " / " + line.rounds],
    [t("flashed"), line.enemy, seconds(line.enemySeconds)],
    [t("utilityTeammates"), line.teamBlinds, seconds(line.friendlySeconds)],
    [t("utilityTeamFlash"), line.friendlyFlashes],
    [t("utilitySelfBlind"), line.selfBlinds],
    [t("utilityFriendly"), line.friendlyDamage + " HP"],
    [t("utilityTeamReceived"), line.teamReceived + " HP"],
    [t("utilitySelf"), line.selfDamage + " HP"],
    [t("utilityFlashes"), line.effective, "/ " + line.flashes],
  ];
  return (
    <div className="utilBreakdown">
      {line.moments.length > 0 && (
        <>
          <h4>{t("utilityMoments")}</h4>
          <p>{t("utilityJump")}</p>
          <div className="utilMoments">
            {line.moments.map((m) => (
              <button
                key={m.round}
                onClick={() => jump(m)}
                data-round={m.round}
              >
                <Play size={14} aria-hidden="true" />
                <b>
                  {t("utilityRound")} {m.round + 1}
                </b>
                <span>
                  {m.display}
                  {m.zone ? " · " + nameOf(m.zone) : ""}
                </span>
                <strong>{m.hp} HP</strong>
              </button>
            ))}
          </div>
        </>
      )}
      <dl>
        {stats.map(([key, value, note]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>
              {value} {note != null && <small>{note}</small>}
            </dd>
          </div>
        ))}
      </dl>
      <h4>{t("utilityAll")}</h4>
      <div className="utilItems">
        {(Object.keys(effects) as Utility[]).map((key) => (
          <span key={key}>
            <Token id={key} />
            {t(effects[key].key)} <b>{line.items[key] ?? 0}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
function PlayerDetail({
  line,
  game,
  index,
  mean,
  peak,
  jump,
}: {
  line: UtilityLine;
  game: Replay;
  index: number;
  mean: number;
  peak: number;
  jump: Jump;
}) {
  const { t } = useUI();
  if (!line.rounds)
    return (
      <div className="setupNoData">
        <PlayerName name={game.names[index]} self={index === game.me} />
        {t("setupUnknown")}
      </div>
    );
  const rate = line.taken / line.rounds,
    band = damageBand(rate, mean);
  return (
    <details className="utilDetail" data-self={index === game.me}>
      <summary className="utilGrid demoLine">
        <PlayerName name={game.names[index]} self={index === game.me} />
        <span className="utilBand" data-band={band}>
          <small>{t("utilityTaken")}</small>
          <span>
            {line.taken} HP <em>{t(band)}</em>
          </span>
          <i aria-hidden="true">
            <i style={{ width: (100 * rate) / peak + "%" }} />
          </i>
        </span>
        <span>
          <small>{t("utilityHitRounds")}</small>
          {line.moments.length} / {line.rounds}
        </span>
        <span>
          <small>{t("utilityDealt")}</small>
          {line.dealt} HP
        </span>
        <span>
          <small>{t("utilityThrows")}</small>
          {line.throws}
        </span>
        <span>
          <small>{t("flashed")}</small>
          {line.enemy}
        </span>
        <span>
          <small>{t("utilityTeammates")}</small>
          {line.teamBlinds}
        </span>
        <ChevronDown size={17} aria-hidden="true" />
      </summary>
      <Breakdown line={line} jump={jump} />
    </details>
  );
}
export function DemoAnalytics({ game, jump }: { game: Replay; jump: Jump }) {
  const { t } = useUI();
  const [showSetups, show] = useState(false);
  const [side, choose] = useState(0);
  const { lines, mean, peak, unknown, teamRounds } = useMemo(
    () => demoUtility(game, side),
    [game, side],
  );
  const groups = [lines.slice(0, 5), lines.slice(5)];
  const names = [t("mine"), t("enemy")];
  function sum(
    key: "taken" | "dealt" | "throws" | "teamBlinds" | "enemy" | "early",
    perRound = false,
  ) {
    return groups.map((g, i) =>
      teamRounds[i]
        ? g.reduce((s, l) => s + l[key], 0) / (perRound ? teamRounds[i] : 1)
        : null,
    );
  }
  return (
    <section className="demoAnalytics" aria-label={t("demoAnalytics")}>
      <div className="utilHeading">
        <h3>{t("demoAnalytics")}</h3>
        <div className="segmented" role="group" aria-label={t("demoAnalytics")}>
          <button aria-pressed={!showSetups} onClick={() => show(false)}>
            {t("utilityTab")}
          </button>
          <button
            className="setupTab"
            aria-pressed={showSetups}
            onClick={() => show(true)}
          >
            {t("setups")}
          </button>
        </div>
      </div>
      {showSetups ? (
        <Setups game={game} jump={jump} />
      ) : (
        <>
          <div className="utilHeading utilSection">
            <h3>{t("utilityReport")}</h3>
            <div className="segmented" role="group" aria-label={t("side")}>
              {[0, 2, 3].map((n) => (
                <button
                  key={n}
                  aria-pressed={side === n}
                  onClick={() => choose(n)}
                >
                  {n === 0 ? t("all") : n === 2 ? "T" : "CT"}
                </button>
              ))}
            </div>
          </div>
          <div className="matchComparison">
            <Names
              names={names.map(
                (name, i) => name + " · " + t("rounds") + " " + teamRounds[i],
              )}
            />
            <ComparisonRow
              label={t("utilityToEnemy")}
              values={sum("dealt")}
              direction={side ? "neutral" : "higher"}
            />
            <ComparisonRow
              label={t("utilityPerRound")}
              precision={1}
              values={sum("dealt", true)}
            />
            <ComparisonRow
              label={t("utilityFromEnemy")}
              direction="neutral"
              values={sum("taken")}
            />
            <ComparisonRow
              label={t("utilityFirst")}
              direction="neutral"
              values={sum("early")}
            />
            <ComparisonRow
              label={t("utilityAll")}
              direction="neutral"
              values={sum("throws")}
            />
            <ComparisonRow
              label={t("utilityFlashes")}
              precision="%"
              values={groups.map((g) => {
                const count = g.reduce((s, l) => s + l.flashes, 0);
                return count
                  ? g.reduce((s, l) => s + l.effective, 0) / count
                  : null;
              })}
              notes={groups.map((g, i) =>
                teamRounds[i]
                  ? g.reduce((s, l) => s + l.effective, 0) +
                    " / " +
                    g.reduce((s, l) => s + l.flashes, 0)
                  : undefined,
              )}
            />
            <ComparisonRow
              label={t("flashed")}
              direction={side ? "neutral" : "higher"}
              values={sum("enemy")}
            />
            <ComparisonRow
              label={t("utilityTeammates")}
              direction="neutral"
              values={sum("teamBlinds")}
            />
          </div>
          <div className="utilGuide">
            <b>
              {t("utilityAvg")} · {mean.toFixed(1)} HP {t("perRound")}
            </b>
            <details>
              <summary>{t("utilityHelp")}</summary>
              <p>{t("utilityScale")}</p>
              <p>{t("utilityDemoNote")}</p>
              <p>{t("utilityFlashNote")}</p>
              <p>{t("utilityTimeNote")}</p>
            </details>
          </div>
          {unknown > 0 && (
            <p>
              {t("utilityUnavailable")} · {unknown}
            </p>
          )}
          <p>{t("utilityHow")}</p>
          {groups.map((g, i) => (
            <section key={i} className="utilRoster">
              <h3>{names[i]}</h3>
              {!teamRounds[i] ? (
                <p>{t("rounds")} · 0</p>
              ) : (
                <>
                  <div
                    className="utilGrid demoLine utilHeaders"
                    aria-hidden="true"
                  >
                    <span>{t("player")}</span>
                    <span>{t("utilityTaken")}</span>
                    <span>{t("utilityHitRounds")}</span>
                    <span>{t("utilityDealt")}</span>
                    <span>{t("utilityThrows")}</span>
                    <span>{t("flashed")}</span>
                    <span>{t("utilityTeammates")}</span>
                  </div>
                  {g
                    .map((line, j) => ({ line, index: 5 * i + j }))
                    .sort((a, b) => b.line.taken - a.line.taken)
                    .map(({ line, index }) => (
                      <PlayerDetail
                        key={index}
                        {...{ line, game, index, mean, peak, jump }}
                      />
                    ))}
                </>
              )}
            </section>
          ))}
        </>
      )}
    </section>
  );
}
