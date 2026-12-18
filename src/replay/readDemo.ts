import type { Key } from "../i18n";
import type { Update, Verification } from "./types";

type Completed = Exclude<Update, { progress: number } | { error: string }>;

export class DemoError extends Error {
  constructor(readonly key: Key) {
    super(key);
  }
}

// One worker per file, with the same limits for playback and batch analysis.
export async function readDemo(
  file: File,
  expected: Verification,
  signal: AbortSignal,
  progress: (percent: number) => void,
  mode: "replay" | "summary" = "replay",
) {
  signal.throwIfAborted();
  const job = new Worker(new URL("./read.worker.ts", import.meta.url), {
    type: "module",
  });
  const timeout = AbortSignal.timeout(180000);
  const stop = AbortSignal.any([signal, timeout]);
  try {
    return await new Promise<Completed>((resolve, reject) => {
      stop.onabort = () => reject(new DemoError("parseTime"));
      job.onerror = job.onmessageerror = () => reject(new DemoError("broken"));
      job.onmessage = ({ data }: { data: Update }) => {
        if ("progress" in data) progress(data.progress);
        else if ("error" in data) reject(new DemoError(data.error));
        else resolve(data);
      };
      job.postMessage({ file, expected, mode });
    });
  } finally {
    stop.onabort = null;
    job.terminate();
  }
}
