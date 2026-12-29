"""Rebuild public/assets/maps/region.geojson from a Protomaps v4 planet archive.

In a separate Python 3.13 environment, install the export tools once
    python -m pip install pmtiles==3.8.2 mapbox-vector-tile==2.3.0 shapely==2.1.2 requests
    python scripts/region.py [--date YYYYMMDD] [--cache <external-directory>]

The published archive has rolling retention. For a later update select a v4
build from https://maps.protomaps.com/builds/. Retain the optional range cache
to reproduce a pinned build without the network. The website does no fetching
beyond the resulting GeoJSON. No tile server or commercial map imagery is used.

Data © OpenStreetMap contributors, https://www.openstreetmap.org/copyright,
via Protomaps, https://docs.protomaps.com/basemaps/downloads. The clipped and
generalized database is available under ODbL 1.0. Keep visible attribution,
the license link and access to the GeoJSON when redistributing it.
"""
import argparse
from collections import defaultdict
from functools import lru_cache
import gzip
import json
from math import asinh, floor, pi, radians, tan
from pathlib import Path

import mapbox_vector_tile as mvt
import numpy as np
from pmtiles.reader import deserialize_header, deserialize_directory, find_tile, zxy_to_tileid
import requests
import shapely as geo
from shapely.geometry import shape

BBOX = (118.86, 29.80, 122.84, 31.92)
Z, EXTENT = 11, 4096
N = 2**Z * EXTENT
ORDER = ("builtup", "water", "river", "rail", "primary", "trunk", "motorway", "district", "city")
# Minimum length and simplification tolerance. A grid step is about 4.1 m here.
LINE = {"motorway": (15, 3), "trunk": (70, 5), "primary": (110, 8),
        "rail": (130, 7), "river": (780, 12)}
URBAN = {"residential", "industrial", "commercial", "retail"}
LOCAL = {"secondary", "tertiary", "motorway_link", "trunk_link",
         "primary_link", "secondary_link", "tertiary_link"}


def grid(lon, lat):
    return (lon+180)*N/360, (1-asinh(tan(radians(lat)))/pi)*N/2


left, bottom = grid(*BBOX[:2])
right, top = grid(*BBOX[2:])
cut = geo.box(left, top, right, bottom)
# Include smaller streets and ramps within about 5 km of the four depots
# and three junctions. Keep the actual OSM category alongside the pen name.
centres = [(121.65, 31.21), (121.22, 31.39), (120.76, 31.35), (120.04, 30.39),
           (121.13, 31.31), (120.15, 30.46), (120.45, 30.72)]
local_area = geo.union_all([geo.Point(grid(*p)).buffer(1200) for p in centres])
geo.prepare(local_area)


def extract(url, cache):
    """Request adjacent byte ranges together from one downloadable archive."""
    session = requests.Session()
    session.mount("https://", requests.adapters.HTTPAdapter(max_retries=2))
    session.headers.update({"User-Agent": "LinkFlow-region-export/1.0"})

    def read(start, n):
        file = cache and cache / f"{start}-{n}"
        if file and file.exists():
            return file.read_bytes()
        with session.get(url, headers={"Range": f"bytes={start}-{start+n-1}"},
                         timeout=60, stream=True) as response:
            response.raise_for_status()
            if response.status_code != 206 or len(response.content) != n:
                raise ValueError("Expected a partial PMTiles archive response")
            if file:
                print("Cached", n, "bytes", flush=True)
                file.write_bytes(response.content)
            return response.content

    header = deserialize_header(read(0, 16384)[:127])

    @lru_cache
    def directory(offset, size):
        return deserialize_directory(read(offset, size))

    root = directory(header["root_offset"], header["root_length"])
    clips = []
    for x in range(floor(left/EXTENT), floor(right/EXTENT)+1):
        for y in range(floor(top/EXTENT), floor(bottom/EXTENT)+1):
            key = zxy_to_tileid(Z, x, y)
            row = find_tile(root, key)
            while row.run_length == 0:
                row = find_tile(directory(header["leaf_directory_offset"]+row.offset, row.length), key)
            clips.append((header["tile_data_offset"]+row.offset, row.length, x, y))
    clips.sort()
    i = 0
    while i < len(clips):
        start = stop = clips[i][0]
        j = i
        while j < len(clips) and clips[j][0]-stop < 48000 and stop-start < 2_500_000:
            stop = max(stop, clips[j][0]+clips[j][1])
            j += 1
        data = read(start, stop-start)
        for offset, n, x, y in clips[i:j]:
            body = gzip.decompress(data[offset-start:offset-start+n])
            x0, y0 = x*EXTENT, y*EXTENT
            options = {"y_coord_down": True, "transformer": lambda a, b: (x0+a, y0+b)}
            yield (x0, y0, x0+EXTENT, y0+EXTENT), mvt.decode(body, default_options=options)
        i = j


def polygons(parts, urban):
    """Merge urban blocks. Preserve lake islands and use lines for narrow canals."""
    if urban:
        parts = geo.buffer(geo.simplify(parts, 8), 55, quad_segs=1)
    else:
        parts = geo.buffer(parts, 0)
    region = geo.union_all(parts, grid_size=1)
    if urban:
        region = region.buffer(-45, quad_segs=1)
    minimum = 58000 if urban else 6500
    polys = []
    for piece in geo.get_parts(region.intersection(cut)):
        if piece.area < minimum:
            continue
        holes = [ring for ring in piece.interiors if geo.Polygon(ring).area > minimum*.7]
        polys.append(geo.Polygon(piece.exterior, holes))
    region = geo.union_all(polys).simplify(28 if urban else 7)
    region = geo.orient_polygons(region, exterior_cw=True)
    if not urban:
        # Remove very thin tributaries before simplifying the banks to avoid
        # replacing a basin with a single spurious cross-channel chord.
        parts = geo.get_parts(region.buffer(-11, quad_segs=1))
        region = geo.multipolygons(parts[geo.area(parts)>9500]).buffer(11, quad_segs=1)
    parts = geo.get_parts(region.simplify(66 if urban else 12, preserve_topology=False))
    return geo.multipolygons(parts[geo.area(parts) >= (80000 if urban else 14000)])


def layers(tiles):
    areas, lines, labels = defaultdict(list), defaultdict(list), {}
    for bounds, layers in tiles:
        nearby = local_area.intersects(geo.box(*bounds))
        for layer in ("roads", "landuse", "places", "water"):
            if layer not in layers:
                continue
            assert layers[layer]["extent"] == EXTENT
            for f in layers[layer]["features"]:
                p, g = f["properties"], f["geometry"]
                kind, detail = p["kind"], p.get("kind_detail")
                if layer == "places" and detail == "city":
                    label = "city" if p.get("capital") in ("4", "5") else "district"
                    name = p.get("name:zh-Hans", p.get("name"))
                    if name and cut.covers(shape(g)):
                        labels[label, name] = shape(g)
                elif layer in ("landuse", "water") and g["type"].endswith("Polygon"):
                    urban = layer == "landuse"
                    if urban and kind not in URBAN:
                        continue
                    parts = geo.get_parts(shape(g))
                    parts = parts[geo.area(parts) > (1200 if urban else 180)]
                    areas["builtup" if urban else "water"].extend(parts)
                elif g["type"].endswith("LineString"):
                    if layer == "water" and kind in ("river", "canal"):
                        detail = "river"
                    elif layer != "roads" or (detail == "rail" and kind != "rail"):
                        continue
                    elif detail not in LINE and not (nearby and detail in LOCAL):
                        continue
                    ref = p.get("ref", "") if detail == "motorway" else ""
                    lines[detail, ref].append(geo.clip_by_rect(shape(g), *bounds))
    for kind, parts in areas.items():
        print("Merging", kind, len(parts), flush=True)
        yield {"kind": kind}, polygons(parts, kind == "builtup")
    for (kind, ref), group in sorted(lines.items()):
        length, tolerance = (15, 3) if kind in LOCAL else LINE[kind]
        parts = geo.get_parts(geo.get_parts(geo.intersection(group, cut, grid_size=1)))
        parts = parts[(geo.get_type_id(parts)==1) & (geo.length(parts)>0)]
        merged = geo.get_parts(geo.line_merge(geo.multilinestrings(parts)))
        keep = merged[geo.length(merged)>length]
        props = {"kind": kind, "ref": ref} if ref else {"kind": kind}
        if kind in LOCAL:
            keep = keep[geo.intersects(local_area, keep)]
            props = {"kind": "primary", "detail": kind}
        if len(keep):
            yield props, geo.multilinestrings(keep).simplify(tolerance, preserve_topology=False)
    for (kind, name), point in sorted(labels.items()):
        yield {"kind": kind, "name": name}, point


def wgs84(coords):
    x, y = coords.T
    lon = x*360/N-180
    lat = np.degrees(np.arctan(np.sinh(np.pi*(1-2*y/N))))
    # The integer MVT grid can round an edge vertex just outside the cut.
    return np.clip(np.column_stack((lon, lat)).round(5), BBOX[:2], BBOX[2:])


def feature(record):
    props, geometry = record
    g = geo.transform(geometry, wgs84)
    if g.geom_type == "LineString":
        g = geo.multilinestrings([g])
    if g.geom_type == "MultiPolygon":
        g = geo.orient_polygons(g if g.is_valid else g.buffer(0))
    assert g.is_valid and not g.is_empty, props
    return {"type": "Feature", "properties": props, "geometry": json.loads(geo.to_geojson(g))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--date", type=int, default=20261228)
    parser.add_argument("--cache", type=Path)
    args = parser.parse_args()
    cache = args.cache and args.cache / str(args.date)
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
    url = f"https://build.protomaps.com/{args.date}.pmtiles"
    features = list(map(feature, layers(extract(url, cache))))
    features.sort(key=lambda f: ORDER.index(f["properties"]["kind"]))
    result = {"type": "FeatureCollection", "bbox": BBOX,
              "attribution": "© OpenStreetMap contributors · Protomaps",
              "copyright": "https://www.openstreetmap.org/copyright",
              "source": url, "license": "https://opendatacommons.org/licenses/odbl/1-0/",
              "features": features}
    output = Path(__file__).resolve().parents[1] / "public/assets/maps/region.geojson"
    output.parent.mkdir(parents=True, exist_ok=True)
    data = json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    output.write_bytes(data)
    print(len(features), "features,", len(data), "bytes,", len(gzip.compress(data)), "compressed")


if __name__ == "__main__":
    main()
