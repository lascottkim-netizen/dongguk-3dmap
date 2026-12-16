#!/usr/bin/env python3
"""Match mapped entrance nodes to campus walls without guessing missing doors."""

import json
import math
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(37.5585))


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def write(name, features):
    (DATA / name).write_text(
        json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


def outer_rings(geometry):
    if geometry["type"] == "Polygon":
        return [geometry["coordinates"][0]]
    if geometry["type"] == "MultiPolygon":
        return [part[0] for part in geometry["coordinates"]]
    return []


def closest_wall(point, ring):
    px, py = point[0] * M_LON, point[1] * M_LAT
    signed_area = sum((a[0] * M_LON) * (b[1] * M_LAT) - (b[0] * M_LON) * (a[1] * M_LAT)
                      for a, b in zip(ring, ring[1:]))
    best = None
    for a, b in zip(ring, ring[1:]):
        ax, ay = a[0] * M_LON, a[1] * M_LAT
        bx, by = b[0] * M_LON, b[1] * M_LAT
        dx, dy = bx - ax, by - ay
        length2 = dx * dx + dy * dy
        if length2 < 0.01:
            continue
        t = min(1, max(0, ((px - ax) * dx + (py - ay) * dy) / length2))
        cx, cy = ax + t * dx, ay + t * dy
        candidate = (math.hypot(px - cx, py - cy), cx, cy, dx / math.sqrt(length2), dy / math.sqrt(length2), signed_area)
        if best is None or candidate[0] < best[0]:
            best = candidate
    return best


def door_panel(wall):
    _, cx, cy, tx, ty, signed_area = wall
    nx, ny = (ty, -tx) if signed_area > 0 else (-ty, tx)
    corners = []
    for along, outward in [(-0.9, 0.08), (0.9, 0.08), (0.9, 0.55), (-0.9, 0.55), (-0.9, 0.08)]:
        corners.append([round((cx + along * tx + outward * nx) / M_LON, 8),
                        round((cy + along * ty + outward * ny) / M_LAT, 8)])
    return {"type": "Polygon", "coordinates": [corners]}


def build():
    buildings = [feature for feature in read("buildings.geojson")["features"]
                 if feature["properties"]["role"] in {"campus", "annex"}]
    names = defaultdict(list)
    for place in read("places.json"):
        if place["category"] == "building" and place.get("footprintId"):
            names[place["footprintId"]].append(place["name"])

    points = []
    panels = []
    matched = set()
    for index, entrance in enumerate(read("entrances.geojson")["features"]):
        point = entrance["geometry"]["coordinates"]
        candidates = [(wall, building) for building in buildings
                      for ring in outer_rings(building["geometry"])
                      if (wall := closest_wall(point, ring)) and wall[0] <= 0.5]
        if not candidates:
            continue
        wall, building = min(candidates, key=lambda item: item[0][0])
        building_id = building["properties"]["id"]
        matched.add(building_id)
        properties = {
            "id": f"osm-entrance-{index}",
            "buildingId": building_id,
            "buildingNames": "·".join(names[building_id]) or building["properties"].get("osmName") or "이름 미확인 건물",
            "source": "OpenStreetMap",
            "kind": entrance["properties"]["kind"],
        }
        points.append({"type": "Feature", "properties": properties, "geometry": entrance["geometry"]})
        panels.append({"type": "Feature", "properties": properties, "geometry": door_panel(wall)})

    # The university map explicitly names this entrance, but its pin is about
    # 5 m from the library footprint. Keep the official pin; do not fabricate
    # a wall door from it.
    library = next(place for place in read("places.json") if place["name"] == "중앙도서관 입구")
    library_building = next(place for place in read("places.json")
                            if place["name"] == "중앙도서관" and place.get("footprintId"))
    points.append({
        "type": "Feature",
        "properties": {
            "id": "official-library-entrance",
            "buildingId": library_building["footprintId"],
            "buildingNames": "중앙도서관",
            "source": "동국대학교 공식 캠퍼스맵",
            "kind": "entrance",
        },
        "geometry": {"type": "Point", "coordinates": [library["lon"], library["lat"]]},
    })
    write("campus-entrances.geojson", points)
    write("entrance-doors.geojson", panels)
    print(f"Matched {len(panels)} OSM entrance nodes to {len(matched)} building footprints; added 1 official library entrance pin")
    print(f"No mapped wall entrance for {len(buildings) - len(matched) - 1} other campus footprints")


if __name__ == "__main__":
    build()
