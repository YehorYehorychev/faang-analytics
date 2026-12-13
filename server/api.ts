import { verifyRoster } from "./normalize.ts";
import { nickname } from "../src/model.ts";
import { board, history, obj, pageSize, profile } from "./normalize.ts";

class Problem extends Error {
  readonly code: string;
  readonly status: number;
  readonly retry?: string;
  constructor(code: string, status: number, retry?: string) {
    super(code);
    this.code = code;
    this.status = status;
    this.retry = retry;
  }
}
const id = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const matchID = /^\d{1,4}-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

// Optional owner-only cross-check for the local build. Never extrapolate
// the published 30-game aggregate from per-game scores.
export function attachRatings(
  page: ReturnType<typeof history>,
  raw: unknown,
  now = Date.now(),
) {
  const sheet = obj(raw),
    checked = sheet.checked,
    data = obj(sheet.ratings);
  if (
    sheet.owner !== page.player.id ||
    typeof checked !== "number" ||
    checked > now ||
    now - checked > 86400000
  )
    return;
  const valid = (n: unknown): n is number =>
    typeof n === "number" && n >= 0 && n < 100;
  const ids = new Set(page.matches.slice(0, 30).map((m) => m.id));
  for (const m of page.matches) {
    const n = data[m.id];
    if (m.rating == null && valid(n)) {
      m.rating = n;
      page.player.checked = checked;
    }
  }
  if (
    ids.size === 30 &&
    Object.keys(data).length === 30 &&
    [...ids].every((id) => valid(data[id])) &&
    valid(sheet.summary)
  ) {
    page.player.rating30 = sheet.summary;
    page.player.checked = checked;
  }
}
export async function api(
  req: Request,
  key: string | undefined,
  send: typeof fetch = fetch,
  owner?: string,
  ratings?: unknown,
) {
  const response = (body: unknown, status = 200, retry?: string) =>
    Response.json(body, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        ...(retry ? { "Retry-After": retry } : {}),
      },
    });
  if (
    req.method !== "POST" ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return response({ error: "invalid" }, 400);
  if (!key) return response({ error: "setup" }, 503);
  const body = await req.text();
  if (body.length > 600) return response({ error: "invalid" }, 400);
  const q = obj(
    await Promise.resolve()
      .then(() => JSON.parse(body))
      .catch(() => null),
  );
  const abort = AbortSignal.any([req.signal, AbortSignal.timeout(12000)]);
  async function call(path: string) {
    const r = await send("https://open.faceit.com/data/v4" + path, {
      headers: { Authorization: "Bearer " + key, Accept: "application/json" },
      signal: abort,
      redirect: "error",
    });
    if (r.status === 429)
      throw new Problem(
        "limit",
        429,
        r.headers.get("retry-after") ?? undefined,
      );
    if ([401, 403].includes(r.status)) throw new Problem("denied", 502);
    if (r.status === 404) throw new Problem("notFound", 404);
    if (!r.ok) throw new Problem("unavailable", 502);
    return obj(await r.json());
  }
  try {
    if (
      q.type === "board" &&
      typeof q.match === "string" &&
      matchID.test(q.match)
    ) {
      const path = "/matches/" + q.match;
      const [match, stats] = await Promise.all([
        call(path),
        call(path + "/stats"),
      ]);
      const detail = board(match, stats);
      if (!detail.boards.length) throw new Problem("missing", 404);
      if (
        owner &&
        id.test(owner) &&
        q.match === match.match_id &&
        detail.boards.length === 1
      )
        detail.local = await verifyRoster(detail.boards[0], match, owner);
      return response(detail);
    }
    if (q.type !== "history") throw new Problem("invalid", 400);
    const name = typeof q.name === "string" ? nickname(q.name) : "";
    if (!name || name !== q.name) throw new Problem("invalid", 400);
    const now = Math.floor(Date.now() / 1000);
    const offset = q.offset ?? 0;
    if (
      typeof offset !== "number" ||
      !Number.isInteger(offset) ||
      offset < 0 ||
      offset > 1000
    )
      throw new Problem("invalid", 400);
    const to = q.before ?? now;
    if (
      typeof to !== "number" ||
      !Number.isSafeInteger(to) ||
      to < 1 ||
      to > now + 60
    )
      throw new Problem("invalid", 400);
    const raw = await call("/players?nickname=" + encodeURIComponent(name));
    const p = profile(raw);
    if (!p.id || !id.test(p.id)) throw new Problem("notFound", 404);
    if (!obj(raw.games).cs2) throw new Problem("noGame", 404);
    const prefix = "/players/" + p.id;
    // FACEIT history can overlap across time windows. Page within one anchored
    // window and fetch stats by actual finish time, independently of row order.
    const rows = await call(
      `${prefix}/history?game=cs2&limit=${pageSize}&offset=${offset}&from=0&to=${to}`,
    );
    if (!Array.isArray(rows.items)) throw new Problem("unavailable", 502);
    const end = Math.max(
      0,
      ...rows.items.map((row) => Number(obj(row).finished_at) || 0),
    );
    const statistics = end
      ? await call(
          `${prefix}/games/cs2/stats?limit=${pageSize + 10}&to=${end * 1000 + 999}`,
        ).catch(() => null)
      : { items: [] };
    const page = history(p, rows, statistics, to, offset);
    if (p.id === owner) attachRatings(page, ratings);
    return response(page);
  } catch (e) {
    if (e instanceof Problem)
      return response({ error: e.code }, e.status, e.retry);
    return response({ error: "unavailable" }, 502);
  }
}
