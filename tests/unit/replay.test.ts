import { test, expect } from "vitest";
import { crc32, deflateRawSync, gzipSync } from "node:zlib";
import { consumeDemo } from "../../src/replay/archive";
import { verifyRoster } from "../../server/normalize";
import type { Board } from "../../src/model";
import { defaults, heat, interpolate, transform } from "../../src/replay/radar";
import type { Replay } from "../../src/replay/types";

const raw = Buffer.from("PBDEMS2\0container test only");
function zip(data: Buffer, method = 8) {
  const name = Buffer.from("match.dem");
  const payload = method ? deflateRawSync(data) : data;
  const local = Buffer.alloc(30),
    c = Buffer.alloc(46),
    e = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(crc32(data), 14);
  local.writeUInt32LE(payload.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  c.writeUInt32LE(0x02014b50);
  local.copy(c, 6, 4, 30);
  e.writeUInt32LE(0x06054b50);
  e.writeUInt16LE(1, 8);
  e.writeUInt16LE(1, 10);
  e.writeUInt32LE(c.length + name.length, 12);
  e.writeUInt32LE(local.length + name.length + payload.length, 16);
  return Buffer.concat([local, name, payload, c, name, e]);
}
const zstd = Buffer.concat([
  Buffer.from([40, 181, 47, 253, 32, raw.length, 1 + (raw.length << 3), 0, 0]),
  raw,
]);
function decode(buf: Buffer) {
  return consumeDemo(
    new Blob([new Uint8Array(buf)]),
    () => {},
    async (stream) => Buffer.from(await new Response(stream).arrayBuffer()),
  );
}
for (const [name, bytes] of Object.entries({
  raw,
  zstd,
  gzip: gzipSync(raw),
  store: zip(raw, 0),
  deflate: zip(raw),
})) {
  test("read " + name + " without a filename", async () =>
    expect(await decode(bytes)).toEqual(raw),
  );
}
const multi = zip(raw);
multi.writeUInt16LE(2, multi.length - 12);
const encrypted = zip(raw);
encrypted[6] = 1;
const corrupt = zip(raw, 0);
corrupt[56] ^= 2;
for (const [name, bytes] of Object.entries({
  multi,
  encrypted,
  corrupt,
  bad: Buffer.from("unrelated data"),
  nested: zip(gzipSync(raw)),
  png: gzipSync(Buffer.alloc(500)),
  truncated: zstd.subarray(0, -1),
  trailing: Buffer.concat([zstd, zstd]),
  huge: Buffer.from([40, 181, 47, 253, 128, 240, 0, 0, 0, 0, 0, 0]),
})) {
  test("reject " + name + " containers", async () => {
    await expect(decode(bytes)).rejects.toThrow();
  });
}
test("local verification requires ten unique linked players including the owner", async () => {
  const roster = Array.from({ length: 10 }, (_, i) => ({
    player_id: String(i),
    game_player_id: "1234567890123456" + i,
  }));
  const raw = {
    teams: {
      a: { roster: roster.slice(0, 5) },
      b: { roster: roster.slice(5) },
    },
  };
  const board = {
    map: "Map",
    teams: [0, 1].map((n) => ({
      score: 13 - n * 5,
      players: roster
        .slice(n * 5, n * 5 + 5)
        .map((p) => ({ id: p.player_id, name: "Player" })),
    })),
  } as Board;
  expect(await verifyRoster(board, raw, "outside")).toBeUndefined();
  const match = await verifyRoster(board, raw, "8");
  expect(match?.me).toBe(3);
  expect(match?.score).toEqual([8, 13]);
  expect(JSON.stringify(match)).not.toContain(roster[0].game_player_id);
  roster[0].game_player_id = roster[1].game_player_id;
  expect(await verifyRoster(board, raw, "8")).toBeUndefined();
});
test("filter by side and team, normalize by rounds and interpolate yaw across north", () => {
  const p = { x: 0, y: 8, yaw: 179, hp: 100 };
  const f = { t: 0, players: [p, null, null, null, null, { ...p, x: 20 }] };
  const frames = [f, { t: 1, players: [{ ...p, x: 10, yaw: -179 }] }];
  const r = { side: 2, frames, events: [], duration: 1, winner: 3 };
  const game: Replay = {
    map: "Map",
    me: 0,
    names: [],
    rounds: [r, r, { ...r, side: 3 }],
  };
  const project = transform([game]);
  expect(interpolate(frames, 0.5)[0]?.yaw).toBe(180);
  const data = heat(game, { ...defaults, side: 2, group: 1 }, project);
  expect(data.count).toBe(2);
  expect(data.peak).toBeGreaterThan(0);
  expect(data.layers[0].some(Boolean)).toBe(false);
  expect(heat(game, { ...defaults, side: 3, group: 1 }, project).peak).toBe(
    data.peak,
  );
});
