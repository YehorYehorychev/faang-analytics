import { useEffect, useMemo, useRef, useState } from "react";
import { Dropdown, useUI } from "./ui";
import type { ScoutGame } from "./lobby";
import { useField } from "./replay/Field";
import { H, W, nameOf, visible } from "./replay/map";
import {
  checkpoints,
  historicalTeams,
  inPeriod,
  lane,
  teamSnapshot,
  type Scouted,
} from "./replay/scouting";
import { spreadPins } from "./replay/teamPins";
import type { Replay } from "./replay/types";

const colors = ["#69cffd", "#fdba62", "#65edba", "#c9a1ff", "#ff8697"];

export function HistoricalTeam({
  game,
  data,
  team,
  close,
  l,
}: {
  game: ScoutGame;
  data: Scouted;
  team: number;
  close: () => void;
  l: (en: string, ru: string, uk: string) => string;
}) {
  const { lang } = useUI();
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [group, setGroup] = useState(0);
  const [round, setRound] = useState(0);
  const [second, setSecond] = useState(10);
  const [focus, setFocus] = useState(-1);
  const lineups = useMemo(
    () => historicalTeams(game, data, team),
    [game, data, team],
  );
  const lineup = lineups[group];
  const rd = data.rounds[round];
  const frame = lineup && rd ? teamSnapshot(lineup, rd, second) : null;
  const replay = useMemo<Replay>(
    () => ({
      map: game.map,
      names: data.names,
      me: 0,
      rounds: data.rounds.map((r) => ({
        side: r.side,
        winner: 0,
        duration: 60,
        events: [],
        frames: r.samples.flatMap((players, i) =>
          players ? [{ players, t: checkpoints[i] }] : [],
        ),
      })),
    }),
    [data, game.map],
  );
  const { level, bg, project, caption } = useField(replay);
  useEffect(() => {
    root.current?.focus();
  }, []);
  useEffect(() => {
    canvas.current?.getContext("2d")?.drawImage(bg, 0, 0, W, H);
  }, [bg]);
  if (!lineup || !rd) return null;
  const side = (side: number) =>
    (lineup.flip ? 5 - side : side) === 3 ? "CT" : "T";
  const points =
    frame?.map((p) => (p && visible(level, p, game.map) ? project(p) : null)) ??
    [];
  const pins = spreadPins(points, W, H, 68);
  const zones =
    frame?.map((p) =>
      p?.dead
        ? "×"
        : (lane(game.map, p?.place) ?? (p?.place ? nameOf(p.place) : "?")),
    ) ?? [];
  const shape = [...new Set(zones)]
    .map((zone) => zones.filter((z) => z === zone).length + " " + zone)
    .join(" · ");
  const label = l("Team positions", "Позиции команды", "Позиції команди");
  return (
    <section
      className="historicTeam"
      ref={root}
      tabIndex={-1}
      aria-label={label}
    >
      <h3>
        {label} · {new Date(game.at).toLocaleString(lang)} · {lineup.count}/5
        <button className="subBtn" onClick={close}>
          {l("Close", "Закрыть", "Закрити")}
        </button>
      </h3>
      <div className="historicOptions">
        {lineups.length > 1 && (
          <Dropdown
            aria-label={l("Team", "Команда", "Команда")}
            value={group}
            onChange={(e) => {
              setGroup(+e.target.value);
              setFocus(-1);
            }}
          >
            {lineups.map((row, i) => (
              <option key={i} value={i}>
                {row.players
                  .filter((p) => p.current)
                  .map((p) => p.name)
                  .join(" · ")}
              </option>
            ))}
          </Dropdown>
        )}
        <Dropdown
          aria-label={l("Demo round", "Раунд демо", "Раунд демо")}
          value={round}
          onChange={(e) => setRound(+e.target.value)}
        >
          {data.rounds.map((r, i) =>
            inPeriod(i + 1, "opening") ? (
              <option key={i} value={i}>
                R{i + 1} · {side(r.side)}
              </option>
            ) : null,
          )}
        </Dropdown>
        {checkpoints.map((t) => (
          <button
            key={t}
            aria-pressed={t === second}
            onClick={() => setSecond(t)}
          >
            {t} {l("sec", "с", "с")}
          </button>
        ))}
      </div>
      <div className="scoutGrid">
        <div className="scoutMap">
          <div>
            <strong>
              {side(rd.side)} · R{round + 1}
            </strong>
            <span>
              {shape ||
                l(
                  "No frame at this time",
                  "Нет кадра",
                  "Немає знімка на цю секунду",
                )}
            </span>
          </div>
          <div className="historicRadar">
            <canvas
              width={W}
              height={H}
              ref={canvas}
              role="img"
              aria-label={game.map + " · " + label}
            />
            <svg viewBox={"0 0 " + W + " " + H} aria-hidden="true">
              {pins.map((pin, i) => {
                const point = points[i];
                if (!pin || !point) return null;
                const player = lineup.players[i];
                const dead = frame?.[i]?.dead;
                const color = dead
                  ? "#242936"
                  : player.current
                    ? colors[i]
                    : "#d5deea";
                return (
                  <g
                    key={i}
                    className={player.current ? "currentPin" : "matePin"}
                    opacity={focus < 0 || focus === i ? 1 : 0.32}
                  >
                    <line
                      x1={point.x}
                      x2={pin.x}
                      y1={point.y}
                      y2={pin.y}
                      stroke="white"
                      strokeWidth={3}
                    />
                    <circle cx={point.x} cy={point.y} r={4} fill="white" />
                    <rect
                      x={pin.x - 27}
                      y={pin.y - 27}
                      width={54}
                      height={54}
                      rx={player.current ? 27 : 7}
                      fill={color}
                      stroke={dead ? "#feb4a9" : "#101722"}
                      strokeWidth={4}
                    />
                    <text
                      x={pin.x}
                      y={pin.y + 11}
                      textAnchor="middle"
                      fontSize={dead ? 25 : 31}
                      fontWeight={800}
                      fill={dead ? "#fff" : "#101722"}
                    >
                      {i + 1}
                      {dead ? "×" : ""}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          {caption}
        </div>
        <div>
          <div className="scoutRoster">
            <h3>
              {l("All five players", "Все пятеро", "Усі п’ятеро")}
              <button aria-pressed={focus < 0} onClick={() => setFocus(-1)}>
                {l("All", "Все", "Усі")}
              </button>
            </h3>
            {lineup.players.map((player, i) => {
              const p = frame?.[i];
              return (
                <button
                  key={player.index}
                  aria-pressed={focus === i}
                  onClick={() => setFocus(focus === i ? -1 : i)}
                >
                  <i
                    style={{
                      background: player.current ? colors[i] : "#d5deea",
                      borderRadius: player.current ? "50%" : "4px",
                    }}
                  >
                    {i + 1}
                  </i>
                  <b>
                    {player.name}
                    {!player.current && (
                      <small>{l("Teammate", "Тиммейт", "Тіммейт")}</small>
                    )}
                  </b>
                  <span>
                    {p?.dead
                      ? l("Out", "Выбыл", "Вибув")
                      : !p
                        ? l(
                            "No coordinates",
                            "Нет координат",
                            "Немає координат",
                          )
                        : p.place
                          ? nameOf(p.place)
                          : "—"}
                    {p &&
                      !points[i] &&
                      " · " + l("Other floor", "Другой этаж", "Інший рівень")}
                  </span>
                </button>
              );
            })}
          </div>
          <p>
            {l(
              "Circles mark players from the current lobby. Squares mark their teammates in this match. × marks a death location.",
              "Круги обозначают игроков текущего лобби, квадраты — их тиммейтов в этом матче. × отмечает место гибели.",
              "Кола позначають гравців поточного лобі, квадрати — їхніх тіммейтів у цьому матчі. × позначає місце вибуття.",
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
