import { useEffect, useState, useMemo, useRef } from "react";
import { useUI } from "../ui";
import type { Replay } from "./types";
import { background, calibration, slug, transform, type Level } from "./map";
const extras = new WeakMap<Replay, Map<Level, ImageBitmap>>();
export function useField(a: Replay, b?: Replay, initial?: Level) {
  const { t } = useUI();
  const name = slug(a.map),
    meta = calibration(name);
  const [floor, setFloor] = useState<Level>(
    initial === "lower" ? "lower" : "upper",
  );
  const level = name === "nuke" ? floor : "all";
  const [loaded, setLoaded] = useState<{
    name: string;
    img: HTMLImageElement;
  }>();
  const [failed, setFailed] = useState(false);
  const [revision, refresh] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  const bundled = meta?.[3] && level !== "lower";
  useEffect(() => {
    if (!bundled) return;
    let live = true;
    const img = new Image();
    img.onload = () => {
      if (live) setLoaded({ name, img });
    };
    img.src = "/maps/" + name + ".svg";
    return () => {
      live = false;
    };
  }, [name, bundled]);
  const local = extras.get(a)?.get(level) ?? (b && extras.get(b)?.get(level));
  const image =
    local ?? (bundled && loaded?.name === name ? loaded.img : undefined);
  const field = useMemo(() => {
    const games = b ? [a, b] : [a],
      project = transform(games);
    return { bg: background(games, project, level, image), project };
  }, [a, b, level, image, revision]);
  async function choose(file: File) {
    try {
      if (file.size > 10 * 1024 * 1024) throw Error();
      const data = new DataView(await file.slice(0, 32).arrayBuffer());
      const png =
        data.getUint32(0) === 0x89504e47 && data.getUint32(4) === 0x0d0a1a0a;
      const webp =
        data.getUint32(0) === 0x52494646 && data.getUint32(8) === 0x57454250;
      if (!png && !webp) throw Error();
      if (
        png &&
        (data.getUint32(16) !== data.getUint32(20) || data.getUint32(16) > 4096)
      )
        throw Error();
      const bmp = await createImageBitmap(file);
      if (bmp.width !== bmp.height || bmp.width < 512 || bmp.width > 4096) {
        bmp.close();
        throw Error();
      }
      for (const game of b ? [a, b] : [a]) {
        const assets = extras.get(game) ?? new Map<Level, ImageBitmap>();
        assets.set(level, bmp);
        extras.set(game, assets);
      }
      setFailed(false);
      refresh((r) => r + 1);
    } catch {
      setFailed(true);
    }
  }
  const caption = (
    <div className="fieldNote">
      {name === "nuke" && (
        <select
          value={level}
          aria-label={t("floor")}
          onChange={(e) => {
            setFloor(e.target.value as Level);
            setFailed(false);
          }}
        >
          <option value="upper">{t("upper")}</option>
          <option value="lower">{t("downstairs")}</option>
        </select>
      )}
      {local ? (
        <span>{t("localRadar")}</span>
      ) : image ? (
        <a
          href="https://github.com/setposgg/cs2-minimaps"
          target="_blank"
          rel="noopener noreferrer"
        >
          Minimaps by setpos.gg
        </a>
      ) : (
        <span>{t("approx")}</span>
      )}
      {meta && !bundled && (
        <>
          <input
            hidden
            type="file"
            ref={ref}
            accept="image/png,image/webp"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) void choose(file);
              e.currentTarget.value = "";
            }}
          />
          <button onClick={() => ref.current?.click()} title={t("radarFormat")}>
            {t("radarFile")}
          </button>
          {failed && <span role="alert">{t("radarFormat")}</span>}
        </>
      )}
    </div>
  );
  return { ...field, caption, level, setFloor };
}
