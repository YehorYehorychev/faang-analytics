import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as Ptr,
  type KeyboardEvent as Key,
  type MouseEvent,
} from "react";
import { Hand, Minus, Plus } from "lucide-react";
import { useUI } from "../ui";
import { W, H } from "./map";
const whole = { x: W / 2, y: H / 2, zoom: 1 };
const clamp = (v: number, max: number, zoom: number) =>
  Math.max(max / (2 * zoom), Math.min(max - max / (2 * zoom), v));
function frame(x: number, y: number, zoom: number) {
  return { x: clamp(x, W, zoom), y: clamp(y, H, zoom), zoom };
}
function local(el: Element, e: { clientX: number; clientY: number }) {
  const r = el.getBoundingClientRect(),
    scale = Math.min(r.width / W, r.height / H);
  const x = (e.clientX - r.left - r.width / 2) / scale,
    y = (e.clientY - r.top - r.height / 2) / scale;
  return {
    x,
    y,
    scale,
    inside: scale > 0 && Math.abs(x) <= W / 2 && Math.abs(y) <= H / 2,
  };
}
export function useMapZoom(tracking: boolean, tool?: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, set] = useState(whole);
  const [hand, toggle] = useState(false);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const { zoom } = view;
  const canPan = zoom > 1 && !tracking && (!tool || hand);
  const reset = () => {
    set(whole);
    toggle(false);
    drag.current = null;
  };
  const pan = (x: number, y: number) =>
    set((v) => frame(v.x + x / v.zoom, v.y + y / v.zoom, v.zoom));
  const resize = (value: number, x = 0, y = 0) => {
    const z = Math.min(4, Math.max(1, Math.round(value * 20) / 20));
    if (z === 1) {
      reset();
      return;
    }
    set((v) =>
      frame(v.x + x * (1 / v.zoom - 1 / z), v.y + y * (1 / v.zoom - 1 / z), z),
    );
  };
  useLayoutEffect(() => {
    toggle(false);
  }, [tool]);
  useLayoutEffect(() => {
    const stage = ref.current;
    if (!stage) return;
    function wheel(e: WheelEvent) {
      if (!stage || e.metaKey || e.ctrlKey || !e.deltaY || e.buttons) return;
      const { x, y, inside } = local(stage, e);
      if (!inside || (zoom === 1 && e.deltaY > 0)) return;
      e.preventDefault();
      const step = Math.max(
        0.05,
        Math.min(0.4, Math.abs(e.deltaY) * (e.deltaMode ? 0.08 : 0.0025)),
      );
      resize(zoom - Math.sign(e.deltaY) * step, x, y);
    }
    stage.addEventListener("wheel", wheel, { passive: false });
    return () => stage.removeEventListener("wheel", wheel);
  }, [zoom]);
  return {
    view,
    hand,
    toggle,
    tool,
    reset,
    resize,
    center: (x: number, y: number) => set((v) => frame(x, y, v.zoom)),
    stage: {
      ref,
      "data-hand": !!tool && canPan,
      onPointerDownCapture: (e: Ptr<HTMLDivElement>) => {
        if (
          (e.target as Element).closest("button") ||
          !e.isPrimary ||
          !canPan ||
          e.button !== 0
        )
          return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      },
      onLostPointerCapture: () => {
        drag.current = null;
      },
      onPointerMove: (e: Ptr<HTMLDivElement>) => {
        const last = drag.current;
        if (!last || last.id !== e.pointerId || !canPan) return;
        const { scale } = local(e.currentTarget, e);
        if (scale)
          pan((last.x - e.clientX) / scale, (last.y - e.clientY) / scale);
        last.x = e.clientX;
        last.y = e.clientY;
      },
    },
    canvas: {
      tabIndex: 0,
      className:
        zoom === 1
          ? tool
            ? ""
            : "zoomable"
          : tracking
            ? "tracking"
            : canPan
              ? "pannable"
              : "",
      onClick: (e: MouseEvent<HTMLCanvasElement>) => {
        if (tool || e.detail > 1) return;
        const { x, y, inside } = local(e.currentTarget, e);
        if (!inside) return;
        if (zoom === 1) set(frame(whole.x + x, whole.y + y, 2));
        else if (tracking) reset();
      },
      onKeyDown: (e: Key<HTMLCanvasElement>) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "+" || e.key === "=") resize(zoom + 0.25);
        else if (e.key === "-") resize(zoom - 0.25);
        else if (e.key === "0") reset();
        else if (
          canPan &&
          ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
        )
          pan(
            60 *
              (Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")),
            60 * (Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")),
          );
        else return;
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}
export function ZoomControls({
  control: c,
  label = "",
}: {
  control: ReturnType<typeof useMapZoom>;
  label?: string;
}) {
  const { t } = useUI(),
    z = c.view.zoom;
  const hint = z === 1 ? t("zoomIn") : t("zoomReset");
  return (
    <div
      className="zoomRail"
      role="group"
      aria-label={(label + " " + t("zoom")).trim()}
    >
      {c.tool && (
        <button
          type="button"
          disabled={z === 1}
          aria-pressed={c.hand}
          title={t("dragMap")}
          aria-label={t("dragMap")}
          onClick={() => c.toggle(!c.hand)}
        >
          <Hand size={16} />
        </button>
      )}
      <button
        type="button"
        aria-label={t("zoomOut")}
        title={t("zoomOut")}
        disabled={z === 1}
        onClick={() => c.resize(z - 0.25)}
      >
        <Minus size={16} />
      </button>
      <input
        type="range"
        min="1"
        max="4"
        step=".05"
        aria-label={(label + " " + t("zoom")).trim()}
        aria-valuetext={Math.round(z * 100) + "%"}
        style={{ backgroundSize: ((z - 1) / 3) * 100 + "% 5px, 100% 5px" }}
        value={z}
        onChange={(e) => c.resize(+e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <button
        type="button"
        aria-label={t("zoomIn")}
        title={t("zoomIn")}
        disabled={z === 4}
        onClick={() => c.resize(z + 0.25)}
      >
        <Plus size={16} />
      </button>
      <button
        type="button"
        className="magnify"
        title={hint}
        aria-label={Math.round(z * 100) + "% · " + hint}
        aria-pressed={z > 1}
        onClick={() => (z === 1 ? c.resize(2) : c.reset())}
      >
        {Math.round(z * 100)}%
      </button>
    </div>
  );
}
