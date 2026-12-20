import {
  computeBuildingGeometry,
  loadFixture,
  mulberry32,
  pointInRect,
  riverCenterXAtZ,
  riverCenterline,
  saveFixture,
} from './fixture-helpers.mjs';

const fx = loadFixture();
const rng = mulberry32(fx.landscape.seed);
const randRange = (lo, hi) => lo + rng() * (hi - lo);
const line = riverCenterline(fx);

const trees = [];
const benches = [];
const lamps = [];
const hedgerows = [];

// Precompute building gate points so street trees never block a front path
const gatePoints = fx.buildings.map((b) => computeBuildingGeometry(b, fx).gatePoint);

// 1. Street trees (lime) on main-road verges every 14 m for x in [4,100], skipping [50,70], driveways & gates
let stIdx = 1;
for (let x = 4; x <= 100; x += 14) {
  if (x >= 50 && x <= 70) continue;
  for (const side of ['north', 'south']) {
    const z = side === 'north' ? 54.45 : 65.55;
    // Skip shopfront frontage on C01 (no street tree right in front of shop awning)
    if (side === 'north' && x >= 66 && x <= 80) continue;
    // Skip workshop yard entrance & mill drive
    if (side === 'north' && x >= 81 && x <= 87) continue;
    if (side === 'north' && x >= 99) continue;
    // Nudge slightly if a gate sits right at this x
    let tx = x;
    if (gatePoints.some(([gx, gz]) => Math.abs(gz - z) < 2.0 && Math.abs(gx - tx) < 3.0)) {
      tx = x + 4.5;
      if (tx >= 50 && tx <= 70) continue;
      if (gatePoints.some(([gx, gz]) => Math.abs(gz - z) < 2.0 && Math.abs(gx - tx) < 2.8)) continue;
    }
    trees.push({
      id: `T_ST_${stIdx++}`,
      kind: 'street_lime',
      x: Number(tx.toFixed(2)),
      z: Number(z.toFixed(2)),
      height: Number(randRange(fx.scale.streetTreeHeightMin, fx.scale.streetTreeHeightMax).toFixed(2)),
      crownRadius: Number(randRange(3.2, 4.4).toFixed(2)),
      seed: Math.floor(rng() * 100000),
    });
  }
}

// 2. Village Green G01 ([40,56] x [66,90]): 3 large oaks + 2 benches
const greenOaks = [
  { x: 43.2, z: 75.5 },
  { x: 52.8, z: 71.2 },
  { x: 49.5, z: 85.2 },
];
greenOaks.forEach((p, idx) => {
  trees.push({
    id: `T_G01_${idx + 1}`,
    kind: 'oak',
    x: p.x,
    z: p.z,
    height: Number(randRange(fx.scale.oakHeightMin, fx.scale.oakHeightMax).toFixed(2)),
    crownRadius: Number(randRange(5.0, 6.2).toFixed(2)),
    seed: Math.floor(rng() * 100000),
    parcelId: 'G01',
  });
});

benches.push(
  { id: 'BN_G01_1', x: 45.2, z: 78.2, facing: 'east', parcelId: 'G01' },
  { id: 'BN_G01_2', x: 51.0, z: 79.0, facing: 'west', parcelId: 'G01' }
);

// 3. Five willows along the P02 river bank (x east side of P02, just west of river bank)
const willowZs = [70, 79, 88, 97, 106];
willowZs.forEach((z, idx) => {
  const rcx = riverCenterXAtZ(z, line);
  const bankX = Number((rcx - fx.terrain.river.halfWidth - 2.6 - randRange(0, 1.4)).toFixed(2));
  trees.push({
    id: `T_WL_${idx + 1}`,
    kind: 'willow',
    x: bankX,
    z,
    height: Number(randRange(fx.scale.willowHeightMin, fx.scale.willowHeightMax).toFixed(2)),
    crownRadius: Number(randRange(3.8, 5.0).toFixed(2)),
    seed: Math.floor(rng() * 100000),
    parcelId: 'P02',
  });
});

// 4. Garden fruit trees per residential parcel (1-3 depending on state; R05 has explicit state-tagged entries)
for (const b of fx.buildings) {
  const parcel = fx.parcels.find((p) => p.id === b.parcelId);
  if (parcel.use !== 'res') continue;
  const geom = computeBuildingGeometry(b, fx);
  const expandedAdds = geom.additionsForState('expanded');
  const blocked = [geom.footprint, geom.frontPath, ...Object.values(expandedAdds)];

  const isFree = (tx, tz) => {
    if (tx < parcel.minX + 2.2 || tx > parcel.maxX - 2.2 || tz < parcel.minZ + 2.2 || tz > parcel.maxZ - 2.2) return false;
    for (const r of blocked) {
      if (pointInRect(tx, tz, r, 1.8)) return false;
    }
    return true;
  };

  if (b.id === 'R05') {
    // Showcase parcel R05: 1 sapling for 'new', 2 mature fruit trees for established/expanded/vacant
    trees.push(
      {
        id: 'T_R05_SAP',
        kind: 'sapling',
        x: 26.2,
        z: 84.5,
        height: 2.3,
        crownRadius: 0.9,
        seed: 50501,
        parcelId: 'R05',
        onlyWhenState: ['new'],
      },
      {
        id: 'T_R05_1',
        kind: 'fruit',
        x: 26.2,
        z: 84.5,
        height: 4.9,
        crownRadius: 2.1,
        seed: 50502,
        parcelId: 'R05',
        onlyWhenState: ['established', 'expanded', 'vacant'],
      },
      {
        id: 'T_R05_2',
        kind: 'fruit',
        x: 35.8,
        z: 87.2,
        height: 5.5,
        crownRadius: 2.4,
        seed: 50503,
        parcelId: 'R05',
        onlyWhenState: ['established', 'expanded', 'vacant'],
      },
      {
        id: 'T_R05_3',
        kind: 'fruit',
        x: 36.8,
        z: 70.0,
        height: 4.4,
        crownRadius: 1.9,
        seed: 50504,
        parcelId: 'R05',
        onlyWhenState: ['expanded', 'vacant'],
      }
    );
    continue;
  }

  const targetCount = b.state === 'new' ? 1 : b.state === 'expanded' ? 3 : 2;
  let placed = 0;
  for (let attempt = 0; attempt < 60 && placed < targetCount; attempt++) {
    const tx = Number(randRange(parcel.minX + 2.5, parcel.maxX - 2.5).toFixed(2));
    const tz = Number(randRange(parcel.minZ + 2.5, parcel.maxZ - 2.5).toFixed(2));
    if (!isFree(tx, tz)) continue;
    const tooClose = trees.some((t) => t.parcelId === parcel.id && Math.hypot(t.x - tx, t.z - tz) < 4.2);
    if (tooClose) continue;
    const isSapling = b.state === 'new';
    trees.push({
      id: `T_${parcel.id}_${placed + 1}`,
      kind: isSapling ? 'sapling' : 'fruit',
      x: tx,
      z: tz,
      height: Number((isSapling ? randRange(1.8, 2.5) : randRange(fx.scale.fruitTreeHeightMin, fx.scale.fruitTreeHeightMax)).toFixed(2)),
      crownRadius: Number((isSapling ? randRange(0.7, 1.0) : randRange(1.9, 2.6)).toFixed(2)),
      seed: Math.floor(rng() * 100000),
      parcelId: parcel.id,
    });
    placed++;
  }
}

// 5. Back-land orchard trees (west of R08, north of R01/R02, south of R04/R05, east of R09/R10)
const orchardClusters = [
  { minX: 6, maxX: 28, minZ: 10, maxZ: 25, count: 6 },
  { minX: 6, maxX: 30, minZ: 97, maxZ: 112, count: 6 },
  { minX: 90, maxX: 100, minZ: 8, maxZ: 28, count: 4 },
];
let orchIdx = 1;
for (const c of orchardClusters) {
  for (let i = 0; i < c.count; i++) {
    const tx = Number(randRange(c.minX, c.maxX).toFixed(2));
    const tz = Number(randRange(c.minZ, c.maxZ).toFixed(2));
    if (trees.some((t) => Math.hypot(t.x - tx, t.z - tz) < 5.0)) continue;
    trees.push({
      id: `T_OR_${orchIdx++}`,
      kind: 'orchard',
      x: tx,
      z: tz,
      height: Number(randRange(4.6, 6.2).toFixed(2)),
      crownRadius: Number(randRange(2.1, 2.7).toFixed(2)),
      seed: Math.floor(rng() * 100000),
    });
  }
}

// 6. Street lamps: every 24 m along village stretch, plus intersection, bridge ends & green
let lIdx = 1;
const addLamp = (x, z, kind) => {
  if (lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 3.0)) return;
  lamps.push({ id: `LP_${lIdx++}`, x: Number(x.toFixed(2)), z: Number(z.toFixed(2)), kind });
};
for (let x = 8; x <= 96; x += 24) {
  addLamp(x, 54.6, 'street');
  addLamp(x, 65.4, 'street');
}
// Intersection X1 lamps
addLamp(55.5, 54.6, 'intersection');
addLamp(64.5, 65.4, 'intersection');
// Bridge ends
addLamp(108.0, 56.0, 'bridge');
addLamp(108.0, 64.0, 'bridge');
addLamp(138.0, 56.0, 'bridge');
addLamp(138.0, 64.0, 'bridge');
// Green edge
addLamp(48.0, 66.2, 'green');
addLamp(55.2, 82.0, 'green');

// 7. Hedgerows bounding back land
hedgerows.push(
  { id: 'HR_1', from: [4, 28], to: [28, 28], seed: 7001 },
  { id: 'HR_2', from: [4, 94], to: [32, 94], seed: 7002 },
  { id: 'HR_3', from: [88, 6], to: [88, 36], seed: 7003 },
  { id: 'HR_4', from: [30, 6], to: [56, 6], seed: 7004 },
  { id: 'HR_5', from: [65, 116], to: [86, 116], seed: 7005 },
  { id: 'HR_6', from: [34, 118], to: [56, 118], seed: 7006 }
);

fx.landscape = {
  ...fx.landscape,
  trees,
  benches,
  lamps,
  hedgerows,
};

saveFixture(fx);
console.log(
  `Landscape generated: ${trees.length} trees, ${benches.length} benches, ${lamps.length} lamps, ${hedgerows.length} hedgerows`
);
