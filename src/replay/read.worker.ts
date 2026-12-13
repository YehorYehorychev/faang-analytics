import { parse } from "./parse";
import type { Update, Verification } from "./types";
const send = (result: Update) => self.postMessage(result);
self.onmessage = async ({
  data,
}: {
  data: { file: File; expected: Verification };
}) => {
  try {
    let pct = 0;
    const result = await parse(data.file, data.expected, (f) => {
      const next = Math.min(99, Math.floor(f * 100));
      if (next > pct) {
        pct = next;
        send({ progress: pct });
      }
    });
    send({ result });
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    send({
      error:
        code === "mismatch" ||
        code === "format" ||
        code === "large" ||
        code === "zip"
          ? code
          : "broken",
    });
  }
};
