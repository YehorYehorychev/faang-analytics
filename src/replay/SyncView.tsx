import { useMapZoom, ZoomControls } from "./Zoom";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Eye, EyeOff } from "lucide-react";
import { Dropdown, useUI } from "../ui";
import type { Replay } from "./types";
import { useField } from "./Field";
import { openingLoss } from "./heat";
import { W, H } from "./map";
import { draw, type Box } from "./radar";
import type { BadgeOffsets } from "./badges";
import { GameTimer, AttemptBar } from "./GameTimer";
import { c4Description } from "./c4";
import { clockAt } from "./clock";
import "./sync.css";
import { syncOffsets, type Moment } from "./review";

const stamp = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function half(game: Replay, side: number) {
  const first = game.rounds.findIndex((r) => r.side === side);
  return first < 0 ? 0 : first;
}
function Panel({
  game,
  title,
  round,
  change,
  field,
  at,
  names,
}: {
  game: Replay;
  title: string;
  round: number;
  change: (n: number) => void;
  field: ReturnType<typeof useField>;
  at: number;
  names: boolean;
}) {
  const { t } = useUI();
  const rd = game.rounds[round];
  const [follow, track] = useState(-1);
  const control = useMapZoom(follow >= 0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef(new Map<number, Box>());
  const offsets = useRef<BadgeOffsets>(new Map());
  const [layout, resize] = useState(0);
  const time = Math.min(at, rd.duration);
  const clock = clockAt(rd, time);
  const { bg, project, level } = field;
  useEffect(() => {
    const observer = new ResizeObserver(() => resize((n) => n + 1));
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    tags.current.clear();
    offsets.current.clear();
  }, [rd, layout, level, names, follow, control.view]);
  useLayoutEffect(() => {
    const c = canvas.current!.getContext("2d")!;
    draw(
      c,
      bg,
      project,
      game,
      rd,
      time,
      follow,
      -1,
      tags.current,
      control.view.zoom,
      level,
      control.view,
      t("yourself"),
      names,
      offsets.current,
    );
  }, [
    rd,
    time,
    layout,
    bg,
    project,
    level,
    game,
    names,
    t,
    follow,
    control.view,
  ]);
  const counts = useMemo(() => {
    const totals = [
      [0, 0],
      [0, 0],
    ];
    for (const r of game.rounds) {
      const event = openingLoss(r);
      if (!event) continue;
      const group = totals[Number(event.first.target < 5)];
      group[0] += Number(r.side === r.winner);
      group[1]++;
    }
    return totals;
  }, [game]);
  return (
    <section className="syncPanel">
      <div className="syncHeading">
        <b
          title={title}
          className={
            game.rounds.filter((r) => r.winner === r.side).length >
            game.rounds.length / 2
              ? "timely"
              : "tooLate"
          }
        >
          {title}
        </b>
        <div
          className="miniRound"
          data-round={round + 1 + " · " + (rd.side === 2 ? "T" : "CT")}
        >
          <Dropdown
            value={round}
            onChange={(e) => change(+e.target.value)}
            aria-label={title + " · " + t("oneRound")}
          >
            {game.rounds.map((r, i) => (
              <option key={i} value={i}>
                {t("oneRound")} {i + 1} · {r.side === 2 ? "T" : "CT"} ·{" "}
                {t(r.winner === r.side ? "win" : "loss")}
              </option>
            ))}
          </Dropdown>
        </div>
        {at >= rd.duration ? (
          <b className="endMark">
            {t("finishedRound")} {stamp(rd.duration)}
          </b>
        ) : (
          <GameTimer clock={clock} />
        )}
      </div>
      <div className="mapStage" {...control.stage}>
        <canvas
          ref={canvas}
          {...control.canvas}
          width={W * 1.5}
          height={H * 1.5}
          role="img"
          aria-label={title + " · " + t("oneRound") + " " + (round + 1)}
          aria-description={c4Description(game, rd, time, t) || undefined}
          data-time={time}
        />
      </div>
      <div className="syncStatus">
        <ZoomControls control={control} label={title} />
        <AttemptBar clock={clock} names={game.names} />
      </div>
      <div className="syncSummary" title={t("openingScope")}>
        <Dropdown
          aria-label={title + " · " + t("follow")}
          value={follow}
          onChange={(e) => {
            const i = +e.target.value;
            track(i);
            if (i < 0) control.reset();
            else if (control.view.zoom === 1) control.resize(2);
          }}
        >
          <option value={-1}>{t("whole")}</option>
          {game.names.map((n, i) => (
            <option value={i} key={i}>
              {i === game.me ? t("meOnly") : i + 1} · {n} ·{" "}
              {t(i >= 5 ? "enemy" : "mine")}
            </option>
          ))}
        </Dropdown>
        <span>
          {t("advantage")} <b>{counts[0].join(" / ")}</b>
        </span>
        <span>
          {t("deficit")} <b>{counts[1].join(" / ")}</b>
        </span>
      </div>
    </section>
  );
}
export default function SyncView({
  a,
  b,
  titles,
  aligned,
}: {
  aligned?: [Moment, Moment];
  a: Replay;
  b: Replay;
  titles: string[];
}) {
  const { t, lang } = useUI();
  const field = useField(a, b);
  const [pair, lock] = useState(aligned);
  const offsets = syncOffsets(pair);
  const [left, setLeft] = useState(aligned?.[0].round ?? 0),
    [right, setRight] = useState(
      () => aligned?.[1].round ?? half(b, a.rounds[0].side),
    );
  const [time, seek] = useState(0),
    [playing, play] = useState(false),
    [speed, setSpeed] = useState(1),
    [names, toggleNames] = useState(false);
  const max = Math.max(
    a.rounds[left].duration - offsets[0],
    b.rounds[right].duration - offsets[1],
  );
  const mismatch = a.rounds[left].side !== b.rounds[right].side;
  function toggle() {
    if (time >= max) seek(0);
    play(!playing);
  }
  function change(which: (n: number) => void, n: number) {
    play(false);
    seek(0);
    lock(undefined);
    which(n);
  }
  // One clock for both renderers. Never accumulate playback drift across panels.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(),
      id = 0;
    const render = (now: number) => {
      const delta = Math.min(0.2, Math.max(0, now - last) / 1000) * speed;
      last = now;
      seek((old) => Math.min(old + delta, max));
      id = requestAnimationFrame(render);
    };
    id = requestAnimationFrame(render);
    const pause = () => {
      if (document.hidden) play(false);
    };
    document.addEventListener("visibilitychange", pause);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [playing, speed, max]);
  useEffect(() => {
    if (time >= max) play(false);
  }, [time, max]);
  return (
    <div className="syncView">
      <div className="syncIntro">
        <div className={pair ? "syncAligned" : undefined}>
          {pair ? (
            <div className="alignedHint">
              <b>
                {lang === "ru"
                  ? "Синхронизация по первому фрагу"
                  : lang === "uk"
                    ? "Синхронізація за першим фрагом"
                    : "Aligned by opening kill"}
              </b>
              <button className="subBtn" onClick={() => change(setLeft, left)}>
                {lang === "ru"
                  ? "С начала раундов"
                  : lang === "uk"
                    ? "З початку раундів"
                    : "From round start"}
              </button>
            </div>
          ) : (
            <span>{t("syncHelp")}</span>
          )}
          {mismatch && <b>{t("differentSides")}</b>}
        </div>
        {field.caption}
      </div>
      <div className="syncGrid">
        <Panel
          game={a}
          title={titles[0]}
          field={field}
          round={left}
          at={time + offsets[0]}
          change={(n) => change(setLeft, n)}
          names={names}
        />
        <Panel
          game={b}
          title={titles[1]}
          field={field}
          round={right}
          at={time + offsets[1]}
          change={(n) => change(setRight, n)}
          names={names}
        />
      </div>
      <small className="syncLegend">{t("openingScope")}</small>
      <div className="syncControls">
        <button
          type="button"
          className="icon syncPlay"
          onClick={toggle}
          aria-label={t(playing ? "pause" : "play")}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <time>
          {stamp(time)} / {stamp(max)}
        </time>
        <input
          type="range"
          aria-label={t("seek")}
          aria-valuetext={stamp(time)}
          step="any"
          min={0}
          max={max}
          style={{
            backgroundSize: (max ? time / max : 0) * 100 + "% 5px, 100% 5px",
          }}
          value={time}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <Dropdown
          aria-label={t("speed")}
          value={speed}
          onChange={(e) => setSpeed(+e.target.value)}
        >
          {[0.25, 0.5, 1, 2, 4].map((v) => (
            <option value={v} key={v}>
              {v}×
            </option>
          ))}
        </Dropdown>
        <button
          type="button"
          className="icon"
          aria-label={t("nameTags")}
          title={t("nameTags")}
          aria-pressed={names}
          onClick={() => toggleNames(!names)}
        >
          {names ? <Eye size={18} /> : <EyeOff size={18} />}
        </button>
      </div>
    </div>
  );
}
