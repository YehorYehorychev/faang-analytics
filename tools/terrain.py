"""Build analytical elevation bands and callout statistics from pinned Awpy data.

Run from the repository root with a directory containing the three release
files. Offline. No demos, artwork or player coordinates are inputs.
"""

import argparse
import hashlib
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZipFile

import awpy
import numpy as np
from scipy import ndimage as nd
from skimage.measure import approximate_polygon, find_contours


BUILD = 2000952
HASHES = {
    "callouts.json": "d5d1b055e2d8be0c4f12fa25199d3e20032346ddd2f2e8f00a4968813d249d75",
    "map_data.json": "a5b5a86e49ccbac870c37892d8c94e985154a397c5c8c0bbe1e24d15b498f3c7",
    "navs.zip": "b70bff7fd43c0c8ed3338827d62c54f3581d4a1b7b8b07e82b46e9d34bf8fd52",
}
MAPS = (
    "de_mirage de_overpass de_nuke de_ancient de_anubis de_inferno de_cache "
    "de_dust2 de_train de_vertigo de_cbble cs_office cs_italy"
).split()
N = 1024


def survey(nav, meta):
    """Sample floor elevations on a fixed horizontal grid. Ignore connectivity."""
    x0, y0, step = meta["pos_x"], meta["pos_y"], meta["scale"] * 1024 / N
    parts = []
    for key in nav.areas["area_id"]:
        pts = np.asarray(nav.area(key)["corners"])
        if len(pts) < 3:
            continue
        xy = (pts[:, :2] - [x0, y0]) / [step, -step] - .5
        lx, ly = np.maximum(0, np.ceil(xy.min(axis=0)).astype(int))
        hx, hy = np.minimum(N - 1, np.floor(xy.max(axis=0)).astype(int))
        if hx < lx or hy < ly:
            continue
        y, x = np.mgrid[ly:hy + 1, lx:hx + 1]
        inside = np.zeros(x.shape, bool)
        for i, (px, py) in enumerate(xy):
            qx, qy = xy[i - 1]
            if abs(qy - py) > 1e-6:
                inside ^= ((y >= py) != (y >= qy)) & (x < px + (y - py) * (qx - px) / (qy - py))
        if not inside.any():
            continue
        ix, iy = x[inside], y[inside]
        # Fit to the local height trend. A ramp may span two radar levels.
        a, b, c = np.linalg.lstsq(np.c_[xy, np.ones(len(xy))], pts[:, 2], rcond=None)[0]
        parts.append((ix, iy, np.clip(ix * a + iy * b + c, pts[:, 2].min(), pts[:, 2].max())))
    return tuple(np.concatenate(column) for column in zip(*parts))


def paths(mask, smooth=0.82):
    """Generalize a sampled statistical field into contour lines in radar units."""
    values = nd.gaussian_filter(np.pad(mask.astype(float), 2), smooth)
    rings = []
    for outline in find_contours(values, .5):
        if len(outline) < 16:
            continue
        ring = approximate_polygon(outline, tolerance=.8)
        xy = np.rint((ring[:, ::-1] - 1.5) * (1024 / N)).astype(int)
        if len(xy) < 4:
            continue
        rings.append("M" + " ".join(f"{x} {y}" for x, y in xy[:-1]) + "Z")
    return "".join(rings)


def summarize(meta, volumes, samples, keep):
    """Return height quantiles and projected regions. Only statistics leave this tool."""
    x, y, z = (v[keep] for v in samples)
    step = meta["scale"] * 1024 / N
    xyz = np.array([meta["pos_x"] + (x + .5) * step, meta["pos_y"] - (y + .5) * step, z])
    low, high = np.full((N, N), np.inf), np.full((N, N), -np.inf)
    np.minimum.at(low, (y, x), z)
    np.maximum.at(high, (y, x), z)
    dist, nearest = nd.distance_transform_edt(~np.isfinite(high), return_indices=True)
    # Navigation samples describe player centres. Account for the edge
    # clearance only when drawing the chart. Never snap a recorded point.
    # Round the half-cell diagonal up to whole source units. At 7 units
    # per pixel, a three-pixel gap would otherwise miss by just 0.05.
    area = dist * step <= 16 + np.ceil(step / np.sqrt(2))
    top = high[tuple(nearest)]
    diff = top - low[tuple(nearest)]
    thresholds = np.unique(np.rint(np.percentile(z, [8, 23, 40, 60, 77, 92, 98]) / 32) * 32)
    bands = []
    previous = area
    for cutoff in thresholds:
        above = area & (top > cutoff)
        if above.sum() < 30 or (previous ^ above).sum() < 480:
            continue
        bands.append(paths(above))
        previous = above

    groups = {}
    for zone in volumes:
        include = np.ones(x.size, dtype=bool)
        for a, b, c, d in zone["planes"]:
            include &= (a * xyz[0] + b * xyz[1] + c * (xyz[2] + 10)) <= d + 1
        if not include.any():
            continue
        mask = groups.setdefault(zone["name"], np.zeros_like(area))
        mask[y[include], x[include]] = True
    zones = {}
    for name, mask in sorted(groups.items()):
        # A projected cell may belong to multiple vertical callouts.
        footprint = area & mask[tuple(nearest)]
        outline = paths(footprint, 1.05)
        if not outline:
            continue
        # Anchor labels at the widest part, never at a centroid inside a hole.
        row, col = np.unravel_index(nd.distance_transform_edt(footprint).argmax(), mask.shape)
        zones[name] = [int(col), int(row), outline]
    return {"floor": paths(area), "bands": bands, "stack": paths(area & (diff > 78)), "zones": zones}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("release", type=Path)
    parser.add_argument("--out", type=Path, default=Path("public/terrain"))
    options = parser.parse_args()
    files = {name: options.release / name for name in HASHES}
    for name, source in files.items():
        if hashlib.sha256(source.read_bytes()).hexdigest() != HASHES[name]:
            raise ValueError(f"Expected Awpy {BUILD} for {name}")
    options.out.mkdir(parents=True, exist_ok=True)
    tables = json.loads(files["map_data.json"].read_bytes())
    volumes = json.loads(files["callouts.json"].read_bytes())
    with ZipFile(files["navs.zip"]) as archive:
        for key in MAPS:
            with NamedTemporaryFile(suffix=".nav", delete=False) as temp:
                temp.write(archive.read(key + ".nav"))
            try:
                meta = tables[key]
                samples = survey(awpy.NavMesh(temp.name), meta)
            finally:
                Path(temp.name).unlink()
            data = {"build": BUILD, "projection": [meta["pos_x"], meta["pos_y"], meta["scale"]]}
            split = meta.get("verticalsections", {}).get("lower")
            if split:
                data["split"] = int(split["AltitudeMax"])
                lower = samples[2] < data["split"]
                parts = {"upper": ~lower, "lower": lower}
            else:
                parts = {"all": np.ones_like(samples[2], dtype=bool)}
            for level, keep in parts.items():
                if keep.any():
                    data[level] = summarize(meta, volumes[key], samples, keep)
            name = key.split("_", 1)[1].replace("cbble", "cobblestone")
            result = json.dumps(data, separators=(",", ":"), allow_nan=False)
            print(name, len(result), list(data.keys()), flush=True)
            (options.out / (name + ".json")).write_text(result + "\n")


if __name__ == "__main__":
    main()
