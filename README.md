<p align="center">
  <img src="brand/FAANG_F.svg" width="132" height="132" alt="FAANG">
</p>

<h1 align="center">FAANG Analytics</h1>

<p align="center">
  <img alt="v0.4.0" src="https://img.shields.io/badge/prototype-v0.4.0-e42b30?style=flat-square&amp;labelColor=181b22">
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

> **v0.4.0** · Scout a lobby before the veto, compare two replays and save key moments for team review. Import demo files manually in your browser.

| Question                               | Where to look                                                                                         |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Who won the opening duels?             | **Match → Duels** shows attempts, wins and team totals, including 1v1 and 1v2 clutches.     |
| Where did the first fight happen?      | **Heatmap → First contact** links a map location to the original round.                               |
| What changed between a win and a loss? | **Compare** the same map, side and time window. Switch between both teams and check the round counts. |

## Reading comparisons

In **Match forecast**, select a stat to rank each roster separately. The first row compares the two leaders. Green ▲ marks the higher value and red ▼ the lower one. Ties at the displayed precision, missing pairs and throw counts stay neutral. A form row with fewer than five matches for either player stays neutral too. Form averages and median ADR use at least four available player values. Partial comparisons show coverage and stay neutral, as do comparisons with short histories. AVG counts kills per match. KDA divides total kills plus assists by total deaths. Open **Why these odds?** to see how each factor shifts the forecast from 50% for the selected side.

In a match, switch between **Teams** and **Players**. Each player’s stats cover the whole match. Opening duels and clutches show wins, attempts and win rate. Enemy blinds per flash can exceed one. Under **Utility impact**, compare each team’s recorded events for the selected side and check the round counts before drawing conclusions.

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

1. Start with **Review a demo** on the home page. Enter a FACEIT nickname or profile link, choose **Find matches** and open a completed 5v5 match.
2. In the match, choose **Get demo on FACEIT** to open that match in a new tab. Select **Watch Demo** there, then drop your file into the original tab or choose **Open demo file**. The first version requires a single map, ten matched players and the same final score. It checks the recording against the scoreboard, without authenticating you on FACEIT.
3. Pick a round, scrub the timeline or select a player. Pick an opponent to see eliminations between them across rounds. Feed and zone links start two seconds before the event. Select a single player on the heatmap to see the total number of affected rounds and jump back five seconds before each event.
4. Choose **Compare** from the player or the profile. Select a win and a loss on the same map and open both recordings in the heatmap section. Filter by team, side, player, event and time window. Select a zone to jump to the first matching moment in any round.
5. Choose **Watch both replays** to sync two rounds from the same map. Select rounds and players independently. The shorter round holds its final frame while the other continues. The 5v4 and 4v5 counts use the same team sizes and timing as **Round conversion**. They include a numerical advantage caused by a team kill.
6. Press **D** to pause and draw. Move player markers, add arrows and mark utility. Undo with **Ctrl/Cmd + Z**. The clock follows the recording, including the planted C4 and defuse attempts when reported.
7. Open **Tactics board** from the home page to plan without a replay. Named plans are stored in this browser for this site and map. Clearing site data removes them.

On the tactics board or in replay drawing mode, focus the map and move the cursor with the arrow keys. Hold Shift for small steps. Enter places a marker or starts and ends a line. Delete removes the mark at the cursor.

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

**Reading the replay.** Players 1–5 are your team, 6–10 are opponents. CT circles are blue with cool white smoke and a solid rim. T circles are yellow with warm smoke and a dashed rim. Colors follow side swaps. A dashed flight path shows the thrower's side. Gray marks an unknown side. Select CT or T when placing smoke on a plan. A white ring and the “You” label identify your player. A check marks a win and a cross marks a loss. With no player selected, zoom in and focus the radar with Tab or Shift+Tab to pan with the arrow keys. **High contrast** under the heatmap makes more frequent areas brighter on both maps. It starts enabled if the browser reports increased contrast or forced colors.

In the kill feed, the latest row has a time marker. Your kills and deaths have text badges. Player cards show the primary or sidearm, current selection, remaining utility, armor, kit and C4 from the replay. A short colored trail follows each throw. Smoke and fire show the remaining seconds when the demo includes an end time.

The **Heatmap → Deaths → Opening deaths** shows the first recorded death in a round, excluding ambiguous ties, unknown participants and deaths outside opposing teams. Open the row below the map to see how quickly a teammate eliminated the same opponent (up to 5 s) and whether the team that lost a player first won the round. The time range applies to the death. The response can fall outside that range. Pick an episode to start 5 s earlier. The kill feed shows the players alive on both teams before and after the latest event where the replay has enough data. Your team is on the left.

</details>

## Last 30 matches

In the player profile, open **Last 30 matches** and select local demos with their original FACEIT filenames. The window covers the latest 30 distinct finished matches. Only verified demos contribute to the totals. Missing files stay in the window, and the tab shows how many games were analyzed.

- **Entry deaths** counts how often the player dies within 10 seconds of getting the round’s first kill. A simultaneous first death is ambiguous and excluded.
- **Trades** counts enemy kills on the player that a teammate answers by killing that same opponent within 5 seconds, at any point in the round.
- **Best position** ranks recorded areas by kills minus deaths for each map and side. Ties favor more kills, then alphabetical order.

## Post-match utility and opening setups

**Match → Utility** shows the counters returned by FACEIT, including successful throws, flash success, enemy blinds and damage. Team rates use summed counts. Unreported values stay unavailable. The link opens that match's Utility scoreboard on FACEIT.

**2D replay → Analytics** uses a verified recording on this device. The two views answer different questions.

- **Utility** shows enemy damage dealt and taken, HE and fire, damage taken in the first 20 seconds, teammate and self damage, throws by type, and flash effects. A flash can affect multiple people. Blind times are summed per person, including short effects. Select a player and a round to start three seconds before the first incoming utility hit. The round badge shows the full round's damage.
- **Setups** compares both teams attacking, with group entries, completed plants and attacking wins after plants by site. Expand a site to check the entry, planter when known, and round outcome or open both maps for that round. An entry means two distinct live attackers recorded in the same BombsiteA or BombsiteB zone within five seconds, before the plant or round end. Each site counts once per round, including rotations. Single-player plants are independent. A missing site label stays unassigned.
- **Opening positions** shows both sides at 15, 20 (default), 25 or 30 seconds after freeze time. Choose the CT team, then a round to see the same moment on both maps. Player numbers match the replay. The site shown next to the timer is the eventual recorded plant, independent of the snapshot. Expand a setup for recorded positions and replay links. Named approaches count towards A, B and Mid. A spawn label requires proximity to recorded starting positions (300 game units). Farther away we label a nearby site only within 700 units of its centre and at least 200 units closer than the other site. Otherwise the zone is unknown. Recurring distributions appear when the same number of players occupied a zone in over half of full snapshots, at least twice. Four known positions are counted separately. Short rounds and rounds with deaths on the selected team before or at the snapshot are excluded from both groups. Player zone time sums the preceding five seconds across rounds on that side, ending at death or round end.

Exposure bands compare damage taken per round with the lobby mean for the selected side. Zero is separate. Low is below 75%, medium spans 75% through 125%, high is above 125%, and very high starts at twice the mean. This is a within-match comparison. Local totals cover recorded live rounds and may differ from FACEIT's counters.

## Map intelligence and round conversion

Open **Maps → Map intelligence** to see the latest ten results on one map. From six completed single-map games, compare two equal groups of three to five games by win rate, ADR and K/D. Choose a score to open that match.

Load a demo to see **Review → Coach review → Round conversion**. Compare each team’s wins and attempts at 5v4, 4v5 and 5v3, plus T and CT results after a plant. A round counts once in each situation it reaches. Simultaneous deaths count together. Select a row and a round to replay the moment with up to three seconds of context.

**Map intelligence** splits demo rounds by side, confirmed site, pistols and opening equipment. The map page combines up to two demos for that map in the current profile session. Each team’s column follows side swaps. Pistols are separate. Eco means starting equipment worth at most $5,000 per team, full buy at least $20,000. Missing samples show N/A. The round totals cover only the listed demos.

## Coach review

Open **Review** in a 2D replay. Choose **Coach bookmarks** to save a timestamp, floor, selected players, drawings and a note in this browser. Reopen the same match and file under the same FACEIT profile to use the bookmark. Anyone with access to this browser profile can view its local data.

- **Coach review** highlights up to three lost rounds with no trade within five seconds of the opening death. It looks for wins on the same side and map with similar positions, timing and team equipment. Under **Compare**, open two recordings and choose **Play both** to line up the opening kills. Changing a round returns to synchronization by round start.
- **Player routes** shows paths in the selected recording. Filter by player, side, time, result or team equipment. The contact time is the first recorded damage against an opponent in either direction.
- **Utility impact** separates enemy, teammate and self blinds. Damage or a kill during an active blind is a timing observation. Overlapping effects count once against the latest flash.

## Before the veto

**Veto assistant** shows distinct games, player coverage and median ADR. Select your team to see suggestions. Both sides need at least eight distinct games and three players with at least three games each on the map. A suggestion needs both a three ADR gap and a five percentage point gap in adjusted win rate. These heuristics do not alter the forecast.

Open **Match forecast** in the header or use the direct route `/#forecast`. Paste a FACEIT CS2 room link during the veto. The main search also accepts room links. Pick your side to read the comparison from its perspective. The room estimate and the experimental FAANG estimate are independent. Review form, per-round career utility, shared history and map samples. Shared games do not establish party membership.

FAANG uses up to 30 previous 5v5 BO1 results per player within 90 days. It needs four players with five results per side. If any rank is unavailable, both team ratings are excluded. Incomplete coverage also excludes shared history. Lifetime values never enter the prediction. The percentages are experimental and have not been calibrated.

In **Together**, choose a player to see previous games against current opponents. We compare up to 30 qualifying games per player in the 90 days before the room. A game counts once per selected player. The result does not affect the forecast.

In replays and tactics you can zoom from 100% to 400% with the slider or wheel. Click a replay map to zoom in. Select the hand to pan while drawing. Click the percentage to reset.

### Opponent positions (local)

In **Match forecast**, load a FACEIT room, select your team and open **Opponent positions**. Confirm the picked map or choose one manually. The list uses the same pre-match history as the forecast, up to 30 eligible matches per player within 90 days. A shared match needs one recording.

Select local demos or grant read access to a folder in a supported browser. The folder watcher checks only matching filenames. The app verifies the map, roster and score, then processes the demo locally. Downloading recordings from FACEIT is still manual.

The default CT and T predictions use each opponent’s most frequent position 10 seconds into R1. Add R13 to include both pistols. Missing observations and ties leave the prediction open. Historical lineups show all five actual teammates, with players from the current room highlighted. Only confirmed teammates count toward joint setups.

## Rating and Round Swing

N/A means the source omitted the value. The Data API may omit both scores. A positive Swing can appear in a loss. Read the [Rating FAQ](https://support.faceit.com/hc/en-us/articles/26530513602716-FACEIT-Rating-FAQ) and [Round Swing explanation](https://support.faceit.com/hc/en-us/articles/27123235446428-FACEIT-Season-8-Understanding-Round-Swing) for context.

The history, team tables and comparison show official scores when the API returns them. If a rating is missing, follow the FACEIT link to the match scoreboard. The average includes only rated matches in the current selection. Its fraction gives the sample size. Colour bands are a FAANG display convention.

Hover, focus or tap **K / D / A** to see kills, deaths, assists and the calculation for net kills. **Duels** separates opening wins and attempts, 1v1 and 1v2 clutches, flashbangs thrown, enemy blinds and utility damage. Team rates use total wins divided by total attempts. Zero attempts have no win rate. Incomplete data stays unavailable.

## Invite-only test

Enter a profile, then the invitation code. Choose **Open demo file** on a finished 5v5 match or select a game on each side of **Compare**. Only open recordings you have permission to review. FAANG checks the selected profile against the roster. The shared code does not verify the identity of the visitor.

Set the server secrets `FACEIT_API_KEY` and `FAANG_INVITE_SHA256` (lowercase hex SHA-256 of a random code) for each Netlify deployment. The function refuses unconfigured requests. Keep the code and keys out of Git and logs.

The FAANG pilot is published manually after release checks. Pushing to `main` does not update the pilot. The footer uses the version in `package.json`.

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

FACEIT level badges and Counter-Strike HUD artwork via [Juknum/counter-strike-icons](https://github.com/Juknum/counter-strike-icons/tree/887f3e5fc9191000c762fda393327b0552998e95).
