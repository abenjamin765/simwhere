import * as THREE from 'three';
import { TileData } from '../bridge/types';
import { VisualStyleConfig } from './styles';
import { sampleHeight, tileToWorldX, tileToWorldZ } from './terrainBuilder';

export interface VegetationVisuals {
  root: THREE.Group;
  rebuild(tiles: TileData[]): void;
  update(timeSec: number, reducedMotion: boolean): void;
  dispose(): void;
}

function hash(x: number, z: number, salt = 0): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Instanced vegetation builder supporting three distinct tree form languages:
 * - sculpted_clusters (Treatment A): layered rounded model-tree crowns
 * - gouache_tufts (Treatment B): billowy painterly storybook puffs with subtle blossom accents
 * - conifer_grove (Treatment C): tiered spruce/pine whorls + deeper forest tones
 */
export function buildVegetationVisuals(
  tiles: TileData[],
  style: VisualStyleConfig,
): VegetationVisuals {
  const root = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  const trunkGeo = new THREE.CylinderGeometry(0.065, 0.11, 0.72, 7);
  trunkGeo.translate(0, 0.36, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: style.treeStyle === 'conifer_grove' ? 0x543c2b : 0x6b4e37,
    roughness: 0.92,
  });

  // Foliage geometry depends on visual philosophy
  let foliageGeo: THREE.BufferGeometry;
  let foliageGeo2: THREE.BufferGeometry;
  if (style.treeStyle === 'conifer_grove') {
    foliageGeo = new THREE.ConeGeometry(0.56, 1.35, 9);
    foliageGeo.translate(0, 1.15, 0);
    foliageGeo2 = new THREE.ConeGeometry(0.42, 1.05, 9);
    foliageGeo2.translate(0, 1.72, 0);
  } else if (style.treeStyle === 'gouache_tufts') {
    foliageGeo = new THREE.SphereGeometry(0.54, 12, 10);
    foliageGeo.scale(1.0, 1.16, 1.0);
    foliageGeo.translate(0, 1.12, 0);
    foliageGeo2 = new THREE.SphereGeometry(0.38, 10, 8);
    foliageGeo2.translate(0.24, 1.38, 0.12);
  } else {
    // Sculpted architectural miniature clusters (soft rounded lobes, never harsh low-poly)
    foliageGeo = new THREE.SphereGeometry(0.5, 14, 12);
    foliageGeo.scale(1.12, 0.88, 1.08);
    foliageGeo.translate(0, 0.96, 0);
    foliageGeo2 = new THREE.SphereGeometry(0.36, 12, 10);
    foliageGeo2.scale(1.05, 0.92, 1.05);
    foliageGeo2.translate(0.22, 1.24, -0.14);
  }

  const foliageMat = new THREE.MeshStandardMaterial({
    roughness: style.surfaceRoughness,
    metalness: 0.01,
  });
  disposables.push(trunkGeo, trunkMat, foliageGeo, foliageGeo2, foliageMat);

  let trunkInst: THREE.InstancedMesh | null = null;
  let crown1Inst: THREE.InstancedMesh | null = null;
  let crown2Inst: THREE.InstancedMesh | null = null;

  const palette =
    style.treeStyle === 'conifer_grove'
      ? [0x3b593c, 0x466642, 0x324d38, 0x526e45]
      : style.treeStyle === 'gouache_tufts'
        ? [0x6f9b5e, 0x84ae66, 0x5e8b58, 0x9ab872, 0xd9a7a0]
        : [0x63814c, 0x769254, 0x567346, 0x899d5a, 0x6f874e];

  const rebuild = (currentTiles: TileData[]) => {
    root.clear();
    if (trunkInst) trunkInst.dispose();
    if (crown1Inst) crown1Inst.dispose();
    if (crown2Inst) crown2Inst.dispose();

    const placements: Array<{
      x: number;
      y: number;
      z: number;
      scale: number;
      rot: number;
      colorHex: number;
    }> = [];

    for (const t of currentTiles) {
      if (t.road !== 'none' || t.buildingId !== null) continue;
      if (t.terrain !== 'forest' && t.designation !== 'green') continue;

      const count = t.designation === 'green' ? 2 : hash(t.x, t.z, 1) > 0.45 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const ox = (hash(t.x, t.z, 10 + i) - 0.5) * 0.72;
        const oz = (hash(t.x, t.z, 20 + i) - 0.5) * 0.72;
        const wx = tileToWorldX(t.x) + ox;
        const wz = tileToWorldZ(t.z) + oz;
        const wy = sampleHeight(currentTiles, wx, wz);
        if (wy < 0.1) continue;

        const baseScale = t.designation === 'green' ? 0.72 : 0.84;
        const scale = baseScale + hash(t.x, t.z, 30 + i) * 0.48;
        const rot = hash(t.x, t.z, 40 + i) * Math.PI * 2;
        const colorIdx = Math.floor(hash(t.x, t.z, 50 + i) * palette.length);

        placements.push({
          x: wx,
          y: wy - 0.04,
          z: wz,
          scale,
          rot,
          colorHex: palette[colorIdx],
        });
      }
    }

    if (placements.length === 0) return;

    trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, placements.length);
    crown1Inst = new THREE.InstancedMesh(foliageGeo, foliageMat, placements.length);
    crown2Inst = new THREE.InstancedMesh(foliageGeo2, foliageMat, placements.length);

    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    crown1Inst.castShadow = true;
    crown1Inst.receiveShadow = true;
    crown2Inst.castShadow = true;
    crown2Inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    placements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunkInst!.setMatrixAt(idx, dummy.matrix);
      crown1Inst!.setMatrixAt(idx, dummy.matrix);
      crown2Inst!.setMatrixAt(idx, dummy.matrix);

      color.setHex(p.colorHex);
      crown1Inst!.setColorAt(idx, color);
      color.offsetHSL(0.01, 0.03, 0.05);
      crown2Inst!.setColorAt(idx, color);
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    crown1Inst.instanceMatrix.needsUpdate = true;
    crown2Inst.instanceMatrix.needsUpdate = true;
    if (crown1Inst.instanceColor) crown1Inst.instanceColor.needsUpdate = true;
    if (crown2Inst.instanceColor) crown2Inst.instanceColor.needsUpdate = true;

    root.add(trunkInst, crown1Inst, crown2Inst);
  };

  rebuild(tiles);

  return {
    root,
    rebuild,
    update(timeSec: number, reducedMotion: boolean) {
      if (reducedMotion || !crown1Inst || !crown2Inst) return;
      // Subtle collective valley breeze sway
      const sway = Math.sin(timeSec * 1.15) * 0.012;
      crown1Inst.rotation.z = sway;
      crown2Inst.rotation.z = sway * 1.35;
    },
    dispose() {
      if (trunkInst) trunkInst.dispose();
      if (crown1Inst) crown1Inst.dispose();
      if (crown2Inst) crown2Inst.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
