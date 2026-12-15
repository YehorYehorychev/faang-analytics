import { useUI } from "./ui";
import type { LobbyData, Forecast } from "./lobby";

type Driver = keyof NonNullable<Forecast["drivers"]>;

export function ForecastReason({
  data,
  own,
}: {
  data: LobbyData;
  own: number | null;
}) {
  const { lang } = useUI();
  const l = (en: string, ru: string, uk: string) =>
    lang === "ru" ? ru : lang === "uk" ? uk : en;
  const {
    estimate: { p, drivers, coverage },
    teams,
  } = data;
  if (p === null || !drivers) return null;
  const names: Record<Driver, string> = {
    wr: l("Win rate", "Доля побед", "Частка перемог"),
    kd: "K/D",
    adr: "ADR",
    assists: l("Assists per round", "Ассисты за раунд", "Асисти за раунд"),
    shared: l("Shared games", "Совместные игры", "Спільні ігри"),
    strength: l("Room ratings", "Рейтинги команд", "Рейтинги команд"),
  };
  const rows = (Object.keys(names) as Driver[])
    .flatMap((key) => {
      const value = drivers[key];
      return value == null ? [] : [{ key, value }];
    })
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const left = Math.round(p * 1000) / 10;
  const favorite = left >= 50 ? 0 : 1;
  const perspective = own ?? favorite;
  const top = rows.find(
    (row) => (favorite === 0 ? row.value : -row.value) >= 0.00005,
  );
  const absent = teams.flatMap((s) =>
    s.players.filter((m) => m.failed || m.form.games < 5),
  );
  const chance = perspective ? 100 - left : left;
  const signed = (value: number) => {
    const points = (perspective ? -1 : 1) * value * 100;
    return (
      Math.abs(points) < 0.005
        ? "0"
        : (points > 0 ? "+" : "−") + Math.abs(points).toFixed(2)
    ).replace(".", lang === "en" ? "." : ",");
  };
  return (
    <section
      className="reason"
      aria-label={l(
        "Forecast explanation",
        "Объяснение прогноза",
        "Пояснення прогнозу",
      )}
    >
      <div className="verdict">
        <strong>
          {left === 50
            ? l("Even odds", "Равные шансы", "Рівні шанси")
            : Math.abs(left - 50) <= 5
              ? l("Close match", "Шансы близки", "Шанси близькі")
              : l(
                  "Predicted favorite",
                  "Фаворит по прогнозу",
                  "Фаворит за прогнозом",
                )}
        </strong>
        {top && left !== 50 && (
          <span>
            {l(
              "Strongest factor for",
              "Главный фактор в пользу",
              "Головний чинник на користь",
            )}{" "}
            <b className={"c" + favorite}>{teams[favorite].name}</b> ·{" "}
            {names[top.key]}
          </span>
        )}
      </div>
      <details>
        <summary>
          {l("Why these odds?", "Почему такие шансы?", "Чому такі шанси?")}
        </summary>
        <div className="driverHead">
          <b className={"c" + perspective}>{teams[perspective].name}</b>
          <strong>
            50% → {chance.toLocaleString(lang, { maximumFractionDigits: 1 })}%
          </strong>
        </div>
        <p>
          {l(
            "Starting from even odds, each row adds or subtracts percentage points. Values are rounded",
            "От равных шансов к прогнозу. Вклад каждого фактора показан в процентных пунктах с округлением",
            "Від рівних шансів до прогнозу. Внесок кожного чинника показано у відсоткових пунктах з округленням",
          )}
        </p>
        <dl className="drivers">
          {rows.map(({ key, value }) => {
            const n = signed(value);
            return (
              <div key={key} data-driver={key}>
                <dt>{names[key]}</dt>
                <dd
                  data-edge={
                    n === "0"
                      ? undefined
                      : n.startsWith("+")
                        ? "ahead"
                        : "behind"
                  }
                >
                  {n}
                </dd>
              </div>
            );
          })}
        </dl>
        <p>
          {l(
            "Win rate accounts for half of the form score. K/D, ADR and assists per round share the rest equally. We smooth each player's results to limit the influence of small samples",
            "Половину оценки формы даёт доля побед. Вторую половину поровну делят K/D, ADR и ассисты за раунд. Сглаживаем результаты каждого игрока, чтобы отдельные матчи меньше влияли на прогноз",
            "Половину оцінки форми дає частка перемог. Другу половину порівну ділять K/D, ADR і асисти за раунд. Згладжуємо результати кожного гравця, щоб окремі матчі менше впливали на прогноз",
          )}
        </p>
        {coverage < 10 ? (
          <p>
            {l(
              "Incomplete history reduces the weight of form. Room ratings and shared games are excluded for both teams",
              "Из-за неполной истории уменьшаем вес формы. Рейтинги команд и совместные игры исключены у обеих сторон",
              "Через неповну історію зменшуємо вагу форми. Рейтинги команд і спільні ігри виключено для обох сторін",
            )}
          </p>
        ) : (
          drivers.strength == null && (
            <p>
              {l(
                "Incomplete ranks exclude ratings for both teams",
                "Ранги известны не у всех. Рейтинги обеих команд исключены",
                "Ранги відомі не для всіх. Рейтинги обох команд виключено",
              )}
            </p>
          )
        )}
        {absent.length > 0 && (
          <ul className="missingHistory">
            {absent.map((m, i) => (
              <li key={i}>
                <b>{m.name}</b> ·{" "}
                {m.failed
                  ? l(
                      "History unavailable",
                      "История недоступна",
                      "Історія недоступна",
                    )
                  : m.form.games === 0
                    ? l(
                        "No qualifying games in the prior 90 days",
                        "Нет подходящих игр за 90 дней до матча",
                        "Немає відповідних ігор за 90 днів до матчу",
                      )
                    : l(
                        "Games before kickoff",
                        "Игр до матча",
                        "Ігор до матчу",
                      ) +
                      " · " +
                      m.form.games +
                      "/5"}
                {m.previousAt != null &&
                  m.previousAt < data.cutoff &&
                  !m.failed &&
                  m.form.games === 0 && (
                    <>
                      {" "}
                      · {l(
                        "Previous game",
                        "Предыдущая игра",
                        "Попередня гра",
                      )}{" "}
                      {new Date(m.previousAt).toLocaleDateString(lang, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </>
                  )}
              </li>
            ))}
          </ul>
        )}
        <p>
          {l(
            "Experimental estimate. For each player we use 5 to 30 qualifying 5v5 BO1 games in the 90 days before room creation. The final score and FACEIT odds are excluded",
            "Экспериментальный прогноз. Берём от 5 до 30 подходящих матчей 5v5 BO1 на игрока за 90 дней до создания комнаты. Итоговый счёт и шансы FACEIT в расчёт не входят",
            "Експериментальний прогноз. Беремо від 5 до 30 відповідних матчів 5v5 BO1 на гравця за 90 днів до створення кімнати. Підсумковий рахунок і шанси FACEIT у розрахунок не входять",
          )}
        </p>
      </details>
    </section>
  );
}
