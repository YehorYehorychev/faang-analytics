import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, FileVideo, X } from "lucide-react";
import { message, type Key } from "./i18n";
import type { Detail, Match } from "./model";
import { entrySeconds, tradeSeconds } from "./replay/duels";
import {
  summarizeInsights,
  type Area,
  type MatchInsights,
} from "./replay/insights";
import { nameOf } from "./replay/map";
import { DemoError, readDemo } from "./replay/readDemo";
import { request, useUI } from "./ui";
import "./insights.css";

type Props = {
  active: boolean;
  playerId: string;
  recent: Match[];
  records: Map<string, MatchInsights>;
  save: (id: string, stats: MatchInsights) => void;
  clear: (id: string) => void;
  open: (match: Match) => void;
};

function useBatch({ playerId, recent, records, save }: Props) {
  const task = useRef<AbortController | null>(null);
  const [progress, report] = useState<string>();
  const [issues, setIssues] = useState(new Map<string, Key>());
  const [skipped, setSkipped] = useState({ unmatched: 0, duplicates: 0 });
  useEffect(() => () => task.current?.abort(), []);

  async function start(files: File[]) {
    if (!files.length || task.current) return;
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    // A filename only selects a candidate. The parser still checks the
    // roster, map and final score against a fresh board for this profile.
    const queue = new Map<string, File>();
    let unmatched = 0,
      duplicates = 0;
    for (const file of files) {
      const name = file.name.toLowerCase();
      const row = recent.find((m) => name.startsWith(m.id.toLowerCase()));
      if (!row) unmatched++;
      else if (records.has(row.id) || queue.has(row.id)) duplicates++;
      else queue.set(row.id, file);
    }
    setSkipped({ unmatched, duplicates });
    setIssues(new Map());
    let index = 0;
    for (const [match, file] of queue) {
      const label = ++index + " / " + queue.size;
      report(label);
      try {
        const detail = await request<Detail>(
          { type: "board", playerId, match },
          signal,
        );
        if (signal.aborted) return;
        if (detail.review?.playerId !== playerId)
          throw new DemoError("reviewUnavailable");
        const data = await readDemo(
          file,
          detail.review,
          signal,
          (n) => report(label + " · " + n + "%"),
          "summary",
        );
        if (signal.aborted) return;
        if ("summary" in data) save(match, data.summary);
      } catch (e) {
        if (signal.aborted) return;
        const key = e instanceof DemoError ? e.key : message(e);
        setIssues((prev) =>
          new Map(prev).set(match, key === "notFound" ? "missing" : key),
        );
        if (key === "limit" || key === "denied" || key === "setup") break;
      }
    }
    task.current = null;
    report(undefined);
  }
  function cancel() {
    task.current?.abort();
    task.current = null;
    report(undefined);
  }
  return { progress, start, cancel, issues, skipped };
}

function Rate({
  metric,
  hits,
  total,
}: {
  metric: "entryDeaths" | "tradedDeaths";
  hits: number;
  total: number;
}) {
  const { lang, t } = useUI();
  const value = total ? hits / total : null;
  return (
    <article className={"surface insightRate " + metric}>
      <h3>
        {t(metric)}
        <span>
          ≤ {metric === "entryDeaths" ? entrySeconds : tradeSeconds}{" "}
          {t("secondUnit")}
        </span>
      </h3>
      <div>
        <strong>
          {value === null
            ? "—"
            : value.toLocaleString(lang, {
                style: "percent",
                maximumFractionDigits: 1,
              })}
        </strong>
        {total > 0 && (
          <span>
            {hits} / {total}
          </span>
        )}
      </div>
      <div className="rateTrack" aria-hidden="true">
        <div style={{ width: (value ?? 0) * 100 + "%" }} />
      </div>
      <p>{t(`${metric}Info`)}</p>
    </article>
  );
}

function Position({ area }: { area?: Area }) {
  const { lang } = useUI();
  if (!area) return <>—</>;
  const delta = area.kills - area.deaths;
  return (
    <div className="bestArea">
      <b>{nameOf(area.name)}</b>
      <span
        className={
          "swing " + (delta > 0 ? "positive" : delta < 0 ? "negative" : "")
        }
      >
        {delta.toLocaleString(lang, { signDisplay: "exceptZero" })}
      </span>
      <small>
        {area.kills} K · {area.deaths} D
      </small>
    </div>
  );
}

export function PlayerInsights(props: Props) {
  const { active, recent, records } = props;
  const { t } = useUI();
  const input = useRef<HTMLInputElement>(null);
  const batch = useBatch(props);
  const stats = useMemo(
    () => summarizeInsights(recent, records),
    [recent, records],
  );
  const progress = batch.progress && (
    <button className="subBtn" onClick={batch.cancel}>
      {t("reading")} {batch.progress} · {t("cancel")}
    </button>
  );
  if (!active) return progress && <div className="toolbar">{progress}</div>;
  if (!recent.length) return <div className="empty">{t("empty")}</div>;

  return (
    <section className="playerInsights" aria-labelledby="insightTitle">
      <header>
        <div>
          <h2 id="insightTitle">{t("insights")}</h2>
          <p role="status">
            {t("analyzed")}{" "}
            <b>
              {stats.analyzed} / {recent.length}
            </b>
          </p>
        </div>
        <input
          hidden
          multiple
          type="file"
          ref={input}
          accept=".dem,.zst,.gz,.zip"
          onChange={(e) => {
            void batch.start(Array.from(e.currentTarget.files ?? []));
            e.currentTarget.value = "";
          }}
        />
        {progress || (
          <button className="primary" onClick={() => input.current?.click()}>
            <FileVideo size={18} />
            {t("openDemos")}
          </button>
        )}
      </header>
      <p>{t("insightsInfo")}</p>
      {(batch.skipped.unmatched > 0 || batch.skipped.duplicates > 0) && (
        <p className="notice" role="status">
          {t("unmatchedDemos")} · {batch.skipped.unmatched} / {t("duplicates")}{" "}
          · {batch.skipped.duplicates}
        </p>
      )}
      {batch.issues.size > 0 && (
        <ul className="error" role="alert">
          {recent.map((m) => {
            const key = batch.issues.get(m.id);
            return (
              key &&
              !records.has(m.id) && (
                <li key={m.id}>
                  {m.map} {m.score?.join("–")} · {t(key)}
                </li>
              )
            );
          })}
        </ul>
      )}
      <div className="insightRates">
        <Rate
          metric="entryDeaths"
          hits={stats.earlyDeaths}
          total={stats.entries}
        />
        <Rate metric="tradedDeaths" hits={stats.traded} total={stats.deaths} />
      </div>
      <h3>{t("bestAreas")}</h3>
      <p>{t("areaRule")}</p>
      <div className="surface positionGrid">
        {stats.maps.length ? (
          <table aria-label={t("bestAreas")}>
            <thead>
              <tr>
                <th scope="col">{t("map")}</th>
                <th scope="col">T</th>
                <th scope="col">CT</th>
              </tr>
            </thead>
            <tbody>
              {stats.maps.map(({ map, games, T, CT }) => (
                <tr key={map}>
                  <th scope="row">
                    {map}
                    <small>
                      {t("matchesShort")} · {games}
                    </small>
                  </th>
                  <td>
                    <Position area={T} />
                  </td>
                  <td>
                    <Position area={CT} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="empty">{t("noAreas")}</p>
        )}
      </div>
      <SampleList {...props} />
    </section>
  );
}

// Progress updates should not reformat all thirty match dates every tick.
const SampleList = memo(function SampleList({
  recent,
  open,
  clear,
  records,
}: Props) {
  const { t, lang } = useUI();
  const formatter = new Intl.DateTimeFormat(lang, {
    dateStyle: "short",
    timeStyle: "short",
  });
  return (
    <>
      <h3>{t("reviewMatches")}</h3>
      <div className="surface sampleList">
        {recent.map((m) => {
          const label = m.map || (m.series ? t("series") : "CS2");
          const date = m.time ? formatter.format(m.time * 1000) : "—";
          return (
            <div key={m.id}>
              <button onClick={() => open(m)}>
                <b>{label}</b> <time>{date}</time>
                <strong>{m.score?.join(" : ") ?? "—"}</strong>
                {records.has(m.id) && (
                  <span className="recorded">
                    <Check size={15} />
                    {t("analyzed")}
                  </span>
                )}
                <ChevronRight size={16} />
              </button>
              {records.has(m.id) && (
                <button
                  className="icon"
                  onClick={() => clear(m.id)}
                  aria-label={[t("dropAnalysis"), label, date].join(" · ")}
                  title={t("dropAnalysis")}
                >
                  <X size={16} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
});
