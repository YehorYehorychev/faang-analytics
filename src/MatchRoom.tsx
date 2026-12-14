import { useState } from "react";
import { RefreshCw, ArrowUpRight, UsersRound } from "lucide-react";
import { Dropdown, useUI } from "./ui";
import {
  vetoSignal,
  type MapSample,
  metrics,
  againstCurrentOpponents,
  mean,
  type Squad,
  type LobbyData,
  type MemberForm,
} from "./lobby";
import { LevelBadge } from "./LevelBadge";
import { levelInfo } from "./performance";
import "./lobby.css";

type Val = number | null;
const num = (n: Val, d = 2) => (n === null ? "N/A" : n.toFixed(d));
const pct = (n: Val) => (n === null ? "N/A" : Math.round(n * 100) + "%");
const avg = (t: Squad, get: (m: MemberForm) => Val) => {
  const vs = t.players.map(get).filter((n): n is number => n !== null);
  return vs.length === 5 ? mean(vs) : null;
};
const total = (t: Squad, get: (m: MemberForm) => Val) => {
  const a = avg(t, get);
  return a === null ? null : Math.round(a * 5);
};
const form = (m: MemberForm) => metrics(m.form);
const ratio = (p: Val) => (p === null ? null : Math.round(p * 1000) / 10);

function Veto({ data, own }: { data: LobbyData; own: number | null }) {
  const { lang } = useUI(),
    l = (en: string, ru: string, uk: string) =>
      lang === "en" ? en : lang === "ru" ? ru : uk;
  const [strongOnly, setStrong] = useState(false);
  const names = {
    keep: l("Keep in play", "Оставить", "Залишити"),
    ban: l("Consider banning", "Обсудить бан", "Обговорити бан"),
    even: l("No clear edge", "Нет явного перевеса", "Без явної переваги"),
    thin: l("Small sample", "Мало данных", "Мало даних"),
  };
  const rows = data.maps.map((row) => ({
    ...row,
    signal: vetoSignal(row, own ?? 0),
  }));
  const listed = rows.filter((r) => !strongOnly || r.signal !== "thin");
  const side = (f: MapSample) => (
    <div className="vetoSide">
      <strong>{pct(metrics(f).wr)}</strong>{" "}
      <span>{f.medianAdr == null ? "N/A" : +f.medianAdr.toFixed(1)} ADR</span>
      <small>
        {l("Players", "Игроки", "Гравці")} {f.players ?? "?"}/5 ·{" "}
        {l("Games", "Матчи", "Матчі")} {f.unique ?? "?"}
      </small>
    </div>
  );
  return (
    <section className="veto">
      <div>
        <h3>Veto Assistant</h3>
        <label>
          <input
            type="checkbox"
            checked={strongOnly}
            onChange={(e) => setStrong(e.target.checked)}
          />
          {l(
            "Hide small samples",
            "Скрыть малые выборки",
            "Сховати малі вибірки",
          )}
        </label>
      </div>
      {own === null && (
        <p>
          {l(
            "Choose your team above for suggestions",
            "Выбери свою команду выше для подсказок",
            "Вибери свою команду вище для підказок",
          )}
        </p>
      )}
      {!data.roomPool && (
        <p>
          {l(
            "Historical maps only · Check availability in the room",
            "Карты из истории · Проверь доступность в лобби",
            "Мапи з історії · Перевір доступність у лобі",
          )}
        </p>
      )}
      <details>
        <summary>
          {l(
            "How to read the shortlist",
            "Как читать подсказки",
            "Як читати підказки",
          )}
        </summary>
        <p>
          {l(
            "Up to 30 games per player in 90 days. Win rate counts each player's results. Games counts distinct matches. ADR is the median of player averages",
            "До 30 игр за 90 дней на игрока. Винрейт учитывает результаты каждого игрока, число матчей исключает повторы. ADR показывает медиану личных средних",
            "До 30 ігор за 90 днів на гравця. Вінрейт враховує результати кожного гравця, кількість матчів без повторів. ADR показує медіану особистих середніх",
          )}
        </p>
        <p>
          {l(
            "Each side needs 8 distinct games and 3 players with 3+ games each. A suggestion requires a gap of at least 3 ADR and 5 percentage points in the same direction. For suggestions each player has equal weight and starts with 5 virtual wins and 5 losses to reduce small sample bias",
            "Нужно 8 разных игр у каждой стороны и хотя бы трое с 3 играми на карте. Подсказка появляется, когда разница от 3 ADR и от 5 процентных пунктов по винрейту в пользу одной команды. Для подсказки у каждого игрока равный вес, к личным результатам добавляем по 5 условных побед и поражений для сглаживания",
            "Потрібно 8 різних ігор з кожного боку та хоча б троє з 3 іграми на мапі. Підказка з’являється за переваги однієї команди від 3 ADR та від 5 відсоткових пунктів вінрейту. Усі гравці мають рівну вагу, для згладжування додаємо по 5 умовних перемог і поразок",
          )}
        </p>
      </details>
      {listed.length ? (
        listed.map((r) => (
          <div className="pairLine vetoRow" key={r.map}>
            {side(r.samples[0])}
            <div>
              <b>{r.map}</b>
              {(own !== null || r.signal === "thin") && (
                <small data-signal={r.signal}>{names[r.signal]}</small>
              )}
            </div>
            {side(r.samples[1])}
          </div>
        ))
      ) : (
        <p>
          {l(
            "No matching maps",
            "Нет подходящих карт",
            "Немає відповідних мап",
          )}
        </p>
      )}
    </section>
  );
}

export default function Lobby({
  data,
  busy,
  refresh,
}: {
  data: LobbyData;
  busy: boolean;
  refresh: () => void;
}) {
  const { lang, t } = useUI();
  const l = (en: string, ru: string, uk: string) =>
    lang === "en" ? en : lang === "ru" ? ru : uk;
  const [own, setOwn] = useState<number | null>(null);
  const [chosen, choose] = useState<number | null>(null);
  const [tab, setTab] = useState(0);
  const { teams, official, estimate, archive } = data;
  const shifts = estimate.shifts;
  const strengthLabels = [
    l("Form", "Форма", "Форма"),
    l("Shared games", "Совместные игры", "Спільні ігри"),
    l("Room ratings", "Рейтинг команд", "Рейтинг команд"),
  ];
  const selected = own ?? 0;
  const roster = teams.flatMap((s) => s.players);
  const games = data.meetings ?? [];
  const byPlayer = roster.map((_, i) => againstCurrentOpponents(games, i));
  const firstMeeting = byPlayer.findIndex(
    (rows, i) => rows.length && (own === null || Number(i >= 5) === own),
  );
  const slot = chosen ?? (firstMeeting < 0 ? selected * 5 : firstMeeting);
  const past = byPlayer[slot];
  const effect = (value: Val) => {
    if (value === null || estimate.p === null)
      return l("Excluded", "Без учёта", "Не враховано");
    const chance = (n: number) =>
      +(100 * (selected ? 1 - n : n)).toFixed(1) + "%";
    return chance(estimate.p - value) + " → " + chance(estimate.p);
  };
  const ordered = teams.map((s) =>
    s.players
      .map((m) => ({ name: m.name, adr: form(m).adr, games: m.form.games }))
      .sort((a, b) => (b.adr ?? -1) - (a.adr ?? -1)),
  );
  const maxAdr = Math.max(1, ...ordered.flat().map((row) => row.adr ?? 0));
  const missing = teams.some((t) => t.players.some((p) => p.failed));
  const hasRating = teams.some((t) =>
    t.players.some((p) => p.form.rating !== null),
  );
  const teamName = (i: number) => (
    <span className={"club c" + i}>
      {own === i && <small>{l("You", "Ты", "Ти")} · </small>}
      {teams[i].name}
    </span>
  );
  const bar = (source: string, value: Val, note: string) => {
    const left = ratio(value);
    return (
      <div
        className="odds"
        role="group"
        aria-label={source + " · " + teams[0].name + " / " + teams[1].name}
      >
        <div>
          <strong>{left !== null ? left + "%" : "N/A"}</strong>
          <b>{source}</b>
          <strong>
            {left !== null ? +(100 - left).toFixed(1) + "%" : "N/A"}
          </strong>
        </div>
        {left !== null && (
          <div className="splitBar" aria-hidden>
            <i style={{ width: left + "%" }} />
          </div>
        )}
        <p>{note}</p>
      </div>
    );
  };
  const record = (n: number, w: number) => (n ? w + " / " + (n - w) : "N/A");
  const formNote = l(
    "Last 30 qualifying matches per player within 90 days before this room",
    "До 30 матчей на игрока за 90 дней до создания комнаты",
    "До 30 матчів на гравця за 90 днів до створення кімнати",
  );
  const utilNote = l(
    "Current career averages per round · These figures do not affect the forecast",
    "Текущие средние за раунд за всю карьеру · В прогноз не входят",
    "Поточні середні за раунд за всю кар’єру · У прогноз не входять",
  );
  const wr = l("Win rate", "Доля побед", "Частка перемог");
  const wins = l("Wins / losses", "Победы / поражения", "Перемоги / поразки");
  const teamRows: [string, (m: MemberForm) => Val, ((n: Val) => string)?][] = [
    ["ADR", (m) => form(m).adr, (n) => num(n, 1)],
    ["AVG", (m) => form(m).avg, (n) => num(n, 1)],
    ["K/D", (m) => form(m).kd],
    ["KDA", (m) => form(m).kda],
    [wr, (m) => form(m).wr, pct],
  ];
  if (!archive) teamRows.push(["Elo", (m) => m.elo, (n) => num(n, 0)]);
  if (hasRating) teamRows.push(["FACEIT Rating", (m) => form(m).rating]);
  const utilities: typeof teamRows = [
    [
      l("Utility damage", "Урон гранатами", "Шкода гранатами"),
      (m) => m.utility?.damage ?? null,
    ],
    [l("Utility used", "Гранат", "Гранат"), (m) => m.utility?.usage ?? null],
    [l("Flashes", "Флешек", "Флешок"), (m) => m.utility?.flash ?? null],
    [
      l("Enemies flashed", "Ослеплено", "Засліплено"),
      (m) => m.utility?.blind ?? null,
    ],
    [
      l("Flash success", "Успех флешек", "Успіх флешок"),
      (m) => m.utility?.success ?? null,
      pct,
    ],
  ];
  const items = tab === 1 ? utilities : teamRows;
  const combined = (
    sq: Squad,
    get: (p: MemberForm) => Val,
    fmt: (n: Val) => string = num,
  ) => fmt(avg(sq, get));
  const pair = (label: string, get: (team: Squad) => string) => (
    <div key={label} className="pairLine">
      <b>{get(teams[0])}</b>
      <span>{label}</span>
      <b>{get(teams[1])}</b>
    </div>
  );
  const tabs = [
    l("Form", "Форма", "Форма"),
    l("Utility", "Гранаты", "Гранати"),
    l("Together", "Сыгранность", "Зіграність"),
    l("Maps · Veto", "Карты · Вето", "Мапи · Вето"),
  ];
  const together = l(
    "Same side in previous matches · FACEIT did not confirm current parties",
    "На одной стороне в прошлых играх · Состав текущих пати не подтверждён FACEIT",
    "На одному боці в попередніх іграх · FACEIT не підтвердив склад поточних паті",
  );
  const model =
    estimate.reason === "format"
      ? l("Only for BO1", "Только для BO1", "Лише для BO1")
      : estimate.reason === "sample"
        ? l(
            "Need 4 players with 5 games on each side",
            "Нужно по 4 игрока с 5 играми у каждой команды",
            "Потрібно по 4 гравці з 5 іграми у кожної команди",
          )
        : estimate.coverage < 10
          ? l(
              "Partial form only",
              "Только форма части игроков",
              "Лише форма частини гравців",
            )
          : estimate.ranked
            ? l(
                "Room ratings, form and shared games",
                "Рейтинг команд в комнате, форма и совместные игры",
                "Рейтинг команд у кімнаті, форма та спільні ігри",
              )
            : l(
                "Form and shared games · Incomplete ranks, rating excluded for both sides",
                "Форма и совместные игры · Не все ранги известны, рейтинг исключён у обеих команд",
                "Форма та спільні ігри · Не всі ранги відомі, рейтинг виключено для обох команд",
              );
  return (
    <section className="lobby">
      <div className="roomTitle">
        <div>
          <a
            href={"https://www.faceit.com/en/cs2/room/" + data.id}
            target="_blank"
            rel="noopener noreferrer"
          >
            FACEIT · CS2 <ArrowUpRight size={14} />
          </a>
          <h1>
            {l("Win probability", "Шансы на победу", "Шанси на перемогу")}
          </h1>
        </div>
        <button
          type="button"
          className="link"
          onClick={refresh}
          disabled={busy}
          aria-label={t("refresh")}
        >
          <RefreshCw size={18} className={busy ? "spin" : ""} />
          {t("refresh")}
        </button>
      </div>
      <p>
        {archive
          ? l(
              "Archive · Reconstructed before kickoff",
              "Архив · Расчёт на момент до игры",
              "Архів · Розрахунок на момент до гри",
            )
          : l(
              "Pre-match estimate",
              "Предматчевая оценка",
              "Передматчева оцінка",
            )}{" "}
        · {new Date(data.cutoff).toLocaleString(lang)}
      </p>
      {data.limited && <p role="status">{t("limit")}</p>}
      {missing && (
        <p role="status">
          {l(
            "Some histories could not load. Retry later",
            "История части игроков недоступна. Попробуй обновить позже",
            "Історія частини гравців недоступна. Спробуй оновити пізніше",
          )}
        </p>
      )}
      <div className="forecastCard">
        <div className="clubs">
          {teams.map((_, i) => (
            <button
              key={i}
              onClick={() => {
                choose(null);
                setOwn(own === i ? null : i);
              }}
              aria-pressed={own === i}
            >
              {teamName(i)}
              <small>
                {own === i
                  ? l("Your team", "Твоя команда", "Твоя команда")
                  : l("Set as mine", "Это моя команда", "Це моя команда")}
              </small>
            </button>
          ))}
        </div>
        {bar(
          "FACEIT",
          official,
          official === null
            ? l(
                "No valid odds in this room",
                "Комната не передала корректные шансы",
                "Кімната не надала коректні шанси",
              )
            : l(
                "Match room estimate",
                "Оценка из комнаты матча",
                "Оцінка з кімнати матчу",
              ),
        )}
        {bar(
          "FAANG · β",
          estimate.p,
          model + " · " + estimate.coverage + "/10",
        )}
        <details>
          <summary>
            {l(
              "How FAANG estimates odds",
              "Как FAANG считает шансы",
              "Як FAANG оцінює шанси",
            )}
          </summary>
          <p>{formNote} · CS2 5v5 BO1</p>
          {shifts && (
            <>
              <p>
                {l("Effect on", "Влияние на шансы", "Вплив на шанси")}{" "}
                <b>{teams[selected].name}</b>
              </p>
              <dl className="weights">
                {[shifts.form, shifts.shared, shifts.strength].map((n, i) => (
                  <div key={i}>
                    <dt>{strengthLabels[i]}</dt>
                    <dd>{effect(n)}</dd>
                  </div>
                ))}
              </dl>
              <p>
                {l(
                  "Win chance without each factor → with all factors included",
                  "Шанс победы без этого фактора → с учётом всех факторов",
                  "Шанс перемоги без цього чинника → з урахуванням усіх чинників",
                )}
              </p>
            </>
          )}
          <p>
            {l(
              "Experimental, not calibrated. We smooth win rate, K/D, ADR and assists per round. With full coverage, repeated teammate pairs add a small adjustment. With incomplete coverage only players with 5+ games count and differences shrink. Neither the FACEIT odds nor the match result is an input",
              "Экспериментальная оценка без калибровки. Сглаживаем долю побед, K/D, ADR и ассисты за раунд. При полной выборке слегка учитываем совместные игры пар. При неполной учитываем только игроков с 5 играми и более, уменьшаем разницу. Шансы FACEIT и результат матча в расчёт не входят",
              "Експериментальна оцінка без калібрування. Згладжуємо частку перемог, K/D, ADR та асисти за раунд. За повної вибірки трохи враховуємо спільні ігри пар. За неповної враховуємо лише гравців із 5 іграми та більше, зменшуємо різницю. Шанси FACEIT та результат матчу в розрахунок не входять",
            )}
          </p>
        </details>
      </div>
      <div className="lobbyTabs">
        {tabs.map((label, i) => (
          <button key={i} onClick={() => setTab(i)} aria-pressed={tab === i}>
            {label}
          </button>
        ))}
      </div>
      <p>
        {
          [
            formNote,
            utilNote,
            together,
            l(
              "Win rate · Median ADR · Unique matches",
              "Винрейт · Медиана ADR · Уникальные матчи",
              "Вінрейт · Медіана ADR · Унікальні матчі",
            ),
          ][tab]
        }
      </p>
      {tab !== 2 && (
        <div className="teamMean">
          <div className="clubs">
            {teamName(0)}
            {teamName(1)}
          </div>
          {tab === 0 && (
            <>
              <details className="adrBreakdown" open>
                <summary>
                  {l("ADR by player", "ADR по игрокам", "ADR за гравцями")}
                </summary>
                <div className="teamProfiles">
                  {ordered.map((rows, i) => (
                    <ol key={i} aria-label={teams[i].name}>
                      {rows.map((r, k) => (
                        <li key={k} data-short={r.games < 5}>
                          <div>
                            <span title={r.name}>{r.name}</span>
                            <b>{num(r.adr, 1)}</b>
                          </div>
                          <i aria-hidden="true">
                            <span
                              style={{
                                width: ((r.adr ?? 0) / maxAdr) * 100 + "%",
                              }}
                            />
                          </i>
                          {r.games < 5 && (
                            <small>
                              {l("Excluded", "Вне прогноза", "Поза прогнозом")}{" "}
                              · {r.games}/5
                            </small>
                          )}
                        </li>
                      ))}
                    </ol>
                  ))}
                </div>
                <p>
                  {l(
                    "Sorted by ADR within each team · Same scale on both sides",
                    "В каждой команде игроки отсортированы по ADR · Шкала общая",
                    "У кожній команді гравців відсортовано за ADR · Шкала спільна",
                  )}
                </p>
              </details>
              {pair(l("Median ADR", "Медиана ADR", "Медіана ADR"), (team) => {
                const list = ordered[teams.indexOf(team)];
                return list.every((p) => p.adr !== null)
                  ? num(list[2].adr, 1)
                  : "N/A";
              })}
            </>
          )}
          {tab === 3 ? (
            <Veto own={own} data={data} />
          ) : (
            <>
              {items.map(([label, get, fmt]) =>
                pair(
                  label === "ADR"
                    ? l("Mean ADR", "Средний ADR", "Середній ADR")
                    : label === wr
                      ? l(
                          "Avg. player win rate",
                          "Средняя доля побед игроков",
                          "Середня частка перемог гравців",
                        )
                      : label,
                  (s) => combined(s, get, fmt),
                ),
              )}
              {tab === 0 &&
                estimate.ranked &&
                pair(
                  l("Room rating", "Рейтинг в комнате", "Рейтинг у кімнаті"),
                  (s) => num(s.rating, 0),
                )}
              {tab === 0 &&
                pair(
                  l("Games in sample", "Игр в выборке", "Ігор у вибірці"),
                  (s) =>
                    num(
                      total(s, (m) => m.form.games),
                      0,
                    ),
                )}
              {tab === 0 &&
                pair(
                  l(
                    "Total W / L",
                    "Всего побед / поражений",
                    "Разом перемог / поразок",
                  ),
                  (s) => {
                    const w = total(s, (m) => m.form.wins),
                      n = total(s, (m) => m.form.games);
                    return n && w !== null ? record(n, w) : "N/A";
                  },
                )}
              {tab === 0 &&
                pair(
                  l(
                    "Career games now",
                    "Игр за карьеру сейчас",
                    "Ігор за кар’єру зараз",
                  ),
                  (s) =>
                    num(
                      total(s, (m) => m.total),
                      0,
                    ),
                )}
            </>
          )}
        </div>
      )}
      {tab === 2 && (
        <section className="meetings">
          <div className="meetingHead">
            <h2>
              {l(
                "Past games against today's opponents",
                "Встречи с нынешними соперниками",
                "Зустрічі з нинішніми суперниками",
              )}
            </h2>
            <Dropdown
              aria-label={l(
                "Player history",
                "История игрока",
                "Історія гравця",
              )}
              value={slot}
              onChange={(e) => choose(Number(e.target.value))}
            >
              {teams.map((s, i) => (
                <optgroup key={i} label={s.name}>
                  {s.players.map((m, j) => (
                    <option key={j} value={i * 5 + j}>
                      {m.name} · {byPlayer[i * 5 + j].length}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Dropdown>
          </div>
          <p>
            {formNote} ·{" "}
            {l(
              "Each game counts once, even with several opponents",
              "Матч с несколькими соперниками считаем один раз",
              "Матч із кількома суперниками рахуємо один раз",
            )}
          </p>
          <div role="status">
            {past.length ? (
              <p className="meetingRecord">
                {roster[slot].name} · {wins}{" "}
                <strong>
                  {record(past.length, past.filter((x) => x.won).length)}
                </strong>
              </p>
            ) : (
              <p className="meetingRecord">
                {roster[slot].failed
                  ? l(
                      "Player history unavailable",
                      "История игрока недоступна",
                      "Історія гравця недоступна",
                    )
                  : l(
                      "No confirmed meetings in the available games",
                      "В доступных играх нет подтверждённых встреч",
                      "У доступних іграх немає підтверджених зустрічей",
                    )}
              </p>
            )}
          </div>
          {past.length > 0 && (
            <ul>
              {past.map(({ game, won, rivals }) => (
                <li key={game.id}>
                  <a
                    href={"https://www.faceit.com/en/cs2/room/" + game.id}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <time dateTime={new Date(game.at).toISOString()}>
                      {new Date(game.at).toLocaleDateString(lang, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </time>
                    <strong className={won ? "positive" : "negative"}>
                      {won
                        ? l("Win", "Победа", "Перемога")
                        : l("Loss", "Поражение", "Поразка")}
                    </strong>
                    <b>{game.map || "CS2"}</b>
                    <span>
                      {l("Against", "Против", "Проти")}{" "}
                      {rivals.map((i) => roster[i].name).join(", ")}
                    </span>
                    <ArrowUpRight size={16} aria-label="FACEIT" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {tab !== 3 && (
        <div className="lineups">
          {teams.map((sq, i) => (
            <section key={i}>
              <h2>
                <UsersRound size={17} />
                {teamName(i)}
              </h2>
              {tab === 2 ? (
                <>
                  {sq.cores.length ? (
                    sq.cores.map((c) => (
                      <div className="cohort" key={c.members.join("-")}>
                        <strong>
                          {c.members.map((j) => sq.players[j].name).join(" · ")}
                        </strong>
                        <span>
                          {c.games} · {wins} {record(c.games, c.wins)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p>
                      {l(
                        "No shared games found",
                        "Совместных игр не найдено",
                        "Спільних ігор не знайдено",
                      )}
                    </p>
                  )}
                </>
              ) : (
                sq.players.map((m, j) => {
                  const level = levelInfo(m.level, null);
                  return (
                    <article key={j}>
                      <div className="memberHead">
                        {level ? (
                          <LevelBadge level={level.level} />
                        ) : (
                          <small>{t("noRank")}</small>
                        )}
                        <strong>{m.name}</strong>
                        <span>
                          {l("Career", "Всего", "Усього")} {num(m.total, 0)}
                        </span>
                      </div>
                      <dl className={tab === 1 ? "utilityList" : undefined}>
                        {items.map(([label, get, fmt]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>{(fmt ?? num)(get(m))}</dd>
                          </div>
                        ))}
                      </dl>
                      {tab === 0 && (
                        <div className="formRecord">
                          {wins} {record(m.form.games, m.form.wins)}
                          {m.form.games < 5 && (
                            <b>
                              {l(
                                "Outside forecast",
                                "Вне прогноза",
                                "Поза прогнозом",
                              )}{" "}
                              · {m.form.games}/5
                            </b>
                          )}
                          {m.streak !== 0 && (
                            <b
                              className={m.streak > 0 ? "positive" : "negative"}
                            >
                              {m.streak > 0
                                ? l(
                                    "Win streak",
                                    "Побед подряд",
                                    "Перемог поспіль",
                                  )
                                : l(
                                    "Loss streak",
                                    "Поражений подряд",
                                    "Поразок поспіль",
                                  )}{" "}
                              {Math.abs(m.streak)}
                            </b>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </section>
          ))}
        </div>
      )}
      <p>
        {l(
          "Team averages require all five values. Record and career totals count player games. N/A means missing or undefined. A hidden level may indicate placements",
          "Для средних нужны все пять значений. Итоги и карьерные игры суммируются по игрокам. N/A означает отсутствие данных или неопределённый показатель. Ранг может быть скрыт на калибровке",
          "Для середніх потрібні всі п’ять значень. Підсумки й кар’єрні ігри підсумовано за гравцями. N/A означає відсутність даних або невизначений показник. Ранг може бути приховано під час калібрування",
        )}
      </p>
    </section>
  );
}
