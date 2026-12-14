# Roadmap

[English overview](README.md) · [Русский](docs/ru/ROADMAP.md) · [Українська](docs/uk/ROADMAP.md)

The invitation pilot includes lobby forecasts, map veto comparisons, tactics boards, player routes, utility impact, heatmaps, coach bookmarks and synced 2D replays. Verified sign-in for automatic retrieval, map calibration and wider device testing remain open.

| Milestone | Ready when |
| --- | --- |
| 1 · Data access and history | A permitted profile lookup shows real recent games across maps and lineups, with pagination, results, scoreboards and clear missing-data states in English, Russian and Ukrainian. |
| 2 · Participant access | FACEIT sign-in returns to the selected match. Participation is verified for each automatic download. Authorised direct browser reads have been validated with a real completed match. |
| 3 · 2D replay | A user can seek to a round, follow any participant, inspect a pair of players and see the same events after a backward seek. |
| 4 · Team movement | The map separates team and side, supports all rounds or a time window, distinguishes routes from dwell time and verifies overlap against individual rounds. |
| 5 · Comparisons | A user can start with either result, select the same map, compare matched windows and open the source rounds. Group summaries disclose coverage and missing demos. |
| 6 · Community pilot | Users across skill levels can test on Windows and macOS, review on phones and report confusing or inaccurate findings. A companion button on FACEIT depends on approval. |

## Acceptance criteria

- Swapping the two matches reverses the direction of a difference while keeping the underlying counts intact.
- Players who visit the same area at different times do not register as meeting there.
- Missing demos do not hide games from the history. Unknown map versions and unverified data are labelled.
- Playback and layout are checked across screen sizes, keyboard navigation, all three languages and reduced motion.
- No credentials, match recordings, voice, chat or signed links enter the public repository.
- Switching the [interface language](docs/INTERFACE.md) preserves both matches, filters, zoom, playback time and selected players without reloading any demo.
