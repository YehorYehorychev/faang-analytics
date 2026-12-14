import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { Values } from "./model";
import { useUI } from "./ui";

export function StatHint({
  children,
  text,
  className = "",
}: {
  children: ReactNode;
  text: ReactNode;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number>(undefined);
  const [mode, set] = useState<"hover" | "focus" | "pinned" | null>(null);
  const cancel = () => window.clearTimeout(closeTimer.current);
  const leave = () => {
    cancel();
    closeTimer.current = window.setTimeout(
      () => set((v) => (v === "hover" ? null : v)),
      130,
    );
  };
  useEffect(() => cancel, []);
  useLayoutEffect(() => {
    if (!mode) return;
    const anchor = trigger.current!,
      box = tip.current!;
    const position = () => {
      const b = anchor.getBoundingClientRect();
      const gap = 8;
      const w = box.offsetWidth,
        h = box.offsetHeight;
      box.style.left =
        Math.max(
          gap,
          Math.min(window.innerWidth - w - gap, b.left + b.width / 2 - w / 2),
        ) + "px";
      box.style.top =
        (b.top > h + gap * 2
          ? b.top - h - gap
          : Math.min(window.innerHeight - h - gap, b.bottom + gap)) + "px";
    };
    const dismiss = () => set(null);
    // A queued scroll from focusing a dialog can arrive after a click.
    // Only dismiss when the anchor actually moves, never for tip scrolling.
    const start = anchor.getBoundingClientRect();
    const onScroll = () => {
      const now = anchor.getBoundingClientRect();
      if (now.x !== start.x || now.y !== start.y) dismiss();
    };
    const outside = (e: Event) => {
      if (!anchor.contains(e.target as Node) && !box.contains(e.target as Node))
        dismiss();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      }
    };
    position();
    // Only one explanation should cover the table at a time.
    document.dispatchEvent(new Event("faang:stat-hint"));
    document.addEventListener("faang:stat-hint", dismiss);
    document.addEventListener("keydown", escape, true);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("faang:stat-hint", dismiss);
      document.removeEventListener("keydown", escape, true);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [mode]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={"statHint " + className}
        aria-describedby={mode ? id : undefined}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) set("focus");
        }}
        onBlur={() => set(null)}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") {
            cancel();
            // A moving layout can put a label under a stationary cursor.
            // Delay hover only. Focus, tap and click stay immediate.
            closeTimer.current = window.setTimeout(() => {
              if (trigger.current?.matches(":hover")) set((v) => v ?? "hover");
            }, 180);
          }
        }}
        onPointerLeave={leave}
        onClick={() => {
          cancel();
          set((v) => (v === "pinned" ? null : "pinned"));
        }}
      >
        {children}
      </button>
      {mode &&
        createPortal(
          <div
            className="statTip"
            id={id}
            ref={tip}
            role="tooltip"
            onPointerEnter={cancel}
            onPointerLeave={leave}
          >
            {text}
          </div>,
          trigger.current?.closest("dialog") ?? document.body,
        )}
    </>
  );
}
export function KdaLine({ row }: { row: Values }) {
  const { t } = useUI();
  const { kills: k, deaths: d, assists: a } = row;
  const delta = k == null || d == null ? null : k - d;
  return (
    <StatHint
      className="kdaInfo"
      text={
        <>
          <span className="tipStats">
            {[t("scoreKills"), t("scoreDeaths"), t("scoreAssists")].map(
              (name, i) => (
                <span key={name}>
                  {name}
                  <b>{[k, d, a][i] ?? "N/A"}</b>
                </span>
              ),
            )}
          </span>
          {delta != null && (
            <span className="tipBalance">
              {t("netKills")}
              <b>
                {k} − {d} = {delta > 0 ? "+" : delta < 0 ? "−" : ""}
                {Math.abs(delta)}
              </b>
            </span>
          )}
        </>
      }
    >
      {[k, d, a].map((x) => x ?? "–").join(" / ")}
    </StatHint>
  );
}
