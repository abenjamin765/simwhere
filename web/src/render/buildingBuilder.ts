import * as THREE from 'three';
import { BuildingView, TileData } from '../bridge/types';
import { VisualStyleConfig } from './styles';
import { TextureLibrary } from './textures';
import { sampleHeight, tileToWorldX, tileToWorldZ } from './terrainBuilder';

export interface BuildingVisuals {
  root: THREE.Group;
  sync(buildings: BuildingView[], tiles: TileData[]): void;
  update(dt: number, timeSec: number, reducedMotion: boolean): void;
  dispose(): void;
}

function seeded(seed: number, salt: number): number {
  const n = Math.sin(seed * 91.7 + salt * 213.3) * 43758.5453;
  return n - Math.floor(n);
}

/** Creates an extruded pitched gable roof prism (much more architectural than a cone). */
function createGableRoofGeometry(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(0, height);
  shape.lineTo(width / 2, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  phase: number;
}

export function buildBuildingVisuals(
  style: VisualStyleConfig,
  textures: TextureLibrary,
): BuildingVisuals {
  const root = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  // Shared materials
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: 0xd0c7b8,
    roughness: 0.88,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0xc2986e,
    roughness: 0.86,
  });
  const darkTimberMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0x7c5b40,
    roughness: 0.88,
  });
  const workshopRoofMat = new THREE.MeshStandardMaterial({
    map: textures.slateTiles,
    color: style.workshopRoofHex,
    roughness: style.surfaceRoughness,
  });
  const millRoofMat = new THREE.MeshStandardMaterial({
    map: textures.slateTiles,
    color: style.millRoofHex,
    roughness: style.surfaceRoughness,
  });
  const windowDarkMat = new THREE.MeshStandardMaterial({
    color: 0x32404f,
    roughness: 0.25,
    metalness: 0.2,
  });
  const windowLitMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffb347,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });
  const lanternLitMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x567746, roughness: 0.95 });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xf4efe8,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const inkLineMat = new THREE.LineBasicMaterial({
    color: 0x3b2d26,
    transparent: true,
    opacity: 0.52,
  });

  disposables.push(
    stoneMat,
    timberMat,
    darkTimberMat,
    workshopRoofMat,
    millRoofMat,
    windowDarkMat,
    windowLitMat,
    lanternLitMat,
    hedgeMat,
    smokeMat,
    inkLineMat,
  );

  // Per-palette cached materials
  const plasterMats = style.plasterSwatches.map((hex) => {
    const m = new THREE.MeshStandardMaterial({
      map: style.useGouachePaper ? textures.gouachePaper : textures.plaster,
      color: hex,
      roughness: style.surfaceRoughness,
    });
    disposables.push(m);
    return m;
  });

  const cottageRoofMats = style.cottageRoofSwatches.map((hex) => {
    const m = new THREE.MeshStandardMaterial({
      map: textures.clayTiles,
      color: hex,
      roughness: style.surfaceRoughness,
    });
    disposables.push(m);
    return m;
  });

  const doorColors = [0x8b4432, 0x3f5e78, 0x4b6e4e, 0x8f6b32, 0x6f4656];
  const doorMats = doorColors.map((hex) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85 });
    disposables.push(m);
    return m;
  });

  const smokeGeo = new THREE.SphereGeometry(0.11, 8, 6);
  disposables.push(smokeGeo);

  let waterwheels: Array<{ mesh: THREE.Object3D; active: boolean }> = [];
  let smokePuffs: SmokePuff[] = [];
  let dynamicGeos: THREE.BufferGeometry[] = [];

  const maybeAddInk = (mesh: THREE.Mesh) => {
    if (!style.inkOutlines) return;
    const edges = new THREE.EdgesGeometry(mesh.geometry, 26);
    dynamicGeos.push(edges);
    const line = new THREE.LineSegments(edges, inkLineMat);
    mesh.add(line);
  };

  const tagClickable = (obj: THREE.Object3D, buildingId: number) => {
    obj.traverse((child) => {
      child.userData.entityRef = { kind: 'building', id: buildingId };
    });
  };

  const sync = (buildings: BuildingView[], tiles: TileData[]) => {
    root.clear();
    for (const g of dynamicGeos) g.dispose();
    dynamicGeos = [];
    waterwheels = [];
    smokePuffs = [];

    for (const b of buildings) {
      const wx = tileToWorldX(b.tile.x);
      const wz = tileToWorldZ(b.tile.z);
      const wy = sampleHeight(tiles, wx, wz);

      const group = new THREE.Group();
      group.position.set(wx, wy - 0.03, wz);
      // Slight handcrafted organic angle imperfection
      const jitterRot = (seeded(b.seed, 1) - 0.5) * style.imperfection * 2.2;
      group.rotation.y = b.facing + jitterRot;

      const winMat = b.lit ? windowLitMat : windowDarkMat;
      const hs = style.buildingHeightScale;
      const rp = style.roofPitchScale;

      if (b.kind === 'mill') {
        buildOldMill(group, b, hs, rp, winMat);
      } else if (b.state === 'site') {
        buildConstructionSite(group, b, hs);
      } else if (b.kind === 'cottage') {
        buildCottage(group, b, hs, rp, winMat);
      } else if (b.kind === 'workshop') {
        buildWorkshop(group, b, hs, rp, winMat);
      }

      // Warm doorway lantern & subtle warm night light pool for occupied buildings
      if (b.lit) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), lanternLitMat);
        dynamicGeos.push(lamp.geometry);
        lamp.position.set(0.24, 0.42 * hs, 0.48);
        group.add(lamp);

        // Warm glow disc cast onto the lane/yard outside lit homes
        const glowGeo = new THREE.CircleGeometry(1.15, 16);
        glowGeo.rotateX(-Math.PI / 2);
        dynamicGeos.push(glowGeo);
        const glowMat = new THREE.MeshBasicMaterial({
          color: 0xffb85c,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        });
        disposables.push(glowMat);
        const glow = new THREE.Mesh(glowGeo, glowMat);
        glow.position.set(0, 0.08, 0.25);
        group.add(glow);
      }

      tagClickable(group, b.id);
      root.add(group);
    }
  };

  const addSmokeSource = (parent: THREE.Group, localPos: THREE.Vector3, seed: number) => {
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      puff.position.copy(localPos);
      parent.add(puff);
      smokePuffs.push({
        mesh: puff,
        origin: localPos.clone(),
        phase: (i / 3) + seeded(seed, 50 + i) * 0.3,
      });
    }
  };

  const buildConstructionSite = (group: THREE.Group, b: BuildingView, hs: number) => {
    const p = Math.max(0.12, b.progress);
    const w = b.kind === 'workshop' ? 0.92 : 0.78;
    const d = b.kind === 'workshop' ? 0.78 : 0.7;

    // Stone foundation plinth
    const foundGeo = new THREE.BoxGeometry(w, 0.14, d);
    dynamicGeos.push(foundGeo);
    const found = new THREE.Mesh(foundGeo, stoneMat);
    found.position.y = 0.07;
    found.castShadow = true;
    found.receiveShadow = true;
    group.add(found);

    // Rising timber corner posts & scaffolding
    const frameH = (0.28 + p * 0.56) * hs;
    const postGeo = new THREE.BoxGeometry(0.06, frameH, 0.06);
    dynamicGeos.push(postGeo);
    for (const sx of [-w * 0.44, w * 0.44]) {
      for (const sz of [-d * 0.44, d * 0.44]) {
        const post = new THREE.Mesh(postGeo, timberMat);
        post.position.set(sx, 0.14 + frameH / 2, sz);
        post.castShadow = true;
        group.add(post);
      }
    }

    // Partially raised walls as progress crosses 40%
    if (p > 0.35) {
      const wallH = ((p - 0.35) / 0.65) * 0.52 * hs;
      const wallGeo = new THREE.BoxGeometry(w * 0.9, wallH, d * 0.9);
      dynamicGeos.push(wallGeo);
      const wall = new THREE.Mesh(wallGeo, plasterMats[b.seed % plasterMats.length]);
      wall.position.y = 0.14 + wallH / 2;
      wall.castShadow = true;
      group.add(wall);
    }

    // Stacked lumber pile beside site
    const stackGeo = new THREE.BoxGeometry(0.32, 0.1, 0.16);
    dynamicGeos.push(stackGeo);
    const stack = new THREE.Mesh(stackGeo, timberMat);
    stack.position.set(w * 0.58, 0.05, 0.15);
    stack.rotation.y = 0.25;
    stack.castShadow = true;
    group.add(stack);
  };

  const buildCottage = (
    group: THREE.Group,
    b: BuildingView,
    hs: number,
    rp: number,
    winMat: THREE.Material,
  ) => {
    const plasterMat = plasterMats[b.seed % plasterMats.length];
    const roofMat = cottageRoofMats[b.seed % cottageRoofMats.length];
    const doorMat = doorMats[b.seed % doorMats.length];

    const w = 0.78 + seeded(b.seed, 2) * 0.14;
    const d = 0.66 + seeded(b.seed, 3) * 0.12;
    const wallH = (b.stage >= 3 ? 0.92 : 0.56) * hs;
    const roofH = 0.38 * rp * hs;

    // Stone foundation
    const foundGeo = new THREE.BoxGeometry(w + 0.05, 0.14, d + 0.05);
    dynamicGeos.push(foundGeo);
    const found = new THREE.Mesh(foundGeo, stoneMat);
    found.position.y = 0.07;
    found.castShadow = true;
    found.receiveShadow = true;
    group.add(found);

    // Main plaster body
    const bodyGeo = new THREE.BoxGeometry(w, wallH, d);
    dynamicGeos.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, plasterMat);
    body.position.y = 0.14 + wallH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    maybeAddInk(body);
    group.add(body);

    // Timber belt band when accreted to Stage 3 (second storey)
    if (b.stage >= 3) {
      const bandGeo = new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04);
      dynamicGeos.push(bandGeo);
      const band = new THREE.Mesh(bandGeo, darkTimberMat);
      band.position.y = 0.14 + wallH * 0.52;
      group.add(band);
    }

    // Pitched clay-tile roof with overhanging eaves
    const roofGeo = createGableRoofGeometry(w + 0.18, roofH, d + 0.18);
    dynamicGeos.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 0.14 + wallH - 0.01;
    roof.rotation.z = (seeded(b.seed, 4) - 0.5) * style.imperfection;
    roof.castShadow = true;
    roof.receiveShadow = true;
    maybeAddInk(roof);
    group.add(roof);

    // Recessed front door
    const doorGeo = new THREE.BoxGeometry(0.16, 0.3 * hs, 0.05);
    dynamicGeos.push(doorGeo);
    const door = new THREE.Mesh(doorGeo, doorMat);
    door.position.set(0, 0.14 + 0.15 * hs, d / 2 + 0.015);
    group.add(door);

    // Windows (front + sides + upper storey if Stage 3)
    const winGeo = new THREE.BoxGeometry(0.13, 0.14 * hs, 0.04);
    dynamicGeos.push(winGeo);
    const winPositions: Array<[number, number, number, number]> = [
      [-w * 0.28, 0.14 + 0.28 * hs, d / 2 + 0.012, 0],
      [w * 0.28, 0.14 + 0.28 * hs, d / 2 + 0.012, 0],
      [w / 2 + 0.012, 0.14 + 0.28 * hs, 0, Math.PI / 2],
      [-w / 2 - 0.012, 0.14 + 0.28 * hs, 0, Math.PI / 2],
    ];
    if (b.stage >= 3) {
      winPositions.push(
        [-w * 0.22, 0.14 + 0.7 * hs, d / 2 + 0.012, 0],
        [w * 0.22, 0.14 + 0.7 * hs, d / 2 + 0.012, 0],
      );
    }
    for (const [wx, wy, wz, ry] of winPositions) {
      const win = new THREE.Mesh(winGeo, winMat);
      win.position.set(wx, wy, wz);
      win.rotation.y = ry;
      group.add(win);
    }

    // Stage 2+ Accretion: Front timber porch + chimney + garden hedge
    if (b.stage >= 2) {
      const porchRoofGeo = new THREE.BoxGeometry(0.34, 0.05, 0.24);
      const porchPostGeo = new THREE.BoxGeometry(0.035, 0.34 * hs, 0.035);
      const chimneyGeo = new THREE.BoxGeometry(0.14, 0.36 * hs, 0.14);
      const hedgeGeo = new THREE.BoxGeometry(0.28, 0.12, 0.12);
      dynamicGeos.push(porchRoofGeo, porchPostGeo, chimneyGeo, hedgeGeo);

      const porchRoof = new THREE.Mesh(porchRoofGeo, roofMat);
      porchRoof.position.set(0, 0.14 + 0.35 * hs, d / 2 + 0.12);
      porchRoof.rotation.x = 0.28;
      porchRoof.castShadow = true;
      group.add(porchRoof);

      for (const px of [-0.14, 0.14]) {
        const post = new THREE.Mesh(porchPostGeo, darkTimberMat);
        post.position.set(px, 0.14 + 0.17 * hs, d / 2 + 0.21);
        group.add(post);
      }

      const chimney = new THREE.Mesh(chimneyGeo, stoneMat);
      const cx = w * 0.26;
      const cy = 0.14 + wallH + roofH * 0.65;
      chimney.position.set(cx, cy, -d * 0.16);
      chimney.castShadow = true;
      group.add(chimney);

      if (b.smokeActive) {
        addSmokeSource(group, new THREE.Vector3(cx, cy + 0.2 * hs, -d * 0.16), b.seed);
      }

      const hedge = new THREE.Mesh(hedgeGeo, hedgeMat);
      hedge.position.set(-w * 0.32, 0.08, d / 2 + 0.12);
      group.add(hedge);
    }
  };

  const buildWorkshop = (
    group: THREE.Group,
    b: BuildingView,
    hs: number,
    rp: number,
    winMat: THREE.Material,
  ) => {
    const w = 1.02;
    const d = 0.78;
    const wallH = 0.62 * hs;
    const roofH = 0.36 * rp * hs;

    const foundGeo = new THREE.BoxGeometry(w + 0.06, 0.16, d + 0.06);
    const bodyGeo = new THREE.BoxGeometry(w, wallH, d);
    const roofGeo = createGableRoofGeometry(w + 0.18, roofH, d + 0.18);
    const doorGeo = new THREE.BoxGeometry(0.34, 0.38 * hs, 0.05);
    const winGeo = new THREE.BoxGeometry(0.2, 0.16 * hs, 0.04);
    dynamicGeos.push(foundGeo, bodyGeo, roofGeo, doorGeo, winGeo);

    const found = new THREE.Mesh(foundGeo, stoneMat);
    found.position.y = 0.08;
    found.castShadow = true;
    group.add(found);

    const body = new THREE.Mesh(bodyGeo, timberMat);
    body.position.y = 0.16 + wallH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    maybeAddInk(body);
    group.add(body);

    const roof = new THREE.Mesh(roofGeo, workshopRoofMat);
    roof.position.y = 0.16 + wallH - 0.01;
    roof.castShadow = true;
    maybeAddInk(roof);
    group.add(roof);

    const door = new THREE.Mesh(doorGeo, darkTimberMat);
    door.position.set(-0.18, 0.16 + 0.19 * hs, d / 2 + 0.015);
    group.add(door);

    const win1 = new THREE.Mesh(winGeo, winMat);
    win1.position.set(0.24, 0.16 + 0.32 * hs, d / 2 + 0.015);
    group.add(win1);

    const win2 = new THREE.Mesh(winGeo, winMat);
    win2.position.set(w / 2 + 0.015, 0.16 + 0.32 * hs, 0);
    win2.rotation.y = Math.PI / 2;
    group.add(win2);

    // Timber stack outside
    const lumberGeo = new THREE.BoxGeometry(0.32, 0.14, 0.18);
    dynamicGeos.push(lumberGeo);
    const lumber = new THREE.Mesh(lumberGeo, darkTimberMat);
    lumber.position.set(w * 0.56, 0.07, -0.18);
    lumber.castShadow = true;
    group.add(lumber);

    if (b.stage >= 2) {
      const shedGeo = new THREE.BoxGeometry(0.34, 0.36 * hs, 0.44);
      const chimGeo = new THREE.BoxGeometry(0.16, 0.48 * hs, 0.16);
      dynamicGeos.push(shedGeo, chimGeo);

      const shed = new THREE.Mesh(shedGeo, darkTimberMat);
      shed.position.set(-w * 0.62, 0.18 * hs, -0.05);
      shed.castShadow = true;
      group.add(shed);

      const chim = new THREE.Mesh(chimGeo, stoneMat);
      const cy = 0.16 + wallH + roofH * 0.62;
      chim.position.set(w * 0.3, cy, -d * 0.2);
      chim.castShadow = true;
      group.add(chim);

      if (b.smokeActive) {
        addSmokeSource(group, new THREE.Vector3(w * 0.3, cy + 0.26 * hs, -d * 0.2), b.seed);
      }
    }
  };

  const buildOldMill = (
    group: THREE.Group,
    b: BuildingView,
    hs: number,
    rp: number,
    winMat: THREE.Material,
  ) => {
    const w = 1.24;
    const d = 0.96;
    const lowerH = 0.52 * hs;
    const upperH = 0.5 * hs;
    const roofH = 0.48 * rp * hs;

    const lowerGeo = new THREE.BoxGeometry(w, lowerH, d);
    const upperGeo = new THREE.BoxGeometry(w * 0.94, upperH, d * 0.94);
    const roofGeo = createGableRoofGeometry(w + 0.2, roofH, d + 0.22);
    const chimGeo = new THREE.BoxGeometry(0.2, 0.62 * hs, 0.2);
    const winGeo = new THREE.BoxGeometry(0.16, 0.18 * hs, 0.04);
    dynamicGeos.push(lowerGeo, upperGeo, roofGeo, chimGeo, winGeo);

    const lower = new THREE.Mesh(lowerGeo, stoneMat);
    lower.position.y = lowerH / 2;
    lower.castShadow = true;
    lower.receiveShadow = true;
    maybeAddInk(lower);
    group.add(lower);

    const upper = new THREE.Mesh(upperGeo, timberMat);
    upper.position.y = lowerH + upperH / 2;
    upper.castShadow = true;
    upper.receiveShadow = true;
    maybeAddInk(upper);
    group.add(upper);

    const roof = new THREE.Mesh(roofGeo, millRoofMat);
    roof.position.y = lowerH + upperH - 0.01;
    roof.castShadow = true;
    maybeAddInk(roof);
    group.add(roof);

    const chim = new THREE.Mesh(chimGeo, stoneMat);
    const cy = lowerH + upperH + roofH * 0.55;
    chim.position.set(-w * 0.32, cy, -d * 0.24);
    chim.castShadow = true;
    group.add(chim);

    if (b.smokeActive) {
      addSmokeSource(group, new THREE.Vector3(-w * 0.32, cy + 0.34 * hs, -d * 0.24), b.seed);
    }

    // Mill windows
    for (const [wx, wy, wz, ry] of [
      [-0.25, lowerH + upperH * 0.5, d * 0.47 + 0.01, 0],
      [0.25, lowerH + upperH * 0.5, d * 0.47 + 0.01, 0],
      [0, lowerH * 0.52, -d * 0.5 - 0.01, 0],
      [-w * 0.5 - 0.01, lowerH + upperH * 0.5, 0, Math.PI / 2],
    ] as Array<[number, number, number, number]>) {
      const win = new THREE.Mesh(winGeo, winMat);
      win.position.set(wx, wy, wz);
      win.rotation.y = ry;
      group.add(win);
    }

    // Iconic wooden waterwheel on the river-facing side (+Z in mill local space because facing = +PI/2)
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, 0.34, d * 0.58);

    const rimGeo = new THREE.TorusGeometry(0.42, 0.045, 7, 16);
    const spokeGeo = new THREE.BoxGeometry(0.82, 0.04, 0.06);
    const paddleGeo = new THREE.BoxGeometry(0.05, 0.14, 0.22);
    dynamicGeos.push(rimGeo, spokeGeo, paddleGeo);

    const rim = new THREE.Mesh(rimGeo, darkTimberMat);
    rim.castShadow = true;
    wheelGroup.add(rim);

    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(spokeGeo, darkTimberMat);
      spoke.rotation.z = (i * Math.PI) / 4;
      wheelGroup.add(spoke);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const paddle = new THREE.Mesh(paddleGeo, timberMat);
      paddle.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
      paddle.rotation.z = a;
      wheelGroup.add(paddle);
    }

    group.add(wheelGroup);
    waterwheels.push({ mesh: wheelGroup, active: b.state === 'occupied' });
  };

  return {
    root,
    sync,
    update(dt: number, timeSec: number, reducedMotion: boolean) {
      if (reducedMotion) return;
      for (const ww of waterwheels) {
        // Active mill turns steadily; abandoned mill rests still (honest presentation)
        if (ww.active) {
          ww.mesh.rotation.z -= dt * 1.1;
        }
      }
      for (const puff of smokePuffs) {
        const t = (timeSec * 0.28 + puff.phase) % 1;
        puff.mesh.position.set(
          puff.origin.x + Math.sin(t * 5 + puff.phase * 8) * 0.09,
          puff.origin.y + t * 0.95,
          puff.origin.z + t * 0.22,
        );
        const s = 0.55 + t * 1.35;
        puff.mesh.scale.setScalar(s);
      }
    },
    dispose() {
      for (const g of dynamicGeos) g.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
