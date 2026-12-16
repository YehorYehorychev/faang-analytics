import { useMapZoom, ZoomControls } from "./Zoom";
import { useState, useMemo, useLayoutEffect, useRef } from "react";
import { Trash2, Check, FolderOpen } from "lucide-react";
import { Dropdown, useUI } from "../ui";
import { maps, W, H } from "./map";
import { useField } from "./Field";
import { useBoard, DrawingLayer, Toolbar, Roster, SaveSheet } from "./Board";
import { readSheets, storeSheet, type Sheet } from "./strategies";
import "../dashboard.css";
import "./viewer.css";

const label = (name: string) =>
  name === "dust2" ? "Dust II" : name[0].toUpperCase() + name.slice(1);

export default function Tactics() {
  const { t } = useUI();
  const [map, pick] = useState("mirage");
  const [library, refresh] = useState(readSheets);
  const [pending, confirm] = useState<Sheet>();
  const [err, fail] = useState(false);
  const [opened, open] = useState<Sheet>();
  const ref = useRef<HTMLCanvasElement>(null);
  const field = useField(
    useMemo(() => ({ map, rounds: [], me: -1, names: [] }), [map]),
  );
  const key = map + "/" + field.level;
  const [sides, setSides] = useState<Record<string, number>>({});
  const board = useBoard(key, true, sides[key] ?? 3, "drawPlayer");
  const control = useMapZoom(false, board.tool);
  const { x, y, zoom } = control.view;
  const dx = W / 2 - x * zoom,
    dy = H / 2 - y * zoom;
  const [revision, update] = useState(0);
  const schemes = library.filter((s) => s.map === map);
  useLayoutEffect(() => {
    const c = ref.current!.getContext("2d")!;
    c.resetTransform();
    c.clearRect(0, 0, W * 2, H * 2);
    c.setTransform(2 * zoom, 0, 0, 2 * zoom, 2 * dx, 2 * dy);
    c.drawImage(field.bg, 0, 0, W, H);
  }, [field.bg, zoom, dx, dy]);
  function remove(sheet: Sheet) {
    if (pending !== sheet) {
      confirm(sheet);
      return;
    }
    if (!storeSheet(sheet, true)) {
      fail(true);
      return;
    }
    refresh(readSheets());
    confirm(undefined);
    fail(false);
    if (opened === sheet) open(undefined);
  }
  return (
    <div className="playbook">
      <div className="paper">
        <div className="paperHead">
          <Dropdown
            value={map}
            onChange={(e) => {
              control.reset();
              pick(e.target.value);
              board.setTool("drawPlayer");
              board.select(0);
              field.setFloor(e.target.value === "train" ? "lower" : "upper");
              confirm(undefined);
              open(undefined);
            }}
            aria-label={t("map")}
          >
            {Object.keys(maps)
              .sort()
              .map((m) => (
                <option key={m} value={m}>
                  {label(m)}
                </option>
              ))}
          </Dropdown>
          <ZoomControls control={control} />
          {field.caption}
        </div>
        <div className="mapStage" {...control.stage}>
          <canvas
            ref={ref}
            width={W * 2}
            height={H * 2}
            {...control.canvas}
            aria-label={label(map)}
          />
          <DrawingLayer
            zoom={zoom}
            dx={dx}
            dy={dy}
            map={map}
            level={field.level}
            key={key + board.tool}
            board={board}
          />
        </div>
        <div className="paperTools">
          <Toolbar board={board} />
          <Roster board={board} />
        </div>
      </div>
      <aside className="library">
        <h3>{t(board.tool)}</h3>
        <p>
          {t(
            board.tool === "drawSmoke"
              ? "smokeTip"
              : board.tool === "drawPlayer"
                ? "playerTip"
                : board.tool === "drawErase"
                  ? "eraseTip"
                  : board.tool === "drawPen" || board.tool === "drawArrow"
                    ? "penTip"
                    : "markerTip",
          )}
        </p>
        <details className="drawKeys">
          <summary>{t("guideControls")}</summary>
          <p>{t("boardKeyboard")}</p>
        </details>
        <SaveSheet
          key={key + revision}
          initial={
            opened?.map === map && opened.level === field.level
              ? opened.title
              : ""
          }
          map={map}
          level={field.level}
          items={board.items}
          side={board.side}
          onSaved={() => {
            refresh(readSheets());
            confirm(undefined);
          }}
        />
        <h3>
          <FolderOpen size={18} />
          {t("tacticList")} · {label(map)}
        </h3>
        <p>{t("tacticOnly")}</p>
        {schemes.length === 0 && <small>{t("tacticEmpty")}</small>}
        {schemes.map((sheet) => (
          <div key={sheet.level + sheet.title} className="savedRow">
            <button
              className="openPlan"
              onClick={() => {
                field.setFloor(sheet.level);
                const scope = map + "/" + sheet.level;
                setSides((prev) => ({ ...prev, [scope]: sheet.side ?? 3 }));
                board.load(scope, sheet.items);
                control.reset();
                open(sheet);
                update((n) => n + 1);
                confirm(undefined);
                board.setTool("drawPlayer");
              }}
            >
              <span>{sheet.title}</span>
              {sheet.level !== "all" && (
                <small>
                  {t(sheet.level === "upper" ? "upper" : "downstairs")}
                </small>
              )}
            </button>
            <button
              className="deletePlan"
              title={t("tacticDelete")}
              aria-label={
                t(pending === sheet ? "tacticDeleteSure" : "tacticDelete") +
                " " +
                sheet.title
              }
              onClick={() => remove(sheet)}
              onBlur={() => confirm(undefined)}
            >
              {pending === sheet ? (
                <>
                  <Check size={15} />
                  {t("tacticDeleteSure")}
                </>
              ) : (
                <Trash2 size={16} />
              )}
            </button>
          </div>
        ))}
        {err && <p role="alert">{t("tacticError")}</p>}
      </aside>
    </div>
  );
}
