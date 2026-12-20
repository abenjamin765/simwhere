import * as THREE from 'three';
import { TileData, TripView } from '../bridge/types';
import { sampleHeight, tileToWorldX, tileToWorldZ } from './terrainBuilder';

export interface ActorsVisuals {
  root: THREE.Group;
  update(trips: TripView[], tiles: TileData[], currentTick: number, timeSec: number, reducedMotion: boolean): void;
  dispose(): void;
}

/**
 * Renders live TripView walkers and carts (invariant I11: every rendered figure
 * corresponds to an actual trip and is clickable for inspection).
 */
export function buildActorsVisuals(): ActorsVisuals {
  const root = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  const bodyGeo = new THREE.ConeGeometry(0.11, 0.3, 8);
  bodyGeo.translate(0, 0.16, 0);
  const headGeo = new THREE.SphereGeometry(0.075, 8, 8);
  headGeo.translate(0, 0.35, 0);

  const cartBedGeo = new THREE.BoxGeometry(0.36, 0.14, 0.56);
  const cartCargoGeo = new THREE.BoxGeometry(0.28, 0.18, 0.36);
  const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10);
  wheelGeo.rotateZ(Math.PI / 2);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xebd1b8, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5434, roughness: 0.9 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0xebe1cc, roughness: 0.95 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x4b3320, roughness: 0.9 });

  disposables.push(
    bodyGeo,
    headGeo,
    cartBedGeo,
    cartCargoGeo,
    wheelGeo,
    skinMat,
    woodMat,
    canvasMat,
    wheelMat,
  );

  const activeMeshes = new Map<number, THREE.Group>();
  const coatMats = new Map<string, THREE.MeshStandardMaterial>();

  const getCoatMat = (hex: string): THREE.MeshStandardMaterial => {
    let m = coatMats.get(hex);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85 });
      coatMats.set(hex, m);
      disposables.push(m);
    }
    return m;
  };

  const createWalkerMesh = (tr: TripView): THREE.Group => {
    const g = new THREE.Group();
    const coat = new THREE.Mesh(bodyGeo, getCoatMat(tr.garmentColor));
    coat.castShadow = true;
    const head = new THREE.Mesh(headGeo, skinMat);
    head.castShadow = true;
    g.add(coat, head);
    g.traverse((c) => {
      c.userData.entityRef = { kind: 'trip', id: tr.id };
    });
    return g;
  };

  const createCartMesh = (tr: TripView): THREE.Group => {
    const g = new THREE.Group();
    const bed = new THREE.Mesh(cartBedGeo, woodMat);
    bed.position.y = 0.16;
    bed.castShadow = true;

    const cargo = new THREE.Mesh(cartCargoGeo, canvasMat);
    cargo.position.set(0, 0.3, -0.04);
    cargo.castShadow = true;

    const wL = new THREE.Mesh(wheelGeo, wheelMat);
    wL.position.set(-0.2, 0.11, 0);
    const wR = new THREE.Mesh(wheelGeo, wheelMat);
    wR.position.set(0.2, 0.11, 0);

    // Driver sitting at front of cart
    const driver = new THREE.Mesh(bodyGeo, getCoatMat(tr.garmentColor));
    driver.scale.setScalar(0.78);
    driver.position.set(0, 0.18, 0.2);
    const dHead = new THREE.Mesh(headGeo, skinMat);
    dHead.scale.setScalar(0.78);
    dHead.position.set(0, 0.18, 0.2);

    g.add(bed, cargo, wL, wR, driver, dHead);
    g.traverse((c) => {
      c.userData.entityRef = { kind: 'trip', id: tr.id };
    });
    return g;
  };

  const update = (
    trips: TripView[],
    tiles: TileData[],
    currentTick: number,
    timeSec: number,
    reducedMotion: boolean,
  ) => {
    const seen = new Set<number>();

    for (const tr of trips) {
      seen.add(tr.id);
      let g = activeMeshes.get(tr.id);
      if (!g) {
        g = tr.kind === 'cart' ? createCartMesh(tr) : createWalkerMesh(tr);
        activeMeshes.set(tr.id, g);
        root.add(g);
      }

      const span = Math.max(1, tr.arriveTick - tr.departTick);
      const tNorm = Math.max(0, Math.min(1, (currentTick - tr.departTick) / span));
      const pathLen = tr.path.length;
      if (pathLen === 0) continue;

      const fIdx = tNorm * (pathLen - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(pathLen - 1, i0 + 1);
      const frac = fIdx - i0;

      const p0 = tr.path[i0];
      const p1 = tr.path[i1];
      const wx = tileToWorldX(p0.x + (p1.x - p0.x) * frac);
      const wz = tileToWorldZ(p0.z + (p1.z - p0.z) * frac);

      // Keep bridge height smooth when crossing the stone bridge
      const tileAt = tiles[p0.z * 48 + p0.x];
      const baseH = tileAt?.road === 'bridge' ? 0.62 : sampleHeight(tiles, wx, wz) + 0.08;
      const bob = reducedMotion
        ? 0
        : tr.kind === 'walker'
          ? Math.abs(Math.sin(timeSec * 8.5 + tr.id * 1.7)) * 0.045
          : Math.abs(Math.sin(timeSec * 6.0 + tr.id)) * 0.015;

      g.position.set(wx, baseH + bob, wz);

      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      if (dx !== 0 || dz !== 0) {
        g.rotation.y = Math.atan2(dx, dz);
      }
    }

    for (const [id, mesh] of activeMeshes.entries()) {
      if (!seen.has(id)) {
        root.remove(mesh);
        activeMeshes.delete(id);
      }
    }
  };

  return {
    root,
    update,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
