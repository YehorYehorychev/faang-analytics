export const languages = { en: "English", ru: "Русский", uk: "Українська" };
export type Locale = keyof typeof languages;
export function initialLang(): Locale {
  try {
    const saved = localStorage.getItem("faang-language");
    if (saved === "en" || saved === "ru" || saved === "uk") return saved;
  } catch {}
  for (const l of navigator.languages) {
    const code = l.slice(0, 2);
    if (code === "ru" || code === "uk" || code === "en") return code;
  }
  return "en";
}
const copy = {
  rival: ["Choose opponent", "Выбери соперника", "Вибери суперника"],
  allRounds: ["All rounds", "Все раунды", "Усі раунди"],
  overlap: ["Overlap", "Пересечение", "Перетин"],
  recent: ["Latest results", "Последние результаты", "Останні результати"],
  rounds: ["Rounds", "Раунды", "Раунди"],
  perRound: ["per round", "за раунд", "за раунд"],
  higher: [
    "Your ADR was higher in the loss. In the next match, note which rounds with high damage your team converted, then check the difference in opening duels.",
    "В поражении твой ADR выше. В следующей игре отметь, какие раунды с большим уроном команда выиграла. Сравни, как в них прошли первые дуэли.",
    "У поразці твій ADR вищий. У наступній грі відзнач, які раунди з великою шкодою команда виграла. Порівняй, як у них минули перші дуелі.",
  ],
  lower: [
    "Your ADR was lower in the loss. Compare opening duels and utility damage per round to find a difference worth checking in your next games.",
    "В поражении твой ADR ниже. Сравни первые дуэли и урон гранатами за раунд. Проверь, повторяется ли разница в следующих играх.",
    "У поразці твій ADR нижчий. Порівняй перші дуелі та шкоду від гранат за раунд. Перевір, чи повторюється різниця в наступних іграх.",
  ],
  warning: [
    "Two games cannot establish a cause.",
    "По двум матчам причину установить нельзя.",
    "За двома матчами причину встановити неможливо.",
  ],

  home: ["Home", "Главная", "Головна"],
  help: ["How it works", "Как это работает", "Як це працює"],
  privacy: ["Privacy", "Конфиденциальность", "Конфіденційність"],
  language: ["Language", "Язык", "Мова"],
  title: ["Your game.", "Твоя игра.", "Твоя гра."],
  accent: ["In numbers.", "В цифрах.", "У цифрах."],
  tagline: [
    "Analyze your FACEIT matches, discover your strongest maps and compare wins with losses.",
    "Анализируй матчи FACEIT, находи свои сильные карты и сравнивай победы с поражениями.",
    "Аналізуй матчі FACEIT, знаходь свої сильні мапи та порівнюй перемоги з поразками.",
  ],
  field: [
    "FACEIT nickname or profile link",
    "Ник или ссылка на профиль FACEIT",
    "Нік або посилання на профіль FACEIT",
  ],
  search: ["Analyze", "Анализировать", "Аналізувати"],
  secure: [
    "Public stats only. No sign-in needed.",
    "Только открытые данные. Вход не нужен.",
    "Лише відкриті дані. Вхід не потрібен.",
  ],
  matches: ["Match history", "История матчей", "Історія матчів"],
  maps: ["Map stats", "Статистика карт", "Статистика мап"],
  compare: ["Compare matches", "Сравнение матчей", "Порівняння матчів"],
  matchesShort: ["Matches", "Матчи", "Матчі"],
  mapsShort: ["Maps", "Карты", "Мапи"],
  compareShort: ["Compare", "Сравнение", "Порівняння"],
  matchesDesc: [
    "Scores, K/D and ADR for each game",
    "Счёт, K/D и ADR каждой игры",
    "Рахунок, K/D та ADR кожної гри",
  ],
  mapsDesc: [
    "Win rate and impact by map",
    "Винрейт и вклад на каждой карте",
    "Відсоток перемог і внесок на мапах",
  ],
  compareDesc: [
    "A win and a loss side by side",
    "Победа и поражение рядом",
    "Перемога й поразка поруч",
  ],
  matchesInfo: [
    "Enter a FACEIT nickname or paste a profile link. Open any finished CS2 match to review both teams and your personal stats.",
    "Введи ник или вставь ссылку на профиль FACEIT. Открой завершённый матч CS2, чтобы посмотреть обе команды и личные показатели.",
    "Введи нік або встав посилання на профіль FACEIT. Відкрий завершений матч CS2, щоб переглянути обидві команди й особисті показники.",
  ],
  mapsInfo: [
    "Open Maps to see results for all loaded games. Select a map to inspect its history. Load more games to expand your sample.",
    "На вкладке «Карты» собраны результаты загруженных игр. Выбери карту, чтобы увидеть её историю. Загрузи ещё матчи для большей выборки.",
    "На вкладці «Мапи» зібрано результати завантажених ігор. Вибери мапу, щоб переглянути історію. Завантаж більше матчів, щоб збільшити вибірку.",
  ],
  compareInfo: [
    "Choose two games with opposite results on the same map. Swap their order or change either game to see how your numbers changed.",
    "Выбери две игры с разным исходом на одной карте. Меняй матчи и их порядок, чтобы увидеть разницу в показателях.",
    "Вибери дві гри з різним результатом на одній мапі. Змінюй матчі та їхній порядок, щоб побачити різницю в показниках.",
  ],
  privacyText: [
    "We send the nickname to the official FACEIT Data API. Public match details stay in memory for this visit. Only your language preference is saved on this device. Avatars load from FACEIT. Your selected demo is parsed on this device.",
    "Ник передаётся в официальный Data API FACEIT. Открытые данные матчей остаются в памяти на время просмотра. На устройстве сохраняется только выбранный язык. Аватары загружаются с FACEIT. Выбранная демка обрабатывается на этом устройстве.",
    "Нік передається до офіційного Data API FACEIT. Відкриті дані матчів залишаються в пам’яті на час перегляду. На пристрої зберігається лише вибрана мова. Аватари завантажуються з FACEIT. Вибраний запис обробляється на цьому пристрої.",
  ],
  source: ["Data from FACEIT", "Данные FACEIT", "Дані FACEIT"],
  independent: [
    "Independent community project",
    "Независимый проект сообщества",
    "Незалежний проєкт спільноти",
  ],
  loading: ["Loading", "Загрузка", "Завантаження"],
  close: ["Close", "Закрыть", "Закрити"],
  change: ["New search", "Новый поиск", "Новий пошук"],
  refresh: ["Refresh", "Обновить", "Оновити"],
  tryAgain: ["Try again", "Повторить", "Повторити"],
  invalid: [
    "Enter a FACEIT nickname or profile URL.",
    "Введи ник или ссылку на профиль FACEIT.",
    "Введи нік або посилання на профіль FACEIT.",
  ],
  notFound: [
    "Profile not found. Check the nickname.",
    "Профиль не найден. Проверь ник.",
    "Профіль не знайдено. Перевір нік.",
  ],
  noGame: [
    "This profile has no CS2 account.",
    "В профиле нет CS2.",
    "У профілі немає CS2.",
  ],
  setup: [
    "The server needs a FACEIT key. See the README.",
    "На сервере не настроен ключ FACEIT. См. README.",
    "На сервері не налаштовано ключ FACEIT. Див. README.",
  ],
  denied: [
    "FACEIT declined the server request.",
    "FACEIT отклонил запрос сервера.",
    "FACEIT відхилив запит сервера.",
  ],
  limit: [
    "Too many requests. Try again in a minute.",
    "Слишком много запросов. Попробуй через минуту.",
    "Забагато запитів. Спробуй за хвилину.",
  ],
  unavailable: [
    "Could not reach FACEIT. Please retry.",
    "Не удалось связаться с FACEIT. Попробуй ещё раз.",
    "Не вдалося зв’язатися з FACEIT. Спробуй ще раз.",
  ],
  missing: [
    "Scoreboard unavailable.",
    "Таблица матча недоступна.",
    "Таблиця матчу недоступна.",
  ],
  all: ["All", "Все", "Усі"],
  wins: ["Wins", "Победы", "Перемоги"],
  losses: ["Losses", "Поражения", "Поразки"],
  win: ["Win", "Победа", "Перемога"],
  loss: ["Loss", "Поражение", "Поразка"],
  allMaps: ["All maps", "Все карты", "Усі мапи"],
  map: ["Map", "Карта", "Мапа"],
  series: ["Series", "Серия", "Серія"],
  result: ["Result", "Результат", "Результат"],
  score: ["Score", "Счёт", "Рахунок"],
  date: ["Date", "Дата", "Дата"],
  level: ["Level", "Уровень", "Рівень"],
  shown: ["Shown", "Показано", "Показано"],
  loaded: ["Loaded", "Загружено", "Завантажено"],
  sample: ["Full stats", "Полная статистика", "Повна статистика"],
  rate: ["Win rate", "Винрейт", "Перемоги, %"],
  more: ["Load more matches", "Загрузить ещё матчи", "Завантажити ще матчі"],
  empty: [
    "No matches in this selection.",
    "В этой выборке матчей нет.",
    "У цій вибірці матчів немає.",
  ],
  reset: ["Clear filters", "Сбросить фильтры", "Скинути фільтри"],
  partial: [
    "Some games have incomplete stats. Missing values are excluded.",
    "Для части игр нет полной статистики. Пропуски исключены из расчётов.",
    "Для частини ігор бракує статистики. Пропуски виключено з розрахунків.",
  ],
  select: ["Compare", "Сравнить", "Порівняти"],
  swap: ["Swap games", "Поменять местами", "Поміняти місцями"],
  pair: [
    "Select a win and a loss on the same map.",
    "Выбери победу и поражение на одной карте.",
    "Вибери перемогу та поразку на одній мапі.",
  ],
  noPair: [
    "We need a win and a loss on one map. Load more matches to find a pair.",
    "Нужны победа и поражение на одной карте. Загрузи ещё игры для подбора пары.",
    "Потрібні перемога й поразка на одній мапі. Завантаж ще ігри для добору пари.",
  ],
  small: ["Small sample", "Мало игр", "Мало ігор"],
  insight: ["Review focus", "Что проверить", "Що перевірити"],
  focus: [
    "Compare the two games with the closest scores. Check whether your damage and opening duels changed together. Two games alone cannot explain a loss.",
    "Сравни игры с близким счётом. Проверь, как изменились урон и первые дуэли. Двух матчей мало, чтобы установить причину поражения.",
    "Порівняй ігри з близьким рахунком. Перевір, як змінилися шкода та перші дуелі. Двох матчів замало, щоб визначити причину поразки.",
  ],
  low: [
    "Lowest win rate among maps with at least five results. Inspect a win and a loss here first.",
    "Самый низкий винрейт среди карт с пятью и более результатами. Начни со сравнения двух игр на этой карте.",
    "Найнижчий відсоток перемог серед мап із п’ятьма чи більше результатами. Спочатку порівняй дві гри на цій мапі.",
  ],
  data: ["Match stats", "Статистика матча", "Статистика матчу"],
  room: ["Open on FACEIT", "Открыть на FACEIT", "Відкрити у FACEIT"],
  team: ["Team", "Команда", "Команда"],
  mine: ["Your team", "Твоя команда", "Твоя команда"],
  enemy: ["Opponents", "Соперники", "Суперники"],
  player: ["Player", "Игрок", "Гравець"],
  entry: [
    "Opening duels won",
    "Выиграно первых дуэлей",
    "Виграно перших дуелей",
  ],
  utility: ["Utility damage", "Урон гранатами", "Шкода від гранат"],
  flashed: ["Enemies flashed", "Ослеплено соперников", "Засліплено суперників"],
  details: [
    "Compare opening duels and utility",
    "Сравнить первые дуэли и гранаты",
    "Порівняти перші дуелі та гранати",
  ],
  replay: [
    "Open a finished match in the configured local profile to select your own CS2 demo. Automatic downloads are paused.",
    "В локальном профиле открой завершённый матч и выбери свою демку CS2. Автоматическая загрузка приостановлена.",
    "У локальному профілі відкрий завершений матч і вибери свій запис CS2. Автоматичне завантаження призупинено.",
  ],
  importDemo: ["Open demo", "Открыть демку", "Відкрити запис"],
  film: ["2D replay", "2D-повтор", "2D-повтор"],
  heat: ["Heatmap", "Тепловая карта", "Теплова мапа"],
  scopeLocal: [
    "On this device only",
    "Только на этом устройстве",
    "Лише на цьому пристрої",
  ],
  removeReplay: ["Clear replay", "Убрать повтор", "Видалити повтор"],
  cancel: ["Cancel", "Отмена", "Скасувати"],
  reading: ["Reading demo", "Читаю демку", "Читаю запис"],
  format: [
    "Choose a CS2 demo (.dem, .zst, .gz or .zip).",
    "Нужна демка CS2 (.dem, .zst, .gz или .zip).",
    "Потрібен запис CS2 (.dem, .zst, .gz або .zip).",
  ],
  broken: [
    "Could not read this demo. Check the download or select the original .dem.",
    "Не удалось прочитать демку. Проверь загрузку или выбери исходный .dem.",
    "Не вдалося прочитати запис. Перевір завантаження або вибери оригінальний .dem.",
  ],
  zip: [
    "Use a ZIP with one unencrypted .dem, or extract it first.",
    "Выбери ZIP с одной .dem без пароля или распакуй архив.",
    "Вибери ZIP з одним .dem без пароля або розпакуй архів.",
  ],
  large: [
    "File exceeds local limits. Use a demo under 512 MiB unpacked.",
    "Файл превышает лимиты. Нужна демка до 512 МиБ после распаковки.",
    "Файл перевищує обмеження. Потрібен запис до 512 МіБ після розпакування.",
  ],
  mismatch: [
    "The map, roster or score does not match this game.",
    "Карта, состав или счёт не совпадают с выбранной игрой.",
    "Мапа, склад або рахунок не збігаються з вибраною грою.",
  ],
  play: ["Play", "Начать", "Почати"],
  pause: ["Pause", "Пауза", "Пауза"],
  seek: ["Timeline", "Перемотка", "Перемотування"],
  speed: ["Speed", "Скорость", "Швидкість"],
  oneRound: ["Round", "Раунд", "Раунд"],
  trace: [
    "Recorded paths · floors combined",
    "Схема движения · этажи совмещены",
    "Схема руху · поверхи суміщено",
  ],
  presence: ["Time spent", "Время в зоне", "Час у зоні"],
  kills: ["Kill positions", "Позиции при убийстве", "Позиції під час убивства"],
  deaths: ["Deaths", "Места смертей", "Місця смертей"],
  side: ["Your side", "Твоя сторона", "Твій бік"],
  layer: ["Layer", "Слой", "Шар"],
  firstSeconds: ["First", "Первые", "Перші"],
  period: ["Time window", "Отрезок раунда", "Відрізок раунду"],
  both: ["Both teams", "Обе команды", "Обидві команди"],
  wholeround: ["Whole round", "Весь раунд", "Увесь раунд"],
  whole: ["All players", "Все игроки", "Усі гравці"],
  meOnly: ["Only me", "Только я", "Лише я"],
  noEvents: [
    "No events for this selection",
    "Нет событий для этой выборки",
    "Немає подій для цієї вибірки",
  ],
  overlay: [
    "Average per round · brighter means more",
    "В среднем за раунд · ярче означает больше",
    "У середньому за раунд · яскравіше означає більше",
  ],
  heatPair: [
    "Open each score and select its demo to compare paths. The last two replays stay in memory until you leave the profile.",
    "Открой каждый счёт и выбери демку для сравнения. Два последних повтора хранятся в памяти до выхода из профиля.",
    "Відкрий кожен рахунок і вибери запис для порівняння. Два останні повтори зберігаються в пам’яті до виходу з профілю.",
  ],
  duels: ["Eliminations", "Убийства", "Убивства"],
  parseTime: [
    "Time limit reached. Try a shorter recording.",
    "Время обработки истекло. Попробуй более короткую запись.",
    "Час обробки минув. Спробуй коротший запис.",
  ],
  metrics: [
    "How metrics work",
    "Как считаем показатели",
    "Як рахуємо показники",
  ],
  formulas: [
    "K/D — kills per death. KDA — kills and assists per death. AVG — average kills per map. ADR — damage per round, weighted by rounds. HS — headshot percentage. Ratios with zero deaths are undefined. Map comparisons exclude series and missing maps.",
    "K/D — убийства на смерть. KDA — убийства и ассисты на смерть. AVG — среднее число убийств на карту. ADR — средний урон за раунд с учётом числа раундов. HS — процент убийств в голову. При нуле смертей коэффициент не определён. Серии и игры без названия карты не участвуют в сравнении.",
    "K/D — убивства на смерть. KDA — убивства й допомоги на смерть. AVG — середня кількість убивств на мапу. ADR — середня шкода за раунд з урахуванням кількості раундів. HS — відсоток убивств у голову. Якщо смертей немає, коефіцієнт не визначений. Серії та ігри без назви мапи не входять до порівняння.",
  ],
} as const;
export type Key = keyof typeof copy;
export type T = (key: Key) => string;
export const translate =
  (l: Locale): T =>
  (key) =>
    copy[key][l === "ru" ? 1 : l === "uk" ? 2 : 0];
export function message(e: unknown): Key {
  const value = e instanceof Error ? e.message : "";
  return [
    "notFound",
    "invalid",
    "setup",
    "unavailable",
    "denied",
    "noGame",
    "limit",
    "missing",
  ].includes(value)
    ? (value as Key)
    : "unavailable";
}
