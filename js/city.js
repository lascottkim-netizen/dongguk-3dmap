// Quiet surrounding blocks. Flat colors and simple massing only:
// a wall, a darker base, and a roof cap. No window tiles.
// Original massing only: no imported city models or photos.

const CENTER = [127.0002, 37.5583];
const TONES = ["warm", "cool", "mist", "sand", "stone"];

export function createCityLayer(features) {
  return new CityLayer(features);
}

class CityLayer {
  constructor(features) {
    this.id = "city-detail";
    this.type = "custom";
    this.renderingMode = "3d";
    this.features = features;
    this.built = false;
    this.terrainOn = true;
    this.batches = [];
  }

  setTerrain(on) {
    if (this.terrainOn === on && this.built) return;
    this.terrainOn = on;
    this.built = false;
    this.batches = [];
    this.tryBuild();
    if (this.map) this.map.triggerRepaint();
  }

  onAdd(map, gl) {
    this.map = map;
    this.gl = gl;
    this.program = program(gl, VERTEX, FRAGMENT);
    this.textures = {
      warm: facadeTexture(gl, "#e6ddd0"),
      cool: facadeTexture(gl, "#e2e7ec"),
      mist: facadeTexture(gl, "#e8e3d6"),
      sand: facadeTexture(gl, "#e7d8c6"),
      stone: facadeTexture(gl, "#e3e6e2"),
      roofwarm: solidTexture(gl, "#d2bc96"),
      roofcool: solidTexture(gl, "#c3d2dc"),
      roofmist: solidTexture(gl, "#d9cbb0"),
      roofsand: solidTexture(gl, "#c9b08a"),
      roofstone: solidTexture(gl, "#c5cfc8"),
      lid: solidTexture(gl, "#c9b49a"),
      lidedge: solidTexture(gl, "#b7a488"),
      trim: solidTexture(gl, "#9a846c"),
      base: solidTexture(gl, "#c3b49f"),
    };
    this.uMatrix = gl.getUniformLocation(this.program, "uMatrix");
    this.uDrop = gl.getUniformLocation(this.program, "uDrop");
    this.uTex = gl.getUniformLocation(this.program, "uTex");
    this.scale = maplibregl.MercatorCoordinate.fromLngLat(CENTER, 0).meterInMercatorCoordinateUnits();
    map.on("idle", () => this.tryBuild());
  }

  tryBuild() {
    if (this.built || !this.map || !this.features.length) return;
    if (this.terrainOn && (!this.map.getTerrain() || (this.map.transform.elevation || 0) < 12)) return;
    const probe = centroid(outerRings(this.features[0].geometry)[0] || []);
    if (!probe || groundMeters(this.map, probe, this.terrainOn) == null) return;
    const groups = { warm: [], cool: [], mist: [], sand: [], stone: [] };
    for (const feature of this.features) {
      const tone = TONES[hash(feature.properties.id) % TONES.length];
      for (const ring of outerRings(feature.geometry)) {
        const mesh = extrudeBuilding(ring, feature.properties.height || 9, this.map, this.terrainOn);
        if (mesh) groups[tone].push(mesh);
      }
    }
    this.batches = [];
    for (const tone of TONES) this.batches.push(...uploadGroup(this.gl, groups[tone], tone));
    this.built = this.batches.length > 0;
    if (this.built) this.map.triggerRepaint();
  }

  render(gl, matrix) {
    if (!this.built) this.tryBuild();
    if (!this.built) return;
    const drop = (this.terrainOn ? this.map.transform.elevation || 0 : 0) * this.scale;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uMatrix, false, matrix);
    gl.uniform1f(this.uDrop, drop);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    for (const batch of this.batches) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[batch.name]);
      gl.uniform1i(this.uTex, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, batch.buf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, batch.idx);
      gl.drawElements(gl.TRIANGLES, batch.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.disableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
  }
}

const VERTEX = `
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec2 aUv;
uniform mat4 uMatrix;
uniform float uDrop;
varying vec2 vUv;
varying float vLight;
void main() {
  gl_Position = uMatrix * vec4(aPos.x, aPos.y, aPos.z - uDrop, 1.0);
  vUv = aUv;
  float lambert = dot(normalize(aNrm), normalize(vec3(-0.32, -0.42, 0.85)));
  float wrap = clamp(lambert * 0.5 + 0.5, 0.0, 1.0);
  float tall = step(1.5, vUv.y);
  vLight = mix(0.68 + 0.38 * wrap, 0.64 + 0.44 * wrap, tall);
}
`;

const FRAGMENT = `
precision mediump float;
uniform sampler2D uTex;
varying vec2 vUv;
varying float vLight;
void main() {
  gl_FragColor = vec4(texture2D(uTex, vUv).rgb * vLight, 1.0);
}
`;

function program(gl, vs, fs) {
  const compiled = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compiled(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compiled(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.bindAttribLocation(prog, 1, "aNrm");
  gl.bindAttribLocation(prog, 2, "aUv");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  return prog;
}

function facadeTexture(gl, color) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  g.fillStyle = color;
  g.fillRect(0,0,64,64);
  g.fillStyle = "#b8afa2";
  g.fillRect(0,59,64,5);
  g.fillStyle = "#f3eee5";
  g.fillRect(10,10,44,37);
  g.fillStyle = "#a6bdc4";
  g.fillRect(14,14,36,29);
  g.fillStyle = "#d6e2e1";
  g.fillRect(30,14,3,29);
  g.fillStyle = "#c1b4a4";
  g.fillRect(8,47,48,3);
  return uploadCanvas(gl,canvas);
}

function solidTexture(gl, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  const g = canvas.getContext("2d");
  g.fillStyle = color;
  g.fillRect(0, 0, 8, 8);
  return uploadCanvas(gl, canvas);
}

function uploadCanvas(gl, canvas) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const anisotropic = gl.getExtension("EXT_texture_filter_anisotropic") || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
  if (anisotropic) {
    const max = gl.getParameter(anisotropic.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
    gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, max));
  }
  gl.generateMipmap(gl.TEXTURE_2D);
  return tex;
}

function uploadGroup(gl, meshes, tone) {
  const batches = [];
  const ordinary = meshes.filter((mesh) => !mesh.tall);
  const towers = meshes.filter((mesh) => mesh.tall);
  batches.push(...uploadParts(gl, ordinary, [
    ["walls", tone],
    ["roof", "roof" + tone],
    ["trim", "trim"],
    ["base", "base"],
  ]));
  batches.push(...uploadParts(gl, towers, [
    ["walls", tone],
    ["roof", "lid"],
    ["trim", "lidedge"],
    ["base", "base"],
  ]));
  return batches;
}

function uploadParts(gl, meshes, buckets) {
  const batches = [];
  for (const [key, name] of buckets) {
    let packed = [];
    let idx = [];
    let base = 0;
    const flush = () => {
      if (!idx.length) return;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(packed), gl.STATIC_DRAW);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      batches.push({ name, buf, idx: ib, count: idx.length });
      packed = [];
      idx = [];
      base = 0;
    };
    for (const mesh of meshes) {
      const part = mesh[key];
      const count = part.pos.length / 8;
      if (!count) continue;
      if (base + count > 60000) flush();
      packed.push(...part.pos);
      for (let i = 0; i < part.idx.length; i += 1) idx.push(part.idx[i] + base);
      base += count;
    }
    flush();
  }
  return batches;
}

function extrudeBuilding(ring, height, map, terrainOn) {
  if (!ring || ring.length < 4) return null;
  const origin = centroid(ring);
  const samples = [origin, ...ring].map(p => groundMeters(map,p,terrainOn)).filter(Number.isFinite);
  const ground = samples.length ? Math.max(...samples) : null;
  const foundation = samples.length ? Math.max(1.2, ground - Math.min(...samples) + 0.5) : 1.2;
  if (ground == null) return null;
  const absolute = terrainOn ? ground + (map.transform.elevation || 0) : 0;
  const eave = Math.max(4.5, Math.min(height, 96));
  const tall = height >= 50;
  const local = [];
  for (let i = 0; i < ring.length - 1; i += 1) {
    const prev = local[local.length - 1];
    const point = {
      lon: ring[i][0],
      lat: ring[i][1],
      x: (ring[i][0] - origin[0]) * 88240,
      y: (ring[i][1] - origin[1]) * 111320,
    };
    if (prev && Math.hypot(point.x - prev.x, point.y - prev.y) < 0.35) continue;
    local.push(point);
  }
  if (local.length < 3) return null;
  pullFootprint(local, origin);
  const walls = blank();
  const roof = blank();
  const trim = blank();
  const base = blank();
  let cx = 0;
  let cy = 0;
  for (const point of local) {
    cx += point.x;
    cy += point.y;
  }
  cx /= local.length;
  cy /= local.length;
  const skirt = local.map((point) => shiftOut(point, cx, cy, 0.12));
  const capOut = tall ? 1.15 : 0.24;
  const capRise = tall ? 1.15 : 0.48;
  const cap = local.map((point) => shiftOut(point, cx, cy, capOut));
  for (let i = 0; i < local.length; i += 1) {
    const a = local[i];
    const b = local[(i + 1) % local.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.4) continue;
    const nx = (b.y - a.y) / len;
    const ny = (a.x - b.x) / len;
    const outward = Math.sign(((a.x + b.x) / 2 - cx) * nx + ((a.y + b.y) / 2 - cy) * ny) || 1;
    band(walls, a, b, absolute, absolute + eave, nx * outward, ny * outward, 0, 0, Math.max(1, Math.round(len / 4.2)), 0, Math.max(1, Math.round(eave / 3.4)));
    edgeBand(base, skirt[i], skirt[(i + 1) % skirt.length], cx, cy, absolute - foundation, absolute + 0.65);
    edgeBand(trim, cap[i], cap[(i + 1) % cap.length], cx, cy, absolute + eave - 0.06, absolute + eave + capRise);
  }
  fan(roof, cap, absolute + eave + capRise);
  if (!walls.idx.length) return null;
  return { walls, roof, trim, base, tall };
}

function edgeBand(mesh, a, b, cx, cy, z0, z1) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 0.3) return;
  const nx = (b.y - a.y) / len;
  const ny = (a.x - b.x) / len;
  const outward = Math.sign(((a.x + b.x) / 2 - cx) * nx + ((a.y + b.y) / 2 - cy) * ny) || 1;
  band(mesh, a, b, z0, z1, nx * outward, ny * outward, 0, 0, 1, 0, 1);
}

// A small, even setback so the street between blocks stays open.
// The faces stay solid; this only pulls the footprint in.
function pullFootprint(local, origin) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of local) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  const minor = Math.min(maxX - minX, maxY - minY);
  const dist = minor < 16 ? 0.8 : 1.7;
  const next = insetPoints(local, dist) || (dist > 0.8 ? insetPoints(local, 0.8) : null);
  if (!next) return;
  for (let i = 0; i < local.length; i += 1) {
    local[i].x = next[i].x;
    local[i].y = next[i].y;
    local[i].lon = origin[0] + next[i].x / 88240;
    local[i].lat = origin[1] + next[i].y / 111320;
  }
}

function insetPoints(points, dist) {
  const area = signedArea(points);
  if (Math.abs(area) < 24) return null;
  const ccw = area > 0;
  const n = points.length;
  const edges = [];
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    if (!ccw) {
      nx = -nx;
      ny = -ny;
    }
    edges.push({ x: a.x + nx * dist, y: a.y + ny * dist, dx, dy });
  }
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const prev = edges[(i + n - 1) % n];
    const cur = edges[i];
    const hit = lineHit(prev.x, prev.y, prev.x + prev.dx, prev.y + prev.dy, cur.x, cur.y, cur.x + cur.dx, cur.y + cur.dy);
    if (!hit) return null;
    if (Math.hypot(hit.x - points[i].x, hit.y - points[i].y) > dist * 3.2) return null;
    out.push(hit);
  }
  const nextArea = signedArea(out);
  if (nextArea * Math.sign(area) < Math.abs(area) * 0.45) return null;
  return out;
}

function signedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function lineHit(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax;
  const ry = by - ay;
  const qx = dx - cx;
  const qy = dy - cy;
  const den = rx * qy - ry * qx;
  if (Math.abs(den) < 1e-6) return { x: (ax + cx) / 2, y: (ay + cy) / 2 };
  const t = ((cx - ax) * qy - (cy - ay) * qx) / den;
  return { x: ax + t * rx, y: ay + t * ry };
}

function shiftOut(point, cx, cy, meters) {
  const dx = point.x - cx;
  const dy = point.y - cy;
  const len = Math.hypot(dx, dy) || 1;
  const ox = (dx / len) * meters;
  const oy = (dy / len) * meters;
  return {
    lon: point.lon + ox / 88240,
    lat: point.lat + oy / 111320,
    x: point.x + ox,
    y: point.y + oy,
  };
}

function band(mesh, a, b, z0, z1, nx, ny, nz, u0, u1, v0, v1) {
  const ia = vert(mesh, a.lon, a.lat, z0, nx, ny, nz, u0, v0);
  const ib = vert(mesh, b.lon, b.lat, z0, nx, ny, nz, u1, v0);
  const ic = vert(mesh, b.lon, b.lat, z1, nx, ny, nz, u1, v1);
  const id = vert(mesh, a.lon, a.lat, z1, nx, ny, nz, u0, v1);
  mesh.idx.push(ia, ib, ic, ia, ic, id);
}

function fan(mesh, ring, z) {
  const cLon = ring.reduce((sum, point) => sum + point.lon, 0) / ring.length;
  const cLat = ring.reduce((sum, point) => sum + point.lat, 0) / ring.length;
  const center = vert(mesh, cLon, cLat, z, 0, 0, 1, 0.5, 0.5);
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    mesh.idx.push(center, vert(mesh, a.lon, a.lat, z, 0, 0, 1, 0.2, 0.5), vert(mesh, b.lon, b.lat, z, 0, 0, 1, 0.8, 0.5));
  }
}

function vert(mesh, lon, lat, meters, nx, ny, nz, u, v) {
  const mc = maplibregl.MercatorCoordinate.fromLngLat([lon, lat], meters);
  const index = mesh.pos.length / 8;
  mesh.pos.push(mc.x, mc.y, mc.z, nx, ny, nz, u, v);
  return index;
}

function blank() {
  return { pos: [], idx: [] };
}

function outerRings(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry.coordinates[0]];
  if (geometry.type === "MultiPolygon") return geometry.coordinates.map((polygon) => polygon[0]);
  return [];
}

function centroid(ring) {
  if (!ring || ring.length < 3) return null;
  let lon = 0;
  let lat = 0;
  const n = Math.max(ring.length - 1, 1);
  for (let i = 0; i < n; i += 1) {
    lon += ring[i][0];
    lat += ring[i][1];
  }
  return [lon / n, lat / n];
}

function groundMeters(map, lngLat, terrainOn) {
  if (!terrainOn || !map.getTerrain()) return 0;
  const elevation = map.queryTerrainElevation(lngLat);
  if (elevation == null || !Number.isFinite(elevation)) return null;
  return elevation;
}

function hash(id) {
  return [...String(id || "")].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
}
