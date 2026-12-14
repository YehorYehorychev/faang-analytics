import { useState } from "react";
import { ExternalLink } from "lucide-react";
import type { Board, Profile } from "./model";
import { kd } from "./model";
import {
  levelInfo,
  teamPerformance,
  type DuelStats,
  diff,
  signedPercent,
} from "./performance";
import { useUI } from "./ui";

export function Level({ player }: { player: Profile }) {
  const { t } = useUI();
  const { level, elo, region } = player;
  const badge = levelInfo(level, elo);
  const label = t("level") + " " + level;
  return (
    <div className="profileRank">
      {badge && level && (
        <svg
          viewBox="0 0 36 36"
          width="31"
          height="31"
          role="img"
          aria-label={label}
          style={{ color: badge.color }}
        >
          <title>{label}</title>
          <circle cx="18" cy="18" r="16.6" fill="#07090e" />
          <circle
            cx="18"
            cy="18"
            r="14.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            pathLength="100"
            strokeDasharray="94 6"
            strokeLinecap="round"
            transform="rotate(-76 18 18)"
          />
          <text
            x="18"
            y="23.5"
            fill="currentColor"
            fontSize={level === 10 ? 14 : 16}
            fontWeight="820"
            textAnchor="middle"
          >
            {level}
          </text>
        </svg>
      )}
      <b>{elo ?? "—"} Elo</b>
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
      {v == null ? "—" : v.toFixed(2)}
    </span>
  );
}
export function Difference({
  kills,
  deaths,
}: {
  kills: number | null;
  deaths: number | null;
}) {
  const value = diff(kills, deaths);
  return (
    <span
      className={
        "swing " +
        (value.startsWith("+")
          ? "positive"
          : value.startsWith("−")
            ? "negative"
            : "")
      }
    >
      {value}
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
const count = (a?: number | null, b?: number | null) =>
  a == null || b == null ? "—" : a + " / " + b;
const fixed = (n: number | null, d: number) => (n == null ? "—" : n.toFixed(d));

function DuelCells({ p }: { p: DuelStats }) {
  return (
    <>
      <td>{count(p.entries, p.attempts)}</td>
      <td>{count(p.won1v1, p.played1v1)}</td>
      <td>{count(p.won1v2, p.played1v2)}</td>
      <td>{p.utility ?? "—"}</td>
      <td>{p.flashed ?? "—"}</td>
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
  const rounds =
    teams.length === 2 && teams.every((t) => t.score != null)
      ? teams[0].score! + teams[1].score!
      : 0;
  const hasPlayer = players.some((p) => p.id === id);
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
          Rating · Swing <ExternalLink size={14} />
        </a>
      </div>
      {detail && <p className="duelHint">{t("duelHelp")}</p>}
      {teams.map((team, i) => {
        const own = team.players.some((p) => p.id === id);
        const name = hasPlayer
          ? t(own ? "mine" : "enemy")
          : t("team") + " " + (i + 1);
        return (
          <section
            className={"roster " + (own ? "homeSide" : "awaySide")}
            key={i}
          >
            <h3>
              {name}
              <b>{team.score ?? "—"}</b>
            </h3>
            <table
              aria-label={name}
              className={detail ? "detailTable" : "gameTable"}
            >
              <thead>
                <tr>
                  <th scope="col">{t("player")}</th>
                  {detail ? (
                    <>
                      <th scope="col">{t("openingShort")}</th>
                      <th scope="col">1v1</th>
                      <th scope="col">1v2</th>
                      <th scope="col">{t("utilityShort")}</th>
                      <th scope="col">{t("blindShort")}</th>
                    </>
                  ) : (
                    <>
                      <th scope="col">K / D / A</th>
                      <th scope="col">K/D</th>
                      <th scope="col">ADR</th>
                      <th scope="col">HS</th>
                      <th scope="col">{ratings ? "Rating" : "K/R"}</th>
                      <th scope="col">{swings ? "Swing" : "K−D"}</th>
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
                          {[p.kills, p.deaths, p.assists]
                            .map((x) => x ?? "–")
                            .join(" / ")}
                        </td>
                        <td data-stat="K/D">{fixed(kd(p), 2)}</td>
                        <td data-stat="ADR">{fixed(p.adr, 1)}</td>
                        <td data-stat="HS">
                          {p.hs === null ? "—" : fixed(p.hs, 0) + "%"}
                        </td>
                        <td>
                          {ratings ? (
                            <Rating v={p.rating} />
                          ) : p.kills != null && (p.rounds || rounds) ? (
                            fixed(p.kills / (p.rounds || rounds), 2)
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          {swings ? (
                            <Swing v={p.swing} />
                          ) : (
                            <Difference kills={p.kills} deaths={p.deaths} />
                          )}
                        </td>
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
