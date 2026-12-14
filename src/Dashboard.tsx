import {
  useRef,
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
  LoaderCircle,
  Check,
  X,
  ChartNoAxesCombined,
  ChevronDown,
  LockKeyhole,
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
import { Dialog, Dropdown, Loader, request, useUI } from "./ui";
import { message, type T, type Locale, type Key } from "./i18n";
import type { View } from "./main";
import { Level, Rating, Swing, Teams } from "./MatchStats";
import {
  signedPercent,
  teamPerformance,
  type DuelStats,
  type PerformanceBoard,
} from "./performance";
import "./dashboard.css";
import type { Replay, Update, Verification } from "./replay/types";
const Viewer = lazy(() => import("./replay/Viewer"));
const Heatmaps = lazy(() =>
  import("./replay/Viewer").then((m) => ({ default: m.Heatmaps })),
);
import type { Visit } from "./replay/heat";
type Cache = Map<string, Replay>;

const fmt = (n: number | null, dec = 0) => (n == null ? "—" : n.toFixed(dec));
const pct = (n: number | null) => (n == null ? "—" : fmt(n) + "%");
const score = (m: Match) => (m.score ? m.score.join(" : ") : "—");
const date = (m: Match, lang: Locale) =>
  m.time
    ? new Date(m.time * 1000).toLocaleDateString(lang, {
        day: "numeric",
        month: "short",
        year: "2-digit",
      })
    : "—";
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
    : "—";
const result = (m: Match, t: T) =>
  m.win === null ? "—" : t(m.win ? "win" : "loss");
const kdaLine = (m: Match | Member) =>
  [m.kills, m.deaths, m.assists].map((x) => x ?? "–").join(" / ");
const entry = (p: DuelStats) => fmt(p.entries) + " / " + fmt(p.attempts);
const only = (m: Match) => m.win !== null && !!m.map && !m.series;
const same = (a: Match, b: Match) =>
  only(a) && only(b) && a.win !== b.win && a.map === b.map;
const url = (m: Match) =>
  "https://www.faceit.com/en/cs2/room/" + encodeURIComponent(m.id);
const tabs = [
  ["matches", ChartNoAxesCombined],
  ["maps", Layers],
  ["compare", ArrowLeftRight],
] as const;
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
function Flag({ row }: { row: Match }) {
  const { t } = useUI();
  return (
    <span
      className={"outcome " + (row.win == null ? "" : row.win ? "won" : "lost")}
    >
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
function useBoards(rows: Match[]) {
  const [boards, setBoards] = useState<Detail[]>([]);
  const [error, setError] = useState<Key | null>(null);
  const [attempt, repeat] = useState(0);
  const ids = rows.map((m) => m.id).join(",");
  useEffect(() => {
    const task = new AbortController();
    setBoards([]);
    setError(null);
    Promise.all(
      ids
        .split(",")
        .map((match) => request<Detail>({ type: "board", match }, task.signal)),
    )
      .then((details) => {
        if (!task.signal.aborted) setBoards(details);
      })
      .catch((e) => {
        if (!task.signal.aborted)
          setError(message(e) === "notFound" ? "missing" : message(e));
      });
    return () => task.abort();
  }, [ids, attempt]);
  const { t } = useUI();
  const pending = error ? (
    <div role="alert" className="error">
      {t(error)}{" "}
      <button className="subBtn" onClick={() => repeat((n) => n + 1)}>
        {t("tryAgain")}
      </button>
    </div>
  ) : !boards.length ? (
    <Loader small />
  ) : null;
  return { boards, pending };
}
function ReplayNote() {
  const { t } = useUI();
  return (
    <p className="notice">
      <LockKeyhole size={15} />
      {t("replay")}
    </p>
  );
}
function useDemo(save: (demo: Replay | null) => void, start = false) {
  const worker = useRef<Worker | null>(null);
  const timer = useRef(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [watch, setWatch] = useState(start);
  function stop() {
    worker.current?.terminate();
    worker.current = null;
    clearTimeout(timer.current);
  }
  function cancel() {
    stop();
    setProgress(null);
  }
  useEffect(() => () => stop(), []);
  function read(file: File, expected: Verification) {
    stop();
    setError(null);
    setProgress(0);
    const fail = (key: Key) => {
      cancel();
      setError(key);
    };
    try {
      const job = new Worker(
        new URL("./replay/read.worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.current = job;
      timer.current = window.setTimeout(() => fail("parseTime"), 180000);
      job.onerror = () => fail("broken");
      job.onmessageerror = () => fail("broken");
      job.onmessage = ({ data }: { data: Update }) => {
        if (job !== worker.current) return;
        if ("progress" in data) setProgress(data.progress);
        else if ("error" in data) fail(data.error);
        else {
          cancel();
          save(data.result);
          setWatch(true);
        }
      };
      job.postMessage({ file, expected });
    } catch {
      fail("broken");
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
          href={url(row)}
          rel="noopener noreferrer"
          target="_blank"
          title={t("room") + " · " + row.map + " · " + score(row)}
        >
          {t("demoRoom")} <ExternalLink size={15} />
        </a>
        <button
          className={compact ? "bringFile" : "primary"}
          onClick={() => input.current?.click()}
        >
          <FileVideo size={17} />
          {t("importDemo")}
        </button>
      </div>
      <small>{t(expired ? "oldDemo" : "demoSteps")}</small>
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
  pasted,
  onScores,
  initial,
  row,
  id,
  close,
  compare,
  cached,
  save,
}: {
  pasted?: PerformanceBoard;
  onScores: (next: PerformanceBoard | null) => void;
  initial?: Visit;
  cached?: Replay;
  save: (data: Replay | null) => void;
  row: Match;
  id: string;
  close: () => void;
  compare?: () => void;
}) {
  const { t, lang } = useUI();
  const { boards, pending } = useBoards([row]);
  const [index, setIndex] = useState(0);
  const rounds = boards[0]?.boards ?? [];
  const b = rounds[index];
  const expected = boards[0]?.local;
  const demo = useDemo(save, !!initial);
  const mine = (players: Member[]) => players.some((m) => m.id === id);
  const teams = (b?.teams ?? [])
    .map((team) => ({
      ...team,
      players: team.players.map((p) => {
        const history =
          p.id === id && rounds.length === 1 && !row.series ? row : undefined;
        return {
          ...p,
          rating: p.rating ?? history?.rating ?? pasted?.[p.id]?.rating,
          swing: p.swing ?? history?.swing ?? pasted?.[p.id]?.swing,
        };
      }),
    }))
    .sort((a, b) => Number(mine(b.players)) - Number(mine(a.players)));
  const me = teams.flatMap((m) => m.players).find((m) => m.id === id);
  if (demo.progress !== null)
    return (
      <Dialog key="loading" wide close={close} title={t("reading")}>
        <section className="importing">
          <Loader small />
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
            game={cached}
            initial={initial}
            compare={compare}
            back={() => demo.setWatch(false)}
            clear={() => {
              save(null);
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
      {me && expected?.owner === id && (
        <>
          {cached ? (
            <div className="fileRow">
              <button className="primary" onClick={() => demo.setWatch(true)}>
                <Play size={16} />
                {t("film")}
              </button>
              <small>
                {t("fileReady")} · {t("scopeLocal")}
              </small>
            </div>
          ) : (
            <DemoSource row={row} read={(file) => demo.read(file, expected)} />
          )}
          {demo.error && (
            <div className="error" role="alert">
              {t(demo.error)}
            </div>
          )}
        </>
      )}
      {me && (
        <div className="metrics mini">
          <div className="metric">
            <span>FACEIT Rating</span>
            <Rating v={me.rating} />
          </div>
          <div className="metric">
            <span>Round Swing</span>
            <Swing v={me.swing} />
          </div>
          <Metric label={t("entry")} value={entry(me)} />
          <Metric label={t("utility")} value={fmt(me.utility)} />
          <Metric label={t("flashed")} value={fmt(me.flashed)} />
        </div>
      )}
      {b && (
        <Teams
          teams={teams}
          id={id}
          room={url(row)}
          pasted={!!pasted}
          save={onScores}
          canPaste={
            !!me &&
            !row.series &&
            rounds.length === 1 &&
            teams.length === 2 &&
            teams.every((t) => t.players.length === 5)
          }
        />
      )}
      {expected?.owner !== id && <ReplayNote />}
      <div className="actions">
        {(!me || expected?.owner !== id || cached) && <Room row={row} />}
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
function StatLine({ values, label }: { values: string[]; label: string }) {
  return (
    <div className="statLine">
      <b>{values[0]}</b>
      <span>{label}</span>
      <b>{values[1]}</b>
    </div>
  );
}
function Deeper({ rows, id }: { rows: Match[]; id: string }) {
  const { t } = useUI();
  const ordered = rows.slice().sort((a, b) => a.id.localeCompare(b.id));
  const { pending, boards } = useBoards(ordered);
  if (pending) return pending;
  const teams = rows.map(
    (row) =>
      boards[ordered.indexOf(row)].boards
        .find((r) => r.map === row.map)
        ?.teams.find((team) => team.players.some((p) => p.id === id))
        ?.players ?? [],
  );
  const players = teams.map((team) => team.find((p) => p.id === id));
  const totals = teams.map(teamPerformance);
  const pick = (f: (p: Member) => string) =>
    players.map((p) => (p ? f(p) : "—"));
  return (
    <>
      <StatLine values={pick(entry)} label={t("entry")} />
      <StatLine values={totals.map((p) => entry(p))} label={t("teamOpening")} />
      <StatLine
        values={totals.map((p) => {
          const rate = ratio(p.entries, p.attempts);
          return rate === null ? "—" : pct(rate * 100);
        })}
        label={t("teamOpeningRate")}
      />
      <StatLine values={pick((p) => fmt(p.utility))} label={t("utility")} />
      <StatLine
        values={players.map((p, i) =>
          fmt(ratio(p?.utility ?? null, rows[i].rounds), 1),
        )}
        label={t("utility") + " · " + t("perRound")}
      />
      <StatLine values={pick((p) => fmt(p.flashed))} label={t("flashed")} />
    </>
  );
}

type Groups = ReturnType<typeof mapGroups>;
type StoreReplay = (game: Replay | null, key: string, keep?: string) => void;
function PairInput({
  match,
  other,
  id,
  save,
}: {
  match: Match;
  other: Match;
  id: string;
  save: StoreReplay;
}) {
  const { t } = useUI();
  const { boards, pending } = useBoards([match]);
  const demo = useDemo((game) => save(game, match.id, other.id));
  const local = boards[0]?.local;
  if (pending) return <div className="pairPending">{pending}</div>;
  if (!local || local.owner !== id) return <small>{t("notOwn")}</small>;
  return (
    <>
      {demo.progress === null ? (
        <DemoSource
          compact
          row={match}
          read={(file) => demo.read(file, local)}
        />
      ) : (
        <button className="bringFile" onClick={demo.cancel}>
          <LoaderCircle size={15} className="spin" />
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
  const [map, pickMap] = useState(start?.map ?? cachedPair?.name ?? "");
  const [first, pickFirst] = useState(start?.id ?? "");
  const [second, pickSecond] = useState("");
  const [deep, showDeep] = useState(false);
  const current = pairs.find((g) => g.name === map) ?? pairs[0];
  if (!current) return <div className="empty">{t("noPair")}</div>;
  const options = current.list.filter(only);
  const a =
    options.find((m) => m.id === first) ??
    options.find((m) => m.win && cache.has(m.id)) ??
    options.find((m) => m.win)!;
  const b =
    options.find((m) => m.id === second && same(a, m)) ??
    options.find((m) => same(a, m) && cache.has(m.id)) ??
    options.find((m) => same(a, m))!;
  const rows = [a, b];
  const win = a.win ? a : b,
    loss = a.win ? b : a;
  const delta = loss.adr != null && win.adr != null ? loss.adr - win.adr : 0;
  const metrics: [string, (m: Match) => string][] = [
    [t("rounds"), (m) => fmt(m.rounds)],
    ["FACEIT Rating", (m) => fmt(m.rating ?? null, 2)],
    ["Round Swing", (m) => signedPercent(m.swing)],
    ["K / D / A", kdaLine],
    ["K/D", (m) => fmt(kd(m), 2)],
    ["KDA", (m) => fmt(kda(m), 2)],
    ["ADR", (m) => fmt(m.adr, 1)],
    ["HS", (m) => pct(m.hs)],
  ];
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
              <Heatmaps
                a={cache.get(a.id)!}
                b={cache.get(b.id)!}
                onJump={(i, v) => open(rows[i], v)}
                titles={rows.map((m) => result(m, t) + " · " + score(m))}
              />
            </Suspense>
          ) : (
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
                    ) : (
                      <PairInput
                        key={m.id + rows[1 - i].id}
                        match={m}
                        other={rows[1 - i]}
                        save={save}
                        id={id}
                      />
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
        {metrics.map(([label, func]) => (
          <StatLine key={label} label={label} values={rows.map(func)} />
        ))}
        {deep ? (
          <Deeper key={[a.id, b.id].sort().join(":")} rows={rows} id={id} />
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
  pending: boolean;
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
  const [pasted, setPasted] = useState(
    () => new Map<string, PerformanceBoard>(),
  );
  const matches = useMemo(
    () =>
      data.matches.map((row) => {
        const stats = pasted.get(row.id)?.[player.id];
        return stats
          ? {
              ...row,
              rating: row.rating ?? stats.rating,
              swing: row.swing ?? stats.swing,
            }
          : row;
      }),
    [data.matches, pasted, player.id],
  );
  const [cache, setCache] = useState<Cache>(() => new Map());
  function save(game: Replay | null, key = selected?.id, keep?: string) {
    if (!key) return;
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
          <Level player={player} />
        </div>
        {matches.length > 0 && (
          <div className="streak">
            <small>{t("recent")}</small>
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
                      "—"
                    ) : m.win ? (
                      <Check size={16} strokeWidth={3} />
                    ) : (
                      <X size={15} strokeWidth={2.75} />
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
      {mode !== "compare" && (
        <>
          <section className="metrics summaryMetrics">
            <div className="metric ratingSummary">
              <span>
                FACEIT Rating{player.swing30 != null ? " · Swing" : ""}
              </span>
              {player.rating30 != null ? (
                <div className="profileScores">
                  <Rating v={player.rating30} />
                  {player.swing30 != null && <Swing v={player.swing30} />}
                </div>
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
                  FACEIT <ExternalLink size={13} />
                </a>
              )}
              <small>
                {player.rating30 != null ? t("last30") : t("profileScore")}
              </small>
            </div>
            <Metric label={t("matchesShort")} value={String(shown.length)} />
            <Metric label={t("rate")} value={pct(s.winrate)} />
            <Metric label="AVG" value={fmt(s.avg, 1)} />
            <Metric label="K/D" value={fmt(s.kd, 2)} />
            <Metric label="KDA" value={fmt(s.kda, 2)} />
            <Metric label="ADR" value={fmt(s.adr, 1)} />
          </section>
          <div className="scope">
            <span>
              {t("shown")} {shown.length} / {matches.length} · {t("sample")}{" "}
              {Math.min(s.covered, s.damaged)}
              {player.checked && (
                <small className="snap">
                  {" "}
                  · {t("checked")} FACEIT ·{" "}
                  {new Date(player.checked).toLocaleDateString(lang)}
                </small>
              )}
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
            <section className="surface list">
              <div className="row titles">
                <span>{t("map")}</span>
                <span>{t("result")}</span>
                <span>{t("score")}</span>
                <span>K / D / A</span>
                <span>K/D</span>
                <span>ADR</span>
                <span>HS</span>
                <span>Rating</span>
                <span>Swing</span>
              </div>
              {shown.map((m) => (
                <button className="row game" key={m.id} onClick={() => open(m)}>
                  <span className="map">
                    {m.map || (m.series ? t("series") : "CS2")}
                    <time>{date(m, lang)}</time>
                  </span>
                  <Flag row={m} />
                  <strong>{score(m)}</strong>
                  <span>{kdaLine(m)}</span>
                  <span>{fmt(kd(m), 2)}</span>
                  <span>{fmt(m.adr, 1)}</span>
                  <span>{pct(m.hs)}</span>
                  <span className="gameRating">
                    <span className="statLabel">Rating </span>
                    <Rating v={m.rating} />
                  </span>
                  <span className="gameSwing">
                    <span className="statLabel">Swing </span>
                    <Swing v={m.swing} />
                  </span>
                  <ChevronRight size={17} />
                </button>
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
      {pending && <Loader small />}
      {data.next && (
        <button className="subBtn more" disabled={pending} onClick={more}>
          {pending ? (
            <LoaderCircle size={17} className="spin" />
          ) : (
            <ChevronDown size={17} />
          )}
          {t("more")}
        </button>
      )}
      {selected && (
        <Scoreboard
          save={(g) => save(g)}
          initial={initial}
          cached={cache.get(selected.id)}
          row={matches.find((m) => m.id === selected.id) ?? selected}
          pasted={pasted.get(selected.id)}
          onScores={(scores) =>
            setPasted((current) => {
              const next = new Map(current);
              if (scores) next.set(selected.id, scores);
              else next.delete(selected.id);
              return next;
            })
          }
          id={player.id}
          close={() => open(null)}
          compare={comparable(selected) ? () => compare(selected) : undefined}
        />
      )}
      {help && (
        <Dialog title={t("metrics")} close={() => explain(false)}>
          <p>{t("formulas")}</p>
          <br />
          <p>
            {t("ratingHelp")} {player.checked ? t("manualGuide") : ""}
          </p>
          <p>{t("swingHelp")}</p>
          <p className="ratingHelp">
            <Rating v={0.89} />
            <Rating v={0.9} />
            <Rating v={1.3} />
            <Rating v={1.8} />
          </p>
        </Dialog>
      )}
    </>
  );
}
