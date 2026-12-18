import { useState, useMemo, useEffect, useRef } from "react";
import {
  Play,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPinned,
} from "lucide-react";
import { Dropdown, useUI } from "../ui";
import type { Visit } from "./heat";
import {
  dwellSeconds,
  formations,
  lane,
  openingAt,
  setupSeconds,
} from "./formations";
import { nameOf, calibration, floorCut, slug } from "./map";
import { elapsed, RoundLinks, SiteBreakdown } from "./SiteBreakdown";
import type { Point } from "./types";
import type { T } from "../i18n";
import { surveyFor, type Atlas } from "./terrain";
import type { Replay } from "./types";
import { playerSide, type Side } from "./sides";

type Props = { game: Replay; jump: (v: Visit) => void };
type Scope = { side: Side; squad: 0 | 1; at: number };
function zoneName(zone: string, t: T) {
  if (!zone || zone === "Unresolved") return t("setupNoZone");
  if (zone === "NearA" || zone === "NearB")
    return t("setupNear") + " " + zone.slice(-1);
  if (zone === "CTSpawn" || zone === "TSpawn")
    return t("setupSpawn") + " " + zone.slice(0, -5);
  return nameOf(zone);
}
// Keep the exact coordinate. Only nudge the numbered label in a cluster.
function markerPosition(dot: Point, labels: Point[], dots: Point[]) {
  for (const radius of [0, 100, 150, 200, 250]) {
    for (let i = 0; i < (radius ? 16 : 1); i++) {
      const angle = (i * Math.PI) / 8;
      const x = dot.x + Math.cos(angle) * radius,
        y = dot.y + Math.sin(angle) * radius;
      if (x < 10 || x > 1014 || y < 10 || y > 1014) continue;
      if (labels.some((p) => Math.hypot(p.x - x, p.y - y) < 102)) continue;
      if (dots.some((p) => p !== dot && Math.hypot(p.x - x, p.y - y) < 60))
        continue;
      return { x, y };
    }
  }
  return dot;
}
// Use the replay's calibrated floor. The list remains available if there is no atlas.
function SetupMap({
  map,
  points,
  squad,
}: {
  map: string;
  points: (Point | null)[];
  squad: 0 | 1;
}) {
  const { t } = useUI();
  const [atlas, setAtlas] = useState<Atlas | null>();
  useEffect(() => {
    const meta = calibration(map);
    if (!meta) return;
    let live = true;
    const [x, y, scale] = meta;
    surveyFor(slug(map), [x, y, scale], floorCut(map)).then(
      (a) => {
        if (live) setAtlas(a);
      },
      () => {
        if (live) setAtlas(null);
      },
    );
    return () => {
      live = false;
    };
  }, [map]);
  if (!atlas?.all)
    return (
      <div className="setupMini">
        {atlas === null || !calibration(map) || atlas
          ? t("setupMapFallback")
          : null}
      </div>
    );
  const [x, y, scale] = atlas.projection;
  const dots = points.flatMap((pt, i) =>
    pt
      ? [
          {
            x: (pt.x - x) / scale,
            y: (y - pt.y) / scale,
            id: squad * 5 + i + 1,
          },
        ]
      : [],
  );
  const labels: Point[] = [];
  for (const dot of dots) {
    const label = markerPosition(dot, labels, dots);
    labels.push(label);
  }
  return (
    <svg aria-hidden="true" className="setupMini" viewBox="-36 -36 1096 1096">
      <path d={atlas.all.floor} fill="#334354" fillRule="evenodd" />
      {["A", "B"].map((k) => {
        const zone = atlas.all?.zones["Bombsite" + k];
        return (
          zone && (
            <g key={k}>
              <path
                d={zone[2]}
                fill={k === "A" ? "#82592f" : "#5e518b"}
                fillRule="evenodd"
              />
              <text
                x={zone[0]}
                y={zone[1] + 22}
                textAnchor="middle"
                fill="#fff"
                fontWeight="800"
                fontSize={64}
              >
                {k}
              </text>
            </g>
          )
        );
      })}
      {dots.map((p, i) =>
        labels[i].x !== p.x || labels[i].y !== p.y ? (
          <g key={p.id} stroke="var(--side)">
            <line
              strokeWidth={7}
              x1={p.x}
              y1={p.y}
              x2={labels[i].x}
              y2={labels[i].y}
            />
            <circle cx={p.x} cy={p.y} r={12} fill="var(--side)" />
          </g>
        ) : null,
      )}
      {labels.map((pt, i) => (
        <g key={dots[i].id} transform={"translate(" + pt.x + " " + pt.y + ")"}>
          <circle r={46} fill="var(--side)" stroke="#0a1119" strokeWidth={8} />
          <text
            textAnchor="middle"
            y={22}
            fontSize={dots[i].id === 10 ? 53 : 64}
            fontWeight="800"
            fill="#07101b"
          >
            {dots[i].id}
          </text>
        </g>
      ))}
    </svg>
  );
}
function SideSetups({
  game,
  jump,
  side,
  squad,
  at,
  preview,
}: Props & Scope & { preview: (round: number) => void }) {
  const { t } = useUI();
  const {
    total,
    complete,
    losses,
    missing,
    short,
    players,
    patterns,
    partial,
    repeats,
  } = useMemo(() => formations(game, squad, side, at), [game, squad, side, at]);
  const partialCount = partial.reduce((sum, p) => sum + p.examples.length, 0);
  function pattern({ groups, examples }: (typeof patterns)[number]) {
    const id = JSON.stringify(groups);
    const full = groups.reduce((sum, [, n]) => sum + n, 0) === 5;
    const size = full ? complete : partialCount;
    const share = Math.round((100 * examples.length) / size);
    return (
      <details key={id} className="setupLine">
        <summary>
          <span>
            {groups.map(([area, n]) => (
              <span key={area}>
                <b>{n}</b> {zoneName(area, t)}
              </span>
            ))}
          </span>
          <strong>
            {examples.length} / {size}
          </strong>
          <b>{size > 1 ? share + "%" : null}</b>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="setupExamples">
          {examples.map(({ round, places }) => (
            <div key={round}>
              <button
                className="subBtn"
                data-round={round}
                onClick={() =>
                  jump({
                    round,
                    t: at,
                    lead: 0,
                    player: -1,
                    level: "all",
                    won: game.rounds[round].winner === side,
                  })
                }
              >
                <Play size={14} />
                {t("utilityRound")} {round + 1} · {at} {t("utilitySeconds")}
              </button>
              <button
                className="subBtn pickOpening"
                onClick={() => preview(round)}
              >
                <MapPinned size={16} aria-hidden />
                {t("setupViewRound")}
              </button>
              <div className="setupPositions">
                <dl>
                  {players.map(({ index }, j) => {
                    const area = lane(game.map, places[j]);
                    return (
                      <div key={index}>
                        <dt>
                          <b>{index + 1}</b> {game.names[index]}
                        </dt>
                        <dd>
                          {zoneName(places[j], t)}
                          {area !== places[j] &&
                            !/^(Near|Bombsite)[AB]$/.test(places[j]) && (
                              <b> · {area}</b>
                            )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            </div>
          ))}
        </div>
      </details>
    );
  }
  return (
    <section className="sideSetups" data-side={side}>
      <div className="setupCount">
        <h4>
          {t(squad ? "enemy" : "mine")} · {side === 3 ? "CT" : "T"}
        </h4>
        <span>
          {t("setupStats")}{" "}
          <b>
            {complete} / {total}
          </b>
        </span>
      </div>
      {losses.length > 0 && (
        <details className="setupLosses">
          <summary>
            {t("setupEarly").replace("{s}", String(at))} ·{" "}
            <strong>
              {losses.length} / {total}
            </strong>
          </summary>
          <p>{t("setupLostFirst")}</p>
          <RoundLinks events={losses} game={game} jump={jump} />
        </details>
      )}
      {short + missing > 0 && (
        <p>
          {[
            short ? t("setupShort") + " · " + short : "",
            missing ? t("setupUnknown") + " · " + missing : "",
          ]
            .filter(Boolean)
            .join(" / ")}
        </p>
      )}
      {repeats.length > 0 && (
        <div className="setupRepeat">
          <strong>{t("setupRepeat")}</strong>
          {repeats.map(({ area, size, count }) => (
            <div key={area}>
              <b>
                {size} × {zoneName(area, t)}
              </b>
              <span>
                {count} / {complete} · {Math.round((100 * count) / complete)}%
              </span>
            </div>
          ))}
        </div>
      )}
      {total > 0 &&
        (complete < 2 ? (
          <p>{t("setupFew")}</p>
        ) : (
          patterns.length === complete && <p>{t("setupOnce")}</p>
        ))}
      {complete > 0 && <h4 className="setupFull">{t("setupFull")}</h4>}
      <div role="group" aria-label={t("setupShare")}>
        {patterns.slice(0, 3).map(pattern)}
        {patterns.length > 3 && (
          <details className="setupMore">
            <summary>
              {t("setupMore")} · {patterns.length - 3}
            </summary>
            {patterns.slice(3).map(pattern)}
          </details>
        )}
      </div>
      {partialCount > 0 && (
        <div className="setupPartial">
          <h4>
            {t("setupPartial")} · {partialCount}
          </h4>
          {partial.map(pattern)}
        </div>
      )}
      {total > 0 && (
        <div className="setupDwell">
          <h4>
            {t("setupTime")} · {at - dwellSeconds}–{at} {t("utilitySeconds")}
          </h4>
          <p>{t("setupDwell")}</p>
          {players.map(({ index, zones }) => {
            const primary =
              zones.find(
                ([name]) => name !== "Unresolved" && !name.endsWith("Spawn"),
              ) ?? zones[0];
            if (!primary)
              return (
                <div className="setupNoData" key={index}>
                  <strong>{game.names[index]}</strong> {t("setupUnknown")}
                </div>
              );
            const sum = zones.reduce((s, [, v]) => s + v, 0);
            return (
              <details key={index}>
                <summary>
                  <strong>{game.names[index]}</strong>
                  <span>{zoneName(primary[0], t)}</span>
                  <b>{primary[1].toFixed(1) + " " + t("utilitySeconds")}</b>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <dl>
                  {zones.map(([zone, value]) => (
                    <div key={zone}>
                      <dt>{zoneName(zone, t)}</dt>
                      <dd>
                        <i
                          aria-hidden="true"
                          style={{ width: (value * 100) / sum + "%" }}
                        />
                      </dd>
                      <dd>
                        {value.toFixed(1)} {t("utilitySeconds")}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}

function RoundMap({
  game,
  round,
  at,
  squad,
  side,
}: { game: Replay; round: number } & Scope) {
  const { t } = useUI();
  const { groups, slots, short } = openingAt(game, round, squad, at);
  const unknown = slots.filter(
    (s) => !s.dead && (!s.place || s.place === "Unresolved"),
  ).length;
  const dead = slots.filter((s) => s.dead).length;
  return (
    <section className="roundMap" data-side={side} data-squad={squad}>
      <h4>
        <b>{side === 3 ? "CT" : "T"}</b> {t(squad ? "enemy" : "mine")}
      </h4>
      <div className="mapGroups">
        {groups.map(([name, n]) => (
          <span key={name}>
            <strong>{n}</strong> {zoneName(name, t)}
          </span>
        ))}
        {!short && unknown > 0 && (
          <span>
            <strong>{unknown}</strong> {t("setupNoZone")}
          </span>
        )}
        {!short && dead > 0 && (
          <span>
            <strong>{dead}</strong> {t("setupDead")}
          </span>
        )}
      </div>
      {short ? (
        <p>{t("setupEnd")}</p>
      ) : !slots.some((s) => s.point || s.dead) ? (
        <p>{t("setupNoFrame")}</p>
      ) : (
        <div className="mapBody">
          <SetupMap
            map={game.map}
            points={slots.map((s) => s.point)}
            squad={squad}
          />
          <dl>
            {slots.map(({ index, dead, place }) => (
              <div key={index} data-dead={dead}>
                <dt>
                  <b>{index + 1}</b>
                  {game.names[index]}
                </dt>
                <dd>{dead ? t("setupEliminated") : zoneName(place, t)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
const squadOrder = [1, 0] as const;
export function Setups({ game, jump }: Props) {
  const { t } = useUI();
  const [at, setTime] = useState(20);
  const [selection, select] = useState<number>();
  const [rounds, first] = useMemo(() => {
    const rounds: [number[], number[]] = [[], []];
    game.rounds.forEach((rd, i) => {
      const side = playerSide(rd.side, 0);
      if (side) rounds[side === 3 ? 0 : 1].push(i);
    });
    // Start on an actual example of the most common complete CT formation.
    const first = ([0, 1] as const).map((squad) => {
      const ct = formations(game, squad, 3, 20);
      return (
        (ct.patterns[0] ?? ct.partial[0])?.examples[0].round ?? rounds[squad][0]
      );
    });
    return [rounds, first] as const;
  }, [game]);
  const section = useRef<HTMLElement>(null);
  const round = selection ?? first[1] ?? first[0];
  if (round == null) return null;
  const rd = game.rounds[round];
  const ct = rd.side === 3 ? 0 : 1;
  const indices = rounds[ct],
    position = indices.indexOf(round);
  const matchups = [
    { squad: ct, side: 3 },
    { squad: ct === 1 ? 0 : 1, side: 2 },
  ] as const;
  function preview(index: number) {
    select(index);
    section.current?.focus({ preventScroll: true });
    section.current?.scrollIntoView({ block: "start" });
  }
  const won = rd.winner === rd.side;
  return (
    <div className="setupView">
      <SiteBreakdown {...{ game, jump, preview }} />
      <section
        className="openingPanel"
        aria-label={t("setupOverview")}
        tabIndex={-1}
        ref={section}
        data-round={round}
      >
        <div className="siteHeading">
          <h3>{t("setupOverview")}</h3>
          <div
            role="group"
            className="defenseSwitch"
            aria-label={t("setupMatchup")}
          >
            {squadOrder.map((s) => (
              <button
                key={s}
                data-ct={s}
                disabled={!rounds[s].length}
                aria-pressed={s === ct}
                onClick={() => {
                  if (s !== ct) select(first[s]);
                }}
              >
                <span>{t(s ? "setupOpponentCT" : "setupOwnCT")}</span>
                <span>{t(s ? "setupOwnT" : "setupOpponentT")}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="roundBar">
          <div className="roundPicker">
            <button
              aria-label={t("prevRound")}
              disabled={!position}
              onClick={() => select(indices[position - 1])}
            >
              <ChevronLeft size={18} />
            </button>
            <Dropdown
              aria-label={t("utilityRound")}
              value={round}
              onChange={(e) => select(+e.currentTarget.value)}
            >
              {indices.map((i) => (
                <option key={i} value={i}>
                  {t("utilityRound")} {i + 1}
                </option>
              ))}
            </Dropdown>
            <button
              aria-label={t("nextRound")}
              disabled={position === indices.length - 1}
              onClick={() => select(indices[position + 1])}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="setupTimes">
            <span>{t("setupAfter")}</span>
            <div className="segmented" role="group" aria-label={t("setupAt")}>
              {setupSeconds.map((tick) => (
                <button
                  key={tick}
                  aria-pressed={at === tick}
                  onClick={() => setTime(tick)}
                >
                  {tick} {t("utilitySeconds")}
                </button>
              ))}
            </div>
          </div>
          <button
            className="watchSetup"
            onClick={() =>
              jump({
                round,
                t: Math.min(rd.duration, at),
                lead: 0,
                player: -1,
                won,
                level: "all",
              })
            }
          >
            <Play size={16} aria-hidden />
            {t("setupPlayback")}
          </button>
        </div>
        <div className="roundFacts" aria-live="polite" aria-atomic="true">
          <strong>
            {t("utilityRound")} {round + 1} · {at} {t("utilitySeconds")}
          </strong>
          <span>
            {rd.plant ? (
              <>
                {t("sitePlant")}{" "}
                <b data-site={rd.plant.site}>{rd.plant.site ?? "?"}</b> ·{" "}
                {elapsed(rd.plant.at)}
              </>
            ) : (
              t("setupNoPlant")
            )}
          </span>
          <span data-winner={rd.winner}>
            {t(rd.winner === 2 ? "siteTWon" : "siteCTWon")}
          </span>
        </div>
        <div className="mapPair">
          {matchups.map((item) => (
            <RoundMap key={item.side} {...{ ...item, game, round, at }} />
          ))}
        </div>
      </section>
      <div className="utilGuide setupGuide">
        <h3>
          {t("setupAcross")} · {at} {t("utilitySeconds")}
        </h3>
        <details>
          <summary>{t("utilityHelp")}</summary>
          <p>{t("setupTip")}</p>
          <p>{t("setupHelp")}</p>
          <p>{t("setupLocation")}</p>
        </details>
      </div>
      <div className="setupSides">
        {matchups.map((item) => (
          <SideSetups
            key={[item.side, item.squad, at].join("/")}
            {...{ ...item, at, game, jump, preview }}
          />
        ))}
      </div>
    </div>
  );
}
