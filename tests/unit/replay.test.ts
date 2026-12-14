import { test, expect } from "vitest";
import { crc32, deflateRawSync, gzipSync } from "node:zlib";
import { consumeDemo } from "../../src/replay/archive";
import { verifyRoster } from "../../server/normalize";
import type { Board } from "../../src/model";
import { calibration, visible } from "../../src/replay/map";
import { tint, median, sharedSites, brightRamp } from "../../src/replay/heat";
import { conflict, arrange, type Box } from "../../src/replay/radar";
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
test("match verification requires ten unique linked players including the chosen profile", async () => {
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
  expect(data.count).toBe(1);
  expect(data.peak).toBeGreaterThan(0);
  expect(data.smooth.every(Number.isFinite)).toBe(true);
  expect(heat(game, { ...defaults, side: 3, group: 1 }, project).peak).toBe(
    data.peak,
  );
});
test("a stable label layout keeps a tight cluster of player names apart", () => {
  const used: Box[] = [];
  const p = { x: 890, y: 60 };
  for (let i = 0; i < 10; i++) {
    const label = arrange(p, 148, 25, used, 36);
    expect(label).toBeDefined();
    expect(label!.x + label!.w / 2).toBeLessThanOrEqual(1000);
    expect(label!.y - label!.h / 2).toBeGreaterThanOrEqual(0);
  }
  expect(
    used.some((a, i) => used.slice(i + 1).some((b) => conflict(a, b))),
  ).toBe(false);
});
test("round visits are deduplicated across players and time-weighted before cutoff", () => {
  const p = { x: 50, y: 50, place: "site", hp: 100, yaw: 0 };
  const round = {
    frames: [
      { t: 0, players: [p, p] },
      { t: 4, players: [p, p] },
    ],
    side: 2,
    winner: 2,
    duration: 6,
    events: [],
  };
  const game: Replay = { map: "Map", names: [], me: 1, rounds: [round, round] };
  const result = heat(game, { ...defaults, until: 5 }, (p) => p);
  const site = result.sites.get("site")!;
  expect(site.first).toHaveLength(2);
  expect(site.seconds).toBe(20);
  expect(result.peak).toBe(10);
  expect(median(site.first)).toBe(0);
  expect(heat(game, { ...defaults, player: 10, until: 5 }, (p) => p).peak).toBe(
    5,
  );
  expect(heat(game, { ...defaults, side: 3 }, (p) => p).peak).toBe(0);
  expect(tint(0)[2]).toBeGreaterThan(tint(0)[0]);
  expect(tint(1)[0]).toBeGreaterThan(tint(1)[2]);
});
test("fixed coordinates in film and comparison and correct Nuke level boundary", () => {
  const replay: Replay = { map: "Mirage", rounds: [], me: 0, names: [] };
  const origin = { x: -3230, y: 1713 };
  const midpoint = { x: origin.x + 2560, y: origin.y - 2560 };
  expect(transform([replay])(midpoint)).toEqual({ x: 500, y: 450 });
  expect(transform([replay, replay])(midpoint)).toEqual(
    transform([replay])(midpoint),
  );
  expect(visible("upper", { z: -495 })).toBe(true);
  expect(visible("lower", { z: -495 })).toBe(false);
  expect(visible("lower", { z: -496 })).toBe(true);
  expect(visible("lower", {})).toBe(false);
  expect(calibration("Overpass")).toEqual([-4831, 1781, 5.2, false]);
  expect(calibration("__proto__")).toBeUndefined();
});
test("a shared zone is marked in one place in both views", () => {
  const game: Replay = {
    map: "Nuke",
    me: 0,
    names: [],
    rounds: [
      {
        frames: [
          {
            t: 0,
            players: [
              { x: 80, y: 55, z: -100, hp: 100, yaw: 0, place: "site" },
              { x: 120, y: 55, z: -650, hp: 100, yaw: 0, place: "site" },
            ],
          },
        ],
        side: 3,
        duration: 2,
        winner: 2,
        events: [],
      },
    ],
  };
  const top = heat(game, defaults, (p) => p, "upper"),
    bottom = heat(game, defaults, (p) => p, "lower");
  expect(top.sites.get("site")!.first[0].player).toBe(0);
  expect(bottom.sites.get("site")!.first[0].player).toBe(1);
  expect(sharedSites([top, bottom]).get("site")).toEqual({ x: 100, y: 55 });
});
test("contact uses the same opposing pair in both views and ignores friendly damage", () => {
  const player = { x: 120, y: 90, hp: 100, yaw: 0, place: "ours" };
  const other = { ...player, x: 480, place: "theirs" };
  const hit = {
    kind: "hit" as const,
    t: 1,
    x: 120,
    y: 90,
    by: 0,
    target: 1,
    amount: 10,
    dest: other,
  };
  const game: Replay = {
    map: "Test",
    me: 0,
    names: [],
    rounds: [
      {
        duration: 8,
        side: 3,
        winner: 2,
        frames: [{ t: 0, players: [player, player, null, null, null, other] }],
        events: [
          hit,
          { ...hit, target: 5, t: 2, amount: 0 },
          { ...hit, t: 4, target: 5 },
          { ...hit, t: 6, target: 5, by: 1 },
        ],
      },
    ],
  };
  const f = { ...defaults, kind: "contact" as const };
  const own = heat(game, f, (p) => p),
    enemy = heat(game, { ...f, group: 1 }, (p) => p);
  expect(own.sites.get("ours")?.first).toMatchObject([
    { player: 0, opponent: 5, t: 4, initiator: 0 },
  ]);
  expect(enemy.sites.get("theirs")?.first).toMatchObject([
    { player: 5, opponent: 0, t: 4, initiator: 0 },
  ]);
  expect(heat(game, { ...f, until: 3 }, (p) => p).peak).toBe(0);
  expect(heat(game, { ...f, player: 1 }, (p) => p).peak).toBe(0);
});
test("arrows require repeated, consistent movement and stay off by default", () => {
  const rd = (sign: number) => ({
    side: 2,
    winner: 3,
    events: [],
    duration: 1,
    frames: Array.from({ length: 16 }, (_, j) => ({
      t: j / 16,
      players: [
        { x: sign === 1 ? 75 + j * 3 : 120 - j * 3, y: 89, hp: 100, yaw: 0 },
      ],
    })),
  });
  const game: Replay = {
    map: "test",
    names: [],
    rounds: [rd(1), rd(1)],
    me: 0,
  };
  const f = { ...defaults, arrows: true };
  expect(heat(game, defaults, (p) => p).arrows).toHaveLength(0);
  expect(heat(game, f, (p) => p).arrows[0].angle).toBe(0);
  expect(
    heat({ ...game, rounds: [rd(1), rd(-1)] }, f, (p) => p).arrows,
  ).toHaveLength(0);
  expect(heat({ ...game, rounds: [rd(1)] }, f, (p) => p).arrows).toHaveLength(
    0,
  );
});

test("contrast heat scale never gets darker as the sample density rises", () => {
  let prior = [0, 0, 0];
  for (let i = 0; i <= 256; i++) {
    const color = tint(i / 256, brightRamp);
    expect(color.every((v, channel) => v >= prior[channel])).toBe(true);
    prior = color;
  }
  expect(prior[0]).toBe(255);
});
