import { MAP_SIZE, TileCoord, TileData } from './types';

/**
 * Handcrafted 48×48 valley geography for "The Valley" (M1 Track V).
 * Deterministic and pure: produces the river, gentle hills, woodland groves,
 * open settlement meadow, 4-connected country road from West to East,
 * stone bridge spanning the river, and the Old Mill right on the riverbank.
 */

export const WEST_GATEWAY: TileCoord = { x: 0, z: 25 };
export const EAST_GATEWAY: TileCoord = { x: 47, z: 22 };

/** River center X as a smooth function of Z (0..47). */
export function riverCenterX(z: number): number {
  return (
    27.5 +
    Math.sin((z - 14) * 0.12) * 3.8 +
    Math.cos(z * 0.065) * 1.4 -
    (z - 24) * 0.05
  );
}

const bridgeCenterX = Math.round(riverCenterX(24));

/** Bridge tiles dynamically centered on the river at z=24 so piers stand in water. */
export const BRIDGE_TILES: TileCoord[] = [
  { x: bridgeCenterX - 2, z: 24 },
  { x: bridgeCenterX - 1, z: 24 },
  { x: bridgeCenterX, z: 24 },
  { x: bridgeCenterX + 1, z: 24 },
  { x: bridgeCenterX + 2, z: 24 },
];

/** Old Mill sits directly on the west bank of the river at z=20 so its waterwheel dips in. */
export const OLD_MILL_TILE: TileCoord = {
  x: Math.round(riverCenterX(20)) - 2,
  z: 20,
};

/** Country road Z as a function of X (0..47), crossing the river cleanly at z=24. */
export function countryRoadZ(x: number): number {
  if (x <= 12) {
    return Math.round(25 - Math.sin((x / 12) * Math.PI * 0.5) * 1.0);
  }
  if (x <= bridgeCenterX + 5) {
    return 24;
  }
  const t = (x - (bridgeCenterX + 5)) / (MAP_SIZE - 1 - (bridgeCenterX + 5));
  return Math.round(24 - t * 2.0);
}

function hash2(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  return (
    smoothNoise(x * 0.09, z * 0.09) * 0.62 +
    smoothNoise(x * 0.19 + 11.3, z * 0.19 + 4.7) * 0.28 +
    smoothNoise(x * 0.37 + 3.1, z * 0.37 + 19.2) * 0.1
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function generateValleyTiles(): TileData[] {
  const tiles: TileData[] = new Array(MAP_SIZE * MAP_SIZE);

  // Strictly 4-connected country road from x=0 to x=47
  const roadSet = new Set<string>();
  let prevZ = countryRoadZ(0);
  for (let x = 0; x < MAP_SIZE; x++) {
    const z = countryRoadZ(x);
    // Bridge any vertical step at this column so (x-1, prevZ) -> (x, prevZ) -> (x, z) is 4-connected
    while (prevZ !== z) {
      roadSet.add(`${x},${prevZ}`);
      prevZ += prevZ < z ? 1 : -1;
    }
    roadSet.add(`${x},${z}`);
  }

  const bridgeSet = new Set(BRIDGE_TILES.map((t) => `${t.x},${t.z}`));

  for (let z = 0; z < MAP_SIZE; z++) {
    const rcx = riverCenterX(z);
    const riverHalfWidth = 1.65 + Math.sin(z * 0.19 + 1.0) * 0.22;

    for (let x = 0; x < MAP_SIZE; x++) {
      const distRiver = Math.abs(x - rcx);
      const n = fbm(x, z);

      const nwHill =
        Math.exp(-((x - 7) ** 2 / 140 + (z - 7) ** 2 / 110)) * 4.4;
      const neHill =
        Math.exp(-((x - 41) ** 2 / 130 + (z - 8) ** 2 / 120)) * 4.9;
      const swKnoll =
        Math.exp(-((x - 6) ** 2 / 100 + (z - 40) ** 2 / 105)) * 3.1;
      const seRidge =
        Math.exp(-((x - 42) ** 2 / 140 + (z - 39) ** 2 / 130)) * 3.8;

      const meadowFlatten =
        1 -
        0.74 *
          Math.exp(-((x - 16) ** 2 / 115 + (z - 25) ** 2 / 100));

      let height = 0.68 + (nwHill + neHill + swKnoll + seRidge) + (n - 0.5) * 0.88 * meadowFlatten;

      const bankFactor = smoothstep(riverHalfWidth, riverHalfWidth + 4.4, distRiver);
      if (distRiver <= riverHalfWidth) {
        height = -0.58 - (1 - distRiver / riverHalfWidth) * 0.28;
      } else {
        height = 0.24 + (height - 0.24) * bankFactor;
      }

      const roadZ = countryRoadZ(x);
      const distRoad = Math.abs(z - roadZ);
      if (distRoad <= 2 && distRiver > riverHalfWidth) {
        const flatten = 1 - distRoad / 3;
        height = height * (1 - flatten * 0.45) + 0.78 * (flatten * 0.45);
      }

      // Flatten the Old Mill yard cleanly on the riverbank
      const distMill = Math.hypot(x - OLD_MILL_TILE.x, z - OLD_MILL_TILE.z);
      if (distMill <= 1.8 && x <= OLD_MILL_TILE.x + 0.5) {
        height = Math.max(0.46, height * 0.4 + 0.5 * 0.6);
      }

      const key = `${x},${z}`;
      const isBridge = bridgeSet.has(key);
      const isRoad = roadSet.has(key);

      let terrain: TileData['terrain'] = 'grass';
      if (distRiver <= riverHalfWidth) {
        terrain = 'water';
      } else if (height > 3.95) {
        terrain = 'rock';
      } else {
        const inNwWoods = Math.hypot(x - 10, z - 9) < 8.6 && n > 0.37;
        const inNeWoods = Math.hypot(x - 40, z - 10) < 9.5 && n > 0.36;
        const inSeWoods = Math.hypot(x - 41, z - 38) < 8.6 && n > 0.39;
        const inSwWoods = Math.hypot(x - 8, z - 39) < 7.4 && n > 0.41;
        const riverCopse =
          distRiver > riverHalfWidth + 0.9 &&
          distRiver < riverHalfWidth + 3.2 &&
          (z < 14 || z > 33) &&
          n > 0.48;
        if (
          (inNwWoods || inNeWoods || inSeWoods || inSwWoods || riverCopse) &&
          distRoad > 2 &&
          distMill > 2.6
        ) {
          terrain = 'forest';
        }
      }

      const road: TileData['road'] = isBridge
        ? 'bridge'
        : isRoad && terrain !== 'water'
          ? 'country'
          : 'none';

      tiles[z * MAP_SIZE + x] = {
        x,
        z,
        terrain: isBridge && distRiver <= riverHalfWidth ? 'water' : terrain,
        height: Number(height.toFixed(3)),
        road,
        roadBuiltTick: 0,
        designation: 'none',
        designatedTick: 0,
        footTraffic: road !== 'none' ? 0.35 : 0,
        buildingId: null,
      };
    }
  }

  return tiles;
}

export function tileIndex(x: number, z: number): number {
  return z * MAP_SIZE + x;
}

export function inBounds(x: number, z: number): boolean {
  return x >= 0 && x < MAP_SIZE && z >= 0 && z < MAP_SIZE;
}
