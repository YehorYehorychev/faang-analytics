import { ChevronDown } from "lucide-react";
import { EdgeValue } from "./Comparison";
import { comparePair } from "./compare";
import { useUI } from "./ui";
import { StatHint } from "./StatHint";
import {
  assess,
  digits,
  recentForm,
  bands,
  guide,
  fields,
  lobbyContext,
  type MetricKey,
} from "./form";
import type { Match, Member } from "./model";
import type { T } from "./i18n";

function title(key: MetricKey, t: T) {
  return key === "winrate"
    ? t("rate")
    : key === "kd"
      ? "K/D"
      : key.toUpperCase();
}
const hints = {
  avg: "avgInfo",
  kd: "kdInfo",
  kda: "kdaInfo",
  adr: "adrInfo",
  winrate: "rateInfo",
} as const;
const format = (key: MetricKey, x: number | null) =>
  x == null
    ? "N/A"
    : key === "winrate"
      ? Math.round(x) + "%"
      : x.toFixed(digits(key));

function Flame() {
  return (
    <svg className="formFlame" viewBox="0 0 24 28" aria-hidden="true">
      <path
        fill="currentColor"
        d="M10 1c7 3.2 9.6 9 7 14.2 2.4-1.3 3.5-3.2 3.5-5.1C26 19 19.9 27 12 27 4.8 27 .1 20.4 2.9 13.1c.7 2 1.9 3.2 3.4 3.9C4 11 13.2 8.8 10 1Z"
      />
      <path
        fill="#fff1b6"
        d="M12.4 12.1c3.3 3.4-.6 6.9 3 8.5.9-.9 1.3-1.9 1.4-2.9 2.4 5.2-1.6 8.4-4.8 8.4-3.5 0-5.9-3.1-4.7-6.7.5.8 1.1 1.4 1.9 1.7-1.2-4 3.6-5 3.2-9Z"
      />
      <path
        className="formSpark"
        fill="#ffce7d"
        d="M4 9Q2 6 7 3 7 7 4 9M19 6Q16 5 17 2Q20 4 19 6"
      />
    </svg>
  );
}

export function FormMetrics({
  rows,
  filtered,
}: {
  rows: Match[];
  filtered: boolean;
}) {
  const { t } = useUI();
  const { s, sample, grade } = assess(rows, filtered);
  return (
    <>
      {fields.map((key) => {
        const level = grade(key);
        const ranges = guide[key];
        const value = format(key, s[key]);
        const best = level === "excellent";
        return (
          <div
            className="metric formMetric"
            key={key}
            data-band={level ?? undefined}
          >
            <span>
              <StatHint
                text={
                  <>
                    {t(hints[key])}
                    {level ? (
                      <>
                        <span className="scaleIntro">
                          {t("formScale")} · {t("matchesShort")} {sample(key)}
                        </span>
                        {key === "avg" && (
                          <span className="perRound">
                            {t("avgScale")} · {s.kr?.toFixed(2)}
                          </span>
                        )}
                        {bands.map((b, i) => (
                          <span
                            className="bandLine"
                            data-active={b === level || undefined}
                            data-band={b}
                            key={b}
                          >
                            <b>
                              {b === level ? "✓ " : ""}
                              {t(b)}
                            </b>
                            <span>
                              {i === 0
                                ? "< " + ranges[0]
                                : "≥ " + ranges[i - 1]}
                              {key === "winrate" ? "%" : ""}
                            </span>
                          </span>
                        ))}
                      </>
                    ) : (
                      <span className="scaleIntro">
                        {filtered ? t("filteredGrade") : t("sampleGrade")}
                      </span>
                    )}
                  </>
                }
              >
                {title(key, t)}
              </StatHint>
            </span>
            <div className="formValue" key={value}>
              <strong className={best ? "goldInk" : undefined}>{value}</strong>
              {best && <Flame />}
            </div>
            {level && (
              <small>
                <svg
                  className="bandMeter"
                  viewBox="0 0 29 12"
                  aria-hidden="true"
                >
                  {bands.map((band, i) => (
                    <path
                      key={band}
                      d={`M${i * 5.5} 12l3-12h4l-3 12z`}
                      opacity={i <= bands.indexOf(level) ? 1 : 0.2}
                    />
                  ))}
                </svg>
                {t(level)}
              </small>
            )}
          </div>
        );
      })}
    </>
  );
}

export function winsChange(diff: number, lang: string) {
  const n = Math.abs(diff);
  if (lang === "en")
    return n + (diff > 0 ? " more " : " fewer ") + (n === 1 ? "win" : "wins");
  const word =
    lang === "ru"
      ? n === 1
        ? "победу"
        : n <= 4
          ? "победы"
          : "побед"
      : n === 1
        ? "перемогу"
        : n <= 4
          ? "перемоги"
          : "перемог";
  const dir =
    lang === "ru"
      ? diff > 0
        ? "больше"
        : "меньше"
      : diff > 0
        ? "більше"
        : "менше";
  return "На " + n + " " + word + " " + dir;
}

export function FormTrend({ rows }: { rows: Match[] }) {
  const { t, lang } = useUI();
  const pair = recentForm(rows);
  if (!pair) return null;
  return (
    <details className="trend">
      <summary>
        <ChevronDown size={16} aria-hidden="true" />
        {t("formTrend")}
      </summary>
      <div className="trendGrid">
        {fields.map((k) => {
          const v = pair.current[k],
            p = pair.prior[k];
          const unavailable = v == null || p == null;
          const difference = unavailable
            ? 0
            : +(+v.toFixed(digits(k)) - +p.toFixed(digits(k))).toFixed(
                digits(k),
              );
          return (
            <div key={k}>
              <b>{title(k, t)}</b>
              <span>
                {format(k, p)} → {format(k, v)}
              </span>
              <strong
                className={
                  difference > 0 ? "rising" : difference < 0 ? "falling" : ""
                }
              >
                {unavailable
                  ? "N/A"
                  : difference === 0
                    ? t("flatTrend")
                    : k === "winrate"
                      ? winsChange(pair.current.wins - pair.prior.wins, lang)
                      : (difference > 0 ? "+" : "−") + Math.abs(difference)}
              </strong>
            </div>
          );
        })}
      </div>
    </details>
  );
}
export function InContext({ me, players }: { me: Member; players: Member[] }) {
  const { t } = useUI(),
    stats = lobbyContext(me, players);
  if (!stats.length) return null;
  return (
    <div className="peerStats">
      <StatHint text={t("lobbyMedianHelp")}>{t("lobbyMedian")}</StatHint>
      {stats.map(({ label, v, median }) => {
        const [self, reference] = comparePair(
          [v, median],
          label === "ADR" ? 1 : 2,
        );
        return (
          <span key={label}>
            {label} <EdgeValue edge={self.edge}>{self.text}</EdgeValue> /{" "}
            {reference.text}
          </span>
        );
      })}
    </div>
  );
}
