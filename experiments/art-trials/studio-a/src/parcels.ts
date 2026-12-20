import * as THREE from 'three';
import { BoundaryKind, BuildingDef, EdgeSide, FIXTURE, LifecycleStateId, ParcelDef, mulberry32 } from '../../fixture/fixture';
import { BuildingGeometry } from '../../fixture/geometry';
import { StudioTextures, pbrRepeat } from './textures';

export interface ParcelRig {
  group: THREE.Group;
  r05ParcelGroup: THREE.Group;
  rebuildR05Parcel: (state: LifecycleStateId) => void;
}

function addBox(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = false, recv = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
}

function drawBoundary(parent: THREE.Group, x0: number, z0: number, x1: number, z1: number, kind: BoundaryKind, tex: StudioTextures, seed: number, decayed = false, isTemp = false) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 0.25 || kind === 'open') return;
  const rng = mulberry32(seed), seg = new THREE.Group();
  seg.position.set((x0 + x1) / 2, 2.52, (z0 + z1) / 2);
  seg.rotation.y = Math.atan2(x1 - x0, z1 - z0);

  if (isTemp) {
    const wood = new THREE.MeshStandardMaterial({ color: '#b89868', roughness: 0.9 });
    const posts = Math.max(2, Math.floor(len / 2.2));
    for (let i = 0; i <= posts; i++) addBox(seg, 0.09, 1.05, 0.09, 0, 0.52, -len / 2 + (i / posts) * len, wood, true);
    addBox(seg, 0.04, 0.1, len, 0, 0.85, 0, wood, true); addBox(seg, 0.04, 0.1, len, 0, 0.35, 0, wood, true);
  } else if (kind === 'picket') {
    const pMat = new THREE.MeshStandardMaterial({ color: decayed ? '#a49f92' : '#f2eee4', roughness: decayed ? 0.95 : 0.7 });
    const posts = Math.max(2, Math.ceil(len / 2.5));
    const dummy = new THREE.Object3D();
    const postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 1.18, 0.13), pMat, posts + 1);
    const capInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.06, 0.17), pMat, posts + 1);
    postInst.castShadow = true; postInst.receiveShadow = true;
    for (let i = 0; i <= posts; i++) {
      const z = -len / 2 + (i / posts) * len;
      dummy.position.set(0, 0.59, z); dummy.rotation.set(decayed && rng() > 0.45 ? (rng() - 0.5) * 0.16 : 0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(0, 1.2, z); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    }
    seg.add(postInst, capInst);
    addBox(seg, 0.05, 0.08, len, 0, 0.32, 0, pMat, true); addBox(seg, 0.05, 0.08, len, 0, 0.88, 0, pMat, true);
    const slats = Math.floor(len / 0.24), slatInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 1.0, 0.11), pMat, Math.max(1, slats));
    slatInst.castShadow = true; slatInst.receiveShadow = true;
    let si = 0;
    for (let i = 0; i < slats; i++) {
      if (decayed && rng() < 0.16) continue;
      const h = decayed ? 0.96 + (rng() - 0.5) * 0.12 : 1.02;
      dummy.position.set(0.03, h / 2, -len / 2 + 0.12 + i * 0.24);
      dummy.rotation.set(decayed && rng() > 0.5 ? (rng() - 0.5) * 0.22 : 0, 0, 0);
      dummy.scale.set(1, h, 1); dummy.updateMatrix(); slatInst.setMatrixAt(si++, dummy.matrix);
    }
    slatInst.count = si; slatInst.instanceMatrix.needsUpdate = true; seg.add(slatInst);
  } else if (kind === 'stone_wall') {
    const stMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.ashlar, len * 0.35, 0.55), color: decayed ? '#b2ae9e' : '#e6ded0', roughness: 0.9, bumpScale: 0.12 });
    const cpMat = new THREE.MeshStandardMaterial({ color: decayed ? '#a29e8e' : '#eee6d6', roughness: 0.84 });
    addBox(seg, 0.36, 0.92, len, 0, 0.46, 0, stMat, true); addBox(seg, 0.46, 0.13, len + 0.06, 0, 0.98, 0, cpMat, true);
    for (const end of [-len / 2, len / 2]) addBox(seg, 0.54, 1.18, 0.54, 0, 0.59, end, cpMat, true);
  } else if (kind === 'fence') {
    const tMat = new THREE.MeshStandardMaterial({ color: decayed ? '#6a5d4e' : '#8b6d50', roughness: 0.9 });
    const posts = Math.max(2, Math.ceil(len / 2.3));
    for (let i = 0; i <= posts; i++) addBox(seg, 0.12, 1.16, 0.12, 0, 0.58, -len / 2 + (i / posts) * len, tMat, true);
    addBox(seg, 0.06, 0.96, len, 0.03, 0.56, 0, tMat, true); addBox(seg, 0.1, 0.14, len, 0, 0.07, 0, tMat, true);
  } else if (kind === 'hedge') {
    const h = decayed ? 1.5 : 1.24, w = decayed ? 0.56 : 0.4;
    const core = new THREE.MeshStandardMaterial({ color: decayed ? '#4a5d32' : '#3a5d2e', roughness: 0.96 });
    const sprig = new THREE.MeshStandardMaterial({ map: tex.foliageHedge, alphaTest: 0.34, side: THREE.DoubleSide, color: decayed ? '#9ca068' : '#ffffff', roughness: 0.88 });
    addBox(seg, w, h * 0.72, len, 0, h * 0.36, 0, core, true);
    const n = Math.max(5, Math.ceil(len / 0.65)), inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.88), sprig, n * 3);
    inst.castShadow = true; inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let ci = 0;
    for (let i = 0; i < n; i++) {
      const z = -len / 2 + (i + 0.5) * (len / n);
      for (let k = 0; k < 3; k++) {
        const sz = decayed ? 1.5 + rng() * 0.5 : 1.22 + rng() * 0.25;
        dummy.position.set((rng() - 0.5) * (decayed ? 0.48 : 0.28), h * 0.54 + (rng() - 0.35) * 0.32, z + (rng() - 0.5) * 0.24);
        dummy.rotation.set((rng() - 0.5) * 0.55, k * 1.15 + (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.4);
        dummy.scale.setScalar(sz); dummy.updateMatrix(); inst.setMatrixAt(ci++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true; seg.add(inst);
  }
  parent.add(seg);
}

function drawParcelBounds(parent: THREE.Group, p: ParcelDef, bg: BuildingGeometry | undefined, tex: StudioTextures, state: LifecycleStateId, seed: number) {
  const decayed = state === 'vacant', isNew = state === 'new';
  const gapC = bg && bg.id !== 'M01' ? (p.frontEdge === 'north' || p.frontEdge === 'south' ? bg.door[0] : bg.door[1]) : null;
  const gapH = bg?.family === 'shopfront' ? 1.4 : 0.95;
  const edge = (side: EdgeSide, kind: BoundaryKind, x0: number, z0: number, x1: number, z1: number, es: number) => {
    if (p.id === 'M01' && side === 'south') {
      drawBoundary(parent, p.minX, p.maxZ, 102.0, p.maxZ, kind, tex, es, decayed);
      drawBoundary(parent, 106.0, p.maxZ, 110.2, p.maxZ, kind, tex, es + 1, decayed); return;
    }
    if (p.id === 'M01' && side === 'east') return;
    if (side === p.frontEdge && gapC !== null && kind !== 'open') {
      if (side === 'north' || side === 'south') {
        const g0 = Math.max(x0, gapC - gapH), g1 = Math.min(x1, gapC + gapH);
        drawBoundary(parent, x0, z0, g0, z1, kind, tex, es, decayed, isNew);
        drawBoundary(parent, g1, z0, x1, z1, kind, tex, es + 1, decayed, isNew);
        if (!isNew && (kind === 'picket' || kind === 'stone_wall')) {
          const pm = new THREE.MeshStandardMaterial({ color: kind === 'picket' ? (decayed ? '#a49f92' : '#f4f0e6') : '#e6dfd0', roughness: 0.78 });
          addBox(parent, 0.24, 1.32, 0.24, g0, 3.16, z0, pm, true); addBox(parent, 0.24, 1.32, 0.24, g1, 3.16, z0, pm, true);
          if (bg?.id === 'R05') {
            const gate = addBox(parent, g1 - g0 - 0.14, 0.92, 0.08, (g0 + g1) / 2, 3.0, z0, new THREE.MeshStandardMaterial({ color: decayed ? '#3c5a74' : '#2d608e', roughness: 0.7 }), true);
            if (decayed) gate.rotation.y = 0.52;
          }
        }
      } else {
        const g0 = Math.max(z0, gapC - gapH), g1 = Math.min(z1, gapC + gapH);
        drawBoundary(parent, x0, z0, x1, g0, kind, tex, es, decayed, isNew);
        drawBoundary(parent, x0, g1, x1, z1, kind, tex, es + 1, decayed, isNew);
      }
      return;
    }
    drawBoundary(parent, x0, z0, x1, z1, kind, tex, es, decayed, isNew && side === p.frontEdge);
  };
  edge('north', p.frontEdge === 'north' ? p.boundaries.front : p.boundaries.sides, p.minX, p.minZ, p.maxX, p.minZ, seed + 10);
  edge('south', p.frontEdge === 'south' ? p.boundaries.front : p.boundaries.sides, p.minX, p.maxZ, p.maxX, p.maxZ, seed + 20);
  edge('west', p.frontEdge === 'west' ? p.boundaries.front : p.boundaries.sides, p.minX, p.minZ, p.minX, p.maxZ, seed + 30);
  edge('east', p.frontEdge === 'east' ? p.boundaries.front : p.boundaries.sides, p.maxX, p.minZ, p.maxX, p.maxZ, seed + 40);
}

function addSprigBed(parent: THREE.Group, tex: StudioTextures, x: number, z: number, w: number, d: number, seed: number, overgrown: boolean) {
  const rng = mulberry32(seed);
  const mat = new THREE.MeshStandardMaterial({
    map: overgrown ? tex.foliageIvy : tex.foliageFlower,
    alphaTest: 0.32, side: THREE.DoubleSide,
    color: overgrown ? '#9ea46c' : '#ffffff', roughness: 0.9,
  });
  const count = Math.max(6, Math.floor(w * d * 2.1));
  const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.84), mat, count);
  inst.castShadow = true; inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const px = x + (rng() - 0.5) * w, pz = z + (rng() - 0.5) * d;
    const sz = overgrown ? 0.85 + rng() * 0.55 : 0.62 + rng() * 0.36;
    dummy.position.set(px, 2.54 + sz * 0.32, pz);
    dummy.rotation.set(-0.35 + (rng() - 0.5) * 0.55, rng() * Math.PI, (rng() - 0.5) * 0.25);
    dummy.scale.setScalar(sz); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true; parent.add(inst);
}

function addVegBed(parent: THREE.Group, tex: StudioTextures, x: number, z: number, w: number, d: number, overgrown: boolean) {
  addBox(parent, w, 0.22, d, x, 2.63, z, new THREE.MeshStandardMaterial({ color: overgrown ? '#5c4e40' : '#806242', roughness: 0.92 }), true);
  addBox(parent, w - 0.16, 0.24, d - 0.16, x, 2.62, z, new THREE.MeshStandardMaterial({ color: '#4d3c2b', roughness: 0.98 }));
  const leaf = new THREE.MeshStandardMaterial({ map: tex.foliageHedge, alphaTest: 0.35, side: THREE.DoubleSide, color: overgrown ? '#959d5e' : '#a8d07c', roughness: 0.88 });
  const cols = Math.max(3, Math.floor((w - 0.3) / 0.52)), rows = Math.max(2, Math.floor((d - 0.3) / 0.56));
  const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(overgrown ? 0.56 : 0.44, overgrown ? 0.48 : 0.36), leaf, cols * rows * 2);
  inst.castShadow = true; const dummy = new THREE.Object3D(); let vi = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const px = x - w / 2 + 0.4 + c * ((w - 0.8) / Math.max(1, cols - 1));
    const pz = z - d / 2 + 0.4 + r * ((d - 0.8) / Math.max(1, rows - 1));
    for (let k = 0; k < 2; k++) {
      dummy.position.set(px, 2.82, pz); dummy.rotation.set(-0.65, k * 1.55 + r * 0.4, 0.15); dummy.updateMatrix();
      inst.setMatrixAt(vi++, dummy.matrix);
    }
  }
  inst.instanceMatrix.needsUpdate = true; parent.add(inst);
}

function addClutter(parent: THREE.Group, x: number, z: number) {
  const pine = new THREE.MeshStandardMaterial({ color: '#cfa66c', roughness: 0.86 });
  const tile = new THREE.MeshStandardMaterial({ color: '#b85a3e', roughness: 0.8 });
  const soil = new THREE.MeshStandardMaterial({ color: '#785a3c', roughness: 0.98 });
  addBox(parent, 1.4, 0.14, 1.0, x, 2.59, z, pine, true);
  addBox(parent, 1.05, 0.52, 0.78, x - 0.05, 2.92, z, tile, true);
  for (let i = 0; i < 4; i++) addBox(parent, 2.2, 0.1, 0.22, x + 0.2, 2.58 + i * 0.11, z + 1.35 + (i % 2) * 0.06, pine, true);
  const mound = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.72, 10), soil);
  mound.position.set(x + 2.4, 2.86, z - 0.2); mound.scale.set(1.25, 1, 0.95); mound.castShadow = true; mound.receiveShadow = true; parent.add(mound);
}

function populateR05(g: THREE.Group, p: ParcelDef, bg: BuildingGeometry, tex: StudioTextures, state: LifecycleStateId) {
  while (g.children.length > 0) g.remove(g.children[0]);
  const w = p.maxX - p.minX, d = p.maxZ - p.minZ;
  const gt = state === 'new' ? tex.soil : state === 'vacant' ? tex.overgrown : tex.lawn;
  const slab = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({ ...pbrRepeat(gt, state === 'new' ? 3 : 4, state === 'new' ? 4.5 : 6), color: state === 'vacant' ? '#b8b688' : state === 'new' ? '#be9f78' : '#dbe2b4', roughness: 0.95, bumpScale: 0.09 })
  );
  slab.rotation.x = -Math.PI / 2; slab.position.set((p.minX + p.maxX) / 2, 2.522, (p.minZ + p.maxZ) / 2); slab.receiveShadow = true; g.add(slab);

  const fp = bg.frontPath;
  addBox(g, fp.maxX - fp.minX, 0.04, fp.maxZ - fp.minZ, (fp.minX + fp.maxX) / 2, 2.535, (fp.minZ + fp.maxZ) / 2,
    new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.flagstone, 1, 2.2), color: state === 'vacant' ? '#a6a08b' : '#ebe2d0', roughness: 0.86 }));
  drawParcelBounds(g, p, bg, tex, state, 105);

  if (state === 'new') {
    // Plank duckboard connecting directly from rear doorstep (z=79) to construction heap
    const plank = new THREE.MeshStandardMaterial({ color: '#c49f6e', roughness: 0.9 });
    addBox(g, 0.92, 0.055, 4.4, 29.5, 2.548, 81.2, plank, true);
    addBox(g, 10.6, 0.025, 8.6, 29.5, 2.528, 75.5, new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.gravel, 3, 2), color: '#d8c9ac', roughness: 0.96 }));
    addClutter(g, 32.8, 82.6);
    return;
  }

  const isOver = state === 'vacant', tW = state === 'established' ? 6.6 : 9.4, tX = state === 'established' ? 29.5 : 31.2;
  addBox(g, tW, 0.055, 3.6, tX, 2.542, 80.9, new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.flagstone, 2.4, 1.5), color: isOver ? '#9b9682' : '#eae2d0', roughness: 0.88 }));
  addBox(g, tW + 0.16, 0.075, 0.22, tX, 2.545, 82.75, new THREE.MeshStandardMaterial({ color: isOver ? '#705e50' : '#a8664a', roughness: 0.86 }));

  addVegBed(g, tex, 35.8, 82.8, 3.8, 2.1, isOver);
  addVegBed(g, tex, 35.8, 85.7, 3.8, 2.1, isOver);
  addSprigBed(g, tex, 24.9, 81.4, 2.2, 4.0, 1051, isOver);
  addSprigBed(g, tex, 29.5, 85.8, 5.2, 1.5, 1052, isOver);

  if (!isOver) {
    const wood = new THREE.MeshStandardMaterial({ color: '#78593f', roughness: 0.84 });
    addBox(g, 1.55, 0.08, 0.48, 27.2, 2.94, 80.2, wood, true);
    addBox(g, 0.1, 0.42, 0.42, 26.6, 2.74, 80.2, wood, true); addBox(g, 0.1, 0.42, 0.42, 27.8, 2.74, 80.2, wood, true);
    const st = new THREE.MeshStandardMaterial({ color: '#ded6c4', roughness: 0.84 });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.72, 8), st); ped.position.set(31.8, 2.88, 81.9); ped.castShadow = true; g.add(ped);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.14, 0.12, 10), st); bowl.position.set(31.8, 3.26, 81.9); bowl.castShadow = true; g.add(bowl);
  }

  if (state === 'expanded' || isOver) {
    const stoneMat = new THREE.MeshStandardMaterial({ color: isOver ? '#8d8b79' : '#e0d8c4', roughness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      addBox(g, 0.85, 0.045, 0.62, 28.8 - t * 3.8 + Math.sin(t * 2.5) * 0.4, 2.54, 82.9 + t * 6.5, stoneMat);
    }
    // Framed timber cold frame with mullion bar
    const fMat = new THREE.MeshStandardMaterial({ color: isOver ? '#6a6254' : '#eae4d6', roughness: 0.8 });
    const gMat = new THREE.MeshStandardMaterial({ color: isOver ? '#5a6354' : '#8cbcd4', roughness: isOver ? 0.85 : 0.16, transparent: true, opacity: isOver ? 0.8 : 0.72 });
    addBox(g, 1.8, 0.42, 1.0, 35.8, 2.73, 88.2, fMat, true);
    const lid = addBox(g, 1.72, 0.05, 0.96, 35.8, 2.97, 88.2, gMat, true); lid.rotation.x = 0.22;
    const bar = addBox(g, 0.07, 0.08, 0.98, 35.8, 2.99, 88.2, fMat, true); bar.rotation.x = 0.22;
    addBox(g, 2.0, 0.03, 7.6, 38.4, 2.532, 75.5, new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.gravel, 2, 2), color: isOver ? '#a49f80' : '#dfd4ba', roughness: 0.96 }));
    addSprigBed(g, tex, 38.8, 79.4, 1.3, 3.2, 1058, isOver);
  }
  if (isOver) {
    addSprigBed(g, tex, 30.8, 81.2, 7.4, 2.4, 1099, true);
    addSprigBed(g, tex, 25.0, 88.6, 3.8, 2.2, 1100, true);
    addSprigBed(g, tex, 29.5, 69.2, 3.4, 1.8, 1101, true);
  }
}

export function buildParcels(tex: StudioTextures, buildingGeoms: BuildingGeometry[], r05State: LifecycleStateId): ParcelRig {
  const group = new THREE.Group(), r05ParcelGroup = new THREE.Group();
  const byP = new Map<string, BuildingDef>(), gByP = new Map<string, BuildingGeometry>();
  FIXTURE.buildings.forEach((b) => byP.set(b.parcelId, b));
  buildingGeoms.forEach((bg) => gByP.set(bg.parcelId, bg));

  const r05P = FIXTURE.parcels.find((p) => p.id === 'R05')!, r05G = gByP.get('R05')!;
  const rebuildR05Parcel = (state: LifecycleStateId) => populateR05(r05ParcelGroup, r05P, r05G, tex, state);
  rebuildR05Parcel(r05State);
  group.add(r05ParcelGroup);

  for (const p of FIXTURE.parcels) {
    if (p.id === 'R05') continue;
    const b = byP.get(p.id), bg = gByP.get(p.id), st = b ? b.state : 'established';
    const w = p.maxX - p.minX, d = p.maxZ - p.minZ, cx = (p.minX + p.maxX) / 2, cz = (p.minZ + p.maxZ) / 2;

    if (p.use === 'public') {
      const slab = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.lawn, Math.max(2, w / 6), Math.max(2, d / 6)), color: p.id === 'G01' ? '#cedda0' : '#c2d696', roughness: 0.95 }));
      slab.rotation.x = -Math.PI / 2; slab.position.set(cx, 2.52, cz); slab.receiveShadow = true; group.add(slab);
      if (p.id === 'G01') {
        drawParcelBounds(group, p, undefined, tex, 'established', 501);
        addSprigBed(group, tex, 42.5, 67.6, 3.6, 1.4, 502, false);
        addSprigBed(group, tex, 53.2, 67.6, 3.2, 1.4, 503, false);
      }
      continue;
    }

    const gt = p.use === 'shop' ? tex.flagstone : p.use === 'workshop' || p.use === 'mill' ? tex.cobble : st === 'new' ? tex.soil : st === 'vacant' ? tex.overgrown : tex.lawn;
    const tint = p.use === 'shop' ? '#e8dfd0' : p.use === 'workshop' ? '#d4cab8' : p.use === 'mill' ? '#cbc2b2' : st === 'new' ? '#be9f7a' : st === 'vacant' ? '#b5b286' : '#dae2b2';
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(p.id === 'M01' ? w - 4 : w, d), new THREE.MeshStandardMaterial({ ...pbrRepeat(gt, Math.max(2, w / 5), Math.max(2, d / 5)), color: tint, roughness: 0.94, bumpScale: 0.08 }));
    slab.rotation.x = -Math.PI / 2; slab.position.set(p.id === 'M01' ? cx - 2 : cx, 2.52, cz); slab.receiveShadow = true; group.add(slab);

    if (bg && b?.id !== 'M01') {
      const fp = bg.frontPath;
      addBox(group, fp.maxX - fp.minX, 0.04, fp.maxZ - fp.minZ, (fp.minX + fp.maxX) / 2, 2.536, (fp.minZ + fp.maxZ) / 2,
        new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.flagstone, 1, 2), color: st === 'vacant' ? '#a6a18d' : '#ebe2ce', roughness: 0.88 }));
    }
    drawParcelBounds(group, p, bg, tex, st, b ? b.seed : 900);

    if (p.use === 'res' && b) {
      const rz = p.frontEdge === 'south' ? p.minZ + 5.5 : p.frontEdge === 'north' ? p.maxZ - 5.5 : cz;
      if (st === 'new') addClutter(group, cx + 1.8, rz);
      else {
        addSprigBed(group, tex, cx - 3.5, rz, 3.4, 2.2, b.seed * 7, st === 'vacant');
        if (b.id === 'R04') {
          const hm = new THREE.MeshStandardMaterial({ color: '#ece6d4', roughness: 0.8 }), rm = new THREE.MeshStandardMaterial({ color: '#6b825e', roughness: 0.78 });
          for (let i = 0; i < 3; i++) { addBox(group, 0.65, 0.72, 0.65, 9.2 + i * 1.15, 2.88, 86.2, hm, true); addBox(group, 0.74, 0.12, 0.74, 9.2 + i * 1.15, 3.28, 86.2, rm, true); }
        } else if (b.id === 'R08') {
          addBox(group, 1.0, 1.25, 4.2, 34.0, 3.14, 15.0, new THREE.MeshStandardMaterial({ color: '#9c734a', roughness: 0.94 }), true);
          addBox(group, 1.25, 0.1, 4.4, 34.0, 3.82, 15.0, new THREE.MeshStandardMaterial({ color: '#665242', roughness: 0.88 }), true);
        } else if (b.id === 'R10') {
          const pm = new THREE.MeshStandardMaterial({ color: '#f2ede2', roughness: 0.75 });
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.2, 8), pm); post.position.set(78.5, 4.1, 24.5); post.castShadow = true; group.add(post);
          addBox(group, 0.95, 0.85, 0.95, 78.5, 6.0, 24.5, pm, true);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.65, 4), new THREE.MeshStandardMaterial({ color: '#5f6a74', roughness: 0.82 }));
          cap.rotation.y = Math.PI / 4; cap.position.set(78.5, 6.72, 24.5); cap.castShadow = true; group.add(cap);
        }
        if (b.id === 'R03' || b.id === 'R09' || b.id === 'R11') addVegBed(group, tex, cx + 2.8, rz, 3.2, 1.8, st === 'vacant');
      }
    } else if (p.id === 'W01') {
      const sawn = new THREE.MeshStandardMaterial({ color: '#d8b074', roughness: 0.84 }), dw = new THREE.MeshStandardMaterial({ color: '#785a3e', roughness: 0.9 });
      for (let l = 0; l < 4; l++) addBox(group, 2.8, 0.18, 1.1, 88.2, 2.61 + l * 0.2, 50.8, sawn, true);
      for (let l = 0; l < 3; l++) addBox(group, 2.2, 0.18, 0.95, 84.8, 2.61 + l * 0.2, 52.0, sawn, true);
      addBox(group, 1.1, 0.1, 0.14, 85.4, 3.25, 47.8, dw, true);
      addBox(group, 0.08, 0.72, 0.08, 85.0, 2.88, 47.6, dw, true); addBox(group, 0.08, 0.72, 0.08, 85.8, 2.88, 47.6, dw, true);
    } else if (p.id === 'C01') {
      const cm = new THREE.MeshStandardMaterial({ color: '#ad895a', roughness: 0.88 }), bm = new THREE.MeshStandardMaterial({ color: '#7a593c', roughness: 0.88 });
      addBox(group, 0.65, 0.45, 0.55, 74.8, 2.75, 53.5, cm, true); addBox(group, 0.6, 0.4, 0.5, 75.55, 2.72, 53.55, cm, true);
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.78, 10), bm); b1.position.set(76.4, 2.91, 53.5); b1.castShadow = true; group.add(b1);
    } else if (p.id === 'M01') {
      const ms = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.24, 16), new THREE.MeshStandardMaterial({ color: '#ccc6b8', roughness: 0.9 }));
      ms.rotation.z = Math.PI / 2 - 0.18; ms.position.set(102.6, 3.25, 34.5); ms.castShadow = true; group.add(ms);
      const sm = new THREE.MeshStandardMaterial({ color: '#eae0c8', roughness: 0.94 });
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), sm); s.scale.set(1.15, 0.82, 0.95);
        s.position.set(105.6 + (i % 2) * 0.42, 2.76 + (i === 2 ? 0.36 : 0), 38.6 + (i === 1 ? 0.32 : 0)); s.castShadow = true; group.add(s);
      }
    }
  }
  for (const hr of FIXTURE.landscape.hedgerows) drawBoundary(group, hr.from[0], hr.from[1], hr.to[0], hr.to[1], 'hedge', tex, hr.seed, false);
  return { group, r05ParcelGroup, rebuildR05Parcel };
}
