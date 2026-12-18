import { lazy, Suspense, useState } from "react";
import { RefreshCw, ArrowUpRight, UsersRound, Check, Plus } from "lucide-react";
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
import { ComparisonRow, EdgeLegend, EdgeValue } from "./Comparison";
import { comparePair, reading, type Precision } from "./compare";
import { ForecastReason } from "./ForecastReason";
import "./lobby.css";

const Scouting = lazy(() => import("./Scouting"));
const positionsTab = 4;

type Val = number | null;
const num = (n: Val, d = 2) => (n === null ? "N/A" : n.toFixed(d));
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

type Measure = [
  label: string,
  get: (m: MemberForm) => Val,
  precision: Precision,
  volume?: boolean,
];

function formReadings(teams: Squad[], get: Measure[1], median = false) {
  const samples = teams.map((s) =>
    s.players
      .filter((m) => !m.failed && m.form.games > 0)
      .map(get)
      .filter((v): v is number => v !== null && Number.isFinite(v)),
  );
  const partial = samples.some((vs) => vs.length !== 5);
  const thin = teams.some((s) => s.players.some((m) => m.form.games < 5));
  return {
    values: samples.map((vs) => {
      if (vs.length < 4) return null;
      if (!median) return mean(vs);
      vs.sort((a, b) => a - b);
      const middle = Math.floor(vs.length / 2);
      return vs.length % 2 ? vs[middle] : (vs[middle - 1] + vs[middle]) / 2;
    }),
    notes: partial
      ? samples.map((vs) => (vs.length >= 4 ? vs.length + "/5" : undefined))
      : undefined,
    direction: partial || thin ? ("neutral" as const) : ("higher" as const),
  };
}

function sampleNote(failed: boolean, games: number, lang: string) {
  if (failed)
    return lang === "ru"
      ? "Не удалось загрузить историю"
      : lang === "uk"
        ? "Не вдалося завантажити історію"
        : "History request failed";
  if (!games)
    return lang === "ru"
      ? "Нет подходящих матчей за 90 дней"
      : lang === "uk"
        ? "Немає відповідних матчів за 90 днів"
        : "No qualifying matches in 90 days";
  return lang === "ru"
    ? games + " из 5 нужных матчей"
    : lang === "uk"
      ? games + " з 5 потрібних матчів"
      : games + " of 5 required games";
}

function RankComparison({
  teams,
  items,
  history,
}: {
  teams: Squad[];
  items: Measure[];
  history: (label: string) => boolean;
}) {
  const { t, lang } = useUI();
  const [index, choose] = useState(0);
  const metrics = items.filter(([, , , volume]) => !volume);
  const [label, get, precision] = metrics[index] ?? metrics[0];
  const ordered = teams.map((s) =>
    s.players
      .map((m) => ({
        name: m.name,
        value: get(m),
        games: m.form.games,
        failed: m.failed,
        short: history(label) && (m.failed || m.form.games < 5),
      }))
      .sort((a, b) => (b.value ?? -1) - (a.value ?? -1)),
  );
  const pairs = ordered[0].map((_, rank) => {
    const rows = ordered.map((group) => group[rank]);
    return comparePair(
      rows.map((r) => r?.value),
      precision,
      rows.some((r) => r?.short) ? "neutral" : "higher",
    );
  });
  const peak = Math.max(
    precision === "%" ? 100 : 0,
    ...pairs.flat().map((r) => r.value ?? 0),
  );
  return (
    <>
      <div className="edgeToolbar">
        <label>
          {t("edgePick")}
          <Dropdown
            value={metrics[index] ? index : 0}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {metrics.map(([name], i) => (
              <option value={i} key={name}>
                {name}
              </option>
            ))}
          </Dropdown>
        </label>
        <EdgeLegend />
      </div>
      {(label === "AVG" || label === "KDA") && (
        <p className="edgeNote" role="status">
          AVG · {t("avgInfo")}.{" "}
          {lang === "ru"
            ? "KDA = (убийства + ассисты) / смерти. K/D/A показывает отдельные суммы убийств, смертей и ассистов"
            : lang === "uk"
              ? "KDA = (убивства + асисти) / смерті. K/D/A показує окремі суми вбивств, смертей і асистів"
              : "KDA = (kills + assists) / deaths. K/D/A shows separate totals for kills, deaths and assists"}
        </p>
      )}
      <div className="teamProfiles" aria-label={label} role="group">
        {ordered.map((rows, i) => (
          <ol key={i} aria-label={teams[i].name}>
            {rows.map((r, k) => {
              const { value, edge, text } = pairs[k][i];
              return (
                <li key={k} data-short={r.short} data-edge={edge}>
                  <div>
                    <span title={r.name}>{r.name}</span>
                    <EdgeValue edge={edge}>{text}</EdgeValue>
                  </div>
                  <i aria-hidden="true">
                    <span
                      style={{
                        width: peak ? ((value ?? 0) / peak) * 100 + "%" : "0%",
                      }}
                    />
                  </i>
                  {r.short && (
                    <small>{sampleNote(r.failed, r.games, lang)}</small>
                  )}
                </li>
              );
            })}
          </ol>
        ))}
        <div className="rankPositions" aria-hidden="true">
          {pairs.map((_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
      </div>
      <p className="edgeNote">
        {t("edgeOrder")}
        {ordered.some((rows) => rows.some((r) => r.short)) && (
          <> · {t("edgeThin")}</>
        )}
      </p>
    </>
  );
}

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
  const side = (samples: MapSample[], i: number, thin: boolean) => {
    const f = samples[i];
    const wr = comparePair(
      samples.map((s) => metrics(s).wr),
      "%",
      thin ? "neutral" : "higher",
    )[i];
    const adr = comparePair(
      samples.map((s) => s.medianAdr),
      1,
      thin ? "neutral" : "higher",
    )[i];
    return (
      <div className="vetoSide">
        <EdgeValue edge={wr.edge}>{wr.text}</EdgeValue>{" "}
        <span>
          <EdgeValue edge={adr.edge}>{adr.text}</EdgeValue> ADR
        </span>
        <small>
          {l("Players", "Игроки", "Гравці")} {f.players ?? "?"}/5 ·{" "}
          {l("Games", "Матчи", "Матчі")} {f.unique ?? "?"}
        </small>
      </div>
    );
  };
  return (
    <section className="veto">
      <div>
        <h3>{l("Map veto", "Выбор карт", "Вибір мап")}</h3>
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
            {side(r.samples, 0, r.signal === "thin")}
            <div>
              <b>{r.map}</b>
              {(own !== null || r.signal === "thin") && (
                <small data-signal={r.signal}>{names[r.signal]}</small>
              )}
            </div>
            {side(r.samples, 1, r.signal === "thin")}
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
  const [scoutingOpened, setScoutingOpened] = useState(false);
  const inScouting = tab === positionsTab && !!data.scouting;
  const { teams, official, estimate, archive } = data;
  const selected = own ?? 0;
  const roster = teams.flatMap((s) => s.players);
  const games = data.meetings ?? [];
  const byPlayer = roster.map((_, i) => againstCurrentOpponents(games, i));
  const firstMeeting = byPlayer.findIndex(
    (rows, i) => rows.length && (own === null || Number(i >= 5) === own),
  );
  const slot = chosen ?? (firstMeeting < 0 ? selected * 5 : firstMeeting);
  const past = byPlayer[slot];
  const missing = teams.some((t) => t.players.some((p) => p.failed));
  const hasRating = teams.some((t) =>
    t.players.some((p) => p.form.rating !== null),
  );
  const teamName = (i: number, showOwner = true) => (
    <span className={"club c" + i}>
      {showOwner && own === i && <small>{l("You", "Ты", "Ти")} · </small>}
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
  const teamRows: Measure[] = [
    ["ADR", (m) => form(m).adr, 1],
    ["AVG", (m) => form(m).avg, 1],
    ["K/D", (m) => form(m).kd, 2],
    ["KDA", (m) => form(m).kda, 2],
    [wr, (m) => form(m).wr, "%"],
  ];
  if (!archive) teamRows.push(["Elo", (m) => m.elo, 0]);
  if (hasRating) teamRows.push(["FACEIT Rating", (m) => form(m).rating, 2]);
  const utilities: Measure[] = [
    [
      l("Utility damage", "Урон гранатами", "Шкода гранатами"),
      (m) => m.utility?.damage ?? null,
      2,
    ],
    [
      l("Utility used", "Гранат", "Гранат"),
      (m) => m.utility?.usage ?? null,
      2,
      true,
    ],
    [
      l("Flashes", "Флешек", "Флешок"),
      (m) => m.utility?.flash ?? null,
      2,
      true,
    ],
    [
      l("Enemies flashed", "Ослеплено", "Засліплено"),
      (m) => m.utility?.blind ?? null,
      2,
    ],
    [
      l("Flash success", "Успех флешек", "Успіх флешок"),
      (m) => m.utility?.success ?? null,
      "%",
    ],
  ];
  const items = tab === 1 ? utilities : teamRows;
  const history = (label: string) => tab === 0 && label !== "Elo";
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
    ...(data.scouting
      ? [l("Opponent positions", "Позиции соперников", "Позиції суперників")]
      : []),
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
          ? l("Recent form only", "Только форма игроков", "Лише форма гравців")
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
              {teamName(i, false)}
              <small>
                {own === i ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Plus size={14} aria-hidden="true" />
                )}
                {own === i
                  ? l("My team", "Моя команда", "Моя команда")
                  : l("Set as mine", "Выбрать своей", "Обрати своєю")}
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
          model +
            " · " +
            l("Players included", "Учтено игроков", "Враховано гравців") +
            " " +
            estimate.coverage +
            "/10",
        )}
        <ForecastReason data={data} own={own} />
      </div>
      <div className="lobbyTabs">
        {tabs.map((label, i) => (
          <button
            key={i}
            onClick={() => {
              if (i === positionsTab) setScoutingOpened(true);
              setTab(i);
            }}
            aria-pressed={tab === i}
          >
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
            l(
              "Historical positions · Up to 30 games per player",
              "Позиции в прошлых матчах · До 30 игр на игрока",
              "Позиції в попередніх матчах · До 30 ігор на гравця",
            ),
          ][tab]
        }
      </p>
      {data.scouting && scoutingOpened && (
        <Suspense fallback={<p>{t("loading")}…</p>}>
          <Scouting
            key={data.id + JSON.stringify(roster.map((p) => p.name))}
            active={inScouting}
            data={data}
            source={data.scouting}
            own={own}
          />
        </Suspense>
      )}
      {tab !== 2 && !inScouting && (
        <div className="teamMean">
          <div className="clubs">
            {teamName(0)}
            {teamName(1)}
          </div>
          {tab < 2 && (
            <>
              <RankComparison
                key={tab}
                teams={teams}
                items={items}
                history={history}
              />
              {tab === 0 && (
                <ComparisonRow
                  className="pairLine"
                  label={l("Median ADR", "Медиана ADR", "Медіана ADR")}
                  {...formReadings(teams, (m) => form(m).adr, true)}
                  precision={1}
                />
              )}
            </>
          )}
          {tab === 3 ? (
            <Veto own={own} data={data} />
          ) : (
            <>
              {items.map(([label, get, precision, neutral]) => (
                <ComparisonRow
                  key={label}
                  className="pairLine"
                  label={
                    label === "ADR"
                      ? l("Mean ADR", "Средний ADR", "Середній ADR")
                      : label === wr
                        ? l(
                            "Avg. player win rate",
                            "Средняя доля побед игроков",
                            "Середня частка перемог гравців",
                          )
                        : label
                  }
                  {...(history(label)
                    ? formReadings(teams, get)
                    : {
                        values: teams.map((s) => avg(s, get)),
                        direction: neutral ? "neutral" : "higher",
                      })}
                  precision={precision}
                />
              ))}
              {tab === 0 && estimate.ranked && (
                <ComparisonRow
                  className="pairLine"
                  label={l(
                    "Room rating",
                    "Рейтинг в комнате",
                    "Рейтинг у кімнаті",
                  )}
                  values={teams.map((s) => s.rating)}
                />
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
      {tab !== 3 && !inScouting && (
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
                          {l(
                            "Games together",
                            "Вместе сыграно",
                            "Зіграно разом",
                          )}{" "}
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
                        {items.map(([label, get, precision]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>{reading(get(m), precision).text}</dd>
                          </div>
                        ))}
                      </dl>
                      {tab === 0 && (
                        <div className="formRecord">
                          {wins} {record(m.form.games, m.form.wins)}
                          {(m.failed || m.form.games < 5) && (
                            <b>{sampleNote(m.failed, m.form.games, lang)}</b>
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
      {tab === 0 && (
        <details className="sampleHelp">
          <summary>
            {l(
              "What counts towards team stats?",
              "Как считаем показатели команды",
              "Як рахуємо показники команди",
            )}
          </summary>
          <p>
            {l(
              "Form averages and medians require data from at least four players. 4/5 means four players contributed. Missing values are excluded. Records and career totals count player games. N/A means unavailable. A hidden level may indicate placements",
              "Для средних и медиан формы нужны данные хотя бы четырёх игроков. 4/5 означает, что учтены четыре игрока. Пропуски исключаем. Матчи и карьерные итоги суммируем по игрокам. N/A означает отсутствие данных. Ранг может быть скрыт на калибровке",
              "Для середніх і медіан форми потрібні дані щонайменше чотирьох гравців. 4/5 означає, що враховано чотирьох гравців. Пропуски виключаємо. Матчі й кар’єрні підсумки рахуємо за гравцями. N/A означає відсутність даних. Ранг може бути приховано під час калібрування",
            )}
          </p>
        </details>
      )}
    </section>
  );
}
