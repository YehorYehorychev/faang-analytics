import {
  useState,
  useLayoutEffect,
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
  ChevronDown,
  Map as MapIcon,
  Activity,
  Trash2,
  Maximize,
  Minimize,
  CircleHelp,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  Scan,
  Check,
  X,
  Contrast,
  Clock3,
  Wallet,
} from "lucide-react";
import type { Replay } from "./types";
import { Dropdown, useUI } from "../ui";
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
import { draw, interpolate, type Box } from "./radar";
import "./viewer.css";
import { aliveChange } from "./motion";
import { EconomySheet } from "./Economy";
import type { BadgeOffsets } from "./badges";
import { Kill, PlayerCard, UtilityLegend } from "./Hud";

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
              {data.count ? data.eventRounds + " / " + data.count : "—"}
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
                <b>{percent == null ? "—" : percent + "%"}</b>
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
    change((old) => ({ ...old, ...values }));
    pick("");
  }
  const { bg, project, caption, level, terrain, outlines } = useField(
    a,
    b,
    sharedFloor,
  );
  const views = useMemo(
    () =>
      [a, ...(b ? [b] : [])].map((game) => heat(game, filter, project, level)),
    [a, b, filter, project, level],
  );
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
                      <h4>
                        {titles[i]}
                        {filter.kind !== "presence" && (
                          <small> · {t("inArea")}</small>
                        )}
                      </h4>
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
  game: Replay;
  initial?: Visit;
  hidden: boolean;
  seekTo?: Visit;
  sharedFloor: FloorState;
};
function Film({ game, initial, hidden, seekTo, sharedFloor }: Controls) {
  const { t } = useUI();
  const selfLabel = t("yourself");
  const [index, select] = useState(initial?.round ?? 0);
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(1);
  const [position, setPosition] = useState(
    Math.max(0, (initial?.t ?? 0) - (initial?.lead ?? 2)),
  );
  const [focus, follow] = useState(initial?.player ?? -1),
    [rival, pair] = useState(initial?.opponent ?? -1),
    [zoom, setZoom] = useState(1);
  const ref = useRef<HTMLCanvasElement>(null);
  const offsets = useRef<BadgeOffsets>(new Map());
  const current = useRef(position);
  const camera = useRef({ x: W / 2, y: H / 2 });
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const repaint = useRef<(() => void) | null>(null);
  function magnify(point = { x: W / 2, y: H / 2 }) {
    drag.current = null;
    camera.current = point;
    tags.current.clear();
    offsets.current.clear();
    setZoom(zoom > 1 ? 1 : 2);
  }
  function moveCamera(x: number, y: number) {
    const limit = (v: number, length: number) => {
      const pad = length / (2 * zoom);
      return Math.max(pad, Math.min(length - pad, v));
    };
    camera.current = {
      x: limit(camera.current.x + x, W),
      y: limit(camera.current.y + y, H),
    };
    if (!playing) repaint.current?.();
  }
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
    if (seekTo.player === -1) setZoom(1);
    select(seekTo.round);
    follow(seekTo.player);
    pair(seekTo.opponent ?? -1);
    seek(Math.max(0, seekTo.t - (seekTo.lead ?? 2)));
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
        camera.current,
        selfLabel,
        showNames,
        offsets.current,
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
      if (!playing) return;
      if (now - reported > 70 || current.current >= rd.duration) {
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
    selfLabel,
    showNames,
    zoom,
    hidden,
  ]);
  useEffect(() => {
    if (hidden || economy) return;
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        (e.target as HTMLElement)?.matches(
          "input:not([type=range]),select,textarea,[contenteditable]",
        )
      )
        return;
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
  }, [rd, hidden, toggle, seek, economy, toggleNames]);
  const players = interpolate(rd.frames, position);
  const tracked = players[focus];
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
    camera.current = { x: W / 2, y: H / 2 };
    follow(-1);
    pair(-1);
    setZoom(1);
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
    if (focus === i) setZoom(1);
  };
  return (
    <div className="film">
      <aside className="people">
        {[0, 1].map((team) => (
          <section key={team} className={"squad" + team}>
            <h3>
              <span>
                <i className="teamShape" aria-hidden="true" />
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
        <div className="roundMenu">
          <strong className="squad0" aria-label={t("mine") + " " + score[0]}>
            <i className="teamShape" aria-hidden="true" />
            {score[0]}
          </strong>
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
          <strong className="squad1" aria-label={t("enemy") + " " + score[1]}>
            {score[1]}
            <i className="teamShape" aria-hidden="true" />
          </strong>
        </div>
        <div className="mapStage">
          <canvas
            width={W * 2}
            height={H * 2}
            ref={ref}
            aria-label={game.map + " · " + t("film")}
            role="img"
            aria-description={t("markerKey") + " " + t("panHint")}
            tabIndex={zoom > 1 && focus < 0 ? 0 : undefined}
            onKeyDown={(e) => {
              if (
                zoom <= 1 ||
                focus >= 0 ||
                !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
                  e.key,
                ) ||
                e.altKey ||
                e.ctrlKey ||
                e.metaKey
              )
                return;
              e.preventDefault();
              e.stopPropagation();
              moveCamera(
                45 *
                  (Number(e.key === "ArrowRight") -
                    Number(e.key === "ArrowLeft")),
                45 *
                  (Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")),
              );
            }}
            className={
              zoom > 1 ? (focus < 0 ? "pannable" : "tracking") : "zoomable"
            }
            onDoubleClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const k = Math.min(r.width / W, r.height / H);
              const x = (e.clientX - r.left - r.width / 2) / k + W / 2,
                y = (e.clientY - r.top - r.height / 2) / k + H / 2;
              if (x >= 0 && x <= W && y >= 0 && y <= H) magnify({ x, y });
            }}
            onPointerDown={(e) => {
              if (zoom === 1 || focus >= 0 || e.button !== 0 || !e.isPrimary)
                return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerMove={(e) => {
              const last = drag.current;
              if (!last || last.id !== e.pointerId || zoom === 1 || focus >= 0)
                return;
              const { clientWidth: w, clientHeight: h } = e.currentTarget;
              const k = zoom * Math.min(w / W, h / H);
              if (!k) return;
              moveCamera((last.x - e.clientX) / k, (last.y - e.clientY) / k);
              last.x = e.clientX;
              last.y = e.clientY;
            }}
          />
          {offFloor && (
            <button className="changeFloor" onClick={() => goFloor(other)}>
              {t("otherFloor")} ·{" "}
              {t(other === "lower" ? "downstairs" : "upper")} →
            </button>
          )}
        </div>
        <div className="mapActions">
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
          <button
            className="icon magnify"
            title={t("zoom")}
            aria-label={t("zoom")}
            aria-pressed={zoom > 1}
            onClick={() => magnify()}
          >
            {zoom > 1 ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          </button>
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
              names={game.names}
              me={game.me}
              current={i === active}
              seen={e.num < index || (e.num === index && e.t <= position)}
              stamp={(rival >= 0 ? "R" + (e.num + 1) + " · " : "") + time(e.t)}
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
              onClick={() => {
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
  const sharedFloor = useFloor(game.map, initial?.level);
  const [keepHeat, remember] = useState(false);
  const [showHeat, toggle] = useState(false),
    [visit, go] = useState<Visit>();
  const [full, setFull] = useState(false),
    [help, explain] = useState(false);
  const shell = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    // The two tabs share a scroll container. After selecting a round low
    // on a phone, place the player and its controls back in view.
    const panel = shell.current?.closest(".panel");
    if (panel) panel.scrollTop = 0;
  }, [showHeat, visit]);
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
          <button
            aria-pressed={showHeat}
            onClick={() => {
              remember(true);
              toggle(true);
            }}
          >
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
          <span>
            {t("markerKey")} {t("guideBody")} {t("panHint")}
            <br />
            <br />
            {t("hudGuide")}
            <UtilityLegend />
            {t("topoHint")}
          </span>
        </button>
      )}
      <div hidden={showHeat} className="filmSlot">
        <Film
          game={game}
          sharedFloor={sharedFloor}
          hidden={showHeat}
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
              toggle(false);
            }}
          />
        </div>
      )}
    </section>
  );
}
