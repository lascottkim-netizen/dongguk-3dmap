#!/usr/bin/env python3
"""Build static campus data from an OSM map dump and the official place list.

Inputs (defaults):
  /tmp/campus-src/map.osm                  OSM API 0.6 map response
  /tmp/dongguk-map.html                    official campus map page (optional if
                                           data/official-places.json already exists)
  /tmp/campus-src/overture.ndjson          optional Overture buildings extract

Outputs under data/:
  official-places.json, places.json, buildings.geojson, paths.geojson,
  roads.geojson, land.geojson, trees.geojson, entrances.geojson,
  campus.geojson, walk-graph.json, meta.json
"""

from __future__ import annotations

import json
import math
import os
import re
import xml.etree.ElementTree as ET
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OSM_PATH = os.environ.get("CAMPUS_OSM", "/tmp/campus-src/map.osm")
HTML_PATH = os.environ.get("CAMPUS_HTML", "/tmp/dongguk-map.html")
OVERTURE_PATH = os.environ.get("CAMPUS_OVERTURE", "/tmp/campus-src/overture.ndjson")

# Map display extent. Matches the terrain tiles shipped with the site.
BBOX = (126.9910, 37.5535, 127.0065, 37.5635)  # w, s, e, n
# Graph keeps ways a little outside the frame so edge paths stay connected.
GRAPH_BBOX = (126.9865, 37.5505, 127.0110, 37.5665)

LAT0 = 37.5585
M_PER_DEG_LAT = 111320.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))

SECTION_CATEGORY = {
    "교내식당": "food",
    "교내 카페": "food",
    "편의점": "shop",
    "기념품샵": "shop",
    "라운지": "lounge",
    "세미나실": "lounge",
    "은행": "bank",
    "프린터기": "amenity",
    "무인발급기": "amenity",
    "복사실": "amenity",
    "화장실": "amenity",
    "샤워실": "amenity",
    "기타": "other",
}

CATEGORY_GROUP = {
    "building": "건물",
    "gate": "출입구",
    "outdoor": "야외",
    "monument": "기념",
    "food": "식당·카페",
    "shop": "매점·기념품",
    "lounge": "라운지·세미나",
    "bank": "은행",
    "amenity": "편의시설",
    "other": "기타",
}

# Shown on the map before a visitor changes the category filter.
DEFAULT_VISIBLE = {"building", "gate", "outdoor", "monument", "food"}

WALK_KINDS = {"footway", "path", "pedestrian", "steps", "corridor"}


def xy(lon, lat):
    return ((lon - 127.0) * M_PER_DEG_LON, (lat - LAT0) * M_PER_DEG_LAT)


def dist_m(lon1, lat1, lon2, lat2):
    dx, dy = xy(lon2, lat2)
    x1, y1 = xy(lon1, lat1)
    return math.hypot(dx - x1, dy - y1)


def ring_area(coords):
    if len(coords) < 3:
        return 0.0
    area = 0.0
    for i in range(len(coords) - 1):
        x1, y1 = xy(coords[i][0], coords[i][1])
        x2, y2 = xy(coords[i + 1][0], coords[i + 1][1])
        area += x1 * y2 - x2 * y1
    return area / 2.0


def point_in_ring(lon, lat, ring):
    inside = False
    n = len(ring)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-15) + xi
        ):
            inside = not inside
        j = i
    return inside


def point_in_polygon(lon, lat, polygon):
    """polygon is a list of rings, ring 0 outer."""
    if not polygon or not point_in_ring(lon, lat, polygon[0]):
        return False
    for hole in polygon[1:]:
        if point_in_ring(lon, lat, hole):
            return False
    return True


def point_in_multipolygon(lon, lat, parts):
    return any(point_in_polygon(lon, lat, part) for part in parts)


def centroid(polygon):
    ring = polygon[0]
    a = ring_area(ring)
    if abs(a) < 1e-6:
        sx = sum(p[0] for p in ring) / len(ring)
        sy = sum(p[1] for p in ring) / len(ring)
        return sx, sy
    cx = cy = 0.0
    for i in range(len(ring) - 1):
        x1, y1 = xy(ring[i][0], ring[i][1])
        x2, y2 = xy(ring[i + 1][0], ring[i + 1][1])
        cross = x1 * y2 - x2 * y1
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    cx /= 6.0 * a
    cy /= 6.0 * a
    lon = 127.0 + cx / M_PER_DEG_LON
    lat = LAT0 + cy / M_PER_DEG_LAT
    return lon, lat


def bbox_of_coords(coords):
    lons = [c[0] for c in coords]
    lats = [c[1] for c in coords]
    return min(lons), min(lats), max(lons), max(lats)


def bboxes_intersect(a, b):
    return not (a[2] < b[0] or b[2] < a[0] or a[3] < b[1] or b[3] < a[1])


def expand_bbox(b, meters):
    dlat = meters / M_PER_DEG_LAT
    dlon = meters / M_PER_DEG_LON
    return (b[0] - dlon, b[1] - dlat, b[2] + dlon, b[3] + dlat)


def in_bbox(lon, lat, box):
    return box[0] <= lon <= box[2] and box[1] <= lat <= box[3]


def dist_point_ring(lon, lat, ring):
    best = 1e12
    for i in range(len(ring) - 1):
        best = min(best, dist_point_seg(lon, lat, ring[i], ring[i + 1]))
    return best


def dist_point_seg(lon, lat, a, b):
    ax, ay = xy(a[0], a[1])
    bx, by = xy(b[0], b[1])
    px, py = xy(lon, lat)
    dx, dy = bx - ax, by - ay
    len2 = dx * dx + dy * dy
    if len2 <= 1e-8:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len2))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def round_coord(lon, lat, nd=6):
    return (round(lon, nd), round(lat, nd))


def parse_official(html_path, out_path):
    html = open(html_path, encoding="utf-8", errors="replace").read()
    li_re = re.compile(
        r"""<li onclick="fn_openInfo\((\d+),([0-9.]+),([0-9.]+),'([A-Z])'\)"[^>]*>(.*?)</li>""",
        re.S,
    )
    sections = [(m.start(), re.sub(r"\s+", " ", m.group(1)).strip()) for m in re.finditer(
        r'class="list_tit[^"]*"[^>]*>([\s\S]*?)</', html
    )]
    # list_tit inner text may contain tags
    sections = []
    for m in re.finditer(r'class="list_tit[^"]*"[^>]*>([\s\S]*?)</(?:button|div|p|span|h\d)>', html):
        text = re.sub(r"<[^>]+>", "", m.group(1))
        text = re.sub(r"\s+", " ", text).strip()
        if text:
            sections.append((m.start(), text))

    places = []
    for m in li_re.finditer(html):
        internal_id, lat, lon, kind, block = m.groups()
        name_m = re.search(r'class="cp_tit">\s*([^<]+?)\s*<', block)
        num_m = re.search(r'class="cp_idx num">\s*(\d+)', block)
        if not name_m:
            continue
        name = re.sub(r"\s+", " ", name_m.group(1)).strip()
        pos = m.start()
        section = None
        for s_pos, s_name in sections:
            if s_pos < pos:
                section = s_name
            else:
                break
        if kind == "B" and section is None:
            category = classify_building(name)
        else:
            category = SECTION_CATEGORY.get(section or "", "other")
        places.append(
            {
                "internalId": int(internal_id),
                "kind": kind,
                "name": name,
                "number": num_m.group(1) if num_m else None,
                "lat": float(lat),
                "lon": float(lon),
                "section": section,
                "category": category,
            }
        )
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "source": "https://www.dongguk.edu/campus/map/seoul",
                "retrieved": "2026-12-15",
                "note": "이름, 번호, 좌표는 동국대학교 공식 캠퍼스맵 페이지에 공개된 값이다. 번호 29는 공식 페이지에서 상록원과 충무로 영상센터에 함께 쓰인다.",
                "places": places,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )
    return places


def classify_building(name):
    if name.endswith("문") or "문(" in name:
        return "gate"
    if any(k in name for k in ("광장", "동산", "운동장")):
        return "outdoor"
    if any(k in name for k in ("성상", "코끼리상", "백년비")):
        return "monument"
    return "building"


def load_official():
    out_path = os.path.join(DATA, "official-places.json")
    if os.path.exists(HTML_PATH):
        return parse_official(HTML_PATH, out_path)
    with open(out_path, encoding="utf-8") as f:
        return json.load(f)["places"]


def load_osm(path):
    nodes = {}
    ways = {}
    relations = []
    for event, el in ET.iterparse(path, events=("end",)):
        if el.tag == "node":
            nodes[el.get("id")] = (
                float(el.get("lon")),
                float(el.get("lat")),
                {t.get("k"): t.get("v") for t in el.findall("tag")},
            )
            el.clear()
        elif el.tag == "way":
            ways[el.get("id")] = {
                "nodes": [nd.get("ref") for nd in el.findall("nd")],
                "tags": {t.get("k"): t.get("v") for t in el.findall("tag")},
            }
            el.clear()
        elif el.tag == "relation":
            relations.append(
                {
                    "id": el.get("id"),
                    "members": [
                        (m.get("type"), m.get("ref"), m.get("role") or "")
                        for m in el.findall("member")
                    ],
                    "tags": {t.get("k"): t.get("v") for t in el.findall("tag")},
                }
            )
            el.clear()
    return nodes, ways, relations


def way_coords(way, nodes):
    coords = []
    missing = False
    for ref in way["nodes"]:
        node = nodes.get(ref)
        if not node:
            missing = True
            continue
        coords.append((node[0], node[1]))
    return coords, missing


def close_ring(coords):
    if len(coords) >= 3 and coords[0] != coords[-1]:
        coords = coords + [coords[0]]
    return coords


def chain_rings(node_id_ways):
    unused = [list(w) for w in node_id_ways if len(w) >= 2]
    rings = []
    while unused:
        ring = unused.pop(0)
        progressed = True
        while progressed and ring[0] != ring[-1]:
            progressed = False
            for i, w in enumerate(unused):
                if w[0] == ring[-1]:
                    ring.extend(w[1:])
                    unused.pop(i)
                    progressed = True
                    break
                if w[-1] == ring[-1]:
                    ring.extend(list(reversed(w[:-1])))
                    unused.pop(i)
                    progressed = True
                    break
                if w[-1] == ring[0]:
                    ring = w[:-1] + ring
                    unused.pop(i)
                    progressed = True
                    break
                if w[0] == ring[0]:
                    ring = list(reversed(w[1:])) + ring
                    unused.pop(i)
                    progressed = True
                    break
        if len(ring) >= 4 and ring[0] == ring[-1]:
            rings.append(ring)
    return rings


def relation_polygons(rel, ways, nodes):
    outers = []
    inners = []
    for typ, ref, role in rel["members"]:
        if typ != "way" or ref not in ways:
            continue
        ids = ways[ref]["nodes"]
        if role in ("inner", "inner:outline"):
            inners.append(ids)
        else:
            outers.append(ids)
    outer_rings = chain_rings(outers)
    inner_rings = chain_rings(inners)

    def to_ll(id_ring):
        coords = []
        for nid in id_ring:
            node = nodes.get(nid)
            if node:
                coords.append((node[0], node[1]))
        return close_ring(coords)

    outer_ll = [to_ll(r) for r in outer_rings if len(r) >= 4]
    inner_ll = [to_ll(r) for r in inner_rings if len(r) >= 4]
    parts = []
    used_inner = set()
    for outer in outer_ll:
        holes = []
        if len(outer) < 4:
            continue
        test = outer[0]
        for j, hole in enumerate(inner_ll):
            if j in used_inner or len(hole) < 4:
                continue
            if point_in_ring(hole[0][0], hole[0][1], outer):
                holes.append(hole)
                used_inner.add(j)
        parts.append([outer, *holes])
    return parts


def parse_height(tags):
    if "height" in tags:
        raw = tags["height"].replace("m", "").strip()
        try:
            value = float(raw)
            if 1.5 <= value <= 400:
                return value, "osm", levels_of(tags)
        except ValueError:
            pass
    levels = levels_of(tags)
    if levels:
        # Floor-to-floor height is an approximation, recorded as such.
        return round(levels * 3.2 + 1.0, 1), "osm-levels", levels
    return None, None, levels


def levels_of(tags):
    raw = tags.get("building:levels")
    if not raw:
        return None
    try:
        value = float(raw.split(";")[0])
    except ValueError:
        return None
    if 1 <= value <= 80:
        return value
    return None


def schematic_height(tags, area):
    kind = tags.get("building", "yes")
    if kind in {"roof", "gate", "shed", "garage", "kiosk", "hut", "pavilion", "ruins"}:
        return 3.5
    if area < 60:
        return 5.0
    if area < 250:
        return 9.0
    if area < 800:
        return 14.0
    return 20.0


def feature_intersects_bbox(parts, box):
    for part in parts:
        for ring in part:
            for lon, lat in ring:
                if in_bbox(lon, lat, box):
                    return True
    return False


def parts_bbox(parts):
    pts = [p for part in parts for ring in part for p in ring]
    return bbox_of_coords(pts)


def parts_area(parts):
    total = 0.0
    for part in parts:
        total += abs(ring_area(part[0]))
        for hole in part[1:]:
            total -= abs(ring_area(hole))
    return max(0.0, total)


def round_ring(ring):
    out = [list(round_coord(lon, lat)) for lon, lat in ring]
    if out and out[0] != out[-1]:
        out.append(out[0])
    return out


def parts_to_geometry(parts):
    polygons = []
    for part in parts:
        polygons.append([round_ring(ring) for ring in part if len(ring) >= 4])
    polygons = [p for p in polygons if p and len(p[0]) >= 4]
    if not polygons:
        return None
    if len(polygons) == 1:
        return {"type": "Polygon", "coordinates": polygons[0]}
    return {"type": "MultiPolygon", "coordinates": polygons}


def main():
    os.makedirs(DATA, exist_ok=True)
    official = load_official()
    nodes, ways, relations = load_osm(OSM_PATH)

    uni_way = ways.get("268230784")
    if not uni_way:
        raise SystemExit("missing university way 268230784")
    uni_coords, _ = way_coords(uni_way, nodes)
    uni_coords = close_ring(uni_coords)
    campus_parts = [[uni_coords]]

    building_member_ways = set()
    buildings = []

    for rel in relations:
        if "building" not in rel["tags"]:
            continue
        for typ, ref, _role in rel["members"]:
            if typ == "way":
                building_member_ways.add(ref)
        parts = relation_polygons(rel, ways, nodes)
        if not parts:
            continue
        add_building(buildings, f"r{rel['id']}", rel["tags"], parts, "relation")

    for wid, way in ways.items():
        if "building" not in way["tags"]:
            continue
        if wid in building_member_ways:
            continue
        coords, _missing = way_coords(way, nodes)
        if len(coords) < 4:
            continue
        coords = close_ring(coords)
        if coords[0] != coords[-1]:
            continue
        add_building(buildings, f"w{wid}", way["tags"], [[coords]], "way")

    # Drop buildings far outside the frame or implausibly large.
    kept = []
    for b in buildings:
        bb = parts_bbox(b["parts"])
        width = dist_m(bb[0], (bb[1] + bb[3]) / 2, bb[2], (bb[1] + bb[3]) / 2)
        height = dist_m((bb[0] + bb[2]) / 2, bb[1], (bb[0] + bb[2]) / 2, bb[3])
        if width > 900 or height > 900:
            continue
        if not bboxes_intersect(bb, expand_bbox(BBOX, 40)):
            continue
        if not feature_intersects_bbox(b["parts"], BBOX):
            continue
        b["bbox"] = bb
        b["area"] = parts_area(b["parts"])
        clon, clat = centroid(b["parts"][0])
        b["centroid"] = (clon, clat)
        inside = point_in_multipolygon(clon, clat, campus_parts)
        b["insideCampus"] = inside
        kept.append(b)
    buildings = kept

    # Match official structural places (building/gate) to footprints.
    # Outdoor places and monuments stay as points even if a footprint is nearby.
    structural = [p for p in official if p["category"] in {"building", "gate"}]
    for b in buildings:
        b["placeKeys"] = []

    match_places(structural, buildings)
    by_building = {b["id"]: b for b in buildings}
    match_report = []
    for place in structural:
        match = place.get("match")
        hit = by_building.get(match["id"]) if match else None
        match_report.append(
            (
                place["number"],
                place["name"],
                None if not hit else hit["id"],
                None if not match else match["how"],
                None if not hit else hit["tags"].get("name"),
                None if not match else match["meters"],
            )
        )

    # Annex: official buildings outside the main polygon that matched a footprint.
    for b in buildings:
        if b["placeKeys"] and not b["insideCampus"]:
            b["role"] = "annex"
        elif b["insideCampus"] or b["placeKeys"]:
            b["role"] = "campus"
        else:
            b["role"] = "context"

    overture_added, overture_meta = load_overture(buildings, campus_parts)
    buildings.extend(overture_added)

    places = build_places(official, buildings)
    write_outputs(buildings, places, nodes, ways, campus_parts, overture_meta, match_report)


def place_key(place):
    return f"{place['kind'].lower()}{place['internalId']}"


def add_building(buildings, fid, tags, parts, origin):
    height, source, levels = parse_height(tags)
    buildings.append(
        {
            "id": fid,
            "tags": tags,
            "parts": parts,
            "origin": origin,
            "height": height,
            "heightSource": source,
            "levels": levels,
            "osmName": tags.get("name") or tags.get("name:ko"),
        }
    )


def names_align(osm_name, official):
    a = norm(osm_name)
    b = norm(official)
    if not a or not b:
        return False
    return a == b or a in b or b in a


def match_places(structural, buildings):
    """Inside matches first, then a short near-match that cannot steal a claimed footprint."""
    for place in structural:
        place["match"] = None
        lon, lat = place["lon"], place["lat"]
        containing = [b for b in buildings if point_in_multipolygon(lon, lat, b["parts"])]
        if not containing:
            continue
        containing.sort(key=lambda b: (0 if names_align(b.get("osmName"), place["name"]) else 1, b["area"]))
        hit = containing[0]
        hit["placeKeys"].append(place_key(place))
        place["match"] = {"id": hit["id"], "how": "inside", "meters": 0.0}

    for place in structural:
        if place.get("match") or place["category"] == "gate":
            continue
        lon, lat = place["lon"], place["lat"]
        best = None
        best_d = 1e12
        for b in buildings:
            if b["placeKeys"]:
                continue
            d = min(dist_point_ring(lon, lat, part[0]) for part in b["parts"])
            if d < best_d:
                best_d = d
                best = b
        if best and best_d <= 8:
            best["placeKeys"].append(place_key(place))
            place["match"] = {"id": best["id"], "how": "near", "meters": round(best_d, 1)}


def build_places(official, buildings):
    by_id = {b["id"]: b for b in buildings}
    number_counts = defaultdict(int)
    for p in official:
        if p.get("number") and p["category"] in {"building", "gate", "outdoor", "monument"}:
            number_counts[p["number"]] += 1

    places = []
    for p in official:
        key = place_key(p)
        aliases = aliases_for(p["name"])
        match = p.get("match")
        footprint = by_id.get(match["id"]) if match else None
        osm_name = footprint["osmName"] if footprint else None
        # Only keep an OSM spelling when it is clearly the same name. A shared
        # footprint must not donate one building's name to its neighbor.
        if (
            osm_name
            and osm_name not in aliases
            and names_align(osm_name, p["name"])
            and norm(osm_name) != norm(p["name"])
        ):
            aliases.append(osm_name)
        aliases = [alias for alias in dict.fromkeys(aliases) if alias and alias != p["name"]]
        note = None
        if p.get("number") and number_counts[p["number"]] > 1:
            note = f"공식 캠퍼스맵에서 번호 {p['number']}번이 둘 이상의 장소에 함께 쓰입니다."
        if p["name"] == "충무로 영상센터":
            extra = "본 캠퍼스 언덕 바깥, 충무로 쪽에 있습니다."
            note = f"{note} {extra}" if note else extra
        places.append(
            {
                "id": key,
                "name": p["name"],
                "number": p["number"] if p["category"] in {"building", "gate", "outdoor", "monument"} else None,
                "aliases": aliases,
                "category": p["category"],
                "group": CATEGORY_GROUP[p["category"]],
                "lat": p["lat"],
                "lon": p["lon"],
                "verified": True,
                "nameSource": "dongguk-official-map",
                "footprintId": match["id"] if match else None,
                "matchHow": match["how"] if match else None,
                "osmName": osm_name if osm_name and norm(osm_name) != norm(p["name"]) else None,
                "note": note,
                "defaultVisible": p["category"] in DEFAULT_VISIBLE,
            }
        )
    shared = defaultdict(list)
    for place in places:
        if place["footprintId"] and place["category"] in {"building", "gate"}:
            shared[place["footprintId"]].append(place)
    for group in shared.values():
        if len(group) < 2:
            continue
        for place in group:
            others = "、".join(p["name"] for p in group if p is not place)
            last = others.split("、")[-1]
            extra = f"OpenStreetMap에는 {others}{josa_wa(last)} 하나의 건물 윤곽으로 그려져 있습니다."
            place["note"] = f"{place['note']} {extra}" if place["note"] else extra
    return places


def norm(value):
    return re.sub(r"[\s().]+", "", value or "").lower()


# Korean reading of a trailing digit, used only to pick 과/와.
DIGIT_HAS_JONGSEONG = {
    "0": True,
    "1": True,
    "2": False,
    "3": True,
    "4": False,
    "5": False,
    "6": True,
    "7": True,
    "8": True,
    "9": False,
}


def josa_wa(word):
    if not word:
        return "와"
    for ch in reversed(word):
        code = ord(ch)
        if 0xAC00 <= code <= 0xD7A3:
            return "과" if (code - 0xAC00) % 28 else "와"
        if ch in DIGIT_HAS_JONGSEONG:
            return "과" if DIGIT_HAS_JONGSEONG[ch] else "와"
    return "와"


def aliases_for(name):
    found = []
    base = re.sub(r"\([^)]*\)", "", name).strip()
    if base and base != name:
        found.append(base)
    for inner in re.findall(r"\(([^)]+)\)", name):
        inner = inner.strip()
        if inner and inner not in found and inner != name:
            found.append(inner)
    # Official page also writes these with a space or a 동 suffix.
    extra = {
        "정보문화관P": ["정보문화관 P동"],
        "정보문화관Q": ["정보문화관 Q동"],
        "충무로 영상센터": ["충무로영상센터"],
    }
    for alias in extra.get(name, []):
        if alias not in found:
            found.append(alias)
    return found


def load_overture(osm_buildings, campus_parts):
    meta = {
        "release": None,
        "added": 0,
        "datasets": {},
        "used": False,
    }
    if not os.path.exists(OVERTURE_PATH) or os.path.getsize(OVERTURE_PATH) < 50:
        return [], meta
    meta["used"] = True
    meta["release"] = "2026-11-18.0"
    # Spatial buckets of OSM footprints for dedupe.
    osm_index = defaultdict(list)
    for b in osm_buildings:
        bb = b["bbox"]
        for key in bucket_keys(bb):
            osm_index[key].append(b)

    added = []
    datasets = defaultdict(int)
    seen = 0
    with open(OVERTURE_PATH, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            seen += 1
            geom = json.loads(row["geom"]) if isinstance(row["geom"], str) else row["geom"]
            parts = geometry_to_parts(geom)
            if not parts:
                continue
            if not feature_intersects_bbox(parts, BBOX):
                continue
            bb = parts_bbox(parts)
            width = dist_m(bb[0], (bb[1] + bb[3]) / 2, bb[2], (bb[1] + bb[3]) / 2)
            if width > 500:
                continue
            area = parts_area(parts)
            if area < 12 or area > 20000:
                continue
            clon, clat = centroid(parts[0])
            # Campus footprints stay on the OSM geometry, which is what we
            # cross-checked against the official map.
            if point_in_multipolygon(clon, clat, campus_parts):
                continue
            if overlaps_osm(clon, clat, parts, bb, osm_index):
                continue
            sources = parse_sources(row.get("sources"))
            for name in sources:
                datasets[name] += 1
            height = row.get("height")
            floors = row.get("num_floors")
            if height and 2 <= float(height) <= 400:
                h = round(float(height), 1)
                hsrc = "overture"
            elif floors and 1 <= int(floors) <= 80:
                h = round(int(floors) * 3.2 + 1.0, 1)
                hsrc = "overture-levels"
            else:
                h = schematic_height({"building": row.get("class") or "yes"}, area)
                hsrc = "schematic"
            added.append(
                {
                    "id": "o" + re.sub(r"[^A-Za-z0-9]", "", str(row.get("id") or seen))[:24],
                    "tags": {"building": row.get("class") or "yes"},
                    "parts": parts,
                    "origin": "overture",
                    "height": h,
                    "heightSource": hsrc,
                    "levels": floors,
                    "osmName": row.get("primary_name"),
                    "bbox": bb,
                    "area": area,
                    "centroid": (clon, clat),
                    "insideCampus": False,
                    "placeKeys": [],
                    "role": "context",
                    "overtureDatasets": sources,
                }
            )
    meta["added"] = len(added)
    meta["scanned"] = seen
    meta["datasets"] = dict(datasets)
    return added, meta


def bucket_keys(bb, size=0.0015):
    keys = []
    x0 = int(math.floor(bb[0] / size))
    x1 = int(math.floor(bb[2] / size))
    y0 = int(math.floor(bb[1] / size))
    y1 = int(math.floor(bb[3] / size))
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            keys.append((x, y))
    return keys or [(0, 0)]


def overlaps_osm(clon, clat, parts, bb, osm_index):
    seen = set()
    for key in bucket_keys(expand_bbox(bb, 8)):
        for b in osm_index.get(key, []):
            if b["id"] in seen:
                continue
            seen.add(b["id"])
            if not bboxes_intersect(expand_bbox(bb, 4), b["bbox"]):
                continue
            if point_in_multipolygon(clon, clat, b["parts"]):
                return True
            olon, olat = b["centroid"]
            if point_in_multipolygon(olon, olat, parts):
                return True
            # Near-duplicate roofprints sitting a few meters apart.
            if dist_m(clon, clat, olon, olat) < 8 and abs(b["area"] - parts_area(parts)) / max(b["area"], 1) < 0.45:
                return True
    return False


def geometry_to_parts(geom):
    gtype = geom.get("type")
    coords = geom.get("coordinates")
    if gtype == "Polygon":
        return [coords_to_part(coords)]
    if gtype == "MultiPolygon":
        return [coords_to_part(poly) for poly in coords]
    return []


def coords_to_part(rings):
    part = []
    for ring in rings:
        part.append([(float(p[0]), float(p[1])) for p in ring])
    return part


def parse_sources(raw):
    if not raw:
        return []
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except json.JSONDecodeError:
            return []
    names = []
    if isinstance(raw, list):
        for item in raw:
            if isinstance(item, dict):
                dataset = item.get("dataset") or item.get("property")
                if dataset and dataset not in names:
                    names.append(dataset)
            elif isinstance(item, str) and item not in names:
                names.append(item)
    return names


def write_outputs(buildings, places, nodes, ways, campus_parts, overture_meta, match_report):
    for b in buildings:
        if b.get("height") is None:
            b["height"] = schematic_height(b["tags"], b["area"])
            b["heightSource"] = "schematic"

    features = []
    for b in buildings:
        geom = parts_to_geometry(b["parts"])
        if not geom:
            continue
        features.append(
            {
                "type": "Feature",
                "id": b["id"],
                "properties": {
                    "id": b["id"],
                    "role": b["role"],
                    "height": b["height"],
                    "heightSource": b["heightSource"],
                    "levels": b["levels"],
                    "osmName": b["osmName"],
                    "placeIds": ",".join(b.get("placeKeys") or []),
                    "building": b["tags"].get("building"),
                    "origin": b["origin"],
                },
                "geometry": geom,
            }
        )
    dump("buildings.geojson", {"type": "FeatureCollection", "features": features})

    campus_geom = parts_to_geometry(campus_parts)
    dump(
        "campus.geojson",
        {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "properties": {"name": "동국대학교 서울캠퍼스", "osmId": "way/268230784"},
                    "geometry": campus_geom,
                }
            ],
        },
    )

    land_features = []
    road_features = []
    path_records = []
    for wid, way in ways.items():
        tags = way["tags"]
        coords, _ = way_coords(way, nodes)
        if len(coords) < 2:
            continue
        kind_land = land_kind(tags)
        if kind_land and is_closed(coords):
            ring = close_ring(coords)
            if feature_intersects_bbox([[ring]], BBOX):
                land_features.append(
                    {
                        "type": "Feature",
                        "properties": {"kind": kind_land},
                        "geometry": {"type": "Polygon", "coordinates": [round_ring(ring)]},
                    }
                )
        highway = tags.get("highway")
        if highway in {"primary", "primary_link", "secondary", "tertiary", "unclassified", "residential", "living_street", "service", "pedestrian"}:
            clipped = clip_line(coords, expand_bbox(BBOX, 30))
            for line in clipped:
                if len(line) >= 2:
                    road_features.append(
                        {
                            "type": "Feature",
                            "properties": {"class": highway},
                            "geometry": {"type": "LineString", "coordinates": [list(round_coord(*p)) for p in line]},
                        }
                    )
        local_road = highway in {"residential", "living_street", "unclassified", "tertiary"}
        walkable = highway in WALK_KINDS or local_road or (highway == "service" and service_in_scope(coords, campus_parts, tags))
        if walkable:
            if tags.get("foot") == "no" or tags.get("service") == "parking_aisle" or tags.get("tunnel") in {"yes", "building_passage"}:
                continue
            if tags.get("access") in {"no", "private"} and tags.get("foot") not in {"yes", "permissive", "designated"}:
                continue
            # 0 = footpath. 1 = a real road geometry used where no footway is mapped.
            route_kind = 0 if highway in WALK_KINDS else 1
            for line in clip_line(coords, GRAPH_BBOX):
                if len(line) >= 2:
                    path_records.append(
                        {
                            "kind": "steps" if highway == "steps" else highway,
                            "routeKind": route_kind,
                            "coords": line,
                        }
                    )

    dump("land.geojson", {"type": "FeatureCollection", "features": land_features})
    dump("roads.geojson", {"type": "FeatureCollection", "features": road_features})

    path_features = []
    for rec in path_records:
        # City streets stay in roads.geojson. The path layer is footways plus campus service roads.
        if rec["routeKind"] == 1 and rec["kind"] != "service":
            continue
        path_features.append(
            {
                "type": "Feature",
                "properties": {"kind": rec["kind"], "routeKind": rec["routeKind"]},
                "geometry": {
                    "type": "LineString",
                    "coordinates": [list(round_coord(*p)) for p in rec["coords"]],
                },
            }
        )
    dump("paths.geojson", {"type": "FeatureCollection", "features": path_features})

    graph = build_graph(path_records)
    dump("walk-graph.json", graph)

    tree_features = []
    entrance_features = []
    for nid, (lon, lat, tags) in nodes.items():
        if not in_bbox(lon, lat, BBOX):
            continue
        if tags.get("natural") == "tree":
            tree_features.extend(tree_meshes(nid, lon, lat))
        if "entrance" in tags:
            entrance_features.append(
                {
                    "type": "Feature",
                    "properties": {"kind": tags.get("entrance") or "yes"},
                    "geometry": {"type": "Point", "coordinates": list(round_coord(lon, lat))},
                }
            )
    dump("trees.geojson", {"type": "FeatureCollection", "features": tree_features})
    dump("entrances.geojson", {"type": "FeatureCollection", "features": entrance_features})
    dump("places.json", places)

    bounds = bbox_of_coords(campus_parts[0][0])
    matched = sum(1 for _n, _name, fid, how, _osm, _d in match_report if fid)
    meta = {
        "retrieved": "2026-12-15",
        "address": "서울특별시 중구 필동로 1길 30",
        "campusBounds": [round(bounds[0], 6), round(bounds[1], 6), round(bounds[2], 6), round(bounds[3], 6)],
        "mapBounds": list(BBOX),
        "officialMap": "https://www.dongguk.edu/campus/map/seoul",
        "officialPlaceCount": len(places),
        "structuralMatched": matched,
        "structuralTotal": len(match_report),
        "buildingCounts": {
            "campus": sum(1 for b in buildings if b["role"] == "campus"),
            "annex": sum(1 for b in buildings if b["role"] == "annex"),
            "context": sum(1 for b in buildings if b["role"] == "context"),
        },
        "treeCount": sum(1 for f in tree_features if f["properties"].get("part") == "canopy"),
        "entranceCount": len(entrance_features),
        "graph": {"nodes": len(graph["nodes"]), "edges": len(graph["edges"])},
        "overture": overture_meta,
        "licenses": {
            "osm": "ODbL 1.0",
            "overtureBuildings": "ODbL 1.0",
            "terrain": "Mapzen Terrain Tiles / AWS Open Data",
        },
    }
    dump("meta.json", meta)

    print("places", len(places), "matched", matched, "/", len(match_report))
    print("buildings", meta["buildingCounts"], "trees", meta["treeCount"], "entrances", meta["entranceCount"])
    print("graph", meta["graph"], "overture", overture_meta)
    print("--- match ---")
    for row in match_report:
        print("\t".join("" if c is None else str(c) for c in row))
    sample_routes(places, graph)


def land_kind(tags):
    if tags.get("leisure") in {"pitch", "track", "playground", "garden", "park"}:
        return tags["leisure"]
    if tags.get("landuse") in {"grass", "forest", "meadow", "recreation_ground", "flowerbed", "village_green"}:
        return tags["landuse"]
    if tags.get("natural") in {"wood", "scrub", "grassland"}:
        return tags["natural"]
    return None


def is_closed(coords):
    return len(coords) >= 4 and dist_m(coords[0][0], coords[0][1], coords[-1][0], coords[-1][1]) < 3


def service_in_scope(coords, campus_parts, tags):
    if tags.get("service") == "parking_aisle" or tags.get("tunnel") in {"yes", "building_passage"}:
        return False
    mid = coords[len(coords) // 2]
    if point_in_multipolygon(mid[0], mid[1], campus_parts):
        return True
    # Roads just outside the outline, including the main-gate approach and the annex.
    if dist_point_ring(mid[0], mid[1], campus_parts[0][0]) < 35:
        return True
    return dist_m(mid[0], mid[1], 126.993475, 37.560262) < 70


def clip_line(coords, box):
    lines = []
    current = []
    for lon, lat in coords:
        if in_bbox(lon, lat, box):
            current.append((lon, lat))
        elif current:
            if len(current) >= 2:
                lines.append(current)
            current = []
    if len(current) >= 2:
        lines.append(current)
    return lines


def tree_meshes(nid, lon, lat):
    trunk = circle(lon, lat, 0.55, 7)
    canopy = circle(lon, lat, 2.3, 8)
    return [
        {
            "type": "Feature",
            "properties": {"part": "trunk", "height": 4.2, "base": 0},
            "geometry": {"type": "Polygon", "coordinates": [trunk]},
        },
        {
            "type": "Feature",
            "properties": {"part": "canopy", "height": 8.4, "base": 3.6},
            "geometry": {"type": "Polygon", "coordinates": [canopy]},
        },
    ]


def circle(lon, lat, radius, n):
    coords = []
    for i in range(n + 1):
        ang = 2 * math.pi * i / n
        dlon = math.cos(ang) * radius / M_PER_DEG_LON
        dlat = math.sin(ang) * radius / M_PER_DEG_LAT
        coords.append(list(round_coord(lon + dlon, lat + dlat, 7)))
    return coords


def build_graph(path_records):
    index = {}
    nodes = []

    def node_id(lon, lat):
        key = round_coord(lon, lat, 6)
        if key not in index:
            index[key] = len(nodes)
            nodes.append([key[0], key[1]])
        return index[key]

    undirected = {}

    def add_edge(a, b, meters, route_kind):
        if a == b or meters < 0.4 or meters > 350:
            return
        key = (a, b) if a < b else (b, a)
        prev = undirected.get(key)
        # Prefer a footpath over a service road over an estimated join, then the shorter one.
        rank = {0: 0, 1: 1, 2: 2}[route_kind]
        if prev is None or rank < prev[1] or (rank == prev[1] and meters < prev[0]):
            undirected[key] = (round(meters, 2), route_kind)

    for rec in path_records:
        coords = rec["coords"]
        ids = [node_id(lon, lat) for lon, lat in coords]
        for i in range(len(ids) - 1):
            a, b = ids[i], ids[i + 1]
            lon1, lat1 = nodes[a]
            lon2, lat2 = nodes[b]
            add_edge(a, b, dist_m(lon1, lat1, lon2, lat2), rec["routeKind"])

    degree = [0] * len(nodes)
    for a, b in undirected:
        degree[a] += 1
        degree[b] += 1
    endpoints = [i for i, d in enumerate(degree) if d == 1]
    cell = 12.0
    grid = defaultdict(list)
    for i in endpoints:
        x, y = xy(nodes[i][0], nodes[i][1])
        grid[(int(math.floor(x / cell)), int(math.floor(y / cell)))].append(i)
    for i in endpoints:
        x, y = xy(nodes[i][0], nodes[i][1])
        cx, cy = int(math.floor(x / cell)), int(math.floor(y / cell))
        best = None
        best_d = 12.0
        for ox in range(cx - 1, cx + 2):
            for oy in range(cy - 1, cy + 2):
                for j in grid.get((ox, oy), []):
                    if j <= i:
                        continue
                    d = dist_m(nodes[i][0], nodes[i][1], nodes[j][0], nodes[j][1])
                    if 0.8 < d <= best_d:
                        best_d = d
                        best = j
        if best is not None:
            add_edge(i, best, best_d, 2)

    edges = [[a, b, meters, kind] for (a, b), (meters, kind) in undirected.items()]
    return {"nodes": nodes, "edges": edges}


def sample_routes(places, graph):
    by_name = {}
    for p in places:
        by_name.setdefault(p["name"], p)
    pairs = [("정문", "중앙도서관"), ("후문", "신공학관"), ("남산학사(기숙사)", "혜화관"), ("정문", "충무로 영상센터")]
    for a, b in pairs:
        if a not in by_name or b not in by_name:
            print("missing", a, b)
            continue
        stats = dijkstra_stats(graph, by_name[a], by_name[b])
        print(f"route {a} -> {b}: {stats}")


def dijkstra_stats(graph, start, end):
    nodes = graph["nodes"]
    adj = defaultdict(list)
    for a, b, meters, kind in graph["edges"]:
        cost = meters * (1.0 if kind == 0 else 2.0 if kind == 1 else 2.5)
        adj[a].append((b, meters, kind, cost))
        adj[b].append((a, meters, kind, cost))

    def nearest(place):
        best_i = 0
        best_d = 1e12
        for i, (lon, lat) in enumerate(nodes):
            d = dist_m(place["lon"], place["lat"], lon, lat)
            if d < best_d:
                best_d = d
                best_i = i
        return best_i, best_d

    s, sd = nearest(start)
    t, td = nearest(end)
    import heapq

    dist = {s: 0.0}
    prev = {}
    heap = [(0.0, s)]
    seen = set()
    while heap:
        d, u = heapq.heappop(heap)
        if u in seen:
            continue
        seen.add(u)
        if u == t:
            break
        for v, meters, flag, cost in adj[u]:
            nd = d + cost
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                prev[v] = (u, meters, flag)
                heapq.heappush(heap, (nd, v))
    if t not in prev and s != t:
        return {"connected": False, "snap": [round(sd, 1), round(td, 1)]}
    mapped = est = 0.0
    cur = t
    while cur != s:
        u, meters, kind = prev[cur]
        if kind == 0:
            mapped += meters
        elif kind == 1:
            est += meters  # reported separately below via the same accumulator name
        else:
            est += meters
        cur = u
    # Recompute the three classes for the log.
    foot = service = guessed = 0.0
    cur = t
    while cur != s:
        u, meters, kind = prev[cur]
        if kind == 0:
            foot += meters
        elif kind == 1:
            service += meters
        else:
            guessed += meters
        cur = u
    return {
        "connected": True,
        "foot": round(foot, 1),
        "service": round(service, 1),
        "guessed": round(guessed, 1),
        "snap": [round(sd, 1), round(td, 1)],
    }


def dump(name, obj):
    path = os.path.join(DATA, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", name, os.path.getsize(path))


if __name__ == "__main__":
    main()
