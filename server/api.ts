import { lobby, roomContext } from "./lobby.ts";
import { roomPattern as matchID } from "../src/lobby.ts";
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
export async function api(
  req: Request,
  key: string | undefined,
  send: typeof fetch = fetch,
  allowManualReview = false,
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
      q.type === "lobby" &&
      typeof q.match === "string" &&
      matchID.test(q.match)
    ) {
      const data = await lobby(
        q.match.toLowerCase(),
        call,
        abort,
        Date.now(),
        allowManualReview,
      );
      if (!data) throw new Problem("badRoom", 422);
      return response(data);
    }
    if (
      q.type === "scout" &&
      allowManualReview &&
      typeof q.room === "string" &&
      matchID.test(q.room) &&
      typeof q.match === "string" &&
      matchID.test(q.match) &&
      q.room.toLowerCase() !== q.match.toLowerCase()
    ) {
      const path = "/matches/" + q.match;
      const [current, match, stats] = await Promise.all([
        call("/matches/" + q.room),
        call(path),
        call(path + "/stats"),
      ]);
      const room = roomContext(current, q.room);
      const at = Number(match.finished_at) * 1000;
      const { boards } = board(match, stats);
      if (
        !room ||
        match.match_id !== q.match ||
        Number(match.best_of) !== 1 ||
        !Number.isFinite(at) ||
        at >= room.cutoff ||
        at < room.cutoff - 90 * 86400000 ||
        boards.length !== 1
      )
        throw new Problem("missing", 404);
      // Anchor on team one so the verified demo has exactly this board order.
      const players = boards[0].teams.flatMap((team) => team.players);
      const slots = players.map((p) => room.ids.indexOf(p.id));
      const review =
        players.length && (await verifyRoster(boards[0], match, players[0].id));
      if (!review || !slots.some((i) => i >= 0))
        throw new Problem("missing", 404);
      return response({ review: { ...review, playerId: "" }, slots });
    }
    if (
      q.type === "board" &&
      typeof q.match === "string" &&
      matchID.test(q.match)
    ) {
      const playerId = q.playerId;
      if (
        playerId !== undefined &&
        (typeof playerId !== "string" || !id.test(playerId))
      )
        throw new Problem("invalid", 400);
      const path = "/matches/" + q.match;
      const [match, stats] = await Promise.all([
        call(path),
        call(path + "/stats"),
      ]);
      const detail = board(match, stats);
      if (!detail.boards.length) throw new Problem("missing", 404);
      if (
        allowManualReview &&
        typeof playerId === "string" &&
        q.match === match.match_id &&
        detail.boards.length === 1
      ) {
        detail.review = await verifyRoster(detail.boards[0], match, playerId);
      }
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
    return response(page);
  } catch (e) {
    if (e instanceof Problem)
      return response({ error: e.code }, e.status, e.retry);
    return response({ error: "unavailable" }, 502);
  }
}
