import * as THREE from 'three';
import { FIXTURE, Vec2, distToRiver, heightAt, riverCenterline } from '../../fixture/fixture';
import {
  bridgeDeckRect,
  carriagewayPolygon,
  footwayPolygons,
  publicGreenPaths,
  riversideFootpath,
} from '../../fixture/geometry';
import { StudioTextures, pbrRepeat } from './textures';

export const ROAD_TOP_Y = 2.55;
export const FOOTWAY_TOP_Y = 2.67;

export interface TerrainRig {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  foamMeshes: THREE.Mesh[];
  updateWater: (simTime: number, nightFactor: number) => void;
}

function makeShape(poly: Vec2[]): THREE.Shape {
  const s = new THREE.Shape();
  poly.forEach(([wx, wz], i) => (i === 0 ? s.moveTo(wx, -wz) : s.lineTo(wx, -wz)));
  s.closePath();
  return s;
}

function extrudeWorld(poly: Vec2[], y0: number, y1: number, mat: THREE.Material, uvScale = 0.25): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(makeShape(poly), { depth: Math.max(0.01, y1 - y0), bevelEnabled: false, curveSegments: 1 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, Math.abs(nrm.getY(i)) > 0.5 ? pos.getX(i) * uvScale : (pos.getX(i) + pos.getZ(i)) * uvScale, Math.abs(nrm.getY(i)) > 0.5 ? pos.getZ(i) * uvScale : pos.getY(i) * uvScale);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

function ribbonPath(pts: Vec2[], width: number, yTop: number, mat: THREE.Material): THREE.Mesh {
  const hw = width / 2, verts: number[] = [], uvs: number[] = [], idx: number[] = [];
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
    if (i > 0) acc += Math.hypot(pts[i][0] - p0[0], pts[i][1] - p0[1]);
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
    const nx = -(p1[1] - p0[1]) / len, nz = (p1[0] - p0[0]) / len;
    verts.push(pts[i][0] + nx * hw, yTop, pts[i][1] + nz * hw, pts[i][0] - nx * hw, yTop, pts[i][1] - nz * hw);
    uvs.push(acc * 0.28, 0, acc * 0.28, width * 0.28);
    if (i > 0) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

function buildTerrainMesh(tex: StudioTextures, tileN: number): THREE.Mesh {
  const b = FIXTURE.terrain.bounds;
  const minX = tileN > 1 ? -60 : b.minX - 60, maxX = tileN > 1 ? 120 * tileN + 100 : b.maxX + 60;
  const minZ = tileN > 1 ? -60 : b.minZ - 60, maxZ = tileN > 1 ? 120 * tileN + 100 : b.maxZ + 60;
  const w = maxX - minX, d = maxZ - minZ;
  const geo = new THREE.PlaneGeometry(w, d, tileN > 1 ? 160 : 180, tileN > 1 ? 160 : 150);
  geo.rotateX(-Math.PI / 2);
  geo.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  const pos = geo.attributes.position, uv = geo.attributes.uv, colors = new Float32Array(pos.count * 3);
  const cVal = new THREE.Color('#c6d69e'), cHill = new THREE.Color('#aec284'), cWet = new THREE.Color('#80826a'), cBed = new THREE.Color('#3a707c'), cPeb = new THREE.Color('#aba48a'), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    let h = tileN > 1 ? FIXTURE.terrain.valleyElevation : heightAt(x, z);
    if (tileN === 1) {
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) {
        h = heightAt(Math.max(b.minX, Math.min(b.maxX, x)), Math.max(b.minZ, Math.min(b.maxZ, z)));
      }
      const dR = distToRiver(x, z);
      if (dR < FIXTURE.terrain.river.halfWidth) {
        const k = dR / FIXTURE.terrain.river.halfWidth;
        tmp.copy(cBed).lerp(cWet, k * k);
      } else if (dR < FIXTURE.terrain.river.bankOuterRadius) {
        const k = (dR - FIXTURE.terrain.river.halfWidth) / (FIXTURE.terrain.river.bankOuterRadius - FIXTURE.terrain.river.halfWidth);
        tmp.copy(cWet).lerp(cPeb, Math.min(1, k * 1.35)).lerp(cVal, Math.max(0, (k - 0.35) / 0.65));
      } else {
        tmp.copy(cVal).lerp(cHill, Math.min(1, Math.max(0, (h - FIXTURE.terrain.valleyElevation) / 14)));
        const n = Math.sin(x * 0.045) * Math.cos(z * 0.052) * 0.035;
        tmp.offsetHSL(n * 0.12, n * 0.25, n * 0.55);
      }
    } else tmp.copy(cVal);
    pos.setY(i, h);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    uv.setXY(i, x * 0.048, z * 0.048);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex.meadow.map, bumpMap: tex.meadow.bumpMap, bumpScale: 0.09, vertexColors: true, roughness: 0.94 }));
  mesh.receiveShadow = true;
  return mesh;
}

function buildWater(tex: StudioTextures): { water: THREE.Mesh; foamMeshes: THREE.Mesh[] } {
  const line = riverCenterline(), hw = FIXTURE.terrain.river.halfWidth + 2.8;
  const verts: number[] = [], uvs: number[] = [], idx: number[] = [];
  let acc = 0;
  for (let i = 0; i < line.length; i++) {
    const p0 = line[Math.max(0, i - 1)], p1 = line[Math.min(line.length - 1, i + 1)];
    if (i > 0) acc += Math.hypot(line[i][0] - p0[0], line[i][1] - p0[1]);
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
    const nx = -(p1[1] - p0[1]) / len, nz = (p1[0] - p0[0]) / len;
    // Extend start/end smoothly beyond hills; CCW upward (+y) winding
    const ez = i === 0 ? -60 : i === line.length - 1 ? 60 : 0;
    verts.push(line[i][0] + nx * hw, 0.08, line[i][1] + nz * hw + ez, line[i][0] - nx * hw, 0.08, line[i][1] - nz * hw + ez);
    uvs.push(0, acc * 0.045, 1, acc * 0.045);
    if (i > 0) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const wBump = tex.waterBump.clone();
  wBump.wrapS = THREE.RepeatWrapping; wBump.wrapT = THREE.RepeatWrapping;
  wBump.repeat.set(1.5, 6); wBump.needsUpdate = true;

  const water = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: '#1f6478', roughness: 0.34, metalness: 0.08, bumpMap: wBump, bumpScale: 0.055,
    transparent: true, opacity: 0.88,
  }));
  water.receiveShadow = true;

  const foamMeshes: THREE.Mesh[] = [];
  const fMat = new THREE.MeshBasicMaterial({ map: tex.smokePuff, color: '#f2fbff', transparent: true, opacity: 0.72, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.2 + (i % 3) * 1.1, 4.4 + i * 0.8), fMat.clone());
    p.rotation.x = -Math.PI / 2;
    p.position.set(116.0 + (i % 2) * 0.7, 0.12 + i * 0.004, 31.8 + i * 1.4);
    p.userData = { phase: i * 1.1, baseZ: 31.8 + i * 1.2 };
    foamMeshes.push(p);
  }
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.5 + i * 0.6, 3.2 + i * 0.8), fMat.clone());
    p.rotation.x = -Math.PI / 2;
    p.position.set(123, 0.125, 57.5 - i * 1.5);
    p.userData = { phase: i * 1.9 + 0.4, baseZ: 57.5 - i * 1.5 };
    foamMeshes.push(p);
  }
  return { water, foamMeshes };
}

function buildBridge(tex: StudioTextures): THREE.Group {
  const g = new THREE.Group(), br = FIXTURE.roads.bridge, r = bridgeDeckRect();
  const len = r.maxX - r.minX, w = r.maxZ - r.minZ, deckY = ROAD_TOP_Y;
  const stoneMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.ashlar, 1, 1), color: '#e6ded0', roughness: 0.9, bumpScale: 0.14 });
  const copeMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.ashlar, 2, 0.5), color: '#f0e9db', roughness: 0.84, bumpScale: 0.08 });
  const roadMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.macadam, 1, 1), color: '#e6e2da', roughness: 0.92, bumpScale: 0.06 });

  const s = new THREE.Shape();
  s.moveTo(r.minX, -1.8); s.lineTo(r.minX, deckY - 0.02); s.lineTo(r.maxX, deckY - 0.02); s.lineTo(r.maxX, -1.8);
  s.lineTo(135.3, -1.8); s.lineTo(135.3, -0.5);
  for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; s.lineTo(130 + Math.cos(a) * 5.3, -0.5 + Math.sin(a) * 2.45); }
  s.lineTo(124.7, -1.8); s.lineTo(121.3, -1.8); s.lineTo(121.3, -0.5);
  for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; s.lineTo(116 + Math.cos(a) * 5.3, -0.5 + Math.sin(a) * 2.45); }
  s.lineTo(110.7, -1.8); s.closePath();

  const bGeo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  bGeo.translate(0, 0, r.minZ);
  const pos = bGeo.attributes.position, uv = bGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.24, pos.getY(i) * 0.24 + pos.getZ(i) * 0.12);
  bGeo.computeVertexNormals();
  const body = new THREE.Mesh(bGeo, stoneMat); body.castShadow = true; body.receiveShadow = true; g.add(body);

  const vousMat = new THREE.MeshStandardMaterial({ color: '#ede6d6', roughness: 0.8 });
  for (const ax of [116, 130]) for (const fz of [r.minZ - 0.08, r.maxZ + 0.08]) {
    for (let i = 0; i < 13; i++) {
      const a = ((i + 0.5) / 13) * Math.PI;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.22), vousMat);
      st.position.set(ax + Math.cos(a) * 5.45, -0.5 + Math.sin(a) * 2.6, fz);
      st.rotation.z = Math.atan2(2.6 * Math.cos(a), -5.45 * Math.sin(a));
      st.castShadow = true; g.add(st);
    }
  }
  const cwS = new THREE.Shape(); cwS.moveTo(-1.4, 0); cwS.lineTo(1.4, 0); cwS.lineTo(0, 1.85); cwS.closePath();
  for (const side of [-1, 1]) {
    const cwGeo = new THREE.ExtrudeGeometry(cwS, { depth: 3.1, bevelEnabled: false });
    cwGeo.rotateX(-Math.PI / 2); if (side === -1) cwGeo.rotateY(Math.PI);
    const cw = new THREE.Mesh(cwGeo, stoneMat);
    cw.position.set(br.pier[0], -1.8, side === 1 ? r.maxZ - 0.05 : r.minZ + 0.05);
    cw.castShadow = true; g.add(cw);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.72, 4), copeMat);
    cap.rotation.y = Math.PI / 4; cap.position.set(br.pier[0], 1.65, side === 1 ? r.maxZ + 0.6 : r.minZ - 0.6); g.add(cap);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.14, w - br.parapetWidth * 2), roadMat);
  deck.position.set((r.minX + r.maxX) / 2, deckY - 0.05, br.centerZ); deck.receiveShadow = true; g.add(deck);

  for (const sz of [r.minZ + br.parapetWidth / 2, r.maxZ - br.parapetWidth / 2]) {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(len + 0.2, 0.22, 0.56), copeMat);
    sc.position.set((r.minX + r.maxX) / 2, deckY - 0.12, sz + (sz > br.centerZ ? 0.12 : -0.12)); g.add(sc);
    const para = new THREE.Mesh(new THREE.BoxGeometry(len, br.parapetHeight, br.parapetWidth), stoneMat);
    para.position.set((r.minX + r.maxX) / 2, deckY + br.parapetHeight / 2, sz); para.castShadow = true; para.receiveShadow = true; g.add(para);
    const cope = new THREE.Mesh(new THREE.BoxGeometry(len + 0.18, 0.16, br.parapetWidth + 0.16), copeMat);
    cope.position.set((r.minX + r.maxX) / 2, deckY + br.parapetHeight + 0.08, sz); cope.castShadow = true; g.add(cope);
    for (const px of [r.minX + 0.25, br.pier[0], r.maxX - 0.25]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.92, br.parapetHeight + 0.34, 0.88), stoneMat);
      pier.position.set(px, deckY + (br.parapetHeight + 0.34) / 2, sz); pier.castShadow = true; g.add(pier);
      const pcap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 1.02), copeMat);
      pcap.position.set(px, deckY + br.parapetHeight + 0.42, sz); g.add(pcap);
    }
  }
  return g;
}

export function buildTerrainAndRoads(tex: StudioTextures, tileN = 1): TerrainRig {
  const group = new THREE.Group();
  group.add(buildTerrainMesh(tex, tileN));
  const { water, foamMeshes } = buildWater(tex);
  group.add(water, ...foamMeshes);

  const macadamMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.macadam, 1, 1), color: '#e6e2da', roughness: 0.92, bumpScale: 0.06 });
  const gravelMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.gravel, 1, 1), color: '#e2d6bc', roughness: 0.96, bumpScale: 0.09 });
  const footwayMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.flagstone, 1, 1), color: '#ede7d9', roughness: 0.86, bumpScale: 0.08 });
  const kerbMat = new THREE.MeshStandardMaterial({ color: '#c4beb2', roughness: 0.86 });

  group.add(extrudeWorld(carriagewayPolygon(), 2.42, ROAD_TOP_Y, macadamMat, 0.22));
  group.add(extrudeWorld([[57.5, 4], [62.5, 4], [62.5, 48.5], [57.5, 48.5]], 2.48, ROAD_TOP_Y + 0.012, gravelMat, 0.34));
  group.add(extrudeWorld([[57.5, 71.5], [62.5, 71.5], [62.5, 116], [57.5, 116]], 2.48, ROAD_TOP_Y + 0.012, gravelMat, 0.34));

  const rutMat = new THREE.MeshBasicMaterial({ color: '#42403a', transparent: true, opacity: 0.14, depthWrite: false });
  for (const rz of [58.9, 61.1]) {
    const rut = new THREE.Mesh(new THREE.PlaneGeometry(240, 0.52), rutMat);
    rut.rotation.x = -Math.PI / 2; rut.position.set(80, ROAD_TOP_Y + 0.008, rz); group.add(rut);
  }
  for (const kz of [56.6, 63.4]) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(8, 0.12, 0.26), kerbMat);
    k.position.set(104, 2.54, kz); group.add(k);
  }
  for (const fw of footwayPolygons()) {
    const m = extrudeWorld(fw.polygon, 2.46, FOOTWAY_TOP_Y, footwayMat, 0.36);
    m.castShadow = true; group.add(m);
  }
  const postMat = new THREE.MeshStandardMaterial({ color: '#785e43', roughness: 0.9 });
  for (const gx of [57.2, 62.8]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 0.24), postMat);
    p.position.set(gx, 3.175, 3.6); p.castShadow = true; group.add(p);
  }
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.12, 0.1), postMat); r1.position.set(60, 3.55, 3.6); group.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.1, 0.08), postMat); r2.position.set(60, 3.12, 3.6); group.add(r2);

  const cobbleMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.cobble, 1, 1), color: '#dcd2c2', roughness: 0.9, bumpScale: 0.1 });
  for (const d of FIXTURE.roads.driveways) {
    const r = d.rect;
    group.add(extrudeWorld([[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]], 2.48, ROAD_TOP_Y + 0.004, d.id === 'workshop_yard' ? cobbleMat : gravelMat, 0.38));
    const el = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, r.maxZ - r.minZ), kerbMat);
    el.position.set(r.minX, 2.54, (r.minZ + r.maxZ) / 2);
    const er = el.clone(); er.position.x = r.maxX; group.add(el, er);
  }

  const dirtMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.gravel, 1, 1), color: '#e2d7bc', roughness: 0.96 });
  for (const p of publicGreenPaths()) group.add(ribbonPath(p, 1.5, 2.542, dirtMat));
  group.add(ribbonPath(riversideFootpath(), 1.35, 2.538, dirtMat));
  group.add(buildBridge(tex));

  if (tileN > 1) {
    const rb = new THREE.Mesh(new THREE.PlaneGeometry(24, 120 * tileN + 200), water.material as THREE.Material);
    rb.rotation.x = -Math.PI / 2; rb.position.set(123, 0.06, 60 * tileN); group.add(rb);
  }

  const cDay = new THREE.Color('#226d82'), cNight = new THREE.Color('#132d48');
  return {
    group, waterMesh: water, foamMeshes,
    updateWater: (simTime, nightFactor) => {
      const mat = water.material as THREE.MeshStandardMaterial;
      if (mat.bumpMap) { mat.bumpMap.offset.y = -simTime * 0.16; mat.bumpMap.offset.x = Math.sin(simTime * 0.35) * 0.03; }
      mat.color.copy(cDay).lerp(cNight, nightFactor);
      for (const fm of foamMeshes) {
        const ph = fm.userData.phase as number;
        fm.position.z = (fm.userData.baseZ as number) + ((simTime * 0.75 + ph) % 2.4) * 0.85;
        (fm.material as THREE.MeshBasicMaterial).opacity = (0.48 + 0.25 * Math.sin(simTime * 2.5 + ph)) * (1 - nightFactor * 0.48);
      }
    },
  };
}
