import { useState, useEffect, useRef } from "react";
import { Play, Pause } from "lucide-react";
import { useUI } from "./ui";
import type { renderPortrait } from "./helmetScene";

export function Portrait({ suspended = false }: { suspended?: boolean }) {
  const { t } = useUI();
  const image = useRef<HTMLImageElement>(null);
  const layer = useRef<HTMLCanvasElement>(null);
  const [loaded, ready] = useState(false);
  const [active, enable] = useState(false);
  const [paused, pause] = useState(false);
  useEffect(() => {
    if (!loaded || !image.current?.naturalWidth || !layer.current) return;
    const source = image.current,
      canvas = layer.current;
    const media = matchMedia("(prefers-reduced-motion: no-preference)");
    let renderer: ReturnType<typeof renderPortrait>,
      raf = 0,
      elapsed = 0,
      last = 0,
      seen = false,
      disposed = false,
      pending = false;
    function tick(ms: number) {
      if (!renderer) return;
      if (ms - last >= 1000 / (canvas.width <= 1100 ? 24 : 60) - 1) {
        if (last) elapsed += Math.min(ms - last, 80);
        last = ms;
        renderer.draw(elapsed / 1000);
      }
      raf = requestAnimationFrame(tick);
    }
    function refresh() {
      cancelAnimationFrame(raf);
      last = 0;
      if (!media.matches || disposed) {
        enable(false);
        renderer?.dispose();
        renderer = undefined;
        return;
      }
      if (!seen || document.hidden || pending) return;
      if (renderer) {
        if (!pausedRef.current) raf = requestAnimationFrame(tick);
        return;
      }
      pending = true;
      void import("./helmetScene")
        .then((module) => {
          pending = false;
          if (disposed || !media.matches) return;
          canvas.width = innerWidth <= 900 ? 1100 : 1650;
          canvas.height = innerWidth <= 900 ? 458 : 687;
          renderer = module.renderPortrait(canvas, source);
          if (renderer) {
            enable(true);
            refresh();
          }
        })
        .catch(() => enable(false));
    }
    function lost() {
      enable(false);
      cancelAnimationFrame(raf);
      renderer = undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      refresh();
    });
    observer.observe(source);
    wake.current = refresh;
    media.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    canvas.addEventListener("webglcontextlost", lost);
    return () => {
      disposed = true;
      observer.disconnect();
      wake.current = null;
      media.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
      canvas.removeEventListener("webglcontextlost", lost);
      cancelAnimationFrame(raf);
      renderer?.dispose();
    };
  }, [loaded]);
  const pausedRef = useRef(paused || suspended),
    wake = useRef<null | (() => void)>(null);
  useEffect(() => {
    pausedRef.current = paused || suspended;
    wake.current?.();
  }, [paused, suspended]);
  const label = t(paused ? "motionOn" : "motionOff");
  return (
    <>
      <div aria-hidden="true" className={loaded ? "art ready" : "art"}>
        <img
          ref={image}
          src="/hero.webp"
          srcSet="/hero-sm.webp 1100w, /hero.webp 1942w"
          sizes="(max-width: 680px) 1050px, 100vw"
          alt=""
          fetchPriority="high"
          onLoad={() => ready(true)}
          onError={() => ready(true)}
        />
        <canvas
          ref={layer}
          width={1650}
          height={687}
          className={active ? "animated" : ""}
        />
      </div>
      {active && (
        <button
          type="button"
          className="motionSwitch icon"
          aria-label={label}
          title={label}
          onClick={() => pause((v) => !v)}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      )}
    </>
  );
}
