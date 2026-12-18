import type {
  Marker,
  Replay,
  Round,
  Verification,
} from "../../src/replay/types";

export async function parse(
  file: File,
  expected: Verification,
  progress: (fraction: number) => void,
): Promise<Replay> {
  const data = await file.text();
  progress(0.5);
  if (data === "hold") await new Promise(() => {});
  if (data === "bad") throw Error("mismatch");
  const kill = (t: number, by: number, target: number): Marker => ({
    t,
    kind: "death",
    by,
    target,
    x: 0,
    y: 0,
  });
  const round = (side: number, place: string, events: Marker[]): Round => ({
    side,
    winner: 2,
    duration: 20,
    events,
    frames: events.map(({ t }) => ({
      t: t - 0.05,
      players: expected.names.map(() => ({
        place,
        hp: 100,
        yaw: 0,
        x: 0,
        y: 0,
      })),
    })),
  });
  const nuke = expected.map === "Nuke";
  if (data === "positions") {
    const rounds = Array.from({ length: 16 }, (_, n) => {
      const rd = round(n < 12 ? 3 : 2, "", []);
      rd.frames = [10, 15].map((t) => ({
        t,
        players: expected.names.map((_, i) => ({
          x: i * 150,
          y: 1000,
          hp: 100,
          yaw: 0,
          place:
            n === 0
              ? ["LongA", "ShortStairs", "BombsiteA", "MidDoors", "BombsiteB"][
                  i % 5
                ]
              : "BombsiteB",
        })),
      }));
      return rd;
    });
    return { map: expected.map, me: 0, names: expected.names, rounds };
  }
  const rounds = [
    round(2, nuke ? "Outside" : "TopofMid", [
      kill(2, 0, 5),
      kill(4, 0, 8),
      kill(9, 6, 0),
      kill(14, 2, 6),
    ]),
    round(3, nuke ? "Heaven" : "SnipersNest", [kill(5, 0, 6)]),
    round(2, "TRamp", [kill(4, 2, 8), kill(6, 9, 0)]),
  ];
  if (nuke) rounds.push(round(2, "Outside", [kill(6, 0, 8)]));
  return { map: expected.map, me: 0, names: expected.names, rounds };
}
