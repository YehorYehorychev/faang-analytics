import { useState, useEffect, useMemo, useRef } from "react";
import {
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Map,
  Activity,
  Trash2,
} from "lucide-react";
import type { Replay } from "./types";
import {
  transform,
  background,
  defaults,
  draw,
  heat,
  drawHeat,
  type Filter,
} from "./radar";
import { useUI } from "../ui";
import type { Key } from "../i18n";
import "./viewer.css";

const time = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function Legend({ side }: { side?: number }) {
  const { t } = useUI();
  return (
    <div className="legend">
      {(["mine", "enemy"] as const).map((key, i) => (
        <span key={key} className={"squad" + i}>
          ● {t(key)} {side ? ((side === 2) !== !!i ? "· T" : "· CT") : ""}
        </span>
      ))}
    </div>
  );
}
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
function Heatmap({
  bg,
  data,
  peak,
  title,
}: {
  bg: HTMLCanvasElement;
  data: ReturnType<typeof heat>;
  peak: number;
  title: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { t } = useUI();
  useEffect(() => {
    drawHeat(ref.current!.getContext("2d")!, bg, data, peak);
  }, [bg, data, peak]);
  return (
    <figure>
      <figcaption>
        {title}
        <span>
          {t("rounds")} · {data.count}
        </span>
      </figcaption>
      <div className="radar">
        <canvas
          width="900"
          height="900"
          ref={ref}
          aria-label={t("heat") + " · " + title}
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
}: {
  a: Replay;
  b?: Replay;
  titles: string[];
}) {
  const { t } = useUI();
  const [filter, change] = useState<Filter>(defaults);
  function update(values: Partial<Filter>) {
    change((old) => ({ ...old, ...values }));
  }
  const { bg, project } = useMemo(() => {
    const games = b ? [a, b] : [a];
    const project = transform(games);
    return { bg: background(games, project), project };
  }, [a, b]);
  const views = useMemo(
    () =>
      [a, ...(b ? [b] : [])].map((game) =>
        heat(
          game,
          { ...filter, player: filter.player === 10 ? game.me : filter.player },
          project,
        ),
      ),
    [a, b, filter, project],
  );
  const max = Math.max(...views.map((v) => v.peak));
  return (
    <section className="heatPanel">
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
        <Choice
          label="player"
          v={filter.player}
          set={(s) => update({ player: +s, group: -1 })}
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
        <Choice
          label="layer"
          v={filter.kind}
          set={(s) => update({ kind: s as Filter["kind"] })}
          options={(["presence", "kills", "deaths"] as const).map((k) => [
            k,
            t(k),
          ])}
        />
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
      </div>
      <div className={"heatViews" + (b ? " duo" : "")}>
        {views.map((data, i) => (
          <Heatmap key={i} bg={bg} data={data} peak={max} title={titles[i]} />
        ))}
      </div>
      <Legend />
      <small>
        <span style={{ color: "#c692ff" }}>● {t("overlap")} · </span>
        {t("overlay")} · {t("trace")}
      </small>
    </section>
  );
}
function Film({ game, hidden }: { game: Replay; hidden: boolean }) {
  const { t } = useUI();
  const [index, select] = useState(0);
  const [playing, play] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [position, setPosition] = useState(0);
  const [focus, follow] = useState(-1);
  const [rival, pair] = useState(-1);
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(0);
  const rd = game.rounds[index];
  const field = useMemo(() => {
    const project = transform([game]);
    return { project, bg: background([game], project) };
  }, [game]);
  function seek(n: number) {
    current.current = n;
    setPosition(n);
  }
  function jump(n: number) {
    seek(0);
    select(n);
    play(false);
  }
  useEffect(() => {
    const c = ref.current!.getContext("2d")!;
    let frame = 0,
      last = performance.now(),
      reported = last;
    const render = (now: number) => {
      if (playing)
        current.current = Math.min(
          rd.duration,
          current.current +
            (Math.max(0, Math.min(now - last, 200)) * speed) / 1000,
        );
      last = now;
      draw(c, field.bg, field.project, game, rd, current.current, focus, rival);
      if (!playing) return;
      if (now - reported > 90 || current.current >= rd.duration) {
        reported = now;
        setPosition(current.current);
      }
      if (current.current < rd.duration) frame = requestAnimationFrame(render);
      else play(false);
    };
    render(last);
    return () => cancelAnimationFrame(frame);
  }, [rd, playing, speed, focus, game, field, rival, playing ? 0 : position]);
  useEffect(() => {
    if (hidden) play(false);
  }, [hidden]);
  const plays = game.rounds.flatMap((round, num) => {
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
  });
  return (
    <div className="film">
      <div className="screen">
        <div className="roundMenu">
          <button
            className="icon"
            disabled={index === 0}
            aria-label={t("oneRound") + " −1"}
            onClick={() => jump(index - 1)}
          >
            <ChevronLeft />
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
                (r.side === 2 ? "T" : "CT") +
                " · " +
                t(r.side === r.winner ? "win" : "loss"),
            ])}
          />
          <button
            className="icon"
            disabled={index === game.rounds.length - 1}
            aria-label={t("oneRound") + " +1"}
            onClick={() => jump(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="radar">
          <canvas
            width="900"
            height="900"
            ref={ref}
            aria-label={game.map + " · " + t("trace")}
          />
        </div>
        <div className="transport">
          <button
            className="icon"
            aria-label={t(playing ? "pause" : "play")}
            onClick={() => {
              if (position >= rd.duration) seek(0);
              play(!playing);
            }}
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <input
            type="range"
            min="0"
            max={rd.duration}
            step="any"
            value={position}
            aria-label={t("seek")}
            onChange={(e) => seek(+e.target.value)}
          />
          <time>
            {time(position)} / {time(rd.duration)}
          </time>
          <Choice
            label="speed"
            v={speed}
            set={(s) => setSpeed(+s)}
            options={[0.5, 1, 2, 4, 8].map((n) => [n, n + "×"])}
          />
        </div>
        <small>{t("trace")}</small>
      </div>
      <aside>
        <Legend side={rd.side} />
        <div className="people">
          {game.names.map((name, i) => (
            <button
              key={i}
              title={name}
              onClick={() => {
                follow(focus === i ? -1 : i);
                pair(-1);
              }}
              aria-pressed={focus === i}
              className={"squad" + Number(i >= 5)}
            >
              <b>{i + 1}</b>
              <span>{name}</span>
              {i === game.me && <i>●</i>}
            </button>
          ))}
        </div>
        {focus >= 0 && (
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
        )}
        <h3>
          {t("duels")} · {plays.length}{" "}
          {rival >= 0 && <small> / {t("allRounds")}</small>}
        </h3>
        <div className="duels">
          {plays.map((e, i) => (
            <button
              key={i}
              className={e.num === index && e.t <= position ? "seen" : ""}
              onClick={() => {
                select(e.num);
                seek(Math.max(0, e.t - 2));
                play(true);
              }}
            >
              <time>
                {rival >= 0 ? "#" + (e.num + 1) + " · " : ""}
                {time(e.t)}
              </time>
              <span className={"squad" + Number(e.by >= 5)}>
                {game.names[e.by] ?? "—"}
              </span>
              <ArrowRight size={12} />
              <span className={"squad" + Number(e.target >= 5)}>
                {game.names[e.target]}
              </span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
export default function Viewer({
  game,
  back,
  clear,
}: {
  game: Replay;
  back: () => void;
  clear: () => void;
}) {
  const { t } = useUI();
  const [showHeat, toggle] = useState(false);
  return (
    <section className="viewer">
      <div className="viewHeader">
        <button className="subBtn" onClick={back}>
          <ChevronLeft size={16} />
          {t("data")}
        </button>
        <div className="segmented">
          <button aria-pressed={!showHeat} onClick={() => toggle(false)}>
            <Activity size={16} />
            {t("film")}
          </button>
          <button aria-pressed={showHeat} onClick={() => toggle(true)}>
            <Map size={16} />
            {t("heat")}
          </button>
        </div>
        <button
          className="icon"
          aria-label={t("removeReplay")}
          title={t("removeReplay")}
          onClick={clear}
        >
          <Trash2 size={17} />
        </button>
      </div>
      <div hidden={showHeat}>
        <Film game={game} hidden={showHeat} />
      </div>
      {showHeat && <Heatmaps a={game} titles={[game.map]} />}
    </section>
  );
}
