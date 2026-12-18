import {
  useRef,
  useCallback,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeftRight,
  ChevronRight,
  ExternalLink,
  Info,
  Layers,
  Activity,
  Check,
  X,
  ChartNoAxesCombined,
  ChevronDown,
  FileVideo,
  Play,
} from "lucide-react";
import {
  mapGroups,
  summary,
  kd,
  kda,
  ratio,
  type Match,
  type HistoryPage,
  type Detail,
  type Member,
} from "./model";
import { Dialog, Dropdown, Loader, PendingRows, request, useUI } from "./ui";
import { message, type T, type Locale, type Key } from "./i18n";
import type { View } from "./main";
import { Level, Rating, Swing, Teams, DuelNumber } from "./MatchStats";
import { teamPerformance, type DuelStats, duelResult } from "./performance";
import "./dashboard.css";
import { MapCardReport } from "./RoundReport";
import { ComparisonRow, EdgeLegend } from "./Comparison";
import { duel } from "./compare";
import { FormMetrics, FormTrend, InContext } from "./FormStats";
import { KdaLine, StatHint } from "./StatHint";
import type { Moment } from "./replay/review";
import type { Replay, Verification } from "./replay/types";
import { DemoError, readDemo } from "./replay/readDemo";
import {
  analyzeReplay,
  lastMatches,
  windowSize,
  type MatchInsights,
} from "./replay/insights";
import { PlayerInsights } from "./PlayerInsights";
const CoachPairs = lazy(() =>
  import("./replay/ReviewPanel").then((m) => ({ default: m.CoachPairs })),
);
const UtilityReport = lazy(() => import("./UtilityReport"));
const Viewer = lazy(() => import("./replay/Viewer"));
const SyncView = lazy(() => import("./replay/SyncView"));
const Heatmaps = lazy(() =>
  import("./replay/Viewer").then((m) => ({ default: m.Heatmaps })),
);
import type { Visit } from "./replay/heat";
type Cache = Map<string, Replay>;

const fmt = (n: number | null, dec = 0) => (n == null ? "N/A" : n.toFixed(dec));
const pct = (n: number | null) => (n == null ? "N/A" : fmt(n) + "%");
const score = (m: Match) => (m.score ? m.score.join(" : ") : "N/A");
const date = (m: Match, lang: Locale) =>
  m.time
    ? new Date(m.time * 1000).toLocaleDateString(lang, {
        day: "numeric",
        month: "short",
        year: "2-digit",
      })
    : "N/A";
// The full score is already above each picker. Short dates leave room
// to distinguish multiple matches played on the same day.
const matchTime = (m: Match, lang: Locale) =>
  m.time
    ? new Date(m.time * 1000)
        .toLocaleString(lang, {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        })
        .replace(",", "")
    : "N/A";
const result = (m: Match, t: T) =>
  m.win === null ? "N/A" : t(m.win ? "win" : "loss");
const kdaLine = (m: Match | Member) =>
  [m.kills, m.deaths, m.assists].map((x) => x ?? "–").join(" / ");
const entry = (p: DuelStats) =>
  duelResult(p.entries, p.attempts)?.count ?? "N/A";
const only = (m: Match) => m.win !== null && !!m.map && !m.series;
const same = (a: Match, b: Match) =>
  only(a) && only(b) && a.win !== b.win && a.map === b.map;
const url = (m: Match) =>
  "https://www.faceit.com/en/cs2/room/" + encodeURIComponent(m.id);
const tabs = [
  ["matches", ChartNoAxesCombined],
  ["maps", Layers],
  ["insights", Activity],
  ["compare", ArrowLeftRight],
] as const;
function Metric({ label, value }: { label: ReactNode; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong key={value}>{value}</strong>
    </div>
  );
}
function Flag({ row }: { row: Match }) {
  const { t } = useUI();
  return (
    <span
      className={"outcome " + (row.win == null ? "" : row.win ? "won" : "lost")}
    >
      {row.win != null &&
        (row.win ? (
          <Check aria-hidden="true" size={15} />
        ) : (
          <X aria-hidden="true" size={15} />
        ))}
      {result(row, t)}
    </span>
  );
}
function Room({ row }: { row: Match }) {
  const { t } = useUI();
  return (
    <a
      href={url(row)}
      className="subBtn"
      rel="noopener noreferrer"
      target="_blank"
    >
      {t("room")}
      <ExternalLink size={15} />
    </a>
  );
}
function Select({
  value,
  change,
  label,
  children,
}: {
  value: string;
  change: (v: string) => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <Dropdown
      value={value}
      onChange={(e) => change(e.currentTarget.value)}
      aria-label={label}
    >
      {children}
    </Dropdown>
  );
}
// Use a single request per match for stats and file verification. Swapping the
// columns reorders the existing response without rematching a file to a new game.
function useBoards(rows: Match[], playerId: string) {
  const [result, setResult] = useState<{
    key: string;
    details?: Map<string, Detail>;
    error?: Key;
  }>();
  const [attempt, repeat] = useState(0);
  const ids = rows
    .map((m) => m.id)
    .sort()
    .join(",");
  const key = playerId + ":" + ids + ":" + attempt;
  const current = result?.key === key ? result : undefined;
  const error = current?.error;
  const details = current?.details;
  const boards = details ? rows.map((m) => details.get(m.id)!) : [];
  useEffect(() => {
    if (!ids) return;
    const task = new AbortController();
    const matches = ids.split(",");
    Promise.all(
      matches.map(async (match) => {
        const detail = await request<Detail>(
          { type: "board", match, playerId },
          task.signal,
        );
        return [match, detail] as const;
      }),
    )
      .then((entries) => {
        if (!task.signal.aborted) setResult({ key, details: new Map(entries) });
      })
      .catch((e) => {
        if (!task.signal.aborted)
          setResult({
            key,
            error: message(e) === "notFound" ? "missing" : message(e),
          });
      });
    return () => task.abort();
  }, [ids, key, playerId]);
  const { t } = useUI();
  const pending = error ? (
    <div role="alert" className="error">
      {t(error)}{" "}
      <button className="subBtn" onClick={() => repeat((n) => n + 1)}>
        {t("tryAgain")}
      </button>
    </div>
  ) : !boards.length ? (
    rows.length === 1 ? (
      <PendingRows />
    ) : (
      <p role="status">{t("loading")}…</p>
    )
  ) : null;
  return { boards, pending };
}
function useDemo(save: (demo: Replay | null) => void, start = false) {
  const task = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [watch, setWatch] = useState(start);
  function cancel() {
    task.current?.abort();
    setProgress(null);
  }
  useEffect(() => () => task.current?.abort(), []);
  async function read(file: File, expected: Verification) {
    task.current?.abort();
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    setError(null);
    setProgress(0);
    try {
      const data = await readDemo(file, expected, signal, setProgress);
      if (signal.aborted || !("result" in data)) return;
      save(data.result);
      setWatch(true);
    } catch (e) {
      if (!signal.aborted) setError(e instanceof DemoError ? e.key : "broken");
    } finally {
      if (!signal.aborted) setProgress(null);
    }
  }
  return { watch, setWatch, progress, cancel, read, error };
}
function DemoSource({
  row,
  read,
  compact = false,
}: {
  row: Match;
  read: (file: File) => void;
  compact?: boolean;
}) {
  const { t } = useUI();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [multiple, setMultiple] = useState(false);
  const expired = !!row.time && Date.now() / 1000 - row.time > 30 * 86400;
  function open(files: FileList | null) {
    if (!files?.length) return;
    setMultiple(files.length > 1);
    if (files.length === 1) read(files[0]);
  }
  return (
    <div
      className={compact ? "demoSource compact" : "demoSource fileRow"}
      data-dragging={dragging}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!(
          e.relatedTarget instanceof Node &&
          e.currentTarget.contains(e.relatedTarget)
        ))
          setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        open(e.dataTransfer.files);
      }}
    >
      <input
        hidden
        ref={input}
        type="file"
        accept=".dem,.zst,.gz,.zip"
        onChange={(e) => {
          open(e.currentTarget.files);
          e.currentTarget.value = "";
        }}
      />
      <div className="demoActions">
        <a
          className="subBtn demoRoom"
          aria-label={
            compact
              ? [t("demoRoom"), result(row, t), row.map, score(row)].join(" · ")
              : undefined
          }
          href={url(row)}
          rel="noopener noreferrer"
          target="_blank"
          title={t("room") + " · " + row.map + " · " + score(row)}
        >
          {t("demoRoom")} <ExternalLink size={15} />
        </a>
        <button
          className={compact ? "bringFile" : "primary"}
          aria-label={
            compact
              ? [t("importDemo"), result(row, t), row.map, score(row)].join(
                  " · ",
                )
              : undefined
          }
          onClick={() => input.current?.click()}
        >
          <FileVideo size={17} />
          {t("importDemo")}
        </button>
      </div>
      {(!compact || expired) && (
        <small>{t(expired ? "oldDemo" : "demoSteps")}</small>
      )}
      {!compact && (
        <small className="formats">
          {t("scopeLocal")} · .dem · .zst · .gz · .zip
        </small>
      )}
      {multiple && <small role="alert">{t("oneDemo")}</small>}
    </div>
  );
}
function Scoreboard({
  initial,
  remember,
  row,
  id,
  close,
  compare,
  cached,
  save,
}: {
  initial?: Visit;
  remember: (
    matchId: string,
    rating?: number | null,
    swing?: number | null,
  ) => void;
  cached?: Replay;
  save: (data: Replay | null) => void;
  row: Match;
  id: string;
  close: () => void;
  compare?: () => void;
}) {
  const { t, lang } = useUI();
  const { boards, pending } = useBoards([row], id);
  const [index, setIndex] = useState(0);
  const rounds = boards[0]?.boards ?? [];
  const b = rounds[index];
  const expected = boards[0]?.review;
  const demo = useDemo(save, !!initial);
  const [pane, setPane] = useState<"basicTab" | "detailTab" | "utilityTab">(
    "basicTab",
  );
  const [analytics, startAnalytics] = useState(false);
  const report = pane === "utilityTab";
  const mine = (players: Member[]) => players.some((m) => m.id === id);
  const teams = (b?.teams ?? [])
    .map((team) => ({
      ...team,
      players: team.players.map((p) => {
        const history =
          p.id === id && rounds.length === 1 && !row.series ? row : undefined;
        return {
          ...p,
          rating: p.rating ?? history?.rating,
          swing: p.swing ?? history?.swing,
        };
      }),
    }))
    .sort((a, b) => Number(mine(b.players)) - Number(mine(a.players)));
  const me = teams.flatMap((m) => m.players).find((m) => m.id === id);
  const names = teams.map((team, i) =>
    me ? t(mine(team.players) ? "mine" : "enemy") : t("team") + " " + (i + 1),
  );
  useEffect(() => {
    if (
      rounds.length === 1 &&
      !row.series &&
      (me?.rating != null || me?.swing != null)
    )
      remember(row.id, me.rating, me.swing);
  }, [row.id, row.series, rounds.length, me?.rating, me?.swing, remember]);
  if (demo.progress !== null)
    return (
      <Dialog key="loading" wide close={close} title={t("reading")}>
        <section className="importing">
          <Loader small />
          <div
            className="readMeter"
            role="progressbar"
            aria-label={t("reading")}
            aria-valuenow={demo.progress}
          >
            <i style={{ transform: "scaleX(" + demo.progress / 100 + ")" }} />
          </div>
          <b>{demo.progress}%</b>
          <p>{t("scopeLocal")}</p>
          <button className="subBtn" onClick={demo.cancel}>
            {t("cancel")}
          </button>
        </section>
      </Dialog>
    );
  if (cached && demo.watch)
    return (
      <Dialog
        key="watch"
        wide
        close={close}
        title={cached.map + " · " + score(row)}
      >
        <Suspense fallback={<Loader small />}>
          <Viewer
            identity={id + "." + row.id}
            game={cached}
            initial={initial}
            analytics={analytics}
            compare={compare}
            back={() => demo.setWatch(false)}
            clear={() => {
              save(null);
              startAnalytics(false);
              demo.setWatch(false);
            }}
          />
        </Suspense>
      </Dialog>
    );
  return (
    <Dialog
      key="stats"
      wide
      close={close}
      title={b?.map || row.map || t("data")}
    >
      <div
        className="scoreScroll"
        role="region"
        aria-label={t("data")}
        tabIndex={0}
      >
        <div className="boardHead">
          <Flag row={row} />
          <b>{score(row)}</b>
          <time>{date(row, lang)}</time>
        </div>
        {rounds.length > 1 && (
          <Select
            label={t("map")}
            value={String(index)}
            change={(s) => setIndex(+s)}
          >
            {rounds.map((r, i) => (
              <option key={i} value={i}>
                {i + 1} · {r.map}
              </option>
            ))}
          </Select>
        )}
        {pending}
        {b && (
          <div className="statsTools">
            <div className="segmented" role="group" aria-label={t("data")}>
              {(["basicTab", "detailTab", "utilityTab"] as const).map((key) => (
                <button
                  key={key}
                  aria-pressed={pane === key}
                  onClick={() => setPane(key)}
                >
                  {t(key)}
                </button>
              ))}
            </div>
            <a
              className="scoreAction"
              href={url(row) + (report ? "/scoreboard/utility" : "/scoreboard")}
              target="_blank"
              rel="noopener noreferrer"
            >
              {report ? "FACEIT · Utility" : "FACEIT Rating · Swing"}{" "}
              <ExternalLink size={14} />
            </a>
          </div>
        )}
        {pane !== "detailTab" && me && expected?.playerId === id && (
          <>
            {cached ? (
              <div className="fileRow">
                <button
                  className="primary"
                  onClick={() => {
                    startAnalytics(false);
                    demo.setWatch(true);
                  }}
                >
                  <Play size={16} />
                  {t("film")}
                </button>
                <button
                  className="subBtn openAnalytics"
                  onClick={() => {
                    startAnalytics(true);
                    demo.setWatch(true);
                  }}
                >
                  {t("demoAnalytics")}
                </button>
                <small>
                  {t("fileReady")} · {t("scopeLocal")}
                </small>
              </div>
            ) : (
              <>
                {report && (
                  <p className="utilityPrompt">{t("utilityPrompt")}</p>
                )}
                <DemoSource
                  row={row}
                  read={(file) => {
                    startAnalytics(report);
                    demo.read(file, expected);
                  }}
                />
              </>
            )}
            {demo.error && (
              <div className="error" role="alert">
                {t(demo.error)}
              </div>
            )}
          </>
        )}
        {report && b && (
          <Suspense fallback={<Loader small />}>
            <UtilityReport teams={teams} names={names} id={id} />
          </Suspense>
        )}
        {pane === "basicTab" && me && (
          <div className="metrics mini contributions">
            <div className="metric">
              <span>
                <StatHint text={t("duelNote")}>{t("openingShort")}</StatHint>
              </span>
              <DuelNumber descriptive won={me.entries} attempts={me.attempts} />
            </div>
            <Metric
              label={<StatHint text={t("flashNote")}>{t("flashes")}</StatHint>}
              value={fmt(me.flashes)}
            />
            <Metric
              label={<StatHint text={t("blindNote")}>{t("flashed")}</StatHint>}
              value={fmt(me.flashed)}
            />
            <Metric
              label={<StatHint text={t("damageNote")}>{t("utility")}</StatHint>}
              value={fmt(me.utility)}
            />
          </div>
        )}
        {pane === "basicTab" && me && (
          <InContext me={me} players={teams.flatMap((t) => t.players)} />
        )}
        {!report && b && (
          <Teams
            key={index}
            teams={teams}
            id={id}
            names={names}
            detail={pane === "detailTab"}
          />
        )}
        {pane !== "detailTab" && b && expected?.playerId !== id && (
          <p className="notice">
            <Info size={15} />
            {t("reviewUnavailable")}
          </p>
        )}
      </div>
      <div className="actions">
        {(!me || expected?.playerId !== id || cached) && <Room row={row} />}
        {compare && (
          <button className="primary" onClick={compare}>
            {t("select")}
            <ArrowLeftRight size={16} />
          </button>
        )}
      </div>
    </Dialog>
  );
}
function StatLine({ values, label }: { values: ReactNode[]; label: string }) {
  return (
    <div className="statLine">
      <b>{values[0]}</b>
      <span>{label}</span>
      <b>{values[1]}</b>
    </div>
  );
}
function Deeper({
  rows,
  id,
  boards,
}: {
  rows: Match[];
  id: string;
  boards: Detail[];
}) {
  const { t } = useUI();
  const teams = rows.map(
    (row, i) =>
      boards[i].boards
        .find((r) => r.map === row.map)
        ?.teams.find((team) => team.players.some((p) => p.id === id))
        ?.players ?? [],
  );
  const players = teams.map((team) => team.find((p) => p.id === id));
  const totals = teams.map(teamPerformance);
  const pick = (f: (p: Member) => string) =>
    players.map((p) => (p ? f(p) : "N/A"));
  return (
    <>
      <StatLine
        values={pick(entry)}
        label={t("entry") + " · " + t("wonAttempts")}
      />
      <ComparisonRow
        className="statLine"
        precision="%"
        values={players.map((p) => duel(p?.entries, p?.attempts).rate)}
        label={t("openingShort") + " · " + t("rate")}
      />
      <StatLine values={totals.map((p) => entry(p))} label={t("teamOpening")} />
      <ComparisonRow
        className="statLine"
        precision="%"
        values={totals.map((p) => duel(p.entries, p.attempts).rate)}
        label={t("teamOpeningRate")}
      />
      <StatLine values={pick((p) => fmt(p.utility))} label={t("utility")} />
      <ComparisonRow
        className="statLine"
        precision={1}
        values={players.map((p, i) =>
          ratio(p?.utility ?? null, rows[i].rounds),
        )}
        label={t("utility") + " · " + t("perRound")}
      />
      <StatLine values={pick((p) => fmt(p.flashes))} label={t("flashes")} />
      <StatLine values={pick((p) => fmt(p.flashed))} label={t("flashed")} />
      <ComparisonRow
        className="statLine"
        precision={2}
        values={players.map((p) => (p ? ratio(p.flashed, p.flashes) : null))}
        label={t("perFlash")}
      />
    </>
  );
}

type Groups = ReturnType<typeof mapGroups>;
type StoreReplay = (game: Replay | null, key: string, keep?: string) => void;
function PairInput({
  match,
  other,
  review,
  save,
}: {
  match: Match;
  other: Match;
  review: Verification;
  save: StoreReplay;
}) {
  const { t } = useUI();
  const demo = useDemo((game) => save(game, match.id, other.id));
  return (
    <>
      {demo.progress === null ? (
        <DemoSource
          compact
          row={match}
          read={(file) => demo.read(file, review)}
        />
      ) : (
        <button className="bringFile" onClick={demo.cancel}>
          {demo.progress}% · {t("cancel")}
        </button>
      )}
      {demo.error && (
        <small role="alert" className="error">
          {t(demo.error)}
        </small>
      )}
    </>
  );
}
function Compare({
  save,
  groups,
  start,
  id,
  open,
  cache,
}: {
  save: StoreReplay;
  cache: Cache;
  groups: Groups;
  start: Match | null;
  id: string;
  open: (m: Match, at?: Visit) => void;
}) {
  const { t, lang } = useUI();
  const pairs = groups.filter((g) => g.stats.wins && g.stats.losses);
  const cachedPair = pairs.find(
    (g) =>
      g.list.some((m) => cache.has(m.id) && m.win) &&
      g.list.some((m) => cache.has(m.id) && m.win === false),
  );
  const [sync, setSync] = useState(false);
  const [aligned, align] = useState<[Moment, Moment]>();
  const [map, pickMap] = useState(start?.map ?? cachedPair?.name ?? "");
  const [first, pickFirst] = useState(start?.id ?? "");
  const [second, pickSecond] = useState("");
  const [deep, showDeep] = useState(false);
  const current = pairs.find((g) => g.name === map) ?? pairs[0];
  const options = current?.list.filter(only) ?? [];
  const a =
    options.find((m) => m.id === first) ??
    options.find((m) => m.win && cache.has(m.id)) ??
    options.find((m) => m.win)!;
  const b =
    options.find((m) => m.id === second && same(a, m)) ??
    options.find((m) => same(a, m) && cache.has(m.id)) ??
    options.find((m) => same(a, m))!;
  const rows = a && b ? [a, b] : [];
  const { boards, pending } = useBoards(rows, id);
  if (!current || !a || !b) return <div className="empty">{t("noPair")}</div>;
  const win = a.win ? a : b,
    loss = a.win ? b : a;
  const delta = loss.adr != null && win.adr != null ? loss.adr - win.adr : 0;
  return (
    <section className="compare">
      <div className="toolbar">
        <p>{t("pair")}</p>
        <Select
          label={t("map")}
          value={current.name}
          change={(v) => {
            pickMap(v);
            pickFirst("");
            pickSecond("");
            showDeep(false);
          }}
        >
          {pairs.map((g) => (
            <option key={g.name}>{g.name}</option>
          ))}
        </Select>
      </div>
      <div className="surface compareArea">
        <div className="versus">
          {rows.map((m, i) => (
            <div key={m.id}>
              <Flag row={m} />
              <button className="gameLink" onClick={() => open(m)}>
                {score(m)}
                <ChevronRight size={16} />
              </button>
              <Select
                value={m.id}
                change={(v) => {
                  (i ? pickSecond : pickFirst)(v);
                  showDeep(false);
                }}
                label={result(m, t)}
              >
                {options
                  .filter((o) => o.win === m.win)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {matchTime(x, lang)}
                    </option>
                  ))}
              </Select>
            </div>
          ))}
          <button
            className="swap icon"
            aria-label={t("swap")}
            onClick={() => {
              pickFirst(b.id);
              pickSecond(a.id);
              pickMap(current.name);
            }}
          >
            <ArrowLeftRight size={19} />
          </button>
        </div>
        <section className="pairImport">
          <h3>
            <Layers size={18} />
            {t("compareHeat")}
          </h3>
          {cache.has(a.id) && cache.has(b.id) ? (
            <Suspense fallback={<Loader small />}>
              <button
                type="button"
                className="syncOpen subBtn"
                onClick={() => {
                  align(undefined);
                  setSync(true);
                }}
              >
                <Play size={16} />
                {t("syncWatch")}
              </button>
              <CoachPairs
                key={loss.id + "/" + win.id}
                game={cache.get(loss.id)!}
                win={cache.get(win.id)!}
                winFirst={!!a.win}
                jump={(g, v) => open(g === cache.get(loss.id) ? loss : win, v)}
                align={(bad, good) => {
                  align(a.win ? [good, bad] : [bad, good]);
                  setSync(true);
                }}
              />
              {sync && (
                <Dialog
                  wide
                  title={current.name + " · " + t("syncWatch")}
                  close={() => setSync(false)}
                >
                  <Suspense fallback={<Loader />}>
                    <SyncView
                      aligned={aligned}
                      a={cache.get(a.id)!}
                      b={cache.get(b.id)!}
                      titles={rows.map((m) => result(m, t) + " · " + score(m))}
                    />
                  </Suspense>
                </Dialog>
              )}
              <Heatmaps
                key={a.id + "/" + b.id}
                a={cache.get(a.id)!}
                b={cache.get(b.id)!}
                onJump={(i, v) => open(rows[i], v)}
                titles={rows.map((m) => result(m, t) + " · " + score(m))}
              />
            </Suspense>
          ) : (
            (pending ?? (
              <>
                <p>{t("pairGuide")}</p>
                <div className="pairFiles">
                  {rows.map((m, i) => (
                    <div key={m.id}>
                      <b>
                        {result(m, t)} · {score(m)}
                      </b>
                      {cache.has(m.id) ? (
                        <span className="pairReady">✓ {t("fileReady")}</span>
                      ) : boards[i].review?.playerId === id ? (
                        <PairInput
                          key={m.id + rows[1 - i].id}
                          match={m}
                          other={rows[1 - i]}
                          save={save}
                          review={boards[i].review!}
                        />
                      ) : (
                        <small>{t("reviewUnavailable")}</small>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ))
          )}
        </section>
        <div className="edgeToolbar compareHead">
          <strong>
            {result(a, t)} · {score(a)}
          </strong>
          <EdgeLegend />
          <strong>
            {result(b, t)} · {score(b)}
          </strong>
        </div>
        {rows.some((m) => m.swing != null) && (
          <StatLine
            label="Round Swing"
            values={rows.map((m) => (
              <Swing key={m.id} v={m.swing} />
            ))}
          />
        )}
        {rows.some((m) => m.rating != null) && (
          <StatLine
            label="FACEIT Rating"
            values={rows.map((m) => (
              <Rating key={m.id} v={m.rating} />
            ))}
          />
        )}
        <StatLine label={t("rounds")} values={rows.map((m) => fmt(m.rounds))} />
        <StatLine label="K / D / A" values={rows.map(kdaLine)} />
        <ComparisonRow
          className="statLine"
          label="K/D"
          values={rows.map(kd)}
          precision={2}
        />
        <ComparisonRow
          className="statLine"
          label="KDA"
          values={rows.map(kda)}
          precision={2}
        />
        <ComparisonRow
          className="statLine"
          label="ADR"
          values={rows.map((m) => m.adr)}
          precision={1}
        />
        <StatLine label="HS" values={rows.map((m) => pct(m.hs))} />
        {deep || import.meta.env.PROD ? (
          boards.length === 2 ? (
            <Deeper rows={rows} id={id} boards={boards} />
          ) : cache.has(a.id) && cache.has(b.id) ? (
            pending
          ) : null
        ) : (
          <button className="subBtn" onClick={() => showDeep(true)}>
            {t("details")}
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      <div className="insight">
        <Info size={20} />
        <div>
          <h3>{t("insight")}</h3>
          <p>
            {Math.abs(delta) < 0.1 ? (
              t("focus")
            ) : (
              <>
                <b>
                  Δ ADR · {t("loss")} {delta > 0 ? "+" : ""}
                  {fmt(delta, 1)}.{" "}
                </b>
                {t(delta > 0 ? "higher" : "lower")} {t("warning")}
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

type Props = {
  data: HistoryPage;
  mode: View;
  setMode: (mode: View) => void;
  more: () => void;
  pending: "refresh" | "more" | null;
  refresh: ReactNode;
};
export default function Dashboard({
  data,
  mode,
  setMode,
  more,
  pending,
  refresh,
}: Props) {
  const { t, lang } = useUI();
  const [win, filter] = useState<boolean | null>(null);
  const [map, setMap] = useState("");
  const [selected, setSelected] = useState<Match | null>(null);
  const [initial, setInitial] = useState<Visit>();
  function open(m: Match | null, at?: Visit) {
    setSelected(m);
    setInitial(at);
  }
  const [start, setStart] = useState<Match | null>(null);
  const [help, explain] = useState(false);
  const { player } = data;
  // A scoreboard may carry a rating even if the history endpoint lacks it.
  const [scores, setScores] = useState<
    Map<string, Pick<Match, "rating" | "swing">>
  >(() => new Map());
  const remember = useCallback(
    (matchId: string, rating?: number | null, swing?: number | null) => {
      const key = player.id + "/" + matchId;
      setScores((old) => {
        const prev = old.get(key);
        if (prev?.rating === rating && prev?.swing === swing) return old;
        return new Map(old).set(key, { rating, swing });
      });
    },
    [player.id],
  );
  const matches = useMemo(
    () =>
      data.matches.map((m) => {
        const extra = scores.get(player.id + "/" + m.id);
        return extra
          ? {
              ...m,
              rating: m.rating ?? extra.rating,
              swing: m.swing ?? extra.swing,
            }
          : m;
      }),
    [data.matches, player.id, scores],
  );
  const [cache, setCache] = useState<Cache>(() => new Map());
  const recent = useMemo(() => lastMatches(matches), [matches]);
  const [records, setRecords] = useState(
    () => new Map<string, MatchInsights>(),
  );
  function saveStats(key: string, stats: MatchInsights | null) {
    setRecords((previous) => {
      const next = new Map(previous);
      if (stats) next.set(key, stats);
      else next.delete(key);
      return next;
    });
  }
  // A page can include cancelled matches. Fill the window once per cursor,
  // leaving manual retry available if a request fails.
  const requested = useRef<HistoryPage["next"]>(null);
  const needMore = recent.length < windowSize && !!data.next;
  useEffect(() => {
    if (
      mode === "insights" &&
      needMore &&
      !pending &&
      requested.current !== data.next
    ) {
      requested.current = data.next;
      more();
    }
  }, [mode, needMore, pending, data.next, more]);
  function save(game: Replay | null, key = selected?.id, keep?: string) {
    if (!key) return;
    if (!game || recent.some((m) => m.id === key))
      saveStats(key, game ? analyzeReplay(game) : null);
    setCache((previous) => {
      const next = new Map(previous);
      next.delete(key);
      if (game) next.set(key, game);
      while (next.size > 2)
        next.delete([...next.keys()].find((id) => id !== key && id !== keep)!);
      return next;
    });
  }
  const groups = useMemo(() => mapGroups(matches), [matches]);
  const activeMap = groups.some((g) => g.name === map) ? map : "";
  const shown =
    mode === "matches"
      ? matches.filter(
          (m) =>
            (win === null || win === m.win) &&
            (!activeMap || m.map === activeMap),
        )
      : matches;
  const s = summary(shown);
  const resultFiltered = mode === "matches" && win !== null;
  const ratings = shown.flatMap((m) => (m.rating == null ? [] : [m.rating]));
  const swings = shown.some((m) => m.swing != null);
  const average = ratings.length
    ? ratings.reduce((a, b) => a + b, 0) / ratings.length
    : null;
  const lowest = groups
    .filter((g) => g.stats.played >= 5)
    .sort((a, b) => a.stats.winrate! - b.stats.winrate!)[0];
  const comparable = (row: Match) => matches.some((m) => same(m, row));
  function compare(row: Match | null) {
    open(null);
    // A replay opened from the pair sits over an existing comparison. Keep
    // its matches, selected round filter and scroll position on return.
    if (mode === "compare") return;
    setStart(row);
    setMode("compare");
    window.scrollTo(0, 0);
  }
  function reset(name = "") {
    setMap(name);
    filter(null);
    setMode("matches");
    window.scrollTo(0, 0);
  }
  return (
    <>
      <section className="profile">
        <div className="avatar">
          {player.name.slice(0, 1)}
          {player.avatar && (
            <img
              key={player.id}
              src={player.avatar}
              alt=""
              onError={(e) => (e.currentTarget.hidden = true)}
            />
          )}
        </div>
        <div className="identity">
          <h1>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={
                "https://www.faceit.com/en/players/" +
                encodeURIComponent(player.name)
              }
            >
              {player.name}
              <ExternalLink size={16} />
            </a>
          </h1>
          <Level player={player} />
        </div>
        {matches.length > 0 && (
          <div className="streak">
            <small>
              {t("recent")}
              {matches.length > 1 && " · " + t("latestRight")}
            </small>
            <div>
              {matches
                .slice(0, 10)
                .reverse()
                .map((m) => (
                  <button
                    key={m.id}
                    className={m.win === null ? "" : m.win ? "won" : "lost"}
                    title={[m.map, score(m), date(m, lang)].join(" · ")}
                    aria-label={[
                      m.map,
                      result(m, t),
                      score(m),
                      date(m, lang),
                    ].join(" · ")}
                    onClick={() => open(m)}
                  >
                    {m.win === null ? (
                      "N/A"
                    ) : m.win ? (
                      <Check size={20} strokeWidth={3.2} />
                    ) : (
                      <X size={19} strokeWidth={3.1} />
                    )}
                  </button>
                ))}
            </div>
          </div>
        )}
        {refresh}
      </section>
      <div className="tabs">
        {tabs.map(([key, Icon]) => (
          <button
            key={key}
            aria-pressed={mode === key}
            onClick={() => {
              setMode(key);
              if (key === "compare") setStart(null);
            }}
          >
            <Icon size={18} />
            {t(`${key}Short`)}
          </button>
        ))}
      </div>
      <PlayerInsights
        active={mode === "insights"}
        playerId={player.id}
        recent={recent}
        records={records}
        save={saveStats}
        clear={(id) => save(null, id)}
        open={open}
      />
      {(mode === "matches" || mode === "maps") && (
        <>
          <section className="metrics summaryMetrics">
            <div className="metric ratingSummary">
              <span>
                {average == null ? "FACEIT Rating" : t("profileAverage")}
              </span>
              {average != null ? (
                <>
                  <Rating v={average} />
                  <small>
                    {ratings.length} / {shown.length} · {t("matchesShort")}
                  </small>
                </>
              ) : (
                <a
                  href={
                    "https://www.faceit.com/en/players/" +
                    encodeURIComponent(player.name)
                  }
                  rel="noopener noreferrer"
                  target="_blank"
                  aria-label={t("profileScore")}
                  title={t("profileScore")}
                >
                  {t("onFaceit")} <ExternalLink size={14} />
                </a>
              )}
            </div>
            <Metric label={t("matchesShort")} value={String(shown.length)} />
            <FormMetrics rows={shown} filtered={resultFiltered} />
          </section>
          {!resultFiltered && <FormTrend rows={shown} />}
          <div className="scope">
            <span>
              {t("shown")} {shown.length} / {matches.length} · {t("sample")}{" "}
              {Math.min(s.covered, s.damaged)}
            </span>
            <button onClick={() => explain(true)}>
              <Info size={15} />
              {t("metrics")}
            </button>
          </div>
        </>
      )}
      {data.partial && <p className="notice">{t("partial")}</p>}
      {mode === "matches" && (
        <>
          <div className="toolbar">
            <div className="segmented">
              {([null, true, false] as const).map((v, i) => (
                <button
                  key={i}
                  aria-pressed={win === v}
                  onClick={() => filter(v)}
                >
                  {t(v === null ? "all" : v ? "wins" : "losses")}
                </button>
              ))}
            </div>
            <Select value={activeMap} change={setMap} label={t("map")}>
              <option value="">{t("allMaps")}</option>
              {groups.map((g) => (
                <option key={g.name}>{g.name}</option>
              ))}
            </Select>
          </div>
          {shown.length ? (
            <section className={"surface list" + (swings ? " withSwing" : "")}>
              <div className="row titles">
                <span>{t("map")}</span>
                <span>{t("result")}</span>
                <span>{t("score")}</span>
                <span>K / D / A</span>
                <span>K/D</span>
                <span>ADR</span>
                <span>
                  <StatHint text={t("hsInfo")}>HS</StatHint>
                </span>
                {swings && <span>Swing</span>}
                <span className="ratingTitle">
                  <StatHint text={t("ratingHelp")}>FACEIT Rating</StatHint>
                </span>
              </div>
              {shown.map((m) => (
                <div
                  className="row game"
                  key={m.id}
                  data-result={
                    m.win == null ? undefined : m.win ? "win" : "loss"
                  }
                >
                  <button
                    type="button"
                    className="openMatch"
                    onClick={() => open(m)}
                  >
                    <span className="map">
                      {m.map || (m.series ? t("series") : "CS2")}
                      <time>{date(m, lang)}</time>
                      <span className="statLabel">
                        {" "}
                        {result(m, t)} · {score(m)} · {kdaLine(m)}
                      </span>
                    </span>
                  </button>
                  <Flag row={m} />
                  <strong className="matchScore">{score(m)}</strong>
                  <KdaLine row={m} />
                  <span>{fmt(kd(m), 2)}</span>
                  <span>{fmt(m.adr, 1)}</span>
                  <span>{pct(m.hs)}</span>
                  {swings && (
                    <span className="gameSwing">
                      <span className="statLabel">Swing </span>
                      <Swing v={m.swing} />
                    </span>
                  )}
                  <span className="gameRating">
                    <span className="statLabel">Rating </span>
                    {m.rating != null ? (
                      <Rating v={m.rating} />
                    ) : (
                      <a
                        className="boardLink"
                        href={url(m) + "/scoreboard"}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={[
                          t("profileScore"),
                          m.map,
                          date(m, lang),
                          score(m),
                        ].join(" · ")}
                      >
                        FACEIT <ExternalLink size={13} />
                      </a>
                    )}
                  </span>
                  <ChevronRight size={17} />
                </div>
              ))}
            </section>
          ) : (
            <div className="empty">
              {t("empty")}{" "}
              {(win !== null || activeMap) && (
                <button className="subBtn" onClick={() => reset()}>
                  {t("reset")}
                </button>
              )}
            </div>
          )}
        </>
      )}
      {mode === "maps" && (
        <>
          {lowest && (
            <div className="insight">
              <Info size={20} />
              <div>
                <h3>
                  {lowest.name} · {pct(lowest.stats.winrate)}
                </h3>
                <p>{t("low")}</p>
              </div>
            </div>
          )}
          <div className="mapgrid">
            {groups.map((g) => (
              <article key={g.name} className="surface">
                <h3>
                  {g.name}
                  <b>{pct(g.stats.winrate)}</b>
                </h3>
                <div className="bar">
                  <div
                    style={{
                      width:
                        g.stats.winrate == null ? "0%" : g.stats.winrate + "%",
                    }}
                  />
                </div>
                <p>
                  {t("wins")} {g.stats.wins} · {t("losses")} {g.stats.losses}
                </p>
                <p>
                  K/D {fmt(g.stats.kd, 2)} · AVG {fmt(g.stats.avg, 1)} · ADR{" "}
                  {fmt(g.stats.adr, 1)}
                </p>
                {g.stats.played < 5 && <small>{t("small")}</small>}
                <div className="actions">
                  <button className="subBtn" onClick={() => reset(g.name)}>
                    {t("matchesShort")}
                    <ChevronRight size={15} />
                  </button>
                  {g.stats.wins > 0 && g.stats.losses > 0 && (
                    <button
                      className="subBtn"
                      onClick={() => compare(g.list.find(only) ?? null)}
                    >
                      {t("select")}
                    </button>
                  )}
                </div>
                <MapCardReport
                  name={g.name}
                  list={g.list}
                  cache={cache}
                  open={open}
                />
              </article>
            ))}
          </div>
          {!groups.length && <div className="empty">{t("empty")}</div>}
        </>
      )}
      {mode === "compare" && (
        <Compare
          save={save}
          cache={cache}
          key={start?.id ?? "pairs"}
          groups={groups}
          id={player.id}
          start={start}
          open={open}
        />
      )}
      {data.next && (mode !== "insights" || needMore) && (
        <button
          className="subBtn more"
          disabled={!!pending}
          aria-busy={pending === "more"}
          onClick={more}
        >
          {pending === "more" ? (
            t("loading")
          ) : (
            <>
              <ChevronDown size={17} />
              {t("more")}
            </>
          )}
        </button>
      )}
      {selected && (
        <Scoreboard
          save={(g) => save(g)}
          remember={remember}
          initial={initial}
          cached={cache.get(selected.id)}
          row={matches.find((m) => m.id === selected.id) ?? selected}
          id={player.id}
          close={() => open(null)}
          compare={comparable(selected) ? () => compare(selected) : undefined}
        />
      )}
      {help && (
        <Dialog title={t("metrics")} close={() => explain(false)}>
          <h3>{t("formScale")}</h3>
          <p>{t("formGuide")}</p>
          <br />
          <p>{t("formulas")}</p>
          <br />
          <p>{t("ratingHelp")}</p>
          <p>{t("swingHelp")}</p>
        </Dialog>
      )}
    </>
  );
}
