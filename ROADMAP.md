# Roadmap

[English overview](README.md) · [Обзор на русском](README.ru.md)

The milestones below are planned. Each has a concrete test for completion. The project currently contains documentation only.

| Milestone | Ready when |
| --- | --- |
| 1 · Data access and history | A permitted profile lookup shows real recent games across maps and lineups, with pagination, results, scoreboards and clear missing-data states in English and Russian. |
| 2 · Participant access | FACEIT sign-in returns to the selected match. Participation is verified for each requested replay. Authorised direct browser reads have been validated with a real completed match. |
| 3 · 2D replay | A user can seek to a round, follow any participant, inspect a pair of players and see the same events after a backward seek. |
| 4 · Team movement | The map separates team and side, supports all rounds or a time window, distinguishes routes from dwell time and verifies overlap against individual rounds. |
| 5 · Comparisons | A user can start with either result, select the same map, compare matched windows and open the source rounds. Group summaries disclose coverage and missing demos. |
| 6 · Community pilot | Users across skill levels can test on Windows and macOS, review on phones and report confusing or inaccurate findings. A companion button on FACEIT depends on approval. |

## Acceptance criteria

- Swapping the two matches reverses the direction of a difference while keeping the underlying counts intact.
- Players who visit the same area at different times do not register as meeting there.
- Missing demos do not hide games from the history. Unknown map versions and unverified data are labelled.
- Playback and layout are checked across screen sizes, keyboard navigation, both languages and reduced motion.
- No credentials, match recordings, voice, chat or signed links enter the public repository.

## План на русском

1. Получить доступ к данным и сверить историю реальных игр со счётом на FACEIT.
2. Подтвердить участие через официальный вход и проверить разрешённое чтение файла в браузере.
3. Выпустить 2D-повтор с перемоткой, слежением за игроком и просмотром встреч выбранной пары.
4. Разделить команды и стороны, добавить траектории, время в областях карты и совпадения по времени.
5. Сравнивать победы и поражения на одной карте в обоих направлениях с переходом к конкретным раундам.
6. Проверить интерфейс с игроками разных уровней на компьютерах и телефонах. После согласования добавить кнопку на FACEIT.

В каждой группе должны быть видны охват и пропуски. Перестановка карт меняет знак разницы, а разновременные посещения одной зоны не считаются встречей. На каждом этапе проверяются RU/EN, доступность, конфиденциальность и поведение при неполных данных.
