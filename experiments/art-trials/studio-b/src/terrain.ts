import * as THREE from 'three';
import { FIXTURE, distToRiver, heightAt, riverCenterXAtZ } from '../../fixture/fixture';
import { Polygon, allBuildingGeometries, bridgeDeckRect, carriagewayPolygon, footwayPolygons, publicGreenPaths, riversideFootpath } from '../../fixture/geometry';
import { TextureLibrary } from './textures';
import { MaterialPalette } from './materials';

export interface TerrainRig {
  group: THREE.Group; waterMaterial: THREE.ShaderMaterial;
  setTime(elapsed: number, nightFactor: number, sunDir: THREE.Vector3, fogColor: THREE.Color): void;
  setR05State(state: string): void; dispose(): void;
}

const shapeXZ = (poly: Polygon) => {
  const s = new THREE.Shape();
  poly.forEach((p, i) => (i === 0 ? s.moveTo(p[0], -p[1]) : s.lineTo(p[0], -p[1])));
  s.closePath(); return s;
};
const worldUVs = (geo: THREE.BufferGeometry, scale: number) => {
  const p = geo.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / scale; uv[i * 2 + 1] = p.getZ(i) / scale; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
};
const flatPoly = (poly: Polygon, y: number, depth: number, mat: THREE.Material, uvS: number) => {
  const s = shapeXZ(poly);
  const g = depth > 0 ? new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }) : new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2); g.translate(0, y - (depth > 0 ? depth : 0), 0); g.computeVertexNormals(); worldUVs(g, uvS);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = depth > 0; return m;
};
const kerbMesh = (poly: Polygon, yTop: number, h: number, mat: THREE.Material) => {
  const g = new THREE.ExtrudeGeometry(shapeXZ(poly), { depth: h, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.02, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, yTop - h, 0); worldUVs(g, 8);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
};
const rectStrip = (x0: number, x1: number, z0: number, z1: number, y: number, mat: THREE.Material, uvS = 5, th = 0.04) => {
  const g = new THREE.BoxGeometry(Math.max(0.1, x1 - x0), th, Math.max(0.1, z1 - z0));
  const m = new THREE.Mesh(g, mat); m.position.set((x0 + x1) / 2, y - th * 0.5, (z0 + z1) / 2); worldUVs(g, uvS); m.receiveShadow = true; return m;
};
function ribbon(pts: [number, number][], hw: number, yOff: number, mat: THREE.Material): THREE.Mesh {
  const pos: number[] = [], uvs: number[] = [], idx: number[] = []; let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], pr = pts[Math.max(0, i - 1)], nx = pts[Math.min(pts.length - 1, i + 1)];
    const tx = nx[0] - pr[0], tz = nx[1] - pr[1], l = Math.hypot(tx, tz) || 1, qx = -tz / l, qz = tx / l;
    if (i > 0) acc += Math.hypot(p[0] - pr[0], p[1] - pr[1]);
    const lx = p[0] + qx * hw, lz = p[1] + qz * hw, rx = p[0] - qx * hw, rz = p[1] - qz * hw;
    pos.push(lx, heightAt(lx, lz) + yOff, lz, rx, heightAt(rx, rz) + yOff, rz);
    uvs.push(0, acc / 4, 1, acc / 4);
    if (i < pts.length - 1) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

function buildBridge(pal: MaterialPalette, group: THREE.Group): void {
  const b = FIXTURE.roads.bridge, hw = b.deckWidth / 2, yD = b.deckElevation, footY = -1.9, centers = [116, 130], spY = -0.35;
  const ws = new THREE.Shape();
  ws.moveTo(b.minX, footY); ws.lineTo(b.minX, yD + 0.08); ws.lineTo(b.maxX, yD + 0.08); ws.lineTo(b.maxX, footY);
  for (let i = centers.length - 1; i >= 0; i--) {
    const ac = centers[i]; ws.lineTo(ac + 4.65, footY); ws.lineTo(ac + 4.65, spY);
    ws.absarc(ac, spY - 2.35, 5.2, 0.45, Math.PI - 0.45, false); ws.lineTo(ac - 4.65, footY);
  }
  ws.closePath();
  const bg = new THREE.ExtrudeGeometry(ws, { depth: b.deckWidth, bevelEnabled: false, curveSegments: 20 });
  bg.translate(0, 0, b.centerZ - hw);
  const p = bg.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 7; uv[i * 2 + 1] = p.getY(i) / 5; }
  bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const bm = new THREE.Mesh(bg, pal.stoneMill); bm.castShadow = bm.receiveShadow = true; group.add(bm);

  const sofMat = new THREE.MeshStandardMaterial({ color: 0x3b3832, roughness: 0.96, side: THREE.DoubleSide });
  for (const ac of centers) {
    const vg = new THREE.CylinderGeometry(5.16, 5.16, b.deckWidth - 0.14, 20, 1, true, 0.45, Math.PI - 0.9);
    vg.rotateX(Math.PI / 2); vg.rotateZ(Math.PI / 2);
    const vm = new THREE.Mesh(vg, sofMat); vm.position.set(ac, spY - 2.35, b.centerZ); group.add(vm);
    for (const side of [-1, 1]) for (let k = 0; k <= 12; k++) {
      const ang = 0.48 + (k / 12) * (Math.PI - 0.96), vy = spY - 2.35 + Math.sin(ang) * 5.26; if (vy > yD - 0.12) continue;
      const isK = k === 6, st = new THREE.Mesh(new THREE.BoxGeometry(isK ? 0.68 : 0.56, isK ? 0.72 : 0.56, 0.22), isK ? pal.stoneSill : pal.stoneFoundation);
      st.position.set(ac + Math.cos(ang) * 5.26, vy, b.centerZ + side * (hw + 0.04)); st.rotation.z = ang - Math.PI / 2; st.castShadow = st.receiveShadow = true; group.add(st);
    }
  }
  const starGeo = new THREE.CylinderGeometry(1.15, 1.35, 3.6, 3);
  for (const side of [-1, 1]) {
    const st = new THREE.Mesh(starGeo, pal.stoneMill); st.position.set(b.pier[0], -0.2, b.centerZ + side * (hw + 0.55));
    st.rotation.y = side > 0 ? Math.PI : 0; st.scale.set(1.15, 1, 0.95); st.castShadow = st.receiveShadow = true;
    const cp = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.78, 3), pal.stoneSill); cp.position.set(b.pier[0], 1.98, b.centerZ + side * (hw + 0.55));
    cp.rotation.y = side > 0 ? Math.PI : 0; cp.scale.set(1.15, 1, 0.95); cp.castShadow = true; group.add(st, cp);
  }
  const len = b.maxX - b.minX, mx = (b.minX + b.maxX) / 2;
  for (const side of [-1, 1]) {
    const pz = b.centerZ + side * (hw - b.parapetWidth / 2);
    const sc = new THREE.Mesh(new THREE.BoxGeometry(len + 0.6, 0.24, 0.66), pal.stoneSill); sc.position.set(mx, yD + 0.05, b.centerZ + side * (hw + 0.06));
    const pa = new THREE.Mesh(new THREE.BoxGeometry(len, b.parapetHeight, b.parapetWidth), pal.stoneMill); pa.position.set(mx, yD + b.parapetHeight / 2, pz);
    const co = new THREE.Mesh(new THREE.BoxGeometry(len + 0.16, 0.14, b.parapetWidth + 0.14), pal.stoneSill); co.position.set(mx, yD + b.parapetHeight + 0.06, pz);
    sc.castShadow = pa.castShadow = co.castShadow = pa.receiveShadow = co.receiveShadow = true; group.add(sc, pa, co);
    for (const ex of [b.minX, b.maxX]) {
      const pi = new THREE.Mesh(new THREE.BoxGeometry(0.95, b.parapetHeight + 0.28, 0.85), pal.stoneMill); pi.position.set(ex, yD + (b.parapetHeight + 0.14) / 2, pz);
      const pc = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 1.02), pal.stoneSill); pc.position.set(ex, yD + b.parapetHeight + 0.3, pz);
      pi.castShadow = pc.castShadow = pi.receiveShadow = true; group.add(pi, pc);
    }
  }
}

export function buildTerrainAndRoads(tex: TextureLibrary, pal: MaterialPalette): TerrainRig {
  const group = new THREE.Group(); group.name = 'terrain_and_roads';
  const { bounds, valleyElevation: vY, river } = FIXTURE.terrain;
  const W = bounds.maxX - bounds.minX, D = bounds.maxZ - bounds.minZ, cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2;

  const tGeo = new THREE.PlaneGeometry(W, D, 128, 108); tGeo.rotateX(-Math.PI / 2); tGeo.translate(cx, 0, cz);
  const pos = tGeo.attributes.position as THREE.BufferAttribute, uv = tGeo.attributes.uv as THREE.BufferAttribute, cols = new Float32Array(pos.count * 3);
  const col = new THREE.Color(), cM = new THREE.Color('#92a36b'), cH = new THREE.Color('#788a55'), cS = new THREE.Color('#a7b375');
  const cBk = new THREE.Color('#76784e'), cSn = new THREE.Color('#928971'), cRb = new THREE.Color('#4a544a'), cGr = new THREE.Color('#9aad6f'), cGa = new THREE.Color('#8ba064');
  const g01 = FIXTURE.parcels.find((p) => p.id === 'G01')!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z); pos.setY(i, h); uv.setXY(i, x / 22, z / 22);
    const dR = distToRiver(x, z), nP = Math.sin(x * 0.08) * Math.cos(z * 0.09) * 0.5 + Math.sin((x + z) * 0.043) * 0.5;
    if (dR < river.halfWidth - 1.2) col.copy(cRb);
    else if (dR < river.halfWidth + 1.4) col.copy(cRb).lerp(cSn, (dR - (river.halfWidth - 1.2)) / 2.6);
    else if (dR < river.bankOuterRadius) { const t = (dR - (river.halfWidth + 1.4)) / (river.bankOuterRadius - river.halfWidth - 1.4); col.copy(cSn).lerp(cBk, Math.min(1, t * 1.4)).lerp(cM, t * t); }
    else {
      col.copy(cM); if (nP > 0.2) col.lerp(cS, (nP - 0.2) * 0.48); if (h > vY + 0.6) col.lerp(cH, Math.min(1, (h - vY) / 9));
      if (x >= g01.minX && x <= g01.maxX && z >= g01.minZ && z <= g01.maxZ) col.lerp(cGr, 0.55);
      else if (FIXTURE.parcels.some((p) => p.use === 'res' && x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ)) col.lerp(cGa, 0.3);
    }
    cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); tGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.meadowFelt.color, bumpMap: tex.meadowFelt.bump, bumpScale: 0.06, roughness: 0.96 });
  const tMesh = new THREE.Mesh(tGeo, terrainMat); tMesh.receiveShadow = true; group.add(tMesh);

  const r05 = FIXTURE.parcels.find((p) => p.id === 'R05')!;
  const r05OvMat = new THREE.MeshStandardMaterial({ color: 0x7b6041, map: tex.gravel.color, roughness: 0.98, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -1 });
  const r05Ov = new THREE.Mesh(new THREE.PlaneGeometry(r05.maxX - r05.minX - 0.4, r05.maxZ - r05.minZ - 0.4), r05OvMat);
  r05Ov.rotation.x = -Math.PI / 2; r05Ov.position.set((r05.minX + r05.maxX) / 2, vY + 0.015, (r05.minZ + r05.maxZ) / 2); r05Ov.receiveShadow = true; group.add(r05Ov);

  const botY = -8.5, strataMat = new THREE.MeshStandardMaterial({ map: tex.strata.color, bumpMap: tex.strata.bump, bumpScale: 0.16, roughness: 0.96, side: THREE.DoubleSide });
  const skirt = (n: number, fn: (t: number) => [number, number]) => {
    const v: number[] = [], u: number[] = [], ix: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, [sx, sz] = fn(t); v.push(sx, heightAt(sx, sz), sz, sx, botY, sz); u.push(t * 5, 0, t * 5, 1);
      if (i < n) { const b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, strataMat); m.receiveShadow = true; return m;
  };
  group.add(skirt(64, (t) => [bounds.minX + W * t, bounds.maxZ]), skirt(64, (t) => [bounds.maxX - W * t, bounds.minZ]), skirt(48, (t) => [bounds.maxX, bounds.maxZ - D * t]), skirt(48, (t) => [bounds.minX, bounds.minZ + D * t]));

  const walnutMat = new THREE.MeshStandardMaterial({ map: tex.walnut.color, bumpMap: tex.walnut.bump, bumpScale: 0.05, roughness: 0.4, metalness: 0.08 });
  const pH = 4.6, lip = 3.2, pY = botY - pH * 0.5 + 0.1;
  for (const [rx, ry, rz, rw, rd] of [[cx, pY, bounds.maxZ + lip / 2, W + lip * 2, lip], [cx, pY, bounds.minZ - lip / 2, W + lip * 2, lip], [bounds.maxX + lip / 2, pY, cz, lip, D], [bounds.minX - lip / 2, pY, cz, lip, D]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, pH, rd), walnutMat); r.position.set(rx, ry, rz); r.castShadow = r.receiveShadow = true; group.add(r);
  }
  const brass = new THREE.MeshStandardMaterial({ color: 0xc29e56, roughness: 0.34, metalness: 0.8 });
  const tS = new THREE.Mesh(new THREE.BoxGeometry(W + lip * 2 + 0.15, 0.26, 0.2), brass); tS.position.set(cx, botY + 0.05, bounds.maxZ + lip + 0.04);
  const tE = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, D + lip * 2 + 0.15), brass); tE.position.set(bounds.maxX + lip + 0.04, botY + 0.05, cz);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.9 }));
  table.rotation.x = -Math.PI / 2; table.position.set(cx, botY - pH - 0.35, cz); table.receiveShadow = true; group.add(tS, tE, table);

  const waterUniforms = { uTime: { value: 0 }, uNight: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.45, 0.8, 0.35) }, uFogColor: { value: new THREE.Color('#384048') } };
  const waterMaterial = new THREE.ShaderMaterial({
    uniforms: waterUniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vWorld; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uNight; uniform vec3 uSunDir; varying vec3 vWorld;
      float wv(vec2 p, float t) { return sin(p.y*0.62 - t*1.1 + sin(p.x*0.42)*1.2)*0.45 + sin(p.y*1.45 - t*1.8 + p.x*0.85)*0.22; }
      void main() {
        float cx = 123.0 + sin(vWorld.z*0.042 + 0.3)*2.0 - 1.2*sin((vWorld.z - 60.0)*0.06);
        float d = abs(vWorld.x - cx), bt = smoothstep(2.0, 7.6, d);
        vec3 baseCol = mix(mix(vec3(0.16,0.36,0.40), vec3(0.06,0.13,0.22), uNight), mix(vec3(0.35,0.53,0.50), vec3(0.11,0.20,0.28), uNight), bt);
        float w0 = wv(vWorld.xz, uTime);
        vec3 n = normalize(vec3(-(wv(vWorld.xz+vec2(0.16,0.0),uTime)-w0)*0.55, 1.0, -(wv(vWorld.xz+vec2(0.0,0.16),uTime)-w0)*0.55));
        vec3 vd = normalize(cameraPosition - vWorld);
        float fr = pow(1.0 - max(dot(n, vd), 0.0), 2.8);
        vec3 col = mix(baseCol, mix(vec3(0.70,0.80,0.84), vec3(0.19,0.28,0.42), uNight), fr*0.46 + 0.08);
        float spec = pow(max(dot(n, normalize(normalize(uSunDir)+vd)), 0.0), 58.0) * (1.0 - 0.5*uNight);
        col += vec3(1.0,0.95,0.84) * spec * 0.72;
        float bFoam = smoothstep(6.1, 7.1, d) * (0.3 + 0.24*sin(vWorld.z*1.1 - uTime*1.6 + w0*3.0));
        float mwD = length(vec2((vWorld.x - 115.2)*1.05, (vWorld.z - 34.4)*0.45));
        float wFoam = (1.0 - smoothstep(0.6, 3.8, mwD)) * (0.72 + 0.28*sin(vWorld.z*3.6 - uTime*6.2));
        col *= (1.0 - exp(-pow((vWorld.z - 60.0)/5.2, 2.0))*0.18);
        col += vec3(1.0,0.72,0.34) * uNight * exp(-pow((vWorld.z - 60.0)/8.0, 2.0)) * 0.28 * (0.65 + 0.35*w0);
        col = mix(col, mix(vec3(0.92,0.94,0.92), vec3(0.50,0.58,0.66), uNight), clamp(bFoam + wFoam*0.92, 0.0, 0.92));
        gl_FragColor = vec4(col, mix(0.88, 0.72, bt));
      }
    `,
  });
  const wGeo = new THREE.PlaneGeometry(34, D + 0.1, 20, 96); wGeo.rotateX(-Math.PI / 2); wGeo.translate(123, river.waterY, cz);
  const wMesh = new THREE.Mesh(wGeo, waterMaterial); wMesh.renderOrder = 1; group.add(wMesh);
  const wEdgeMat = new THREE.MeshStandardMaterial({ color: 0x355c61, roughness: 0.24, transparent: true, opacity: 0.74 });
  for (const ez of [bounds.minZ, bounds.maxZ]) {
    const ec = new THREE.Mesh(new THREE.BoxGeometry(river.halfWidth * 2.05, 1.8, 0.18), wEdgeMat);
    ec.position.set(riverCenterXAtZ(ez), river.waterY - 0.9, ez); group.add(ec);
  }

  const roadMat = new THREE.MeshStandardMaterial({ color: 0x928c80, map: tex.roadMacadam.color, bumpMap: tex.roadMacadam.bump, bumpScale: 0.05, roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -1 });
  const fwMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b5, map: tex.flagstone.color, bumpMap: tex.flagstone.bump, bumpScale: 0.045, roughness: 0.88 });
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xa69e90, roughness: 0.9 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0xcebda1, map: tex.gravel.color, bumpMap: tex.gravel.bump, bumpScale: 0.055, roughness: 0.95 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xa39a88, roughness: 0.92 });

  group.add(flatPoly(carriagewayPolygon(), vY + 0.05, 0.05, roadMat, 14));
  for (const fw of footwayPolygons()) {
    group.add(kerbMesh(fw.polygon, vY + 0.135, 0.12, kerbMat));
    group.add(flatPoly(fw.polygon, vY + 0.155, 0, fwMat, 9));
  }
  for (const drv of FIXTURE.roads.driveways) group.add(rectStrip(drv.rect.minX, drv.rect.maxX, drv.rect.minZ, drv.rect.maxZ, vY + 0.075, gravelMat, 6, 0.05));
  for (const bg of allBuildingGeometries()) {
    if (bg.id === 'M01') continue;
    const fp = bg.frontPath;
    group.add(rectStrip(fp.minX - 0.12, fp.maxX + 0.12, fp.minZ - 0.12, fp.maxZ + 0.12, vY + 0.06, edgeMat, 4, 0.04));
    group.add(rectStrip(fp.minX, fp.maxX, fp.minZ, fp.maxZ, vY + 0.085, gravelMat, 3.5, 0.04));
  }
  for (const gp of publicGreenPaths()) group.add(ribbon(gp, 0.72, 0.04, gravelMat));
  group.add(ribbon(riversideFootpath(), 0.7, 0.05, gravelMat));

  buildBridge(pal, group);
  const bd = bridgeDeckRect(), mc = FIXTURE.roads.main.centerCoord;
  group.add(rectStrip(bd.minX, bd.maxX, mc - 3.25, mc + 3.25, vY + 0.055, roadMat, 14, 0.04));
  for (const side of [-1, 1]) group.add(rectStrip(bd.minX, bd.maxX, Math.min(mc + side * 3.25, mc + side * 3.72), Math.max(mc + side * 3.25, mc + side * 3.72), vY + 0.08, fwMat, 6, 0.05));

  return {
    group, waterMaterial,
    setTime(el, nf, sunDir, fogColor) { waterUniforms.uTime.value = el; waterUniforms.uNight.value = nf; waterUniforms.uSunDir.value.copy(sunDir); waterUniforms.uFogColor.value.copy(fogColor); },
    setR05State(state) {
      if (state === 'new') { r05OvMat.color.setHex(0x886c4b); r05OvMat.opacity = 0.78; }
      else if (state === 'vacant') { r05OvMat.color.setHex(0x5d6140); r05OvMat.opacity = 0.32; }
      else r05OvMat.opacity = 0;
    },
    dispose() { group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); },
  };
}
