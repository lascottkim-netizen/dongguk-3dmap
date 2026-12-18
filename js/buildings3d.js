import { facades, paintBay } from "./facades.js";
import { court } from "./paljeongdo.js";
// Procedural campus buildings. Wall patterns are drawn in code from published
// descriptions of materials and massing. No photographs are shipped.

const M_LON = 111320 * Math.cos((37.5585 * Math.PI) / 180);
const M_LAT = 111320;

const LOOKS = {
  sculpture: {
    material: "plaster", roof: "flat", roofTone: "green", floors: 1, eave: 3.3 + 1,
    note: "안내도에서 보이는 낮은 건물을 도식으로 표현했습니다. 건물 크기와 높이는 실측값이 아닙니다.",
  },
  w268231222: {
    material: "tudor",
    roof: "gables",
    floors: 3,
    eave: 11.2,
    rise: 3.4,
    tower: 5.4,
    note: "명진관은 송민구 설계의 1956년 석조 튜더풍 건물로, 중앙 탑과 양끝 박공지붕이 등록문화재 설명과 같습니다. 세부는 단순화했습니다.",
  },
  w270032443: {
    material: "beige",
    roof: "flat",
    roofTone: "sand",
    floors: 5,
    eave: 17.4,
    note: "본관은 지하 1층·지상 5층으로 공개되어 있고, 언덕 위에서는 더 낮아 보입니다. 벽 색은 확인하지 못해 밝은 석재로 두었습니다.",
  },
  w268231221: {
    material: "plaster",
    roof: "flat",
    roofTone: "cool",
    floors: 2,
    eave: 8,
    note: "만해관·법학관은 옛 도서관을 리모델링한 낮은 건물입니다. OpenStreetMap 높이 8m를 따랐고, 리모델링 후 외장 색은 확인하지 못했습니다.",
  },
  w268779564: {
    material: "temple",
    roof: "temple",
    floors: 1,
    eave: 4.6,
    rise: 2.9,
    hall: [17.5, 11.5],
    note: "정각원은 경희궁 숭정전을 옮긴 조선 후기 목조 법당입니다. 대지는 문화재 면적과 비슷한 윤곽이고, 그 안에 팔작지붕 법당을 올려 두었습니다. 배치는 실측이 아닙니다.",
  },
  w268782778: {
    material: "concrete",
    roof: "flat",
    roofTone: "cool",
    floors: 6,
    eave: 24.5,
    note: "혜화관은 지상 6층입니다. 외장 색은 확인하지 못해 밝은 콘크리트로 두었습니다.",
  },
  w268782779: { material: "stone", roof: "flat", roofTone: "cool", floors: 3, eave: 12 },
  w268782777: {
    material: "sandstone",
    roof: "flat",
    roofTone: "clay",
    floors: 5,
    eave: 22.4,
    note: "경영관·사회과학관은 붙어 있는 지상 5층 건물입니다. 예전의 붉은 타일 외장은 리모델링 전 모습이라, 지금 색은 확인하지 못했습니다.",
  },
  w270033366: { material: "stone", roof: "flat", roofTone: "cool", floors: 4, eave: 16 },
  w270033367: { material: "sandstone", roof: "flat", roofTone: "warm", floors: 4, eave: 16 },
  w268782780: { material: "plaster", roof: "flat", roofTone: "sand", floors: 3, eave: 12 },
  w270032444: { material: "plaster", roof: "flat", roofTone: "warm", floors: 3, eave: 11.2 },
  w270032385: {
    material: "metal",
    roof: "gable",
    floors: 2,
    eave: 8.2,
    rise: 3.6,
    note: "체육관은 넓은 저층 건물로, 운동관처럼 읽히도록 금속 박공지붕을 올렸습니다. 실제 지붕 형태는 확인하지 못했습니다.",
  },
  w268230580: { material: "stone", roof: "flat", roofTone: "warm", floors: 5, eave: 22.4 },
  w272258961: { material: "concrete", roof: "flat", roofTone: "cool", floors: 2, eave: 8 },
  w272258960: { material: "concrete", roof: "flat", roofTone: "warm", floors: 4, eave: 15.2 },
  w270032386: { material: "sandstone", roof: "flat", roofTone: "sand", floors: 6, eave: 24.5 },
  w270032530: { material: "concrete", roof: "flat", roofTone: "warm", floors: 3, eave: 12 },
  w268230579: { material: "concrete", roof: "garden", roofTone: "cool", floors: 4, eave: 16 },
  w270032663: {
    material: "concrete",
    roof: "flat",
    roofTone: "warm",
    floors: 6,
    eave: 24.5,
    note: "원흥관 1·2는 하나의 윤곽을 나누어 씁니다. 1960–70년대 공학관으로, 지상 6층과 3층이 이어져 있습니다.",
  },
  w270032664: { material: "concrete", roof: "flat", roofTone: "sand", floors: 3, eave: 12 },
  w268231939: {
    material: "balcony",
    roof: "flat",
    floors: 10,
    eave: 33,
    penthouse: true,
    roofTone: "clay",
    note: "남산학사는 2012년에 연 지하 1층·지상 10층 기숙사입니다. OpenStreetMap의 15층 기록 대신 학교 안내의 10층을 따랐습니다.",
  },
  w268231941: {
    material: "glass",
    roof: "flat",
    floors: 10,
    eave: 33.5,
    penthouse: true,
    note: "신공학관은 2012년 지하 1층·지상 10층이며 남산학사와 붙어 있습니다. 캠퍼스 쪽 출입은 언덕 때문에 위층에 있습니다. 유리 커튼월로 단순화했습니다.",
  },
  w270032326: {
    material: "tudor",
    roof: "flat",
    roofTone: "sand",
    floors: 3,
    eave: 11.2,
    rise: 2.4,
    note: "과학관은 1958년 준공 당시 건축상을 받은 3층 실험동입니다. 석재 외관은 같은 시기의 명진관을 참고한 추정입니다.",
  },
  w268231333: {
    material: "louver",
    roof: "garden",
    floors: 4,
    eave: 15.2,
    note: "중앙도서관은 2001년 정림건축 설계로, 돌·알루미늄·유리와 루버, 옥상정원이 설명되어 있습니다. 학교는 지상 4층, 설계 기록은 남산 고도 제한으로 지상 3층을 말합니다. 옥상정원은 단색 녹지로 두었습니다.",
  },
  w270031929: { material: "plaster", roof: "flat", roofTone: "sand", floors: 3, eave: 10.6 },
  w766905407: {
    material: "glass",
    roof: "flat",
    floors: 5,
    eave: 18,
    note: "충무로 영상센터는 본 캠퍼스 언덕 밖입니다. 층수와 외장을 확인하지 못해 중간 규모 유리 건물로 두었습니다.",
  },
  w503387916: { material: "stone", roof: "flat", roofTone: "cool", floors: 2, eave: 8 },
  w272537475: {
    material: "temple",
    roof: "temple",
    floors: 1,
    eave: 3.2,
    rise: 3.4,
    hall: [7.2, 7.2],
    note: "동국대종각은 작은 전통 지붕으로 그렸습니다. 실제 처마 곡선과는 다릅니다.",
  },
};

const DEFAULT_NOTE = "창 배열과 벽 색은 캠퍼스 건물을 읽기 쉽게 단순화한 것이고, 이 건물의 외장재를 따로 확인하지는 못했습니다.";

export function decorateBuildings(features) {
  for (const feature of features) {
    if (feature.properties.role === "context") continue;
    const look = lookFor(feature);
    feature.properties.visualHeight = visualHeight(look);
    const id = feature.properties.id;
    const style = facades[id];
    const schematic = !feature.properties.placeIds || ["sculpture","w268782780","w270032385"].includes(id);
    feature.properties.appearanceNote = style
      ? style.description + ". " + (schematic ? "외관은 안내도와 건물 용도를 참고한 추정 모형입니다." : "학교 캠퍼스맵 사진을 참고해 창 배열과 색상, 입체 장식을 단순화했습니다.")
      : look.note || DEFAULT_NOTE;
    feature.properties.floorsShown = look.floors;
  }
}

export function createCampusLayer(features, doors = []) {
  return new CampusLayer(features.filter((feature) => feature.properties.role !== "context"), doors);
}

function lookFor(feature) {
  const preset = LOOKS[feature.properties.id];
  if (preset) return preset;
  const area = Math.abs(ringArea(feature.geometry.coordinates[0]));
  const levels = feature.properties.levels || Math.max(1, Math.round((feature.properties.height || 9) / 3.3));
  let eave = feature.properties.height || levels * 3.3 + 1;
  if (area < 180 && feature.properties.heightSource === "schematic") eave = Math.min(eave, 5.5);
  return {
    material: area < 220 ? "plaster" : "beige",
    roof: "flat",
    floors: Math.max(1, Math.round(levels)),
    eave,
  };
}

function roofTextureName(look, id) {
  if (look.roof === "garden") return "garden";
  if (look.roof === "temple") return "templetile";
  if (look.roof === "gables") return "tile";
  if (look.roof === "gable") return look.material === "metal" ? "metalroof" : "tile";
  if (look.roofTone === "green") return "studioRoof";
  if (look.roofTone === "clay") return "roofclay";
  if (look.roofTone === "sand") return "roofsand";
  if (look.roofTone === "warm") return "roofwarm";
  if (look.roofTone === "cool" || look.material === "glass" || look.material === "louver" || look.material === "balcony") {
    return "roofcool";
  }
  const n = [...String(id)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 3;
  return ["flatroof", "roofsand", "roofwarm"][n];
}

function visualHeight(look) {
  if (look.roof === "temple") return look.eave + look.rise + 0.4;
  if (look.roof === "gables") return look.eave + Math.max(look.rise || 0, look.tower || 0);
  if (look.roof === "gable") return look.eave + (look.rise || 0);
  return look.eave + (look.penthouse ? 2.4 : 0.7);
}

class CampusLayer {
  constructor(features, doors) {
    this.doors = new Map();
    this.showEntrances = true;
    for (const panel of doors) {
      const id = panel.properties.buildingId;
      if (!this.doors.has(id)) this.doors.set(id, []);
      this.doors.get(id).push(panel.geometry.coordinates[0]);
    }
    this.id = "campus-detail";
    this.type = "custom";
    this.renderingMode = "3d";
    this.features = features;
    this.selected = null;
    this.built = false;
    this.terrainOn = true;
    this.models = [];
  }

  setTerrain(on) {
    if (this.terrainOn === on && this.built) return;
    this.terrainOn = on;
    this.built = false;
    this.tryBuild();
    if (this.map) this.map.triggerRepaint();
  }

  setSelected(id) {
    this.selected = id;
    if (this.map) this.map.triggerRepaint();
  }

  onAdd(map, gl) {
    this.map = map;
    this.gl = gl;
    this.program = program(gl, VERTEX, FRAGMENT);
    this.textures = {
      tudor: texture(gl, paintTudor),
      beige: texture(gl, paintBeige),
      brick: texture(gl, paintBrick),
      glass: texture(gl, paintGlass),
      louver: texture(gl, paintLouver),
      balcony: texture(gl, paintBalcony),
      concrete: texture(gl, paintConcrete),
      plaster: texture(gl, paintPlaster),
      stone: texture(gl, paintStone),
      sandstone: texture(gl, paintSandstone),
      temple: texture(gl, paintTemple),
      templepost: texture(gl, (g,w,h) => { g.fillStyle = "#9e4538"; g.fillRect(0,0,w,h); }),
      ivory: texture(gl,(g,w,h)=>{g.fillStyle="#88938e";g.fillRect(0,0,w,h);}),
      gold: texture(gl,(g,w,h)=>{g.fillStyle="#b99a51";g.fillRect(0,0,w,h);}),
      bronze: texture(gl, (g,w,h) => { g.fillStyle = "#82764e"; g.fillRect(0,0,w,h); }),
      metal: texture(gl, paintMetal),
      tile: texture(gl, paintTile),
      templetile: texture(gl, paintTempleRoof),
      flatroof: texture(gl, paintFlatRoof),
      roofsand: texture(gl, paintRoofSand),
      roofwarm: texture(gl, paintRoofWarm),
      studioRoof: texture(gl, (g,w,h) => { g.fillStyle="#548879"; g.fillRect(0,0,w,h); }),
      roofcool: texture(gl, paintRoofCool),
      roofclay: texture(gl, paintRoofClay),
      garden: texture(gl, paintGarden),
      metalroof: texture(gl, paintMetalRoof),
      plinth: texture(gl, paintPlinth),
      door: texture(gl, paintDoor),
      canopy: texture(gl, paintCanopy),
      cornice: texture(gl, paintCornice),
      base: texture(gl, paintBase),
      masonry: solidTexture(gl,"#a59a87"),
    };
    for (const feature of this.features) {
      const id = feature.properties.id;
      const profile = facades[id];
      if (!profile) continue;
      this.textures[id] = texture(gl, g => paintBay(g, profile));
      this.textures["trim-"+profile.trim] ??= solidTexture(gl,profile.trim);

    }
    this.textures.ridge = solidTexture(gl,"#8999a5");
    this.textures.hedge = solidTexture(gl,"#458260");
    this.uMatrix = gl.getUniformLocation(this.program, "uMatrix");
    this.uSelect = gl.getUniformLocation(this.program, "uSelect");
    this.uTex = gl.getUniformLocation(this.program, "uTex");
    map.on("idle", () => this.tryBuild());
  }

  tryBuild() {
    if (this.built || !this.map) return;
    if (!this.features.length) return;
    if (this.terrainOn && (!this.map.getTerrain() || (this.map.transform.elevation || 0) < 12)) return;
    const probe = centroid(this.features[0].geometry.coordinates[0]);
    if (groundMeters(this.map, probe, this.terrainOn) == null) return;
    for (const model of this.models) for (const part of model.buffers) for (const key of ["pos","nrm","uv","idx"]) this.gl.deleteBuffer(part[key]);
    this.models = this.features.map((feature) => this.makeModel(feature)).filter(Boolean);
    const statue = this.makeStatue();
    if (statue) this.models.push(statue);
    for (const kind of ["elephants","centenary","bell"]) { const m=this.makeMonument(kind); if(m) this.models.push(m); }
    const bridge = this.makeBridge("w268231221", "w268782778");
    if (bridge) this.models.push(bridge);
    const cultureBridge=this.makeBridge("w270033366","w268782777");
    if(cultureBridge) this.models.push({...cultureBridge,id:"culture-social-bridge"});
    this.built = this.models.length > 0;
    if (this.built) this.map.triggerRepaint();
  }

  makeModel(feature) {
    const ring = feature.geometry.coordinates[0];
    const origin = centroid(ring);
    const samples = terrainSamplePoints(ring).map(p => groundMeters(this.map, p, this.terrainOn)).filter(Number.isFinite);
    if (!samples.length) return null;
    const look = lookFor(feature);
    const entries = (this.doors.get(feature.properties.id) || []).map(panel => {
      const [a,b] = panel;
      const sill = groundMeters(this.map, [(a[0]+b[0])/2, (a[1]+b[1])/2], this.terrainOn);
      return {panel, sill};
    }).filter(entry => Number.isFinite(entry.sill));
    const elevation = floorDatum(samples, entries.map(e => e.sill), look);
    const foundationDepth = Math.max(2, elevation - Math.min(...samples) + 1);
    const absolute = this.terrainOn ? elevation + (this.map.transform.elevation || 0) : 0;
    const local = toLocal(ring, origin).slice(0, -1);
    const cleaned = dedupe(local);
    if (cleaned.length < 3) return null;
    const parts = new Map();
    const add = (name, mesh) => {
      if (!mesh.idx.length) return;
      if (parts.has(name)) parts.get(name).merge(mesh); else parts.set(name, mesh);
    };
    if (look.roof === "temple") {
      const plinth = new Mesh();
      extrude(plinth, cleaned, -foundationDepth, 1.15, "plinth", 2.8);
      add("plinth", plinth);
      const box = obb(cleaned);
      if (!box) {
        return {
          id: feature.properties.id,
          origin,
          absolute,
          buffers: [...parts].map(([name, mesh]) => ({ name, ...upload(this.gl, mesh), count: mesh.idx.length })),
        };
      }
      const hall = rectangle(box, look.hall[0], look.hall[1]);
      const wood = new Mesh();
      extrude(wood, hall, 1.15, 1.15 + look.eave, "temple", look.eave);
      add("temple", wood);
      const ridges = new Mesh();
      add("templetile", hipRoof(hall, 1.15 + look.eave, 1.15 + look.eave + look.rise, ridges));
      add("ridge", ridges);
      add("plinth", roofCap(cleaned, 1.15));
      const columns = new Mesh();
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
        const p = pointOn(box, (i / 5 - 0.5) * look.hall[0], side * look.hall[1] / 2);
        extrude(columns, rectangle(box, 0.48, 0.48, p), 1.15, 1.15 + look.eave, "base", look.eave, true);
      }
      add("templepost", columns);
      const beams = new Mesh();
      const eaves = rectangle(box,look.hall[0]+1.9,look.hall[1]+1.9);
      extrude(beams,eaves,look.eave+.58,look.eave+1.15,"temple",.57,true);
      add("temple",beams);
    } else {
      const floorH = look.eave / Math.max(look.floors, 1);
      const walls = new Mesh();
      const id = feature.properties.id;
      const material = facades[id] ? id : look.material;
      extrude(walls, cleaned, 0, look.eave, material, floorH);
      add(material, walls);
      const footing = new Mesh();
      const baseRing = outset(cleaned, .2);
      extrude(footing, baseRing, -foundationDepth, .52, "base", 3.6);
      add("base", footing);
      const ledge = new Mesh();
      const sillRing = outset(cleaned,.34);
      extrude(ledge,sillRing,.52,.74,"cornice",1,true);
      add("cornice",ledge.merge(roofCap(sillRing,.74)));
      if (foundationDepth > 4 && facades[id]) {
        add("masonry", basementPiers(cleaned,foundationDepth,entries,origin));
      }
      const roofName = roofTextureName(look, feature.properties.id);
      const parapet = new Mesh();
      const gabled = look.roof === "gable" || look.roof === "gables";
      const lip = gabled ? 0.38 : 0.78;
      const rim = gabled ? 0.55 : 0.42;
      extrude(parapet, outset(cleaned, rim), look.eave - 0.12, look.eave + lip, "cornice", lip + 0.12, true);
      add("cornice", parapet);
      const roofZ = gabled ? look.eave + 0.16 : look.eave + lip - 0.32;
      // Modest rooftop equipment adds scale without claiming surveyed details.
      if (!gabled && look.roof !== "garden" && !look.penthouse && look.eave > 10) {
        const box = obb(cleaned);
        if (box) {
          const l = Math.min(5, (box.maxU-box.minU)*0.22);
          const w = Math.min(3, (box.maxV-box.minV)*0.22);
          const unit = roofFootprint(cleaned,box,l,w);
          if (l>1 && w>1 && unit) {
            const equipment = new Mesh();
            extrude(equipment,unit,roofZ,roofZ+1.1,"metal",1.1,true);
            add("metal",equipment);
            add("roofcool",roofCap(unit,roofZ+1.1));
          }
        }
      }
      const edge = outset(cleaned, rim);
      add(roofName, roofCap(edge, roofZ));
      if (facades[id]) addRelief(add, cleaned, look, id, roofZ);
      if (look.roof === "gable" || look.roof === "gables") add(roofName, gableEnds(cleaned, look));
      if (look.tower) {
        const piece = tower(cleaned, look);
        add(material, piece.walls);
        add(roofName, piece.roof);
      }
      if (look.penthouse) {
        const piece = penthouse(cleaned, roofZ);
        add("concrete", piece.walls);
        add(roofName, piece.roof);
      }
    }
    // Sample the sill independently of the uphill floor datum. A door on the
    // downhill side can be several metres below the main storey.
    for (const {panel, sill} of entries) {
      const entry = entrance(toLocal(panel,origin), sill - elevation, look);
      add("door", entry.door);
      add("canopy", entry.canopy);
    }
    const buffers = [];
    for (const [name, mesh] of parts) {
      buffers.push({ name, ...upload(this.gl, mesh), count: mesh.idx.length });
    }
    return { id: feature.properties.id, origin, absolute, buffers };
  }

  makeBridge(idA,idB) {
    // Jeonggak bridge: documented by Dongguk school news, 26764132.
    // Endpoints and deck height are schematic, not a surveyed route.
    const a=this.features.find(f=>f.properties.id===idA),b=this.features.find(f=>f.properties.id===idB);
    if(!a||!b) return null;
    const ar=a.geometry.coordinates[0],br=b.geometry.coordinates[0];
    const origin=centroid(ar);
    const aa=toLocal(ar,origin),bb=toLocal(br,origin);
    let best=Infinity,p,q;
    const nearest=(v,x,y)=>{const dx=y.x-x.x,dy=y.y-x.y,t=Math.max(0,Math.min(1,((v.x-x.x)*dx+(v.y-x.y)*dy)/(dx*dx+dy*dy||1)));return {x:x.x+t*dx,y:x.y+t*dy};};
    const check=(v,w,flip)=>{const d=Math.hypot(v.x-w.x,v.y-w.y);if(d<best){best=d;p=flip?w:v;q=flip?v:w;}};
    for(const v of aa) for(let i=1;i<bb.length;i++) check(v,nearest(v,bb[i-1],bb[i]),false);
    for(const v of bb) for(let i=1;i<aa.length;i++) check(v,nearest(v,aa[i-1],aa[i]),true);
    if(!p||best<1||best>70) return null;
    const samples=Array.from({length:9},(_,i)=>groundMeters(this.map,[origin[0]+(p.x+(q.x-p.x)*i/8)/M_LON,origin[1]+(p.y+(q.y-p.y)*i/8)/M_LAT],this.terrainOn)).filter(Number.isFinite);
    if(!samples.length) return null;
    const absolute=this.terrainOn?Math.max(...samples)+(this.map.transform.elevation||0):0;
    const ux=(q.x-p.x)/best,uy=(q.y-p.y)/best,nx=-uy,ny=ux;
    const ring=[{x:p.x-ux+nx*1.2,y:p.y-uy+ny*1.2},{x:q.x+ux+nx*1.2,y:q.y+uy+ny*1.2},{x:q.x+ux-nx*1.2,y:q.y+uy-ny*1.2},{x:p.x-ux-nx*1.2,y:p.y-uy-ny*1.2}];
    const deck=new Mesh();extrude(deck,ring,3.5,4,"base",1,true);deck.merge(roofCap(ring,4));
    const rails=new Mesh();
    for(const side of [-1,1]){const edge=[p,q].map(v=>({x:v.x+nx*side*1.1,y:v.y+ny*side*1.1}));wall(rails,edge[0],edge[1],4,4.9,[nx*side,ny*side,0],0,best/2,0,1);}
    return {id:"jeonggak-bridge",origin,absolute,buffers:[["base",deck],["glass",rails]].map(([name,m])=>({name,...upload(this.gl,m),count:m.idx.length}))};
  }

  makeStatue() {
    // Official campus directory: Buddha statue, b57. Sculptural approximation.
    const origin = [court.b57.lon, court.b57.lat];
    const ground = groundMeters(this.map, origin, this.terrainOn);
    if (ground == null) return null;
    const absolute = this.terrainOn ? ground + (this.map.transform.elevation || 0) : 0;
    const stone = new Mesh(), bronze = new Mesh();
    const circle = (r, z, ry = r, y = 0) => Array.from({length: 24}, (_, i) => {
      const a = i * Math.PI / 12;
      return {x: r * Math.cos(a), y: y + ry * Math.sin(a), z};
    });
    const stack = (mesh, levels) => {
      for (let k = 1; k < levels.length; k++) {
        const a = circle(...levels[k-1]), b = circle(...levels[k]);
        for (let i = 0; i < a.length; i++) {
          const j = (i+1)%a.length;
          face(mesh, [a[i],a[j],b[j],b[i]]);
        }
      }
    };
    stack(stone, [[2.0,-0.3],[2.0,0.25],[1.65,0.25],[1.65,0.65],[1.3,0.65],[1.55,0.95],[1.15,1.25],[0.02,1.25]]);
    // Standing bronze Buddha on a lotus pedestal, with one raised palm.
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      sculptEllipsoid(stone, 1.16*Math.cos(a), 1.16*Math.sin(a), 1.16, .29, .29, .32);
    }
    stack(bronze, [[.72,1.43,.47],[.68,1.7,.43],[.53,2.8,.35],[.51,3.45,.36],
      [.75,4.1,.4],[.64,4.38,.35],[.24,4.55],[.22,4.72],[.36,4.86],[.41,5.25],[.31,5.55],[.01,5.67]]);
    for (const side of [-1,1]) {
      sculptEllipsoid(bronze,side*.21,-.27,1.45,.19,.37,.11);
      sculptEllipsoid(bronze,side*.38,0,5.04,.09,.12,.23);
      sculptEllipsoid(bronze,side*.64,0,4.1,.23,.33,.32);
      sculptTube(bronze,[[side*.65,0,4.13],[side*.83,-.12,3.48]],.2);
    }
    sculptTube(bronze,[[-.83,-.12,3.48],[-.88,-.55,4.14]],.14);
    sculptEllipsoid(bronze,-.88,-.56,4.32,.15,.085,.25);
    sculptTube(bronze,[[.83,-.12,3.48],[.94,-.48,2.98]],.14);
    sculptEllipsoid(bronze,.95,-.52,2.87,.14,.09,.21);
    sculptEllipsoid(bronze,0,-.36,5.09,.07,.105,.105);
    sculptEllipsoid(bronze,0,0,5.58,.18,.18,.22);
    for (let i = 0; i < 4; i++) {
      sculptTube(bronze,[[-.51,-.26,4.3-i*.2],[0,-.4,3.9-i*.2],[.45,-.27,3.77-i*.2]],.045);
    }
    stack(stone, [[1.95,-1.2],[1.95,0]]);
    return {id:"b57", origin, absolute, buffers: [["plinth",stone],["bronze",bronze]].map(([name,mesh])=>({name,...upload(this.gl,mesh),count:mesh.idx.length}))};
  }

  makeMonument(kind) {
    const spec={elephants:["b58",[court.b58.lon,court.b58.lat]],centenary:["b56",[127.00089692129465,37.5573183623693]],bell:["bell",[127.00118835,37.55747603]]}[kind];
    const [id,origin]=spec;
    if(kind==="bell"){
      const f=this.features.find(f=>f.properties.id==="w272537475");
      if(!f)return null;
      const c=centroid(f.geometry.coordinates[0]);origin[0]=c[0];origin[1]=c[1];
    }
    const g=groundMeters(this.map,origin,this.terrainOn);
    if(g==null)return null;
    const absolute=this.terrainOn?g+(this.map.transform.elevation||0):0;
    const stone=new Mesh(),figure=new Mesh();
    const box=(mesh,x,y,z,w,d,h)=>{const r=[{x:x-w/2,y:y-d/2},{x:x+w/2,y:y-d/2},{x:x+w/2,y:y+d/2},{x:x-w/2,y:y+d/2}];extrude(mesh,r,z,z+h,"base",h,true);mesh.merge(roofCap(r,z+h));};
    if(kind==="elephants"){
      box(stone,0,0,-1.2,8.6,5.4,1.4);
      box(stone,0,0,.2,8.2,5,.2);
      for(const [x,y,k] of [[-2.25,.5,1.25],[1.1,.55,1.02],[.2,-1.1,.68]]){
        const z=0.4;
        const E=(a,b,c,d,e,f)=>sculptEllipsoid(figure,x+a*k,y+b*k,z+c*k,d*k,e*k,f*k);
        E(0,0,1.3,1.15,0.57,0.75);E(1.0,0,1.6,0.54,0.48,0.58);
        for(const side of [-1,1]){
          E(0.7,side*0.42,1.6,0.40,0.16,0.49);
          sculptEllipsoid(stone,x+1.28*k,y+side*.37*k,z+1.75*k,.055*k,.055*k,.055*k);
          sculptTube(stone,[[1.3,side*.25,1.4],[1.75,side*.32,1.22],[1.94,side*.32,1.31]].map(([a,b,c])=>[x+a*k,y+b*k,z+c*k]),.055*k);
          for(const leg of [-0.65,0.65]) E(leg,side*0.32,0.55,0.23,0.23,0.57);
        }
        sculptTube(figure,[[1.32,0,1.55],[1.59,0,1.15],[1.67,0,0.62],[1.91,0,0.65],[2.02,0,.86]].map(([a,b,c])=>[x+a*k,y+b*k,z+c*k]),0.15*k);
        sculptTube(figure,[[-1,0,1.4],[-1.35,0,1.1],[-1.45,0,0.7]].map(([a,b,c])=>[x+a*k,y+b*k,z+c*k]),0.06*k);
      }
    }else if(kind==="centenary"){
      box(stone,0,0,-0.25,4.5,3.1,0.65);
      box(stone,0,0,0.4,3.4,2.1,0.45);
      box(figure,0,0,0.85,1.75,0.65,4.6);
      box(stone,0,0,5.45,1.9,0.82,0.22);
    }else{
      // Bell inside the existing pavilion, not a second building.
      sculptEllipsoid(figure,0,0,2.5,0.75,0.75,0.95);
      sculptEllipsoid(figure,0,0,1.85,0.95,0.95,0.22);
      sculptTube(figure,[[0,0,3.2],[0,0,4.2]],0.12);
    }
    return {id,origin,absolute,buffers:[["plinth",stone],[kind==="elephants"?"ivory":kind==="bell"?"bronze":"gold",figure]].filter(([,m])=>m.idx.length).map(([name,m])=>({name,...upload(this.gl,m),count:m.idx.length}))};
  }

  render(gl, matrix) {
    if (this.hidden) return;
    if (!this.built) this.tryBuild();
    if (!this.built) return;
    gl.useProgram(this.program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    for (const model of this.models) {
      const altitude = this.terrainOn ? model.absolute - (this.map.transform.elevation || 0) : 0;
      const modelMatrix = mercatorMatrix(model.origin, altitude);
      gl.uniformMatrix4fv(this.uMatrix, false, multiply(matrix, modelMatrix));
      gl.uniform1f(this.uSelect, model.id === this.selected ? 1 : 0);
      for (const part of model.buffers) {
        if (!this.showEntrances && (part.name === "door" || part.name === "canopy")) continue;
        const tex = this.textures[part.name] || this.textures.beige;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(this.uTex, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, part.pos);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, part.nrm);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, part.uv);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.idx);
        gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.disableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
  }
}

// Render datum only. Keep the DEM unchanged and preserve each individual sill.
function floorDatum(samples, sills, look) {
  const sorted = [...samples].sort((a,b) => a-b);
  const high = sorted[sorted.length-1];
  const middle = values => {
    const i = Math.floor(values.length/2);
    return values.length%2 ? values[i] : (values[i-1]+values[i])/2;
  };
  const datum = sills.length ? middle([...sills].sort((a,b)=>a-b)) : middle(sorted);
  // The temple footprint includes its stone terrace. Keep the terrace above
  // the upper slope. Other buildings can meet the slope at different floors.
  const cut = look.roof === "temple" ? 1 : Math.min(look.eave*.48, look.eave-3);
  return Math.max(high - Math.max(0,cut), datum);
}

function terrainSamplePoints(ring) {
  const origin=centroid(ring), local=toLocal(ring,origin), result=[origin,...ring];
  const add=(x,y)=>result.push([origin[0]+x/M_LON,origin[1]+y/M_LAT]);
  for(let i=1;i<local.length;i++){
    const a=local[i-1],b=local[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/5));
    for(let j=1;j<n;j++)add(a.x+(b.x-a.x)*j/n,a.y+(b.y-a.y)*j/n);
  }
  const xs=local.map(p=>p.x),ys=local.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const step=Math.max(5,Math.max(maxX-minX,maxY-minY)/20);
  for(let x=minX;x<=maxX;x+=step)for(let y=minY;y<=maxY;y+=step)if(inside({x,y},local))add(x,y);
  return result;
}

function groundMeters(map, lngLat, terrainOn) {
  if (!terrainOn || !map.getTerrain()) return 0;
  // In this MapLibre build the value is already relative to the camera terrain,
  // which is the altitude the custom-layer matrix expects.
  const elevation = map.queryTerrainElevation(lngLat);
  if (elevation == null || !Number.isFinite(elevation)) return null;
  return elevation;
}

function mercatorMatrix(origin, altitude) {
  const mc = maplibregl.MercatorCoordinate.fromLngLat(origin, altitude);
  const s = mc.meterInMercatorCoordinateUnits();
  return new Float32Array([s, 0, 0, 0, 0, -s, 0, 0, 0, 0, s, 0, mc.x, mc.y, mc.z, 1]);
}

function multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      o[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

class Mesh {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.idx = [];
  }

  merge(other) {
    const shift = this.pos.length / 3;
    this.pos.push(...other.pos);
    this.nrm.push(...other.nrm);
    this.uv.push(...other.uv);
    for (const index of other.idx) this.idx.push(index + shift);
    return this;
  }
}

function upload(gl, mesh) {
  const pos = buffer(gl, mesh.pos);
  const nrm = buffer(gl, mesh.nrm);
  const uv = buffer(gl, mesh.uv);
  const idx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.idx), gl.STATIC_DRAW);
  return { pos, nrm, uv, idx };
}

function buffer(gl, values) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
  return buf;
}

function extrude(mesh, ring, z0, z1, material, floorH, fitHeight) {
  const c = centroidOf(ring);
  const bay = facades[material]?.bay ?? (material === "canopy" ? 2.6 : material === "glass" || material === "louver" ? 2.4 : material === "balcony" ? 3.2 : 4.2);
  let cursor = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.25) continue;
    const normal = outward(a, b, c);
    // Long walls seen from the side collapse a fine grid into stripes. Use wider bays there.
    const span = len > 36 ? Math.max(bay, 8.4) : bay;
    const v0 = fitHeight ? 0 : z0 / floorH;
    const v1 = fitHeight ? 1 : z1 / floorH;
    // Complete window bays at corners. Short returns are solid masonry.
    if (facades[material]) {
      const bays = Math.round(len / bay);
      wall(mesh, a, b, z0, z1, normal, .001, bays || .001, v0, v1);
    } else {
      wall(mesh, a, b, z0, z1, normal, cursor / span, (cursor + len) / span, v0, v1);
    }
    cursor += len;
  }
}

function wall(mesh, a, b, z0, z1, normal, u0, u1, v0, v1) {
  const ia = push(mesh, a.x, a.y, z0, normal, u0, v0);
  const ib = push(mesh, b.x, b.y, z0, normal, u1, v0);
  const ic = push(mesh, b.x, b.y, z1, normal, u1, v1);
  const id = push(mesh, a.x, a.y, z1, normal, u0, v1);
  mesh.idx.push(ia, ib, ic, ia, ic, id);
}

// The input rectangle comes from build_campus_entrances.py. The first
// edge follows the wall, the second points outside, including concave wings.
function entrance([a,b,c], z, look) {
  const span = Math.hypot(b.x-a.x,b.y-a.y);
  const depth = Math.hypot(c.x-b.x,c.y-b.y);
  const ux=(b.x-a.x)/span, uy=(b.y-a.y)/span;
  const nx=(c.x-b.x)/depth, ny=(c.y-b.y)/depth;
  const at=(u,v)=>({x:(a.x+b.x)/2+u*ux+v*nx,y:(a.y+b.y)/2+u*uy+v*ny});
  const door=new Mesh(), canopy=new Mesh();
  const stone=look.material==="tudor" || look.roof==="temple";
  const front=stone ? .5 : .68;
  const cap=stone ? 1.3 : 1.85;
  const half=span/2;
  const frame=(left,right,back,out,low,high)=>{
    const outline=[at(left,back),at(right,back),at(right,out),at(left,out)];
    extrude(canopy,outline,z+low,z+high,"canopy",1,true);
    canopy.merge(roofCap(outline,z+high));
  };
  wall(door,at(-half,front),at(half,front),z-.12,z+2.48,[nx,ny,0],0,1,0,1);
  frame(-half-.18,-half,-.12,front+.08,-.18,2.5);
  frame(half,half+.18,-.12,front+.08,-.18,2.5);
  frame(-half-.46,half+.46,-.12,cap,2.48,2.73);
  frame(-half-.22,half+.22,-.12,front+.3,-.22,.06);
  return {door,canopy};
}

// Articulated retaining walls on exposed downhill faces. Keep piers clear
// of mapped doorways. No extra storeys or openings are inferred.
function basementPiers(ring, depth, entries, origin) {
  const mesh = new Mesh();
  const perimeter = ensureCcw(ring);
  const doors = entries.map(e => centroidOf(toLocal(e.panel,origin).slice(0,-1)));
  for (let i=0;i<perimeter.length;i++) {
    const a=perimeter[i], b=perimeter[(i+1)%perimeter.length];
    const len=Math.hypot(b.x-a.x,b.y-a.y);
    if (len<6) continue;
    const ux=(b.x-a.x)/len, uy=(b.y-a.y)/len;
    const count=Math.ceil(len/6);
    for(let j=0;j<count;j++) {
      const t=(j+.5)*len/count;
      const center={x:a.x+ux*t+.18*uy,y:a.y+uy*t-.18*ux};
      if(doors.some(q=>Math.hypot(q.x-center.x,q.y-center.y)<1.9)) continue;
      const pier=rectangle({ux,uy,vx:uy,vy:-ux},.56,.62,center);
      extrude(mesh,pier,-depth,.52,"base",1,true);
      mesh.merge(roofCap(pier,.52));
    }
  }
  return mesh;
}

// All trim on a building shares one mesh. Use the actual perimeter, including
// short facets on the curved Sangnokwon and Information Culture Hall fronts.
function addRelief(add, ring, look, id, roofZ) {
  const p = facades[id], trim = new Mesh(), glass = new Mesh();
  const floor = look.eave / look.floors;
  const solid = (outline, bottom, top) => {
    extrude(trim, outline, bottom, top, "base", 1, true);
    trim.merge(roofCap(outline, top));
  };
  const perimeter = ensureCcw(ring);
  const edges = perimeter.map((a,i) => {
    const b = perimeter[(i+1)%perimeter.length];
    const len = Math.hypot(b.x-a.x,b.y-a.y);
    const ux=(b.x-a.x)/len, uy=(b.y-a.y)/len;
    const box = {ux,uy,vx:uy,vy:-ux};
    const strip = (t,width,depth) => rectangle(box,width,depth,{
      x:a.x+ux*t+uy*(depth/2-.04), y:a.y+uy*t-ux*(depth/2-.04),
    });
    return {a, b, len, strip};
  }).filter(e=>e.len>.5);
  const horizontal = ["belt","terrace","grid","louver"].includes(p.relief);
  const vertical = ["fin","grid","louver"].includes(p.relief);
  for (const {len,strip} of edges) {
    if(horizontal) {
      const terrace = p.relief==="terrace";
      for(let i=1;i<look.floors;i++) {
        const z=i*floor;
        solid(strip(len/2,len+.18,terrace?1.24:.46),z-.12,z+(terrace ? .85 : .16));
        if(p.relief==="louver") solid(strip(len/2,len,.36),z+.55,z+.67);
      }
    }
    if(vertical && len>2) {
      const bays=Math.max(1,Math.round(len/p.bay));
      for(let i=0;i<=bays;i++) {
        solid(strip(i*len/bays,.26,p.relief==="fin" ? .5 : .32),.8,look.eave+.15);
      }
    }
    if(p.relief==="stone" && len>5) {
      for(const t of [.25,len-.25]) solid(strip(t,.52,.25),.85,look.eave);
    }
    // White coping, with a visible top face even when looking straight down.
    if(look.roof!=="gables" && look.roof!=="gable")
      solid(strip(len/2,len+.12,.48),roofZ+.02,roofZ+.37);
  }
  if(id==="w268230580") {
    // The south elevation is divided at each mapped doorway. The middle
    // doorway is a shared vertex, not the midpoint of the southernmost bay.
    const center=pointOn(obb(perimeter),0,0);
    const front=edges.filter(e=>e.a.y<center.y && e.b.x>e.a.x)
      .sort((a,b)=>Math.abs(a.a.x-center.x)-Math.abs(b.a.x-center.x))[0];
    if(front) {
      const outline=front.strip(0,7,1.05);
      extrude(glass,outline,floor,roofZ+.7,"w268782779",floor);
      solid(outline,roofZ+.7,roofZ+1);
      add("w268782779",glass);
    }
  }
  if (look.roof==="garden") {
    const box=obb(ring);
    if (box) {
      const along=box.maxU-box.minU >= box.maxV-box.minV;
      const length=along ? box.maxU-box.minU : box.maxV-box.minV;
      const width=along ? box.maxV-box.minV : box.maxU-box.minU;
      const position=(u,v)=>along ? pointOn(box,u,v) : pointOn(box,v,u);
      const bed=(u,v,l,w)=>rectangle(box,along?l:w,along?w:l,position(u,v));
      const fits=outline=>outline.every(pt=>inside(pt,ring));
      const plants=new Mesh(), paths=new Mesh();
      const modules=Math.floor((length-3)/7);
      for(let i=0;i<modules;i++) {
        const u=(i-(modules-1)/2)*7;
        const paving=bed(u,0,7,2.45);
        if(fits(paving)) paths.merge(roofCap(paving,roofZ+.09));
        for(const side of [-1,1]) {
          const v=side*(i%3===0 ? 4.3 : Math.min(7,width*.29));
          const plot=bed(u,v,5.7,2.7);
          if(!fits(plot)) continue;
          solid(plot,roofZ,roofZ+.32);
          for(const offset of [-1.7,0,1.7]) {
            const q=position(u+offset,v);
            const r=offset===0 && i%2 ? 1.12 : .78;
            sculptEllipsoid(plants,q.x,q.y,roofZ+.5,1.03,1.03,r,8,5);
          }
        }
      }
      add("roofsand",paths);
      add("hedge",plants);
    }
  }
  add("trim-"+p.trim,trim);
}

function roofCap(ring, z) {
  const mesh = new Mesh();
  const ccw = ensureCcw(ring);
  const tris = triangulate(ccw);
  const ids = ccw.map((p) => push(mesh, p.x, p.y, z, [0, 0, 1], p.x / 9, p.y / 9));
  for (let i = 0; i < tris.length; i += 3) mesh.idx.push(ids[tris[i]], ids[tris[i + 1]], ids[tris[i + 2]]);
  return mesh;
}

function gableEnds(ring, look) {
  const mesh = new Mesh();
  const box = obb(ring);
  if (!box) return mesh;
  const uLen = box.maxU - box.minU;
  const vLen = box.maxV - box.minV;
  if (look.roof !== "gables") {
    addGable(mesh, pointOn(box, 0, 0), box, Math.max(uLen,vLen), Math.min(uLen,vLen), look.eave, look.eave + look.rise, uLen >= vLen);
    return mesh;
  }
  const alongU = uLen >= vLen;
  const long = alongU ? uLen : vLen;
  const short = alongU ? vLen : uLen;
  const glen = Math.min(long * .16, 14);
  const gwidth = short * 0.9;
  for (const side of [-1, 1]) {
    let placed = null;
    for (let pull = 1; pull >= 0.4; pull -= 0.08) {
      const along = side * (long / 2 - glen / 2) * pull;
      const center = alongU ? pointOn(box, along, 0) : pointOn(box, 0, along);
      if (inside(center, ring)) {
        placed = center;
        break;
      }
    }
    if (!placed) continue;
    const rise = look.rise;
    addGable(mesh, placed, box, gwidth, glen, look.eave, look.eave + rise, !alongU);
  }
  return mesh;
}

function addGable(mesh, center, box, length, width, z0, z1, alongU = true) {
  const hx = length / 2;
  const hy = width / 2;
  const p = (along, across, z) => {
    const u = alongU ? along : across;
    const v = alongU ? across : along;
    return {
      x: center.x + box.ux * u + box.vx * v,
      y: center.y + box.uy * u + box.vy * v,
      z,
    };
  };
  const A = p(-hx, -hy, z0);
  const B = p(hx, -hy, z0);
  const C = p(hx, hy, z0);
  const D = p(-hx, hy, z0);
  const R0 = p(-hx, 0, z1);
  const R1 = p(hx, 0, z1);
  // Straight pitched planes with a raised ridge and closed triangular ends.
  face(mesh,[A,B,R1,R0]);
  face(mesh,[D,R0,R1,C]);
  face(mesh,[A,R0,D]);
  face(mesh,[B,C,R1]);
  const ridge = [p(-hx,-.23,z1+.08),p(hx,-.23,z1+.08),
                 p(hx,.23,z1+.08),p(-hx,.23,z1+.08)];
  face(mesh,ridge);
  for(const side of [-1,1]) {
    const a=p(-hx,side*.23,z1+.08), b=p(hx,side*.23,z1+.08);
    face(mesh,[a,b,p(hx,side*.23,z1-.35),p(-hx,side*.23,z1-.35)]);
  }
}

function tower(ring, look) {
  const walls = new Mesh();
  const roof = new Mesh();
  const box = obb(ring);
  if (!box) return { walls, roof };
  const length = box.maxU - box.minU;
  const width = box.maxV - box.minV;
  // The centre of the bounding box falls in the courtyard. Locate the
  // projection on the centreline of the actual stone wing instead.
  const along = length >= width;
  const u = along ? box.ux : box.vx, v = along ? box.uy : box.vy;
  const middle = pointOn(box,0,0);
  const central = ring.filter(p => Math.abs((p.x-middle.x)*u+(p.y-middle.y)*v)<Math.max(length,width)*.09);
  const center = central.length ? centroidOf(central) : centroidOf(ring);
  const tw = along ? 8 : 15;
  const td = along ? 15 : 8;
  let footprint = null;
  for (const scale of [1, 0.88, 0.74, 0.6]) {
    const trial = rectangle(box, tw * scale, td * scale, center);
    if (trial.every((p) => inside(p, ring))) {
      footprint = trial;
      break;
    }
  }
  if (!footprint) return { walls, roof };
  const floorH = look.eave / Math.max(look.floors, 1);
  const top = look.eave + look.tower;
  extrude(walls, footprint, look.eave - 0.2, top, "w268231222", floorH, true);
  roof.merge(roofCap(footprint, top));
  for (const p of footprint) {
    const pier = rectangle(box, 1.05, 1.05, p);
    extrude(walls, pier, look.eave, top+.65, "w268231222", floorH, true);
    roof.merge(roofCap(pier, top+.65));
  }
  return { walls, roof };
}

// Find a supported rectangle, even when the footprint centre is a courtyard.
function roofFootprint(ring, box, long, short) {
  const u=box.maxU-box.minU, v=box.maxV-box.minV;
  for (const scale of [1,.75,.5]) {
    for (const x of [0,-.2,.2,-.35,.35]) for (const y of [0,-.2,.2,-.35,.35]) {
      const center=pointOn(box,x*u,y*v);
      const trial=rectangle(box,(u>=v?long:short)*scale,(u>=v?short:long)*scale,center);
      if (inside(center,ring) && trial.every((a,i)=>{
        const b=trial[(i+1)%4];
        return inside(a,ring) && inside({x:(a.x+b.x)/2,y:(a.y+b.y)/2},ring);
      })) return trial;
    }
  }
  return null;
}

function penthouse(ring, z) {
  const walls = new Mesh();
  const roof = new Mesh();
  const box = obb(ring);
  const footprint = roofFootprint(ring,box,16,9);
  if (!footprint) return {walls,roof};
  extrude(walls, footprint, z, z + 2.4, "concrete", 2.4);
  roof.merge(roofCap(footprint, z + 2.4));
  return { walls, roof };
}

function sculptEllipsoid(mesh,x,y,z,rx,ry,rz,n=16,m=10){
  const p=(i,j)=>{const a=2*Math.PI*i/n,b=-Math.PI/2+Math.PI*j/m;return {x:x+rx*Math.cos(b)*Math.cos(a),y:y+ry*Math.cos(b)*Math.sin(a),z:z+rz*Math.sin(b)};};
  for(let j=0;j<m;j++)for(let i=0;i<n;i++)face(mesh,[p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1)]);
}
function sculptTube(mesh,points,r){
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],d=b.map((v,k)=>v-a[k]),l=Math.hypot(...d);
    if(!l)continue;
    const u=d.map(v=>v/l),ref=Math.abs(u[2])>.9?[1,0,0]:[0,0,1];
    let v=[u[1]*ref[2]-u[2]*ref[1],u[2]*ref[0]-u[0]*ref[2],u[0]*ref[1]-u[1]*ref[0]];
    const vn=Math.hypot(...v);v=v.map(q=>q/vn);
    const w=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const p=(o,j)=>{const t=j*Math.PI/6;return {x:o[0]+r*(v[0]*Math.cos(t)+w[0]*Math.sin(t)),y:o[1]+r*(v[1]*Math.cos(t)+w[1]*Math.sin(t)),z:o[2]+r*(v[2]*Math.cos(t)+w[2]*Math.sin(t))};};
    for(let j=0;j<12;j++)face(mesh,[p(a,j),p(a,j+1),p(b,j+1),p(b,j)]);
    sculptEllipsoid(mesh,...b,r,r,r);
  }
}

function hipRoof(ring, z0, z1, ridges) {
  const mesh = new Mesh();
  const ccw = ensureCcw(ring);
  const box = obb(ccw);
  const overhang = 1.15;
  if (box.maxV-box.minV > box.maxU-box.minU) {
    [box.ux,box.uy,box.vx,box.vy] = [box.vx,box.vy,box.ux,box.uy];
    [box.minU,box.maxU,box.minV,box.maxV] = [box.minV,box.maxV,box.minU,box.maxU];
  }
  const hx = (box.maxU - box.minU) / 2;
  const ridge = hx * 0.42;
  const center = pointOn(box, 0, 0);
  const p = (su, sv, z) => ({
    x: center.x + box.ux * su + box.vx * sv,
    y: center.y + box.uy * su + box.vy * sv,
    z,
  });
  const width = (box.maxV - box.minV) / 2 + overhang;
  const length = hx + overhang;
  const A = p(-length, -width, z0);
  const B = p(length, -width, z0);
  const C = p(length, width, z0);
  const D = p(-length, width, z0);
  const R0 = p(-ridge, 0, z1);
  const R1 = p(ridge, 0, z1);
  const edges=[[A,B,R0,R1],[D,C,R0,R1],[A,D,R0,R0],[B,C,R1,R1]];
  const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*Math.pow(t,1.65)});
  for(const [a,b,c,d] of edges)for(let i=0;i<10;i++){
    const t=i/10,u=(i+1)/10;
    face(mesh,[lerp(a,c,t),lerp(b,d,t),lerp(b,d,u),lerp(a,c,u)]);
  }
  const skirt = z0 - 0.45;
  face(mesh, [p(-length - 0.7, -width - 0.7, skirt), p(length + 0.7, -width - 0.7, skirt), B, A]);
  face(mesh, [p(length + 0.7, width + 0.7, skirt), p(-length - 0.7, width + 0.7, skirt), D, C]);
  // Accentuate the silhouette of the ridge and the four sweeping hips.
  const xyz = q => [q.x,q.y,q.z+.1];
  sculptTube(ridges, [p(-ridge-.6,0,z1+.28),R0,R1,p(ridge+.6,0,z1+.28)].map(xyz),.22);
  for (const [corner,peak] of [[A,R0],[B,R1],[C,R1],[D,R0]]) {
    const path = [0,.25,.5,.75,1].map(t => xyz(lerp(corner,peak,t)));
    path[0][2] += .35;
    sculptTube(ridges,path,.16);
  }
  return mesh;
}

function face(mesh, pts) {
  const ax = pts[1].x - pts[0].x;
  const ay = pts[1].y - pts[0].y;
  const az = pts[1].z - pts[0].z;
  const bx = pts[2].x - pts[0].x;
  const by = pts[2].y - pts[0].y;
  const bz = pts[2].z - pts[0].z;
  let nx = ay * bz - az * by;
  let ny = az * bx - ax * bz;
  let nz = ax * by - ay * bx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  if (nz < 0) {
    nx *= -1;
    ny *= -1;
    nz *= -1;
  }
  const ids = pts.map((p) => push(mesh, p.x, p.y, p.z, [nx, ny, nz],
    (Math.abs(nx)>0.8 ? p.y : p.x)/3.2, nz>.25 ? p.y/3.2 : p.z/1.4));
  if (ids.length === 3) mesh.idx.push(ids[0], ids[1], ids[2]);
  else mesh.idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
}

function push(mesh, x, y, z, normal, u, v) {
  const index = mesh.pos.length / 3;
  mesh.pos.push(x, y, z);
  mesh.nrm.push(normal[0], normal[1], normal[2]);
  mesh.uv.push(u, v);
  return index;
}

function rectangle(box, length, width, center = pointOn(box, 0, 0)) {
  const hx = length / 2;
  const hy = width / 2;
  const p = (su, sv) => ({
    x: center.x + box.ux * su + box.vx * sv,
    y: center.y + box.uy * su + box.vy * sv,
  });
  return [p(-hx, -hy), p(hx, -hy), p(hx, hy), p(-hx, hy)];
}

function pointOn(box, along, across) {
  const u = (box.minU + box.maxU) / 2 + along;
  const v = (box.minV + box.maxV) / 2 + across;
  return { x: box.ux * u + box.vx * v, y: box.uy * u + box.vy * v };
}

function obb(pts) {
  let best = null;
  let bestArea = Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    let ux = b.x - a.x;
    let uy = b.y - a.y;
    const len = Math.hypot(ux, uy);
    if (len < 0.4) continue;
    ux /= len;
    uy /= len;
    const vx = -uy;
    const vy = ux;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of pts) {
      const u = p.x * ux + p.y * uy;
      const v = p.x * vx + p.y * vy;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const area = (maxU - minU) * (maxV - minV);
    if (area < bestArea) {
      bestArea = area;
      best = { ux, uy, vx, vy, minU, maxU, minV, maxV };
    }
  }
  return best;
}

function outward(a, b, c) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  let nx = -(b.y - a.y);
  let ny = b.x - a.x;
  const len = Math.hypot(nx, ny) || 1;
  nx /= len;
  ny /= len;
  if ((c.x - mx) * nx + (c.y - my) * ny > 0) {
    nx *= -1;
    ny *= -1;
  }
  return [nx, ny, 0];
}

function triangulate(pts) {
  const index = pts.map((_, i) => i);
  const tris = [];
  let guard = pts.length * pts.length;
  while (index.length > 3 && guard > 0) {
    guard -= 1;
    let clipped = false;
    for (let i = 0; i < index.length; i += 1) {
      const prev = index[(i + index.length - 1) % index.length];
      const cur = index[i];
      const next = index[(i + 1) % index.length];
      if (!convex(pts[prev], pts[cur], pts[next])) continue;
      if (index.some((other) => other !== prev && other !== cur && other !== next && inTri(pts[other], pts[prev], pts[cur], pts[next]))) {
        continue;
      }
      tris.push(prev, cur, next);
      index.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (index.length === 3) tris.push(index[0], index[1], index[2]);
  else if (!tris.length) {
    for (let i = 1; i < pts.length - 1; i += 1) tris.push(0, i, i + 1);
  }
  return tris;
}

function convex(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
}

function inTri(p, a, b, c) {
  const c1 = convex(a, b, p);
  const c2 = convex(b, c, p);
  const c3 = convex(c, a, p);
  return c1 === c2 && c2 === c3;
}

function ensureCcw(pts) {
  return ringArea(pts) < 0 ? pts.slice().reverse() : pts.slice();
}

function ringArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ax = a.x ?? a[0];
    const ay = a.y ?? a[1];
    const bx = b.x ?? b[0];
    const by = b.y ?? b[1];
    area += ax * by - bx * ay;
  }
  return area / 2;
}

function inside(p, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-9) + a.x) hit = !hit;
  }
  return hit;
}

function dedupe(pts) {
  const out = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.2) out.push(p);
  }
  if (out.length > 2 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) < 0.2) out.pop();
  return out;
}

function centroid(ring) {
  let lon = 0;
  let lat = 0;
  const n = ring.length - 1;
  for (let i = 0; i < n; i += 1) {
    lon += ring[i][0];
    lat += ring[i][1];
  }
  return [lon / n, lat / n];
}

function outset(ring, meters) {
  const center = centroidOf(ring);
  return ring.map((point) => {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: point.x + (dx / len) * meters, y: point.y + (dy / len) * meters };
  });
}

function centroidOf(pts) {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / pts.length, y: y / pts.length };
}

function toLocal(ring, origin) {
  return ring.map(([lon, lat]) => ({
    x: (lon - origin[0]) * M_LON,
    y: (lat - origin[1]) * M_LAT,
  }));
}

const VERTEX = `
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec2 aUv;
uniform mat4 uMatrix;
varying vec2 vUv;
varying float vLight;
void main() {
  gl_Position = uMatrix * vec4(aPos, 1.0);
  vUv = aUv;
  vec3 n = normalize(aNrm);
  float lambert = dot(n, normalize(vec3(-0.28, -0.36, 0.89)));
  float wrap = lambert * 0.5 + 0.5;
  vLight = 0.69 + 0.39 * smoothstep(0.16, 0.98, wrap) - 0.13 * abs(n.x) * max(n.z, 0.0);
}
`;

const FRAGMENT = `
precision mediump float;
uniform sampler2D uTex;
uniform float uSelect;
varying vec2 vUv;
varying float vLight;
void main() {
  vec3 color = texture2D(uTex, vUv).rgb * vLight;
  if (uSelect > 0.5) color = mix(color, vec3(1.0, 0.84, 0.52), 0.24);
  gl_FragColor = vec4(color, 1.0);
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

function solidTexture(gl, color) {
  return texture(gl, (g,w,h) => { g.fillStyle=color; g.fillRect(0,0,w,h); }, 2);
}

function texture(gl, paint, size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  paint(canvas.getContext("2d"), canvas.width, canvas.height);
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
    gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, max));
  }
  gl.generateMipmap(gl.TEXTURE_2D);
  return tex;
}

function paintTudor(g, w, h) {
  g.fillStyle = "#ddd4c8";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#d2c8ba";
  for (let y = 0; y < h; y += 28) g.fillRect(0, y, w, 1);
  archedWindow(g, w * 0.14, h * 0.08, w * 0.72, h * 0.78, "#7f9aab", "#e7e2d8");
  g.fillStyle = "#e7e2d8";
  g.fillRect(w * 0.485, h * 0.34, w * 0.03, h * 0.5);
}

function paintBeige(g, w, h) {
  facade(g, w, h, "#f4e7d4", "#eadfce", "#7f9aab");
}

function paintBrick(g, w, h) {
  g.fillStyle = "#c4a090";
  g.fillRect(0, 0, w, h);
  facade(g, w, h, "rgba(0,0,0,0)", "#d8c8bc", "#7f9aab");
}

function paintGlass(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#e4eef3");
  sky.addColorStop(0.5, "#b7ccd8");
  sky.addColorStop(1, "#8fa8b6");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#e7eef2";
  const bar = Math.max(5, w * 0.04);
  g.fillRect(0, 0, w, bar);
  g.fillRect(0, h - bar * 1.3, w, bar * 1.3);
  g.fillRect(0, 0, bar, h);
  g.fillRect(w - bar, 0, bar, h);
  g.fillRect(w * 0.49, bar, bar * 0.45, h - bar * 2.2);
  g.fillRect(bar, h * 0.48, w - bar * 2, bar * 0.4);
}

function paintLouver(g, w, h) {
  paintGlass(g, w, h);
  g.fillStyle = "#b7c2bc";
  for (let y = h * 0.22; y < h * 0.78; y += 36) g.fillRect(16, y, w - 32, 2);
  g.fillStyle = "#e7e0d4";
  g.fillRect(0, 0, 8, h);
  g.fillRect(w - 8, 0, 8, h);
}

function paintBalcony(g, w, h) {
  facade(g, w, h, "#f3e0cc", "#ead6c4", "#8a9aa4");
  g.strokeStyle = "#c4b4a4";
  g.lineWidth = 3;
  g.strokeRect(w * 0.16, h * 0.58, w * 0.68, h * 0.16);
}

function paintConcrete(g, w, h) {
  facade(g, w, h, "#e4e2dc", "#d8d6d0", "#849eae");
}

function paintPlaster(g, w, h) {
  facade(g, w, h, "#f6e6c8", "#eadcc4", "#8aa3a0");
}

function paintStone(g, w, h) {
  facade(g, w, h, "#e5e1d8", "#d9d4ca", "#849ea4");
}

function paintSandstone(g, w, h) {
  facade(g, w, h, "#f0d3ae", "#e6d2bc", "#8a9aa4");
}

function paintTemple(g, w, h) {
  g.fillStyle = "#f4e7c8";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#8d2e2a";
  g.fillRect(0, 0, w * 0.12, h);
  g.fillRect(w * 0.88, 0, w * 0.12, h);
  g.fillStyle = "#f7f1df";
  g.fillRect(w * 0.28, h * 0.16, w * 0.44, h * 0.62);
  g.strokeStyle = "#8d2e2a";
  g.lineWidth = 4;
  for (let x = w * 0.32; x < w * 0.7; x += 12) {
    g.beginPath();
    g.moveTo(x, h * 0.18);
    g.lineTo(x, h * 0.74);
    g.stroke();
  }
  for(const [i,color] of ["#173e40","#46947e","#f5c16f","#b43926","#2e796e"].entries()){
    g.fillStyle=color; g.fillRect(0,i*8,w,8);
  }
  g.fillStyle = "#6e342c";
  g.fillRect(0, h * 0.9, w, h * 0.1);
}

function paintMetal(g, w, h) {
  facade(g, w, h, "#d7e0e6", "#cdd8de", "#8aa4b0");
}

function paintDoor(g,w,h) {
  g.fillStyle="#193b46";
  g.fillRect(0,0,w,h);
  const glass=g.createLinearGradient(0,0,0,h);
  glass.addColorStop(0,"#88cbd0");
  glass.addColorStop(.52,"#206177");
  glass.addColorStop(1,"#153f50");
  for(const x of [10,134]) {
    g.fillStyle=glass;
    g.fillRect(x,9,112,41);
    g.fillRect(x,59,112,179);
    g.fillStyle="#cee0db";
    g.fillRect(x,59,4,178);
  }
  g.fillStyle="#ffd495";
  for(const x of [105,143]) g.fillRect(x,128,8,46);
}

function paintCornice(g, w, h) {
  g.fillStyle = "#e7dccb";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#c9b79f";
  g.fillRect(0, 0, w, Math.max(8, h * 0.14));
}

function paintBase(g, w, h) {
  g.fillStyle = "#bcb3a5";
  g.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=64) {
    for(let x=(y/64%2)*64-128;x<w;x+=128) {
      g.fillStyle = (x+y*3)%256 ? "#bcb6ab" : "#b6afa6";
      g.fillRect(x,y,127,63);
      g.fillStyle = "#72665644";
      g.fillRect(x,y,128,2);
      g.fillRect(x,y,2,64);
    }
  }
}

function paintCanopy(g, w, h) {
  g.fillStyle = "#e7d3b4";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#506271";
  g.fillRect(0, h * 0.62, w, h * 0.38);
}

function facade(g, w, h, wall, band, glass) {
  if (wall !== "rgba(0,0,0,0)") {
    g.fillStyle = wall;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = band;
  g.fillRect(0, h * 0.82, w, h * 0.18);
  const x = w * 0.2;
  const y = h * 0.18;
  const ww = w * 0.6;
  const wh = h * 0.44;
  g.fillStyle = "#d4dee6";
  g.fillRect(x - 3, y - 3, ww + 6, wh + 6);
  g.fillStyle = glass;
  g.fillRect(x, y, ww, wh);
  g.fillStyle = "#d4dee6";
  g.fillRect(x + ww / 2 - 1.5, y, 3, wh);
  g.fillRect(x, y + wh * 0.5 - 1.5, ww, 3);
}

function paintTile(g, w, h) {
  paintMembrane(g,w,h,"#5a6770");
}

function paintTempleRoof(g, w, h) {
  g.fillStyle = "#354656";
  g.fillRect(0, 0, w, h);
  for(let x=0;x<w;x+=16) {
    g.fillStyle="#182b39"; g.fillRect(x,0,5,h);
    g.fillStyle="#81929d"; g.fillRect(x+5,0,3,h);
  }
}

function paintMembrane(g, w, h, base) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#403d3930";
  for(let i=0;i<w;i+=64) g.fillRect(i,0,2,h);
  g.fillRect(0,0,w,2);
}

function paintFlatRoof(g, w, h) {
  paintMembrane(g, w, h, "#d5cdc0");
}

function paintRoofSand(g, w, h) {
  paintMembrane(g, w, h, "#cfc0a4");
}

function paintRoofWarm(g, w, h) {
  paintMembrane(g, w, h, "#c49278");
}

function paintRoofCool(g, w, h) {
  paintMembrane(g, w, h, "#c5ced4");
}

function paintRoofClay(g, w, h) {
  paintMembrane(g, w, h, "#b88770");
}

function paintGarden(g, w, h) {
  g.fillStyle = "#8aaf86";
  g.fillRect(0, 0, w, h);
}

function paintMetalRoof(g, w, h) {
  paintMembrane(g,w,h,"#9fb7bf");
  g.fillStyle="#e6f5f5";
  for(let i=0;i<w;i+=32) g.fillRect(i,0,4,h);
}

function paintPlinth(g, w, h) {
  g.fillStyle = "#c9c2b6";
  g.fillRect(0, 0, w, h);
  for (let r = 0; r < 6; r += 1) {
    const offset = (r % 2) * 24;
    for (let x = -20; x < w; x += 48) {
      g.fillStyle = r % 2 ? "#b7b1a6" : "#d5cfc3";
      g.fillRect(x + offset, r * (h / 6), 44, h / 6 - 3);
    }
  }
}

function punched(g, x, y, w, h) {
  g.fillStyle = "#f7f3ec";
  g.fillRect(x - 4, y - 4, w + 8, h + 8);
  g.fillStyle = "#9fc6d4";
  g.fillRect(x, y, w, h);
  g.fillStyle = "#f7f3ec";
  g.fillRect(x + w / 2 - 2, y, 4, h);
  g.fillRect(x, y + h * 0.48, w, 3);
}

function bandWindow(g, x, y, w, h, glass) {
  g.fillStyle = "#f7f3ec";
  g.fillRect(x - 3, y - 3, w + 6, h + 6);
  g.fillStyle = glass;
  g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(255,255,255,0.8)";
  for (let i = 1; i < 4; i += 1) g.fillRect(x + (w * i) / 4, y, 3, h);
}

function archedWindow(g, x, y, w, h, glass, frame) {
  g.fillStyle = frame;
  g.beginPath();
  g.moveTo(x - 4, y + h + 4);
  g.lineTo(x - 4, y + w / 2);
  g.arc(x + w / 2, y + w / 2, w / 2 + 4, Math.PI, 0);
  g.lineTo(x + w + 4, y + h + 4);
  g.closePath();
  g.fill();
  g.fillStyle = glass;
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + w / 2);
  g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  g.lineTo(x + w, y + h);
  g.closePath();
  g.fill();
  g.fillStyle = frame;
  g.fillRect(x + w / 2 - 2, y + w / 2, 4, h - w / 2);
}

