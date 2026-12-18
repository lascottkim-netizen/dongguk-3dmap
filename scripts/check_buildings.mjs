// Smoke-test geometry without a browser or terrain service.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCampusLayer, decorateBuildings } from "../js/buildings3d.js";
import { facades } from "../js/facades.js";

const data = JSON.parse(readFileSync(new URL("../data/buildings.geojson", import.meta.url)));
const buildings = data.features.filter(f => f.properties.role !== "context");
decorateBuildings(buildings);
const layer = createCampusLayer(buildings);
layer.terrainOn = false;
let vertices;
layer.gl = {
  createBuffer() { return {}; },
  bindBuffer() {},
  bufferData(_, data) {
    assert(data.every(Number.isFinite));
    if (data instanceof Uint16Array) {
      assert(data.every(i => i < vertices));
      vertices = undefined;
    } else if (vertices === undefined) {
      vertices = data.length / 3;
      assert(vertices < 65536);
    }
  },
};
for (const feature of buildings) {
  const { id } = feature.properties;
  const model = layer.makeModel(feature);
  const parts = new Map(model.buffers.map(b => [b.name, b.count]));
  assert(parts.has(facades[id] ? id : "templetile"), id);
  if (parts.has("templetile")) assert(parts.has("ridge"));
  if (parts.has("garden")) {
    assert(parts.has("hedge") && parts.has("roofsand"), "Garden needs plants and paving");
  }
  if (id === "w268231222") {
    const wallIndices = (feature.geometry.coordinates[0].length - 1) * 6;
    assert(parts.get(id) > wallIndices, "Missing Myeongjin Hall tower");
  }
}
console.log("Checked", buildings.length, "campus building meshes");

// Verify every mapped door, including entrances at different levels of one
// building. No door may be added just because a building has a long wall.
const doors = JSON.parse(readFileSync(new URL("../data/entrance-doors.geojson", import.meta.url))).features;
const mapped = createCampusLayer(buildings, doors);
const slope = ([lon, lat]) => 6000*(lon-127) + 5000*(lat-37.558);
mapped.map = { getTerrain: () => true, queryTerrainElevation: slope, transform: { elevation: 80 } };
let uploads = [];
mapped.gl = { ...layer.gl, bufferData(type,data) {
  layer.gl.bufferData(type,data);
  uploads.push(data);
}};
let count = 0;
for (const f of buildings) {
  const expected = doors.filter(d => d.properties.buildingId === f.properties.id);
  uploads = [];
  const model = mapped.makeModel(f);
  const index = model.buffers.findIndex(b => b.name === "door");
  assert.equal(index !== -1, expected.length > 0);
  if (!expected.length) continue;
  assert.equal(model.buffers[index].count, expected.length*6);
  const xyz = uploads[index*4];
  expected.forEach((panel,i) => {
    const [a,b] = panel.geometry.coordinates[0];
    const sill = (slope(a)+slope(b))/2;
    assert(Math.abs(xyz[i*12+2] + model.absolute - 80 + .12 - sill) < .001);
    count++;
  });
}
assert.equal(count, doors.length);
console.log("Checked", count, "mapped doors on sloping terrain");

// With a modest grade, the two mapped doorways determine the floor datum.
// Camera-relative terrain heights must yield the same absolute placement.
const hall = buildings.find(f => f.properties.id === "w268231222");
const levels = doors.filter(d => d.properties.buildingId === hall.properties.id)
  .map(d => d.geometry.coordinates[0].slice(0,2).map(slope));
const average = levels.flat().reduce((sum,h) => sum+h,0)/4;
for (const camera of [80, 95]) {
  mapped.map.transform.elevation = camera;
  mapped.map.queryTerrainElevation = pt => slope(pt) + 80 - camera;
  assert(Math.abs(mapped.makeModel(hall).absolute - (average+80)) < .001);
}
mapped.map.queryTerrainElevation = () => null;
assert.equal(mapped.makeModel(hall), null);
console.log("Checked entrance-based placement, camera offset and missing terrain");
