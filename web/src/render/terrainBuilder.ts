import * as THREE from 'three';
import { MAP_SIZE, TileCoord, TileData } from '../bridge/types';
import { BRIDGE_TILES, riverCenterX } from '../bridge/valleyMap';
import { VisualStyleConfig } from './styles';
import { TextureLibrary } from './textures';

/** Convert tile coordinate (0..47) to centered world X/Z (-23.5..+23.5). */
export function tileToWorldX(x: number): number {
  return x - MAP_SIZE / 2 + 0.5;
}

export function tileToWorldZ(z: number): number {
  return z - MAP_SIZE / 2 + 0.5;
}

export function worldToTile(wx: number, wz: number): TileCoord {
  return {
    x: Math.floor(wx + MAP_SIZE / 2),
    z: Math.floor(wz + MAP_SIZE / 2),
  };
}

export function sampleHeight(tiles: TileData[], wx: number, wz: number): number {
  const gx = wx + MAP_SIZE / 2 - 0.5;
  const gz = wz + MAP_SIZE / 2 - 0.5;
  const x0 = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(gx)));
  const z0 = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(gz)));
  const x1 = Math.min(MAP_SIZE - 1, x0 + 1);
  const z1 = Math.min(MAP_SIZE - 1, z0 + 1);
  const fx = Math.max(0, Math.min(1, gx - x0));
  const fz = Math.max(0, Math.min(1, gz - z0));

  const h00 = tiles[z0 * MAP_SIZE + x0].height;
  const h10 = tiles[z0 * MAP_SIZE + x1].height;
  const h01 = tiles[z1 * MAP_SIZE + x0].height;
  const h11 = tiles[z1 * MAP_SIZE + x1].height;

  const h0 = h00 + (h10 - h00) * fx;
  const h1 = h01 + (h11 - h01) * fx;
  return h0 + (h1 - h0) * fz;
}

export interface TerrainVisuals {
  root: THREE.Group;
  groundMesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  mistGroup: THREE.Group;
  roadsGroup: THREE.Group;
  designationsGroup: THREE.Group;
  rebuildRoadsAndDesignations(tiles: TileData[], currentTick: number): void;
  update(timeSec: number, timeOfDay: number): void;
  dispose(): void;
}

export function buildTerrainVisuals(
  tiles: TileData[],
  style: VisualStyleConfig,
  textures: TextureLibrary,
): TerrainVisuals {
  const root = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  // 1. Smooth 48x48 valley heightfield mesh (subdivided to 96x96 for organic non-grid hills)
  const segs = MAP_SIZE * 2;
  const geom = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, segs, segs);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cMeadowLow = new THREE.Color(style.meadowLowHex);
  const cMeadowHigh = new THREE.Color(style.meadowHighHex);
  const cForest = new THREE.Color(style.forestFloorHex);
  const cRock = new THREE.Color(style.rockHex);
  const cBank = new THREE.Color(0xb6a485);
  const cRiverbed = new THREE.Color(style.waterDeepHex).multiplyScalar(0.55);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i);
    const h = sampleHeight(tiles, wx, wz);
    pos.setY(i, h);

    const tc = worldToTile(wx, wz);
    const tx = Math.max(0, Math.min(MAP_SIZE - 1, tc.x));
    const tz = Math.max(0, Math.min(MAP_SIZE - 1, tc.z));
    const tile = tiles[tz * MAP_SIZE + tx];

    const hNorm = Math.max(0, Math.min(1, (h - 0.3) / 3.2));
    tmpColor.copy(cMeadowLow).lerp(cMeadowHigh, hNorm);

    if (tile.terrain === 'forest') {
      tmpColor.lerp(cForest, 0.72);
    } else if (h > 3.2 || tile.terrain === 'rock') {
      const rockT = Math.max(0, Math.min(1, (h - 2.9) / 1.3));
      tmpColor.lerp(cRock, rockT * 0.85);
    }

    // Riverbank pebble & riverbed tinting
    if (h < 0.05) {
      tmpColor.copy(cRiverbed);
    } else if (h < 0.36) {
      const bankT = 1 - (h - 0.05) / 0.31;
      tmpColor.lerp(cBank, bankT * 0.65);
    }

    // Gentle subtle organic noise variation so no two patches feel uniform
    const organic = (Math.sin(wx * 0.65 + wz * 0.41) * Math.cos(wz * 0.53 - wx * 0.27)) * 0.035;
    tmpColor.offsetHSL(organic * 0.25, organic * 0.4, organic * 0.65);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  disposables.push(geom);

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: style.useGouachePaper ? textures.gouachePaper : textures.meadowFelt,
    roughness: style.surfaceRoughness,
    metalness: 0.02,
  });
  disposables.push(terrainMat);

  const groundMesh = new THREE.Mesh(geom, terrainMat);
  groundMesh.receiveShadow = true;
  groundMesh.castShadow = false;
  groundMesh.name = 'valley-ground';
  root.add(groundMesh);

  // 2. World Boundary Treatment (Plinth vs Parchment Fade vs Continuous Hills)
  buildBoundary(root, tiles, style, textures, disposables);

  // 3. River Water Surface + Dawn Mist
  const waterGeom = new THREE.PlaneGeometry(MAP_SIZE - 0.12, MAP_SIZE - 0.12, 64, 64);
  waterGeom.rotateX(-Math.PI / 2);
  disposables.push(waterGeom);

  const waterMat = new THREE.MeshStandardMaterial({
    color: style.waterShallowHex,
    roughness: style.waterGloss,
    metalness: 0.12,
    transparent: true,
    opacity: 0.84,
    bumpMap: textures.waterRipples,
    bumpScale: 0.05,
  });
  disposables.push(waterMat);

  const waterMesh = new THREE.Mesh(waterGeom, waterMat);
  waterMesh.position.y = -0.08;
  waterMesh.receiveShadow = true;
  root.add(waterMesh);

  // Dawn river mist ribbons
  const mistGroup = new THREE.Group();
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xf7efe4,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  disposables.push(mistMat);

  const mistPlaneGeo = new THREE.CircleGeometry(2.6, 16);
  mistPlaneGeo.rotateX(-Math.PI / 2);
  disposables.push(mistPlaneGeo);

  for (let z = 3; z < MAP_SIZE - 3; z += 4) {
    const rx = tileToWorldX(riverCenterX(z));
    const rz = tileToWorldZ(z);
    const puff = new THREE.Mesh(mistPlaneGeo, mistMat);
    puff.position.set(rx + Math.sin(z) * 0.4, 0.16 + (z % 3) * 0.06, rz);
    puff.scale.set(1.1, 1, 1.8);
    mistGroup.add(puff);
  }
  root.add(mistGroup);

  // 4. Old Stone Bridge across the river + natural riverbank stones & meadow detail
  buildStoneBridge(root, tiles, style, textures, disposables);
  buildRiverbankDetails(root, tiles, disposables);

  // 5. Dynamic Roads & Designations groups
  const roadsGroup = new THREE.Group();
  const designationsGroup = new THREE.Group();
  root.add(roadsGroup);
  root.add(designationsGroup);

  // Shared materials for roads & designations
  const countryRoadMat = new THREE.MeshStandardMaterial({
    color: style.roadCountryHex,
    map: textures.gravelRoad,
    roughness: 0.92,
    metalness: 0.02,
  });
  const laneRoadMat = new THREE.MeshStandardMaterial({
    color: style.roadLaneHex,
    map: textures.gravelRoad,
    roughness: 0.9,
    metalness: 0.02,
  });
  const roadEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x9b8e78,
    roughness: 0.95,
  });
  const homesWashMat = new THREE.MeshStandardMaterial({
    color: 0xe6b87c,
    roughness: 0.95,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const workWashMat = new THREE.MeshStandardMaterial({
    color: 0x8b9eb3,
    roughness: 0.95,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const greenWashMat = new THREE.MeshStandardMaterial({
    color: 0x6ba65c,
    roughness: 0.95,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const chalkMat = new THREE.MeshStandardMaterial({
    color: 0xf4ebd6,
    roughness: 0.95,
    transparent: true,
    opacity: 0.78,
  });
  const stakeMat = new THREE.MeshStandardMaterial({
    color: 0x805b3a,
    roughness: 0.9,
  });

  disposables.push(
    countryRoadMat,
    laneRoadMat,
    roadEdgeMat,
    homesWashMat,
    workWashMat,
    greenWashMat,
    chalkMat,
    stakeMat,
  );

  // Seamless connected road geometry (eliminates grid-tile seams)
  const roadCenterGeo = new THREE.BoxGeometry(0.84, 0.085, 0.84);
  const roadArmXGeo = new THREE.BoxGeometry(0.62, 0.084, 0.76);
  const roadArmZGeo = new THREE.BoxGeometry(0.76, 0.084, 0.62);
  const roadShoulderGeo = new THREE.BoxGeometry(1.06, 0.055, 1.06);
  const washGeo = new THREE.PlaneGeometry(0.88, 0.88);
  washGeo.rotateX(-Math.PI / 2);
  const stakeGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.24, 6);
  const chalkBarGeo = new THREE.BoxGeometry(0.82, 0.022, 0.04);
  disposables.push(roadCenterGeo, roadArmXGeo, roadArmZGeo, roadShoulderGeo, washGeo, stakeGeo, chalkBarGeo);

  const hasRoadAt = (list: TileData[], x: number, z: number): boolean => {
    if (x < 0 || x >= MAP_SIZE || z < 0 || z >= MAP_SIZE) return false;
    return list[z * MAP_SIZE + x].road !== 'none';
  };

  const rebuildRoadsAndDesignations = (currentTiles: TileData[], currentTick: number) => {
    roadsGroup.clear();
    designationsGroup.clear();

    for (const t of currentTiles) {
      const wx = tileToWorldX(t.x);
      const wz = tileToWorldZ(t.z);

      if (t.road === 'country' || t.road === 'lane') {
        const y = sampleHeight(currentTiles, wx, wz);
        const ageTicks = Math.max(0, currentTick - t.roadBuiltTick);
        const popScale = t.road === 'lane' && t.roadBuiltTick > 0 ? Math.min(1, 0.35 + ageTicks * 0.25) : 1;
        const surfMat = t.road === 'country' ? countryRoadMat : laneRoadMat;

        const shoulder = new THREE.Mesh(roadShoulderGeo, roadEdgeMat);
        shoulder.position.set(wx, y + 0.014, wz);
        shoulder.scale.set(popScale, 1, popScale);
        shoulder.receiveShadow = true;
        roadsGroup.add(shoulder);

        const surface = new THREE.Mesh(roadCenterGeo, surfMat);
        surface.position.set(wx, y + 0.038, wz);
        surface.scale.set(popScale, 1, popScale);
        surface.receiveShadow = true;
        surface.userData.entityRef = { kind: 'tile', x: t.x, z: t.z };
        roadsGroup.add(surface);

        // Seamless connectors to neighbouring roads so streets read as continuous ribbons
        if (hasRoadAt(currentTiles, t.x + 1, t.z) || t.x === MAP_SIZE - 1) {
          const arm = new THREE.Mesh(roadArmXGeo, surfMat);
          arm.position.set(wx + 0.34, y + 0.037, wz);
          arm.receiveShadow = true;
          roadsGroup.add(arm);
        }
        if (hasRoadAt(currentTiles, t.x - 1, t.z) || t.x === 0) {
          const arm = new THREE.Mesh(roadArmXGeo, surfMat);
          arm.position.set(wx - 0.34, y + 0.037, wz);
          arm.receiveShadow = true;
          roadsGroup.add(arm);
        }
        if (hasRoadAt(currentTiles, t.x, t.z + 1)) {
          const arm = new THREE.Mesh(roadArmZGeo, surfMat);
          arm.position.set(wx, y + 0.037, wz + 0.34);
          arm.receiveShadow = true;
          roadsGroup.add(arm);
        }
        if (hasRoadAt(currentTiles, t.x, t.z - 1)) {
          const arm = new THREE.Mesh(roadArmZGeo, surfMat);
          arm.position.set(wx, y + 0.037, wz - 0.34);
          arm.receiveShadow = true;
          roadsGroup.add(arm);
        }

        // Occasional rustic wooden fence posts along the country road
        if (t.road === 'country' && t.x % 5 === 2 && t.x < 23) {
          const post = new THREE.Mesh(stakeGeo, stakeMat);
          post.position.set(wx, y + 0.14, wz - 0.62);
          post.castShadow = true;
          roadsGroup.add(post);
        }
      }

      if (t.designation !== 'none' && t.buildingId === null) {
        const y = sampleHeight(currentTiles, wx, wz);
        const washMat =
          t.designation === 'homes'
            ? homesWashMat
            : t.designation === 'work'
              ? workWashMat
              : greenWashMat;

        const wash = new THREE.Mesh(washGeo, washMat);
        wash.position.set(wx, y + 0.055, wz);
        wash.userData.entityRef = { kind: 'tile', x: t.x, z: t.z };
        designationsGroup.add(wash);

        if (t.designation === 'homes' || t.designation === 'work') {
          // Chalky lot outline + wooden corner stakes (handcrafted, non-spreadsheet feel)
          const offsets: Array<[number, number, number]> = [
            [0, 0.42, 0],
            [0, -0.42, 0],
            [0.42, 0, Math.PI / 2],
            [-0.42, 0, Math.PI / 2],
          ];
          for (const [ox, oz, rot] of offsets) {
            const bar = new THREE.Mesh(chalkBarGeo, chalkMat);
            bar.position.set(wx + ox, y + 0.065, wz + oz);
            bar.rotation.y = rot;
            designationsGroup.add(bar);
          }
          const corners: Array<[number, number]> = [
            [-0.41, -0.41],
            [0.41, -0.41],
            [-0.41, 0.41],
            [0.41, 0.41],
          ];
          for (const [cx, cz] of corners) {
            const stake = new THREE.Mesh(stakeGeo, stakeMat);
            stake.position.set(wx + cx, y + 0.12, wz + cz);
            stake.castShadow = true;
            designationsGroup.add(stake);
          }
        }
      }
    }
  };

  rebuildRoadsAndDesignations(tiles, 0);

  return {
    root,
    groundMesh,
    waterMesh,
    mistGroup,
    roadsGroup,
    designationsGroup,
    rebuildRoadsAndDesignations,
    update(timeSec: number, timeOfDay: number) {
      // Gentle downstream river ripple scroll
      textures.waterRipples.offset.y = -timeSec * 0.085;
      textures.waterRipples.offset.x = Math.sin(timeSec * 0.25) * 0.03;

      // Dawn mist visibility peaks around dawn (timeOfDay ~ 0.25)
      const dawnDist = Math.abs(timeOfDay - 0.26);
      const mistOpacity = Math.max(0, 1 - dawnDist / 0.14) * 0.24;
      mistMat.opacity = mistOpacity;
      mistGroup.visible = mistOpacity > 0.01;
      if (mistGroup.visible) {
        mistGroup.position.x = Math.sin(timeSec * 0.22) * 0.45;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

function buildBoundary(
  root: THREE.Group,
  tiles: TileData[],
  style: VisualStyleConfig,
  textures: TextureLibrary,
  disposables: Array<{ dispose(): void }>,
): void {
  const half = MAP_SIZE / 2;

  if (style.boundaryMode === 'walnut_plinth') {
    // 1. Visible geological strata cut-edge skirts following the perimeter height profile
    const skirtBottom = -2.35;
    const strataMat = new THREE.MeshStandardMaterial({
      map: textures.strata,
      roughness: 0.92,
      metalness: 0.02,
    });
    disposables.push(strataMat);

    const buildEdgeSkirt = (side: 'north' | 'south' | 'west' | 'east') => {
      const steps = MAP_SIZE * 2;
      const verts: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const coord = -half + t * MAP_SIZE;
        let wx = 0;
        let wz = 0;
        if (side === 'south') {
          wx = coord;
          wz = half;
        } else if (side === 'north') {
          wx = half - t * MAP_SIZE;
          wz = -half;
        } else if (side === 'east') {
          wx = half;
          wz = half - t * MAP_SIZE;
        } else {
          wx = -half;
          wz = coord;
        }
        const topY = Math.max(-0.1, sampleHeight(tiles, wx, wz));
        verts.push(wx, topY, wz);
        uvs.push(t * 4, 0);
        verts.push(wx, skirtBottom, wz);
        uvs.push(t * 4, 1);

        if (i < steps) {
          const base = i * 2;
          indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
        }
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      disposables.push(g);
      const mesh = new THREE.Mesh(g, strataMat);
      mesh.receiveShadow = true;
      root.add(mesh);
    };

    buildEdgeSkirt('north');
    buildEdgeSkirt('south');
    buildEdgeSkirt('east');
    buildEdgeSkirt('west');

    // 2. Beveled dark-walnut wooden plinth frame
    const walnutMat = new THREE.MeshStandardMaterial({
      map: textures.walnut,
      color: 0x6d4b34,
      roughness: 0.52,
      metalness: 0.08,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xb89656,
      roughness: 0.35,
      metalness: 0.72,
    });
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0x1a1b20,
      roughness: 0.94,
      metalness: 0.02,
    });
    disposables.push(walnutMat, brassMat, tableMat);

    const upperBaseGeo = new THREE.BoxGeometry(MAP_SIZE + 1.4, 0.95, MAP_SIZE + 1.4);
    const lowerBaseGeo = new THREE.BoxGeometry(MAP_SIZE + 2.6, 0.75, MAP_SIZE + 2.6);
    const brassTrimGeo = new THREE.BoxGeometry(MAP_SIZE + 1.56, 0.11, MAP_SIZE + 1.56);
    const tableGeo = new THREE.PlaneGeometry(240, 240);
    tableGeo.rotateX(-Math.PI / 2);
    disposables.push(upperBaseGeo, lowerBaseGeo, brassTrimGeo, tableGeo);

    const upperBase = new THREE.Mesh(upperBaseGeo, walnutMat);
    upperBase.position.y = skirtBottom - 0.42;
    upperBase.receiveShadow = true;
    upperBase.castShadow = true;
    root.add(upperBase);

    const brassTrim = new THREE.Mesh(brassTrimGeo, brassMat);
    brassTrim.position.y = skirtBottom - 0.85;
    root.add(brassTrim);

    const lowerBase = new THREE.Mesh(lowerBaseGeo, walnutMat);
    lowerBase.position.y = skirtBottom - 1.24;
    lowerBase.receiveShadow = true;
    lowerBase.castShadow = true;
    root.add(lowerBase);

    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.y = skirtBottom - 1.63;
    table.receiveShadow = true;
    root.add(table);
  } else if (style.boundaryMode === 'parchment_fade') {
    // Clean pale parchment paper mount beneath the painted diorama
    const mountGeo = new THREE.BoxGeometry(MAP_SIZE + 0.4, 1.8, MAP_SIZE + 0.4);
    const mountMat = new THREE.MeshStandardMaterial({
      color: 0xd9ccb4,
      map: textures.gouachePaper,
      roughness: 0.96,
    });
    disposables.push(mountGeo, mountMat);
    const mount = new THREE.Mesh(mountGeo, mountMat);
    mount.position.y = -1.05;
    mount.receiveShadow = true;
    root.add(mount);
  } else {
    // Continuous rolling foothills extending beyond the 48x48 valley
    const outerGeo = new THREE.PlaneGeometry(210, 210, 84, 84);
    outerGeo.rotateX(-Math.PI / 2);
    const pos = outerGeo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const cLow = new THREE.Color(style.meadowLowHex).multiplyScalar(0.92);
    const cHill = new THREE.Color(style.forestFloorHex).multiplyScalar(0.88);
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const inside = Math.abs(wx) < half - 0.6 && Math.abs(wz) < half - 0.6;
      if (inside) {
        pos.setY(i, -2.0);
        cTmp.copy(cLow);
      } else {
        const edgeDist = Math.max(Math.abs(wx) - half, Math.abs(wz) - half, 0);
        const clampedX = Math.max(-half, Math.min(half, wx));
        const clampedZ = Math.max(-half, Math.min(half, wz));
        const edgeH = sampleHeight(tiles, clampedX, clampedZ);
        const rolling =
          Math.sin(wx * 0.065) * Math.cos(wz * 0.058) * 3.8 +
          Math.sin(wx * 0.031 + wz * 0.029) * 5.2 +
          edgeDist * 0.08;
        const blend = Math.min(1, edgeDist / 12);
        const y = edgeH * (1 - blend) + Math.max(0.4, edgeH + rolling * blend) * blend;
        pos.setY(i, y);
        cTmp.copy(cLow).lerp(cHill, Math.min(1, Math.max(0, (y - 1.5) / 7)));
      }
      cols[i * 3] = cTmp.r;
      cols[i * 3 + 1] = cTmp.g;
      cols[i * 3 + 2] = cTmp.b;
    }
    outerGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    outerGeo.computeVertexNormals();
    const outerMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
    });
    disposables.push(outerGeo, outerMat);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.receiveShadow = true;
    root.add(outerMesh);
  }
}

function buildStoneBridge(
  root: THREE.Group,
  _tiles: TileData[],
  style: VisualStyleConfig,
  textures: TextureLibrary,
  disposables: Array<{ dispose(): void }>,
): void {
  const bridgeGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: 0xbdb4a5,
    roughness: 0.88,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.gravelRoad,
    color: style.roadCountryHex,
    roughness: 0.92,
  });
  disposables.push(stoneMat, deckMat);

  const centerX = (tileToWorldX(BRIDGE_TILES[0].x) + tileToWorldX(BRIDGE_TILES[BRIDGE_TILES.length - 1].x)) / 2;
  const centerZ = tileToWorldZ(BRIDGE_TILES[0].z);
  const spanLength = BRIDGE_TILES.length + 0.7;

  // Gently arched stone bridge deck + stone under-arch + river piers
  const deckGeo = new THREE.BoxGeometry(spanLength, 0.26, 1.44);
  const parapetGeo = new THREE.BoxGeometry(spanLength, 0.34, 0.16);
  const pierGeo = new THREE.BoxGeometry(0.48, 1.45, 1.54);
  const capstoneGeo = new THREE.BoxGeometry(0.32, 0.48, 0.26);
  const archSpanGeo = new THREE.BoxGeometry(spanLength * 0.92, 0.22, 1.36);
  disposables.push(deckGeo, parapetGeo, pierGeo, capstoneGeo, archSpanGeo);

  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(centerX, 0.54, centerZ);
  deck.castShadow = true;
  deck.receiveShadow = true;
  deck.userData.entityRef = { kind: 'landmark', id: 'bridge' };
  bridgeGroup.add(deck);

  const underArch = new THREE.Mesh(archSpanGeo, stoneMat);
  underArch.position.set(centerX, 0.36, centerZ);
  underArch.castShadow = true;
  bridgeGroup.add(underArch);

  for (const dz of [-0.64, 0.64]) {
    const parapet = new THREE.Mesh(parapetGeo, stoneMat);
    parapet.position.set(centerX, 0.78, centerZ + dz);
    parapet.castShadow = true;
    parapet.receiveShadow = true;
    parapet.userData.entityRef = { kind: 'landmark', id: 'bridge' };
    bridgeGroup.add(parapet);

    for (const dx of [-spanLength / 2 + 0.18, spanLength / 2 - 0.18]) {
      const cap = new THREE.Mesh(capstoneGeo, stoneMat);
      cap.position.set(centerX + dx, 0.85, centerZ + dz);
      cap.castShadow = true;
      bridgeGroup.add(cap);
    }
  }

  for (const dx of [-spanLength * 0.36, 0, spanLength * 0.36]) {
    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.position.set(centerX + dx, -0.16, centerZ);
    pier.castShadow = true;
    pier.receiveShadow = true;
    pier.userData.entityRef = { kind: 'landmark', id: 'bridge' };
    bridgeGroup.add(pier);
  }

  root.add(bridgeGroup);
}

function buildRiverbankDetails(
  root: THREE.Group,
  tiles: TileData[],
  disposables: Array<{ dispose(): void }>,
): void {
  const stoneGeo = new THREE.DodecahedronGeometry(0.18, 1);
  stoneGeo.scale(1.2, 0.62, 1.0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xa79f91,
    roughness: 0.92,
  });
  const reedGeo = new THREE.CylinderGeometry(0.015, 0.025, 0.36, 5);
  reedGeo.translate(0, 0.18, 0);
  const reedMat = new THREE.MeshStandardMaterial({
    color: 0x627c44,
    roughness: 0.95,
  });
  disposables.push(stoneGeo, stoneMat, reedGeo, reedMat);

  const rockPos: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const reedPos: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];

  for (let z = 2; z < MAP_SIZE - 2; z++) {
    const rcx = riverCenterX(z);
    for (const side of [-1, 1]) {
      const n = Math.sin(z * 19.3 + side * 7.1) * 43758.5453;
      const frac = n - Math.floor(n);
      if (frac > 0.62) {
        const bx = rcx + side * (1.85 + frac * 0.55);
        const wx = tileToWorldX(bx);
        const wz = tileToWorldZ(z + (frac - 0.5) * 0.6);
        const wy = sampleHeight(tiles, wx, wz);
        if (wy > -0.05 && wy < 0.45 && Math.abs(z - 24) > 2) {
          rockPos.push({ x: wx, y: wy + 0.02, z: wz, s: 0.65 + frac * 0.75, r: frac * 6.28 });
        }
      } else if (frac < 0.34) {
        const bx = rcx + side * (1.68 + frac * 0.4);
        const wx = tileToWorldX(bx);
        const wz = tileToWorldZ(z);
        const wy = sampleHeight(tiles, wx, wz);
        if (wy > -0.12 && wy < 0.32 && Math.abs(z - 24) > 2) {
          for (let k = 0; k < 3; k++) {
            reedPos.push({
              x: wx + (k - 1) * 0.12,
              y: wy - 0.02,
              z: wz + (k % 2) * 0.11,
              s: 0.8 + k * 0.18,
              r: k * 1.1,
            });
          }
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  if (rockPos.length > 0) {
    const rockInst = new THREE.InstancedMesh(stoneGeo, stoneMat, rockPos.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    rockPos.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.r, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    root.add(rockInst);
    disposables.push(rockInst);
  }

  if (reedPos.length > 0) {
    const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedPos.length);
    reedPos.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0.08, p.r, 0.06);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      reedInst.setMatrixAt(i, dummy.matrix);
    });
    reedInst.instanceMatrix.needsUpdate = true;
    root.add(reedInst);
    disposables.push(reedInst);
  }
}
