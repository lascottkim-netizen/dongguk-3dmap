import { court, courtIcon } from "./paljeongdo.js";
import { decorateBuildings, createCampusLayer } from "./buildings3d.js?v=facades2";
import { buildGrounds, buildGroundShade, fitSurveyedCanopies, schematicPlanting, slopeDressing, tagCampusGrounds, withoutElongatedTracks } from "./landscape.js";
import { indexGraph, planRoute } from "./route.js";

const root = new URL(".", window.location.href).href;
const FILTERS = [
  { id: "main", label: "주요", categories: ["building", "gate", "outdoor", "monument", "food", "parking"] },
  { id: "all", label: "전체", categories: null },
  { id: "building", label: "건물", categories: ["building"] },
  { id: "outdoor", label: "출입·야외", categories: ["gate", "outdoor", "monument"] },
  { id: "parking", label: "주차", categories: ["parking"] },
  { id: "food", label: "식당·카페", categories: ["food"] },
  { id: "shop", label: "편의", categories: ["shop", "lounge", "bank", "other"] },
  { id: "amenity", label: "시설", categories: ["amenity"] },
];
const GROUP_ORDER = ["건물", "출입구", "주차장", "야외", "기념", "식당·카페", "매점·기념품", "라운지·세미나", "은행", "편의시설", "기타"];
const ZOOM_FLOOR = {
  building: 0,
  gate: 0,
  parking: 0,
  outdoor: 15.8,
  monument: 16.4,
  food: 16.85,
  shop: 17,
  lounge: 17,
  bank: 17,
  amenity: 17.3,
  other: 17.3,
};
const HEIGHT_NOTE = {
  osm: "높이는 OpenStreetMap에 적힌 값입니다.",
  "osm-levels": "높이는 OpenStreetMap 층수를 층당 약 3.2m로 환산한 값이라 실제와 다를 수 있습니다.",
  schematic: "높이 기록이 없어 건물 규모로 잡은 도식 높이입니다.",
  reference: "높이는 공개된 층수와 설계 설명에 맞춘 모형입니다.",
  overture: "높이는 Overture Maps에 적힌 값입니다.",
  "overture-levels": "높이는 Overture Maps 층수를 환산한 값입니다.",
};

const $ = (id) => document.getElementById(id);
const state = {
  places: [],
  byId: new Map(),
  heights: new Map(),
  buildings: new Map(),
  graph: null,
  adj: null,
  meta: null,
  filter: "main",
  labelMode: "names",
  selectedId: null,
  generic: false,
  fromId: null,
  toId: null,
  is3d: true,
  terrainView: false,
  orbit: false,
  suppressClick: false,
  orbitDragged: false,
};

const map = new maplibregl.Map({
  container: "map",
  style: style(root),
  center: [127.00072, 37.55802],
  zoom: 17.02,
  pitch: 52,
  bearing: -20,
  fadeDuration: 0,
  maxTileCacheSize: 256,
  refreshExpiredTiles: false,
  maxPitch: 70,
  minZoom: 14.15,
  maxZoom: 20.6,
  maxBounds: [
    [126.9895, 37.5522],
    [127.0082, 37.5648],
  ],
  attributionControl: false,
  antialias: true,
  hash: false,
});

map.addControl(new maplibregl.ScaleControl({ maxWidth: 90, unit: "metric" }), "bottom-left");
map.dragRotate.enable();
map.touchZoomRotate.enable();
map.touchPitch.enable();
map.keyboard.enable();

const labels = $("labels");
const labelEls = new Map();

boot().catch((error) => {
  console.error(error);
  $("loading").textContent = "지도를 불러오지 못했습니다. 이 폴더를 웹 서버로 열어 주세요.";
});

async function boot() {
  const [officialPlaces, parkingPlaces, buildings, graph, meta, levelAreas, doors] = await Promise.all([
    load("data/places.json"),
    load("data/parking-places.json"),
    load("data/buildings.geojson"),
    load("data/walk-graph.json"),
    load("data/meta.json"),
    load("data/level-areas.json"),
    load("data/entrance-doors.geojson").catch(() => emptyCollection()),
  ]);
  state.doors = doors.features;
  state.forumRing = levelAreas["팔정도"];
  // Schematic along the southern edge of the yard in the admissions guide, p.44.
  const studio = {
    id: "sculpture", name: "조소실습장", aliases: ["조소 실습장", "조소실"],
    lon: 127.00164, lat: 37.55622, category: "building", group: "건물",
    defaultVisible: true, footprintId: "sculpture", verified: false,
    note: "대운동장 동쪽 실습 마당 옆입니다. 위치와 윤곽은 안내도 기준 추정입니다.",
  };
  officialPlaces.push(studio);
  buildings.features.push({
    type: "Feature",
    properties: { id: studio.id, role: "campus", placeIds: studio.id, heightSource: "guide" },
    geometry: { type: "Polygon", coordinates: [[
      [127.00139,37.55622], [127.00186,37.55613], [127.00189,37.55622],
      [127.00142,37.55631], [127.00139,37.55622],
    ]] },
  });
  decorateBuildings(buildings.features);
  state.places = [...officialPlaces.map(p => ({ ...p, ...court[p.id] })), court.paljeongdo, ...parkingPlaces];
  state.byId = new Map(state.places.map((place) => [place.id, place]));
  state.graph = graph;
  state.adj = indexGraph(graph);
  state.meta = meta;
  state.campusFeatures = buildings.features.filter((feature) => feature.properties.role !== "context");
  state.contextFeatures = buildings.features.filter((feature) => feature.properties.role === "context" && !lotPad(feature));
  for (const feature of state.contextFeatures) feature.properties.bbox = ringBox(feature);
  for (const feature of buildings.features) {
    state.buildings.set(feature.properties.id, feature.properties);
    state.heights.set(feature.properties.id, feature.properties.visualHeight || feature.properties.height || 0);
  }
  buildLabels();
  buildFilters();
  renderDirectory();
  bindUi();
  const startMap = () => {
    addData(root);
    map.setLight({ anchor: "viewport", color: "#fffaf4", intensity: 0.82, position: [1.2, 170, 52] });
    fitCampus(false);
    applyHash();
    requestAnimationFrame(layoutLabels);
    map.once("idle", finishLoading);
  };
  if (map.isStyleLoaded()) startMap();
  else map.on("load", startMap);
  map.on("move", scheduleLabels);
  map.on("idle", scheduleLabels);
  map.on("render", scheduleLabels);
  map.on("moveend", scheduleLabels);
  map.on("error", (event) => console.error(event.error || event));
  map.on("rotate", () => {
    $("needle").style.transform = `rotate(${-map.getBearing()}deg)`;
  });
  map.on("pitch", () => {
    const pitch = Math.round(map.getPitch());
    $("tilt").value = String(pitch);
    $("tilt-val").textContent = `${pitch}°`;
    state.is3d = pitch > 2;
    if (map.getLayer("campus-flat")) syncDimensionalLayers();
    syncEntranceLayers();
    $("mode").textContent = state.is3d ? "3D" : "2D";
    $("mode").setAttribute("aria-pressed", String(state.is3d));
  });
  map.on("click", onMapClick);
  map.on("mousemove", (event) => {
    const campus = campusAt(event.lngLat.lng, event.lngLat.lat);
    const context = campus ? null : contextAt(event.lngLat.lng, event.lngLat.lat);
    map.getCanvas().style.cursor = campus || context ? "pointer" : "";
  });
  setTimeout(finishLoading, 8000);
}

function finishLoading() {
  $("loading").classList.add("done");
}

async function load(path) {
  const response = await fetch(root + path);
  if (!response.ok) throw new Error(path);
  return response.json();
}

function style(base) {
  const dem = `${base}terrain/{z}/{x}/{y}.png`;
  return {
    version: 8,
    sources: { dem: { type: "raster-dem", tiles: [dem], encoding: "terrarium", tileSize: 256, minzoom: 11, maxzoom: 15 } },
    terrain: { source: "dem", exaggeration: 1 },
    sky: {
      "sky-color": "#d7e8f8",
      "horizon-color": "#f8f4e8",
      "fog-color": "#eef6e6",
      "sky-horizon-blend": 0.62,
      "horizon-fog-blend": 0.28,
      "fog-ground-blend": 0.16,
    },
    layers: [{ id: "background", type: "background", paint: { "background-color": "#e3f0d4" } }],
  };
}

function roadRank() {
  return [
    "match",
    ["get", "class"],
    "service", 1,
    "residential", 2,
    "pedestrian", 2,
    "unclassified", 3,
    "tertiary", 4,
    "secondary", 5,
    "primary_link", 6,
    "primary", 8,
    3,
  ];
}

function roadRibbon(scale) {
  const at = (metersPerPixel) => {
    const px = (meters) => (meters * scale) / metersPerPixel;
    return [
      "match",
      ["get", "class"],
      "primary", px(16),
      "primary_link", px(12),
      "secondary", px(13),
      "tertiary", px(11),
      "residential", px(9.5),
      "service", px(6.2),
      "pedestrian", px(7.2),
      "unclassified", px(8.5),
      px(8),
    ];
  };
  return ["interpolate", ["linear"], ["zoom"], 15, at(1.55), 16, at(0.78), 17, at(0.48), 18, at(0.32)];
}

function pathRibbon(scale) {
  const at = (metersPerPixel) => {
    const px = (meters) => (meters * scale) / metersPerPixel;
    return ["match", ["get", "kind"], "steps", px(6.2), "pedestrian", px(6.8), "footway", px(5.8), "service", px(5), px(5.4)];
  };
  return ["interpolate", ["linear"], ["zoom"], 15, at(1.45), 16, at(0.72), 17, at(0.44), 18, at(0.3)];
}

// Screen-scale relief is symbolic: no assumed rise or uphill direction.
function addStairGraphics() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d");
  const shade = ctx.createLinearGradient(0, 0, 16, 0);
  shade.addColorStop(0, "#fff9e9");
  shade.addColorStop(0.12, "#e8dfce");
  shade.addColorStop(0.69, "#c7bba7");
  shade.addColorStop(0.7, "#a1917e");
  shade.addColorStop(1, "#756854");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 16, 32);
  map.addImage("stone-step", ctx.getImageData(0, 0, 16, 32), { pixelRatio: 2 });

  canvas.width = canvas.height = 64;
  ctx.scale(3, 3);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.roundRect(1, 1, 19, 19, 5);
  ctx.fillStyle = "#604936";
  ctx.fill();
  ctx.strokeStyle = "#fffaf0";
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, 15);
  for (let n = 0; n < 3; n++) {
    ctx.lineTo(7 + n * 3.5, 15 - n * 3.5);
    ctx.lineTo(7 + n * 3.5, 11.5 - n * 3.5);
  }
  ctx.lineTo(17, 4.5);
  ctx.lineWidth = 2;
  ctx.stroke();
  map.addImage("stairs-icon", ctx.getImageData(0, 0, 64, 64), { pixelRatio: 3 });
}

// Tiny context footprints inside the empty east parcels. They read as leftover
// pads on the open ground. The tall block beside them stays.
function lotPad(feature) {
  const box = [127.0009, 37.55895, 127.00248, 37.5615];
  const ring = feature.geometry?.type === "Polygon" ? feature.geometry.coordinates[0] : feature.geometry?.coordinates?.[0]?.[0];
  if (!ring || ring.length < 3) return false;
  let area = 0;
  let lon = 0;
  let lat = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area += a[0] * b[1] - b[0] * a[1];
    lon += a[0];
    lat += a[1];
  }
  lon /= ring.length;
  lat /= ring.length;
  if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) return false;
  const meters = Math.abs(area) * 0.5 * 111320 * 111320 * Math.cos((37.56 * Math.PI) / 180);
  return meters < 220;
}

// Residential ways that only close the empty parcels between 법학관, 다향관,
// 반야관 and the tall block. A way is removed when most of it lies in that
// ground. Streets that run on through, such as the road past 반야관, stay.
function withoutLotOutlines(roads) {
  const box = [127.00055, 37.55825, 127.0027, 37.56165];
  const metersLon = 111320 * Math.cos((37.56 * Math.PI) / 180);
  const features = roads.features.filter((feature) => {
    const kind = feature.properties?.class;
    if ((kind !== "residential" && kind !== "service") || feature.geometry?.type !== "LineString") return true;
    const line = feature.geometry.coordinates;
    let total = 0;
    let inside = 0;
    for (let i = 1; i < line.length; i += 1) {
      const a = line[i - 1];
      const b = line[i];
      const len = Math.hypot((b[0] - a[0]) * metersLon, (b[1] - a[1]) * 111320);
      if (len === 0) continue;
      total += len;
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const hits = [a, mid, b].filter((point) => point[0] >= box[0] && point[0] <= box[2] && point[1] >= box[1] && point[1] <= box[3]).length;
      inside += len * (hits / 3);
    }
    return !(total > 0 && total < 280 && inside / total >= 0.55);
  });
  return { type: "FeatureCollection", features };
}

// A long stair way south of the campus reads as an orange outlined strip on
// the pale ground. Real stairs on and beside the campus stay.
function withoutExteriorStairs(paths, campusRing) {
  const metersLon = 111320 * Math.cos((37.56 * Math.PI) / 180);
  const features = paths.features.filter((feature) => {
    if (feature.properties?.kind !== "steps" || feature.geometry?.type !== "LineString") return true;
    const line = feature.geometry.coordinates;
    let total = 0;
    let near = false;
    for (let i = 0; i < line.length; i += 1) {
      const point = line[i];
      if (pointInRing(point[0], point[1], campusRing) || distanceToRing(point[0], point[1], campusRing) < 25) near = true;
      if (i === 0) continue;
      const prev = line[i - 1];
      total += Math.hypot((point[0] - prev[0]) * metersLon, (point[1] - prev[1]) * 111320);
    }
    return near || total <= 80;
  });
  return { type: "FeatureCollection", features };
}

function distanceToRing(lon, lat, ring) {
  const metersLon = 111320 * Math.cos((lat * Math.PI) / 180);
  const px = lon * metersLon;
  const py = lat * 111320;
  let best = Infinity;
  for (let i = 1; i < ring.length; i += 1) {
    const ax = ring[i - 1][0] * metersLon;
    const ay = ring[i - 1][1] * 111320;
    const bx = ring[i][0] * metersLon;
    const by = ring[i][1] * 111320;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(px - (ax + dx * t), py - (ay + dy * t)));
  }
  return best;
}

function addData(base) {
  const geo = (name) => ({ type: "geojson", data: `${base}data/${name}`, promoteId: "id" });
  map.addSource("land", { type: "geojson", data: emptyCollection() });
  map.addSource("grounds", { type: "geojson", data: emptyCollection() });
  map.addSource("markings", { type: "geojson", data: emptyCollection() });
  map.addSource("shadows", { type: "geojson", data: buildingShadows(state.campusFeatures) });
  map.addSource("slope", { type: "geojson", data: emptyCollection() });
  map.addSource("campus", { type: "geojson", data: `${base}data/campus.geojson` });
  map.addSource("roads", { type: "geojson", data: `${base}data/roads.geojson` });
  map.addSource("paths", { type: "geojson", data: emptyCollection() });
  addStairGraphics();
  map.addSource("buildings", { type: "geojson", promoteId: "id", data: { type: "FeatureCollection", features: state.campusFeatures } });
  map.addSource("context-stable", {type:"geojson",data:{type:"FeatureCollection",features:state.contextFeatures || []}});
  map.addSource("trees", { type: "geojson", data: emptyCollection() });
  Promise.all([
    load("data/land.geojson"),
    load("data/paths.geojson"),
    load("data/roads.geojson"),
    load("data/campus.geojson"),
    load("data/trees.geojson"),
    load("data/walk-review.json").catch(() => []),
  ]).then(([land, paths, roads, campus, trees, reviews]) => {
    const streets = withoutLotOutlines(roads);
    const campusRing = campus.features[0].geometry.coordinates[0];
    const walks = withoutExteriorStairs(paths, campusRing);
    map.getSource("roads").setData(streets);
    const byLine = new Map(reviews.map(r => [JSON.stringify(r.coordinates), r]));
    for (const feature of walks.features) {
      const review = byLine.get(JSON.stringify(feature.geometry.coordinates));
      if (!review || (review.kind === "steps" ? "steps" : "footway") !== feature.properties.kind) continue;
      Object.assign(feature.properties, { review: review.kind, way: review.way });
    }
    map.getSource("paths").setData(walks);
    const grounds = tagCampusGrounds(withoutElongatedTracks(land));
    const field = buildGrounds(grounds, state.forumRing);
    const slopeLines = slopeDressing(grounds, {
      roads: streets,
      blocked: [field.fieldRing, field.plazaRing, field.practiceRing, field.forumRing],
      buildings: state.campusFeatures,
    });
    map.getSource("land").setData(grounds);
    map.getSource("grounds").setData(field.polygons);
    map.getSource("markings").setData(field.lines);
    map.getSource("slope").setData({ type: "FeatureCollection", features: slopeLines });
    fitSurveyedCanopies(trees);
    trees.features.forEach((feature, index) => {
      const [lon, lat] = feature.geometry.coordinates[0][0];
      feature.properties.tone = Math.abs(Math.round(lon * 100000 + lat * 100000 + index)) % 4;
    });
    const planting = schematicPlanting({
      paths: walks,
      roads: streets,
      land: grounds,
      campusRing,
      buildings: state.campusFeatures,
      fieldRing: field.fieldRing,
      plazaRing: field.plazaRing,
      practiceRing: field.practiceRing,
      forumRing: field.forumRing,
      slopeLines,
    });
    trees.features.push(...planting.features);
    map.getSource("trees").setData(trees);
    buildGroundShade(`${base}terrain`, {
      land: grounds,
      campusRing,
      roads: streets,
      blocks: state.contextFeatures,
      blocked: [field.forumRing, field.fieldRing, field.plazaRing].filter(Boolean),
    })
      .then((shade) => {
        if (!shade || map.getSource("ground-shade")) return;
        map.addSource("ground-shade", { type: "image", url: shade.url, coordinates: shade.coordinates });
        map.addLayer(
          {
            id: "ground-shade",
            type: "raster",
            source: "ground-shade",
            layout: { visibility: state.terrainView ? "none" : "visible" },
            paint: { "raster-opacity": 1, "raster-fade-duration": 0, "raster-resampling": "linear" },
          },
          "grounds",
        );
        document.body.dataset.groundShade = "1";
      })
      .catch((error) => console.error(error));
  });
  map.addSource("campus-entrances", { type: "geojson", data: `${base}data/campus-entrances.geojson` });
  map.addSource("route", { type: "geojson", data: emptyCollection() });
  map.addSource("transit-landmarks",{type:"geojson",data:{type:"FeatureCollection",features:[
    {type:"Feature",properties:{name:"동대입구역",line:"3"},geometry:{type:"Point",coordinates:[127.0054,37.5591]}},
    {type:"Feature",properties:{name:"충무로역",line:"3·4"},geometry:{type:"Point",coordinates:[126.9940,37.5613]}}
  ]}});


  map.addLayer({
    id: "hillshade",
    type: "hillshade",
    source: "dem",
    paint: {
      "hillshade-exaggeration": 0.34,
      "hillshade-shadow-color": "#9d9078",
      "hillshade-highlight-color": "#fffaf2",
      "hillshade-accent-color": "#d7c4a4",
    },
  });
  map.addLayer({
    id: "contours",
    type: "line",
    source: geo("contours.geojson"),
    layout: { visibility: state.terrainView ? "visible" : "none", "line-join": "round" },
    paint: {
      "line-color": "#635435",
      "line-opacity": ["case", ["==", ["%", ["get", "m"], 20], 0], 0.78, 0.44],
      "line-width": ["case", ["==", ["%", ["get", "m"], 20], 0], 2, 1.25],
    },
  });
  map.addLayer({
    id: "land",
    type: "fill",
    source: "land",
    paint: {
      "fill-color": [
        "match",
        ["get", "kind"],
        "forest", "#8fce6e",
        "wood", "#8fce6e",
        "scrub", "#c6e2ae",
        "pitch", "#5ec85a",
        "apron", "#d9cbb6",
        "plaza", "#ead7b0",
        "track", "#e0a090",
        "park", "#b7e29a",
        "garden", "#9ad56f",
        "grass", "#b7e59a",
        "recreation_ground", "#b4e096",
        "playground", "#7ed46a",
        "flowerbed", "#f3c3c8",
        "grassland", "#c6e7a4",
        "#c8e6ae",
      ],
      "fill-opacity": 0.92,
    },
  });
  map.addLayer({
    id: "campus-ground",
    type: "fill",
    source: "campus",
    paint: { "fill-color": "#b4e38c", "fill-opacity": 0.96 },
  });
  map.addLayer({
    id: "woods",
    type: "fill",
    source: "land",
    filter: ["match", ["get", "kind"], ["forest", "wood", "scrub"], true, false],
    paint: {
      "fill-color": "#8fce6e",
      "fill-opacity": 1,
    },
  });
  map.addLayer({
    id: "forum",
    type: "fill",
    source: "grounds",
    filter: ["==", ["get", "kind"], "forum"],
    paint: { "fill-color": "#e6d3b2", "fill-opacity": 1 },
  });
  map.addLayer({
    id: "plantings",
    type: "fill",
    source: "land",
    filter: ["match", ["get", "kind"], ["grass", "garden", "pitch", "playground", "flowerbed", "park"], true, false],
    paint: {
      "fill-color": [
        "match",
        ["get", "kind"],
        "pitch", "#4ec85a",
        "playground", "#7ad86a",
        "flowerbed", "#f4b7c4",
        "garden", "#8ed45f",
        "park", "#a8dc84",
        "#b4e892",
      ],
      "fill-opacity": 0.95,
    },
  });
  map.addLayer({
    id: "grounds",
    type: "fill",
    source: "grounds",
    filter: ["!=", ["get", "kind"], "forum"],
    paint: {
      "fill-color": [
        "match",
        ["get", "kind"],
        "track", "#e15d45",
        "court", "#7ecf72",
        "plaza", "#e4d2ae",
        "apron", "#d9cbb6",
        "dirt", "#d2c09a",
        "stand", "#c75b45",
        "emblem", "#e3b423",
        "#3eae60",
      ],
      "fill-opacity": 1,
    },
  });
  map.addLayer({
    id: "markings",
    type: "line",
    source: "markings",
    paint: {
      "line-color": [
        "match",
        ["get", "kind"],
        "ray", "#fbf6ec",
        "curb", "#f7d7cf",
        "lane", "#f3b2a4",
        "#f7fff8",
      ],
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        15.5,
        ["match", ["get", "kind"], "ray", 1.8, "curb", 2.2, "lane", 1.4, 1.5],
        17,
        ["match", ["get", "kind"], "ray", 2.8, "curb", 3.4, "lane", 2.1, 2.4],
        18,
        ["match", ["get", "kind"], "ray", 4.2, "curb", 5, "lane", 3.2, 3.6],
      ],
      "line-opacity": 0.95,
    },
  });
  map.addLayer({
    id: "shadows",
    type: "fill",
    source: "shadows",
    paint: { "fill-color": "#8b9984", "fill-opacity": 0.16 },
  });
  map.addLayer({
    id: "lawn-edge",
    type: "line",
    source: "land",
    filter: ["match", ["get", "kind"], ["grass", "garden", "park"], true, false],
    paint: { "line-color": "#4f8a42", "line-width": 1.3, "line-opacity": 0.75 },
  });
  map.addLayer({
    id: "slope-casing",
    type: "line",
    source: "slope",
    paint: {
      "line-color": ["match", ["get", "kind"], "steps", "#946e43", "#a69a87"],
      "line-width": pathRibbon(1.24),
    },
    layout: { "line-cap": "round", "line-join": "round" },
  });
  map.addLayer({
    id: "slope-paths",
    type: "line",
    source: "slope",
    paint: {
      "line-color": ["match", ["get", "kind"], "steps", "#caa16b", "#d5c6af"],
      "line-width": pathRibbon(1.05),
    },
    layout: { "line-cap": "round", "line-join": "round" },
  });
  map.addLayer({
    id: "road-casing",
    type: "line",
    source: "roads",
    paint: {
      "line-color": "#85898b",
      "line-width": roadRibbon(1.12),
      "line-opacity": 1,
    },
    layout: { "line-cap": "butt", "line-join": "round", "line-sort-key": roadRank() },
  });
  map.addLayer({
    id: "roads",
    type: "line",
    source: "roads",
    paint: {
      "line-color": ["match",["get","class"],["primary","secondary","tertiary"],"#b4b8ba","#c4c7c8"],
      "line-width": roadRibbon(1),
      "line-opacity": 1,
    },
    layout: { "line-cap": "butt", "line-join": "round", "line-sort-key": roadRank() },
  });
  map.addLayer({
    id: "paths-casing",
    type: "line",
    source: "paths",
    filter: ["all", ["!=", ["get", "routeKind"], 1], ["!=", ["get", "kind"], "steps"]],
    paint: {
      "line-color": "#a69a87",
      "line-width": pathRibbon(1.24),
    },
    layout: { "line-cap": "butt", "line-join": "round" },
  });
  map.addLayer({
    id: "paths",
    type: "line",
    source: "paths",
    filter: ["!=", ["get", "routeKind"], 1],
    paint: {
      "line-color": ["case",
        ["==", ["get", "kind"], "steps"], "#c7bba7",
        ["==", ["get", "review"], "slope"], "#65b6b2",
        ["==", ["get", "review"], "plaza"], "#fff4d8",
        "#d5c6af"],
      "line-width": pathRibbon(1),
    },
    layout: { "line-cap": "butt", "line-join": "round" },
  });
  map.addLayer({
    id: "service-casing",
    type: "line",
    source: "paths",
    filter: ["==", ["get", "routeKind"], 1],
    paint: {
      "line-color": "#93918b",
      "line-width": pathRibbon(1.2),
    },
    layout: { "line-cap": "butt", "line-join": "round" },
  });
  map.addLayer({
    id: "service-paths",
    type: "line",
    source: "paths",
    filter: ["==", ["get", "routeKind"], 1],
    paint: {
      "line-color": "#bdb9af",
      "line-width": pathRibbon(0.9),
    },
    layout: { "line-cap": "butt", "line-join": "round" },
  });
  map.addLayer({
    id: "stair-treads",
    type: "line",
    source: "paths",
    filter: ["==", ["get", "kind"], "steps"],
    paint: { "line-pattern": "stone-step", "line-width": pathRibbon(1) },
    layout: { "line-cap": "butt", "line-join": "round" },
  });
  const extrusion = {
    "fill-extrusion-height": ["get", "height"],
    "fill-extrusion-base": 0,
    "fill-extrusion-vertical-gradient": true,
  };
  map.addLayer({
    id: "context-buildings",
    type: "fill-extrusion",
    source: "context-stable",
    filter: ["==", ["get", "role"], "context"],
    paint: {
      ...extrusion,
      "fill-extrusion-color": "#d9dcdf",
      "fill-extrusion-opacity": 1,
    },
  });
  state.campusLayer = createCampusLayer(state.campusFeatures, state.doors);
  map.addLayer(state.campusLayer);
  map.addLayer({id:"context-flat",type:"fill",source:"context-stable",filter:["==",["get","role"],"context"],paint:{"fill-color":"#d9dcdf","fill-outline-color":"#aab0b5"}});
  map.addLayer({id:"campus-flat",type:"fill",source:"buildings",filter:["!=" ,["get","role"],"context"],paint:{"fill-color":"#e5c9a4","fill-outline-color":"#886c50"}});
  map.addLayer({
    id: "trunks",
    type: "fill-extrusion",
    source: "trees",
    filter: ["==", ["get", "part"], "trunk"],
    paint: {
      "fill-extrusion-color": "#6b4632",
      "fill-extrusion-height": ["get", "height"],
      "fill-extrusion-base": ["get", "base"],
      "fill-extrusion-opacity": 0.95,
    },
  });
  map.addLayer({
    id: "canopy",
    type: "fill-extrusion",
    source: "trees",
    filter: ["==", ["get", "part"], "canopy"],
    paint: {
      "fill-extrusion-color": [
        "match",
        ["get", "tone"],
        0, "#3e9a46",
        1, "#2c7340",
        2, "#9bc85a",
        3, "#4eae78",
        4, "#f0a3b6",
        6, "#c48448",
        "#67b85a",
      ],
      "fill-extrusion-height": ["get", "height"],
      "fill-extrusion-base": ["get", "base"],
      "fill-extrusion-opacity": 0.92,
    },
  });
  map.addLayer({id:"trees-flat",type:"fill",source:"trees",filter:["==",["get","part"],"canopy"],paint:{"fill-color":"#5a9956","fill-outline-color":"#37734a","fill-opacity":0.9}});
  syncDimensionalLayers();
  map.addLayer({
    id: "stair-signs",
    type: "symbol",
    source: "paths",
    filter: ["==", ["get", "kind"], "steps"],
    minzoom: 15.5,
    layout: {
      "symbol-placement": "line-center",
      "icon-image": "stairs-icon",
      "icon-rotation-alignment": "viewport",
      "icon-pitch-alignment": "viewport",
      "icon-size": ["interpolate", ["linear"], ["zoom"], 15.5, 0.72, 18, 1],
      "icon-padding": 5,
    },
  });
  map.addLayer({
    id: "campus-entrance-points",
    type: "circle",
    source: "campus-entrances",
    minzoom: 16.8,
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 16.8, 4, 17.8, 5, 18.5, 3, 20, 2],
      "circle-color": ["match", ["get", "source"], "동국대학교 공식 캠퍼스맵", "#c96330", "#0e7490"],
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 17.8, 2, 19, 1],
      "circle-stroke-color": "#fffaf3",
    },
  });
  syncEntranceLayers();
  map.addLayer({
    id: "route-casing",
    type: "line",
    source: "route",
    paint: { "line-color": "#fffaf3", "line-width": 8, "line-opacity": 0.92 },
    layout: { "line-cap": "round", "line-join": "round" },
  });
  map.addLayer({
    id: "route-foot",
    type: "line",
    source: "route",
    filter: ["==", ["get", "kind"], 0],
    paint: { "line-color": "#0e7490", "line-width": 4.5 },
    layout: { "line-cap": "round", "line-join": "round" },
  });
  map.addLayer({
    id: "route-road",
    type: "line",
    source: "route",
    filter: ["==", ["get", "kind"], 1],
    paint: { "line-color": "#2f8f6b", "line-width": 4 },
    layout: { "line-cap": "round", "line-join": "round" },
  });
  map.addLayer({
    id: "route-estimated",
    type: "line",
    source: "route",
    filter: ["==", ["get", "kind"], 2],
    paint: { "line-color": "#d06a12", "line-width": 4, "line-dasharray": [1.3, 1.15] },
    layout: { "line-cap": "butt", "line-join": "round" },
  });

  map.addLayer({id:"transit-stations",type:"circle",source:"transit-landmarks",paint:{"circle-radius":7,"circle-color":"#e78237","circle-stroke-color":"#fff","circle-stroke-width":2}});
  for (const [name,coords] of [["동대입구역",[127.0054,37.5591]],["충무로역",[126.9940,37.5613]]]) {
    const el=document.createElement("div");el.textContent="Ⓜ "+name;el.style.cssText="background:#fff8ed;border:1px solid #d78b40;border-radius:7px;padding:4px 8px;font:bold 12px sans-serif;color:#75431d;white-space:nowrap;pointer-events:none";
    new maplibregl.Marker({element:el,anchor:"top",offset:[0,9]}).setLngLat(coords).addTo(map);
  }
  const scale = document.querySelector(".maplibregl-ctrl-scale");
  if (scale) $("scale-slot").append(scale);
}

function emptyCollection() {
  return { type: "FeatureCollection", features: [] };
}

function bindUi() {
  $("q").addEventListener("input", () => showSuggest($("suggest"), $("q").value, (place) => choosePlace(place.id)));
  $("q").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      const hit = search($("q").value)[0];
      if (hit) choosePlace(hit.id);
    }
  });
  bindEndpoint("from-q", "suggest-from", "fromId");
  bindEndpoint("to-q", "suggest-to", "toId");
  $("swap").addEventListener("click", () => {
    const swap = state.fromId;
    state.fromId = state.toId;
    state.toId = swap;
    syncEndpointInputs();
    drawRoute(true);
  });
  $("clear-route").addEventListener("click", () => {
    state.fromId = null;
    state.toId = null;
    syncEndpointInputs();
    map.getSource("route")?.setData(emptyCollection());
    $("route-summary").textContent = "";
    layoutLabels();
  });
  $("tab-places").addEventListener("click", () => showTab("places"));
  $("tab-route").addEventListener("click", () => showTab("route"));
  $("sheet-handle").addEventListener("click", toggleSheet);
  $("directory-toggle").addEventListener("click", toggleSheet);
  $("mode").addEventListener("click", () => setDimensional(!state.is3d));
  $("terrain-view").addEventListener("click", () => setTerrainView(!state.terrainView));
  $("tilt-btn").addEventListener("click", () => {
    const open = $("tilt-pop").hidden;
    $("tilt-pop").hidden = !open;
    $("tilt-btn").setAttribute("aria-expanded", String(open));
  });
  $("tilt").addEventListener("input", () => {
    const pitch = Number($("tilt").value);
    if (pitch > 0 && !map.getTerrain()) map.setTerrain({ source: "dem", exaggeration: 1 });
    map.setPitch(pitch);
  });
  $("orbit").addEventListener("click", () => {
    state.orbit = !state.orbit;
    $("orbit").setAttribute("aria-pressed", String(state.orbit));
    $("orbit-hint").hidden = !state.orbit;
    if (state.orbit) map.dragPan.disable();
    else map.dragPan.enable();
  });
  $("rot-l").addEventListener("click", () => map.easeTo({ bearing: map.getBearing() - 22, duration: 220 }));
  $("rot-r").addEventListener("click", () => map.easeTo({ bearing: map.getBearing() + 22, duration: 220 }));
  $("north").addEventListener("click", () => map.easeTo({ bearing: 0, duration: 400 }));
  $("reset").addEventListener("click", () => fitCampus(true));
  $("zoom-in").addEventListener("click", () => map.zoomIn());
  $("zoom-out").addEventListener("click", () => map.zoomOut());
  $("help-btn").addEventListener("click", () => $("help").showModal());
  $("layers-btn").addEventListener("click", () => $("layers").showModal());
  document.querySelectorAll('input[name="label-mode"]').forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      state.labelMode = input.value;
      paintLabels();
      layoutLabels();
    });
  });
  $("show-entrances").addEventListener("change", () => {
    syncEntranceLayers();
  });
  $("d-close").addEventListener("click", () => {
    $("detail").hidden = true;
    state.selectedId = null;
    state.generic = false;
    highlight(null);
    paintLabels();
  });
  $("d-from").addEventListener("click", () => useSelection("fromId"));
  $("d-to").addEventListener("click", () => useSelection("toId"));
  window.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", applyHash);
  const canvas = map.getCanvas();
  canvas.addEventListener("pointerdown", onOrbitDown);
  canvas.addEventListener("pointermove", onOrbitMove);
  canvas.addEventListener("pointerup", onOrbitUp);
  canvas.addEventListener("pointercancel", onOrbitUp);
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".search, #pane-route")) {
      $("suggest").hidden = true;
      $("suggest-from").hidden = true;
      $("suggest-to").hidden = true;
    }
  });
}

function onKey(event) {
  if (event.target.closest("input, textarea") || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.code === "KeyQ") {
    map.setBearing(map.getBearing() - 8);
    event.preventDefault();
  } else if (event.code === "KeyE") {
    map.setBearing(map.getBearing() + 8);
    event.preventDefault();
  }
}

let orbitPointer = null;
function onOrbitDown(event) {
  if (!state.orbit || event.button !== 0) return;
  orbitPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  map.getCanvas().setPointerCapture(event.pointerId);
}
function onOrbitMove(event) {
  if (!orbitPointer || event.pointerId !== orbitPointer.id) return;
  const dx = event.clientX - orbitPointer.x;
  const dy = event.clientY - orbitPointer.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) orbitPointer.moved = true;
  orbitPointer.x = event.clientX;
  orbitPointer.y = event.clientY;
  map.setBearing(map.getBearing() - dx * 0.4);
  map.setPitch(Math.max(0, Math.min(70, map.getPitch() - dy * 0.28)));
}
function onOrbitUp(event) {
  if (!orbitPointer || (event.pointerId !== undefined && event.pointerId !== orbitPointer.id)) return;
  state.orbitDragged = orbitPointer.moved;
  orbitPointer = null;
}

function toggleSheet() {
  const open = $("panel").classList.toggle("open");
  $("directory-toggle").setAttribute("aria-expanded", String(open));
}

function showTab(name) {
  const places = name === "places";
  $("pane-places").hidden = !places;
  $("pane-route").hidden = places;
  $("tab-places").classList.toggle("on", places);
  $("tab-route").classList.toggle("on", !places);
  $("tab-places").setAttribute("aria-selected", String(places));
  $("tab-route").setAttribute("aria-selected", String(!places));
  if (!places && window.matchMedia("(max-width: 860px)").matches) $("panel").classList.add("open");
}

function buildFilters() {
  const wrap = $("filters");
  for (const filter of FILTERS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = filter.label;
    button.classList.toggle("on", filter.id === state.filter);
    button.addEventListener("click", () => {
      state.filter = filter.id;
      for (const child of wrap.children) child.classList.toggle("on", child === button);
      renderDirectory();
      layoutLabels();
    });
    wrap.append(button);
  }
}

function activeCategories() {
  const filter = FILTERS.find((item) => item.id === state.filter);
  if (!filter || !filter.categories) return null;
  return new Set(filter.categories);
}

function renderDirectory() {
  const allow = activeCategories();
  const groups = new Map();
  for (const place of state.places) {
    if (allow && !allow.has(place.category)) continue;
    if (!groups.has(place.group)) groups.set(place.group, []);
    groups.get(place.group).push(place);
  }
  const rootEl = $("directory");
  rootEl.replaceChildren();
  let count = 0;
  for (const name of GROUP_ORDER) {
    const items = groups.get(name);
    if (!items || !items.length) continue;
    items.sort(comparePlaces);
    count += items.length;
    const section = document.createElement("section");
    section.className = "group";
    const title = document.createElement("h3");
    title.textContent = `${name} ${items.length}`;
    section.append(title);
    for (const place of items) section.append(directoryButton(place));
    rootEl.append(section);
  }
  $("dir-count").textContent = `${count}곳 · 캠퍼스맵·입학처·주차안내 기준`;
}

function directoryButton(place) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dir-item";
  button.classList.toggle("on", place.id === state.selectedId);
  if (place.number) {
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = place.number;
    button.append(badge);
  }
  if (place.category === "parking") {
    const badge = document.createElement("span");
    badge.className = "badge parking-badge";
    badge.textContent = "P";
    button.append(badge);
  }
  const name = document.createElement("span");
  name.className = "dir-name";
  name.textContent = place.name;
  button.append(name);
  button.addEventListener("click", () => choosePlace(place.id));
  return button;
}

function comparePlaces(a, b) {
  const na = a.number ? Number(a.number) : 999;
  const nb = b.number ? Number(b.number) : 999;
  if (na !== nb) return na - nb;
  return a.name.localeCompare(b.name, "ko");
}

function buildLabels() {
  for (const place of state.places) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = place.category === "parking" ? "place-label parking-label" : "place-label";
    if (court[place.id]) button.classList.add("court-" + place.id);
    button.style.display = "none";
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      state.suppressClick = !court[place.id];
      choosePlace(place.id, { fly: !!court[place.id] });
    });
    labels.append(button);
    labelEls.set(place.id, button);
  }
  paintLabels();
}

function paintLabels() {
  for (const place of state.places) {
    const el = labelEls.get(place.id);
    el.classList.toggle("on", place.id === state.selectedId);
    el.classList.toggle("number-only", state.labelMode === "numbers" && !!place.number);
    el.replaceChildren();
    if (court[place.id] && place.id !== "paljeongdo" && state.labelMode === "names") {
      el.insertAdjacentHTML("beforeend", courtIcon(place.id));
    }
    if (state.labelMode !== "hidden" && place.category === "parking") {
      const badge = document.createElement("span");
      badge.className = "parking-badge";
      badge.textContent = "P";
      el.append(badge);
    }
    if (state.labelMode !== "hidden" && place.number) {
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = place.number;
      el.append(num);
    }
    if (state.labelMode === "names" || (state.labelMode === "numbers" && !place.number)) {
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = place.mapLabel || place.name;
      el.append(name);
    }
    el.setAttribute("aria-label", place.number ? `${place.number} ${place.name}` : place.name);
  }
}

let layingOut = false;
let lastLabelFrame="";
function scheduleLabels() {
  // Run in the render callback. The style stays dirty while terrain loads, so
  // waiting for isStyleLoaded() or the next frame kept labels at the first camera.
  const c=map.getCenter();
  const key=[c.lng,c.lat,map.getZoom(),map.getPitch(),map.getBearing(),map.transform.elevation,map.getCanvas().clientWidth,map.getCanvas().clientHeight,state.filter,state.labelMode,state.selectedId,state.fromId,state.toId].join("|");
  if (layingOut || key===lastLabelFrame) return;
  lastLabelFrame=key;
  layingOut = true;
  try {
    layoutLabels();
  } finally {
    layingOut = false;
  }
}

const terrainLandmarks = new Set(["paljeongdo", "b45", "b48", "sculpture"]);
function shouldShowLabel(place) {
  if (state.terrainView && state.labelMode !== "hidden") {
    return terrainLandmarks.has(place.id) || place.id === state.selectedId;
  }
  if (state.labelMode === "hidden" && place.id !== state.selectedId && place.id !== state.fromId && place.id !== state.toId) {
    return false;
  }
  if (place.id === state.selectedId || place.id === state.fromId || place.id === state.toId) return true;
  const allow = activeCategories();
  if (allow && !allow.has(place.category)) return false;
  if (court[place.id]) return map.getZoom() >= (place.id === "paljeongdo" ? 15.5 : 16.8);
  const single = allow && allow.size === 1;
  if (!single && map.getZoom() < (ZOOM_FLOOR[place.category] ?? 17)) return false;
  return true;
}

function layoutLabels() {
  if (!labelEls.size || !map.getCanvas()) return;
  const width = map.getCanvas().clientWidth;
  const height = map.getCanvas().clientHeight;
  const frame = map.getCanvas().getBoundingClientRect();
  const obstacles = ["tools", "legend", "detail"]
    .map((id) => document.getElementById(id))
    .filter((el) => el && !el.hidden)
    .map((el) => el.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0);
  const ranked = state.places.filter(shouldShowLabel).sort((a, b) => labelRank(a) - labelRank(b));
  const boxes = [];
  // Keep unrelated shop and landmark labels off the selected facade.
  const selected = state.byId.get(state.selectedId);
  if (state.is3d && !state.terrainView && selected?.category === "building" && map.getZoom() >= 17.6) {
    const building = state.campusFeatures.find(f => f.properties.id === selected.footprintId);
    if (building) {
      const points = building.geometry.coordinates[0].flatMap(([lon, lat]) =>
        [project(lon, lat, 0), project(lon, lat, building.properties.visualHeight)]).filter(Boolean);
      if (points.length) boxes.push({
        l: frame.left + Math.min(...points.map(p => p.x)),
        r: frame.left + Math.max(...points.map(p => p.x)),
        t: frame.top + Math.min(...points.map(p => p.y)),
        b: frame.top + Math.max(...points.map(p => p.y)),
      });
    }
  }
  const shown = new Set();
  for (const place of ranked) {
    const el = labelEls.get(place.id);
    const point = project(place.lon, place.lat, state.is3d && !state.terrainView ? (state.heights.get(place.footprintId) || 0) * 0.9 : 0);
    if (!point || point.x < -20 || point.y < -20 || point.x > width + 20 || point.y > height + 20) {
      el.style.display = "none";
      continue;
    }
    el.style.display = "inline-flex";
    if (state.is3d && !state.terrainView && place.footprintId && place.id === state.selectedId) {
      point.y -= 28;
    }
    if (court[place.id]) {
      const peer = place.id === "b58" ? court.b57 : court.b58;
      const other = project(peer.lon, peer.lat, 0);
      let side = other && point.x < other.x ? -1 : 1;
      if (place.id === "paljeongdo") {
        point.y += map.getZoom() < 18.4 ? -42 : 17;
      } else {
        const offset = Math.max(17, (place.id === "b58" ? 5 : 2.5) * 512 * 2 ** map.getZoom() / 31800000);
        const detail = $("detail").getBoundingClientRect();
        const left = frame.left + point.x - el.offsetWidth - offset;
        if (side < 0 && (left < frame.left || (left < detail.right && frame.top + point.y > detail.top))) side = 1;
        if (point.x + offset + el.offsetWidth > width - 60) side = -1;
        point.x += side * (el.offsetWidth / 2 + offset);
        point.y += 20;
      }
    }
    el.style.left = `${point.x}px`;
    el.style.top = `${point.y}px`;
    const rect = el.getBoundingClientRect();
    const clipped =
      rect.left < frame.left + 3 ||
      rect.top < frame.top + 3 ||
      rect.right > frame.right - 3 ||
      rect.bottom > frame.bottom - 3 ||
      obstacles.some((box) => rectsOverlap(rect, box));
    if (clipped) {
      el.style.display = "none";
      continue;
    }
    const box = { l: rect.left - 3, r: rect.right + 3, t: rect.top - 2, b: rect.bottom + 2 };
    const force = place.id === state.selectedId || place.id === state.fromId || place.id === state.toId;
    if (!force && boxes.some((other) => overlaps(box, other))) {
      el.style.display = "none";
      continue;
    }
    boxes.push(box);
    shown.add(place.id);
  }
  for (const [id, el] of labelEls) {
    if (!shown.has(id)) el.style.display = "none";
  }
}

function labelRank(place) {
  if (place.id === state.selectedId) return 0;
  if (place.id === state.fromId || place.id === state.toId) return 1;
  if (terrainLandmarks.has(place.id)) return 1.5;
  if (court[place.id]) return 1.6;
  if (place.category === "parking") return 2;
  if (place.category === "building" || place.category === "gate") return 3;
  if (place.category === "outdoor" || place.category === "monument") return 4;
  return 5;
}

function overlaps(a, b) {
  return !(a.r < b.l || a.l > b.r || a.b < b.t || a.t > b.b);
}

function rectsOverlap(a, b) {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

function project(lon, lat, altitude) {
  const lngLat = [lon, lat];
  const lift = altitude || 0;
  // Elevation is the second argument, in meters, and the 3D matrix includes terrain.
  if (state.is3d && map.getTerrain() && map.transform.pixelMatrix3D) {
    try {
      const relative = map.queryTerrainElevation(lngLat);
      const ground = (Number.isFinite(relative) ? relative : 0) + (map.transform.elevation || 0);
      const coordinate = maplibregl.MercatorCoordinate.fromLngLat(lngLat);
      const point = map.transform.coordinatePoint(coordinate, ground + lift, map.transform.pixelMatrix3D);
      if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) return point;
    } catch {
      /* map.project below follows the camera without the roof lift */
    }
  }
  const point = map.project(lngLat);
  return point && Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
}

function contextAt(lon, lat) {
  for (const feature of state.contextFeatures || []) {
    const box = feature.properties.bbox;
    if (!box || lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) continue;
    const rings = feature.geometry.type === "Polygon" ? [feature.geometry.coordinates[0]] : feature.geometry.coordinates.map((polygon) => polygon[0]);
    if (rings.some((ring) => pointInRing(lon, lat, ring))) return feature;
  }
  return null;
}

function ringBox(feature) {
  const rings = feature.geometry.type === "Polygon" ? [feature.geometry.coordinates[0]] : feature.geometry.coordinates.map((polygon) => polygon[0]);
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      box[0] = Math.min(box[0], lon);
      box[1] = Math.min(box[1], lat);
      box[2] = Math.max(box[2], lon);
      box[3] = Math.max(box[3], lat);
    }
  }
  return box;
}

function buildingShadows(features) {
  const east = 6.2 / 88240;
  const south = 4.4 / 111320;
  return {
    type: "FeatureCollection",
    features: (features || []).flatMap((feature) => {
      const rings = feature.geometry.type === "Polygon" ? [feature.geometry.coordinates[0]] : feature.geometry.coordinates.map((polygon) => polygon[0]);
      return rings.filter((ring) => ring && ring.length > 3).map((ring) => ({
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [ring.map(([lon, lat]) => [lon + east, lat - south])] },
      }));
    }),
  };
}

function campusAt(lon, lat) {
  for (const feature of state.campusFeatures || []) {
    if (pointInRing(lon, lat, feature.geometry.coordinates[0])) return feature;
  }
  return null;
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi) inside = !inside;
  }
  return inside;
}

function openFeature(feature, lngLat) {
  const ids = String(feature.properties.placeIds || "")
    .split(",")
    .filter(Boolean);
  if (!ids.length) {
    showUnverified(feature);
    return;
  }
  let best = ids[0];
  let bestD = Infinity;
  for (const id of ids) {
    const place = state.byId.get(id);
    if (!place) continue;
    const distance = distanceMeters(lngLat.lng, lngLat.lat, place.lon, place.lat);
    if (distance < bestD) {
      bestD = distance;
      best = id;
    }
  }
  choosePlace(best, { fly: false });
}

const walkReviews = {
  steps: ["정각원 앞 금강계단", "5·9·11쪽"],
  slope: ["헐떡고개 경사로 · 체육관~본관 방향", "6쪽"],
  plaza: ["팔정도 보행로 · 사진상 평지 추정", "3·4·9·11쪽"],
};

function showWalk(event) {
  if (!map.getLayer("paths")) return false;
  const hits = map.queryRenderedFeatures(event.point, { layers: ["stair-signs", "paths", "slope-paths"] });
  const hit = hits.find(f => f.properties.review) || hits.find(f => f.properties.kind === "steps") || hits[0];
  if (!hit) return false;
  const { kind, review, way } = hit.properties;
  const schematic = hit.layer.id === "slope-paths";
  const box = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = walkReviews[review]?.[0] || (schematic ? "산책로 예시 · 실제 위치 미확인"
    : kind === "steps" ? "계단" : "보행로 · 계단 및 경사 여부 미확인");
  box.append(heading);
  function link(label, href) {
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = label;
    box.append(document.createElement("br"), a);
  }
  if (review) link("동국대 연등설치계획(안) " + walkReviews[review][1], "https://gm.dongguk.edu/article/bid/detail/195743");
  if (!schematic) link("OpenStreetMap · " + kind, way ? "https://www.openstreetmap.org/way/" + way
    : "https://www.openstreetmap.org/#map=19/" + event.lngLat.lat + "/" + event.lngLat.lng);
  new maplibregl.Popup({ className: "walk-info", maxWidth: "260px" })
    .setLngLat(event.lngLat).setDOMContent(box).addTo(map);
  return true;
}

function onMapClick(event) {
  if (state.suppressClick || state.orbitDragged) {
    state.suppressClick = false;
    state.orbitDragged = false;
    return;
  }
  if (map.getLayer("campus-entrance-points")) {
    const entrance = map.queryRenderedFeatures(event.point, { layers: ["campus-entrance-points"] })[0];
    if (entrance) {
      new maplibregl.Popup({ closeButton: true, maxWidth: "250px" })
        .setLngLat(entrance.geometry.coordinates)
        .setText(`${entrance.properties.buildingNames} 입구 · ${entrance.properties.source}`)
        .addTo(map);
      return;
    }
  }
  if (showWalk(event)) return;
  const campus = campusAt(event.lngLat.lng, event.lngLat.lat);
  if (campus) {
    openFeature(campus, event.lngLat);
    return;
  }
  const context = contextAt(event.lngLat.lng, event.lngLat.lat);
  if (context) openFeature(context, event.lngLat);
}

function showUnverified(feature) {
  const props = feature.properties;
  state.selectedId = null;
  state.generic = true;
  highlight(props.id);
  paintLabels();
  $("detail").hidden = false;
  const official = props.role !== "context";
  setField($("d-group"), official ? "이름 미확인" : props.origin === "overture" ? "Overture 건물" : "OpenStreetMap 명칭");
  $("d-name").textContent = props.osmName || (official ? "이름 미확인 건물" : "주변 건물");
  setField($("d-number"), "");
  setField($("d-alias"), "");
  setField($("d-height"), HEIGHT_NOTE[props.heightSource] || "");
  setField(
    $("d-note"),
    official
      ? [props.appearanceNote, "공식 캠퍼스맵의 장소 좌표와 겹치지 않아 이름과 번호를 붙이지 않았습니다."].filter(Boolean).join(" ")
      : "캠퍼스 공식 번호가 없는 주변 건물입니다.",
  );
  $("d-related").replaceChildren();
  setField($("d-source"), props.origin === "overture" ? "윤곽: Overture Maps / East Asian Buildings" : "윤곽: OpenStreetMap");
  $("d-from").disabled = true;
  $("d-to").disabled = true;
}

function choosePlace(id, options = {}) {
  const place = state.byId.get(id);
  if (!place) return;
  state.selectedId = id;
  state.generic = false;
  highlight(place.footprintId);
  fillDetail(place);
  paintLabels();
  layoutLabels();
  renderDirectory();
  if (options.fly !== false) flyTo(place);
  if (options.hash !== false) history.replaceState(null, "", `#place=${encodeURIComponent(id)}`);
  if (window.matchMedia("(max-width: 860px)").matches) $("panel").classList.remove("open");
  $("suggest").hidden = true;
}

function fillDetail(place) {
  $("detail").hidden = false;
  const parking = place.category === "parking";
  setField($("d-group"), place.group);
  $("d-name").textContent = place.name;
  setField($("d-number"), place.id === "paljeongdo" ? "지도 번호 34" : place.number ? `공식 캠퍼스맵 번호 ${place.number}` : "");
  setField($("d-alias"), place.aliases.length ? `다른 표기: ${place.aliases.join(", ")}` : "");
  const building = place.footprintId ? state.buildings.get(place.footprintId) : null;
  setField(
    $("d-height"),
    building ? [HEIGHT_NOTE[building.heightSource] || "", building.appearanceNote || ""].filter(Boolean).join(" ") : "",
  );
  const outline = place.id === "sculpture" || court[place.id] ? "" : parking ? "자동차 경로는 제공하지 않습니다." : place.footprintId
    ? "건물 윤곽은 OpenStreetMap 자료입니다."
    : "대응하는 건물 윤곽을 확인하지 못해 공식 좌표의 지점으로만 표시합니다.";
  setField($("d-note"), [place.note, outline].filter(Boolean).join(" "));
  const related = $("d-related");
  related.replaceChildren();
  for (const item of relatedPlaces(place)) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.name;
    button.addEventListener("click", () => choosePlace(item.id));
    related.append(button);
  }
  setField($("d-source"), place.id === "sculpture" ? "동국대학교 입학처 2027학년도 가이드북 44쪽" : court[place.id] ? "동국대학교 캠퍼스 명소 · OpenStreetMap 위치 참고" : parking ? "주차 구역·진입 안내: 동국대학교 공식 주차안내" : "이름·번호·위치: 동국대학교 공식 캠퍼스맵 (2026-12-15 확인)");
  $("d-from").disabled = parking;
  $("d-to").disabled = parking;
}

function setField(el, text) {
  el.hidden = !text;
  el.textContent = text || "";
}

function relatedPlaces(place) {
  if (court[place.id]) return state.places.filter(p => court[p.id] && p.id !== place.id);
  const keys = [place.name, ...place.aliases]
    .map((name) => name.replace(/\([^)]*\)/g, "").replace(/\d+$/g, "").trim())
    .filter((name) => name.length >= 2 && !name.includes("."));
  const unique = [...new Set(keys)];
  return state.places
    .filter((other) => other.id !== place.id && other.category !== "building" && other.category !== "gate")
    .filter((other) => unique.some((key) => other.name.includes(key)))
    .slice(0, 8);
}

function highlight(id) {
  if (state.highlighted) {
    map.setFeatureState({ source: "buildings", id: state.highlighted }, { selected: false });
  }
  state.highlighted = id || null;
  if (id && state.buildings.has(id)) {
    map.setFeatureState({ source: "buildings", id }, { selected: true });
  }
  state.campusLayer?.setSelected(id || null);
}

function flyTo(place) {
  if (court[place.id]) {
    map.jumpTo({
      center: [place.lon, place.lat],
      zoom: place.id === "paljeongdo" ? 18.85 : 20.4,
      pitch: state.is3d ? 48 : 0,
      bearing: -20,
    });
    return;
  }
  if (place.id !== "b52" && place.category === "building" && place.footprintId && state.is3d && !state.terrainView) {
    const narrow = map.getCanvas().clientWidth < 600;
    map.jumpTo({
      center: [place.lon, place.lat],
      zoom: narrow ? 17.75 : 18.45,
      pitch: 58,
    });
    // Leave room for the place card without adding persistent camera padding.
    const detail = $("detail").getBoundingClientRect();
    const frame = map.getCanvas().getBoundingClientRect();
    const dx = narrow ? 0 : Math.min(detail.width*.38, frame.width*.16);
    const dy = narrow ? -Math.min(detail.height*.36, frame.height*.18) : 0;
    map.panBy([-dx,-dy], {duration:0});
    return;
  }
  const annex = place.id === "b52";
  map.easeTo({
    center: [place.lon, place.lat],
    zoom: Math.max(map.getZoom(), annex ? 16.2 : 16.85),
    pitch: state.is3d ? Math.max(map.getPitch(), 50) : 0,
    duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 750,
  });
}

function fitCampus(animate) {
  const camera = {
    center: [127.00072, 37.55802],
    zoom: 17.02,
    bearing: -20,
    pitch: state.is3d ? 52 : 0,
  };
  if (animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) map.easeTo({ ...camera, duration: 700 });
  else map.jumpTo(camera);
}

function viewPadding() {
  const mobile = window.matchMedia("(max-width: 860px)").matches;
  if (mobile) return { top: 64, right: 56, bottom: 72, left: 16 };
  return { top: 24, right: 84, bottom: 36, left: 24 };
}

function syncDimensionalLayers() {
  const three=state.is3d;
  if(state.lastDimension===three)return;
  state.lastDimension=three;
  for(const id of ["campus-flat","context-flat","trees-flat"])if(map.getLayer(id))map.setLayoutProperty(id,"visibility",three||state.terrainView?"none":"visible");
  for(const id of ["canopy","trunks","context-buildings"])if(map.getLayer(id))map.setLayoutProperty(id,"visibility",three&&!state.terrainView?"visible":"none");
  for(const layer of [state.campusLayer,state.cityLayer])if(layer)layer.hidden=!three||state.terrainView;
  map.triggerRepaint();
}
function syncEntranceLayers() {
  const show = $("show-entrances").checked && !state.terrainView;
  if (map.getLayer("campus-entrance-points")) map.setLayoutProperty("campus-entrance-points", "visibility", show ? "visible" : "none");
  if (state.campusLayer && state.campusLayer.showEntrances !== show) {
    state.campusLayer.showEntrances = show;
    map.triggerRepaint();
  }
}
const TERRAIN_HIDDEN = ["ground-shade", "land", "campus-ground", "woods", "forum", "plantings", "grounds", "markings", "shadows", "lawn-edge", "campus-flat", "context-flat", "context-buildings", "trunks", "canopy", "trees-flat"];
const TERRAIN_CONTEXT_LINES = ["slope-casing", "slope-paths", "road-casing", "roads", "paths-casing", "paths", "service-casing", "service-paths", "stair-treads"];

function setTerrainView(on) {
  state.terrainView = on;
  document.body.classList.toggle("terrain-view", on);
  $("terrain-view").setAttribute("aria-pressed", String(on));
  for (const id of TERRAIN_HIDDEN) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "none" : "visible");
  }
  for (const id of TERRAIN_CONTEXT_LINES) {
    if (map.getLayer(id)) map.setPaintProperty(id, "line-opacity", on ? 0.38 : 1);
  }
  if (map.getLayer("stair-signs")) map.setLayoutProperty("stair-signs", "visibility", on ? "none" : "visible");
  if (map.getLayer("contours")) map.setLayoutProperty("contours", "visibility", on ? "visible" : "none");
  scheduleLabels();
  if (map.getLayer("hillshade")) {
    map.setPaintProperty("hillshade", "hillshade-exaggeration", on ? 0.88 : 0.34);
    map.setPaintProperty("hillshade", "hillshade-shadow-color", on ? "#544b3d" : "#9d9078");
    map.setPaintProperty("hillshade", "hillshade-highlight-color", on ? "#ffffff" : "#fffaf2");
  }
  state.lastDimension = null;
  syncDimensionalLayers();
  syncEntranceLayers();
}
function setDimensional(three) {
  // Keep terrain and GPU meshes loaded across tilt changes.
  map.easeTo({pitch:three?52:0,duration:350});

}

function search(query) {
  const text = query.trim();
  if (!text) return [];
  const number = text.match(/^(\d+)\s*번?$/);
  if (number) return state.places.filter((place) => place.number === number[1]);
  const needle = normalize(text);
  return state.places
    .map((place) => ({ place, score: scorePlace(place, needle) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || comparePlaces(a.place, b.place))
    .slice(0, 8)
    .map((hit) => hit.place);
}

function scorePlace(place, needle) {
  const name = normalize(place.name);
  if (name === needle) return 100;
  if (name.startsWith(needle)) return 80;
  if (name.includes(needle)) return 60;
  if (place.aliases.some((alias) => normalize(alias).includes(needle))) return 40;
  return 0;
}

function normalize(value) {
  return value.toLowerCase().replace(/[\s().]/g, "");
}

function showSuggest(list, query, onPick, forRoute = false) {
  const hits = search(query).filter((place) => !forRoute || place.category !== "parking");
  list.replaceChildren();
  list.hidden = hits.length === 0;
  for (const place of hits) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    if (place.number) {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = place.number;
      button.append(badge);
    }
    const name = document.createElement("span");
    name.textContent = place.name;
    const group = document.createElement("small");
    group.textContent = place.group;
    button.append(name, group);
    button.addEventListener("click", () => {
      list.hidden = true;
      onPick(place);
    });
    item.append(button);
    list.append(item);
  }
}

function bindEndpoint(inputId, listId, key) {
  const input = $(inputId);
  input.addEventListener("input", () => showSuggest($(listId), input.value, (place) => {
    state[key] = place.id;
    input.value = place.name;
    drawRoute(true);
    layoutLabels();
  }, true));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      const hit = search(input.value).find((place) => place.category !== "parking");
      if (!hit) return;
      state[key] = hit.id;
      input.value = hit.name;
      $(listId).hidden = true;
      drawRoute(true);
    }
  });
}

function useSelection(key) {
  if (!state.selectedId) return;
  state[key] = state.selectedId;
  syncEndpointInputs();
  showTab("route");
  drawRoute(true);
}

function syncEndpointInputs() {
  $("from-q").value = state.byId.get(state.fromId)?.name || "";
  $("to-q").value = state.byId.get(state.toId)?.name || "";
}

function drawRoute(fit) {
  const summary = $("route-summary");
  if (!state.fromId || !state.toId) {
    summary.textContent = "출발과 도착을 모두 고르면 경로가 표시됩니다.";
    return;
  }
  if (state.fromId === state.toId) {
    summary.textContent = "출발과 도착이 같습니다.";
    map.getSource("route")?.setData(emptyCollection());
    return;
  }
  const start = state.byId.get(state.fromId);
  const end = state.byId.get(state.toId);
  const result = planRoute(state.graph, state.adj, start, end);
  if (!result.ok) {
    summary.textContent = "이 두 장소를 잇는 보도를 찾지 못했습니다.";
    return;
  }
  map.getSource("route").setData({
    type: "FeatureCollection",
    features: result.segments.map((segment) => ({
      type: "Feature",
      properties: { kind: segment.kind },
      geometry: { type: "LineString", coordinates: segment.coordinates },
    })),
  });
  const minutes = Math.max(1, Math.round(result.meters.total / 75));
  summary.replaceChildren();
  const title = document.createElement("div");
  const strong = document.createElement("strong");
  strong.textContent = `약 ${Math.round(result.meters.total)}m · 도보 ${minutes}분`;
  title.append(strong);
  summary.append(title);
  const bits = [`보도 ${Math.round(result.meters.foot)}m`];
  if (result.meters.road >= 8) bits.push(`도로 ${Math.round(result.meters.road)}m`);
  if (result.meters.estimated >= 8) bits.push(`추정 연결 ${Math.round(result.meters.estimated)}m`);
  const line = document.createElement("div");
  line.textContent = bits.join(" · ");
  summary.append(line);
  if (result.meters.estimated >= 40 || result.bridgeMeters >= 40) {
    const warn = document.createElement("div");
    warn.className = "warn";
    warn.textContent = "점선은 보도 자료가 없어 이은 추정 구간입니다. 실제 길과 다를 수 있습니다.";
    summary.append(warn);
  }
  history.replaceState(null, "", `#route=${encodeURIComponent(state.fromId)},${encodeURIComponent(state.toId)}`);
  paintLabels();
  if (fit) fitRoute(result.segments);
}

function fitRoute(segments) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const segment of segments) {
    for (const [lon, lat] of segment.coordinates) {
      west = Math.min(west, lon);
      east = Math.max(east, lon);
      south = Math.min(south, lat);
      north = Math.max(north, lat);
    }
  }
  map.fitBounds(
    [
      [west, south],
      [east, north],
    ],
    {
      padding: viewPadding(),
      pitch: state.is3d ? Math.min(map.getPitch(), 62) : 0,
      bearing: map.getBearing(),
      maxZoom: 17.3,
      duration: 650,
    },
  );
}

function applyHash() {
  const hash = decodeURIComponent(location.hash.replace(/^#/, ""));
  const route = hash.match(/^route=([^,]+),([^,]+)/);
  if (route && state.byId.has(route[1]) && state.byId.has(route[2])) {
    state.fromId = route[1];
    state.toId = route[2];
    syncEndpointInputs();
    showTab("route");
    drawRoute(true);
    return;
  }
  const place = hash.match(/^place=(.+)/);
  if (place && state.byId.has(place[1])) choosePlace(place[1], { hash: false });
}

function distanceMeters(lon1, lat1, lon2, lat2) {
  const dx = (lon2 - lon1) * 88000;
  const dy = (lat2 - lat1) * 111320;
  return Math.hypot(dx, dy);
}
