import * as THREE from 'three';
import { FIXTURE } from '../../fixture/fixture';
import { BuildingGeometry } from '../../fixture/geometry';

/**
 * Lightweight instanced tile replication for `?tile=N` scale/perf benchmarking.
 * Replicates the developed neighborhood footprint, roads, roofs, and trees N x N
 * using InstancedMesh so draw calls stay low even at 240+ buildings (tile=4).
 */
export function buildTiledNeighbors(geoms: BuildingGeometry[], tileN: number): THREE.Group {
  const g = new THREE.Group();
  if (tileN <= 1) return g;

  const pitch = 120;
  const instances: [number, number][] = [];
  for (let tx = 0; tx < tileN; tx++) {
    for (let tz = 0; tz < tileN; tz++) {
      if (tx === 0 && tz === 0) continue;
      instances.push([tx * pitch, tz * pitch]);
    }
  }
  const nTiles = instances.length;
  const dummy = new THREE.Object3D();

  // Continuous connecting road slabs
  const roadMat = new THREE.MeshStandardMaterial({ color: '#6b6863', roughness: 0.94 });
  const mainGeo = new THREE.BoxGeometry(pitch * tileN + 120, 0.1, 6.5);
  const laneGeo = new THREE.BoxGeometry(5.0, 0.1, pitch * tileN + 120);
  const mainInst = new THREE.InstancedMesh(mainGeo, roadMat, tileN);
  const laneInst = new THREE.InstancedMesh(laneGeo, roadMat, tileN);
  for (let i = 0; i < tileN; i++) {
    dummy.position.set((pitch * tileN) / 2, 2.53, 60 + i * pitch);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mainInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(60 + i * pitch, 2.535, (pitch * tileN) / 2);
    dummy.updateMatrix();
    laneInst.setMatrixAt(i, dummy.matrix);
  }
  mainInst.receiveShadow = true;
  laneInst.receiveShadow = true;
  g.add(mainInst, laneInst);

  // Instanced parcel ground pads
  const parcelMat = new THREE.MeshStandardMaterial({ color: '#9ab078', roughness: 0.96 });
  const pCount = FIXTURE.parcels.length * nTiles;
  const pGeo = new THREE.BoxGeometry(1, 0.05, 1);
  const pInst = new THREE.InstancedMesh(pGeo, parcelMat, pCount);
  let pi = 0;
  for (const [ox, oz] of instances) {
    for (const p of FIXTURE.parcels) {
      dummy.position.set((p.minX + p.maxX) / 2 + ox, 2.515, (p.minZ + p.maxZ) / 2 + oz);
      dummy.scale.set(p.maxX - p.minX, 1, p.maxZ - p.minZ);
      dummy.updateMatrix();
      pInst.setMatrixAt(pi++, dummy.matrix);
    }
  }
  pInst.receiveShadow = true;
  g.add(pInst);

  // Instanced building walls + pitched prism roofs
  const wallGeo = new THREE.BoxGeometry(1, 1, 1);
  const roofGeo = new THREE.ConeGeometry(0.72, 1, 4);
  roofGeo.rotateY(Math.PI / 4);
  const wallMat = new THREE.MeshStandardMaterial({ roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });

  const bTotal = FIXTURE.buildings.length * nTiles;
  const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, bTotal);
  const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, bTotal);
  wallInst.castShadow = true;
  wallInst.receiveShadow = true;
  roofInst.castShadow = true;
  const tmpColor = new THREE.Color();

  let bi = 0;
  for (const [ox, oz] of instances) {
    for (const b of FIXTURE.buildings) {
      const bg = geoms.find((it) => it.id === b.id)!;
      const fam = FIXTURE.families[b.family];
      const fp = bg.footprint;
      const w = fp.maxX - fp.minX;
      const d = fp.maxZ - fp.minZ;
      const cx = (fp.minX + fp.maxX) / 2 + ox;
      const cz = (fp.minZ + fp.maxZ) / 2 + oz;

      dummy.position.set(cx, 2.52 + fam.eavesHeight / 2, cz);
      dummy.scale.set(w, fam.eavesHeight, d);
      dummy.updateMatrix();
      wallInst.setMatrixAt(bi, dummy.matrix);
      wallInst.setColorAt(bi, tmpColor.set(b.wallTone));

      const rH = Math.max(1.8, fam.ridgeHeight - fam.eavesHeight);
      dummy.position.set(cx, 2.52 + fam.eavesHeight + rH / 2, cz);
      dummy.scale.set(w * 1.08, rH, d * 1.08);
      dummy.updateMatrix();
      roofInst.setMatrixAt(bi, dummy.matrix);
      roofInst.setColorAt(bi, tmpColor.set(b.roofTone));
      bi++;
    }
  }
  wallInst.instanceMatrix.needsUpdate = true;
  roofInst.instanceMatrix.needsUpdate = true;
  if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
  if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;
  g.add(wallInst, roofInst);

  // Instanced simple tree silhouettes
  const tCount = FIXTURE.landscape.trees.length * nTiles;
  const crownGeo = new THREE.DodecahedronGeometry(1, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: '#537a3d', roughness: 0.92 });
  const tInst = new THREE.InstancedMesh(crownGeo, crownMat, tCount);
  let ti = 0;
  for (const [ox, oz] of instances) {
    for (const t of FIXTURE.landscape.trees) {
      if (t.onlyWhenState && !t.onlyWhenState.includes('established')) continue;
      dummy.position.set(t.x + ox, 2.52 + t.height * 0.62, t.z + oz);
      dummy.scale.set(t.crownRadius * 0.85, t.height * 0.34, t.crownRadius * 0.85);
      dummy.updateMatrix();
      tInst.setMatrixAt(ti++, dummy.matrix);
    }
  }
  tInst.count = ti;
  tInst.instanceMatrix.needsUpdate = true;
  g.add(tInst);

  return g;
}
