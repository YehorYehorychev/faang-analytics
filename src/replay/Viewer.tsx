import { DemoAnalytics } from "../UtilityReport";
import { useMapZoom, ZoomControls } from "./Zoom";
import {
  useState,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  PenLine,
  Save,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ArrowLeftRight,
  ChevronDown,
  Map as MapIcon,
  Activity,
  ChartNoAxesCombined,
  Trash2,
  Maximize,
  Minimize,
  CircleHelp,
  Eye,
  EyeOff,
  Scan,
  Check,
  X,
  Contrast,
  Clock3,
  Wallet,
} from "lucide-react";
import type { Replay } from "./types";
import { Dropdown, useUI, useModal } from "../ui";
import type { Key } from "../i18n";
import { nameOf, W, H, visible, type Level } from "./map";
import type { Terrain } from "./terrain";
import { useField, useFloor, type FloorState } from "./Field";
import {
  heat,
  drawHeat,
  brightRamp,
  ramp,
  defaults,
  median,
  routes,
  observedAt,
  sharedSites,
  type Visit,
  type Filter,
  type Density,
} from "./heat";
import { draw, interpolate, cameraView, type Box } from "./radar";
import "./viewer.css";
import ReviewPanel from "./ReviewPanel";
import { clockAt } from "./clock";
import { AttemptBar, GameTimer } from "./GameTimer";
import { squadStyle } from "./sides";
import { useBoard, DrawingLayer, Roster, Toolbar, SaveSheet } from "./Board";
import type { Shape } from "./strategies";
import { slug } from "./map";
import { c4Description } from "./c4";
import { aliveChange } from "./motion";
import { EconomySheet } from "./Economy";
import type { BadgeOffsets } from "./badges";
import { Kill, PlayerCard, SideEmblem, UtilityLegend } from "./Hud";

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
    <Dropdown
      value={v}
      aria-label={t(label)}
      onChange={(e) => set(e.target.value)}
    >
      {options.map(([val, text]) => (
        <option value={val} key={val}>
          {text}
        </option>
      ))}
    </Dropdown>
  );
}
type Jump = (index: number, item: Visit) => void;
function OpeningReview({
  data,
  onMoment,
}: {
  data: Density;
  onMoment: (v: Visit) => void;
}) {
  const { t, lang } = useUI();
  const { moments } = data;
  const delay = new Intl.NumberFormat(lang, {
    style: "unit",
    unit: "second",
    unitDisplay: "narrow",
    maximumFractionDigits: 2,
  });
  return (
    <details className="openingReview">
      <summary>
        <span>
          {t("answerCount")}{" "}
          <b>
            {moments.filter((m) => m.answer != null).length} / {moments.length}
          </b>
        </span>
        <span>
          {t("afterOpening")}{" "}
          <b>
            {moments.filter((m) => m.won).length} / {moments.length}
          </b>
        </span>
        <ChevronDown aria-hidden="true" size={16} />
      </summary>
      <div className="openingList">
        {moments.map((m) => (
          <button
            key={m.round}
            onClick={() => onMoment(m)}
            title={t("previewBefore")}
          >
            <span>
              <Play size={11} aria-hidden="true" />
              <b>R{m.round + 1}</b> {time(m.t)}
            </span>
            <span>
              {data.group === -1 && t(m.player < 5 ? "mine" : "enemy") + " · "}
              {m.place && nameOf(m.place)}
            </span>
            <span>
              {m.answer != null
                ? "+" + delay.format(m.answer)
                : t("unanswered")}
            </span>
            <strong className={m.won ? "visitWin" : "visitLoss"}>
              {t(m.won ? "win" : "loss")}
            </strong>
          </button>
        ))}
      </div>
    </details>
  );
}
function HeatView({
  controls,
  bg,
  contrast,
  data,
  max,
  title,
  zone,
  pick,
  centers,
  lanes,
  terrain,
  outlines,
  onMoment,
}: {
  controls: ReactNode;
  onMoment: (v: Visit) => void;
  terrain?: Terrain;
  contrast: boolean;
  outlines: boolean;
  lanes: string[];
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
    drawHeat(
      ref.current!.getContext("2d")!,
      bg,
      data,
      max,
      centers.get(zone),
      outlines ? terrain?.zones.get(zone)?.path : undefined,
      contrast,
    );
  }, [bg, data, max, zone, centers, terrain, outlines, contrast]);
  return (
    <figure>
      <figcaption>
        {title}
        <span>
          {t("rounds")} · {data.count}
        </span>
      </figcaption>
      {controls}
      {data.kind !== "presence" && (
        <div
          className={
            data.opening ? "eventSummary openingSummary" : "eventSummary"
          }
        >
          <div className="eventRatio">
            {t(
              data.opening
                ? "openingOnly"
                : data.kind === "deaths"
                  ? "mapDeaths"
                  : data.kind === "kills"
                    ? "mapKills"
                    : "mapContact",
            )}
            <strong>
              {data.count ? data.eventRounds + " / " + data.count : "N/A"}
            </strong>
          </div>
          {!data.opening && data.moments.length > 0 && (
            <div
              className="eventJumps"
              role="group"
              aria-label={t("allMoments")}
            >
              {data.moments.slice(0, 2).map((m, i) => (
                <button
                  type="button"
                  key={i}
                  title={t("previewBefore")}
                  onClick={() => onMoment(m)}
                >
                  <Play size={11} aria-hidden="true" />
                  <b>R{m.round + 1}</b>
                  {time(m.t)}
                  {m.place && <span>{nameOf(m.place)}</span>}
                </button>
              ))}
              {data.moments.length > 2 && (
                <Dropdown
                  aria-label={t("allMoments")}
                  value=""
                  onChange={(e) => {
                    const moment = data.moments[Number(e.target.value)];
                    if (moment) onMoment(moment);
                  }}
                >
                  <option value="" disabled>
                    {t("allMoments")} ({data.moments.length})
                  </option>
                  {data.moments.map((m, i) => (
                    <option key={i} value={i}>
                      R{m.round + 1} · {time(m.t)}
                      {m.place ? " · " + nameOf(m.place) : ""}
                    </option>
                  ))}
                </Dropdown>
              )}
            </div>
          )}
        </div>
      )}
      <div className="thermal">
        <canvas
          width={W}
          height={H}
          ref={ref}
          role="img"
          aria-label={t("heat") + " " + title}
          aria-description={[contrast && t("heatLight"), t("chooseZone")]
            .filter(Boolean)
            .join(" ")}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const p = {
              x: ((e.clientX - r.left) / r.width) * W,
              y: ((e.clientY - r.top) / r.height) * H,
            };
            const pen = e.currentTarget.getContext("2d")!;
            const hits = new Set(observedAt(data.samples, p));
            for (const [name, shape] of terrain?.zones ?? []) {
              if (
                centers.has(name) &&
                pen.isPointInPath(shape.path, p.x, p.y, "evenodd")
              )
                hits.add(name);
            }
            if (!hits.size && !terrain) {
              for (const [name, s] of centers)
                if (Math.hypot(s.x - p.x, s.y - p.y) <= 36) hits.add(name);
            }
            if (hits.size) {
              const list = [...hits];
              pick(list[(list.indexOf(zone) + 1) % list.length]);
            }
          }}
        />
        {!data.peak && <b>{t("noEvents")}</b>}
      </div>
      {data.opening && data.moments.length > 0 && (
        <OpeningReview data={data} onMoment={onMoment} />
      )}
      {data.kind === "presence" && lanes.length > 0 && (
        <div className="lanes" role="group" aria-label={t("accessAreas")}>
          {lanes.map((name) => {
            const first = data.sites.get(name)?.first ?? [],
              percent = data.count
                ? Math.round((100 * first.length) / data.count)
                : null;
            return (
              <button
                key={name}
                aria-pressed={name === zone}
                onClick={() => pick(name)}
              >
                <span>
                  {name.replace("Bombsite", "").replace(/^Middle$/, "Mid")}
                </span>
                <b>{percent == null ? "N/A" : percent + "%"}</b>
                <i>
                  <i style={{ width: (percent ?? 0) + "%" }} />
                </i>
                <small>
                  {first.length} / {data.count} · {t("rounds")}
                </small>
              </button>
            );
          })}
        </div>
      )}
    </figure>
  );
}
export function Heatmaps({
  a,
  b,
  titles,
  sharedFloor,
  onJump,
}: {
  a: Replay;
  b?: Replay;
  titles: string[];
  sharedFloor?: FloorState;
  onJump: Jump;
}) {
  const { t } = useUI();
  const [filter, change] = useState<Filter>(defaults);
  const [individuals, setIndividuals] = useState<number[]>([-1, -1]);
  const [selectedRounds, setSelectedRounds] = useState<number[]>([-1, -1]);
  const [contrast, setContrast] = useState(
    () =>
      typeof matchMedia !== "undefined" &&
      matchMedia("(prefers-contrast: more), (forced-colors: active)").matches,
  );
  const [chosen, setZone] = useState("");
  const [route, setRoute] = useState("");
  function pick(zone: string) {
    setZone(zone);
    setRoute("");
  }
  function update(values: Partial<Filter>) {
    if (values.side != null || values.group != null)
      setSelectedRounds([-1, -1]);
    if (values.player != null || values.group != null) setIndividuals([-1, -1]);
    change((old) => ({ ...old, ...values }));
    pick("");
  }
  const { bg, project, caption, level, terrain, outlines } = useField(
    a,
    b,
    sharedFloor,
  );
  const games = useMemo(() => (b ? [a, b] : [a]), [a, b]);
  const views = useMemo(
    () =>
      games.map((game, i) =>
        heat(
          game,
          {
            ...filter,
            round: selectedRounds[i] < 0 ? undefined : selectedRounds[i],
            player: individuals[i] >= 0 ? individuals[i] : filter.player,
          },
          project,
          level,
        ),
      ),
    [games, filter, selectedRounds, individuals, project, level],
  );
  function controls(i: number) {
    const game = games[i];
    const side = (s: number) => (filter.group === 1 ? 5 - s : s);
    const eligible = game.rounds
      .map((r, index) => ({ r, index }))
      .filter(({ r }) => !filter.side || side(r.side) === filter.side);
    const team =
      filter.group === 0
        ? t("mine")
        : filter.group === 1
          ? t("enemy")
          : t("both");
    return (
      <div className="heatScope">
        <div>
          <b>{filter.player === 10 ? t("meOnly") : team}</b>
          {filter.side !== 0 && (
            <span>
              {filter.group === 1 ? t("enemyPair") : t("ourPair")}{" "}
              {filter.side === 3 ? "CT" : "T"} ·{" "}
              {filter.group === 1 ? t("ourPair") : t("enemyPair")}{" "}
              {filter.side === 3 ? "T" : "CT"}
            </span>
          )}
        </div>
        <div>
          <Dropdown
            value={selectedRounds[i]}
            aria-label={titles[i] + " · " + t("oneRound")}
            onChange={(e) => {
              setSelectedRounds(
                selectedRounds.map((n, j) => (j === i ? +e.target.value : n)),
              );
              pick("");
            }}
          >
            <option value={-1}>
              {t("allRounds")} ({eligible.length})
            </option>
            {eligible.map(({ r, index }) => (
              <option value={index} key={index}>
                {t("oneRound")} {index + 1} · {side(r.side) === 3 ? "CT" : "T"}{" "}
                · {t(r.winner === side(r.side) ? "win" : "loss")}
              </option>
            ))}
          </Dropdown>
          {b && filter.group !== -1 && filter.player !== 10 && (
            <Dropdown
              value={individuals[i]}
              aria-label={titles[i] + " · " + t("player")}
              onChange={(e) => {
                setIndividuals(
                  individuals.map((n, j) => (j === i ? +e.target.value : n)),
                );
                pick("");
              }}
            >
              <option value={-1}>{t("whole")}</option>
              {game.names.map(
                (n, j) =>
                  Number(j >= 5) === filter.group && (
                    <option key={j} value={j}>
                      {j + 1} · {n}
                    </option>
                  ),
              )}
            </Dropdown>
          )}
        </div>
      </div>
    );
  }
  const max = Math.max(...views.map((v) => v.peak));
  function jumpTo(i: number, visit: Visit) {
    // Keep the whole team and follow-up visible after an opening death.
    onJump(i, views[i].opening ? { ...visit, player: -1, lead: 5 } : visit);
  }
  // Keep a missing area selectable at zero even in short windows or a 1v1.
  const baseAreas = useMemo(() => {
    const all = new Map<string, { x: number; y: number; n: number }>();
    for (const game of b ? [a, b] : [a])
      for (const round of game.rounds)
        for (const frame of round.frames)
          for (const p of frame.players) {
            if (
              !p?.place ||
              !visible(level, p, game.map) ||
              ![
                "Middle",
                "Mid",
                "Outside",
                "Connector",
                "BombsiteA",
                "BombsiteB",
              ].includes(p.place)
            )
              continue;
            const x = all.get(p.place) ?? { x: 0, y: 0, n: 0 };
            x.x += p.x;
            x.y += p.y;
            x.n++;
            all.set(p.place, x);
          }
    return [...all].map(
      ([k, p]) => [k, project({ x: p.x / p.n, y: p.y / p.n })] as const,
    );
  }, [a, b, level, project]);
  useEffect(() => {
    setRoute("");
    setZone("");
  }, [a, b, level]);
  const centers = useMemo(() => {
    const active = sharedSites(views);
    if (filter.kind === "presence") {
      for (const [name, p] of baseAreas)
        if (!active.has(name)) active.set(name, p);
    }
    return active;
  }, [views, filter.kind, baseAreas]);
  const zones = [...centers.keys()];
  const lanes = [
    "BombsiteA",
    ["Middle", "Mid", "Outside", "Connector"].find((k) => centers.has(k)) ?? "",
    "BombsiteB",
  ].filter((k) => centers.has(k));
  const share = (z: string, i: number) =>
    (views[i]?.sites.get(z)?.first.length ?? 0) / (views[i]?.count || 1);
  const diff = (z: string) => Math.abs(share(z, 0) - share(z, 1));
  const rank = (name: string) =>
    Number(!name.endsWith("Spawn")) * 2 + Number(lanes.includes(name));
  zones.sort(
    (x, y) =>
      (b ? diff(y) - diff(x) : rank(y) - rank(x)) ||
      diff(y) - diff(x) ||
      x.localeCompare(y),
  );
  const zone = zones.includes(chosen) ? chosen : zones[0];
  const comparable = b && views.every((v) => v.count > 0);
  return (
    <section className={"heatPanel" + (b ? " paired" : "")}>
      <div className="compareLens">
        <div className="teamLens" role="group" aria-label={t("team")}>
          {(["mine", "enemy", "both"] as const).map((key, i) => {
            const group = i === 2 ? -1 : i;
            return (
              <button
                key={key}
                aria-pressed={filter.group === group}
                onClick={() => update({ group, player: -1 })}
              >
                {t(key)}
              </button>
            );
          })}
        </div>
        <div className="layerLens" role="group" aria-label={t("layer")}>
          {(["presence", "contact", "kills", "deaths"] as const).map((kind) => (
            <button
              key={kind}
              aria-pressed={filter.kind === kind}
              onClick={() => update({ kind })}
            >
              {t(kind)}
            </button>
          ))}
        </div>
      </div>
      <div className="choices">
        <Choice
          label={filter.group === -1 ? "ourSide" : "side"}
          v={filter.side}
          set={(s) => update({ side: +s })}
          options={[
            [0, t(filter.group === -1 ? "ourSide" : "side") + " · T + CT"],
            [2, t(filter.group === -1 ? "ourSide" : "side") + " · T"],
            [3, t(filter.group === -1 ? "ourSide" : "side") + " · CT"],
          ]}
        />
        <Choice
          label="player"
          v={filter.player}
          set={(s) =>
            update({
              player: +s,
              group: +s < 0 ? filter.group : +s === 10 || +s < 5 ? 0 : 1,
            })
          }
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
        {filter.kind === "deaths" && (
          <button
            className="flowToggle openingToggle"
            aria-pressed={!!filter.opening}
            onClick={() => update({ opening: !filter.opening })}
          >
            <Clock3 size={15} aria-hidden="true" />
            {t("openingOnly")}
          </button>
        )}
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
      {filter.kind === "deaths" && filter.opening && (
        <p className="contactNote">{t("openingNote")}</p>
      )}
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
                controls={controls(i)}
                key={i}
                {...{
                  bg,
                  contrast,
                  data,
                  max,
                  zone,
                  pick,
                  centers,
                  lanes,
                  terrain,
                  outlines,
                }}
                title={titles[i]}
                onMoment={(v) => jumpTo(i, { ...v, lead: 5 })}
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
            <i
              style={{
                background:
                  "linear-gradient(90deg," +
                  (contrast ? brightRamp : ramp)
                    .map((rgb) => "rgb(" + rgb.join(",") + ")")
                    .join(",") +
                  ")",
              }}
            />
            <small>{t("hot")}</small>
            <b>{t(filter.kind === "presence" ? "perTime" : "eventUnits")}</b>
            <button
              type="button"
              aria-pressed={contrast}
              onClick={() => setContrast(!contrast)}
              title={t("heatLight")}
              aria-description={t("heatLight")}
            >
              <Contrast size={15} aria-hidden="true" />
              {t("heatContrast")}
              {contrast && <Check size={14} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <aside className="zoneReview">
          <h3>
            <Scan size={19} />
            {t("reviewZone")}
          </h3>
          <p>{t("chooseZone")}</p>
          {filter.group === -1 && (
            <p>{t(views[0].opening ? "bothOpeningHint" : "bothHint")}</p>
          )}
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
                    {titles[0]} · {+(share(zone, 0) * 100).toFixed(1)}% /{" "}
                    {titles[1]} · {+(share(zone, 1) * 100).toFixed(1)}%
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
                      <h4>
                        {titles[i]}
                        {filter.kind !== "presence" && (
                          <small> · {t("inArea")}</small>
                        )}
                      </h4>
                      <strong>
                        {view.count
                          ? Math.round((100 * first.length) / view.count) + "%"
                          : "N/A"}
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
                        <b>{start != null ? time(start) : "N/A"}</b>
                      </p>
                      {first.length > 0 && view.group !== -1 && (
                        <p className="winCount">
                          {t("wonByTeam")}{" "}
                          <b>
                            {first.filter((v) => v.won).length} / {first.length}
                          </b>
                        </p>
                      )}
                      {filter.kind === "presence" &&
                        view.group !== -1 &&
                        routes(first).length > 0 && (
                          <div className="byRoute">
                            <small>{t("fromZone")}</small>
                            {routes(first).map(([name, list]) => (
                              <button
                                key={name}
                                aria-pressed={route === name}
                                onClick={() =>
                                  setRoute(route === name ? "" : name)
                                }
                              >
                                <span>{nameOf(name)}</span>
                                <b>
                                  {list.length} / {first.length}
                                </b>
                                <span>
                                  {t("win")} ·{" "}
                                  {list.filter((v) => v.won).length}/
                                  {list.length}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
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
                      {route && (
                        <button
                          className="routeChip"
                          onClick={() => setRoute("")}
                        >
                          {nameOf(route)} → {nameOf(zone)} ·{" "}
                          {first.filter((v) => v.from === route).length} ×
                        </button>
                      )}
                      <div className="visitList">
                        {first
                          .filter((v) => !route || v.from === route)
                          .map((visit) => (
                            <button
                              key={visit.round}
                              aria-description={t(visit.won ? "win" : "loss")}
                              onClick={() => jumpTo(i, visit)}
                              title={
                                visit.opponent == null
                                  ? t("roundMark") + " " + (visit.round + 1)
                                  : [visit.player, visit.opponent]
                                      .map((idx) => (i && b ? b : a).names[idx])
                                      .join(" · ")
                              }
                            >
                              {visit.won ? (
                                <Check size={12} aria-hidden="true" />
                              ) : (
                                <X size={12} aria-hidden="true" />
                              )}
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
          {filter.kind === "presence" && filter.group !== -1 && (
            <p>{t("routeHint")}</p>
          )}
          <small>{t(level === "all" ? "layersHelp" : "floorHelp")}</small>
        </aside>
      </div>
    </section>
  );
}
type Controls = {
  identity: string;
  review: boolean;
  closeReview: () => void;
  game: Replay;
  initial?: Visit;
  hidden: boolean;
  seekTo?: Visit;
  sharedFloor: FloorState;
};
function Film({
  game,
  initial,
  hidden,
  seekTo,
  sharedFloor,
  review,
  identity,
  closeReview,
}: Controls) {
  const [visited, keep] = useState(false);
  useEffect(() => {
    if (review) keep(true);
  }, [review]);
  const { t } = useUI();
  const selfLabel = t("yourself");
  const [index, select] = useState(initial?.round ?? 0);
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(1);
  const [position, setPosition] = useState(
    Math.max(0, (initial?.t ?? 0) - (initial?.lead ?? 2)),
  );
  const [focus, follow] = useState(initial?.player ?? -1),
    [rival, pair] = useState(initial?.opponent ?? -1);
  const ref = useRef<HTMLCanvasElement>(null);
  const offsets = useRef<BadgeOffsets>(new Map());
  const current = useRef(position);
  const repaint = useRef<(() => void) | null>(null);
  const [economy, showEconomy] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rail.current,
      target = el?.children[index] as HTMLElement | undefined;
    if (!target || !el) return;
    const reveal = () => {
      const bounds = el.getBoundingClientRect();
      const slot = target.getBoundingClientRect();
      if (slot.left < bounds.left - 0.5 || slot.right > bounds.right + 0.5)
        el.scrollLeft +=
          slot.left - bounds.left - (bounds.width - slot.width) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    observer.observe(target);
    return () => observer.disconnect();
  }, [index, hidden]);
  const tags = useRef(new Map<number, Box>());
  const [showNames, setShowNames] = useState(() => {
    try {
      return localStorage.getItem("faang-show-names") !== "off";
    } catch {
      return true;
    }
  });
  const toggleNames = useCallback(() => {
    tags.current.clear();
    setShowNames((value) => !value);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("faang-show-names", showNames ? "on" : "off");
    } catch {
      /* Private browsing may disable storage. */
    }
  }, [showNames]);
  const rd = game.rounds[index];
  const field = useField(game, undefined, sharedFloor);
  const [editing, edit] = useState(false);
  const [saving, save] = useState(false);
  const drawing = editing && !hidden && !playing;
  const board = useBoard(index + "/" + field.level, drawing, rd.side);
  const control = useMapZoom(
    !drawing && focus >= 0,
    drawing ? board.tool : undefined,
  );
  const { view } = control;
  const { zoom } = view;
  const camera = useRef(view);
  useLayoutEffect(() => {
    camera.current = view;
    tags.current.clear();
    offsets.current.clear();
    repaint.current?.();
  }, [view]);
  const toggleDraw = useCallback(() => {
    play(false);
    setPosition(current.current);
    edit((v) => !v);
    save(false);
  }, []);
  useEffect(() => {
    if (playing || hidden) edit(false);
  }, [playing, hidden]);
  useEffect(() => {
    save(false);
  }, [index, field.level]);
  const seek = useCallback((n: number) => {
    tags.current.clear();
    offsets.current.clear();
    current.current = n;
    setPosition(n);
  }, []);
  const jump = useCallback(
    (n: number) => {
      seek(0);
      select(n);
      play(false);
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
    if (seekTo.player === -1) control.reset();
    select(seekTo.round);
    follow(seekTo.player);
    pair(seekTo.opponent ?? -1);
    seek(Math.max(0, seekTo.t - (seekTo.lead ?? 2)));
    play(false);
  }, [seekTo, seek]);
  useEffect(() => {
    if (hidden) {
      setPosition(current.current);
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
        drawing ? -1 : focus,
        rival,
        tags.current,
        camera.current.zoom,
        field.level,
        camera.current,
        selfLabel,
        showNames,
        offsets.current,
        drawing,
      );
    repaint.current = paint;
    const render = (now: number) => {
      if (playing)
        current.current = Math.min(
          rd.duration,
          current.current +
            (Math.max(0, Math.min(now - last, 200)) * speed) / 1000,
        );
      last = now;
      paint();
      if (!playing) {
        setPosition(current.current);
        return;
      }
      if (now - reported > 48 || current.current >= rd.duration) {
        reported = now;
        setPosition(current.current);
      }
      if (current.current < rd.duration) frame = requestAnimationFrame(render);
      else play(false);
    };
    render(last);
    let lastWidth = c.canvas.clientWidth,
      lastHeight = c.canvas.clientHeight;
    const watcher = new ResizeObserver(() => {
      if (
        c.canvas.clientWidth === lastWidth &&
        c.canvas.clientHeight === lastHeight
      )
        return;
      lastWidth = c.canvas.clientWidth;
      lastHeight = c.canvas.clientHeight;
      tags.current.clear();
      offsets.current.clear();
      paint();
    });
    watcher.observe(ref.current!);
    return () => {
      repaint.current = null;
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
    drawing,
    selfLabel,
    showNames,
    hidden,
  ]);
  useEffect(() => {
    if (hidden || economy) return;
    function key(e: KeyboardEvent) {
      if (document.querySelector(".guidePanel[open]")) return;
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        (e.target as HTMLElement)?.matches(
          "input:not([type=range]),select,textarea,[contenteditable]",
        )
      )
        return;
      if (
        (e.code === "KeyD" || (e.key === "Escape" && drawing)) &&
        !e.repeat &&
        !e.shiftKey
      ) {
        e.preventDefault();
        toggleDraw();
        return;
      }
      if (e.code === "KeyN" && !e.shiftKey && !e.repeat) {
        e.preventDefault();
        toggleNames();
        return;
      }
      if ((e.target as HTMLElement)?.matches("input[type=range]")) return;
      if (e.code === "Space" && !(e.target as HTMLElement)?.closest("button")) {
        e.preventDefault();
        toggle();
      }
      if (e.code === "Comma" || e.code === "Period") {
        e.preventDefault();
        play(false);
        seek(
          Math.max(
            0,
            Math.min(
              rd.duration,
              current.current + (e.code === "Comma" ? -1 : 1) / 16,
            ),
          ),
        );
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
  }, [rd, hidden, toggle, seek, economy, toggleNames, drawing, toggleDraw]);
  const players = interpolate(rd.frames, position);
  const clock = clockAt(rd, position);
  const base: Shape[] = drawing
    ? players.flatMap((player, slot) => {
        if (
          !player ||
          !visible(field.level, player, game.map) ||
          board.items.some((s) => s.slot === slot)
        )
          return [];
        const { x, y } = field.project(player);
        if (x < 0 || x > W || y < 0 || y > H) return [];
        return [
          {
            kind: "drawPlayer" as const,
            slot,
            points: [{ x: Math.round(x), y: Math.round(y) }],
          },
        ];
      })
    : [];
  const tactical = {
    ...board,
    items: [...base, ...board.items],
    change: (value: Shape[] | 1 | -1) =>
      board.change(
        Array.isArray(value)
          ? value.filter((item) => !base.includes(item))
          : value,
      ),
  };
  const tracked = players[focus];
  useLayoutEffect(() => {
    if (!drawing || focus < 0) return;
    const { dx, dy } = cameraView(
      players,
      rd,
      position,
      focus,
      field.project,
      camera.current,
      camera.current.zoom,
    );
    control.center(
      (W / 2 - dx) / camera.current.zoom,
      (H / 2 - dy) / camera.current.zoom,
    );
  }, [drawing, focus]);
  const actualFloor: Level =
    tracked && visible("lower", tracked, game.map) ? "lower" : "upper";
  const hasFloors = field.level !== "all";
  const other: Level = field.level === "upper" ? "lower" : "upper";
  useEffect(() => {
    if (!hasFloors || focus < 0 || hidden || !tracked) return;
    field.setFloor(actualFloor);
  }, [focus, hasFloors, actualFloor, index, hidden, !!tracked]);
  const offFloor =
    hasFloors &&
    players.some(Boolean) &&
    !players.some((p) => p && visible(field.level, p, game.map));
  const goFloor = (level: Level) => {
    field.setFloor(level);
    follow(-1);
    pair(-1);
    control.reset();
    tags.current.clear();
    offsets.current.clear();
  };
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
  const strength = useMemo(
    () => (active >= 0 ? aliveChange(rd, plays[active].t) : undefined),
    [rd, plays, active],
  );
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = feed.current;
    if (!list || hidden) return;
    function reveal(list: HTMLDivElement) {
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
      // On phones the feed may only be partly visible under the timeline.
      // Scroll within the feed, never displace the map or the page.
      const visibleHeight = Math.min(
        area.height,
        window.innerHeight - area.top,
      );
      const height = visibleHeight >= box.height ? visibleHeight : area.height;
      if (box.bottom > area.top + height || box.top < area.top) {
        scroller.scrollTop += box.top - area.top - (height - box.height) / 2;
      }
    }
    reveal(list);
    const observer = new ResizeObserver(() => reveal(list));
    observer.observe(list);
    observer.observe(list.parentElement!);
    return () => observer.disconnect();
  }, [active, hidden, index, plays]);
  const onPlayer = (i: number) => {
    follow(focus === i ? -1 : i);
    pair(-1);
    if (focus === i) control.reset();
  };
  return (
    <>
      {(visited || review) && (
        <ReviewPanel
          key={identity}
          active={review}
          identity={identity}
          game={game}
          field={field}
          snapshot={{
            round: index,
            t: position,
            level: field.level,
            player: focus,
            opponent: rival,
            won: rd.side === rd.winner,
            items: board.items,
            note: "",
          }}
          jump={(v, items) => {
            const level = v.level ?? field.level;
            field.setFloor(level);
            play(false);
            control.reset();
            select(v.round);
            follow(v.player);
            pair(v.opponent ?? -1);
            seek(Math.max(0, v.t - (v.lead ?? 3)));
            save(false);
            if (items?.length) {
              board.load(v.round + "/" + level, items);
              edit(true);
            }
            closeReview();
          }}
        />
      )}
      <div className="film" hidden={review} style={squadStyle(rd.side)}>
        <aside className="people">
          {[0, 1].map((team) => (
            <section key={team} className={"squad" + team}>
              <h3>
                <span>
                  <SideEmblem side={team ? 5 - rd.side : rd.side} />
                  {t(team ? "enemy" : "mine")} ·{" "}
                  {(rd.side === 2) !== !!team ? "T" : "CT"}
                </span>
                <b>
                  {players.slice(team * 5, team * 5 + 5).filter(Boolean).length}
                  /5
                </b>
              </h3>
              {game.names.slice(team * 5, team * 5 + 5).map((n, j) => {
                const i = team * 5 + j,
                  p = players[i];
                return (
                  <PlayerCard
                    key={i}
                    i={i}
                    p={p}
                    name={n}
                    self={i === game.me}
                    selected={focus === i || rival === i}
                    follow={() => onPlayer(i)}
                  />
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
          <div className="replayTop">
            <div className="topRow">
              <div
                className="roundMenu"
                data-round={index + 1 + " · " + (rd.side === 2 ? "T" : "CT")}
              >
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
              </div>
              <div className="clockScore">
                <strong
                  className="squad0"
                  aria-label={t("mine") + " " + score[0]}
                >
                  <SideEmblem side={rd.side} />
                  {score[0]}
                </strong>
                <GameTimer clock={clock} />
                <strong
                  className="squad1"
                  aria-label={t("enemy") + " " + score[1]}
                >
                  {score[1]}
                  <SideEmblem side={5 - rd.side} />
                </strong>
              </div>
              <button
                type="button"
                className="drawBtn"
                aria-label={t(drawing ? "drawDone" : "drawMode")}
                aria-pressed={drawing}
                title={t(drawing ? "drawDone" : "drawMode") + " (D)"}
                aria-keyshortcuts="D"
                onClick={toggleDraw}
              >
                {drawing ? <Check size={18} /> : <PenLine size={17} />}
                <span>{t(drawing ? "drawDone" : "drawMode")}</span>
              </button>
            </div>
            <div className="clockDetail">
              {clock.attempt || clock.outcome ? (
                <AttemptBar clock={clock} names={game.names} />
              ) : (
                <div className="liveSides">
                  <b className="squad0">
                    {rd.side === 2 ? "T" : "CT"} ·{" "}
                    {players.slice(0, 5).filter(Boolean).length}/5
                  </b>
                  <span>
                    {t("elapsedTime")} {time(position)}
                  </span>
                  <b className="squad1">
                    {players.slice(5, 10).filter(Boolean).length}/5 ·{" "}
                    {rd.side === 2 ? "CT" : "T"}
                  </b>
                </div>
              )}
            </div>
          </div>
          <div className="mapStage" {...control.stage}>
            <canvas
              width={W * 2}
              height={H * 2}
              ref={ref}
              aria-label={game.map + " · " + t("film")}
              role="img"
              aria-description={[
                t("markerKey"),
                t("panHint"),
                !drawing && c4Description(game, rd, position, t),
              ]
                .filter(Boolean)
                .join(" · ")}
              {...control.canvas}
            />
            {drawing && (
              <DrawingLayer
                map={game.map}
                level={field.level}
                key={board.scope + board.tool}
                board={tactical}
                zoom={zoom}
                dx={W / 2 - view.x * zoom}
                dy={H / 2 - view.y * zoom}
              />
            )}
            {!drawing && offFloor && (
              <button className="changeFloor" onClick={() => goFloor(other)}>
                {t("otherFloor")} ·{" "}
                {t(other === "lower" ? "downstairs" : "upper")} →
              </button>
            )}
          </div>
          <div className="mapActions">
            {drawing ? (
              <div className="inkDock">
                {saving ? (
                  <SaveSheet
                    items={tactical.items}
                    side={rd.side}
                    map={slug(game.map)}
                    level={field.level}
                    onSaved={() => {}}
                    close={() => save(false)}
                  />
                ) : (
                  <>
                    {(board.tool === "drawPlayer" ||
                      board.tool === "drawSmoke") && (
                      <Roster board={board} names={game.names} />
                    )}
                    <div className="inkLine">
                      <Toolbar board={board}>
                        <button
                          className="icon saveReplay"
                          title={t("tacticSave")}
                          aria-label={t("tacticSave")}
                          onClick={() => save(true)}
                        >
                          <Save size={18} />
                        </button>
                      </Toolbar>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <div
                  className="mapTag"
                  onChangeCapture={(e) => {
                    if (e.target instanceof HTMLSelectElement)
                      goFloor(e.target.value as Level);
                  }}
                >
                  {field.caption}
                </div>
                <button
                  type="button"
                  className="namesToggle"
                  aria-pressed={showNames}
                  aria-keyshortcuts="N"
                  aria-label={t("showNameTags")}
                  title={t("showNameTags") + " (N)"}
                  onClick={toggleNames}
                >
                  {showNames ? (
                    <Eye size={16} aria-hidden="true" />
                  ) : (
                    <EyeOff size={16} aria-hidden="true" />
                  )}
                  {t("nameTags")}
                </button>
              </>
            )}
            <ZoomControls control={control} />
          </div>
        </div>
        <aside className="feed">
          <h3>
            {t("feed")}{" "}
            {strength ? (
              <small
                className="aliveChange"
                title={t("aliveChange")}
                aria-label={
                  t("aliveChange") +
                  " " +
                  strength.before.join(" v ") +
                  " → " +
                  strength.after.join(" v ")
                }
              >
                <span>{strength.before.join("v")} → </span>
                <b className="squad0">{strength.after[0]}</b>v
                <b className="squad1">{strength.after[1]}</b>
              </small>
            ) : (
              <small>{rival >= 0 ? t("allRounds") : plays.length}</small>
            )}
          </h3>
          <div className="duels" ref={feed}>
            {plays.map((e, i) => (
              <Kill
                key={i}
                event={e}
                side={game.rounds[e.num].side}
                names={game.names}
                me={game.me}
                current={i === active}
                seen={e.num < index || (e.num === index && e.t <= position)}
                stamp={
                  (rival >= 0 ? "R" + (e.num + 1) + " · " : "") + time(e.t)
                }
                go={() => {
                  select(e.num);
                  seek(Math.max(0, e.t - 2));
                  play(true);
                }}
              />
            ))}
            {!plays.length && <p>{t("noEvents")}</p>}
          </div>
        </aside>
        <div className="deck">
          {economy && rd.economy && (
            <EconomySheet
              buy={rd.economy}
              me={game.me}
              side={rd.side}
              names={game.names}
              round={index + 1}
              close={() => showEconomy(false)}
            />
          )}
          <div className="railTools">
            {rd.economy && (
              <button
                className="economyBtn"
                aria-haspopup="dialog"
                onClick={(e) => {
                  e.currentTarget.focus({ preventScroll: true });
                  play(false);
                  showEconomy(true);
                }}
              >
                <Wallet size={15} />
                {t("buy")}
              </button>
            )}
            <div ref={rail} className="roundsRail">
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
                  aria-label={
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
                  {r.side === r.winner ? (
                    <Check size={11} aria-hidden="true" />
                  ) : (
                    <X size={11} aria-hidden="true" />
                  )}
                  {i + 1}
                </button>
              ))}
            </div>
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
                aria-valuetext={time(position) + " / " + time(rd.duration)}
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
                      left:
                        "clamp(0px, " +
                        (100 * e.t) / rd.duration +
                        "%, 100% - 3px)",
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
    </>
  );
}
export default function Viewer({
  identity,
  game,
  back,
  clear,
  initial,
  compare,
  analytics = false,
}: {
  identity: string;
  analytics?: boolean;
  compare?: () => void;
  game: Replay;
  back: () => void;
  clear: () => void;
  initial?: Visit;
}) {
  const { t } = useUI();
  const sharedFloor = useFloor(game.map, initial?.level);
  const [tab, setTab] = useState<"film" | "heat" | "review" | "analytics">(
    analytics ? "analytics" : "film",
  );
  const review = tab === "review",
    showHeat = tab === "heat",
    stats = tab === "analytics";
  const [keepHeat, remember] = useState(false);
  const [keepAnalytics, rememberAnalytics] = useState(analytics);
  const [visit, go] = useState<Visit>();
  const [full, setFull] = useState(false),
    [help, explain] = useState(false);
  const [removing, setRemoving] = useState(false);
  const shell = useRef<HTMLElement>(null);
  function showFilm() {
    setTab("film");
    shell.current
      ?.querySelector<HTMLButtonElement>(".viewHeader .segmented button")
      ?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    // The tabs share a scroll container. After selecting a round low
    // on a phone, place the player and its controls back in view.
    const panel = shell.current?.closest(".panel");
    if (panel) panel.scrollTop = 0;
  }, [tab, visit]);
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
        <div className="segmented" role="group" aria-label={t("guideMenu")}>
          <button
            aria-label={t("film")}
            aria-pressed={tab === "film"}
            onClick={() => {
              setTab("film");
            }}
          >
            <Activity size={16} />
            <span className="fullTab">{t("film")}</span>
            <span className="shortTab">2D</span>
          </button>
          <button
            aria-pressed={showHeat}
            onClick={() => {
              remember(true);
              setTab("heat");
            }}
          >
            <MapIcon size={16} />
            {t("heat")}
          </button>
          <button
            className="reviewTab"
            aria-pressed={review}
            onClick={() => {
              setTab("review");
            }}
          >
            {t("reviewTab")}
          </button>
          <button
            className="analyticsTab"
            title={t("demoAnalytics")}
            aria-label={t("demoAnalytics")}
            aria-pressed={stats}
            onClick={() => {
              rememberAnalytics(true);
              setTab("analytics");
            }}
          >
            <ChartNoAxesCombined size={18} />
            <span>{t("demoAnalytics")}</span>
          </button>
          {compare && (
            <button
              className="compareReplay"
              aria-label={t("compareShort")}
              title={t("compareHeat")}
              onClick={compare}
            >
              <ArrowLeftRight size={17} />
              <span>{t("compareShort")}</span>
            </button>
          )}
        </div>
        <button
          className="icon"
          aria-label={t("removeReplay")}
          title={t("removeReplay")}
          aria-haspopup="dialog"
          onClick={(e) => {
            // WebKit does not focus a clicked button. The dialog restores focus to the active element.
            e.currentTarget.focus({ preventScroll: true });
            setRemoving(true);
          }}
        >
          <Trash2 size={17} />
        </button>
        <div className="tools">
          <button
            className="icon"
            aria-label={t("guide")}
            title={t("guide")}
            aria-haspopup="dialog"
            aria-expanded={help}
            onClick={(e) => {
              e.currentTarget.focus({ preventScroll: true });
              explain(!help);
            }}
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
      {help && <ReplayGuide close={() => explain(false)} />}
      {removing && (
        <RemoveReplay cancel={() => setRemoving(false)} remove={clear} />
      )}
      {keepAnalytics && (
        <div hidden={!stats}>
          <DemoAnalytics
            game={game}
            jump={(v) => {
              go({ ...v });
              showFilm();
            }}
          />
        </div>
      )}
      <div hidden={showHeat || stats} className="filmSlot">
        <Film
          game={game}
          sharedFloor={sharedFloor}
          identity={identity}
          review={review}
          closeReview={() => {
            showFilm();
          }}
          hidden={tab !== "film"}
          initial={initial}
          seekTo={visit}
        />
      </div>
      {keepHeat && (
        <div hidden={!showHeat}>
          <Heatmaps
            sharedFloor={sharedFloor}
            a={game}
            titles={[game.map]}
            onJump={(_, v) => {
              go({ ...v });
              showFilm();
            }}
          />
        </div>
      )}
    </section>
  );
}

function RemoveReplay({
  cancel,
  remove,
}: {
  cancel: () => void;
  remove: () => void;
}) {
  const { t } = useUI();
  const ref = useModal();
  return (
    <dialog
      ref={ref}
      className="guidePanel removePanel"
      aria-label={t("clearTitle")}
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        cancel();
      }}
    >
      <div>
        <h3>{t("clearTitle")}</h3>
        <p>{t("clearExplain")}</p>
        <div className="removeActions">
          <button className="subBtn" onClick={cancel}>
            {t("cancel")}
          </button>
          <button className="primary" onClick={remove}>
            {t("removeReplay")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
function ReplayGuide({ close }: { close: () => void }) {
  const { t } = useUI();
  const ref = useModal();
  return (
    <dialog
      ref={ref}
      className="guidePanel"
      aria-label={t("guide")}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        close();
      }}
    >
      <div>
        <header>
          <h3>{t("guide")}</h3>
          <button className="icon" aria-label={t("close")} onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="guideSections">
          {(
            [
              ["heat", "guideHeat"],
              ["reviewTab", "guideCoach"],
              ["demoAnalytics", "guideStats"],
            ] as const
          ).map(([label, copy]) => (
            <p key={label}>
              <strong>{t(label)}</strong>
              {t(copy)}
            </p>
          ))}
        </div>
        <details>
          <summary>{t("guideControls")}</summary>
          <dl>
            {(
              [
                [t("guideSpace"), "guidePlay"],
                ["← / →", "guideSeek"],
                [", / .", "guideStep"],
                ["N", "nameTags"],
                ["D", "drawMode"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <dt>
                  <kbd>{key}</kbd>
                </dt>
                <dd>{t(label)}</dd>
              </div>
            ))}
          </dl>
        </details>
        <details>
          <summary>{t("guideMap")}</summary>
          <p>{t("markerKey")}</p>
          <p>{t("c4Key")}</p>
          <p>{t("guideBody")}</p>
          <p>{t("panHint")}</p>
          <p>{t("topoHint")}</p>
        </details>
        <details>
          <summary>{t("guideTime")}</summary>
          <p>{t("clockHint")}</p>
          <p>{t("guideMarks")}</p>
          <p>{t("hudGuide")}</p>
          <UtilityLegend />
        </details>
        <details>
          <summary>{t("drawMode")}</summary>
          <p>{t("drawHint")}</p>
          <p>{t("boardKeyboard")}</p>
        </details>
      </div>
    </dialog>
  );
}
