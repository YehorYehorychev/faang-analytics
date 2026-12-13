<p align="center">
  <img src="brand/FAANG_F.svg" width="132" height="132" alt="FAANG">
</p>

<h1 align="center">FAANG Analytics</h1>

<p align="center">
  <strong>Compare how both teams moved in the matches you won and lost.</strong>
</p>

<p align="center">
  English · <a href="README.ru.md" lang="ru">Русский</a> · <a href="README.uk.md" lang="uk">Українська</a>
</p>

> **Design stage.** This repository documents the proposed CS2 review experience. There is no runnable application, browser extension or hosted service yet. The FACEIT application is registered. Live data checks and demo approval are pending.

The website and extension are planned for **English, Russian and Ukrainian**. Switching languages will keep your filters, selected players and replay position. See the [interface glossary](docs/INTERFACE.md).

## From a match to a question

Suppose your team played the same map twice. One match was a win, the other a loss. You want to know where the two teams first met, how often that happened and what changed in the rounds you won.

FAANG Analytics is being designed around that question. Start with your match history, compare both sides on the same time scale, then open the rounds behind a difference on the map.

| Planned view | What you can investigate |
| --- | --- |
| Match history | Filter recent games by map and result. Keep every lineup and see which games have a replay. |
| 2D replay | Follow any participant, scrub through events, or review encounters between two players. |
| Team movement | Separate T and CT rounds. Explore time spent in each area, routes, arrivals, site entries and simultaneous presence. |
| Comparison | Put a win and a loss side by side, swap the order, or compare groups of matches using a shared scale. |
| Review | Open a matching round and a counterexample. Pick one change to evaluate in later games. |

## How to read a heatmap

Two teams can visit the same spot at different times. A bright area in both layers alone cannot tell you whether the teams met there. The planned comparison distinguishes visits, time spent and simultaneous presence within individual rounds. Each observation will link back to its underlying events and show how many matches were available.

## Architecture and access

One Netlify site will host the React and TypeScript interface, with Canvas 2D for playback and a browser worker for parsing. Netlify Functions will handle sign-in, credentials and participant checks. An optional Chrome extension will open the same web app from a FACEIT match room.

[Data API](https://docs.faceit.com/api/data/), [FACEIT Connect](https://docs.faceit.com/getting-started/authentication/oauth2/) and [Downloads API](https://docs.faceit.com/getting-started/Guides/download-api/) have distinct roles. The replay design depends on authorised downloads and support for direct browser access. The plan limits replays to participants in completed matches and excludes voice and chat.

[FACEIT integration guide](docs/faceit/README.md) · [HTTP reference](docs/faceit/HTTP.md)

## Participate

Read the [roadmap](ROADMAP.md) and [contribution guide](CONTRIBUTING.md) before opening an issue. For security concerns, use [private reporting](SECURITY.md). Never attach a real demo, player profile, signed URL or access token to a public issue.

## License and attribution

Project software and accompanying documentation are licensed under [MIT](LICENSE). The [FAANG brand assets](brand/README.md), third-party data, game assets and trademarks are excluded.

FAANG Analytics is an independent community project. FACEIT and Counter-Strike belong to their respective owners. No partnership or endorsement is implied.
