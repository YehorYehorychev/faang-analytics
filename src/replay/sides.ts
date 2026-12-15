import type { CSSProperties } from "react";

export type Side = 2 | 3;

// Slots are persistent team identities. Sides can change every round.
export function playerSide(first: number, slot: number): Side | undefined {
  if (
    (first !== 2 && first !== 3) ||
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= 10
  )
    return undefined;
  return slot < 5 ? first : first === 3 ? 2 : 3;
}

export const sideColor = (side?: Side) =>
  side === 3 ? "#63caff" : side === 2 ? "#ffca54" : "#d6dae1";

export function squadStyle(first: number) {
  return {
    "--first-squad": sideColor(playerSide(first, 0)),
    "--second-squad": sideColor(playerSide(first, 5)),
  } as CSSProperties;
}

const clouds = {
  ct: { base: "#b5dcf6", light: "#edf8ff", edge: "#9be0ff" },
  t: { base: "#efd397", light: "#fff2c8", edge: "#ffdc7a" },
  unknown: { base: "#c1c4c8", light: "#eeeeee", edge: "#dedede" },
};
export const smokePaint = (side?: Side) =>
  side === 3 ? clouds.ct : side === 2 ? clouds.t : clouds.unknown;
