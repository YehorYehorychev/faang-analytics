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

> **Local prototype** · Real FACEIT CS2 history, scoreboards, 2D replays and heatmaps in English, Russian and Ukrainian. No hosted service or extension. Automatic downloads are on hold.

## Review a match

1. Paste a FACEIT profile link or enter a nickname. Filter by map and result. The history includes all lineups. Open a completed match for the scoreboard.
2. On the configured local profile, choose **Open demo** and select your own recording. The first version requires a single map, ten matched players and the same final score. It checks the recording against the scoreboard, without authenticating you on FACEIT.
3. Pick a round, scrub the timeline or select a player. Pick an opponent to see eliminations between them across rounds. An event opens two seconds before it happened.
4. In **Heatmap**, filter by your side, team, player, time window or event. In **Compare**, choose a win and a loss on the same map and open both scores to load their recordings. The two views share a scale.

The map traces recorded movement at 8 samples per second. Unvisited areas have no geometry. Floors are combined. Purple indicates overlapping activity across the selected rounds, possibly at different times. Check individual events before concluding that players met. Comparisons assume the same map revision.

## Run locally

Use Node.js 24 and an authorised [FACEIT Data API](https://docs.faceit.com/api/data/) server key. Copy `.env.example` to `.env.local`. Set `FACEIT_API_KEY` and, for replay testing, `FAANG_OWNER_ID` to your FACEIT player UUID. Keep this file private.

```sh
npm ci
npm run dev
```

Open the loopback address printed by Vite. Use `npm run check` for unit tests and a production build. Run the commands below for browser checks. Live cases are opt-in via `FAANG_TEST_PROFILE` and an optional `FAANG_TEST_DEMO` path to an original FACEIT download from the first page of history.

```sh
npx playwright install
npm run test:e2e
```

## File handling and limits

Select a CS2 `.dem`, a single Zstandard frame (`.dem.zst`), gzip (`.dem.gz`) or a standard ZIP containing one unencrypted demo (stored or Deflate). Detection uses the bytes. No nested archives, disk images or older CS:GO replays. Maximum 512 MiB compressed and expanded, 64 MiB Zstandard window, three minutes per import.

A dedicated browser worker parses the selected file with [cs2parser](https://www.npmjs.com/package/cs2parser/v/3.1.1) (MPL-2.0). The app keeps up to two parsed games in memory until you leave the profile. No replay uploads, chat or voice in the viewer. Profile and match requests use a server-side adapter. Keep the dev server local. The owner setting is for testing only. Hosted playback requires verified sign-in and authorisation.

[FACEIT download instructions](https://support.faceit.com/hc/en-us/articles/10622392832412-How-to-download-and-watch-a-CS2-demo) · [Downloads API](https://docs.faceit.com/getting-started/Guides/download-api/) · [Interface glossary](docs/INTERFACE.md)

[FACEIT integration guide](docs/faceit/README.md) · [HTTP reference](docs/faceit/HTTP.md)

## Participate

Read the [roadmap](ROADMAP.md) and [contribution guide](CONTRIBUTING.md) before opening an issue. For security concerns, use [private reporting](SECURITY.md). Never attach a real demo, player profile, signed URL or access token to a public issue.

## License and attribution

Project software and accompanying documentation are licensed under [MIT](LICENSE). The [FAANG brand assets](brand/README.md), third-party data, game assets and trademarks are excluded.

FAANG Analytics is an independent community project. FACEIT and Counter-Strike belong to their respective owners. No partnership or endorsement is implied.
