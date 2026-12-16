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
  if (parts.has("garden")) assert(parts.has("hedge"));
  if (id === "w268231222") {
    const wallIndices = (feature.geometry.coordinates[0].length - 1) * 6;
    assert(parts.get(id) > wallIndices, "Missing Myeongjin Hall tower");
  }
}
console.log("Checked", buildings.length, "campus building meshes");
