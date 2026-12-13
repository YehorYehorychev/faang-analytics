import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  type CSSProperties,
} from "react";
import {
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Map as MapIcon,
  Activity,
  Trash2,
  Maximize,
  Minimize,
  CircleHelp,
  ZoomIn,
  ZoomOut,
  Skull,
  Scan,
  Clock3,
} from "lucide-react";
import type { Replay } from "./types";
import { useUI } from "../ui";
import type { Key } from "../i18n";
import { nameOf, W, H } from "./map";
import { useField } from "./Field";
import {
  heat,
  drawHeat,
  defaults,
  median,
  nearest,
  sharedSites,
  type Visit,
  type Filter,
  type Density,
} from "./heat";
import { draw, interpolate, type Box } from "./radar";
import "./viewer.css";

const time = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const squad = (i: number) => "squad" + Number(i >= 5);
function Choice({
  label,
  v,
  set,
  options,
}: {
  label: Key;
  v: number | string;
  set: (v: string) => void;
  options: [number | string, string][];
}) {
  const { t } = useUI();
  return (
    <select
      value={v}
      aria-label={t(label)}
      onChange={(e) => set(e.target.value)}
    >
      {options.map(([val, text]) => (
        <option value={val} key={val}>
          {text}
        </option>
      ))}
    </select>
  );
}
type Jump = (index: number, item: Visit) => void;
function HeatView({
  bg,
  data,
  max,
  title,
  zone,
  pick,
  centers,
}: {
  centers: ReturnType<typeof sharedSites>;
  bg: HTMLCanvasElement;
  data: Density;
  max: number;
  title: string;
  zone: string;
  pick: (name: string) => void;
}) {
  const { t } = useUI(),
    ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    drawHeat(ref.current!.getContext("2d")!, bg, data, max, centers.get(zone));
  }, [bg, data, max, zone, centers]);
  return (
    <figure>
      <figcaption>
        {title}
        <span>
          {t("rounds")} · {data.count}
        </span>
      </figcaption>
      <div className="thermal">
        <canvas
          width={W}
          height={H}
          ref={ref}
          aria-label={t("heat") + " " + title}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            pick(
              nearest(centers, {
                x: ((e.clientX - r.left) / r.width) * W,
                y: ((e.clientY - r.top) / r.height) * H,
              }),
            );
          }}
        />
        {!data.peak && <b>{t("noEvents")}</b>}
      </div>
    </figure>
  );
}
export function Heatmaps({
  a,
  b,
  titles,
  onJump,
}: {
  a: Replay;
  b?: Replay;
  titles: string[];
  onJump: Jump;
}) {
  const { t } = useUI();
  const [filter, change] = useState<Filter>(defaults);
  const [chosen, pick] = useState("");
  function update(values: Partial<Filter>) {
    change((old) => ({ ...old, ...values }));
    pick("");
  }
  const { bg, project, caption, level } = useField(a, b);
  const views = useMemo(
    () =>
      [a, ...(b ? [b] : [])].map((game) => heat(game, filter, project, level)),
    [a, b, filter, project, level],
  );
  const max = Math.max(...views.map((v) => v.peak));
  const centers = useMemo(() => sharedSites(views), [views]);
  const zones = [...centers.keys()];
  const share = (z: string, i: number) =>
    (views[i]?.sites.get(z)?.first.length ?? 0) / (views[i]?.count || 1);
  const diff = (z: string) => Math.abs(share(z, 0) - share(z, 1));
  zones.sort((x, y) => diff(y) - diff(x) || x.localeCompare(y));
  const zone = zones.includes(chosen) ? chosen : zones[0];
  const comparable = b && views.every((v) => v.count > 0);
  return (
    <section className={"heatPanel" + (b ? " paired" : "")}>
      {b && (
        <div className="compareLens">
          <div className="teamLens" role="group" aria-label={t("team")}>
            {(["mine", "enemy", "both"] as const).map((key, i) => {
              const group = i === 2 ? -1 : i;
              return (
                <button
                  key={key}
                  aria-pressed={filter.player < 0 && filter.group === group}
                  onClick={() => update({ group, player: -1 })}
                >
                  {t(key)}
                </button>
              );
            })}
          </div>
          <div className="layerLens" role="group" aria-label={t("layer")}>
            {(["presence", "contact", "kills", "deaths"] as const).map(
              (kind) => (
                <button
                  key={kind}
                  aria-pressed={filter.kind === kind}
                  onClick={() => update({ kind })}
                >
                  {t(kind)}
                </button>
              ),
            )}
          </div>
        </div>
      )}
      <div className="choices">
        <Choice
          label="side"
          v={filter.side}
          set={(s) => update({ side: +s })}
          options={[
            [0, t("side") + " · T + CT"],
            [2, t("side") + " · T"],
            [3, t("side") + " · CT"],
          ]}
        />
        {!b && (
          <Choice
            label="team"
            v={filter.group}
            set={(s) => update({ group: +s, player: -1 })}
            options={[
              [-1, t("both")],
              [0, t("mine")],
              [1, t("enemy")],
            ]}
          />
        )}
        <Choice
          label="player"
          v={filter.player}
          set={(s) => update({ player: +s, group: +s === 10 ? 0 : -1 })}
          options={[
            [-1, t("whole")],
            [10, t("meOnly")],
            ...(b
              ? []
              : a.names.map((n, i): [number, string] => [
                  i,
                  i + 1 + " · " + n,
                ])),
          ]}
        />
        {!b && (
          <Choice
            label="layer"
            v={filter.kind}
            set={(s) => update({ kind: s as Filter["kind"] })}
            options={(["presence", "contact", "kills", "deaths"] as const).map(
              (k) => [k, t(k)],
            )}
          />
        )}
        <Choice
          label="period"
          v={filter.until}
          set={(s) => update({ until: +s })}
          options={[
            [0, t("wholeround")],
            ...[15, 30, 60].map((v): [number, string] => [
              v,
              t("firstSeconds") + " " + time(v),
            ]),
          ]}
        />
        {filter.kind === "presence" && (
          <button
            className="flowToggle"
            aria-pressed={!!filter.arrows}
            onClick={() => change((old) => ({ ...old, arrows: !old.arrows }))}
          >
            <ArrowRight size={16} />
            {t("flow")}
          </button>
        )}
      </div>
      {filter.kind === "presence" && filter.arrows && (
        <p className="contactNote">{t("flowHelp")}</p>
      )}
      {filter.kind === "contact" && (
        <p className="contactNote">{t("contactNote")}</p>
      )}
      <div className="heatBody">
        <div className="heatPictures">
          <div className="heatViews">
            {views.map((data, i) => (
              <HeatView
                key={i}
                {...{ bg, data, max, zone, pick, centers }}
                title={titles[i]}
              />
            ))}
          </div>
          {b && filter.kind === "contact" && (
            <div className="contacts">
              {views.map((view, i) => (
                <div key={i}>
                  <h4>
                    {t("frequent")} · {titles[i]}
                  </h4>
                  {[...view.sites.entries()]
                    .sort((a, b) => b[1].first.length - a[1].first.length)
                    .slice(0, 3)
                    .map(([name, data]) => (
                      <button
                        key={name}
                        aria-pressed={zone === name}
                        onClick={() => pick(name)}
                      >
                        {nameOf(name)}
                        <strong>
                          {data.first.length} / {view.count}
                        </strong>
                      </button>
                    ))}
                </div>
              ))}
            </div>
          )}
          {caption}
          <div className="thermalKey">
            <small>{t("cool")}</small>
            <i />
            <small>{t("hot")}</small>
            <b>{t(filter.kind === "presence" ? "perTime" : "eventUnits")}</b>
          </div>
        </div>
        <aside className="zoneReview">
          <h3>
            <Scan size={19} />
            {t("reviewZone")}
          </h3>
          <p>{t("chooseZone")}</p>
          {zone && (
            <>
              <Choice
                label="zone"
                v={zone}
                set={pick}
                options={zones.map((z) => [z, nameOf(z)])}
              />
              {comparable && diff(zone) > 0 && (
                <p className="difference">
                  <b>
                    Δ {(diff(zone) * 100).toFixed(1)} {t("pp")}
                  </b>{" "}
                  {zone === zones[0] ? t("deltaZone") : t("rounds")}
                </p>
              )}
              {comparable && views.some((v) => v.count < 10) && (
                <p className="sampleWarning">{t("smallSample")}</p>
              )}
              <div className="zoneResults">
                {views.map((view, i) => {
                  const first = view.sites.get(zone)?.first ?? [],
                    start = median(first);
                  return (
                    <section key={i}>
                      <h4>{titles[i]}</h4>
                      <strong>
                        {view.count
                          ? Math.round((100 * first.length) / view.count) + "%"
                          : "—"}
                      </strong>{" "}
                      <small>
                        {first.length} / {view.count} · {t("rounds")}
                      </small>
                      <p>
                        {t(
                          filter.kind === "presence"
                            ? "firstVisit"
                            : "firstEvent",
                        )}{" "}
                        <b>{start != null ? time(start) : "—"}</b>
                      </p>
                      {filter.kind === "contact" && first.length > 0 && (
                        <p>
                          {t("enemyFirst")}{" "}
                          <b>
                            {
                              first.filter(
                                (v) => v.initiator != null && v.initiator >= 5,
                              ).length
                            }{" "}
                            / {first.length}
                          </b>
                        </p>
                      )}
                      <div className="visitList">
                        {first.map((visit) => (
                          <button
                            key={visit.round}
                            onClick={() => onJump(i, visit)}
                            title={
                              visit.opponent == null
                                ? t("roundMark") + " " + (visit.round + 1)
                                : [visit.player, visit.opponent]
                                    .map((idx) => (i && b ? b : a).names[idx])
                                    .join(" · ")
                            }
                          >
                            <span
                              className={visit.won ? "visitWin" : "visitLoss"}
                            >
                              R{visit.round + 1}
                            </span>
                            {time(visit.t)}
                            <Play size={11} />
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            </>
          )}
          <small>{t(level === "all" ? "layersHelp" : "floorHelp")}</small>
        </aside>
      </div>
    </section>
  );
}
type Controls = {
  game: Replay;
  initial?: Visit;
  hidden: boolean;
  seekTo?: Visit;
};
function Film({ game, initial, hidden, seekTo }: Controls) {
  const { t } = useUI();
  const [index, select] = useState(initial?.round ?? 0);
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(1);
  const [position, setPosition] = useState(Math.max(0, (initial?.t ?? 0) - 2));
  const [focus, follow] = useState(initial?.player ?? -1),
    [rival, pair] = useState(initial?.opponent ?? -1),
    [zoom, setZoom] = useState(1);
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(position);
  const tags = useRef(new Map<number, Box>());
  const rd = game.rounds[index];
  const field = useField(game, undefined, initial?.level);
  const seek = useCallback((n: number) => {
    current.current = n;
    setPosition(n);
  }, []);
  const jump = useCallback(
    (n: number) => {
      seek(0);
      select(n);
      play(false);
      tags.current.clear();
    },
    [seek],
  );
  const toggle = useCallback(() => {
    if (current.current >= rd.duration) seek(0);
    play((old) => !old);
  }, [rd, seek]);
  useEffect(() => {
    if (!seekTo) return;
    if (seekTo.level) field.setFloor(seekTo.level);
    select(seekTo.round);
    follow(seekTo.player);
    pair(seekTo.opponent ?? -1);
    seek(Math.max(0, seekTo.t - 2));
    play(false);
  }, [seekTo, seek]);
  useEffect(() => {
    if (hidden) {
      play(false);
      return;
    }
    const c = ref.current!.getContext("2d")!;
    let frame = 0,
      last = performance.now(),
      reported = last;
    const paint = () =>
      draw(
        c,
        field.bg,
        field.project,
        game,
        rd,
        current.current,
        focus,
        rival,
        tags.current,
        zoom,
        field.level,
      );
    const render = (now: number) => {
      if (playing)
        current.current = Math.min(
          rd.duration,
          current.current +
            (Math.max(0, Math.min(now - last, 200)) * speed) / 1000,
        );
      last = now;
      paint();
      if (!playing) return;
      if (now - reported > 70 || current.current >= rd.duration) {
        reported = now;
        setPosition(current.current);
      }
      if (current.current < rd.duration) frame = requestAnimationFrame(render);
      else play(false);
    };
    render(last);
    const watcher = new ResizeObserver(() => {
      tags.current.clear();
      paint();
    });
    watcher.observe(ref.current!);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [
    rd,
    playing,
    speed,
    focus,
    game,
    field.bg,
    field.project,
    field.level,
    rival,
    playing ? 0 : position,
    zoom,
    hidden,
  ]);
  useEffect(() => {
    if (hidden) return;
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        (e.target as HTMLElement)?.matches("input,select,textarea")
      )
        return;
      if (e.code === "Space" && !(e.target as HTMLElement)?.closest("button")) {
        e.preventDefault();
        toggle();
      }
      if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        e.preventDefault();
        seek(
          Math.max(
            0,
            Math.min(
              rd.duration,
              current.current + (e.code === "ArrowLeft" ? -5 : 5),
            ),
          ),
        );
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [rd, hidden, toggle, seek]);
  const players = interpolate(rd.frames, position);
  const plays = useMemo(
    () =>
      game.rounds.flatMap((round, num) => {
        if (rival < 0 && num !== index) return [];
        return round.events
          .filter(
            (e) =>
              e.kind === "death" &&
              e.target >= 0 &&
              (focus < 0 || focus === e.target || focus === e.by) &&
              (rival < 0 || rival === e.by || rival === e.target),
          )
          .map((e) => ({ ...e, num }));
      }),
    [game, rival, focus, index],
  );
  const won = game.rounds
    .slice(0, index)
    .filter((r) => r.side === r.winner).length;
  const closeRound = position >= rd.duration;
  const score = [
    won + Number(closeRound && rd.side === rd.winner),
    index - won + Number(closeRound && rd.side !== rd.winner),
  ];
  const active = plays.reduce(
    (a, e, i) => (e.num === index && position >= e.t ? i : a),
    -1,
  );
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = feed.current;
    if (!list || hidden) return;
    const scroller =
      list.scrollHeight > list.clientHeight ? list : list.parentElement!;
    if (active === -1) {
      scroller.scrollTop = 0;
      return;
    }
    const item = list.children[active];
    if (!item) return;
    const box = item.getBoundingClientRect(),
      area = scroller.getBoundingClientRect();
    if (box.bottom > area.bottom || box.top < area.top)
      scroller.scrollTop += box.top - area.top - area.height * 0.38;
  }, [active, hidden, index]);
  const onPlayer = (i: number) => {
    follow(focus === i ? -1 : i);
    pair(-1);
    if (focus === i) setZoom(1);
  };
  return (
    <div className="film">
      <aside className="people">
        {[0, 1].map((team) => (
          <section key={team} className={"squad" + team}>
            <h3>
              <span>
                {t(team ? "enemy" : "mine")} ·{" "}
                {(rd.side === 2) !== !!team ? "T" : "CT"}
              </span>
              <b>
                {players.slice(team * 5, team * 5 + 5).filter(Boolean).length}/5
              </b>
            </h3>
            {game.names.slice(team * 5, team * 5 + 5).map((n, j) => {
              const i = team * 5 + j,
                p = players[i];
              return (
                <button
                  className={!p ? "dead" : ""}
                  key={i}
                  title={n}
                  onClick={() => onPlayer(i)}
                  aria-pressed={focus === i || rival === i}
                >
                  <b>{i + 1}</b>
                  <span>
                    {n}
                    {i === game.me ? " •" : ""}
                  </span>
                  <strong>{p ? p.hp : <Skull size={15} />}</strong>
                  <i>
                    <i style={{ width: (p?.hp ?? 0) + "%" }} />
                  </i>
                </button>
              );
            })}
          </section>
        ))}
        {focus >= 0 ? (
          <div className="pairPicker">
            <Choice
              label="rival"
              v={rival}
              set={(v) => pair(+v)}
              options={[
                [-1, t("rival")],
                ...game.names
                  .map((name, i): [number, string] => [i, name])
                  .filter(([i]) => focus >= 5 !== i >= 5),
              ]}
            />
          </div>
        ) : (
          <p>{t("follow")}</p>
        )}
      </aside>
      <div className="screen">
        <div className="roundMenu">
          <strong className="squad0">{score[0]}</strong>
          <button
            className="icon"
            disabled={index === 0}
            aria-label={t("prevRound")}
            onClick={() => jump(index - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <Choice
            label="oneRound"
            v={index}
            set={(s) => jump(+s)}
            options={game.rounds.map((r, i) => [
              i,
              t("oneRound") +
                " " +
                (i + 1) +
                " · " +
                (r.side === 2 ? "T" : "CT"),
            ])}
          />
          <button
            className="icon"
            disabled={index === game.rounds.length - 1}
            aria-label={t("nextRound")}
            onClick={() => jump(index + 1)}
          >
            <ChevronRight size={18} />
          </button>
          <strong className="squad1">{score[1]}</strong>
        </div>
        <div className="mapStage">
          <canvas
            width={W * 2}
            height={H * 2}
            ref={ref}
            aria-label={game.map + " · " + t("film")}
          />
          <div className="mapTag">{field.caption}</div>
          <button
            className="icon magnify"
            title={t("zoom")}
            aria-label={t("zoom")}
            aria-pressed={zoom > 1}
            onClick={() => setZoom(zoom > 1 ? 1 : 1.7)}
          >
            {zoom > 1 ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          </button>
        </div>
      </div>
      <aside className="feed">
        <h3>
          {t("feed")}{" "}
          <small>{rival >= 0 ? t("allRounds") : plays.length}</small>
        </h3>
        <div className="duels" ref={feed}>
          {plays.map((e, i) => (
            <button
              key={i}
              aria-current={i === active ? "time" : undefined}
              title={[
                game.names[e.by] ?? "—",
                e.item,
                game.names[e.target],
              ].join(" · ")}
              className={
                i === active
                  ? "live"
                  : e.num === index && e.t <= position
                    ? "seen"
                    : ""
              }
              onClick={() => {
                select(e.num);
                seek(Math.max(0, e.t - 2));
                play(true);
              }}
            >
              <time>
                {rival >= 0 ? "R" + (e.num + 1) + " · " : ""}
                {time(e.t)}
              </time>
              <span className={squad(e.by)}>{game.names[e.by] ?? "—"}</span>
              <ArrowRight size={13} />
              <span className={squad(e.target)}>{game.names[e.target]}</span>
              <small>
                {e.item?.replaceAll("_", " ").toUpperCase()}{" "}
                {e.head && <b>HS</b>}
              </small>
            </button>
          ))}
          {!plays.length && <p>{t("noEvents")}</p>}
        </div>
      </aside>
      <div className="deck">
        <div className="roundsRail">
          {game.rounds.map((r, i) => (
            <button
              key={i}
              title={
                t("oneRound") +
                " " +
                (i + 1) +
                " · " +
                t(r.side === r.winner ? "win" : "loss")
              }
              aria-pressed={i === index}
              className={r.side === r.winner ? "visitWin" : "visitLoss"}
              onClick={() => jump(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <div className="transport">
          <button
            className="icon"
            aria-label={t(playing ? "pause" : "play")}
            onClick={toggle}
          >
            {playing ? <Pause size={19} /> : <Play size={19} />}
          </button>
          <time>
            {time(position)} <span>/ {time(rd.duration)}</span>
          </time>
          <div className="timeline">
            <input
              type="range"
              min="0"
              max={rd.duration}
              step="any"
              value={position}
              aria-label={t("seek")}
              style={
                {
                  "--done": (100 * position) / rd.duration + "%",
                } as CSSProperties
              }
              onChange={(e) => seek(+e.target.value)}
            />
            {rd.events
              .filter((e) => e.kind === "death" || e.kind === "bomb")
              .map((e, i) => (
                <i
                  key={i}
                  className={squad(e.by)}
                  style={{
                    left: (100 * e.t) / rd.duration + "%",
                    background: e.kind === "bomb" ? "#ff5d58" : undefined,
                  }}
                />
              ))}
          </div>
          <Choice
            label="speed"
            v={speed}
            set={(s) => setSpeed(+s)}
            options={[0.25, 0.5, 1, 2, 4, 8].map((n) => [n, n + "×"])}
          />
        </div>
      </div>
    </div>
  );
}
export default function Viewer({
  game,
  back,
  clear,
  initial,
  compare,
}: {
  compare?: () => void;
  game: Replay;
  back: () => void;
  clear: () => void;
  initial?: Visit;
}) {
  const { t } = useUI();
  const [showHeat, toggle] = useState(false),
    [visit, go] = useState<Visit>();
  const [full, setFull] = useState(false),
    [help, explain] = useState(false);
  const shell = useRef<HTMLElement>(null);
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.current?.closest(".panel")?.requestFullscreen();
    } catch {
      explain(true);
    }
  };
  return (
    <section ref={shell} className="viewer">
      <div className="viewHeader">
        <button
          className="subBtn"
          title={t("data")}
          aria-label={t("data")}
          onClick={back}
        >
          <ChevronLeft size={17} />
          <span>{t("data")}</span>
        </button>
        <div className="segmented">
          <button aria-pressed={!showHeat} onClick={() => toggle(false)}>
            <Activity size={16} />
            {t("film")}
          </button>
          <button aria-pressed={showHeat} onClick={() => toggle(true)}>
            <MapIcon size={16} />
            {t("heat")}
          </button>
          {compare && (
            <button
              className="compareReplay"
              title={t("compareHeat")}
              onClick={compare}
            >
              {t("compareShort")}
            </button>
          )}
        </div>
        <button
          className="icon"
          aria-label={t("removeReplay")}
          title={t("removeReplay")}
          onClick={clear}
        >
          <Trash2 size={17} />
        </button>
        <div className="tools">
          <button
            className="icon"
            aria-label={t("guide")}
            title={t("guide")}
            aria-pressed={help}
            onClick={() => explain(!help)}
          >
            <CircleHelp size={18} />
          </button>
          {document.fullscreenEnabled && (
            <button
              className="icon expand"
              aria-label={t(full ? "exitFull" : "full")}
              title={t(full ? "exitFull" : "full")}
              onClick={fullscreen}
            >
              {full ? <Minimize size={19} /> : <Maximize size={19} />}
            </button>
          )}
        </div>
      </div>
      {help && (
        <button className="guidePanel" onClick={() => explain(false)}>
          <Clock3 size={18} />
          {t("guideBody")}
        </button>
      )}
      <div hidden={showHeat} className="filmSlot">
        <Film game={game} hidden={showHeat} initial={initial} seekTo={visit} />
      </div>
      {showHeat && (
        <Heatmaps
          a={game}
          titles={[game.map]}
          onJump={(_, v) => {
            go({ ...v });
            toggle(false);
          }}
        />
      )}
    </section>
  );
}
