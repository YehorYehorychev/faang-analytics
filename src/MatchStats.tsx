import { useState } from "react";
import { ExternalLink, ClipboardPaste, X } from "lucide-react";
import type { Board, Profile, Member } from "./model";
import { kd } from "./model";
import {
  levelInfo,
  teamPerformance,
  type DuelStats,
  parseScoreboard,
  signedPercent,
  type PerformanceBoard,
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
function PasteScores({
  room,
  players,
  save,
}: {
  room: string;
  players: Member[];
  save: (scores: PerformanceBoard | null) => void;
}) {
  const { t } = useUI();
  const [error, showError] = useState(false);
  return (
    <div className="pastePanel">
      <a href={room + "/scoreboard"} target="_blank" rel="noopener noreferrer">
        {t("faceitBoard")} <ExternalLink size={14} />
      </a>
      <p id="pasteGuide">{t("pasteGuide")}</p>
      <textarea
        aria-describedby="pasteGuide"
        aria-label={t("pasteBoard")}
        placeholder={t("pasteBoard")}
        rows={1}
        value=""
        onChange={() => {}}
        autoComplete="off"
        spellCheck={false}
        onPaste={(e) => {
          e.preventDefault();
          const scores = parseScoreboard(
            e.clipboardData.getData("text/plain"),
            players,
          );
          if (scores) save(scores);
          else showError(true);
        }}
      />
      {error && <p role="alert">{t("pasteError")}</p>}
    </div>
  );
}

export function Teams({
  teams,
  id,
  room,
  pasted,
  save,
  canPaste,
}: {
  teams: Board["teams"];
  id: string;
  room: string;
  pasted: boolean;
  save: (board: PerformanceBoard | null) => void;
  canPaste: boolean;
}) {
  const { t } = useUI();
  const [detail, setDetail] = useState(false);
  const [adding, setAdding] = useState(false);
  const players = teams.flatMap((team) => team.players);
  const missing = players.some((p) => p.rating == null || p.swing == null);
  const hasPlayer = players.some((p) => p.id === id);
  const change = (next: PerformanceBoard | null) => {
    setAdding(false);
    save(next);
  };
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
        {canPaste &&
          (pasted ? (
            <button className="scoreAction" onClick={() => change(null)}>
              <X size={15} />
              {t("pastedScores")}
            </button>
          ) : missing ? (
            <button
              className="scoreAction"
              aria-expanded={adding}
              onClick={() => setAdding(!adding)}
            >
              <ClipboardPaste size={15} />
              {t("addScores")}
            </button>
          ) : (
            <a
              className="scoreAction"
              href={room + "/scoreboard"}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("faceitBoard")} <ExternalLink size={14} />
            </a>
          ))}
      </div>
      {adding && <PasteScores room={room} players={players} save={change} />}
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
                      <th scope="col">Rating</th>
                      <th scope="col">Swing</th>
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
                          <Rating v={p.rating} />
                        </td>
                        <td>
                          <Swing v={p.swing} />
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
