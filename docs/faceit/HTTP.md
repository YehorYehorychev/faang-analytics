# FACEIT · HTTP

[English](README.md) · [Русский](README.ru.md) · [Українська](README.uk.md)

**FAANG Analytics** · 2026-12-13 · [Data API v4](https://docs.faceit.com/api/data/) · [Swagger 2.0](https://open.faceit.com/data/v4/docs/swagger.json) · [Connect](https://docs.faceit.com/getting-started/authentication/oauth2/) · [Downloads v2](https://docs.faceit.com/getting-started/Guides/download-api/)

| EN | RU | UK |
| --- | --- | --- |
| Selected request and response fields for the planned integration. Angle brackets indicate placeholders. Live verification pending. | Выбранные поля запросов и ответов для планируемой интеграции. В угловых скобках указаны переменные. Проверка на реальных данных впереди. | Вибрані поля запитів і відповідей для запланованої інтеграції. У кутових дужках позначено змінні. Перевірка на реальних даних попереду. |

## Data API v4

[Server side](https://docs.faceit.com/getting-started/authentication/api-keys/) · [Authorization](https://docs.faceit.com/docs/data-api/) · `https://open.faceit.com/data/v4`

| HTTP | Headers · Заголовки |
| --- | --- |
| GET | `Authorization: Bearer <data_api_key>` · `Accept: application/json` |

| ID | GET | Query · Параметры · Параметри | 200 |
| --- | --- | --- | --- |
| D1 | `/players` | `nickname` ↔ `game=cs2` + `game_player_id` | `Player` |
| D2 | `/players/{player_id}` | — | `Player` |
| D3 | `/players/{player_id}/history` | `game=cs2` **★** · `from` · `to` · `offset` · `limit` | `MatchHistoryList` |
| D4 | `/players/{player_id}/games/{game_id}/stats` | `from` · `to` · `offset` · `limit` | `PlayerStatsForMatchesList` |
| D5 | `/players/{player_id}/stats/{game_id}` | — | `PlayerStats` |
| D6 | `/matches/{match_id}` | — | `Match` |
| D7 | `/matches/{match_id}/stats` | — | `MatchStats` |

**★** Required · Обязательно · Обов’язково. **↔** Alternative lookup · Альтернативный поиск · Альтернативний пошук. `{game_id}` → `cs2`.

| ID | `offset` | `limit` | `from` → `to` | Defaults · По умолчанию · Типово |
| --- | --- | --- | --- | --- |
| D3 | 0–1000 | 1–100 | Unix time | `offset=0` · `limit=20` · last month · за последний месяц · за останній місяць |
| D4 | 0–200 | 1–100 | epoch **ms** · `Match Finished At` | `offset=0` · `limit=20` |

### JSON · 200

`[]` array · массив · масив &nbsp; / &nbsp; `{…}` dictionary · словарь · словник

| ID | Root · Корень · Корінь | Fields · Поля |
| --- | --- | --- |
| D1, D2 | `Player` | `player_id` · `nickname` · `avatar` · `faceit_url` |
| | `games.cs2` | `skill_level` · `faceit_elo` · `region` |
| D3 | `MatchHistoryList` | `start` · `end` · `from` · `to` · `items[]` |
| | `items[]` | `match_id` · `game_id` · `status` · `started_at` · `finished_at` · `faceit_url` · `playing_players[]` |
| | `items[].teams.{faction}` | `team_id` · `players[].player_id` |
| | `items[].results` | `winner` · `score.{faction}` |
| D4 | `PlayerStatsForMatchesList` | `start` · `end` · `items[].stats.{…}` |
| D5 | `PlayerStats` | `player_id` · `game_id` · `lifetime.{…}` · `segments[]` |
| D6 | `Match` | `match_id` · `game` · `status` · `finished_at` · `best_of` · `results.winner` · `results.score.{faction}` |
| | `teams.{faction}` | `faction_id` · `roster[].player_id` · `substituted` · `substitutes[]` |
| | `detailed_results[]` | `winner` · `factions.{faction}.score` |
| | `Match` → Downloads | `demo_url[]` · `instances[].id` · `instances[].round` · `instances[].demos[]` |
| D7 | `rounds[]` | `match_id` · `match_round` · `game_id` · `played` · `round_stats.{…}` |
| | `rounds[].teams[]` | `team_id` · `team_stats.{…}` · `players[]` |
| | `rounds[].teams[].players[]` | `player_id` · `nickname` · `player_stats.{…}` |

## FACEIT Connect

[Discovery](https://api.faceit.com/auth/v1/openid_configuration) · [OAuth 2.0](https://www.rfc-editor.org/rfc/rfc6749) · [PKCE](https://www.rfc-editor.org/rfc/rfc7636) · [OpenID Connect](https://openid.net/specs/openid-connect-core-1_0.html) · [Issuer](https://www.rfc-editor.org/rfc/rfc9207)

| ID | HTTP | URL |
| --- | --- | --- |
| C1 | GET | `https://api.faceit.com/auth/v1/openid_configuration` |
| C2 | GET | `https://accounts.faceit.com` |
| C3 | POST | `https://api.faceit.com/auth/v1/oauth/token` |
| C4 | GET | `https://api.faceit.com/auth/v1/oauth/certs` |
| C5 | GET | `https://api.faceit.com/auth/v1/resources/userinfo` |

| ID | Request · Запрос · Запит | Response · Ответ · Відповідь |
| --- | --- | --- |
| C1 | `Accept: application/json` | `issuer` = `https://api.faceit.com/auth` · `authorization_endpoint` · `token_endpoint` · `jwks_uri` · `userinfo_endpoint` |
| C2 | `response_type=code` · `client_id` · `redirect_uri` · `scope=openid` · `state` · `nonce` · `code_challenge` · `code_challenge_method=S256` | redirect → `code` · `state` · `iss` / `error` |
| C3 | `Authorization: Basic <client_secret_basic>` · `Content-Type: application/x-www-form-urlencoded` · `Accept: application/json` | `access_token` · `token_type` · `expires_in` · `id_token` (OIDC) |
| C3 body | `grant_type=authorization_code` · `code` · `redirect_uri` · `code_verifier` | |
| C4 | `Accept: application/json` | `keys[]` · `kid` · `RS256` |
| C5 | `Authorization: Bearer <user_access_token>` · `Accept: application/json` | `sub` (OIDC) |

## Downloads v2

[Guide](https://docs.faceit.com/getting-started/Guides/download-api/) · [Application · Заявка](https://fce.gg/downloads-api-application) · [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)

| ID | Request · Запрос · Запит | Response · Ответ · Відповідь |
| --- | --- | --- |
| R1 | `POST /download/v2/demos/download` | `payload.download_url` |
| R1 headers | `Authorization: Bearer <downloads_access_token>` · `Content-Type: application/json` · `Accept: application/json` | |
| R1 body | `{"resource_url":"<verified_match_resource>"}` | |
| R2 | `GET <signed_url>` | Binary stream · Поток файла · Потік файлу |

## Webhooks

[Events · События · Події](https://docs.faceit.com/docs/webhooks/)

| ID | HTTP | Events · События · Події |
| --- | --- | --- |
| W1 | `POST <registered_callback>` · `<configured_header>: <webhook_secret>` | `match_status_finished` · `match_demo_ready` · `match_status_cancelled` · `match_status_aborted` |

## HTTP · FAANG

| EN | RU | UK |
| --- | --- | --- |
| Project policy. Verify external response headers at runtime. | Правила проекта. Заголовки внешних ответов проверять при получении. | Правила проєкту. Заголовки зовнішніх відповідей перевіряти під час отримання. |

| Response · Ответ · Відповідь | HTTP | Scope · Применение · Застосування |
| --- | --- | --- |
| Netlify → browser | `Cache-Control: private, no-store` | Private data · Личные данные · Особисті дані |
| Netlify → browser | `Referrer-Policy: no-referrer` | Sign-in and replay · Вход и повтор · Вхід і повтор |
| FACEIT → Netlify | `Retry-After` | If present · При наличии · За наявності |
| File host → browser | `Access-Control-Allow-Origin` | Verify access from the deployed origin · Проверить доступ с домена сайта · Перевірити доступ із домену сайту |

[Cache-Control](https://www.rfc-editor.org/rfc/rfc9111) · [Referrer-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy) · [Retry-After](https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3)
