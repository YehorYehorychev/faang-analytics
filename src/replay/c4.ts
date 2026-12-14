import type { T } from "../i18n";
import type { Point, Replay, Round } from "./types";
import { c4At } from "./motion";
import icon from "../icons/cs2/equipment/c4.svg?raw";

export function c4Description(game: Replay, round: Round, time: number, t: T) {
  const state = c4At(round, time);
  if (state?.carrier != null)
    return (
      t("carryingC4") +
      " " +
      (state.carrier + 1) +
      " · " +
      game.names[state.carrier]
    );
  return state?.dropped ? t("droppedC4") : "";
}

// The same 32x32 single-path silhouette as the inventory. Decode once,
// synchronously so paused replays include the glyph on their first paint.
let glyph: Path2D | undefined;
export function drawC4(
  ctx: CanvasRenderingContext2D,
  point: Point,
  unit: number,
  loose: boolean,
) {
  glyph ??= new Path2D(
    new DOMParser()
      .parseFromString(icon, "image/svg+xml")
      .querySelector("path")!
      .getAttribute("d")!,
  );
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.scale(unit, unit);
  if (!loose) {
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#080e18";
    ctx.stroke();
    ctx.fillStyle = "#341521";
    ctx.fill();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = "#ff6578";
    ctx.stroke();
  }
  const width = loose ? 29 : 16;
  ctx.translate(-width / 2, -width / 2);
  ctx.scale(width / 32, width / 32);
  if (loose) {
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#080e18";
    ctx.stroke(glyph);
  }
  ctx.fillStyle = loose ? "#ff5164" : "#fff";
  ctx.fill(glyph, "evenodd");
  ctx.restore();
}
