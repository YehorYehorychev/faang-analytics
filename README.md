<p align="center">
  <img src="brand/FAANG_F.svg" width="132" height="132" alt="FAANG">
</p>

<h1 align="center">FAANG Analytics</h1>

<p align="center">
  <img alt="v0.1.2" src="https://img.shields.io/badge/prototype-v0.1.2-e42b30?style=flat-square&amp;labelColor=181b22">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-245848?style=flat-square&amp;labelColor=181b22"></a>
  <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-325c39?style=flat-square&amp;labelColor=181b22">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-20556a?style=flat-square&amp;labelColor=181b22">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-29588c?style=flat-square&amp;labelColor=181b22">
  <img alt="CS2 • 2D" src="https://img.shields.io/badge/CS2-2D%20replay-bb282e?style=flat-square&amp;labelColor=181b22">
</p>

<p align="center">
  <strong>Compare how both teams moved in the matches you won and lost.</strong>
</p>

<p align="center">
  English · <a href="README.ru.md" lang="ru">Русский</a> · <a href="README.uk.md" lang="uk">Українська</a>
</p>

> **v0.1.2** · Open a match, choose a demo and review it in your browser. The invitation pilot and the local app both support manual import. Automatic downloads are on hold.

| Question | Where to look |
| --- | --- |
| Who won the opening duels? | **Match → Duels & utility** shows attempts, wins and team totals, including 1v1 and 1v2 clutches. |
| Where did the first fight happen? | **Heatmap → First contact** links a map location to the original round. |
| What changed between a win and a loss? | **Compare** the same map, side and time window. Switch between both teams and check the round counts. |

## Run locally

Use Node.js 24 and an authorised [FACEIT Data API](https://docs.faceit.com/api/data/) server key. Copy `.env.example` to `.env.local`. Set `FACEIT_API_KEY`. Keep this file private.

```sh
npm ci
npm run dev
```

Open the loopback address printed by Vite. Use `npm run check` for unit tests and a production build. Run the commands below for browser checks. Live cases are opt-in via `FAANG_TEST_PROFILE` and an optional `FAANG_TEST_DEMO` path to an original FACEIT download from the first page of history. For the comparison test set `FAANG_TEST_DEMO` to the loss and `FAANG_TEST_WIN` to the win on the same map.

```sh
npx playwright install
npm run test:e2e
```

## Review a match

1. Paste a FACEIT profile link or enter a nickname. Filter by map and result. The history includes all lineups. Open a completed match for the scoreboard.
2. In the match, choose **Demo on FACEIT** to open that match in a new tab. Select **Watch Demo** there, then drop your file into the original tab or choose **Open file**. The first version requires a single map, ten matched players and the same final score. It checks the recording against the scoreboard, without authenticating you on FACEIT.
3. Pick a round, scrub the timeline or select a player. Pick an opponent to see eliminations between them across rounds. Feed and zone links start two seconds before the event. Select a single player on the heatmap to see the total number of affected rounds and jump back five seconds before each event.
4. Choose **Compare** from the player or the profile. Select a win and a loss on the same map and open both recordings in the heatmap section. Filter by team, side, player, event and time window. Select a zone to jump to the first matching moment in any round.

<details>
<summary><strong>Replay controls, heatmap methodology and radar setup</strong></summary>

**Economy** pauses playback and shows each side’s cash after buying, spending, equipment, armor and utility at freeze end. The next loss bonus is a per-player estimate from the demo counter and the standard schedule. Live inventory and cash in the roster follow playback. Use comma or period to step by 1/16 s.

**Routes** follow the selected team's side and round result. In the combined view the side and result refer to your team. Select an area, then a route to see only those rounds. We use the first entrant’s previous named area held for at least 0.4 s. A round may include multiple areas. Visits without a clear approach stay in the total.

**Direction** is optional on the presence heatmap. The arrows indicate net movement within a cell across at least two rounds. Opposing directions can cancel each other out. Compare T and CT separately.

**First contact** marks the first opposing health damage in a round, including utility. Switch between your team and the opponents to see each participant’s position. The three most frequent zones are ranked separately per match. Click a round to follow the pair. This cannot establish line of sight or the cause of a loss.

Heatmaps share a blue-to-red scale for player-seconds or events per eligible round. The percentage for a zone counts each round once. First visits use the recorded place name. The comparison ranks zones by the absolute difference in those percentages. Check the sample size and the map revision before interpreting the difference.

Positions are sampled up to 16 times per second with interpolation. Streaks show direction. Damage and blindness are separate recorded events. Effect boundaries are illustrative. The [community minimaps by setpos.gg](https://github.com/setposgg/cs2-minimaps) use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and simplify cover. See [credits](public/maps/NOTICE.txt).

**Terrain** uses a fixed [Awpy survey](docs/TERRAIN.md) for 13 maps. Lighter bands indicate higher ground. Hatching indicates vertical overlap. Switch floors on Nuke, Train and Vertigo. Letters use recorded site centers when available. Shading covers the whole named area. Click an overlap again to cycle through zones. Double-click to zoom. Drag the enlarged map when no player is selected. Smoke uses one estimated density sample when available.

**Crowded rounds** · Press `N` or toggle **Names** to switch to numbered player markers. Numbers 1–10 match the team lists. Your browser remembers this choice. The inventory shows a separate icon for each supported item and keeps the text label for unknown equipment.

**Radar** loads matching square PNGs from `local/radars/` in the development server. Keep the original filenames such as `de_mirage.png`, `de_nuke.png` and `de_nuke_lower.png`. The local directory stays out of Git and production builds. Replay and heatmaps use the same projection and selected floor. **Terrain** remains optional. If a PNG is missing, the viewer uses a diagram or terrain and links to the reference.

**+** selects an uncropped square PNG or WebP for this tab. For a batch, include the current map and floor. Reset removes the override. A reload clears tab imports.

**Reading the replay.** Your team uses circles and opponents use squares throughout both halves. A white ring and the “You” label identify your player. A check marks a win and a cross marks a loss. With no player selected, zoom in and focus the radar with Tab or Shift+Tab to pan with the arrow keys. **High contrast** under the heatmap makes more frequent areas brighter on both maps. It starts enabled if the browser reports increased contrast or forced colors.

In the kill feed, the latest row has a time marker. Your kills and deaths have text badges. Player cards show the primary or sidearm, current selection, remaining utility, armor, kit and C4 from the replay. A short colored trail follows each throw. Smoke and fire show the remaining seconds when the demo includes an end time.

The **Heatmap → Deaths → Opening deaths** shows the first recorded death in a round, excluding ambiguous ties, unknown participants and deaths outside opposing teams. Open the row below the map to see how quickly a teammate eliminated the same opponent (up to 5 s) and whether the team that lost a player first won the round. The time range applies to the death. The response can fall outside that range. Pick an episode to start 5 s earlier. The kill feed shows the players alive on both teams before and after the latest event where the replay has enough data. Your team is on the left.

</details>

## Rating and Round Swing

A dash means the source omitted the value. The Data API may omit both scores. A positive Swing can appear in a loss. Read the [Rating FAQ](https://support.faceit.com/hc/en-us/articles/26530513602716-FACEIT-Rating-FAQ) and [Round Swing explanation](https://support.faceit.com/hc/en-us/articles/27123235446428-FACEIT-Season-8-Understanding-Round-Swing) for context.

Each lookup uses the requested FACEIT player ID. Reload or change the profile to fetch new results. If the API omits ratings or Swing, the tables show **K/R** (kills per round) and **K−D** (net kills) under their own headings. The **Rating · Swing** link opens the corresponding FACEIT profile or scoreboard. No saved account values or manual scores are used.

## Invite-only test

Enter a profile, then the invitation code. Choose **Open file** on a finished 5v5 match or select a game on each side of **Compare**. Only open recordings you have permission to review. FAANG checks the selected profile against the roster. The shared code does not verify the identity of the visitor.

Set the server secrets `FACEIT_API_KEY` and `FAANG_INVITE_SHA256` (lowercase hex SHA-256 of a random code) for each Netlify deployment. The function refuses unconfigured requests. Keep the code and keys out of Git and logs.

## File handling and limits

Select a CS2 `.dem`, a single Zstandard frame (`.dem.zst`), gzip (`.dem.gz`) or a standard ZIP containing one unencrypted demo (stored or Deflate). Detection uses the bytes. No nested archives, disk images or older CS:GO replays. Maximum 512 MiB compressed and expanded, 64 MiB Zstandard window, three minutes per import.

A dedicated browser worker parses the selected file with [cs2parser](https://www.npmjs.com/package/cs2parser/v/3.1.1) (MPL-2.0). The app keeps up to two parsed games in memory until you leave the profile. No replay uploads, chat or voice in the viewer. Profile and match requests use a server-side adapter. Keep the dev server local.

[FACEIT download instructions](https://support.faceit.com/hc/en-us/articles/10622392832412-How-to-download-and-watch-a-CS2-demo) · [Downloads API](https://docs.faceit.com/getting-started/Guides/download-api/) · [Interface glossary](docs/INTERFACE.md)

[FACEIT integration guide](docs/faceit/README.md) · [HTTP reference](docs/faceit/HTTP.md)

## Participate

Read the [roadmap](ROADMAP.md) and [contribution guide](CONTRIBUTING.md) before opening an issue. For security concerns, use [private reporting](SECURITY.md). Never attach a real demo, player profile, signed URL or access token to a public issue.

## License and attribution

Project software and accompanying documentation are licensed under [MIT](LICENSE). The [FAANG brand assets](brand/README.md), third-party data, game assets and trademarks are excluded.

FAANG Analytics is an independent community project. FACEIT and Counter-Strike belong to their respective owners. No partnership or endorsement is implied.
