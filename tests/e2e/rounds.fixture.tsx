import { createRoot } from "react-dom/client";
import { Dialog } from "../../src/ui";
import type { Replay } from "../../src/replay/types";
import SyncView from "../../src/replay/SyncView";
import { Heatmaps } from "../../src/replay/Viewer";
import "../../src/dashboard.css";
// Deterministic test-only input for unequal round counts and overtime.
function make(n: number, me: number): Replay {
  return {
    map: "mirage",
    me,
    names: Array.from({ length: 10 }, (_, i) => "P" + i),
    rounds: Array.from({ length: n }, (_, i) => {
      const duration = i === 1 ? 7 : i === n - 1 ? 115 : 51;
      const players = Array.from({ length: 10 }, (_, j) => ({
        x: -1100 + j * 85,
        y: -150 + i * 10,
        yaw: 20,
        hp: 100,
      }));
      return {
        winner: 2,
        limit: 115,
        side: i < 12 ? 3 : 2,
        duration,
        events: [],
        frames: [
          {
            t: 0,
            players: players.map((p, j) => ({ ...p, c4: i === 1 && j === 5 })),
            droppedC4: i === n - 1 ? { x: -500, y: 300, z: 0 } : undefined,
          },
          {
            t: duration,
            players: players.map((p) => ({ ...p, y: p.y + 500 })),
          },
        ],
      };
    }),
  };
}
const a = make(17, 0),
  b = make(28, 3);
const props = { a, b, titles: ["Win", "Loss"] };
export function show(which: string) {
  const host = document.createElement("div");
  document.body.append(host);
  createRoot(host).render(
    <Dialog title="Review test" wide close={() => {}}>
      {which === "heat" ? (
        <Heatmaps {...props} onJump={() => {}} />
      ) : (
        <SyncView {...props} />
      )}
    </Dialog>,
  );
}
