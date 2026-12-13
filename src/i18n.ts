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
  flow: ["Direction", "Направление", "Напрямок"],
  flowHelp: [
    "Arrows show the dominant movement in areas visited in at least two rounds. Opposing flows can cancel out.",
    "Стрелки показывают преобладающее направление в зонах с движением минимум в двух раундах. Встречные потоки могут компенсировать друг друга.",
    "Стрілки показують переважний напрямок у зонах з рухом щонайменше у двох раундах. Зустрічні потоки можуть компенсувати один одного.",
  ],
  contact: ["First contact", "Первый контакт", "Перший контакт"],
  contactNote: [
    "Each round shows the two players involved in the first damage between teams, including utility. Switch teams to see each position. It does not measure first sight.",
    "Первый урон между командами за раунд, включая урон от гранат. Переключай команды, чтобы увидеть позиции обоих игроков. Увидеть друг друга они могли раньше.",
    "Перша шкода між командами за раунд, зокрема від гранат. Перемикай команди, щоб побачити позиції обох гравців. Побачити одне одного вони могли раніше.",
  ],
  frequent: ["Top areas", "Частые зоны", "Найчастіші зони"],
  enemyFirst: [
    "Opponents dealt damage first",
    "Соперники нанесли урон первыми",
    "Суперники першими завдали шкоди",
  ],
  floorHelp: [
    "Only the selected floor is shown. Time starts after freeze time.",
    "Только выбранный этаж. Время отсчитывается с конца закупки.",
    "Лише вибраний поверх. Час відраховується від кінця закупівлі.",
  ],
  otherFloor: [
    "All live players are on the other floor",
    "Все живые игроки на другом этаже",
    "Усі живі гравці на іншому поверсі",
  ],
  floor: ["Floor", "Этаж", "Поверх"],
  upper: ["Upper", "Верхний", "Верхній"],
  downstairs: ["Lower", "Нижний", "Нижній"],
  localRadar: ["Local radar", "Локальный радар", "Локальний радар"],
  radarFile: ["Add radar", "Добавить радар", "Додати радар"],
  radarFormat: [
    "Square uncropped PNG or WebP, 512–4096 px, up to 10 MB",
    "Квадратный PNG или WebP без обрезки, 512–4096 пикселей, до 10 МБ",
    "Квадратний PNG або WebP без обрізки, 512–4096 пікселів, до 10 МБ",
  ],
  compareHeat: [
    "Compare heatmaps",
    "Сравнить тепловые карты",
    "Порівняти теплові мапи",
  ],
  pairGuide: [
    "Select one win and one loss above. Open a demo for each. Both heatmaps appear here automatically.",
    "Выбери выше победу и поражение на одной карте. Открой обе демки. Тепловые карты появятся здесь автоматически.",
    "Вибери вище перемогу й поразку на одній мапі. Відкрий обидва записи. Теплові мапи з’являться тут автоматично.",
  ],
  fileReady: ["Demo ready", "Запись готова", "Запис готовий"],
  notOwn: [
    "Owner access required",
    "Только для владельца записи",
    "Лише для власника запису",
  ],
  smallSample: [
    "Fewer than 10 rounds on one or both sides of the comparison. Review the marked moments before drawing conclusions.",
    "В одной из выборок меньше 10 раундов. Проверь отмеченные эпизоды, прежде чем делать выводы.",
    "В одній із вибірок менше 10 раундів. Переглянь позначені епізоди, перш ніж робити висновки.",
  ],
  ratingHelp: [
    "FACEIT Rating is independent of Elo. Missing values stay blank. The profile score covers the last 30 games and stays fixed when filtering.",
    "FACEIT Rating и Elo считаются отдельно. Прочерк означает, что оценки нет. Рейтинг профиля охватывает 30 последних игр и не меняется при фильтрации.",
    "FACEIT Rating та Elo рахують окремо. Прочерк означає, що оцінка відсутня. Рейтинг профілю охоплює 30 останніх ігор і не змінюється під час фільтрації.",
  ],
  checked: ["Profile snapshot", "Снимок профиля", "Знімок профілю"],
  last30: ["Last 30", "Последние 30", "Останні 30"],
  profileScore: [
    "View rating on FACEIT",
    "Рейтинг на FACEIT",
    "Рейтинг на FACEIT",
  ],
  full: ["Fullscreen", "На весь экран", "На весь екран"],
  exitFull: [
    "Exit fullscreen",
    "Выйти из полноэкранного режима",
    "Вийти з повноекранного режиму",
  ],
  zoom: ["Zoom", "Масштаб", "Масштаб"],
  timeline: ["Round events", "События раунда", "Події раунду"],
  feed: ["Kill feed", "Лента убийств", "Стрічка вбивств"],
  follow: [
    "Select a player to follow",
    "Выбери игрока для наблюдения",
    "Вибери гравця для спостереження",
  ],
  guide: ["Replay guide", "Как читать повтор", "Як читати повтор"],
  guideBody: [
    "Space to play or pause, ← / → to seek 5 seconds. Use , and . to step by 1/16 s. Choose a player and zoom to follow them. Short streaks indicate recorded shot directions. A bright line marks a damage event. Times on smoke and fire appear only when an end was recorded. Smoke uses an estimated footprint when available. Effect boundaries are illustrative. Nuke has a floor selector.",
    "Пробел — пауза и запуск. Стрелки ← / → — перемотка на 5 секунд. Клавиши , и . двигают время на 1/16 с. Выбери игрока и увеличь масштаб для слежения. Короткие штрихи показывают направление выстрела, яркая линия — зарегистрированный урон. Таймер дыма и огня появляется, если записан конец эффекта. Для дыма по возможности показана оценка формы облака. Контуры эффектов условные. У Nuke можно менять этаж.",
    "Пробіл — пауза й відтворення. Стрілки ← / → — перемотування на 5 секунд. Клавіші , і . змінюють час на 1/16 с. Вибери гравця та збільш масштаб для стеження. Короткі штрихи показують напрямок пострілу, яскрава лінія — зафіксовану шкоду. Таймер диму й вогню з’являється, якщо записано кінець ефекту. Для диму за можливості показано оцінку форми хмари. Контури ефектів умовні. На Nuke можна змінювати поверх.",
  ],
  cool: ["Low", "Реже", "Рідше"],
  hot: ["High", "Чаще", "Частіше"],
  perTime: [
    "Player-seconds per round",
    "Секунды игроков за раунд",
    "Секунди гравців за раунд",
  ],
  eventUnits: ["Events per round", "События за раунд", "Події за раунд"],
  firstVisit: [
    "Median first visit",
    "Медиана первого входа",
    "Медіана першого входу",
  ],
  firstEvent: [
    "Median first event",
    "Медиана первого события",
    "Медіана першої події",
  ],
  zone: ["Map area", "Зона карты", "Зона мапи"],
  chooseZone: [
    "Select a zone on the map to review the rounds.",
    "Нажми на зону карты, чтобы увидеть раунды.",
    "Натисни зону мапи, щоб переглянути раунди.",
  ],
  deltaZone: [
    "Largest difference in share of rounds",
    "Наибольшая разница по доле раундов",
    "Найбільша різниця за часткою раундів",
  ],
  reviewZone: ["Review rounds", "Разбор раундов", "Розбір раундів"],
  ready: ["Replay ready", "Повтор готов", "Повтор готовий"],
  roundMark: ["Go to round", "Перейти к раунду", "Перейти до раунду"],
  layersHelp: [
    "Floors overlap. Times start after freeze time.",
    "Этажи совмещены. Отсчёт с конца закупки.",
    "Поверхи суміщені. Відлік від кінця закупівлі.",
  ],
  calibration: ["Schematic", "Схема", "Схема"],
  approx: [
    "Observed area · approximate",
    "Зоны из демки · приближённо",
    "Зони з демки · приблизно",
  ],
  resetRadar: ["Reset radar", "Сбросить радар", "Скинути радар"],
  manualGuide: [
    "For local review, the snapshot is checked against the IDs of all 30 games and expires after 24 hours. It is not an automatic feed.",
    "Локальный снимок сверяется по ID всех 30 игр и действует 24 часа. Автоматического обновления оценок пока нет.",
    "Локальний знімок звіряється за ID усіх 30 ігор і діє 24 години. Автоматичного оновлення оцінок поки немає.",
  ],
  pp: ["pp", "п. п.", "в. п."],
  prevRound: ["Previous round", "Предыдущий раунд", "Попередній раунд"],
  nextRound: ["Next round", "Следующий раунд", "Наступний раунд"],
  active: ["Alive", "В живых", "Живі"],
  now: ["Now", "Сейчас", "Зараз"],
  rival: ["Choose opponent", "Выбери соперника", "Вибери суперника"],
  allRounds: ["All rounds", "Все раунды", "Усі раунди"],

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
    "Select a win and a loss on the same map. Open both demos in Compare to see heatmaps side by side. Select a zone and jump to the first visit in each round.",
    "Выбери победу и поражение на одной карте. Открой обе демки во вкладке «Сравнение», чтобы увидеть тепловые карты рядом. Выбери зону и нажми на раунд для просмотра.",
    "Вибери перемогу й поразку на одній мапі. Відкрий обидва записи у вкладці «Порівняння», щоб побачити теплові мапи поряд. Вибери зону й натисни на раунд для перегляду.",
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
  motionOn: [
    "Animate artwork",
    "Включить анимацию фона",
    "Увімкнути анімацію тла",
  ],
  motionOff: [
    "Pause artwork",
    "Приостановить анимацию фона",
    "Призупинити анімацію тла",
  ],
  pause: ["Pause", "Пауза", "Пауза"],
  seek: ["Timeline", "Перемотка", "Перемотування"],
  speed: ["Speed", "Скорость", "Швидкість"],
  oneRound: ["Round", "Раунд", "Раунд"],
  presence: ["Time spent", "Время в зоне", "Час у зоні"],
  kills: ["Kill positions", "Позиции при убийстве", "Позиції під час убивства"],
  deaths: ["Deaths", "Места смертей", "Місця смертей"],
  side: ["Side", "Сторона", "Сторона"],
  ourSide: ["Your side", "Твоя сторона", "Твій бік"],
  accessAreas: ["Rounds in area", "Раунды в зоне", "Раунди в зоні"],
  wonByTeam: [
    "Wins by selected team",
    "Победы выбранной команды",
    "Перемоги обраної команди",
  ],
  fromZone: [
    "Filter by arrival route",
    "Раунды по маршруту входа",
    "Раунди за маршрутом входу",
  ],
  routeHint: [
    "Each area counts once per round. Routes use the first entrant’s previous area (≥0.4 s). Wins refer to the selected team.",
    "Раунд учитывается один раз в каждой зоне. Маршрут — предыдущая зона первого вошедшего игрока (от 0,4 с). Победы указаны для выбранной команды.",
    "Раунд враховано один раз у кожній зоні. Маршрут — попередня зона першого гравця, що увійшов (від 0,4 с). Перемоги вказано для обраної команди.",
  ],
  bothHint: [
    "Both teams combined. Side and round results refer to your team.",
    "Обе команды вместе. Сторона и результат раунда указаны для твоей команды.",
    "Обидві команди разом. Сторону й результат раунду вказано для твоєї команди.",
  ],
  buy: ["Economy", "Экономика", "Економіка"],
  afterFreeze: ["At freeze end", "На конец закупки", "На кінець закупівлі"],
  cashLeft: ["Cash", "Остаток", "Залишок"],
  spentMoney: ["Spent", "Потрачено", "Витрачено"],
  gear: ["Gear value", "Снаряжение", "Спорядження"],
  lostBonus: ["Next loss ≈", "При поражении ≈", "За поразки ≈"],
  buyHelp: [
    "Estimated standard loss bonus per player. Equipment includes saved and dropped items held at freeze end.",
    "Луз-бонус на игрока рассчитан по стандартной шкале. Снаряжение включает сохранённые и полученные предметы на конец закупки.",
    "Луз-бонус на гравця за стандартною шкалою. Спорядження включає збережені й отримані предмети на кінець закупівлі.",
  ],
  armorValue: ["Armor", "Броня", "Броня"],
  utilKey: [
    "SM smoke · FB flash · HE grenade · MO / IN fire · DC decoy · H helmet · KIT defuse kit",
    "SM дым · FB флеш · HE осколочная · MO / IN огонь · DC ложная · H шлем · KIT набор сапёра",
    "SM дим · FB світлова · HE осколкова · MO / IN вогонь · DC хибна · H шолом · KIT набір сапера",
  ],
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
