import { useState } from "react";
import { ExternalLink } from "lucide-react";
import type { Board, Profile } from "./model";
import { kd } from "./model";
import {
  levelInfo,
  teamPerformance,
  type DuelStats,
  duelResult,
  signedPercent,
} from "./performance";
import { useUI } from "./ui";
import { LevelBadge } from "./LevelBadge";
import { MatchComparison } from "./MatchComparison";
import { KdaLine } from "./StatHint";

export function Level({ player }: { player: Profile }) {
  const { t } = useUI();
  const { level, elo, region } = player;
  const badge = levelInfo(level, elo);
  return (
    <div className="profileRank">
      {badge ? (
        <LevelBadge level={badge.level} />
      ) : (
        <img
          width="36"
          height="36"
          alt=""
          src="/icons/faceit/0.svg"
          className="levelBadge"
        />
      )}
      <b>
        {badge
          ? elo
            ? elo + " Elo"
            : t("level") + " " + badge.level
          : t("noRank")}
      </b>
      {region && <> · {region}</>}
      {badge?.remaining && level && (
        <small>
          {badge.remaining} {t("nextLevel")} {level + 1}
        </small>
      )}
    </div>
  );
}
export function Rating({ v }: { v?: number | null }) {
  const { t } = useUI();
  return (
    <span
      title={v == null ? t("ratingHelp") : "FACEIT Rating"}
      className={
        "grade " +
        (v == null
          ? "absent"
          : v >= 1.8
            ? "gold"
            : v >= 1.3
              ? "green"
              : v >= 0.9
                ? "white"
                : "red")
      }
    >
      {v == null ? "N/A" : v.toFixed(2)}
    </span>
  );
}
export function Swing({ v }: { v?: number | null }) {
  const { t } = useUI();
  const shown = signedPercent(v);
  return (
    <span
      className={
        "swing " +
        (shown.startsWith("+")
          ? "positive"
          : shown.startsWith("−")
            ? "negative"
            : "")
      }
      title={v == null ? t("swingHelp") : "Round Swing"}
    >
      {shown}
    </span>
  );
}
const fixed = (n: number | null, d: number) =>
  n == null ? "N/A" : n.toFixed(d);

export function DuelNumber({
  descriptive,
  won,
  attempts,
}: {
  descriptive?: boolean;
  won?: number | null;
  attempts?: number | null;
}) {
  const { t } = useUI();
  const result = duelResult(won, attempts);
  if (!result) return <>N/A</>;
  if (!attempts) return <span className="noTry">{t("noAttempts")}</span>;
  return (
    <span className="duelNumber">
      <span className="statLabel">{t("wonAttempts")} </span>
      <b>
        {descriptive
          ? [won, t("fractionWord"), attempts].join(" ")
          : result.count}
      </b>
      <small>{result.rate}</small>
    </span>
  );
}
function DuelCells({ p }: { p: DuelStats }) {
  const { t } = useUI();
  return (
    <>
      <td data-label={t("openingShort")}>
        <DuelNumber won={p.entries} attempts={p.attempts} />
      </td>
      <td data-label="1v1">
        <DuelNumber won={p.won1v1} attempts={p.played1v1} />
      </td>
      <td data-label="1v2">
        <DuelNumber won={p.won1v2} attempts={p.played1v2} />
      </td>
      <td data-label={t("flashes")}>{p.flashes ?? "N/A"}</td>
      <td data-label={t("blindShort")}>{p.flashed ?? "N/A"}</td>
      <td data-label={t("utility")}>{p.utility ?? "N/A"}</td>
    </>
  );
}
export function Teams({
  teams,
  id,
  room,
}: {
  teams: Board["teams"];
  id: string;
  room: string;
}) {
  const { t } = useUI();
  const [detail, setDetail] = useState(false);
  const players = teams.flatMap((team) => team.players);
  const ratings = players.some((p) => p.rating != null);
  const swings = players.some((p) => p.swing != null);
  const hasPlayer = players.some((p) => p.id === id);
  const names = teams.map((team, i) =>
    hasPlayer
      ? t(team.players.some((p) => p.id === id) ? "mine" : "enemy")
      : t("team") + " " + (i + 1),
  );
  return (
    <>
      <div className="statsTools">
        <div className="segmented">
          <button aria-pressed={!detail} onClick={() => setDetail(false)}>
            {t("basicTab")}
          </button>
          <button aria-pressed={detail} onClick={() => setDetail(true)}>
            {t("detailTab")}
          </button>
        </div>
        <a
          className="scoreAction"
          href={room + "/scoreboard"}
          target="_blank"
          rel="noopener noreferrer"
        >
          FACEIT Rating · Swing <ExternalLink size={14} />
        </a>
      </div>
      {detail ? (
        <p className="duelHint">{t("duelHelp")}</p>
      ) : (
        !ratings && <p className="duelHint">{t("noRating")}</p>
      )}
      <MatchComparison teams={teams} id={id} detail={detail} names={names} />
      {teams.map((team, i) => {
        const own = team.players.some((p) => p.id === id);
        const name = names[i];
        return (
          <section
            className={"roster " + (own ? "homeSide" : "awaySide")}
            key={i}
          >
            <h3>
              {name}
              <b>{team.score ?? "N/A"}</b>
            </h3>
            <table
              aria-label={name}
              className={detail ? "detailTable" : "gameTable"}
              data-extras={
                Number(!detail && swings) + Number(!detail && ratings)
              }
            >
              <thead>
                <tr>
                  <th scope="col">{t("player")}</th>
                  {detail ? (
                    <>
                      <th scope="col">{t("openingShort")}</th>
                      <th scope="col">1v1</th>
                      <th scope="col">1v2</th>
                      <th scope="col">{t("flashes")}</th>
                      <th scope="col">{t("blindShort")}</th>
                      <th scope="col">{t("utility")}</th>
                    </>
                  ) : (
                    <>
                      <th scope="col">K / D / A</th>
                      <th scope="col">K/D</th>
                      <th scope="col">ADR</th>
                      <th scope="col">HS</th>
                      {swings && <th scope="col">Swing</th>}
                      {ratings && <th scope="col">FACEIT Rating</th>}
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {team.players.map((p) => (
                  <tr key={p.id} className={p.id === id ? "me" : ""}>
                    <th scope="row" title={p.name}>
                      {p.id === id && (
                        <span className="selfTag">{t("yourself")}</span>
                      )}{" "}
                      {p.name}
                    </th>
                    {detail ? (
                      <DuelCells p={p} />
                    ) : (
                      <>
                        <td>
                          <KdaLine row={p} />
                        </td>
                        <td data-stat="K/D">{fixed(kd(p), 2)}</td>
                        <td data-stat="ADR">{fixed(p.adr, 1)}</td>
                        <td data-stat="HS">
                          {p.hs === null ? "N/A" : fixed(p.hs, 0) + "%"}
                        </td>
                        {swings && (
                          <td>
                            <Swing v={p.swing} />
                          </td>
                        )}
                        {ratings && (
                          <td>
                            <Rating v={p.rating} />
                          </td>
                        )}
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
              {detail && team.players.length === 5 && (
                <tfoot>
                  <tr>
                    <th scope="row">{t("teamTotal")}</th>
                    <DuelCells p={teamPerformance(team.players)} />
                  </tr>
                </tfoot>
              )}
            </table>
          </section>
        );
      })}
    </>
  );
}
