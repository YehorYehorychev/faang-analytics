import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookmarkPlus,
  ChevronRight,
  NotebookPen,
  Play,
  Trash2,
  Undo2,
} from "lucide-react";
import { ComparisonRow, EdgeLegend } from "../Comparison";
import { ratio } from "../model";
import { Dropdown, useUI } from "../ui";
import type { Replay } from "./types";
import { W, H, nameOf, visible } from "./map";
import type { useField } from "./Field";
import type { Visit } from "./heat";
import {
  coachRows,
  patternRows,
  utilityRows,
  totals,
  readBookmarks,
  type Moment,
  type Bookmark,
} from "./review";
import "./review.css";
import { RoundReport } from "../RoundReport";

type Field = ReturnType<typeof useField>;
type Jump = (v: Visit, items?: Bookmark["items"]) => void;
type ReviewProps = { game: Replay; jump: Jump };
function useCopy() {
  const { lang, t } = useUI();
  return {
    t,
    l: (en: string, ru: string, uk: string) =>
      lang === "en" ? en : lang === "ru" ? ru : uk,
  };
}
const stamp = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const sideName = (side: number) => (side === 3 ? "CT" : "T");
function Side({ side, change }: { side: number; change: (n: number) => void }) {
  const { t } = useUI();
  return (
    <div role="group" className="segmented reviewSide" aria-label={t("side")}>
      {[0, 3, 2].map((s) => (
        <button key={s} aria-pressed={s === side} onClick={() => change(s)}>
          {s ? sideName(s) : t("all")}
        </button>
      ))}
    </div>
  );
}
type Opening = ReturnType<typeof coachRows>[number]["loss"];
function OpeningCard({
  v,
  game,
  open,
}: {
  v: Opening;
  game: Replay;
  open: () => void;
}) {
  const { l, t } = useCopy();
  return (
    <button className="reviewMoment" data-won={v.won} onClick={open}>
      <span>
        <b>
          {t("oneRound")} {v.round + 1} · +{stamp(v.t)}
        </b>{" "}
        · {sideName(v.side)} {v.zone && " · " + nameOf(v.zone)}
      </span>
      <strong>
        {game.names[v.player]} ·{" "}
        {v.ours
          ? l("Opening kill", "Первый фраг", "Перший фраг")
          : v.answer != null
            ? l("Traded in ", "Размен за ", "Розмін за ") +
              v.answer.toFixed(1) +
              " " +
              l("s", "с", "с")
            : l("No trade in 5 s", "Без размена за 5 с", "Без розміну за 5 с")}
      </strong>
      <span>
        {l("Team equipment", "Снаряжение команды", "Спорядження команди")}{" "}
        {v.buy == null ? "N/A" : "$" + v.buy.toLocaleString("en-US")}
      </span>
      <Play size={17} aria-hidden="true" />
    </button>
  );
}
function Coach({
  game,
  win = game,
  winFirst = false,
  jump,
  align,
}: {
  game: Replay;
  win?: Replay;
  winFirst?: boolean;
  jump: (game: Replay, v: Visit) => void;
  align?: (a: Moment, b: Moment) => void;
}) {
  const { l, t } = useCopy(),
    [side, setSide] = useState(0);
  const rows = useMemo(() => coachRows(game, win, side), [game, win, side]);
  const open = (g: Replay, v: Opening) =>
    jump(g, { ...v, lead: 3, player: -1, opponent: -1 });
  return (
    <div className="coachPanel">
      <div className="reviewLine">
        <h3>
          {l(
            "Untraded opening deaths",
            "Первые потери без размена",
            "Перші втрати без розміну",
          )}
        </h3>
        <Side side={side} change={setSide} />
      </div>
      <p>
        {l(
          "Up to three lost rounds where nobody traded the first death within 5 s. Compare with wins on the same side in a similar area, prioritizing similar timing and team equipment",
          "До трёх проигранных раундов, где команда не разменяла первую потерю за 5 с. Рядом победа за ту же сторону в похожей зоне. Учитываем время и стоимость снаряжения",
          "До трьох програних раундів, де команда не розміняла першу втрату за 5 с. Поруч перемога за той самий бік у схожій зоні. Враховуємо час і вартість спорядження",
        )}
      </p>
      {rows.length === 0 ? (
        <p className="reviewEmpty">
          {l(
            "No matching losses for this side",
            "За эту сторону таких поражений нет",
            "За цей бік таких поразок немає",
          )}
        </p>
      ) : (
        rows.map(({ loss, match }) => (
          <div className="coachPair" key={loss.round}>
            {(winFirst
              ? (["win", "loss"] as const)
              : (["loss", "win"] as const)
            ).map((outcome) => {
              const won = outcome === "win";
              const point = won ? match : loss;
              const source = won ? win : game;
              return (
                <div key={outcome}>
                  <small className={won ? "rising" : "falling"}>
                    {t(outcome)}
                  </small>
                  {point ? (
                    <OpeningCard
                      v={point}
                      game={source}
                      open={() => open(source, point)}
                    />
                  ) : (
                    <p className="reviewEmpty">
                      {l(
                        "No comparable win for this side, area, timing and equipment",
                        "Нет похожей победы с учётом стороны, зоны, времени и закупки",
                        "Немає схожої перемоги за боком, зоною, часом і закупівлею",
                      )}
                    </p>
                  )}
                </div>
              );
            })}
            {match && align && (
              <button
                className="subBtn alignPair"
                onClick={() => align(loss, match)}
              >
                <Play size={16} />
                {l("Play both", "Смотреть оба", "Дивитися обидва")}
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}
export function CoachPairs(props: Parameters<typeof Coach>[0]) {
  const { l } = useCopy();
  return (
    <details className="coachPairs">
      <summary>
        <NotebookPen size={19} />
        {l(
          "Coach review · Compare opening duels",
          "Разбор тренера · Сравнить первые дуэли",
          "Розбір тренера · Порівняти перші дуелі",
        )}
        <ChevronRight size={18} />
      </summary>
      <Coach {...props} />
    </details>
  );
}

function Notes({
  game,
  identity,
  snapshot,
  jump,
}: { identity: string; snapshot: Bookmark } & ReviewProps) {
  const { l, t } = useCopy();
  const key = "faang-marks-v1:" + identity + ":" + game.map;
  const [note, setNote] = useState("");
  const [rows, set] = useState<Bookmark[]>([]);
  const [error, fail] = useState(false);
  const [undo, remember] = useState<Bookmark[]>();
  useEffect(() => {
    try {
      set(readBookmarks(localStorage.getItem(key), game));
    } catch {
      fail(true);
    }
  }, [key, game]);
  function store(next: Bookmark[], deleted = false) {
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      remember(deleted ? rows : undefined);
      set(next);
      fail(false);
      return true;
    } catch {
      fail(true);
      return false;
    }
  }
  const title = l("Coach bookmarks", "Закладки тренера", "Закладки тренера");
  function label(v: Bookmark) {
    return (
      t("oneRound") +
      " " +
      (v.round + 1) +
      " · +" +
      stamp(v.t) +
      "." +
      (Math.floor(v.t * 10) % 10) +
      (v.level === "all" ? "" : " · " + t(v.level)) +
      (v.player < 0 ? "" : " · " + game.names[v.player]) +
      (v.items.length
        ? " · " + l("Drawings", "Рисунки", "Малюнки") + " " + v.items.length
        : "")
    );
  }
  return (
    <details className="coachNotes">
      <summary className="reviewLine">
        <strong>
          <BookmarkPlus size={18} aria-hidden="true" />
          {title} <span aria-live="polite">({rows.length})</span>
        </strong>
        <b>{label(snapshot)}</b>
        <ChevronRight size={18} aria-hidden="true" />
      </summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (store([{ ...snapshot, note: note.trim() }, ...rows])) setNote("");
        }}
      >
        <input
          maxLength={240}
          aria-label={l("Note", "Заметка", "Нотатка")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={l(
            "What should we review here?",
            "Что стоит обсудить в этом моменте?",
            "Що варто обговорити в цьому моменті?",
          )}
        />
        <button className="primary">
          <BookmarkPlus size={18} />
          {l("Save moment", "Сохранить момент", "Зберегти момент")}
        </button>
      </form>
      <p>
        {l(
          "Saved in this browser with drawings. Reopen the same demo to return here",
          "Закладки и рисунки останутся в этом браузере. Чтобы вернуться, открой ту же демку",
          "Закладки та малюнки залишаться в цьому браузері. Щоб повернутися, відкрий ту саму демку",
        )}
      </p>
      {error && (
        <p role="alert">
          {l(
            "Browser storage unavailable or full",
            "Хранилище браузера недоступно или заполнено",
            "Сховище браузера недоступне або заповнене",
          )}
        </p>
      )}
      {undo && (
        <button className="subBtn undoMark" onClick={() => store(undo)}>
          <Undo2 size={16} />
          {l("Undo deletion", "Отменить удаление", "Скасувати видалення")}
        </button>
      )}
      {rows.length > 0 && (
        <div className="savedMarks">
          {rows.map((r, i) => (
            <div key={i}>
              <button
                className="openMark"
                onClick={() => jump({ ...r, lead: 0 }, r.items)}
              >
                <Play size={16} />
                <span>
                  <b>{label(r)}</b>
                  {r.note && <span>{r.note}</span>}
                </span>
              </button>
              <button
                className="icon deleteMark"
                aria-label={
                  l(
                    "Delete bookmark",
                    "Удалить закладку",
                    "Видалити закладку",
                  ) +
                  " " +
                  label(r)
                }
                onClick={() =>
                  store(
                    rows.filter((m) => m !== r),
                    true,
                  )
                }
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
        </div>
      )}
    </details>
  );
}
function PlayerSelect({
  game,
  id,
  change,
  teams = false,
}: {
  game: Replay;
  id: number;
  change: (n: number) => void;
  teams?: boolean;
}) {
  const { t } = useUI();
  return (
    <Dropdown
      aria-label={t("player")}
      value={id}
      onChange={(e) => change(+e.target.value)}
    >
      {teams && (
        <>
          <option value={-1}>{t("mine")}</option>
          <option value={-2}>{t("enemy")}</option>
        </>
      )}
      {[0, 5].map((start) => (
        <optgroup key={start} label={start ? t("enemy") : t("mine")}>
          {game.names.slice(start, start + 5).map((n, i) => (
            <option key={i} value={start + i}>
              {n}
              {start + i === game.me ? " · " + t("yourself") : ""}
            </option>
          ))}
        </optgroup>
      ))}
    </Dropdown>
  );
}

function Patterns({ game, field, jump }: { field: Field } & ReviewProps) {
  const { t, l } = useCopy();
  const [player, pick] = useState(game.me),
    [until, limit] = useState(20),
    [side, choose] = useState(0),
    [buy, cost] = useState("all"),
    [result, filter] = useState("all"),
    [highlight, highlightRound] = useState(-1);
  const ref = useRef<HTMLCanvasElement>(null);
  const rows = useMemo(
    () =>
      patternRows(game, player, side, until, buy).filter(
        (r) => result === "all" || r.won === (result === "win"),
      ),
    [game, side, player, buy, until, result],
  );
  const { level, project, bg } = field;
  const active = rows.some((r) => r.round === highlight) ? highlight : -1;
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const colors = getComputedStyle(ref.current!);
    const winColor = colors.getPropertyValue("--win"),
      lossColor = colors.getPropertyValue("--loss");
    ctx.globalAlpha = 1;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.drawImage(bg, 0, 0, W, H);
    for (const r of [...rows].sort(
      (a, b) => Number(a.round === active) - Number(b.round === active),
    )) {
      const hot = r.round === active;
      ctx.globalAlpha = active === -1 ? 0.78 : hot ? 1 : 0.18;
      ctx.lineWidth = hot ? 6 : 4;
      ctx.lineCap = "round";
      ctx.setLineDash(r.won ? [] : [10, 9]);
      ctx.strokeStyle = ctx.fillStyle = r.won ? winColor : lossColor;
      ctx.beginPath();
      let last;
      for (const p of r.path) {
        if (!p || !visible(level, p, game.map)) {
          last = undefined;
          continue;
        }
        const q = project(p);
        if (last && Math.hypot(last.x - q.x, last.y - q.y) < 70)
          ctx.lineTo(q.x, q.y);
        else ctx.moveTo(q.x, q.y);
        last = q;
      }
      ctx.stroke();
      if (last) {
        ctx.beginPath();
        ctx.setLineDash([]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#050a11";
        if (r.won) ctx.arc(last.x, last.y, 9, 0, Math.PI * 2);
        else ctx.rect(last.x - 8, last.y - 8, 16, 16);
        ctx.fill();
        ctx.stroke();
      }
    }
  }, [rows, active, bg, level, game, project]);
  const counts = new Map<string, number>();
  for (const r of rows)
    if (r.zone) counts.set(r.zone, 1 + (counts.get(r.zone) ?? 0));
  const top = [...counts].sort((a, b) => b[1] - a[1])[0];
  const heading = l("Player routes", "Маршруты игроков", "Маршрути гравців");
  return (
    <div className="patterns">
      <div className="reviewLine">
        <h3>{heading}</h3>
        <Side side={side} change={choose} />
      </div>
      <div className="reviewFilters">
        <PlayerSelect
          game={game}
          id={player}
          change={(n) => {
            highlightRound(-1);
            pick(n);
          }}
        />
        <Dropdown
          aria-label={t("firstSeconds")}
          value={until}
          onChange={(e) => limit(+e.target.value)}
        >
          {[10, 20, 30, 60].map((n) => (
            <option key={n} value={n}>
              {t("firstSeconds")} {stamp(n)}
            </option>
          ))}
        </Dropdown>
        <Dropdown
          aria-label={t("loadoutLabel")}
          value={buy}
          onChange={(e) => cost(e.target.value)}
        >
          <option value="all">
            {l("All buys", "Все закупки", "Усі закупівлі")}
          </option>
          <option value="low">{t("team")} &lt; $15 000</option>
          <option value="high">{t("team")} ≥ $15 000</option>
        </Dropdown>
        <Dropdown
          aria-label={l("Result", "Результат", "Результат")}
          value={result}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="all">{t("allRounds")}</option>
          <option value="win">{t("wins")}</option>
          <option value="loss">{t("losses")}</option>
        </Dropdown>
      </div>
      <p>
        {l(
          "This match only. Each path ends at the time limit, death or round end. First contact is the first damage dealt or taken against opponents in this window",
          "Только этот матч. Маршрут до выбранного времени, гибели или конца раунда. Контактом считаем первый нанесённый или полученный урон в бою с соперником за это время",
          "Лише цей матч. Маршрут до обраного часу, загибелі або кінця раунду. Контакт означає першу завдану чи отриману шкоду в сутичці із суперником за цей час",
        )}
      </p>
      <div className="pathGrid">
        <div>
          <canvas
            ref={ref}
            width={2 * W}
            height={2 * H}
            role="img"
            aria-label={
              heading + " · " + game.names[player] + " · " + rows.length
            }
          />
          <div className="reviewLine">
            <span className="rising">
              ● {t("wins")} {rows.filter((r) => r.won).length}
            </span>
            <span className="falling">
              ▪ {t("losses")} {rows.filter((r) => !r.won).length}
            </span>
            {field.caption}
          </div>
        </div>
        <div>
          <b>
            {t("shown")} {rows.length}
            {top &&
              " · " +
                l(
                  "Most frequent end",
                  "Чаще всего в конце",
                  "Найчастіше в кінці",
                ) +
                " · " +
                nameOf(top[0]) +
                " " +
                top[1] +
                "/" +
                rows.length}
          </b>
          {rows.length === 0 ? (
            <p>
              {l(
                "No matching rounds",
                "Нет подходящих раундов",
                "Немає відповідних раундів",
              )}
            </p>
          ) : (
            <p>
              {l(
                "Select a route to isolate it or press play to review the contact",
                "Выбери маршрут, чтобы выделить его, или открой эпизод кнопкой ▶",
                "Вибери маршрут, щоб виділити його, або відкрий епізод кнопкою ▶",
              )}
            </p>
          )}
          <div className="pathList">
            {rows.map((r) => (
              <div key={r.round}>
                <button
                  className="pathItem"
                  aria-pressed={active === r.round}
                  onClick={() => {
                    highlightRound(active === r.round ? -1 : r.round);
                    if (r.level) field.setFloor(r.level);
                  }}
                >
                  <strong>
                    <span className={r.won ? "rising" : "falling"}>
                      {r.won ? "✓" : "×"} R{r.round + 1}
                    </span>{" "}
                    · {sideName(r.side)} · {r.start ? nameOf(r.start) : "?"} →{" "}
                    {r.zone ? nameOf(r.zone) : "?"}
                  </strong>
                  <span>
                    {r.equipment != null &&
                      t("team") +
                        " $" +
                        r.equipment.toLocaleString("en-US") +
                        " · "}
                    {r.contact == null
                      ? l("No contact", "Без контакта", "Без контакту")
                      : l("Contact", "Контакт", "Контакт") +
                        " +" +
                        stamp(r.contact) +
                        (r.contactZone ? " · " + nameOf(r.contactZone) : "")}
                  </span>
                </button>
                <button
                  className="icon openPath"
                  aria-label={
                    t("film") + " · " + t("oneRound") + " " + (r.round + 1)
                  }
                  onClick={() =>
                    jump({
                      ...r,
                      t: r.contact ?? r.t,
                      level: r.contactLevel ?? r.level,
                      lead: 3,
                    })
                  }
                >
                  <Play size={17} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function TeamImpact({
  game,
  side,
  rows,
}: {
  game: Replay;
  side: number;
  rows: ReturnType<typeof utilityRows>;
}) {
  const { l, t } = useCopy();
  const squads = [0, 1].map((i) => {
    const sample = rows.filter((r) => Number(r.player >= 5) === i);
    const rounds = game.rounds.filter(
      (r) => !side || (i ? 5 - r.side : r.side) === side,
    ).length;
    const stats = totals(sample);
    return {
      rounds,
      count: stats.flashes,
      success: ratio(stats.effective, stats.flashes),
      perFlash: ratio(stats.enemy, stats.flashes),
      contact: ratio(stats.contacts, stats.flashes),
      damage: sample.length ? ratio(stats.he + stats.burn, rounds) : null,
    };
  });
  return (
    <details className="teamImpact">
      <summary>
        {l("Compare teams", "Сравнить команды", "Порівняти команди")} ·{" "}
        {side ? sideName(side) : t("all")}
      </summary>
      <div className="impactSides">
        <strong>{t("mine")}</strong>
        <EdgeLegend />
        <strong>{t("enemy")}</strong>
      </div>
      <ComparisonRow
        label={t("rounds")}
        values={squads.map((s) => s.rounds)}
        direction="neutral"
      />
      <ComparisonRow
        label={l("Flash detonations", "Сработало флешек", "Спрацювало флешок")}
        values={squads.map((s) => (s.rounds ? s.count : null))}
        direction="neutral"
      />
      <ComparisonRow
        label={t("edgeShare")}
        values={squads.map((s) => s.success)}
        precision="%"
      />
      <ComparisonRow
        label={t("perFlash")}
        values={squads.map((s) => s.perFlash)}
        precision={2}
      />
      <ComparisonRow
        label={l(
          "Flashes followed by contact",
          "Доля флешек с контактом",
          "Частка флешок із контактом",
        )}
        values={squads.map((s) => s.contact)}
        precision="%"
      />
      <ComparisonRow
        label={t("utility") + " · " + t("perRound")}
        values={squads.map((s) => s.damage)}
        precision={1}
      />
    </details>
  );
}

function Impact({ game, jump }: ReviewProps) {
  const { l, t } = useCopy();
  const [player, choose] = useState(-1),
    [side, pick] = useState(0),
    [mode, filter] = useState("all");
  const data = useMemo(() => utilityRows(game, side), [game, side]);
  const rows = data.filter((r) =>
    player < 0 ? r.player < 5 === (player === -1) : r.player === player,
  );
  const s = totals(rows);
  const labels = [
    [
      l("Flash detonations", "Сработало флешек", "Спрацювало флешок"),
      s.flashes,
    ],
    [
      l("Hit an opponent", "Задели соперника", "Зачепили суперника"),
      s.effective + " / " + s.flashes,
    ],
    [l("Enemy blinds", "Ослеплений врага", "Засліплень ворога"), s.enemy],
    [
      l("Teammates / self", "Своих / себя", "Своїх / себе"),
      s.friendly + " / " + s.self,
    ],
    [
      l("Followed by contact", "Флешек с контактом", "Флешок із контактом"),
      s.contacts,
    ],
    [
      l("Kills during blind", "Фраги по ослеплённым", "Фраги по засліплених"),
      s.kills,
    ],
    [l("HE damage", "Урон HE", "Шкода HE"), s.he],
    [l("Fire damage", "Урон огнём", "Шкода вогнем"), s.burn],
  ] as const;
  const filters = [
    ["all", t("all")],
    ["contact", l("With contact", "С контактом", "З контактом")],
    ["friendly", l("Teammates or self", "Свои или ты", "Свої чи ти")],
    ["miss", l("No enemy blind", "Не задели врага", "Не зачепили ворога")],
    ["damage", l("Damage", "Урон", "Шкода")],
  ];
  const list = rows.filter(
    (r) =>
      mode === "all" ||
      (mode === "contact"
        ? r.contact != null
        : mode === "friendly"
          ? r.friendly + r.self > 0
          : mode === "damage"
            ? r.he + r.burn > 0
            : r.enemy + r.he + r.burn === 0),
  );
  return (
    <div className="impact">
      <div className="reviewLine">
        <h3>{l("Utility impact", "Эффект гранат", "Ефект гранат")}</h3>
        <PlayerSelect teams game={game} id={player} change={choose} />
        <Side side={side} change={pick} />
      </div>
      <p>
        {l(
          "Counts refer to recorded events for the selected side. Contact means the team damaged or eliminated an opponent while blinded. Only the latest overlapping flash gets credit. Timing alone does not prove an assist",
          "Считаем события демки за выбранную сторону. Контакт означает урон или фраг по ослеплённому сопернику. Если флешки совпали, учитываем последнюю. Совпадение по времени не доказывает ассист",
          "Рахуємо події демки за обраний бік. Контакт означає шкоду чи фраг по засліпленому супернику. Якщо флешки збіглися, враховуємо останню. Збіг у часі не доводить асист",
        )}
      </p>
      {player < 0 && data.length > 0 && (
        <TeamImpact game={game} side={side} rows={data} />
      )}
      {rows.length ? (
        <dl>
          {labels.map(([label, n]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="reviewEmpty">
          {l(
            "No recorded detonations or damage",
            "Нет записанных срабатываний или урона",
            "Немає записаних спрацювань чи шкоди",
          )}
        </p>
      )}
      <div className="reviewLine">
        <b>
          {t("shown")} {list.length} / {rows.length}
        </b>
        <Dropdown
          aria-label={l("Filter events", "Фильтр событий", "Фільтр подій")}
          value={mode}
          onChange={(e) => filter(e.target.value)}
        >
          {filters.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </Dropdown>
      </div>
      <div className="impactList">
        {list.map((r, i) => (
          <button
            className="reviewMoment"
            key={i}
            onClick={() => jump({ ...r, lead: 3 })}
          >
            <b>
              R{r.round + 1} · +{stamp(r.t)} · {game.names[r.player]}
            </b>
            {r.he || r.burn ? (
              <strong>
                {r.he ? labels[6][0] : labels[7][0]} · {r.he + r.burn}
              </strong>
            ) : (
              <>
                <span>
                  {labels[2][0]} {r.enemy} · {labels[3][0]} {r.friendly} /{" "}
                  {r.self}
                </span>
                {r.contact != null && (
                  <strong>
                    {l("Contact in ", "Контакт через ", "Контакт через ")}
                    {(r.contact - r.t).toFixed(1)} {l("s", "с", "с")} ·{" "}
                    {labels[5][0]} {r.kills}
                  </strong>
                )}
              </>
            )}
            <Play size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ReviewPanel({
  game,
  jump,
  field,
  snapshot,
  identity,
  active,
}: {
  field: Field;
  snapshot: Bookmark;
  identity: string;
  active: boolean;
} & ReviewProps) {
  const { l, t } = useCopy();
  const [tab, pick] = useState(0);
  const titles = [
    l("Coach review", "Разбор тренера", "Розбір тренера"),
    l("Player routes", "Маршруты игроков", "Маршрути гравців"),
    l("Utility impact", "Эффект гранат", "Ефект гранат"),
  ];
  return (
    <div hidden={!active} className="reviewStudio">
      <Notes game={game} identity={identity} snapshot={snapshot} jump={jump} />
      <div
        className="segmented reviewSections"
        role="group"
        aria-label={t("reviewTab")}
      >
        {titles.map((s, i) => (
          <button key={i} onClick={() => pick(i)} aria-pressed={tab === i}>
            {s}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          <RoundReport games={[game]} jump={(_, v) => jump(v)} />
          <Coach game={game} jump={(_, v) => jump(v)} />
        </>
      ) : tab === 1 ? (
        <Patterns game={game} field={field} jump={jump} />
      ) : (
        <Impact game={game} jump={jump} />
      )}
    </div>
  );
}
