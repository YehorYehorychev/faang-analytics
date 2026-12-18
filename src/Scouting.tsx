import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { directoryPicker, fileStamp, findDemos } from "./replay/demoFolder";
import { ArrowUpRight, Check, FileVideo, X } from "lucide-react";
import { message, type Key } from "./i18n";
import type { LobbyData, ScoutGame, ScoutReview } from "./lobby";
import { Dropdown, request, useUI } from "./ui";
import { useField } from "./replay/Field";
import { HistoricalTeam } from "./HistoricalTeam";
import { defaults, drawHeat, heat } from "./replay/heat";
import { H, W, nameOf, slug } from "./replay/map";
import { DemoError, readDemo } from "./replay/readDemo";
import {
  candidates,
  pistolForecast,
  historicalTeams,
  previousGame,
  fullLineup,
  checkpoints,
  scoutReport,
  type Scouted,
  type Period,
} from "./replay/scouting";
import "./scouting.css";

type Source = NonNullable<LobbyData["scouting"]>;
type Report = ReturnType<typeof scoutReport>;
const title = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
const roomLink = (id: string) => "https://www.faceit.com/en/cs2/room/" + id;
function useLabels() {
  const { lang } = useUI();
  return (en: string, ru: string, uk: string) =>
    lang === "en" ? en : lang === "ru" ? ru : uk;
}

function ScoutMap({ report, focus }: { report: Report; focus: number }) {
  const l = useLabels();
  const { replay, roster } = report;
  const { level, bg, caption, project } = useField(replay);
  const canvas = useRef<HTMLCanvasElement>(null);
  const density = useMemo(
    () => heat(replay, { ...defaults, player: focus }, project, level),
    [replay, focus, project, level],
  );
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    drawHeat(ctx, bg, density, density.peak);
  }, [bg, density]);
  const label =
    focus < 0
      ? l("All opponents", "Все соперники", "Усі суперники")
      : roster[focus].name;
  return (
    <div className="scoutMap">
      <div>
        <strong>{label}</strong>
        <span>
          {l("Rare", "Редко", "Рідко")} <i /> {l("Often", "Часто", "Часто")}
        </span>
      </div>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        role="img"
        aria-label={
          l("Heatmap", "Тепловая карта", "Теплова мапа") + " · " + label
        }
      />
      {!density.peak && (
        <p>
          {l(
            "No positions in this view",
            "Нет позиций для этого фильтра",
            "Немає позицій для цього фільтра",
          )}
        </p>
      )}
      {caption}
    </div>
  );
}

function Lineup({ report }: { report: Report }) {
  const l = useLabels();
  const { total, rows, supported } = report.formations;
  const estimated = !total && supported && report.replay.rounds.length > 0;
  const sums = estimated ? report.estimate : report.formations.sums;
  return (
    <div className="scoutShape">
      <h3>
        {estimated
          ? l(
              "Individual estimate",
              "По личным данным игроков",
              "Оцінка за окремими гравцями",
            )
          : l("Full lineup", "Полный состав", "Повний склад")}{" "}
        <span>
          {estimated
            ? l("Players", "Игроки", "Гравці") +
              " · " +
              report.roster.filter((p) => p.spots.length).length +
              "/5"
            : l("Rounds", "Раунды", "Раунди") + " · " + total}
        </span>
      </h3>
      {total > 0 || estimated ? (
        <>
          {supported && (
            <div className="scoutAverages">
              {["A", "Mid", "B", "?"].map((text, i) =>
                i === 3 && !sums[i] ? null : (
                  <div key={text}>
                    <span>{text}</span>
                    <b>{+(sums[i] / (total || 1)).toFixed(1)}</b>
                  </div>
                ),
              )}
            </div>
          )}
          <p>
            {estimated
              ? l(
                  "No shared round. Each player contributes their own zone frequencies.",
                  "Нет общего раунда. Учитываем частоту позиций каждого игрока.",
                  "Немає спільного раунду. Враховуємо частоту позицій кожного гравця.",
                )
              : supported
                ? l(
                    "Average players per round",
                    "В среднем игроков за раунд",
                    "У середньому гравців за раунд",
                  )
                : l("Recorded areas", "Зоны из демо", "Зони із запису")}
          </p>
          {!estimated && (
            <ul>
              {rows.map(([key, count]) => (
                <li key={key}>
                  <strong>{supported ? key : nameOf(key)}</strong>
                  <span>
                    {count} / {total}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {sums[3] > 0 && (
            <p>
              {l(
                "? = no position or unmapped zone",
                "? = нет позиции или зона не определена",
                "? = немає позиції або зону не визначено",
              )}
            </p>
          )}
        </>
      ) : (
        <p>
          {l(
            "No rounds together as five. Individual positions are shown separately.",
            "Нет раундов впятером. Личные позиции показаны отдельно.",
            "Немає раундів уп’ятьох. Особисті позиції показано окремо.",
          )}
        </p>
      )}
    </div>
  );
}

function PistolPanel({
  games,
  records,
  names,
  team,
  map,
}: {
  games: ScoutGame[];
  records: Map<string, Scouted>;
  names: string[];
  team: number;
  map: string;
}) {
  const l = useLabels();
  const [both, setBoth] = useState(false);
  const predictions = useMemo(
    () =>
      [3, 2].map((side) => {
        const report = scoutReport(
          games,
          records,
          names,
          team,
          map,
          side,
          10,
          both ? "pistol" : "first",
          false,
        );
        return { side, ...pistolForecast(report) };
      }),
    [games, records, names, team, map, both],
  );
  return (
    <section className="scoutPistol">
      <h3>
        {l(
          "Round 1 prediction",
          "Прогноз первого раунда",
          "Прогноз першого раунду",
        )}
        <span>
          {l(
            "10 sec after freeze time",
            "Через 10 с после закупки",
            "Через 10 с після закупівлі",
          )}
        </span>
      </h3>
      <div className="pistolMode">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            aria-pressed={both === v}
            onClick={() => setBoth(v)}
          >
            {v ? "R1 + R13" : l("R1 only", "Только R1", "Лише R1")}
          </button>
        ))}
      </div>
      <div className="pistolSides">
        {predictions.map((p) => (
          <div key={p.side}>
            <h4>
              <b>{p.side === 3 ? "CT" : "T"}</b> {p.rounds ? p.shape : "—"}
            </h4>
            <p>
              R1 · {p.firstRounds}{" "}
              {both && " / R13 · " + (p.rounds - p.firstRounds)}
              {" · "}
              {l("As five", "Впятером", "Уп’ятьох")} · {p.together}
            </p>
            {p.rounds ? (
              <ul>
                {p.players.map((player, i) => (
                  <li key={i}>
                    <b>{player.name}</b>
                    <span>
                      {player.tied
                        ? l("Tied", "Поровну", "Порівну")
                        : player.area
                          ? nameOf(player.area)
                          : "—"}
                    </span>
                    <strong>
                      {player.area ? player.hits + " / " + player.total : "—"}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {l(
                  "No samples for this side. Try both pistols.",
                  "Нет данных за эту сторону. Попробуй обе пистолетки.",
                  "Немає даних за цю сторону. Спробуй обидві пістолетки.",
                )}
              </p>
            )}
          </div>
        ))}
      </div>
      <p>
        {l(
          "Each player gets one vote for their most frequent area across all imported matches on this map. Counts show observations. Ties, unmapped lanes and missing positions count as ?. A small sample is tentative.",
          "Берём самую частую зону каждого игрока во всех загруженных матчах карты. Дробь показывает число наблюдений. При равенстве, неизвестной зоне или пропуске ставим ?. На малой выборке прогноз ненадёжен.",
          "Для кожного гравця беремо найчастішу зону з усіх імпортованих ігор цієї мапи. Дріб показує кількість спостережень. За нічиєї, невідомого напрямку або пропуску ставимо ?. На малій вибірці прогноз ненадійний.",
        )}
      </p>
    </section>
  );
}

function RoomQueue({ games }: { games: ScoutGame[] }) {
  const l = useLabels();
  const [opened, setOpened] = useState(() => new Set<string>());
  const pending = games.filter((g) => !opened.has(g.id));
  const next = pending[0];
  if (!games.length) return null;
  if (!next)
    return (
      <button className="subBtn" onClick={() => setOpened(new Set())}>
        {l(
          "Restart room queue",
          "Начать очередь заново",
          "Почати чергу заново",
        )}
      </button>
    );
  return (
    <button
      className="subBtn scoutNext"
      onClick={() => {
        window.open(roomLink(next.id), "_blank", "noopener,noreferrer");
        setOpened((prev) => new Set(prev).add(next.id));
      }}
      title={new Date(next.at).toLocaleString()}
    >
      {l("Next FACEIT room", "Следующее лобби FACEIT", "Наступне лобі FACEIT")}{" "}
      · {next.slots.length}/5 <ArrowUpRight size={16} />
    </button>
  );
}

function FolderImport({
  ids,
  busy,
  onFiles,
}: {
  ids: string[];
  busy: boolean;
  onFiles: (files: File[]) => Promise<boolean>;
}) {
  const l = useLabels();
  const [folder, setFolder] = useState<FileSystemDirectoryHandle>();
  const [failed, setFailed] = useState(false);
  const picker = directoryPicker();
  const pending = useEffectEvent(() => (busy ? [] : ids));
  const submit = useEffectEvent(async (files: File[]) =>
    busy ? true : onFiles(files),
  );
  useEffect(() => {
    if (!folder) return;
    const controller = new AbortController();
    const { signal } = controller;
    const seen = new Map<string, string>();
    let timer: number;
    async function poll(directory: FileSystemDirectoryHandle) {
      try {
        const files = await findDemos(directory, pending(), seen, signal);
        if (signal.aborted) return;
        const current = new Set(pending());
        const ready = files.filter(({ id }) => current.has(id));
        if (ready.length) {
          for (const { id, file } of ready) seen.set(id, fileStamp(file));
          const keepGoing = await submit(ready.map((item) => item.file));
          if (signal.aborted) return;
          if (!keepGoing) {
            setFolder(undefined);
            return;
          }
        }
        timer = window.setTimeout(() => void poll(directory), 5000);
      } catch {
        if (!signal.aborted) {
          setFolder(undefined);
          setFailed(true);
        }
      }
    }
    void poll(folder);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [folder]);
  if (!picker) return null;
  async function choose() {
    setFailed(false);
    if (folder) {
      setFolder(undefined);
      return;
    }
    try {
      const selected = await picker!({ mode: "read", startIn: "downloads" });
      setFolder(selected);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setFailed(true);
    }
  }
  return (
    <div className="scoutFolder">
      <button
        className="subBtn"
        aria-pressed={!!folder}
        onClick={() => void choose()}
      >
        {folder
          ? l("Stop watching", "Остановить поиск", "Зупинити пошук")
          : l("Watch folder", "Следить за папкой", "Стежити за папкою")}
      </button>
      <p role="status">
        {failed
          ? l(
              "Cannot read folder. Select demos manually.",
              "Нет доступа к папке. Выбери демки вручную.",
              "Немає доступу до папки. Вибери демки вручну.",
            )
          : folder
            ? l(
                "Watching for matching downloads on this map",
                "Ищу скачанные демки этой карты",
                "Шукаю завантажені демки цієї мапи",
              ) +
              " · " +
              folder.name
            : l(
                "Choose a folder once. Use Watch Demo in FACEIT. Matching files are analyzed as they arrive.",
                "Выбери папку и нажимай Watch Demo на FACEIT. Новые демки из списка обрабатываются автоматически.",
                "Вибери папку й натискай Watch Demo на FACEIT. Нові демки зі списку обробляються автоматично.",
              )}
      </p>
    </div>
  );
}

function Results({
  games,
  records,
  names,
  team,
  map,
}: {
  games: ScoutGame[];
  records: Map<string, Scouted>;
  names: string[];
  team: number;
  map: string;
}) {
  const l = useLabels();
  const [side, setSide] = useState(3);
  const [second, setSecond] = useState(10);
  const [period, setPeriod] = useState<Period>("pistol");
  const [focus, setFocus] = useState(-1);
  const [onlyFull, setTogether] = useState<boolean>();
  const hasFull = games.some((g) => fullLineup(g, records.get(g.id), team));
  const together = hasFull && (onlyFull ?? true);
  const analyze = useMemo(
    () => (s: number, p: Period) =>
      scoutReport(games, records, names, team, map, s, second, p, together),
    [games, records, names, team, map, second, together],
  );
  const openers = useMemo(
    () =>
      [3, 2].flatMap((s) =>
        (["pistol", "second", "third"] as const).map((p) => ({
          s,
          p,
          report: analyze(s, p),
        })),
      ),
    [analyze],
  );
  const report = useMemo(
    () =>
      openers.find((r) => r.s === side && r.p === period)?.report ??
      analyze(side, period),
    [openers, side, period, analyze],
  );
  const periods: Record<Period, string> = {
    first: l("First round · R1", "Первый раунд · R1", "Перший раунд · R1"),
    pistol: l(
      "Pistols · R1 & R13",
      "Пистолетные · 1 и 13",
      "Пістолетні · 1 і 13",
    ),
    second: l("2nd · R2 & R14", "Вторые · 2 и 14", "Другі · 2 і 14"),
    third: l("3rd · R3 & R15", "Третьи · 3 и 15", "Треті · 3 і 15"),
    opening: l(
      "First 3 of each half",
      "Первые 3 в половине",
      "Перші 3 у половині",
    ),
    all: l("All rounds incl. OT", "Все раунды с ОТ", "Усі раунди з ОТ"),
  };
  return (
    <>
      <PistolPanel
        games={games}
        records={records}
        names={names}
        team={team}
        map={map}
      />
      <h3>
        {l(
          "Historical positions",
          "Позиции в прошлых матчах",
          "Позиції в попередніх матчах",
        )}
      </h3>
      <div className="scoutFilters">
        <div>
          {[3, 2].map((s) => (
            <button
              key={s}
              aria-pressed={s === side}
              onClick={() => setSide(s)}
            >
              {s === 3 ? "CT" : "T"}
            </button>
          ))}
        </div>
        <Dropdown
          aria-label={l("Rounds", "Раунды", "Раунди")}
          value={period}
          onChange={(e) => setPeriod(e.target.value as Period)}
        >
          {Object.entries(periods).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Dropdown>
        <Dropdown
          aria-label={l(
            "After freeze time",
            "После закупки",
            "Після закупівлі",
          )}
          value={second}
          onChange={(e) => setSecond(+e.target.value)}
        >
          {checkpoints.map((s) => (
            <option key={s} value={s}>
              {s} {l("sec", "с", "с")}
            </option>
          ))}
        </Dropdown>
        <label>
          <input
            type="checkbox"
            disabled={!hasFull}
            checked={together}
            onChange={(e) => setTogether(e.target.checked)}
          />
          {l("Five together only", "Только впятером", "Лише вп’ятьох")}
        </label>
      </div>
      {hasFull && report.formations.supported && (
        <section className="scoutOpening">
          <h3>
            {periods.opening}
            <span>
              {l(
                "Most common setup · rounds",
                "Частая схема · раунды",
                "Найчастіша схема · раунди",
              )}{" "}
              · {second} {l("sec", "с", "с")}
            </span>
          </h3>
          <div>
            {openers.map(({ s, p, report: r }) => {
              const { total, rows } = r.formations;
              const [best, next] = rows;
              const tied = next && next[1] === best[1];
              return (
                <button
                  key={s + p}
                  aria-pressed={side === s && period === p}
                  onClick={() => {
                    setSide(s);
                    setPeriod(p);
                    setFocus(-1);
                  }}
                >
                  <span>
                    <b>{s === 3 ? "CT" : "T"}</b> {periods[p]}
                  </span>
                  <strong>
                    {!best
                      ? "—"
                      : tied
                        ? l("Tied", "Поровну", "Порівну")
                        : best[0]}
                  </strong>
                  <small>
                    {best?.[1] ?? 0} / {total}
                  </small>
                </button>
              );
            })}
          </div>
          {openers.some((o) => o.report.formations.sums[3] > 0) && (
            <p>
              {l(
                "? = missing position or unclassified zone",
                "? = нет позиции или зона не определена",
                "? = немає позиції або зону не визначено",
              )}
            </p>
          )}
        </section>
      )}
      <div className="scoutGrid">
        <ScoutMap report={report} focus={focus} />
        <div>
          <Lineup report={report} />
          <div className="scoutRoster">
            <h3>
              {l(
                "Most frequent position",
                "Частая позиция",
                "Найчастіша позиція",
              )}
              <button onClick={() => setFocus(-1)} aria-pressed={focus === -1}>
                {l("All", "Все", "Усі")}
              </button>
            </h3>
            {report.roster.map((p, i) => (
              <button
                key={p.slot}
                aria-pressed={focus === i}
                onClick={() => setFocus(focus === i ? -1 : i)}
              >
                <b>{p.name}</b>
                <span>{p.place ? nameOf(p.place) : "—"}</span>
                <strong>
                  {p.spots.length && p.place
                    ? p.hits + " / " + p.spots.length
                    : "—"}
                </strong>
              </button>
            ))}
          </div>
          <p>
            {l(
              "Choose a player to isolate their heatmap. Counts show rounds in the top zone out of observed positions.",
              "Выбери игрока для его карты. Счётчик показывает раунды в частой зоне из раундов с позицией.",
              "Вибери гравця для його мапи. Лічильник показує раунди в найчастішій зоні з усіх раундів із позицією.",
            )}
          </p>
        </div>
      </div>
      <p>
        {l(
          "One snapshot per round after freeze time. Full lineup counts only rounds played together on the same side. Missing players are not assigned a position.",
          "Один снимок за раунд после закупки. Для полного состава учитываем только совместные раунды на одной стороне. Пропуски не заполняем.",
          "Один знімок за раунд після закупівлі. Для повного складу враховуємо тільки спільні раунди на одному боці. Пропуски не заповнюємо.",
        )}
      </p>
    </>
  );
}

export default function Scouting({
  data,
  source,
  own,
  active,
}: {
  data: LobbyData;
  source: Source;
  own: number | null;
  active: boolean;
}) {
  const l = useLabels();
  const { lang, t } = useUI();
  const input = useRef<HTMLInputElement>(null);
  const task = useRef<AbortController | null>(null);
  const [chosen, choose] = useState("");
  const [records, setRecords] = useState(() => new Map<string, Scouted>());
  const [view, setView] = useState("");
  const opener = useRef<HTMLButtonElement | null>(null);
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState(() => new Map<string, Key>());
  const [skipped, setSkipped] = useState(0);
  const maps = [
    ...new Set(
      [
        source.pick,
        ...data.maps.map((m) => slug(m.map)),
        ...source.games.map((g) => g.map),
      ].filter(Boolean),
    ),
  ];
  const map = maps.includes(chosen) ? chosen : maps[0];
  const team = own === 0 ? 1 : 0;
  const names = useMemo(
    () => data.teams[team].players.map((p) => p.name),
    [data.teams, team],
  );
  const games = useMemo(
    () => candidates(source.games, data.id, data.cutoff, team, map),
    [source, data.id, data.cutoff, team, map],
  );
  const done = games.filter((g) => records.has(g.id)).length;
  const viewedGame = games.find((g) => g.id === view);
  const viewedRecord = records.get(view);
  useEffect(() => () => task.current?.abort(), []);
  function cancel() {
    task.current?.abort();
    task.current = null;
    setProgress("");
  }
  async function load(files: File[]) {
    if (!files.length || task.current || own === null) return false;
    const batch = new Map<string, File>();
    for (const file of files) {
      const id = games.find((g) =>
        file.name.toLowerCase().startsWith(g.id),
      )?.id;
      if (id && !records.has(id) && !batch.has(id)) batch.set(id, file);
    }
    setSkipped(files.length - batch.size);
    setErrors(new Map());
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    let i = 0;
    try {
      for (const [match, file] of batch) {
        const label = ++i + " / " + batch.size;
        setProgress(label);
        try {
          const { review, slots } = await request<ScoutReview>(
            { type: "scout", room: data.id, match },
            signal,
          );
          const g = games.find((g) => g.id === match)!;
          if (
            !review ||
            slug(review.map) !== map ||
            slots.length !== 10 ||
            !g.slots.every((s) => slots.includes(s))
          )
            throw new DemoError("mismatch");
          const parsed = await readDemo(
            file,
            review,
            signal,
            (n) => setProgress(label + " · " + n + "%"),
            "positions",
          );
          if (signal.aborted) return false;
          if (!("snapshots" in parsed)) throw new DemoError("broken");
          setRecords((prev) =>
            new Map(prev).set(match, {
              slots,
              names: review.names,
              rounds: parsed.snapshots,
              score: review.score,
            }),
          );
        } catch (e) {
          if (signal.aborted) return false;
          const key = e instanceof DemoError ? e.key : message(e);
          setErrors((prev) => new Map(prev).set(match, key));
          if (["denied", "setup", "limit"].includes(key)) return false;
        }
      }
      return true;
    } finally {
      if (!signal.aborted) {
        task.current = null;
        setProgress("");
      }
    }
  }
  if (!active) return null;
  if (own === null)
    return (
      <p role="status">
        {l(
          "Choose your team above to see your opponents.",
          "Выбери свою команду выше, чтобы увидеть соперников.",
          "Познач свою команду вище, щоб побачити суперників.",
        )}
      </p>
    );
  const analyzed = l("Analyzed", "Обработано", "Проаналізовано");
  return (
    <section
      className="scouting"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void load(Array.from(e.dataTransfer.files));
      }}
    >
      <header>
        <div>
          <h2>{data.teams[team].name}</h2>
          <p role="status">
            {analyzed}{" "}
            <b>
              {done} / {games.length}
            </b>{" "}
            ·{" "}
            {map === source.pick
              ? l("FACEIT pick", "Выбор FACEIT", "Вибір FACEIT")
              : l("Manual map", "Карта вручную", "Мапу вибрано вручну")}
          </p>
        </div>
        {maps.length > 0 && (
          <Dropdown
            aria-label={l("Map", "Карта", "Мапа")}
            disabled={!!progress}
            value={map}
            onChange={(e) => {
              choose(e.target.value);
              setView("");
              setSkipped(0);
            }}
          >
            {maps.map((m) => (
              <option key={m} value={m}>
                {title(m)}
              </option>
            ))}
          </Dropdown>
        )}
        <input
          ref={input}
          hidden
          type="file"
          multiple
          accept=".zst,.gz,.zip,.dem"
          onChange={(e) => {
            void load(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        {progress ? (
          <button className="subBtn" onClick={cancel}>
            {progress} · {t("cancel")}
          </button>
        ) : (
          <button
            className="scoutImport"
            disabled={!games.length}
            onClick={() => input.current?.click()}
          >
            <FileVideo size={18} />
            {l("Select demos", "Выбрать демки", "Вибрати демки")}
          </button>
        )}
      </header>
      {games.length > 0 && (
        <div className="scoutTools">
          <RoomQueue
            key={team + map}
            games={games.filter((g) => !records.has(g.id))}
          />
          <FolderImport
            key={data.id + team + map}
            ids={games.filter((g) => !records.has(g.id)).map((g) => g.id)}
            busy={!!progress}
            onFiles={load}
          />
        </div>
      )}
      {skipped > 0 && (
        <p role="status">
          {l(
            "Duplicates or outside selection",
            "Повторы или вне выборки",
            "Дублікати або поза вибіркою",
          )}{" "}
          · {skipped}
        </p>
      )}
      {games.some((g) => errors.has(g.id)) && (
        <p role="alert">
          {[
            ...new Set(
              games.flatMap((g) =>
                errors.has(g.id) ? [t(errors.get(g.id)!)] : [],
              ),
            ),
          ].join(" · ")}
        </p>
      )}
      {done > 0 && (
        <Results
          key={team + map}
          games={games}
          records={records}
          names={names}
          team={team}
          map={map}
        />
      )}
      {viewedGame && viewedRecord && (
        <HistoricalTeam
          key={team + view}
          game={viewedGame}
          data={viewedRecord}
          team={team}
          l={l}
          close={() => {
            setView("");
            opener.current?.focus();
          }}
        />
      )}
      {games.length > 0 ? (
        <div className="scoutSources">
          <h3>
            {l("Previous matches", "Прошлые матчи", "Попередні матчі")} ·{" "}
            {title(map)}
          </h3>
          <p>
            {l(
              "Open a room, click Watch Demo and drop the original file here. Files stay in your browser. Results clear when you leave this room or reload.",
              "Открой лобби, нажми Watch Demo и перетащи сюда исходный файл. Файлы остаются в браузере. При выходе из лобби или перезагрузке результаты очищаются.",
              "Відкрий лобі, натисни Watch Demo та перетягни сюди оригінальний файл. Файли залишаються у браузері. Вихід із лобі або перезавантаження очистить результати.",
            )}
          </p>
          <ul>
            {games.map((g) => {
              const record = records.get(g.id);
              const past = record && previousGame(g, record, team);
              const teams = record ? historicalTeams(g, record, team) : [];
              const players =
                teams.length === 1
                  ? teams[0].players.filter((p) => p.current).map((p) => p.name)
                  : g.slots.map((i) => names[i % 5]);
              return (
                <li key={g.id}>
                  <time dateTime={new Date(g.at).toISOString()}>
                    {new Date(g.at).toLocaleString(lang, {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                  <b>{players.length}/5</b>
                  <span>
                    {players.join(" · ")}
                    {past?.score && (
                      <strong>
                        {" "}
                        · {past.score.join("–")} · R1{" "}
                        {past.side === 3 ? "CT" : "T"}
                      </strong>
                    )}
                  </span>
                  <div>
                    {record && (
                      <button
                        disabled={!!progress}
                        aria-label={
                          analyzed +
                          " · " +
                          l("Remove", "Удалить", "Прибрати") +
                          " " +
                          g.id
                        }
                        onClick={() => {
                          if (view === g.id) setView("");
                          setRecords((prev) => {
                            const next = new Map(prev);
                            next.delete(g.id);
                            return next;
                          });
                        }}
                      >
                        <Check size={16} />
                        {analyzed}
                        <X size={15} />
                      </button>
                    )}
                    {teams.length > 0 && (
                      <button
                        className="showLineup"
                        aria-expanded={view === g.id}
                        onClick={(e) => {
                          opener.current = e.currentTarget;
                          setView(view === g.id ? "" : g.id);
                        }}
                      >
                        {l("Positions", "Позиции", "Позиції")}
                      </button>
                    )}
                    <a
                      href={roomLink(g.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {errors.has(g.id)
                        ? l("Retry", "Повторить", "Повторити")
                        : "FACEIT"}
                      <ArrowUpRight size={16} />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p>
          {l(
            "No previous matches on this map",
            "Нет прошлых матчей на этой карте",
            "На цій мапі немає попередніх матчів",
          )}
        </p>
      )}
    </section>
  );
}
