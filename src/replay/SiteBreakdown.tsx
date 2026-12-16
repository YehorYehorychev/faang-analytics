import { useMemo } from "react";
import { ChevronDown, Play, MapPinned, CircleHelp } from "lucide-react";
import { useUI } from "../ui";
import type { Visit } from "./heat";
import type { Replay } from "./types";
import { siteReport, sites, siteRounds, type SiteEvent } from "./siteReport";

type Props = { game: Replay; jump: (v: Visit) => void };
export function elapsed(time: number) {
  return (
    Math.floor(time / 60) + ":" + String(Math.floor(time % 60)).padStart(2, "0")
  );
}
export function RoundLinks({
  events,
  jump,
  game,
}: Props & { events: SiteEvent[] }) {
  const { t } = useUI();
  return (
    <div className="setupLinks">
      {events.map((e) => (
        <button
          type="button"
          key={e.round}
          data-round={e.round}
          onClick={() =>
            jump({ ...e, player: e.player ?? -1, level: "all", lead: 3 })
          }
        >
          <Play aria-hidden size={14} />
          {t("utilityRound")} {e.round + 1}
          {e.player != null && <b>{game.names[e.player]}</b>}
          <span>{elapsed(e.t)}</span>
        </button>
      ))}
    </div>
  );
}
type Control = { preview: (r: number) => void };
type Report = ReturnType<typeof siteReport>;
function AttackCard({
  game,
  jump,
  preview,
  report,
  squad,
}: Props & Control & { report: Report; squad: number }) {
  const { t } = useUI();
  const { rounds, plantCount, located, unknown, supported, data } = report;
  const a = located ? Math.round((100 * data.A.plants.length) / located) : 0;
  function moment(v: SiteEvent, label: string) {
    const name = v.player != null ? game.names[v.player] : "";
    return (
      <button
        className="siteJump"
        data-round={v.round}
        onClick={() =>
          jump({ ...v, player: v.player ?? -1, level: "all", lead: 3 })
        }
      >
        <Play size={14} aria-hidden />
        {label} {elapsed(v.t)}
        {name && <b>{name}</b>}
      </button>
    );
  }
  return (
    <section className="attackCard" data-squad={squad}>
      <div className="attackHeading">
        <h4>{t(squad ? "enemy" : "mine")}</h4>
        {rounds > 0 && (
          <span>
            {t("siteRounds")}{" "}
            <b>
              {plantCount} {t("setupOf")} {rounds}
            </b>
          </span>
        )}
      </div>
      {!rounds ? (
        <p>{t("siteNone")}</p>
      ) : (
        <>
          <div className="plantShare" aria-hidden="true">
            {located > 0 && (
              <>
                <i data-site="A" style={{ width: a + "%" }} />
                <i data-site="B" style={{ width: 100 - a + "%" }} />
              </>
            )}
          </div>
          <div className="siteGrid siteHeaders" aria-hidden="true">
            <span>{t("siteLabel")}</span>
            <span>{t("siteEntries")}</span>
            <span>{t("sitePlants")}</span>
            <span>{t("siteWins")}</span>
          </div>
          {sites.map((site) => {
            const line = data[site],
              plants = line.plants.length,
              wins = line.plants.filter((e) => e.won).length;
            const share = site === "A" ? a : 100 - a;
            const rows = siteRounds(line);
            const entries = supported.has(site)
              ? line.entries.length
              : t("siteNoData");
            const winText = plants
              ? wins + " " + t("setupOf") + " " + plants
              : "–";
            const contents = (
              <>
                <span className="siteLetter">
                  <span className="setupSR">
                    {t(squad ? "enemy" : "mine")}, {t("siteLabel")}{" "}
                  </span>
                  {site}
                </span>
                <span>
                  <span className="setupSR">{t("siteEntries")} </span>
                  {entries}
                </span>
                <span>
                  <span className="setupSR">{t("sitePlants")} </span>
                  {plants} {located > 0 && <small>{share}%</small>}
                </span>
                <span>
                  <span className="setupSR">{t("siteWins")} </span>
                  {winText}
                </span>
                {rows.length > 0 && <ChevronDown size={17} aria-hidden />}
              </>
            );
            if (!rows.length)
              return (
                <div
                  key={site}
                  data-site={site}
                  className="siteGrid siteEmpty"
                  role="group"
                >
                  {contents}
                </div>
              );
            return (
              <details className="siteEvents" key={site} data-site={site}>
                <summary className="siteGrid">{contents}</summary>
                <div className="siteMoments">
                  {rows.map(({ round, won, entry, plant }) => (
                    <div key={round} className="siteTrip">
                      <div>
                        <button
                          type="button"
                          className="pickOpening"
                          data-round={round}
                          onClick={() => preview(round)}
                        >
                          <MapPinned size={16} aria-hidden />
                          {t("utilityRound")} {round + 1} · {t("siteMap")}
                        </button>
                        <span data-winner={won ? 2 : 3}>
                          {t(won ? "siteTWon" : "siteCTWon")}
                        </span>
                      </div>
                      <div>
                        {entry && moment(entry, t("siteEntry"))}
                        {plant && moment(plant, t("sitePlant"))}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            );
          })}
          {unknown.length > 0 && (
            <details className="setupMore">
              <summary>
                {t("siteUnknown")} · {unknown.length}
              </summary>
              <RoundLinks events={unknown} game={game} jump={jump} />
            </details>
          )}
        </>
      )}
    </section>
  );
}
export function SiteBreakdown({ game, jump, preview }: Props & Control) {
  const { t } = useUI();
  const reports = useMemo(
    () => [siteReport(game, 0), siteReport(game, 1)],
    [game],
  );
  if (!reports.some((r) => r.applicable)) return null;
  return (
    <section className="siteBreakdown">
      <div className="siteHeading">
        <h3>{t("siteHeading")}</h3>
        <details className="siteGuide">
          <summary>
            <CircleHelp aria-hidden size={17} />
            {t("utilityHelp")}
          </summary>
          <p>{t("siteRule")}</p>
          <p>{t("siteHelp")}</p>
        </details>
      </div>
      <div className="siteBoard">
        {reports.map((report, squad) => (
          <AttackCard key={squad} {...{ game, jump, preview, report, squad }} />
        ))}
      </div>
    </section>
  );
}
