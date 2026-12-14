# FACEIT integration

[Project](../../README.md) · **English** · [Русский](README.ru.md) · [Українська](README.uk.md) · **[HTTP reference](HTTP.md)**

**Invitation pilot · 13 December 2026**. D1, D3, D4, D6 and D7 have been exercised on real CS2 data. The manual replay path uses D6 + D7 and a user-selected file. FACEIT has paused Downloads API applications. The Connect and signed-download flows below are future work.

| User action | Calls in order | Stop condition |
| --- | --- | --- |
| Paste a profile | [D1 → D3 + D4](HTTP.md#data-api-v4) | Profile has no CS2 entry, or no games in the selected period |
| Reopen a profile by ID | D2 → D3 + D4 | Player is unavailable |
| Open a scoreboard | D6 + D7 | Keep the match visible if its stats are missing |
| Review a file | D6 + D7 → browser worker | One completed map, chosen participant, ten matching players and matching score |
| Automatic download (planned) | [C1–C5](HTTP.md#faceit-connect) → D6 → [R1 → R2](HTTP.md#downloads-v2) | Require a completed match, verified participation and permission to download |
| Compare a win and a loss | Repeat the access check for each selection | Require the same map and compatible geometry for a shared overlay |

## History and results

1. Parse the nickname locally. Accept a nickname or a recognised FACEIT profile route. Preserve case and underscores. Encode the value as one parameter. Never fetch an arbitrary pasted URL. Use the returned `player_id` as the join key.
2. Request 30 items at a time. Anchor the upper bound once per review. D3 defaults to the last month. Treat D3 Unix timestamps as seconds until a boundary test confirms the unit. D4 explicitly uses milliseconds. Advance each offset separately. Near a cap, narrow the date window, overlap the boundary and deduplicate by match and verified map identity. Stop on an empty page or no progress. Show coverage while more history remains.
3. Keep D3 as the base list. Find the player in `teams.{faction}.players` and compare the faction key with `results.winner`. Preserve an unknown or cancelled result separately. Match statistics by ID, never by list order. Keep all lineups. Apply outcome and map filters across the loaded period and disclose missing maps.
4. D4 provides per-match records. D5 provides aggregates for optional context. Both are labelled `getPlayerStats` in the [schema](https://open.faceit.com/data/v4/docs/swagger.json). Identify them by HTTP method and path. Fetch D6 and D7 only for selected matches or necessary gaps. Separate series results from the score on each map. A D7 `rounds[]` entry does not establish the sequence of in-game rounds.
5. Validate the dynamic `stats`, `round_stats` and `player_stats` keys, identifiers, units and numeric strings on authorised matches. Missing values stay unknown. Define K/D as total kills divided by total deaths, KDA as the sum of kills and assists divided by total deaths, and AVG as mean kills per map with valid data. For zero deaths show the counts and leave the ratio undefined. Display the denominator and sample size. These are planned FAANG definitions.

## Identity and automatic downloads (planned)

- Use a server-side [authorization code flow with PKCE](https://docs.faceit.com/getting-started/authentication/oauth2/). Pin the issuer and exact redirect URI. Bind a one-use `state`, `nonce` and verifier to the session. Send the S256 challenge. Request `openid` first. Confirm the required scopes and the mapping from the identity to a FACEIT player ID before enabling playback.
- Reject a mismatched issuer or state, reused code or expired session. Exchange the code in a Netlify Function. Use a maintained OIDC library for client authentication, signature verification via C4, issuer, audience, expiry and nonce checks. If C5 is used, verify that its subject matches the ID token. Keep secrets and provider tokens server-side. Use a short-lived session cookie with `Secure`, `HttpOnly` and `SameSite=Lax`. See [OAuth security guidance](https://www.rfc-editor.org/rfc/rfc9700).
- For every replay, re-read D6 on the server. Verify the game, final status, actual participation and selected map. Check substitutions and conflicting rosters. If evidence is ambiguous, deny access. A pasted ID, history row or nickname cannot establish participation.
- Resolve the demo resource from D6. Verify how `demo_url[]` and `instances[].demos[]` relate to the selected map before signing. Never accept a resource URL from the browser. Use a [Downloads-scoped credential](https://docs.faceit.com/getting-started/Guides/download-api/) for R1. Confirm the origin supplied by FACEIT before deployment. The guide specifies a relative path.
- R2 depends on permission to return a signed URL to the participant and on CORS at the final file host, including redirects. Use HTTPS, no app credentials or referrer and no persistent cache. Keep signed links out of logs, page URLs and analytics. Process only on explicit request. Reuse the open replay for seeking and layer changes. Discard session data on exit. Never expose voice, chat or a public replay link.
- Optional [W1](HTTP.md#webhooks) is a notification. Require the configured secret header, deduplicate events and recheck D6. A notification alone never triggers a download.

## Failure handling

| Signal | Planned behaviour |
| --- | --- |
| 400 / invalid input | Correct parameters. Do not retry the same request. |
| 401 / 403 | Stop. Distinguish a Data API credential problem, expired user session and missing Downloads permission. |
| 404 / missing fields | Distinguish a missing player, match, scoreboard and demo. Keep usable rows. |
| 429 | Honour [Retry-After](https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3) if present. Pause further requests and show a retry state. |
| 503 / timeout | Retry safe reads at most twice with increasing delay and jitter. Respect cancellation. Never automatically repeat a token exchange or signing request. |
| CORS failure / expired link | Keep the scoreboard. Disable playback and offer a fresh access check when appropriate. |

## Keeping this guide current

Before an integration release or when responses change, compare [Data v4](https://docs.faceit.com/api/data/), [Connect discovery](https://api.faceit.com/auth/v1/openid_configuration), [Downloads](https://docs.faceit.com/getting-started/Guides/download-api/) and [webhooks](https://docs.faceit.com/docs/webhooks/) with the shared table. Record the review date, changed routes and affected views in the same change as all three guides.

Check a win, loss, overtime, multi-map series, non-participant, missing demo and overlapping pages. Verify that filters and seeks cause no new downloads. Keep test data private. Review [FACEIT terms](https://developers.faceit.com/terms) before displaying or retaining data. Follow [security reporting](../../SECURITY.md) for any exposure.
