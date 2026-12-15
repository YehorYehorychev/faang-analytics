import { maps, floorCut, W, H, type Level } from "./map";
import type { Side } from "./sides";
export type XY = { x: number; y: number };
export const drawingTools = [
  "drawPlayer",
  "drawPen",
  "drawArrow",
  "drawSmoke",
  "drawFire",
  "drawFlash",
  "drawHe",
] as const;
export type Drawing = (typeof drawingTools)[number];
export type Shape = {
  kind: Drawing;
  points: XY[];
  slot?: number;
  smokeSide?: Side;
};
export type Sheet = {
  side?: number;
  map: string;
  level: Level;
  title: string;
  items: Shape[];
};
export const storageKey = "faang-strategies-v1";
export const maxItems = 240;
const inside = (p: XY) =>
  p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.y) &&
  p.x >= 0 &&
  p.x <= W &&
  p.y >= 0 &&
  p.y <= H;
export function validShape(item: Shape) {
  return (
    item &&
    drawingTools.includes(item.kind) &&
    (item.smokeSide === undefined ||
      (item.kind === "drawSmoke" &&
        (item.smokeSide === 2 || item.smokeSide === 3))) &&
    (item.kind !== "drawPlayer" ||
      (Number.isInteger(item.slot) && item.slot! >= 0 && item.slot! < 10)) &&
    Array.isArray(item.points) &&
    item.points.length >= 1 &&
    item.points.length <= 2048 &&
    item.points.every(inside)
  );
}
function validSheet(sheet: Sheet) {
  return (
    sheet &&
    (sheet.side === undefined || sheet.side === 2 || sheet.side === 3) &&
    typeof sheet.map === "string" &&
    Object.hasOwn(maps, sheet.map) &&
    (floorCut(sheet.map) == null
      ? sheet.level === "all"
      : ["upper", "lower"].includes(sheet.level)) &&
    typeof sheet.title === "string" &&
    sheet.title.trim().length > 0 &&
    sheet.title.length <= 52 &&
    Array.isArray(sheet.items) &&
    sheet.items.length <= maxItems + 10 &&
    sheet.items.every(validShape)
  );
}
export function readSheets(): Sheet[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(storageKey) ?? "[]",
    );
    return Array.isArray(parsed) ? parsed.filter(validSheet) : [];
  } catch {
    return [];
  }
}
export function sameSheet(a: Sheet, b: Sheet) {
  return a.title === b.title && a.map === b.map && a.level === b.level;
}
export function storeSheet(sheet: Sheet, remove = false) {
  if (!validSheet(sheet)) return false;
  const list = readSheets().filter((s) => !sameSheet(sheet, s));
  if (!remove) list.unshift(sheet);
  try {
    localStorage.setItem(storageKey, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
export function place(items: Shape[], shape: Shape) {
  const rest =
    shape.kind === "drawPlayer"
      ? items.filter((s) => s.kind !== "drawPlayer" || s.slot !== shape.slot)
      : items;
  return rest.length >= maxItems ? items : [...rest, shape];
}
export type History = { list: Shape[][]; at: number };
export const empty: History = { list: [[]], at: 0 };
export function changeHistory(state: History, next: Shape[] | 1 | -1): History {
  if (typeof next === "number")
    return {
      ...state,
      at: Math.min(state.list.length - 1, Math.max(0, state.at + next)),
    };
  if (next === state.list[state.at]) return state;
  const list = [...state.list.slice(0, state.at + 1), next].slice(-41);
  return { list, at: list.length - 1 };
}
