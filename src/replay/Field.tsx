import {
  useEffect,
  useState,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { ExternalLink, ImageUp } from "lucide-react";
import { Dropdown, useUI } from "../ui";
import type { Replay } from "./types";
import { compile, surveyFor, type Atlas } from "./terrain";
import {
  background,
  calibration,
  floorCut,
  maps,
  radarName,
  rect,
  slug,
  transform,
  type Level,
} from "./map";
const subscribers = new Set<() => void>();
let version = 0;
function subscribe(fn: () => void) {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}
function notify() {
  version++;
  for (const fn of subscribers) fn();
}
const preferTerrain = new Set<string>();
const extras = new Map<string, ImageBitmap>();
const filenames = new Set(
  Object.keys(maps).flatMap((key) =>
    floorCut(key) === undefined
      ? [radarName(key, "all")]
      : [radarName(key, "upper"), radarName(key, "lower")],
  ),
);
// Bound decoded pixels across maps in one tab, including multi-file imports.
const pixelBudget = 32 * 1024 * 1024;

export function useFloor(map: string, initial?: Level) {
  return useState<Level>(
    initial && initial !== "all"
      ? initial
      : slug(map) === "train"
        ? "lower"
        : "upper",
  );
}
export type FloorState = ReturnType<typeof useFloor>;
export function useField(a: Replay, b?: Replay, sharedFloor?: FloorState) {
  const { t } = useUI();
  const name = slug(a.map),
    meta = calibration(name);
  const ownFloor = useFloor(a.map);
  const [floor, setFloor] = sharedFloor ?? ownFloor;
  const split = floorCut(name);
  const level = split !== undefined ? floor : "all";
  const [result, setResult] = useState<{ name: string; atlas?: Atlas }>();
  useEffect(() => {
    if (!meta) return;
    let live = true;
    surveyFor(name, [meta[0], meta[1], meta[2]], split)
      .then((atlas) => {
        if (live) setResult({ name, atlas });
      })
      .catch(() => {
        if (live) setResult({ name });
      });
    return () => {
      live = false;
    };
  }, [meta, name, split]);
  const pending = !!meta && result?.name !== name;
  const survey = result?.name === name ? result.atlas?.[level] : undefined;
  const terrain = useMemo(
    () => (survey ? compile(survey, rect(name, level)) : undefined),
    [name, level, survey],
  );
  const [loaded, setLoaded] = useState<{
    name: string;
    img: HTMLImageElement;
  }>();
  const [failed, setFailed] = useState(false);
  const [wrongName, setWrongName] = useState(false);
  const filename = radarName(name, level);
  useEffect(() => {
    setFailed(false);
    setWrongName(false);
  }, [filename]);
  useSyncExternalStore(subscribe, () => version);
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
  const [installed, setInstalled] = useState<{
    filename: string;
    image?: HTMLImageElement;
  }>();
  const checkRadar = import.meta.env.DEV && !!meta;
  useEffect(() => {
    if (!checkRadar) return;
    let live = true;
    const asset = new Image();
    asset.onload = () => {
      if (live) setInstalled({ filename, image: asset });
    };
    asset.onerror = () => {
      if (live) setInstalled({ filename });
    };
    asset.src = "/__radars/" + filename;
    return () => {
      live = false;
    };
  }, [checkRadar, filename]);
  const waiting = checkRadar && installed?.filename !== filename;
  const radar = installed?.filename === filename ? installed.image : undefined;
  const local = extras.get(filename);
  const diagram = bundled && loaded?.name === name ? loaded.img : undefined;
  const base = radar ?? diagram;
  const image =
    local ??
    (waiting || (terrain && preferTerrain.has(name)) ? undefined : base);
  const style = local
    ? "local"
    : waiting
      ? "loading"
      : image
        ? radar
          ? "radar"
          : "diagram"
        : terrain
          ? "terrain"
          : "fallback";
  const project = useMemo(
    () => transform(b ? [a, b] : [a], level),
    [a, b, level],
  );
  const field = useMemo(() => {
    return {
      bg: background(
        b ? [a, b] : [a],
        project,
        level,
        image,
        waiting ? undefined : terrain,
        pending || waiting,
      ),
      project,
      terrain,
    };
  }, [a, b, level, image, project, terrain, pending, waiting]);
  async function decode(file: File) {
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
    if (webp) {
      const fmt = data.getUint32(12);
      const bits = data.getUint32(21, true);
      const [w, h] =
        fmt === 0x56503858
          ? [
              data.getUint32(24, true) & 0xffffff,
              data.getUint32(27, true) & 0xffffff,
            ]
          : fmt === 0x5650384c
            ? [bits & 16383, (bits >>> 14) & 16383]
            : fmt === 0x56503820
              ? [
                  (data.getUint16(26, true) & 16383) - 1,
                  (data.getUint16(28, true) & 16383) - 1,
                ]
              : [-1, -2];
      if (w !== h || w < 511 || w >= 4096) throw Error();
    }
    const bmp = await createImageBitmap(file);
    if (bmp.width !== bmp.height || bmp.width < 512 || bmp.width > 4096) {
      bmp.close();
      throw Error();
    }
    return bmp;
  }
  async function choose(files: File[]) {
    if (!files.length) return;
    setWrongName(false);
    setFailed(false);
    const selection = new Map<string, File>();
    for (const file of files) {
      const key = file.name
        .toLowerCase()
        .replace(/\.webp$/, ".png")
        .replace(/ \(\d+\)(?=\.png$)/, "");
      if (filenames.has(key)) selection.set(key, file);
      else if (files.length === 1 && !/^(cs|de)_.*\.png$/.test(key))
        selection.set(filename, file);
    }
    if (!selection.has(filename)) {
      setWrongName(true);
      return;
    }
    const added = new Map<string, ImageBitmap>();
    const size = (img: ImageBitmap) => img.width * img.height;
    try {
      let total = 0;
      for (const [key, file] of selection) {
        const bitmap = await decode(file);
        added.set(key, bitmap);
        total += size(bitmap);
        if (total > pixelBudget) throw Error();
      }
      for (const [key, img] of extras) if (!added.has(key)) total += size(img);
      if (total > pixelBudget) throw Error();
      for (const [key, img] of added) {
        extras.get(key)?.close();
        extras.set(key, img);
      }
      notify();
    } catch {
      for (const img of added.values()) img.close();
      setFailed(true);
    }
  }
  const caption = (
    <div className="fieldNote" data-background={style}>
      {split !== undefined && (
        <Dropdown
          value={level}
          aria-label={t("floor")}
          onChange={(e) => {
            setFloor(e.target.value as Level);
            setFailed(false);
          }}
        >
          <option value="upper">{t("upper")}</option>
          <option value="lower">{t("downstairs")}</option>
        </Dropdown>
      )}
      {!local &&
        !waiting &&
        terrain &&
        (base ? (
          <div className="radarStyles" role="group" aria-label={t("mapStyle")}>
            <button
              type="button"
              aria-pressed={!image}
              title={t("topoHint")}
              onClick={() => {
                preferTerrain.add(name);
                notify();
              }}
            >
              {t("topo")}
            </button>
            <button
              type="button"
              aria-pressed={!!image}
              onClick={() => {
                preferTerrain.delete(name);
                notify();
              }}
            >
              {t(radar ? "radarLabel" : "diagram")}
            </button>
          </div>
        ) : (
          <span className="terrainName" title={t("topoHint")}>
            {t("topo")}
          </span>
        ))}
      {local ? (
        <span>{t("localRadar")}</span>
      ) : style === "diagram" ? (
        <a
          className="mapCredit"
          aria-label="Minimaps by setpos.gg"
          href="https://github.com/setposgg/cs2-minimaps"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>Minimaps by </span>setpos.gg
        </a>
      ) : waiting || (pending && !image) ? (
        <span role="status">{t("loading")}…</span>
      ) : !terrain && !image ? (
        <span>{t("approx")}</span>
      ) : null}
      {meta && (
        <>
          {!local && !radar && !waiting && (
            <a
              className="radarSource"
              href={
                "https://github.com/akiver/cs-demo-manager/blob/main/static/images/maps/cs2/radars/" +
                filename
              }
              target="_blank"
              rel="noopener noreferrer"
              title={t("radarSource") + " · " + filename}
              aria-label={t("radarSource") + " · " + filename}
            >
              PNG <ExternalLink size={12} />
            </a>
          )}
          <input
            multiple
            hidden
            type="file"
            ref={ref}
            accept="image/png,image/webp"
            onChange={(e) => {
              void choose(Array.from(e.currentTarget.files ?? []));
              e.currentTarget.value = "";
            }}
          />
          {local ? (
            <button
              onClick={() => {
                extras.get(filename)?.close();
                extras.delete(filename);
                setWrongName(false);
                setFailed(false);
                notify();
              }}
            >
              {t("resetRadar")}
            </button>
          ) : (
            <button
              type="button"
              className="swapRadar"
              aria-label={t("radarFile") + " · PNG, WebP"}
              onClick={() => ref.current?.click()}
              title={t("radarBatch") + " · " + t("radarFormat")}
            >
              <ImageUp size={17} aria-hidden="true" />
              <span>{t("radarFile")}</span>
            </button>
          )}
          {wrongName && (
            <span role="alert">
              {t("radarWrong")} · {filename}
            </span>
          )}
          {failed && <span role="alert">{t("radarFormat")}</span>}
        </>
      )}
    </div>
  );
  return { ...field, caption, level, setFloor, outlines: style === "terrain" };
}
