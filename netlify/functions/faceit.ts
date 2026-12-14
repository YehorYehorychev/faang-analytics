import { createHash, timingSafeEqual } from "node:crypto";
import { api } from "../../server/api";

// Gate all upstream requests, including roster checks for user-selected files.
// The profile sets the replay perspective only. No demo URLs or bytes are accepted.
export default (request: Request) => {
  const reject = (status: number, error: string) =>
    Response.json(
      { error },
      {
        status,
        headers: {
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  const hash = process.env.FAANG_INVITE_SHA256;
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return reject(503, "setup");
  const code = request.headers.get("x-faang-invite");
  if (
    !code ||
    code.length > 128 ||
    !timingSafeEqual(
      createHash("sha256").update(code).digest(),
      Buffer.from(hash, "hex"),
    )
  )
    return reject(401, "invite");
  return api(request, process.env.FACEIT_API_KEY, fetch, true);
};
export const config = {
  path: "/api/faceit",
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
