import { useMemo, useState } from "react";
import {
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  Check,
  X,
} from "lucide-react";
import { Dialog, useUI } from "./ui";
import { ComparisonRow, EdgeValue } from "./Comparison";
import { comparePair } from "./compare";
import type { Match } from "./model";
import type { Visit } from "./replay/heat";
import type { Replay } from "./replay/types";
import {
  conversions,
  mapMetrics,
  situations,
  mapTrend,
  type Situation,
  type Occurrence,
} from "./replay/conversion";
import "./round-report.css";

function useLabels() {
  const { t, lang } = useUI();
  const l = (en: string, ru: string, uk: string) =>
    lang === "ru" ? ru : lang === "uk" ? uk : en;
  const labels: Record<Situation, string> = {
    lead: "5v4",
    behind: "4v5",
    double: "5v3",
    post: l(
      "After planting · T",
      "После установки · T",
      "Після встановлення · T",
    ),
    retake: l("Retakes · CT", "Ретейки · CT", "Ретейки · CT"),
    ct: l("CT rounds", "Раунды за CT", "Раунди за CT"),
    t: l("T rounds", "Раунды за T", "Раунди за T"),
    plantA: l(
      "After plant A · T",
      "После установки A · T",
      "Після встановлення A · T",
    ),
    plantB: l(
      "After plant B · T",
      "После установки B · T",
      "Після встановлення B · T",
    ),
    defendA: l("Retake A · CT", "Ретейк A · CT", "Ретейк A · CT"),
    defendB: l("Retake B · CT", "Ретейк B · CT", "Ретейк B · CT"),
    pistol: l("Pistols", "Пистолетные", "Пістолетні"),
    eco: l("Eco", "Эко", "Еко"),
    anti: l(
      "Full buy vs eco",
      "Полный закуп против эко",
      "Повна закупівля проти еко",
    ),
    full: l(
      "Full buys on both sides",
      "Полный закуп обеих команд",
      "Повна закупівля обох команд",
    ),
  };
  return { t, lang, l, labels };
}
const wins = (list: Occurrence[]) => list.filter((r) => r.won).length;
const rate = (list: Occurrence[]) =>
  list.length ? wins(list) / list.length : null;
type Jump = (source: number, visit: Visit) => void;

export function RoundReport({
  games,
  jump,
  fromMap = false,
}: {
  games: Replay[];
  jump: Jump;
  fromMap?: boolean;
}) {
  const { l, t, labels } = useLabels();
  const [first, second] = games;
  const { results, unknownSites, partialStarts, missingGear } = useMemo(
    () => situations(second ? [first, second] : [first]),
    [first, second],
  );
  const [expanded, setExpanded] = useState<Situation | null>(null);
  const [opened, setOpened] = useState<"conversion" | "map" | null>(
    fromMap ? "map" : null,
  );
  const names = [t("mine"), t("enemy")];
  const both = games.length > 1;
  function row(key: Situation) {
    const pair = results[key];
    const empty = pair.every((v) => !v.length);
    const readings = comparePair(pair.map(rate), "%");
    const selected = expanded === key;
    function value(i: number) {
      const r = readings[i],
        n = pair[i].length;
      return (
        <span className="roundRate">
          <span className="srRound">{names[i]} </span>
          {n ? (
            <>
              <EdgeValue edge={r.edge}>{r.text}</EdgeValue>
              <small>
                {wins(pair[i])}/{n}
              </small>
            </>
          ) : (
            <span className="noSample">N/A</span>
          )}
        </span>
      );
    }
    return (
      <div key={key} className="roundCase">
        <button
          type="button"
          className="caseToggle"
          data-case={key}
          aria-expanded={selected}
          disabled={empty}
          onClick={() => setExpanded(selected ? null : key)}
        >
          {value(0)}
          <span className="caseName">
            {labels[key]}
            {!empty && <ChevronDown size={14} aria-hidden />}
          </span>
          {value(1)}
        </button>
        {selected && (
          <div className="caseRounds">
            {pair.map(
              (attempts, i) =>
                attempts.length > 0 && (
                  <div key={i}>
                    <strong>{names[i]}</strong>
                    {attempts.map((v) => {
                      const prefix = both ? "#" + (v.source + 1) + " · " : "";
                      const chip = prefix + "R" + (v.round + 1);
                      const title =
                        t("oneRound") +
                        " " +
                        (v.round + 1) +
                        " · " +
                        (v.side === 3 ? "CT" : "T") +
                        " · " +
                        t(v.won ? "win" : "loss");
                      return (
                        <button
                          type="button"
                          key={v.source + "-" + v.round}
                          aria-label={chip + " · " + title}
                          title={prefix + title}
                          data-won={v.won}
                          onClick={() =>
                            jump(v.source, {
                              round: v.round,
                              t: v.t,
                              lead: 3,
                              player: -1,
                              level: "all",
                              won: i === 0 ? v.won : !v.won,
                            })
                          }
                        >
                          {v.won ? (
                            <Check size={14} aria-hidden />
                          ) : (
                            <X size={14} aria-hidden />
                          )}
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                ),
            )}
          </div>
        )}
      </div>
    );
  }
  function group(map: boolean) {
    const mode = map ? "map" : "conversion";
    const active = opened === mode;
    const highlight = map
      ? (["ct", "t"] as const)
      : (["lead", "behind"] as const);
    return (
      <section className="roundGroup" key={mode}>
        <button
          type="button"
          className="groupToggle"
          data-report={mode}
          aria-expanded={active}
          onClick={() => {
            setOpened(active ? null : mode);
            setExpanded(null);
          }}
        >
          <strong>{map ? t("mapReport") : t("conversionReport")}</strong>
          <span>
            {highlight.map((k) => {
              const list = results[k][0];
              return (
                <span key={k}>
                  {k === "ct" ? "CT" : k === "t" ? "T" : labels[k]}{" "}
                  <b>
                    {list.length ? Math.round(rate(list)! * 100) + "%" : "N/A"}
                  </b>
                </span>
              );
            })}
          </span>
          <ChevronDown size={17} aria-hidden />
        </button>
        {active && (
          <div className="roundBody">
            <p>
              {l(
                "Wins / rounds · Pick a row, then a round to replay",
                "Победы / раунды · Выбери строку и нажми на раунд для просмотра",
                "Перемоги / раунди · Вибери рядок і натисни на раунд для перегляду",
              )}
            </p>
            <div className="roundTeams">
              <b>{names[0]}</b>
              <b>{names[1]}</b>
            </div>
            {(map ? mapMetrics : conversions).map(row)}
            <details className="roundMethod">
              <summary>
                {l("How we count", "Как считаем", "Як рахуємо")}
              </summary>
              <p>
                {map
                  ? l(
                      "Pistols open each regulation half. Eco means starting gear worth up to $5,000 per team, full buy at least $20,000. Pistols are counted separately. A/B counts only confirmed plants",
                      "Пистолетные открывают каждую половину основного времени. Эко и полный закуп считаем отдельно от них по стоимости снаряжения команды на старте. Эко до $5 000 включительно, полный закуп от $20 000. Для A/B учитываем только подтверждённые установки",
                      "Пістолетні відкривають кожну половину основного часу. Еко й повну закупівлю рахуємо окремо за вартістю спорядження команди на старті. Еко до $5 000 включно, повна закупівля від $20 000. Для A/B враховуємо лише підтверджені встановлення",
                    )
                  : l(
                      "A round counts once per situation reached. Simultaneous eliminations count together. A retake win is a CT round win after a plant. Each column follows that team through side swaps",
                      "Раунд засчитываем один раз в каждой возникшей ситуации. Одновременные смерти считаем вместе. Ретейк засчитываем как выигранный при победе CT после установки. Колонки следуют за командами при смене сторон",
                      "Раунд враховуємо один раз у кожній ситуації. Одночасні смерті рахуємо разом. Виграний ретейк означає перемогу CT після встановлення. Колонки враховують зміну сторін",
                    )}
              </p>
              <p>
                {l(
                  "N/A means no comparable rounds. Check counts before judging small samples",
                  "N/A означает отсутствие подходящих раундов. Учитывай размер выборки",
                  "N/A означає відсутність відповідних раундів. Зважай на розмір вибірки",
                )}
              </p>
              {map && unknownSites > 0 && (
                <p>
                  {l("Unknown site", "Точка неизвестна", "Точка невідома")} ·{" "}
                  {unknownSites}
                </p>
              )}
              {map && missingGear > 0 && (
                <p>
                  {l(
                    "Incomplete equipment",
                    "Неполные данные о закупке",
                    "Неповні дані про закупівлю",
                  )}{" "}
                  · {missingGear}
                </p>
              )}
              {!map && partialStarts > 0 && (
                <p>
                  {l(
                    "Unconfirmed 5v5 starts",
                    "Не подтверждён старт 5v5",
                    "Не підтверджено старт 5v5",
                  )}{" "}
                  · {partialStarts}
                </p>
              )}
            </details>
          </div>
        )}
      </section>
    );
  }
  return (
    <div className="roundReport">
      {group(fromMap)}
      {group(!fromMap)}
    </div>
  );
}

export function MapCardReport({
  name,
  list,
  cache,
  open,
}: {
  name: string;
  list: Match[];
  cache: Map<string, Replay>;
  open: (m: Match, v?: Visit) => void;
}) {
  const { t, l, lang } = useLabels();
  const [show, toggle] = useState(false);
  const demos = list.filter((m) => cache.has(m.id));
  const { recent, windows, count } = mapTrend(list);
  const day = (m: Match) =>
    new Date(m.time * 1000).toLocaleDateString(lang, {
      day: "numeric",
      month: "short",
    });
  const launch = (m: Match, v?: Visit) => {
    toggle(false);
    open(m, v);
  };
  return (
    <>
      <button
        type="button"
        className="openMapReport"
        onClick={() => toggle(true)}
        aria-label={t("mapReport") + " · " + name}
      >
        <ChartNoAxesCombined size={17} aria-hidden />
        {t("mapReport")}
        <ChevronRight size={16} aria-hidden />
      </button>
      {show && (
        <Dialog
          title={name + " · " + t("mapReport")}
          close={() => toggle(false)}
          wide
        >
          <div
            className="mapReportBody"
            role="region"
            tabIndex={0}
            aria-label={name}
          >
            <h3>
              FACEIT ·{" "}
              {l(
                "Latest results",
                "Последние результаты",
                "Останні результати",
              )}
            </h3>
            <div className="recentMap">
              {[...recent].reverse().map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-won={m.win}
                  onClick={() => launch(m)}
                  aria-label={
                    day(m) +
                    " · " +
                    t(m.win ? "win" : "loss") +
                    " · " +
                    (m.score?.join(" : ") ?? "")
                  }
                >
                  {m.win ? (
                    <Check size={15} aria-hidden />
                  ) : (
                    <X size={15} aria-hidden />
                  )}
                  {m.score?.join(":") ?? day(m)}
                </button>
              ))}
            </div>
            {windows.length === 2 ? (
              <div className="mapTrend">
                <div className="roundTeams">
                  <b>
                    {l("Previous", "Предыдущие", "Попередні")} {count}
                  </b>
                  <b>
                    {l("Latest", "Последние", "Останні")} {count}
                  </b>
                </div>
                <ComparisonRow
                  label={t("rate")}
                  values={windows.map((s) =>
                    s.winrate === null ? null : s.winrate / 100,
                  )}
                  precision="%"
                />
                <ComparisonRow
                  label="ADR"
                  values={windows.map((s) => s.adr)}
                  precision={1}
                />
                <ComparisonRow
                  label="K/D"
                  values={windows.map((s) => s.kd)}
                  precision={2}
                />
              </div>
            ) : (
              <p>
                {l(
                  "Trends need 6 finished matches on this map",
                  "Для динамики нужно 6 завершённых матчей на этой карте",
                  "Для динаміки потрібно 6 завершених матчів на цій мапі",
                )}
              </p>
            )}
            <h3>
              {l("Loaded demos", "Загруженные демки", "Завантажені демки")} ·{" "}
              {demos.length}
            </h3>
            {demos.length ? (
              <>
                <p>
                  {l(
                    "Only these demos contribute to the round stats",
                    "Статистика раундов рассчитана только по этим демкам",
                    "Статистика раундів лише за цими демками",
                  )}
                </p>
                <div className="mapSources">
                  {demos.map((m, i) => (
                    <button
                      key={m.id}
                      onClick={() =>
                        launch(m, { round: 0, t: 0, player: -1, won: !!m.win })
                      }
                    >
                      #{i + 1} · {day(m)} · {m.score?.join(":")}{" "}
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
                <RoundReport
                  fromMap
                  games={demos.map((m) => cache.get(m.id)!)}
                  jump={(i, v) => launch(demos[i], v)}
                />
              </>
            ) : (
              <p>
                {l(
                  "Select a score above and open a demo for CT/T, site, economy and round conversion stats. The two most recent demos stay in this tab",
                  "Выбери счёт выше и открой демку для разбора сторон, точек, экономики и реализации раундов. Во вкладке хранятся две последние демки",
                  "Вибери рахунок вище й відкрий демку для розбору сторін, точок, економіки та реалізації раундів. Вкладка зберігає дві останні демки",
                )}
              </p>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
