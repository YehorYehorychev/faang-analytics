import { Decompress } from "fzstd";
import xxhash from "xxhash-wasm";

export const maxBytes = 512 * 1024 * 1024;
const magic = [80, 66, 68, 69, 77, 83, 50, 0]; // PBDEMS2\0
const starts = (data: Uint8Array, bytes: number[]) =>
  bytes.every((x, i) => data[i] === x);
const read = async (file: Blob, offset: number, n: number) =>
  new Uint8Array(await file.slice(offset, offset + n).arrayBuffer());
function check(valid: unknown, reason = "format"): asserts valid {
  if (!valid) throw Error(reason);
}
type Bytes = ReadableStream<Uint8Array>;
type Content = { stream: Bytes; size?: number; crc?: number };

// Read only one ordinary, unencrypted member. No paths are ever extracted.
async function unzip(file: Blob): Promise<Content> {
  const tail = await read(file, Math.max(0, file.size - 65557), 65557);
  const end = new DataView(tail.buffer);
  let i = tail.length - 22;
  while (
    i >= 0 &&
    (end.getUint32(i, true) !== 0x06054b50 ||
      i + 22 + end.getUint16(i + 20, true) !== tail.length)
  )
    i--;
  check(
    i >= 0 &&
      end.getUint32(i + 4, true) === 0 &&
      end.getUint32(i + 8, true) === 0x00010001,
    "zip",
  );
  const pos = end.getUint32(i + 16, true);
  const header = await read(file, pos, 46);
  const dir = new DataView(header.buffer);
  check(
    header.length === 46 &&
      dir.getUint32(0, true) === 0x02014b50 &&
      dir.getUint32(42, true) === 0,
    "zip",
  );
  const method = dir.getUint16(10, true),
    flags = dir.getUint16(8, true);
  const compressed = dir.getUint32(20, true),
    size = dir.getUint32(24, true);
  check((flags & 1) === 0 && (method === 0 || method === 8), "zip");
  check(size <= maxBytes, "large");
  const local = new DataView((await read(file, 0, 30)).buffer);
  check(
    local.getUint16(6, true) === flags && local.getUint16(8, true) === method,
    "zip",
  );
  const start = 30 + local.getUint16(26, true) + local.getUint16(28, true);
  check(
    start + compressed <= pos &&
      dir.getUint16(28, true) === local.getUint16(26, true),
    "zip",
  );
  const raw = file.slice(start, start + compressed).stream();
  return {
    stream:
      method === 0
        ? raw
        : raw.pipeThrough(new DecompressionStream("deflate-raw")),
    size,
    crc: dir.getUint32(16, true),
  };
}

async function zstd(file: Blob, head: Uint8Array): Promise<Content> {
  check(head.length >= 10);
  const flag = head[4],
    single = !!(flag & 32),
    kind = flag >> 6;
  check((flag & 0x1b) === 0);
  const offset = single ? 5 : 6,
    width = kind ? 2 ** kind : Number(single);
  check(head.length >= offset + width);
  let size = kind === 1 ? 256 : 0;
  for (let i = 0; i < width; i++) size += head[offset + i] * 256 ** i;
  const window = single
    ? size
    : 2 ** (10 + (head[5] >> 3)) * (1 + (head[5] & 7) / 8);
  check(size <= maxBytes && window <= 64 * 1024 * 1024, "large");
  const checksum = flag & 4 ? (await xxhash()).create64() : null;
  let bytes = 0,
    blocks = 0,
    complete = false;
  // Feed one whole block at a time. Validate boundaries before the decoder sees
  // a possible next frame (whose allocation size could otherwise be untrusted).
  const buffer = new Uint8Array(131072 + 24);
  let prefix = offset + width,
    used = 0,
    needed = prefix + 3,
    header = true,
    last = false;
  const decoder = new Decompress(() => {});
  const stream = file.stream().pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctrl) {
        let cursor = 0;
        while (cursor < chunk.length) {
          check(!complete);
          const n = Math.min(needed - used, chunk.length - cursor);
          buffer.set(chunk.subarray(cursor, cursor + n), used);
          used += n;
          cursor += n;
          if (used < needed) continue;
          if (header) {
            check(++blocks <= 100000);
            const descriptor =
              buffer[prefix] +
              256 * buffer[prefix + 1] +
              65536 * buffer[prefix + 2];
            last = !!(descriptor & 1);
            const type = (descriptor >> 1) & 3;
            check(type !== 3 && descriptor >> 3 <= 131072);
            needed +=
              (type === 1 ? 1 : descriptor >> 3) + (last && checksum ? 4 : 0);
            header = false;
            if (used < needed) continue;
          }
          decoder.ondata = (part) => {
            bytes += part.length;
            check(bytes <= maxBytes && (!width || bytes <= size), "large");
            if (part.length) {
              checksum?.update(part);
              ctrl.enqueue(part.slice());
            }
          };
          decoder.push(buffer.slice(0, used), last);
          if (last) {
            if (checksum)
              check(
                Number(checksum.digest() & 0xffffffffn) ===
                  new DataView(buffer.buffer).getUint32(used - 4, true),
              );
            complete = true;
          }
          prefix = 0;
          used = 0;
          needed = 3;
          header = true;
        }
      },
      flush() {
        check(complete && (!width || bytes === size));
      },
    }),
  );
  return { stream, size: width ? size : undefined };
}
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});

export async function openDemo(
  file: Blob,
  onProgress: (fraction: number) => void = () => {},
) {
  check(file.size <= maxBytes, "large");
  check(file.size >= 8);
  const head = await read(file, 0, 24);
  let source: Content;
  if (starts(head, magic)) source = { stream: file.stream(), size: file.size };
  else if (starts(head, [40, 181, 47, 253])) source = await zstd(file, head);
  else if (starts(head, [31, 139, 8]))
    source = {
      stream: file.stream().pipeThrough(new DecompressionStream("gzip")),
      size: new DataView((await read(file, file.size - 4, 4)).buffer).getUint32(
        0,
        true,
      ),
    };
  else if (starts(head, [80, 75, 3, 4])) source = await unzip(file);
  else throw Error("format");
  check((source.size ?? 0) <= maxBytes, "large");
  let bytes = 0,
    crc = -1,
    finished = false;
  const stream = source.stream.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, c) {
        for (let i = 0; bytes + i < magic.length && i < chunk.length; i++)
          check(chunk[i] === magic[bytes + i]);
        bytes += chunk.length;
        check(bytes <= maxBytes && bytes <= (source.size ?? maxBytes), "large");
        if (source.crc !== undefined)
          for (const b of chunk) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255];
        if (source.size) onProgress(bytes / source.size);
        c.enqueue(chunk);
      },
      flush() {
        check(bytes > 16 && bytes === (source.size ?? bytes));
        check(source.crc === undefined || ~crc >>> 0 === source.crc);
        finished = true;
      },
    }),
  );
  return { stream, complete: () => finished };
}

// CS2 has a stop packet before the end of the container. Continue reading
// through the trailer to validate checksums even when the parser stops there.
export async function consumeDemo<T>(
  file: Blob,
  progress: (n: number) => void,
  consume: (stream: Bytes) => Promise<T>,
) {
  const source = await openDemo(file, progress);
  const reader = source.stream.getReader();
  const input = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = await reader.read();
      if (chunk.done) controller.close();
      else controller.enqueue(chunk.value);
    },
  });
  try {
    const value = await consume(input);
    while (!(await reader.read()).done) {
      /* validate the trailer */
    }
    check(source.complete());
    return value;
  } finally {
    await reader.cancel().catch(() => {});
  }
}
