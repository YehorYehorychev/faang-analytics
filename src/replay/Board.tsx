import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
  type KeyboardEvent as Key,
  type PointerEvent as Pointer,
} from "react";
import {
  ArrowUpRight,
  PenLine,
  Users,
  Undo2,
  Redo2,
  Trash2,
  Eraser,
  Save,
  Check,
  X,
} from "lucide-react";
import { useUI } from "../ui";
import { Token, SideEmblem } from "./Hud";
import { playerSide, sideColor, squadStyle, type Side } from "./sides";
import { previewEffect } from "./radar";
import { H, W, rect, calibration, type Level } from "./map";
import {
  drawingTools,
  empty,
  place,
  changeHistory,
  readSheets,
  sameSheet,
  storeSheet,
  type History,
  type Shape,
  type XY,
} from "./strategies";
import "./board.css";

const playerRadius = 19,
  playerStroke = 4;

const tools = {
  drawPen: PenLine,
  drawArrow: ArrowUpRight,
  drawPlayer: Users,
  drawErase: Eraser,
};
const utility = {
  drawSmoke: ["SM", "smoke"],
  drawFire: ["MO", "burn"],
  drawFlash: ["FB", "flash"],
  drawHe: ["HE", "he"],
} as const;
const previews = new Map<string, string>();
type Tool = keyof typeof tools | keyof typeof utility;
export function useBoard(
  scope: string,
  enabled: boolean,
  side: number,
  initial: Tool = "drawPen",
) {
  const [sheets, setSheets] = useState<Record<string, History>>({});
  const [tool, setTool] = useState<Tool>(initial);
  const [slot, select] = useState(0);
  const [owner, choose] = useState<{ scope: string; side: Side }>();
  const smokeSide = owner?.scope === scope ? owner.side : playerSide(side, 0);
  const { list, at } = sheets[scope] ?? empty;
  const change = useCallback(
    (op: Shape[] | 1 | -1) =>
      setSheets((prev) => ({
        ...prev,
        [scope]: changeHistory(prev[scope] ?? empty, op),
      })),
    [scope],
  );
  useEffect(() => {
    if (!enabled) return;
    function key(e: KeyboardEvent) {
      if (
        document.querySelector(".guidePanel[open]") ||
        !(e.metaKey || e.ctrlKey) ||
        e.altKey ||
        e.code !== "KeyZ" ||
        (e.target as HTMLElement)?.closest("input,textarea,[contenteditable]")
      )
        return;
      e.preventDefault();
      change(e.shiftKey ? 1 : -1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [enabled, change]);
  function load(target: string, items: Shape[]) {
    setSheets((prev) => ({
      ...prev,
      [target]: changeHistory(prev[target] ?? empty, items),
    }));
  }
  return {
    load,
    items: list[at],
    undo: at > 0,
    redo: at < list.length - 1,
    change,
    tool,
    setTool,
    slot,
    select,
    side,
    smokeSide,
    chooseSmoke: (side: Side) => choose({ scope, side }),
    scope,
  };
}
type Board = ReturnType<typeof useBoard>;
export function Toolbar({
  board,
  children,
}: {
  board: Board;
  children?: ReactNode;
}) {
  const { t } = useUI();
  return (
    <div className="inkTools" role="group" aria-label={t("drawMode")}>
      {[...drawingTools, "drawErase" as const].map((key) => {
        const Icon = key in tools ? tools[key as keyof typeof tools] : null;
        return (
          <button
            type="button"
            key={key}
            data-tool={key}
            title={t(key)}
            aria-label={t(key)}
            aria-pressed={key === board.tool}
            onClick={() => board.setTool(key)}
          >
            {Icon ? (
              <Icon size={20} />
            ) : (
              <Token id={utility[key as keyof typeof utility][0]} />
            )}
          </button>
        );
      })}
      <span className="inkDivider" />
      {(
        [
          ["drawUndo", Undo2, !board.undo],
          ["drawRedo", Redo2, !board.redo],
          ["drawClear", Trash2, !board.items.length],
        ] as const
      ).map(([key, Icon, disabled]) => (
        <button
          key={key}
          type="button"
          data-tool={key}
          title={t(key)}
          aria-label={t(key)}
          disabled={disabled}
          onClick={() =>
            board.change(key === "drawClear" ? [] : key === "drawUndo" ? -1 : 1)
          }
        >
          <Icon size={17} />
        </button>
      ))}
      {children}
    </div>
  );
}
export function Roster({ board, names }: { board: Board; names?: string[] }) {
  const { t } = useUI();
  const { side } = board;
  if (board.tool === "drawSmoke")
    return (
      <div className="smokePicker" role="group" aria-label={t("smokeTeam")}>
        <span>{t("smokeTeam")}</span>
        {([3, 2] as const).map((value) => (
          <button
            key={value}
            type="button"
            style={{ color: sideColor(value) }}
            aria-pressed={board.smokeSide === value}
            onClick={() => board.chooseSmoke(value)}
          >
            <SideEmblem side={value} />
            {value === 3 ? "CT" : "T"}
            {board.smokeSide === value && (
              <Check size={15} aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
    );
  return (
    <div className="inkRoster" title={t("playerTip")} style={squadStyle(side)}>
      {[0, 1].map((team) => (
        <div key={team}>
          <strong>
            <SideEmblem side={team ? 5 - side : side} />
            {(side === 3) === (team === 0) ? "CT" : "T"}
          </strong>
          {Array.from({ length: 5 }, (_, i) => team * 5 + i).map((i) => {
            const label =
              i +
              1 +
              " · " +
              (names?.[i] ?? t("drawPlayer")) +
              " · " +
              (playerSide(side, i) === 3 ? "CT" : "T");
            return (
              <button
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={board.tool === "drawPlayer" && board.slot === i}
                key={i}
                onClick={() => {
                  board.setTool("drawPlayer");
                  board.select(i);
                }}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
const xy = (p: XY) => p.x + " " + p.y;
function Mark({
  side,
  shape,
  units,
  zoom,
}: {
  side: number;
  shape: Shape;
  units: number;
  zoom: number;
}) {
  const { kind, points, slot = 0 } = shape;
  const a = points[0],
    end = points.at(-1)!;
  if (kind === "drawPen" || kind === "drawArrow") {
    let d = "M" + xy(a);
    if (kind === "drawArrow") {
      const angle = Math.atan2(end.y - a.y, end.x - a.x),
        l = Math.min(25, Math.hypot(end.y - a.y, end.x - a.x) * 0.48);
      const tip = (r: number) =>
        xy({
          x: end.x - l * Math.cos(angle + r),
          y: end.y - l * Math.sin(angle + r),
        });
      d +=
        " L" + xy(end) + " M" + tip(-0.48) + " L" + xy(end) + " L" + tip(0.48);
    } else {
      for (let i = 1; i < points.length - 1; i++) {
        const p = points[i],
          q = points[i + 1];
        d +=
          " Q" + xy(p) + " " + xy({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      }
      d += " L" + xy(end);
    }
    return (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} stroke="transparent" strokeWidth={24} />
        <path d={d} stroke="#171305" strokeWidth={10} opacity={0.8} />
        <path d={d} stroke="#ffe469" strokeWidth={6} />
      </g>
    );
  }
  if (kind === "drawPlayer")
    return (
      <g
        transform={
          "translate(" + xy(a) + ") scale(" + 1 / Math.sqrt(zoom) + ")"
        }
      >
        <circle r={29} fill="transparent" />
        <circle
          r={playerRadius}
          fill={sideColor(playerSide(side, slot))}
          stroke="#07111c"
          strokeWidth={playerStroke}
        />
        <text
          fill="#07111c"
          textAnchor="middle"
          y={8}
          fontSize={23}
          fontWeight="850"
        >
          {slot + 1}
        </text>
      </g>
    );
  const effect = utility[kind][1];
  const id = [effect, units, shape.smokeSide].join(":");
  if (!previews.has(id))
    previews.set(id, previewEffect(effect, units, shape.smokeSide));
  return (
    <g transform={"translate(" + xy(a) + ")"}>
      <image
        x={-100}
        y={-100}
        width={200}
        height={200}
        href={previews.get(id)}
        pointerEvents="none"
      />
      <circle
        r={Math.max(
          24,
          effect === "smoke"
            ? 160 * units
            : effect === "burn"
              ? 130 * units
              : 31,
        )}
        fill="transparent"
      />
    </g>
  );
}
type Stroke = { id: number; shape: Shape; replace?: number };
export function DrawingLayer({
  board,
  map,
  level,
  dx = 0,
  dy = 0,
  zoom = 1,
}: {
  board: Board;
  map: string;
  level: Level;
  dx?: number;
  dy?: number;
  zoom?: number;
}) {
  const { t } = useUI();
  const units = rect(map, level).size / 1024 / (calibration(map)?.[2] ?? 5);
  const root = useRef<SVGGElement>(null);
  const [stroke, preview] = useState<Stroke | null>(null);
  const { items, tool } = board;
  const point = (e: Pointer<SVGSVGElement>) => {
    const m = root.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: Math.round(p.x), y: Math.round(p.y) };
  };
  function boundPlayer(p: XY) {
    // Reserve a complete marker both in the current viewport and after a zoom reset.
    const radius = playerRadius + playerStroke / 2 + 1;
    const inset = radius * Math.sqrt(zoom);
    function limit(position: number, size: number, offset: number) {
      const min = Math.max(radius, Math.ceil((inset - offset) / zoom));
      const max = Math.min(
        size - radius,
        Math.floor((size - offset - inset) / zoom),
      );
      return Math.min(max, Math.max(min, position));
    }
    return { x: limit(p.x, W, dx), y: limit(p.y, H, dy) };
  }
  function down(e: Pointer<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0 || stroke) return;
    const p = point(e);
    if (
      p.x * zoom + dx < 0 ||
      p.y * zoom + dy < 0 ||
      p.x * zoom + dx > W ||
      p.y * zoom + dy > H
    )
      return;
    const target = (e.target as Element).closest("[data-shape]");
    const index = target ? Number(target.getAttribute("data-shape")) : -1;
    if (tool === "drawErase") {
      if (index >= 0) board.change(items.filter((_, i) => i !== index));
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const hit = items[index];
    const move =
      hit &&
      (tool === "drawPlayer" || hit.kind === tool) &&
      hit.kind !== "drawPen" &&
      hit.kind !== "drawArrow";
    const shape: Shape = move
      ? hit
      : {
          kind: tool,
          points: [tool === "drawPlayer" ? boundPlayer(p) : p],
          ...(tool === "drawPlayer" ? { slot: board.slot } : {}),
          ...(tool === "drawSmoke" ? { smokeSide: board.smokeSide } : {}),
        };
    if (shape.slot != null) board.select(shape.slot);
    preview({ id: e.pointerId, shape, replace: move ? index : undefined });
  }
  function move(e: Pointer<SVGSVGElement>, end = false) {
    if (!stroke || stroke.id !== e.pointerId) return;
    const { shape, replace } = stroke,
      p = shape.kind === "drawPlayer" ? boundPlayer(point(e)) : point(e);
    p.x = Math.max(0, Math.min(W, p.x));
    p.y = Math.max(0, Math.min(H, p.y));
    const line = shape.kind === "drawPen",
      first = shape.points[0],
      last = shape.points.at(-1)!;
    if (line && !end && Math.hypot(p.x - last.x, p.y - last.y) < 2) return;
    const points = line
      ? [...shape.points.slice(0, 2047), p]
      : shape.kind === "drawArrow"
        ? [first, p]
        : [p];
    const next = { ...shape, points };
    if (!end) {
      preview({ ...stroke, shape: next });
      return;
    }
    preview(null);
    if (
      shape.kind === "drawArrow" &&
      Math.hypot(p.x - first.x, p.y - first.y) < 5
    )
      return;
    commit(next, replace);
  }
  function commit(next: Shape, replace?: number) {
    const nextItems = place(
      items.filter((_, i) => i !== replace),
      next,
    );
    board.change(nextItems);
    if (next.kind === "drawPlayer" && replace == null) {
      const free = Array.from(
        { length: 10 },
        (_, i) => (i + board.slot + 1) % 10,
      ).find((i) => !nextItems.some((v) => v.slot === i));
      if (free != null) board.select(free);
    }
  }
  // Keep the keyboard cursor in viewport coordinates so it remains visible after zooming.
  const [cursor, setCursor] = useState({ x: W / 2, y: H / 2 });
  const [keyboard, setKeyboard] = useState(false);
  const [draft, setDraft] = useState<XY[]>([]);
  const spot = boundPlayer({
    x: Math.round((cursor.x - dx) / zoom),
    y: Math.round((cursor.y - dy) / zoom),
  });
  const line = tool === "drawArrow" || tool === "drawPen";
  function keyDown(e: Key<SVGSVGElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || stroke) return;
    const delta = e.shiftKey ? 2 : 16;
    const x = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
    const y = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
    if (x || y) {
      const limit = (a: number, size: number) =>
        Math.min(size - 24, Math.max(24, a));
      setCursor({
        x: limit(cursor.x + x * delta, W),
        y: limit(cursor.y + y * delta, H),
      });
      if (tool === "drawPen" && draft.length && draft.length < 2047)
        setDraft([...draft, spot]);
    } else if (tool === "drawPlayer" && /^[0-9]$/.test(e.key)) {
      board.select((Number(e.key) + 9) % 10);
    } else if (e.key === "Escape" && draft.length) {
      setDraft([]);
    } else if (["Enter", " ", "Backspace", "Delete"].includes(e.key)) {
      if (!e.repeat) {
        if (
          tool === "drawErase" ||
          e.key === "Delete" ||
          e.key === "Backspace"
        ) {
          const screen = new DOMPoint(spot.x, spot.y).matrixTransform(
            root.current!.getScreenCTM()!,
          );
          const hit = document
            .elementFromPoint(screen.x, screen.y)
            ?.closest("[data-shape]");
          if (hit && root.current?.contains(hit))
            board.change(
              items.filter(
                (_, i) => i !== Number(hit.getAttribute("data-shape")),
              ),
            );
          setDraft([]);
        } else if (tool === "drawArrow" || tool === "drawPen") {
          if (!draft.length) setDraft([spot]);
          else {
            if (
              Math.hypot(spot.x - draft[0].x, spot.y - draft[0].y) >= 5 ||
              draft.length > 1
            )
              commit({ kind: tool, points: [...draft, spot] });
            setDraft([]);
          }
        } else {
          commit({
            kind: tool,
            points: [spot],
            ...(tool === "drawPlayer" ? { slot: board.slot } : {}),
            ...(tool === "drawSmoke" ? { smokeSide: board.smokeSide } : {}),
          });
        }
      }
    } else return;
    setKeyboard(true);
    e.preventDefault();
    e.stopPropagation();
  }
  const cursorLabel =
    t(tool) + (tool === "drawPlayer" ? " " + (board.slot + 1) : "");
  return (
    <>
      <svg
        className="inkCanvas"
        tabIndex={0}
        role="application"
        onKeyDown={keyDown}
        onFocus={(e) => setKeyboard(e.currentTarget.matches(":focus-visible"))}
        onBlur={() => {
          setKeyboard(false);
          setDraft([]);
        }}
        viewBox={"0 0 " + W + " " + H}
        aria-label={cursorLabel}
        aria-description={t("boardKeyboard")}
        data-mode={tool}
        onPointerDown={(e) => {
          setKeyboard(false);
          setDraft([]);
          down(e);
        }}
        onPointerMove={(e) => move(e)}
        onPointerUp={(e) => move(e, true)}
        onPointerCancel={() => preview(null)}
        onLostPointerCapture={() => preview(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg width={W} height={H} overflow="hidden">
          <g
            ref={root}
            transform={"translate(" + dx + " " + dy + ") scale(" + zoom + ")"}
          >
            {items
              .map((shape, i) => ({ shape, i }))
              .sort(
                (a, b) =>
                  Number(a.shape.kind === "drawPlayer") -
                  Number(b.shape.kind === "drawPlayer"),
              )
              .map(
                ({ shape, i }) =>
                  i !== stroke?.replace && (
                    <g key={i} data-shape={i} data-kind={shape.kind}>
                      {shape.kind === "drawSmoke" && (
                        <title>
                          {t("drawSmoke")}
                          {shape.smokeSide &&
                            (shape.smokeSide === 3 ? " · CT" : " · T")}
                        </title>
                      )}
                      <Mark
                        side={board.side}
                        zoom={zoom}
                        units={units}
                        shape={shape}
                      />
                    </g>
                  ),
              )}
            {keyboard && draft.length > 0 && line && (
              <g pointerEvents="none">
                <Mark
                  side={board.side}
                  zoom={zoom}
                  units={units}
                  shape={{ kind: tool, points: [...draft, spot] }}
                />
              </g>
            )}
            {stroke && (
              <Mark
                side={board.side}
                zoom={zoom}
                units={units}
                shape={stroke.shape}
              />
            )}
          </g>
          {keyboard && (
            <g
              transform={
                "translate(" +
                xy({ x: spot.x * zoom + dx, y: spot.y * zoom + dy }) +
                ")"
              }
              pointerEvents="none"
              fill="none"
            >
              <circle r="15" stroke="#080f19" strokeWidth="9" />
              <circle r="15" stroke="#fff" strokeWidth="4" />
              <circle r="3" fill="#fff" stroke="#111" strokeWidth="2" />
            </g>
          )}
        </svg>
      </svg>
      {keyboard && (
        <span
          className="cursorKeys"
          data-below={spot.y * zoom + dy < H * 0.32}
          role="status"
        >
          {cursorLabel} · {t("keyMove")} ·{" "}
          {t(
            draft.length
              ? "keyFinish"
              : line
                ? "keyStart"
                : tool === "drawErase"
                  ? "keyErase"
                  : "keyPlace",
          )}
          <span className="statLabel">
            {" "}
            X {spot.x}, Y {spot.y}
          </span>
        </span>
      )}
    </>
  );
}
export function SaveSheet({
  side,
  items,
  map,
  level,
  initial = "",
  onSaved,
  close,
}: {
  side: number;
  items: Shape[];
  map: string;
  level: Level;
  initial?: string;
  onSaved: () => void;
  close?: () => void;
}) {
  const { t } = useUI();
  const [title, name] = useState(initial);
  const [status, report] = useState<"tacticSaved" | "tacticError" | null>(null);
  const [sheets, refresh] = useState(readSheets);
  const snapshot = JSON.stringify(items);
  useEffect(() => report(null), [snapshot, title]);
  const sheet = { title: title.trim(), map, level, items, side };
  const exists = sheets.some((s) => sameSheet(s, sheet));
  const label = t(exists ? "tacticUpdate" : "tacticSave");
  return (
    <div className="saveArea">
      <form
        className="saveScheme"
        onSubmit={(e) => {
          e.preventDefault();
          if (!items.length || !sheet.title) return;
          const ok = storeSheet(sheet);
          report(ok ? "tacticSaved" : "tacticError");
          if (ok) {
            refresh(readSheets());
            onSaved();
          }
        }}
      >
        <input
          type="text"
          maxLength={52}
          aria-label={t("tacticName")}
          placeholder={t("tacticName")}
          value={title}
          onChange={(e) => name(e.target.value)}
        />
        <button
          type="submit"
          className="saveBtn"
          aria-label={label}
          title={label}
          disabled={!items.length || !sheet.title}
        >
          {status === "tacticSaved" ? <Check size={17} /> : <Save size={17} />}
          <span>{label}</span>
        </button>
        {close && (
          <button
            type="button"
            className="icon"
            aria-label={t("close")}
            onClick={close}
          >
            <X size={17} />
          </button>
        )}
      </form>
      {status && <small role="status">{t(status)}</small>}
    </div>
  );
}
