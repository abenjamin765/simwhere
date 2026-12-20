import * as THREE from 'three';
import { FIXTURE, LifecycleStateId, ParcelDef, TreeItem, distToRiver, heightAt, mulberry32 } from '../../fixture/fixture';
import { computeBuildingGeometry } from '../../fixture/geometry';
import { MaterialPalette } from './materials';

export interface LandscapeRig {
  group: THREE.Group;
  swayGroups: { obj: THREE.Object3D; phase: number; amp: number }[];
  lanternHalos: THREE.Sprite[];
  setR05State(state: LifecycleStateId): void;
  setNightFactor(nightFactor: number): void;
  update(elapsed: number): void;
  dispose(): void;
}

/** Smooth indexed organic cloud lobe (zero faceted cracks or low-poly triangles!). */
function createSmoothLobe(seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const geo = new THREE.SphereGeometry(1.0, 14, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ox = rng() * 6, oy = rng() * 6, oz = rng() * 6;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = 1 + Math.sin(x * 2.5 + ox) * 0.1 + Math.cos(y * 2.9 + oy) * 0.08 + Math.sin(z * 2.3 + oz) * 0.1;
    pos.setXYZ(i, x * n, y * n * (y < 0 ? 0.66 : 0.88), z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

const FOLIAGE_HEX = {
  oak: [0x4c6834, 0x627e41, 0x7b9651],
  street_lime: [0x58743a, 0x708e48, 0x8aa358],
  fruit: [0x54703a, 0x6c8848, 0x87a056],
  orchard: [0x5a733b, 0x728b4a, 0x8fa35b],
  sapling: [0x6f8e4c, 0x89a65e],
  willow: [0x6b864c, 0x829c5a],
};

/** Multi-layered botanical sprig crown — zero bare rubber spheres or faceted polygons! */
function addSprigShell(
  parent: THREE.Object3D, count: number, radius: number, centerY: number, heightSpan: number,
  geo: THREE.BufferGeometry, mat: THREE.Material, rng: () => number, colors: number[]
) {
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.castShadow = false; // Core volume casts clean dappled shadow; avoids doubling shadow pass draw calls!
  inst.receiveShadow = true;
  const d = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // Full upper dome distribution including top cap so silhouette & tops are 100% feathery leaves
    const phi = Math.acos(1 - 1.55 * rng());
    const th = rng() * Math.PI * 2;
    const layer = i % 3 === 0 ? 0.48 : 0.72 + rng() * 0.34;
    const rad = radius * layer;
    const px = Math.sin(phi) * Math.cos(th) * rad;
    const py = centerY + Math.cos(phi) * heightSpan * (0.78 + rng() * 0.32);
    const pz = Math.sin(phi) * Math.sin(th) * rad;
    d.position.set(px, py, pz);
    // Tilt cards gently toward sky/camera mix so top-down & isometric shots read lush & airy
    d.rotation.set(-0.45 + (rng() - 0.5) * 1.3, rng() * Math.PI * 2, (rng() - 0.5) * 1.2);
    const sc = radius * (0.58 + rng() * 0.3);
    d.scale.set(sc, sc * 0.96, 1);
    d.updateMatrix();
    inst.setMatrixAt(i, d.matrix);
    const topBias = py > centerY + heightSpan * 0.18 ? colors.length - 1 : py < centerY - heightSpan * 0.16 ? 0 : Math.min(colors.length - 1, 1);
    c.setHex(colors[topBias]);
    c.offsetHSL((rng() - 0.5) * 0.025, 0, (rng() - 0.5) * 0.07);
    inst.setColorAt(i, c);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
}

function buildHeroTree(
  item: TreeItem, pal: MaterialPalette, lobes: THREE.BufferGeometry[],
  barkMat: THREE.Material, canopyMat: THREE.Material, sprigGeo: THREE.BufferGeometry, sprigMat: THREE.Material
) {
  const rng = mulberry32(item.seed), g = new THREE.Group();
  g.position.set(item.x, heightAt(item.x, item.z) - 0.08, item.z);
  const trunkH = item.kind === 'sapling' ? item.height * 0.62 : item.height * 0.42;
  const rBot = item.kind === 'oak' ? 0.44 : item.kind === 'sapling' ? 0.065 : item.kind === 'willow' ? 0.34 : 0.24;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 0.54, rBot, trunkH, 8), barkMat);
  trunk.position.y = trunkH / 2; trunk.rotation.set((rng() - 0.5) * 0.12, 0, (rng() - 0.5) * 0.14);
  trunk.castShadow = true; trunk.receiveShadow = true; g.add(trunk);
  if (item.kind === 'sapling') {
    for (const sx of [-0.14, 0.14]) {
      const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.35, 5), pal.oak);
      sk.position.set(sx, 0.65, 0.02); g.add(sk);
    }
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.06), pal.oakDark); tie.position.set(0, 1.05, 0.02); g.add(tie);
  }
  const sway = new THREE.Group(); sway.position.y = trunkH * 0.9; g.add(sway);
  const cols = FOLIAGE_HEX[item.kind];

  if (item.kind === 'willow') {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + rng() * 0.5, d = i === 0 ? 0 : item.crownRadius * 0.32;
      const lb = new THREE.Mesh(lobes[i % lobes.length], canopyMat);
      const sc = i === 0 ? item.crownRadius * 0.42 : item.crownRadius * 0.3;
      lb.scale.set(sc * 1.15, sc * 0.62, sc * 1.1);
      lb.position.set(Math.cos(a) * d, item.height * (i === 0 ? 0.3 : 0.2), Math.sin(a) * d);
      lb.castShadow = true; lb.receiveShadow = true; sway.add(lb);
    }
    addSprigShell(sway, 26, item.crownRadius * 0.85, item.height * 0.28, item.height * 0.19, sprigGeo, sprigMat, rng, cols);
    const fm = new THREE.MeshStandardMaterial({ map: pal.tex.willowFrond, alphaTest: 0.28, side: THREE.DoubleSide, roughness: 0.92 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rng() * 0.3, d = item.crownRadius * (0.56 + rng() * 0.24);
      const h = item.height * (0.48 + rng() * 0.16);
      const rb = new THREE.Mesh(new THREE.PlaneGeometry(1.55, h), fm);
      rb.position.set(Math.cos(a) * d, item.height * 0.12 - h * 0.24, Math.sin(a) * d); rb.rotation.y = -a + Math.PI / 2;
      sway.add(rb);
    }
    return { obj: g, sway };
  }

  const crownH = item.height - trunkH * 0.85;
  if (item.kind !== 'sapling') {
    const bc = item.kind === 'oak' ? 4 : 3;
    for (let b = 0; b < bc; b++) {
      const a = (b / bc) * Math.PI * 2 + rng() * 0.6, len = item.crownRadius * (0.55 + rng() * 0.25);
      const bo = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 0.22, rBot * 0.4, len, 6), barkMat);
      bo.position.set(Math.cos(a) * len * 0.32, crownH * 0.2, Math.sin(a) * len * 0.32);
      bo.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); bo.castShadow = true; sway.add(bo);
    }
  }
  // Compact leaf-stippled shaded core volume (hidden inside lush layered leaf-sprig crown!)
  const lobeCount = item.kind === 'sapling' ? 1 : item.kind === 'oak' ? 4 : 3;
  for (let c = 0; c < lobeCount; c++) {
    const a = c * 2.1 + rng() * 0.6, rad = c === 0 ? 0 : item.crownRadius * 0.3;
    const py = c === 0 ? crownH * 0.42 : crownH * (0.26 + (c / lobeCount) * 0.35);
    const lb = new THREE.Mesh(lobes[c % lobes.length], canopyMat);
    const sc = item.crownRadius * (c === 0 ? 0.4 : 0.31);
    lb.scale.set(sc * 1.08, sc * 0.72, sc * 1.08);
    lb.position.set(Math.cos(a) * rad, py, Math.sin(a) * rad); lb.castShadow = true; lb.receiveShadow = true; sway.add(lb);
  }
  const sprigCount = item.kind === 'sapling' ? 14 : item.kind === 'oak' ? 54 : item.kind === 'street_lime' ? 38 : 28;
  addSprigShell(sway, sprigCount, item.crownRadius * 0.88, crownH * 0.44, crownH * 0.4, sprigGeo, sprigMat, rng, cols);
  return { obj: g, sway };
}

function buildForestZones(group: THREE.Group, lobe: THREE.BufferGeometry, barkMat: THREE.Material, canopyMat: THREE.Material, sprigGeo: THREE.BufferGeometry, sprigMat: THREE.Material) {
  const placed: { x: number; y: number; z: number; h: number; r: number; seed: number; tint: number }[] = [];
  const rHW = FIXTURE.terrain.river.halfWidth, b = FIXTURE.terrain.bounds;
  for (const zone of FIXTURE.terrain.forestZones) {
    const rng = mulberry32(zone.seed), tries = Math.min(96, Math.round((Math.PI * zone.rx * zone.rz / 130) * zone.density));
    for (let i = 0; i < tries; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng());
      const x = zone.cx + Math.cos(a) * zone.rx * d, z = zone.cz + Math.sin(a) * zone.rz * d;
      if (x < b.minX + 3 || x > b.maxX - 3 || z < b.minZ + 3 || z > b.maxZ - 3) continue;
      if (Math.abs(z - 60) < 9.5 || (Math.abs(x - 60) < 7.5 && z > 2 && z < 118)) continue;
      if (distToRiver(x, z) < rHW + 2.8) continue;
      if (FIXTURE.parcels.some((p) => x >= p.minX - 2 && x <= p.maxX + 2 && z >= p.minZ - 2 && z <= p.maxZ + 2)) continue;
      placed.push({ x, y: heightAt(x, z), z, h: 10 + rng() * 6.5, r: 3.1 + rng() * 1.9, seed: Math.floor(rng() * 10000), tint: rng() });
    }
  }
  if (!placed.length) return;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.34, 1, 7), barkMat, placed.length);
  const crowns = new THREE.InstancedMesh(lobe, canopyMat, placed.length * 2);
  const cards = new THREE.InstancedMesh(sprigGeo, sprigMat, placed.length * 10);
  trunks.castShadow = crowns.castShadow = true;
  crowns.receiveShadow = cards.receiveShadow = true;
  const d = new THREE.Object3D(), c = new THREE.Color(), pal = [0x6e854d, 0x829c5a, 0x95ad68, 0x5c7340];
  let ci = 0, si = 0;
  placed.forEach((t, idx) => {
    const tH = t.h * 0.46;
    d.position.set(t.x, t.y + tH * 0.5 - 0.1, t.z); d.rotation.set(0, t.seed * 0.1, 0); d.scale.set(1, tH, 1); d.updateMatrix();
    trunks.setMatrixAt(idx, d.matrix);
    const rng = mulberry32(t.seed);
    for (let k = 0; k < 2; k++) {
      d.position.set(t.x + (k ? (rng() - 0.5) * t.r * 0.45 : 0), t.y + tH + t.r * (k ? 0.52 : 0.32), t.z + (k ? (rng() - 0.5) * t.r * 0.45 : 0));
      d.rotation.set(0, rng() * 6, 0); const s = t.r * (k ? 0.46 : 0.56); d.scale.set(s * 1.1, s * 0.72, s * 1.1); d.updateMatrix();
      crowns.setMatrixAt(ci, d.matrix); c.setHex(pal[(k + Math.floor(t.tint * pal.length)) % pal.length]); crowns.setColorAt(ci++, c);
    }
    for (let k = 0; k < 10; k++) {
      const phi = Math.acos(1 - 1.45 * rng()), th = rng() * Math.PI * 2, rad = t.r * (0.45 + rng() * 0.46);
      d.position.set(t.x + Math.sin(phi) * Math.cos(th) * rad, t.y + tH + t.r * 0.44 + Math.cos(phi) * t.r * 0.45, t.z + Math.sin(phi) * Math.sin(th) * rad);
      d.rotation.set(-0.4 + (rng() - 0.5) * 1.2, rng() * Math.PI * 2, (rng() - 0.5) * 1.1);
      const sc = t.r * (0.72 + rng() * 0.28); d.scale.set(sc, sc, 1); d.updateMatrix();
      cards.setMatrixAt(si, d.matrix); c.setHex(pal[(k + Math.floor(t.tint * pal.length)) % pal.length]); cards.setColorAt(si++, c);
    }
  });
  trunks.instanceMatrix.needsUpdate = crowns.instanceMatrix.needsUpdate = cards.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  if (cards.instanceColor) cards.instanceColor.needsUpdate = true;
  group.add(trunks, crowns, cards);
}

interface BoundaryBatches {
  picketsW: THREE.Matrix4[]; picketsOld: THREE.Matrix4[];
  posts: THREE.Matrix4[]; rails: THREE.Matrix4[];
  hedgeLobes: { m: THREE.Matrix4; c: number }[];
  hedgeSprigs: { m: THREE.Matrix4; c: number }[];
}

function recordBoundary(
  batches: BoundaryBatches, parent: THREE.Group, x0: number, z0: number, x1: number, z1: number,
  kind: ParcelDef['boundaries']['front'], pal: MaterialPalette,
  gate?: { x: number; z: number; halfW: number; gateColor?: string }, weathered = false
) {
  if (kind === 'open') return;
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.2) return;
  const dx = (x1 - x0) / len, dz = (z1 - z0) / len, rotY = Math.atan2(dx, dz), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  const subSegs: [number, number][] = [];
  if (gate) {
    const proj = (gate.x - x0) * dx + (gate.z - z0) * dz, perp = Math.abs((gate.x - x0) * -dz + (gate.z - z0) * dx);
    if (perp < 2.2 && proj > -gate.halfW && proj < len + gate.halfW) {
      const a0 = Math.max(0, proj - gate.halfW), a1 = Math.min(len, proj + gate.halfW);
      if (a0 > 0.35) subSegs.push([0, a0]); if (len - a1 > 0.35) subSegs.push([a1, len]);
      const pm = gate.gateColor ? pal.paintFor(gate.gateColor, 0.55) : weathered ? pal.picketWeathered : pal.oakDark;
      for (const t of [a0, a1]) {
        const px = x0 + dx * t, pz = z0 + dz * t, post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.24, 0.18), pm);
        post.position.set(px, heightAt(px, pz) + 0.62, pz); post.castShadow = true; parent.add(post);
      }
    } else subSegs.push([0, len]);
  } else subSegs.push([0, len]);

  const vPos = new THREE.Vector3(), vScale = new THREE.Vector3(), dm = new THREE.Matrix4();
  for (const [s0, s1] of subSegs) {
    const slen = s1 - s0, mx = x0 + dx * ((s0 + s1) / 2), mz = z0 + dz * ((s0 + s1) / 2), my = heightAt(mx, mz);
    if (kind === 'stone_wall') {
      const wl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.98, slen), pal.dryStone);
      wl.position.set(mx, my + 0.49, mz); wl.rotation.y = rotY; wl.castShadow = wl.receiveShadow = true;
      const cp = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.13, slen + 0.08), pal.stoneSill);
      cp.position.set(mx, my + 1.02, mz); cp.rotation.y = rotY; parent.add(wl, cp);
    } else if (kind === 'picket') {
      const target = weathered ? batches.picketsOld : batches.picketsW;
      for (const ry of [0.36, 0.82]) { vPos.set(mx, my + ry, mz); vScale.set(0.06, 0.09, slen); dm.compose(vPos, q, vScale); target.push(dm.clone()); }
      const n = Math.max(2, Math.floor(slen / 0.36));
      for (let i = 0; i <= n; i++) {
        const t = s0 + (i / n) * slen, px = x0 + dx * t, pz = z0 + dz * t;
        vPos.set(px, heightAt(px, pz) + 0.54, pz); vScale.set(0.085, 1.08, 0.055); dm.compose(vPos, q, vScale); target.push(dm.clone());
      }
    } else if (kind === 'fence') {
      const pn = Math.max(2, Math.ceil(slen / 2.4));
      for (let i = 0; i <= pn; i++) {
        const t = s0 + (i / pn) * slen, px = x0 + dx * t, pz = z0 + dz * t;
        vPos.set(px, heightAt(px, pz) + 0.56, pz); vScale.set(0.11, 1.12, 0.11); dm.compose(vPos, q, vScale); batches.posts.push(dm.clone());
      }
      for (const ry of [0.42, 0.86]) { vPos.set(mx, my + ry, mz); vScale.set(0.06, 0.08, slen); dm.compose(vPos, q, vScale); batches.rails.push(dm.clone()); }
    } else if (kind === 'hedge') {
      const rng = mulberry32(Math.round(mx * 31 + mz * 17)), n = Math.max(2, Math.ceil(slen / 1.35));
      for (let i = 0; i < n; i++) {
        const t = s0 + ((i + 0.5) / n) * slen, px = x0 + dx * t, pz = z0 + dz * t, py = heightAt(px, pz);
        const h = weathered ? 1.32 : 1.05 + rng() * 0.14;
        vPos.set(px, py + h * 0.5, pz); vScale.set(0.92 + rng() * 0.12, h, (slen / n) + 0.18);
        dm.compose(vPos, q, vScale); batches.hedgeLobes.push({ m: dm.clone(), c: rng() > 0.4 ? 0x6f874c : 0x809658 });
        for (let s = 0; s < 3; s++) {
          const sq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35 + (rng() - 0.5) * 0.9, rng() * Math.PI * 2, (rng() - 0.5) * 0.8));
          vPos.set(px + (rng() - 0.5) * 0.72, py + h * (0.65 + rng() * 0.45), pz + (rng() - 0.5) * 0.72);
          const sc = 0.96 + rng() * 0.35; vScale.set(sc, sc * 0.82, 1); dm.compose(vPos, sq, vScale);
          batches.hedgeSprigs.push({ m: dm.clone(), c: rng() > 0.5 ? 0x718d4c : 0x869e57 });
        }
      }
    }
  }
}

function buildR05Garden(state: LifecycleStateId, pal: MaterialPalette, lobe: THREE.BufferGeometry, sprigGeo: THREE.BufferGeometry, grassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group(), r05 = FIXTURE.parcels.find((p) => p.id === 'R05')!, y = FIXTURE.terrain.valleyElevation;
  const rng = mulberry32(5050 + state.charCodeAt(0) * 19);
  const b: BoundaryBatches = { picketsW: [], picketsOld: [], posts: [], rails: [], hedgeLobes: [], hedgeSprigs: [] };

  if (state === 'new') {
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.3), pal.oak);
    pallet.position.set(27.0, y + 0.08, 84.8); pallet.rotation.y = 0.18; pallet.castShadow = true;
    const tiles = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.66, 0.92), pal.roofRidgeClay);
    tiles.position.set(26.8, y + 0.48, 84.8); tiles.rotation.y = 0.18; tiles.castShadow = true;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.24), pal.oak);
    plank.position.set(28.5, y + 0.12, 83.2); plank.rotation.y = -0.35; plank.castShadow = true;
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x7d6040, map: pal.tex.gravel.color, bumpMap: pal.tex.gravel.bump, bumpScale: 0.18, roughness: 0.99 });
    for (const [hx, hz, sx, sy, sz] of [[31.2, 84.6, 1.9, 0.62, 1.4], [30.1, 85.4, 1.35, 0.46, 1.15]]) {
      const m = new THREE.Mesh(lobe, soilMat); m.position.set(hx, y + sy * 0.25, hz); m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m);
    }
    g.add(pallet, tiles, plank);
    recordBoundary(b, g, r05.minX + 0.6, r05.minZ + 0.3, r05.maxX - 0.6, r05.minZ + 0.3, 'fence', pal, { x: 29.5, z: r05.minZ + 0.3, halfW: 1.5 });
  } else {
    recordBoundary(b, g, r05.minX, r05.minZ, r05.maxX, r05.minZ, 'picket', pal, { x: 29.5, z: r05.minZ, halfW: 0.95, gateColor: '#2d608e' }, state === 'vacant');
    const patio = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 2.5), new THREE.MeshStandardMaterial({ color: state === 'vacant' ? 0x9b9586 : 0xcbc2b0, map: pal.tex.flagstone.color, roughness: 0.92 }));
    patio.position.set(29.5, y + 0.04, 80.3); patio.receiveShadow = true; g.add(patio);
    for (const px of [26.8, 32.1]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.38, 8), pal.terracotta);
      pot.position.set(px, y + 0.26, 81.1); if (state === 'vacant' && px > 30) { pot.rotation.z = 1.25; pot.position.y = y + 0.16; }
      pot.castShadow = true; g.add(pot);
      if (state !== 'vacant') {
        const pl = new THREE.Mesh(lobe, pal.paintFor('#51703e', 0.92)); pl.scale.setScalar(0.28); pl.position.set(px, y + 0.54, 81.1); g.add(pl);
      }
    }
    if (state === 'established' || state === 'expanded') {
      const beds = state === 'expanded' ? [[27.2, 83.8, 2.8, 1.3], [31.8, 83.8, 2.8, 1.3], [31.8, 86.4, 2.8, 1.3]] : [[27.5, 83.2, 2.2, 1.1], [31.7, 83.2, 2.2, 1.1]];
      for (const [bx, bz, bw, bd] of beds) {
        const fr = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.24, bd), pal.oakDark); fr.position.set(bx, y + 0.12, bz);
        const dt = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.18, 0.26, bd - 0.18), pal.soil); dt.position.set(bx, y + 0.13, bz); g.add(fr, dt);
        for (let i = 0; i < 6; i++) {
          const sx = bx - bw * 0.36 + (i % 3) * bw * 0.36, sz = bz + (i < 3 ? -0.26 : 0.26);
          const tf = new THREE.Mesh(lobe, pal.paintFor(i % 2 === 0 ? '#50723b' : '#6a8745', 0.94)); tf.scale.set(0.24, 0.18, 0.24); tf.position.set(sx, y + 0.32, sz); g.add(tf);
          if (i % 2 === 0) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), pal.paintFor(i === 0 ? '#8c72a8' : '#d89b4a', 0.85)); fl.position.set(sx + 0.04, y + 0.44, sz); g.add(fl); }
        }
      }
      if (state === 'expanded') for (let i = 0; i < 6; i++) {
        const t = i / 5, stone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.07, 8), pal.stoneSill);
        stone.position.set(28.5 - t * 3.2, y + 0.05, 82.0 + t * 7.2); stone.receiveShadow = true; g.add(stone);
      }
    } else if (state === 'vacant') {
      // Feathered wild grass & bramble tufts erupting across neglected garden & patio joints!
      const weeds = new THREE.InstancedMesh(sprigGeo, grassMat, 64), dm = new THREE.Object3D();
      let idx = 0;
      for (let i = 0; i < 32; i++) {
        const wx = r05.minX + 1.4 + rng() * (r05.maxX - r05.minX - 2.8), wz = r05.minZ + 1.0 + rng() * (r05.maxZ - r05.minZ - 2.0);
        if (wx > 25.5 && wx < 33.5 && wz > 72.5 && wz < 78.6) continue;
        const sc = 0.65 + rng() * 0.65;
        for (let a = 0; a < 2; a++) {
          dm.position.set(wx, y + sc * 0.42, wz); dm.rotation.set(0, rng() * Math.PI + a * Math.PI * 0.5, 0); dm.scale.set(sc * 1.15, sc, 1); dm.updateMatrix();
          weeds.setMatrixAt(idx++, dm.matrix);
        }
      }
      weeds.count = idx; weeds.instanceMatrix.needsUpdate = true; g.add(weeds);
    }
  }
  const flush = (mats: THREE.Matrix4[], mat: THREE.Material) => {
    if (!mats.length) return;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, mats.length);
    im.castShadow = true; mats.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; g.add(im);
  };
  flush(b.picketsW, pal.picketWhite); flush(b.picketsOld, pal.picketWeathered); flush(b.posts, pal.oakDark); flush(b.rails, pal.oak);
  return g;
}

export function buildLandscape(pal: MaterialPalette, initialR05State: LifecycleStateId, includeForest = true): LandscapeRig {
  const group = new THREE.Group(); group.name = 'landscape';
  const swayGroups: { obj: THREE.Object3D; phase: number; amp: number }[] = [], lanternHalos: THREE.Sprite[] = [];
  const lobes = [createSmoothLobe(101), createSmoothLobe(202), createSmoothLobe(303)];
  const sprigGeo = new THREE.PlaneGeometry(1.5, 1.5);
  const sprigMat = new THREE.MeshStandardMaterial({ map: pal.tex.leafSprig, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.94 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: pal.tex.leafCanopy, bumpMap: pal.tex.leafCanopy, bumpScale: 0.12, roughness: 0.98 });
  const grassMat = new THREE.MeshStandardMaterial({ map: pal.tex.grassTuft, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.96 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x62503e, map: pal.tex.oakTimber.color, bumpMap: pal.tex.oakTimber.bump, bumpScale: 0.08, roughness: 0.95 });

  const condTrees: { obj: THREE.Group; states: LifecycleStateId[] }[] = [];
  for (const t of FIXTURE.landscape.trees) {
    const built = buildHeroTree(t, pal, lobes, barkMat, canopyMat, sprigGeo, sprigMat);
    swayGroups.push({ obj: built.sway, phase: t.seed * 0.01, amp: t.kind === 'willow' ? 0.026 : 0.01 });
    if (t.onlyWhenState) { built.obj.visible = t.onlyWhenState.includes(initialR05State); condTrees.push({ obj: built.obj, states: t.onlyWhenState }); }
    group.add(built.obj);
  }
  if (includeForest) buildForestZones(group, lobes[0], barkMat, canopyMat, sprigGeo, sprigMat);

  // Batch ALL static parcel boundaries & hedgerows into just ~6 InstancedMesh draw calls!
  const b: BoundaryBatches = { picketsW: [], picketsOld: [], posts: [], rails: [], hedgeLobes: [], hedgeSprigs: [] };
  for (const p of FIXTURE.parcels) {
    const bd = FIXTURE.buildings.find((x) => x.parcelId === p.id), bg = bd ? computeBuildingGeometry(bd) : null;
    const gate = bg ? { x: bg.gatePoint[0], z: bg.gatePoint[1], halfW: p.use === 'shop' ? 1.5 : 0.95 } : undefined;
    const w = bd?.state === 'vacant';
    const edges: [ParcelDef['frontEdge'], number, number, number, number][] = [
      ['north', p.minX, p.minZ, p.maxX, p.minZ], ['south', p.minX, p.maxZ, p.maxX, p.maxZ],
      ['west', p.minX, p.minZ, p.minX, p.maxZ], ['east', p.maxX, p.minZ, p.maxX, p.maxZ],
    ];
    for (const [side, x0, z0, x1, z1] of edges) {
      if (p.id === 'R05' && side === p.frontEdge) continue;
      recordBoundary(b, group, x0, z0, x1, z1, side === p.frontEdge ? p.boundaries.front : p.boundaries.sides, pal, side === p.frontEdge ? gate : undefined, w);
    }
  }
  for (const hr of FIXTURE.landscape.hedgerows) recordBoundary(b, group, hr.from[0], hr.from[1], hr.to[0], hr.to[1], 'hedge', pal);
  const flushBox = (mats: THREE.Matrix4[], mat: THREE.Material) => {
    if (!mats.length) return;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, mats.length);
    im.castShadow = false; im.receiveShadow = true;
    mats.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
  };
  flushBox(b.picketsW, pal.picketWhite); flushBox(b.picketsOld, pal.picketWeathered); flushBox(b.posts, pal.oakDark); flushBox(b.rails, pal.oak);
  if (b.hedgeLobes.length) {
    const hm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), canopyMat, b.hedgeLobes.length);
    const hs = new THREE.InstancedMesh(sprigGeo, sprigMat, b.hedgeSprigs.length);
    hm.castShadow = hm.receiveShadow = true;
    hs.receiveShadow = true;
    const col = new THREE.Color();
    b.hedgeLobes.forEach((it, i) => { hm.setMatrixAt(i, it.m); hm.setColorAt(i, col.setHex(it.c)); });
    b.hedgeSprigs.forEach((it, i) => { hs.setMatrixAt(i, it.m); hs.setColorAt(i, col.setHex(it.c)); });
    hm.instanceMatrix.needsUpdate = hs.instanceMatrix.needsUpdate = true;
    if (hm.instanceColor) hm.instanceColor.needsUpdate = true;
    if (hs.instanceColor) hs.instanceColor.needsUpdate = true;
    group.add(hm, hs);
  }

  for (const bn of FIXTURE.landscape.benches) {
    const bg = new THREE.Group(); bg.position.set(bn.x, heightAt(bn.x, bn.z), bn.z);
    if (bn.facing === 'east') bg.rotation.y = Math.PI / 2; else if (bn.facing === 'west') bg.rotation.y = -Math.PI / 2; else if (bn.facing === 'north') bg.rotation.y = Math.PI;
    const st = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.48), pal.oak); st.position.y = 0.48; st.castShadow = true;
    const bk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.36, 0.07), pal.oak); bk.position.set(0, 0.78, -0.2); bk.rotation.x = -0.15; bk.castShadow = true;
    bg.add(st, bk);
    for (const lx of [-0.72, 0.72]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.44), pal.iron); leg.position.set(lx, 0.25, 0); bg.add(leg); }
    group.add(bg);
  }

  const nb = FIXTURE.landscape.noticeBoard, nbg = new THREE.Group(); nbg.position.set(nb.x, heightAt(nb.x, nb.z), nb.z);
  for (const sx of [-0.72, 0.72]) { const po = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.25, 0.11), pal.oakDark); po.position.set(sx, 1.12, 0); po.castShadow = true; nbg.add(po); }
  const bd = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.92, 0.1), pal.noticeBoard); bd.position.y = 1.6;
  const n1 = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), pal.noticePaper); n1.position.set(-0.34, 1.62, 0.056);
  const n2 = n1.clone(); n2.position.set(0.28, 1.56, 0.056);
  const rc = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 0.56), pal.roofRidgeClay); rc.position.y = 2.25; rc.castShadow = true;
  nbg.add(bd, n1, n2, rc); group.add(nbg);

  const br = FIXTURE.roads.bridge;
  for (const lp of FIXTURE.landscape.lamps) {
    const onB = lp.kind === 'bridge', by = onB ? br.deckElevation + br.parapetHeight : heightAt(lp.x, lp.z), pH = onB ? 2.15 : 3.45;
    const lg = new THREE.Group(); lg.position.set(lp.x, by, lp.z);
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.65, 6), pal.iron); pl.position.y = 0.32;
    const po = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, pH, 8), pal.iron); po.position.y = pH / 2; po.castShadow = true;
    const cg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.15, 0.42, 6), pal.lampGlass); cg.position.y = pH + 0.18;
    const cp = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.24, 6), pal.iron); cp.position.y = pH + 0.48;
    const hm = new THREE.SpriteMaterial({ map: pal.tex.glowHalo, color: 0xffc66e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const h = new THREE.Sprite(hm); h.position.y = pH + 0.18; h.scale.set(5.4, 5.4, 1); lanternHalos.push(h);
    lg.add(pl, po, cg, cp, h); group.add(lg);
  }

  const r05Gardens = new Map<LifecycleStateId, THREE.Group>();
  for (const st of ['new', 'established', 'expanded', 'vacant'] as LifecycleStateId[]) {
    const gg = buildR05Garden(st, pal, lobes[0], sprigGeo, grassMat); gg.visible = st === initialR05State;
    r05Gardens.set(st, gg); group.add(gg);
  }

  return {
    group, swayGroups, lanternHalos,
    setR05State(s) {
      for (const ct of condTrees) ct.obj.visible = ct.states.includes(s);
      for (const [k, gg] of r05Gardens) gg.visible = k === s;
    },
    setNightFactor(nf) {
      const g = Math.max(0, (nf - 0.16) / 0.84), op = g * g * 0.62;
      for (const s of lanternHalos) (s.material as THREE.SpriteMaterial).opacity = op;
    },
    update(el) {
      for (const s of swayGroups) {
        s.obj.rotation.z = Math.sin(el * 0.9 + s.phase) * s.amp;
        s.obj.rotation.x = Math.cos(el * 0.65 + s.phase * 1.3) * s.amp * 0.6;
      }
    },
    dispose() {
      barkMat.dispose(); canopyMat.dispose(); sprigGeo.dispose(); sprigMat.dispose(); grassMat.dispose();
      for (const l of lobes) l.dispose();
      for (const s of lanternHalos) (s.material as THREE.SpriteMaterial).dispose();
    },
  };
}
