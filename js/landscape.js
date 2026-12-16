// Schematic grounds and a few decorative trees. The Namsan slope stays green,
// with gentle shading from the terrain rather than contour lines. Trees are
// small, sparse, and kept off roads, paths, stairs, plazas, and the sports
// field. They are not surveyed positions, and no satellite imagery is shipped.

const M_LON = 111320 * Math.cos((37.5585 * Math.PI) / 180);
const M_LAT = 111320;
const FIELD_PIN = [127.00073, 37.556613];
const PLAZA_PIN = [126.999426, 37.55953];
const FORUM_HINT = [126.99973, 37.55814];
const MYEONGJIN_PIN = [126.999966, 37.557726];
const TREE_BOX = [126.9962, 37.5546, 127.0056, 37.5614];

export function fitSurveyedCanopies(collection) {
  for (const feature of collection.features) {
    if (feature.properties.part !== "canopy" || feature.properties.schematic) continue;
    const ring = feature.geometry.coordinates[0];
    const n = Math.max(ring.length - 1, 1);
    let lon = 0;
    let lat = 0;
    for (let i = 0; i < n; i += 1) {
      lon += ring[i][0];
      lat += ring[i][1];
    }
    lon /= n;
    lat /= n;
    const scale = 0.62;
    feature.geometry.coordinates[0] = ring.map(([x, y]) => [lon + (x - lon) * scale, lat + (y - lat) * scale]);
    feature.properties.height = 6.2;
    feature.properties.base = 2.6;
  }
}

export function withoutElongatedTracks(collection) {
  return {
    type: "FeatureCollection",
    features: collection.features.filter((feature) => !isElongatedTrack(feature)),
  };
}

export function tagCampusGrounds(collection) {
  return {
    type: "FeatureCollection",
    features: collection.features.map((feature) => {
      if (feature.properties.kind !== "pitch") return feature;
      const ring = outerRing(feature);
      if (!ring) return feature;
      if (pointInRing(FIELD_PIN[0], FIELD_PIN[1], ring)) return retag(feature, "apron");
      if (pointInRing(PLAZA_PIN[0], PLAZA_PIN[1], ring)) return retag(feature, "plaza");
      return feature;
    }),
  };
}

export function buildGrounds(land) {
  const polygons = [];
  const lines = [];
  let fieldRing = null;
  let plazaRing = null;
  let practiceRing = null;
  for (const feature of land.features) {
    const ring = outerRing(feature);
    if (!ring) continue;
    if (feature.properties.kind === "apron") {
      fieldRing = ring;
      polygons.push(polygon("apron", ring));
      practiceRing = addField(polygons, lines, ring);
    } else if (feature.properties.kind === "plaza") {
      plazaRing = ring;
      polygons.push(polygon("plaza", ring));
      const frame=frameOf(ring);
      const L=Math.min(14,frame.halfL-2), W=Math.min(7.5,frame.halfW-2);
      if(L>5&&W>3){
        polygons.push(polygon("court",rect(frame,0,0,L,W)));
        lines.push(polyline("mark",rect(frame,0,0,L-.25,W-.25)));
        lines.push(polyline("mark",[local(frame,0,-W),local(frame,0,W)]));
        lines.push(polyline("mark",circleLine(frame,0,0,1.8)));
        for(const end of [-1,1]){
          lines.push(polyline("mark",rect(frame,end*(L-2.9),0,2.9,2.45)));
          const arc=Array.from({length:25},(_,i)=>{const a=-Math.PI/2+Math.PI*i/24;return local(frame,end*(L-1.575-6.25*Math.cos(a)),6.25*Math.sin(a));});
          if(L>10&&W>6.3)lines.push(polyline("mark",arc));
        }
      }
    }
  }
  const forum = addCentralCourt(polygons, lines, land);
  return {
    polygons: { type: "FeatureCollection", features: polygons },
    lines: { type: "FeatureCollection", features: lines },
    fieldRing,
    plazaRing,
    practiceRing,
    forumRing: forum?.ring || null,
  };
}

// The green that fills the left of the default view, beside the field.
const SLOPE_FOCUS = [126.99655, 37.5555, 127.0015, 37.5582];

// Two connected walks on the west slope. Not a stack of contour lines.
const SLOPE_WALKS = [
  {
    kind: "path",
    line: [
      [126.9971, 37.55595],
      [126.9975, 37.55645],
      [126.99805, 37.55695],
      [126.99845, 37.55745],
      [126.99825, 37.55795],
    ],
  },
  {
    kind: "path",
    line: [
      [126.99805, 37.55695],
      [126.9986, 37.55678],
      [126.9992, 37.55662],
    ],
  },
];

export function slopeDressing(land, { roads, blocked = [], buildings = [] } = {}) {
  void land;
  const avoid = [
    ...blocked,
    ...buildings.map(outerRing).filter((ring) => ring && ring.length < 800),
  ].filter(Boolean);
  const roadSamples = sampleLines(roads?.features, (feature) => roadHalfWidth(feature) + 3.4);
  const lines = [];
  for (const walk of SLOPE_WALKS) {
    for (const part of clipWalk(walk.line, avoid, roadSamples)) {
      if (polylineLength(part) < 22) continue;
      lines.push(polyline(walk.kind, part));
    }
  }
  return lines;
}

export function schematicPlanting({ paths, roads, land, campusRing, buildings, fieldRing, plazaRing, practiceRing, forumRing, slopeLines }) {
  const footprints = buildings
    .filter((feature) => feature.properties.role !== "context")
    .map(outerRing)
    .filter(Boolean);
  const blocked = [fieldRing, plazaRing, practiceRing, forumRing].filter(Boolean);
  const woods = (land?.features || [])
    .filter((feature) => feature.properties.kind === "wood" || feature.properties.kind === "forest")
    .map(outerRing)
    .filter((ring) => ring && ring.length < 8000);
  const clearance = [
    ...sampleLines(roads?.features, roadHalfWidth),
    ...sampleLines(paths?.features, () => 4.1),
    ...sampleLines(slopeLines, () => 3.4),
  ];
  const placed = [];
  const features = [];
  const cap = 160;

  const accept = (lon, lat, tone, scale) => {
    if (features.length >= cap * 2) return false;
    if (!insideBox(lon, lat) || !pointInRing(lon, lat, campusRing)) return false;
    const x = lon * M_LON;
    const y = lat * M_LAT;
    if (blocked.some((ring) => pointInRing(lon, lat, ring))) return false;
    if (woods.some((ring) => pointInRing(lon, lat, ring))) return false;
    if (nearFootprint(lon, lat, footprints, 3.5)) return false;
    const canopy = 2.2 * scale;
    if (clearance.some((point) => (point.x - x) ** 2 + (point.y - y) ** 2 < (point.r + canopy) ** 2)) return false;
    if (placed.some((point) => (point.x - x) ** 2 + (point.y - y) ** 2 < 10 * 10)) return false;
    placed.push({ x, y });
    features.push(...treeParts(lon, lat, tone, scale));
    return true;
  };

  const pockets = [
    [127.00135, 37.55715, 127.00355, 37.55945],
    [126.9994, 37.55595, 127.0027, 37.5567],
  ];
  let pocketTrees = 0;
  for (const pocket of pockets) {
    for (let lat = pocket[3] - 18 / M_LAT; lat >= pocket[1] && pocketTrees < 6; lat -= 42 / M_LAT) {
      for (let lon = pocket[0] + 18 / M_LON; lon <= pocket[2] && pocketTrees < 6; lon += 48 / M_LON) {
        const jx = ((hash(lon, lat) % 5) - 2) * 3;
        const jy = ((hash(lat, lon) % 5) - 2) * 3;
        const xlon = lon + jx / M_LON;
        const ylat = lat + jy / M_LAT;
        if (xlon < 126.99915 && ylat < 37.55835) continue;
        if (!accept(xlon, ylat, hash(lon, lat) % 3, 0.62)) continue;
        pocketTrees += 1;
      }
    }
  }

  const bounds = lngLatBounds(campusRing);
  for (let lon = bounds.west; lon <= bounds.east; lon += 16 / M_LON) {
    for (let lat = bounds.south; lat <= bounds.north; lat += 16 / M_LAT) {
      const jx = ((hash(lon, lat) % 5) - 2) * 1.4;
      const jy = ((hash(lat, lon) % 5) - 2) * 1.4;
      const tone = hash(lon, lat) % 11 === 0 ? 4 : hash(lat, lon) % 3;
      accept(lon + jx / M_LON, lat + jy / M_LAT, tone, 0.86 + (hash(lon, lat) % 3) * 0.08);
    }
  }

  const slopeWoods = woods.filter((ring) => {
    const box = lngLatBounds(ring);
    return box.north > SLOPE_FOCUS[1] && box.south < SLOPE_FOCUS[3] && box.east > SLOPE_FOCUS[0] && box.west < SLOPE_FOCUS[2];
  });
  const slopeCap = features.length + 32;
  for (let lat = SLOPE_FOCUS[3] - 18 / M_LAT; lat >= SLOPE_FOCUS[1] && features.length < slopeCap; lat -= 52 / M_LAT) {
    for (let lon = SLOPE_FOCUS[0] + 16 / M_LON; lon <= SLOPE_FOCUS[2] && features.length < slopeCap; lon += 56 / M_LON) {
      const jx = ((hash(lon, lat) % 5) - 2) * 2;
      const jy = ((hash(lat, lon) % 5) - 2) * 2;
      const xlon = lon + jx / M_LON;
      const ylat = lat + jy / M_LAT;
      if (!slopeWoods.some((ring) => pointInRing(xlon, ylat, ring))) continue;
      const x = xlon * M_LON;
      const y = ylat * M_LAT;
      if (blocked.some((ring) => pointInRing(xlon, ylat, ring))) continue;
      if (nearFootprint(xlon, ylat, footprints, 6)) continue;
      if (clearance.some((point) => (point.x - x) ** 2 + (point.y - y) ** 2 < (point.r + 2.6) ** 2)) continue;
      if (placed.some((point) => (point.x - x) ** 2 + (point.y - y) ** 2 < 30 * 30)) continue;
      placed.push({ x, y });
      features.push(...treeParts(xlon, ylat, hash(lon, lat) % 3, 0.68));
    }
  }

  return { type: "FeatureCollection", features };
}

function roadHalfWidth(feature) {
  const meters = {
    primary: 16,
    primary_link: 12,
    secondary: 13,
    tertiary: 11,
    residential: 9.5,
    service: 6.2,
    pedestrian: 7.2,
    unclassified: 8.5,
  };
  return (meters[feature.properties?.class] || 8) / 2;
}

function sampleLines(features, halfWidth) {
  const samples = [];
  for (const feature of features || []) {
    const coords = feature.geometry?.type === "LineString" ? feature.geometry.coordinates : null;
    if (!coords || coords.length < 2) continue;
    const radius = halfWidth(feature) + 2.8;
    for (let i = 1; i < coords.length; i += 1) {
      const a = coords[i - 1];
      const b = coords[i];
      const len = Math.hypot((b[0] - a[0]) * M_LON, (b[1] - a[1]) * M_LAT);
      const steps = Math.max(1, Math.ceil(len / 7));
      for (let step = 0; step <= steps; step += 1) {
        const t = step / steps;
        samples.push({
          x: (a[0] + (b[0] - a[0]) * t) * M_LON,
          y: (a[1] + (b[1] - a[1]) * t) * M_LAT,
          r: radius,
        });
      }
    }
  }
  return samples;
}

function nearFootprint(lon, lat, rings, pad) {
  const x = lon * M_LON;
  const y = lat * M_LAT;
  return rings.some((ring) => {
    if (pointInRing(lon, lat, ring)) return true;
    for (let i = 0; i < ring.length - 1; i += 1) {
      const ax = ring[i][0] * M_LON;
      const ay = ring[i][1] * M_LAT;
      const bx = ring[i + 1][0] * M_LON;
      const by = ring[i + 1][1] * M_LAT;
      if (distanceToSegment(x, y, ax, ay, bx, by) < pad) return true;
    }
    return false;
  });
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 0.01) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function addField(polygons, lines, ring) {
  const frame = frameOf(ring);
  const outerR = Math.min(18, frame.halfW * 0.46);
  const innerHalfL = frame.halfL - 8.6;
  const innerHalfW = frame.halfW - 8.6;
  polygons.push(polygon("track", roundedRect(frame, frame.halfL - 1.6, frame.halfW - 1.6, outerR)));
  polygons.push(polygon("turf", roundedRect(frame, innerHalfL, innerHalfW, Math.min(14, innerHalfW * 0.42))));

  const pitchL = Math.min(90, innerHalfL * 2 * 0.9);
  const pitchW = Math.min(60, innerHalfW * 2 * 0.9);
  const halfL = pitchL / 2;
  const halfW = pitchW / 2;
  const box = [
    local(frame, -halfL, -halfW),
    local(frame, halfL, -halfW),
    local(frame, halfL, halfW),
    local(frame, -halfL, halfW),
    local(frame, -halfL, -halfW),
  ];
  lines.push(polyline("mark", box));
  lines.push(polyline("curb", roundedRect(frame, frame.halfL - 1.2, frame.halfW - 1.2, outerR)));
  lines.push(polyline("lane", roundedRect(frame, innerHalfL + 1.1, innerHalfW + 1.1, Math.min(12, innerHalfW * 0.36))));
  lines.push(polyline("mark", [local(frame, 0, -halfW), local(frame, 0, halfW)]));
  if (halfW > 12 && halfL > 14) lines.push(polyline("mark", circleLine(frame, 0, 0, Math.min(9.15, halfW * 0.42))));
  for (const end of [-1, 1]) {
    boxFromGoal(lines, frame, end, halfL, 16.5, 40.32 / 2);
    boxFromGoal(lines, frame, end, halfL, 5.5, 18.32 / 2);
  }

  const east = frame.ux[0] >= 0 ? 1 : -1;
  const stand = rect(frame, east * -(frame.halfL + 4.2), 0, 3.2, 22);
  polygons.push(polygon("stand", stand));

  // Bare practice ground east of the track (조조실습장 on the satellite view).
  const practice = rect(frame, east * (frame.halfL + 32), -4, 26, 18);
  polygons.push(polygon("dirt", practice));
  return rect(frame, east * (frame.halfL + 32), -4, 34, 26);
}

function addCentralCourt(polygons, lines, land) {
  const points = [];
  for (const feature of land.features) {
    const kind = feature.properties.kind;
    if (kind !== "grass" && kind !== "grassland") continue;
    const ring = outerRing(feature);
    if (!ring) continue;
    const c = centroid(ring);
    if (Math.hypot((c[0] - FORUM_HINT[0]) * M_LON, (c[1] - FORUM_HINT[1]) * M_LAT) > 80) continue;
    for (const [lon, lat] of ring) points.push([lon, lat]);
  }
  if (points.length < 12) return null;
  let lon = 0;
  let lat = 0;
  for (const point of points) {
    lon += point[0];
    lat += point[1];
  }
  lon /= points.length;
  lat /= points.length;
  let maxDist = 0;
  for (const point of points) {
    maxDist = Math.max(maxDist, Math.hypot((point[0] - lon) * M_LON, (point[1] - lat) * M_LAT));
  }
  const radius = Math.min(maxDist + 3, 50);
  const ring = circleRing(lon, lat, radius, 48);
  polygons.push(polygon("forum", ring));
  polygons.push(polygon("emblem", circleRing(lon, lat, 8.5, 28)));
  const facing = Math.atan2((MYEONGJIN_PIN[1] - lat) * M_LAT, (MYEONGJIN_PIN[0] - lon) * M_LON);
  for (let i = 0; i < 4; i += 1) {
    const angle = facing + (Math.PI * i) / 4;
    lines.push(polyline("ray", [offset(lon, lat, angle, 11), offset(lon, lat, angle, radius)]));
    lines.push(polyline("ray", [offset(lon, lat, angle + Math.PI, 11), offset(lon, lat, angle + Math.PI, radius)]));
  }
  return { ring, center: [lon, lat] };
}

function rect(frame, u, v, halfL, halfW) {
  return [
    local(frame, u - halfL, v - halfW),
    local(frame, u + halfL, v - halfW),
    local(frame, u + halfL, v + halfW),
    local(frame, u - halfL, v + halfW),
    local(frame, u - halfL, v - halfW),
  ];
}

function circleRing(lon, lat, radius, steps) {
  const ring = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (2 * Math.PI * i) / steps;
    ring.push(offset(lon, lat, angle, radius));
  }
  return ring;
}

function offset(lon, lat, angle, radius) {
  return [lon + (Math.cos(angle) * radius) / M_LON, lat + (Math.sin(angle) * radius) / M_LAT];
}

function boxFromGoal(lines, frame, end, halfL, depth, halfWidth) {
  if (depth + 2 > halfL || halfWidth < 4) return;
  const x0 = end * halfL;
  const x1 = end * (halfL - depth);
  lines.push(
    polyline("mark", [
      local(frame, x0, -halfWidth),
      local(frame, x1, -halfWidth),
      local(frame, x1, halfWidth),
      local(frame, x0, halfWidth),
    ]),
  );
}

function frameOf(ring) {
  const pts = ring.slice(0, -1).map(([lon, lat]) => ({ x: lon * M_LON, y: lat * M_LAT }));
  let best = 0;
  let ax = 1;
  let ay = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const next = pts[(i + 1) % pts.length];
    const dx = next.x - pts[i].x;
    const dy = next.y - pts[i].y;
    const len = Math.hypot(dx, dy);
    if (len > best) {
      best = len;
      ax = dx / len;
      ay = dy / len;
    }
  }
  const px = -ay;
  const py = ax;
  let cx = 0;
  let cy = 0;
  for (const point of pts) {
    cx += point.x;
    cy += point.y;
  }
  cx /= pts.length;
  cy /= pts.length;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const point of pts) {
    const u = (point.x - cx) * ax + (point.y - cy) * ay;
    const v = (point.x - cx) * px + (point.y - cy) * py;
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  const midU = (minU + maxU) / 2;
  const midV = (minV + maxV) / 2;
  return {
    origin: [(cx + midU * ax + midV * px) / M_LON, (cy + midU * ay + midV * py) / M_LAT],
    ux: [ax, ay],
    uy: [px, py],
    halfL: (maxU - minU) / 2,
    halfW: (maxV - minV) / 2,
  };
}

function roundedRect(frame, halfL, halfW, radius) {
  const r = Math.max(3, Math.min(radius, halfL - 1, halfW - 1));
  const corners = [
    [halfL - r, halfW - r, 0],
    [-(halfL - r), halfW - r, Math.PI / 2],
    [-(halfL - r), -(halfW - r), Math.PI],
    [halfL - r, -(halfW - r), -Math.PI / 2],
  ];
  const pts = [];
  for (const [cu, cv, a0] of corners) {
    for (let step = 0; step <= 5; step += 1) {
      const angle = a0 + (Math.PI / 2) * (step / 5);
      pts.push(local(frame, cu + r * Math.cos(angle), cv + r * Math.sin(angle)));
    }
  }
  pts.push(pts[0]);
  return pts;
}

function circleLine(frame, u, v, radius) {
  const pts = [];
  for (let i = 0; i <= 28; i += 1) {
    const angle = (2 * Math.PI * i) / 28;
    pts.push(local(frame, u + radius * Math.cos(angle), v + radius * Math.sin(angle)));
  }
  return pts;
}

function local(frame, u, v) {
  const east = frame.ux[0] * u + frame.uy[0] * v;
  const north = frame.ux[1] * u + frame.uy[1] * v;
  return [frame.origin[0] + east / M_LON, frame.origin[1] + north / M_LAT];
}

function polygon(kind, ring) {
  return { type: "Feature", properties: { kind }, geometry: { type: "Polygon", coordinates: [ring] } };
}

function polyline(kind, coordinates) {
  return { type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates } };
}

function treeParts(lon, lat, tone, scale) {
  const canopy = 2.15 * scale;
  const height = 5.2 * scale;
  const base = height * 0.4;
  return [
    {
      type: "Feature",
      properties: { part: "trunk", height: base + 0.3, base: 0, tone, schematic: true },
      geometry: { type: "Polygon", coordinates: [disk(lon, lat, 0.45)] },
    },
    {
      type: "Feature",
      properties: { part: "canopy", height, base, tone, schematic: true },
      geometry: { type: "Polygon", coordinates: [disk(lon, lat, canopy)] },
    },
  ];
}

function disk(lon, lat, radius) {
  const coords = [];
  for (let i = 0; i <= 7; i += 1) {
    const angle = (2 * Math.PI * i) / 7;
    coords.push([lon + (Math.cos(angle) * radius) / M_LON, lat + (Math.sin(angle) * radius) / M_LAT]);
  }
  return coords;
}

function isElongatedTrack(feature) {
  if (feature.properties.kind !== "track") return false;
  const size = bboxMeters(outerRing(feature) || []);
  const minor = Math.max(Math.min(size.w, size.h), 1);
  return Math.max(size.w, size.h) / minor > 4;
}

function retag(feature, kind) {
  return { ...feature, properties: { ...feature.properties, kind } };
}

function clipWalk(line, blocked, roads) {
  const samples = [];
  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1];
    const b = line[i];
    const len = Math.hypot((b[0] - a[0]) * M_LON, (b[1] - a[1]) * M_LAT);
    const steps = Math.max(1, Math.ceil(len / 6));
    for (let step = i === 1 ? 0 : 1; step <= steps; step += 1) {
      const t = step / steps;
      const lon = a[0] + (b[0] - a[0]) * t;
      const lat = a[1] + (b[1] - a[1]) * t;
      samples.push({ lon, lat, ok: slopeOpen(lon, lat, blocked, roads) });
    }
  }
  const parts = [];
  let current = [];
  const flush = () => {
    if (current.length > 1) parts.push(current);
    current = [];
  };
  for (const sample of samples) {
    if (!sample.ok) {
      flush();
      continue;
    }
    current.push([sample.lon, sample.lat]);
  }
  flush();
  return parts;
}

function slopeOpen(lon, lat, blocked, roads) {
  if (lon < SLOPE_FOCUS[0] || lon > SLOPE_FOCUS[2] || lat < SLOPE_FOCUS[1] || lat > SLOPE_FOCUS[3]) return false;
  if (blocked.some((ring) => pointInRing(lon, lat, ring))) return false;
  const x = lon * M_LON;
  const y = lat * M_LAT;
  return !roads.some((point) => (point.x - x) ** 2 + (point.y - y) ** 2 < point.r * point.r);
}

function polylineLength(line) {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) {
    total += Math.hypot((line[i][0] - line[i - 1][0]) * M_LON, (line[i][1] - line[i - 1][1]) * M_LAT);
  }
  return total;
}

function outerRing(feature) {
  if (!feature?.geometry) return null;
  if (feature.geometry.type === "Polygon") return feature.geometry.coordinates[0];
  if (feature.geometry.type === "MultiPolygon") return feature.geometry.coordinates[0][0];
  return null;
}

function centroid(ring) {
  let lon = 0;
  let lat = 0;
  const n = Math.max(ring.length - 1, 1);
  for (let i = 0; i < n; i += 1) {
    lon += ring[i][0];
    lat += ring[i][1];
  }
  return [lon / n, lat / n];
}

function lngLatBounds(ring) {
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const point of ring) {
    west = Math.min(west, point[0]);
    east = Math.max(east, point[0]);
    south = Math.min(south, point[1]);
    north = Math.max(north, point[1]);
  }
  return { west, east, south, north };
}

function bboxMeters(ring) {
  if (!ring.length) return { w: 0, h: 0 };
  const bounds = lngLatBounds(ring);
  return { w: (bounds.east - bounds.west) * M_LON, h: (bounds.north - bounds.south) * M_LAT };
}

function inside(x, y, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const yi = ring[i].y;
    const yj = ring[j].y;
    const xi = ring[i].x;
    const xj = ring[j].x;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0) + xi) hit = !hit;
  }
  return hit;
}

function pointInRing(lon, lat, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const yi = ring[i][1];
    const yj = ring[j][1];
    const xi = ring[i][0];
    const xj = ring[j][0];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function insideBox(lon, lat) {
  return lon >= TREE_BOX[0] && lon <= TREE_BOX[2] && lat >= TREE_BOX[1] && lat <= TREE_BOX[3];
}

function hash(a, b) {
  const n = Math.abs(Math.round(a * 1e5) * 73856093 + Math.round(b * 1e5) * 19349663);
  return n % 997;
}

// Soft ground color for the view. Campus lawns, the west slope, and parks stay
// green. The ground between surrounding blocks is a pale warm gray, with a
// slightly deeper street tone. No contour bands, no speckles, no planted rings.
const SHADE_BOUNDS = [126.9895, 37.5522, 127.0082, 37.5648];
const SHADE_W = 840;
const SHADE_H = 560;

export async function buildGroundShade(terrainBase, { land, campusRing, roads, blocks = [], blocked = [] }) {
  const tiles = await loadShadeTiles(terrainBase, SHADE_BOUNDS);
  const canvas = document.createElement("canvas");
  canvas.width = SHADE_W;
  canvas.height = SHADE_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const kind = document.createElement("canvas");
  kind.width = SHADE_W;
  kind.height = SHADE_H;
  const kctx = kind.getContext("2d", { willReadFrequently: true });
  const campus = document.createElement("canvas");
  campus.width = SHADE_W;
  campus.height = SHADE_H;
  const cctx = campus.getContext("2d", { willReadFrequently: true });
  const streets = document.createElement("canvas");
  streets.width = SHADE_W;
  streets.height = SHADE_H;
  const sctx = streets.getContext("2d", { willReadFrequently: true });

  const covers = [];
  const holes = [];
  for (const feature of land.features || []) {
    const tone = kindTone(feature.properties?.kind);
    if (!tone) continue;
    (tone === "#0000ff" ? holes : covers).push([tone, feature.geometry]);
  }
  for (const [tone, geometry] of covers) {
    kctx.fillStyle = tone;
    traceRings(kctx, geometry);
  }
  for (const [tone, geometry] of holes) {
    kctx.fillStyle = tone;
    traceRings(kctx, geometry);
  }
  for (const ring of blocked) {
    if (!ring) continue;
    kctx.fillStyle = "#0000ff";
    traceRing(kctx, ring);
  }
  cctx.fillStyle = "#fff";
  traceRing(cctx, campusRing);
  const built = document.createElement("canvas");
  built.width = SHADE_W;
  built.height = SHADE_H;
  const bctx = built.getContext("2d", { willReadFrequently: true });
  bctx.fillStyle = "#fff";
  bctx.strokeStyle = "#fff";
  bctx.lineJoin = "round";
  bctx.lineCap = "round";
  const metersPerPixel = ((SHADE_BOUNDS[2] - SHADE_BOUNDS[0]) * M_LON) / (SHADE_W - 1);
  bctx.lineWidth = Math.max(2, 22 / metersPerPixel);
  for (const feature of blocks) {
    for (const ring of outerRingsOf(feature.geometry)) {
      traceRing(bctx, ring);
      bctx.stroke();
    }
  }
  sctx.lineCap = "round";
  sctx.lineJoin = "round";
  sctx.strokeStyle = "#fff";
  const campusMask = cctx.getImageData(0, 0, SHADE_W, SHADE_H).data;
  for (const feature of roads?.features || []) {
    const line = feature.geometry?.type === "LineString" ? feature.geometry.coordinates : null;
    if (!line || line.length < 2) continue;
    sctx.lineWidth = Math.max(1.4, streetMeters(feature.properties?.class) / metersPerPixel);
    sctx.beginPath();
    let drawing = false;
    for (let i = 0; i < line.length; i += 1) {
      const [x, y] = projectShade(line[i][0], line[i][1]);
      const inside = i > 0 && segmentInsideCampus(line[i - 1], line[i], campusMask);
      if (inside) {
        drawing = false;
        continue;
      }
      if (!drawing) {
        const start = i === 0 ? [x, y] : projectShade(line[i - 1][0], line[i - 1][1]);
        sctx.moveTo(start[0], start[1]);
        drawing = true;
      }
      sctx.lineTo(x, y);
    }
    sctx.stroke();
  }

  const elev = new Float32Array(SHADE_W * SHADE_H);
  for (let y = 0; y < SHADE_H; y += 1) {
    for (let x = 0; x < SHADE_W; x += 1) {
      const [lon, lat] = unprojectShade(x, y);
      elev[y * SHADE_W + x] = sampleTerrarium(tiles, lon, lat);
    }
  }
  const smooth = boxBlur(boxBlur(elev, SHADE_W, SHADE_H, 5), SHADE_W, SHADE_H, 5);
  const metersPerPixelY = ((SHADE_BOUNDS[3] - SHADE_BOUNDS[1]) * M_LAT) / (SHADE_H - 1);
  const light = normalize3(-0.45, 0.55, 0.7);
  const relief = new Float32Array(SHADE_W * SHADE_H);
  relief.fill(0.62);
  for (let y = 1; y < SHADE_H - 1; y += 1) {
    for (let x = 1; x < SHADE_W - 1; x += 1) {
      const dzdx = (smooth[y * SHADE_W + x + 1] - smooth[y * SHADE_W + x - 1]) / (2 * metersPerPixel);
      const dzdy = (smooth[(y - 1) * SHADE_W + x] - smooth[(y + 1) * SHADE_W + x]) / (2 * metersPerPixelY);
      const len = Math.hypot(-dzdx, -dzdy, 1);
      relief[y * SHADE_W + x] = (-dzdx * light[0] + -dzdy * light[1] + light[2]) / len;
    }
  }

  const kinds = kctx.getImageData(0, 0, SHADE_W, SHADE_H).data;
  const streetMask = sctx.getImageData(0, 0, SHADE_W, SHADE_H).data;
  const builtMask = bctx.getImageData(0, 0, SHADE_W, SHADE_H).data;
  const image = ctx.createImageData(SHADE_W, SHADE_H);
  const out = image.data;
  for (let y = 0; y < SHADE_H; y += 1) {
    for (let x = 0; x < SHADE_W; x += 1) {
      const i = (y * SHADE_W + x) * 4;
      const kr = kinds[i];
      const kg = kinds[i + 1];
      const kb = kinds[i + 2];
      if (kb > 140) continue;
      const [lon, lat] = unprojectShade(x, y);
      const xm = lon * M_LON;
      const ym = lat * M_LAT;
      const n = valueNoise(xm, ym, 160) * 0.6 + valueNoise(xm + 40, ym - 25, 280) * 0.4 - 0.5;
      const lit = smoothstep(0.5, 0.74, relief[y * SHADE_W + x]);
      const onCampus = campusMask[i] > 128;
      const onStreet = streetMask[i] > 40 && !onCampus;
      const nearBlock = builtMask[i] > 40;
      const park = kg > 165 && kg < 235 && kr < 50;
      const slopeWood = kr > 140 && kg < 90;
      const west = smoothstep(126.9994, 126.99715, lon);
      let r;
      let g;
      let b;
      let a = 255;
      if (onCampus) {
        const bias = kg > 210 ? 4 : kg > 150 ? 0 : kg > 80 ? -4 : 0;
        r = 180 + bias + n * 6;
        g = 228 + bias * 0.35 + n * 4;
        b = 144 + bias * 0.15 + n * 3;
      } else if (onStreet) {
        r = 206;
        g = 198;
        b = 184;
      } else if (park) {
        r = 168 + n * 6;
        g = 214 + n * 4;
        b = 138 + n * 3;
      } else if (!nearBlock && west > 0 && (slopeWood || kg > 80)) {
        const t = clamp((smooth[y * SHADE_W + x] - 48) / 72, 0, 1);
        const gain = 0.94 + 0.1 * lit;
        const hr = (132 + t * 40 + n * 4) * gain;
        const hg = (184 + t * 34 + n * 3) * gain;
        const hb = (104 + t * 24 + n * 2) * gain;
        const lotR = 228 + n * 3;
        const lotG = 222 + n * 2;
        const lotB = 210 + n * 2;
        r = lotR * (1 - west) + hr * west;
        g = lotG * (1 - west) + hg * west;
        b = lotB * (1 - west) + hb * west;
      } else {
        const lotR = 228 + n * 3;
        const lotG = 222 + n * 2;
        const lotB = 210 + n * 2;
        const eastOpen = smoothstep(127.0004, 127.0009, lon) * smoothstep(127.00265, 127.00215, lon)
          * smoothstep(37.55805, 37.5585, lat) * smoothstep(37.56125, 37.5608, lat);
        const glow = clamp((lat - 37.5594) * 7000 - (lon - 127.0015) * 3500, -1, 1) * 3.5;
        const finR = 232 + glow + n * 1.2;
        const finG = 220 + glow * 0.55 + n * 0.8;
        const finB = 201 + glow * 0.25 + n * 0.5;
        r = lotR * (1 - eastOpen) + finR * eastOpen;
        g = lotG * (1 - eastOpen) + finG * eastOpen;
        b = lotB * (1 - eastOpen) + finB * eastOpen;
      }
      out[i] = clamp(r, 0, 255);
      out[i + 1] = clamp(g, 0, 255);
      out[i + 2] = clamp(b, 0, 255);
      out[i + 3] = a;
    }
  }
  ctx.putImageData(image, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve));
  if (!blob) return null;
  const [west, south, east, north] = SHADE_BOUNDS;
  return {
    url: URL.createObjectURL(blob),
    coordinates: [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ],
  };
}

function kindTone(kind) {
  if (kind === "forest" || kind === "wood" || kind === "scrub") return "#ff0000";
  if (kind === "garden") return "#009000";
  if (kind === "park" || kind === "grassland" || kind === "recreation_ground") return "#00c800";
  if (kind === "grass") return "#00ff00";
  if (kind === "pitch" || kind === "flowerbed" || kind === "track" || kind === "plaza" || kind === "apron") return "#0000ff";
  return null;
}

function streetMeters(cls) {
  if (cls === "primary" || cls === "secondary") return 16;
  if (cls === "primary_link") return 13;
  if (cls === "service") return 9;
  if (cls === "pedestrian") return 11;
  return 13.6;
}

function outerRingsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry.coordinates[0]];
  if (geometry.type === "MultiPolygon") return geometry.coordinates.map((polygon) => polygon[0]);
  return [];
}

function traceRings(ctx, geometry) {
  if (!geometry) return;
  const rings = geometry.type === "Polygon" ? [geometry.coordinates[0]] : geometry.type === "MultiPolygon" ? geometry.coordinates.map((polygon) => polygon[0]) : [];
  for (const ring of rings) traceRing(ctx, ring);
}

function traceRing(ctx, ring) {
  if (!ring || ring.length < 3) return;
  ctx.beginPath();
  const [x, y] = projectShade(ring[0][0], ring[0][1]);
  ctx.moveTo(x, y);
  for (let i = 1; i < ring.length; i += 1) {
    const [px, py] = projectShade(ring[i][0], ring[i][1]);
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function projectShade(lon, lat) {
  const [west, south, east, north] = SHADE_BOUNDS;
  return [((lon - west) / (east - west)) * (SHADE_W - 1), ((north - lat) / (north - south)) * (SHADE_H - 1)];
}

function unprojectShade(x, y) {
  const [west, south, east, north] = SHADE_BOUNDS;
  return [west + (x / (SHADE_W - 1)) * (east - west), north - (y / (SHADE_H - 1)) * (north - south)];
}

function segmentInsideCampus(a, b, mask) {
  const [x, y] = projectShade((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  const px = Math.max(0, Math.min(SHADE_W - 1, Math.round(x)));
  const py = Math.max(0, Math.min(SHADE_H - 1, Math.round(y)));
  return mask[(py * SHADE_W + px) * 4] > 128;
}

async function loadShadeTiles(terrainBase, bounds) {
  const z = 15;
  const x0 = tileX(bounds[0], z);
  const x1 = tileX(bounds[2], z);
  const y0 = tileY(bounds[3], z);
  const y1 = tileY(bounds[1], z);
  const tiles = new Map();
  const jobs = [];
  for (let tx = x0; tx <= x1; tx += 1) {
    for (let ty = y0; ty <= y1; ty += 1) {
      jobs.push(
        loadTilePixels(`${terrainBase}/${z}/${tx}/${ty}.png`).then((pixels) => {
          if (pixels) tiles.set(`${tx}/${ty}`, pixels);
        }),
      );
    }
  }
  await Promise.all(jobs);
  return tiles;
}

function loadTilePixels(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      resolve(ctx.getImageData(0, 0, 256, 256).data);
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function sampleTerrarium(tiles, lon, lat) {
  const z = 15;
  const n = 2 ** z;
  const xf = ((lon + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const tx = Math.floor(xf);
  const ty = Math.floor(yf);
  const data = tiles.get(`${tx}/${ty}`);
  if (!data) return 70;
  const px = Math.max(0, Math.min(255, Math.floor((xf - tx) * 256)));
  const py = Math.max(0, Math.min(255, Math.floor((yf - ty) * 256)));
  const i = (py * 256 + px) * 4;
  const elevation = data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
  return elevation > 0 && elevation < 500 ? elevation : 70;
}

function tileX(lon, z) {
  return Math.floor(((lon + 180) / 360) * 2 ** z);
}

function tileY(lat, z) {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z);
}

function boxBlur(src, width, height, radius) {
  const tmp = new Float32Array(width * height);
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const prefix = new Float64Array(width + 1);
    for (let x = 0; x < width; x += 1) prefix[x + 1] = prefix[x] + src[y * width + x];
    for (let x = 0; x < width; x += 1) {
      const a = Math.max(0, x - radius);
      const b = Math.min(width - 1, x + radius);
      tmp[y * width + x] = (prefix[b + 1] - prefix[a]) / (b - a + 1);
    }
  }
  for (let x = 0; x < width; x += 1) {
    const prefix = new Float64Array(height + 1);
    for (let y = 0; y < height; y += 1) prefix[y + 1] = prefix[y] + tmp[y * width + x];
    for (let y = 0; y < height; y += 1) {
      const a = Math.max(0, y - radius);
      const b = Math.min(height - 1, y + radius);
      out[y * width + x] = (prefix[b + 1] - prefix[a]) / (b - a + 1);
    }
  }
  return out;
}

function valueNoise(x, y, cell) {
  const fx = x / cell;
  const fy = y / cell;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = noiseHash(ix, iy);
  const b = noiseHash(ix + 1, iy);
  const c = noiseHash(ix, iy + 1);
  const d = noiseHash(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function noiseHash(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) % 1024 / 1023;
}

function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
