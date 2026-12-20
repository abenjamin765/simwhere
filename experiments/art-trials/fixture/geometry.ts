import {
  AdditionId,
  BuildingDef,
  EdgeSide,
  FIXTURE,
  LifecycleStateId,
  ParcelDef,
  Rect,
  Vec2,
  getParcel,
} from './fixture';

export type Polygon = Vec2[];

export interface BuildingGeometry {
  id: string;
  parcelId: string;
  family: BuildingDef['family'];
  frontEdge: EdgeSide;
  /** Outward facing unit angle in radians around +Y (0=+z south, PI/2=+x east, PI=-z north, -PI/2=-x west). */
  facingAngle: number;
  footprint: Rect;
  center: Vec2;
  door: Vec2;
  doorOutward: Vec2;
  frontPath: Rect;
  /** Where the front path meets the footway or carriageway edge. */
  gatePoint: Vec2;
  /** Local-to-world addition rectangles for a given lifecycle state. */
  additionsForState: (state: LifecycleStateId) => Partial<Record<AdditionId, Rect>>;
}

function arcPoints(cx: number, cz: number, r: number, startDeg: number, endDeg: number, stepDeg: number): Vec2[] {
  return ellipseArcPoints(cx, cz, r, r, startDeg, endDeg, stepDeg);
}

function ellipseArcPoints(
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  startDeg: number,
  endDeg: number,
  stepDeg: number
): Vec2[] {
  const pts: Vec2[] = [];
  const dir = endDeg >= startDeg ? 1 : -1;
  const count = Math.round(Math.abs(endDeg - startDeg) / stepDeg);
  for (let i = 0; i <= count; i++) {
    const a = ((startDeg + i * dir * stepDeg) * Math.PI) / 180;
    pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]);
  }
  return pts;
}

export function rectToPolygon(r: Rect): Polygon {
  return [
    [r.minX, r.minZ],
    [r.maxX, r.minZ],
    [r.maxX, r.maxZ],
    [r.minX, r.maxZ],
  ];
}

/**
 * Single continuous carriageway polygon for Mill Road (main) and Orchard Lane (lane),
 * with 6 m filleted corners at intersection X1 (60, 60). Winding is CCW in (x, z).
 */
export function carriagewayPolygon(): Polygon {
  const main = FIXTURE.roads.main;
  const lane = FIXTURE.roads.lane;
  const r = FIXTURE.roads.intersection.cornerRadius;
  const step = FIXTURE.roads.intersection.arcStepDeg;

  const mh = main.carriagewayWidth / 2; // 3.25
  const lh = lane.carriagewayWidth / 2; // 2.5
  const x0 = main.start;
  const x1 = main.end;
  const z0 = lane.start;
  const z1 = lane.end;
  const mx = lane.centerCoord; // 60
  const mz = main.centerCoord; // 60

  const mainN = mz - mh; // 56.75
  const mainS = mz + mh; // 63.25
  const laneW = mx - lh; // 57.5
  const laneE = mx + lh; // 62.5

  const pts: Vec2[] = [];
  // West arm north edge -> NW fillet -> lane west edge north
  pts.push([x0, mainN]);
  pts.push(...arcPoints(laneW - r, mainN - r, r, 90, 0, step));
  pts.push([laneW, z0]);
  // Lane north turning head / cap
  pts.push([laneE, z0]);
  // Lane east edge -> NE fillet -> east arm north edge
  pts.push(...arcPoints(laneE + r, mainN - r, r, 180, 90, step));
  pts.push([x1, mainN]);
  // East end cap
  pts.push([x1, mainS]);
  // East arm south edge -> SE fillet -> lane east edge south
  pts.push(...arcPoints(laneE + r, mainS + r, r, 270, 180, step));
  pts.push([laneE, z1]);
  // Lane south cap
  pts.push([laneW, z1]);
  // Lane west edge -> SW fillet -> west arm south edge
  pts.push(...arcPoints(laneW - r, mainS + r, r, 360, 270, step));
  pts.push([x0, mainS]);
  return pts;
}

/**
 * Footway polygons with corners concentric to the carriageway fillets.
 * Four quadrants around X1: NW (along main north x=0..), NE (main north + lane east),
 * SW (along main south x=0..), SE (main south + lane east).
 */
export function footwayPolygons(): { id: string; polygon: Polygon }[] {
  const main = FIXTURE.roads.main;
  const lane = FIXTURE.roads.lane;
  const r = FIXTURE.roads.intersection.cornerRadius;
  const step = FIXTURE.roads.intersection.arcStepDeg;

  const mh = main.carriagewayWidth / 2; // 3.25
  const lh = lane.carriagewayWidth / 2; // 2.5
  const mfw = main.footwayWidth; // 1.8
  const lfw = lane.footwayWidth; // 1.5
  const mx = lane.centerCoord;
  const mz = main.centerCoord;

  const mainN = mz - mh; // 56.75
  const mainS = mz + mh; // 63.25
  const laneW = mx - lh; // 57.5
  const laneE = mx + lh; // 62.5

  // Concentric inner/outer radii for curved corners on the east side (both main & lane have footways)
  const neInnerR = r;
  const neOuterR = Math.max(0.6, r - Math.min(mfw, lfw));
  const neCx = laneE + r;
  const neCy = mainN - r;

  const seCx = laneE + r;
  const seCy = mainS + r;

  // NW: footway along main north from x=0 to lane west kerb
  const nw: Polygon = [
    [main.footwayStart, mainN - mfw],
    [laneW, mainN - mfw],
    [laneW, mainN - r],
    ...arcPoints(laneW - r, mainN - r, r, 0, 90, step),
    [main.footwayStart, mainN],
  ];

  // SW: footway along main south from x=0 to lane west kerb
  const sw: Polygon = [
    [main.footwayStart, mainS],
    ...arcPoints(laneW - r, mainS + r, r, 270, 360, step),
    [laneW, mainS + r],
    [laneW, mainS + mfw],
    [main.footwayStart, mainS + mfw],
  ];

  // NE: L-shaped footway wrapping main north (to x=100) and lane east (to z=4)
  const ne: Polygon = [
    [laneE, lane.footwayStart],
    [laneE + lfw, lane.footwayStart],
    ...ellipseArcPoints(neCx, neCy, r - lfw, r - mfw, 180, 90, step),
    [main.footwayEnd, mainN - mfw],
    [main.footwayEnd, mainN],
    ...arcPoints(neCx, neCy, neInnerR, 90, 180, step),
  ];

  // SE: L-shaped footway wrapping main south (to x=100) and lane east (to z=116)
  const se: Polygon = [
    [laneE, mainS + r],
    ...arcPoints(seCx, seCy, r, 180, 270, step),
    [main.footwayEnd, mainS],
    [main.footwayEnd, mainS + mfw],
    ...ellipseArcPoints(seCx, seCy, r - lfw, r - mfw, 270, 180, step),
    [laneE + lfw, lane.footwayEnd],
    [laneE, lane.footwayEnd],
  ];

  // Ensure concentric curve handles differing widths cleanly (avoid small kinks)
  void neOuterR;

  return [
    { id: 'fw_nw', polygon: nw },
    { id: 'fw_sw', polygon: sw },
    { id: 'fw_ne', polygon: ne },
    { id: 'fw_se', polygon: se },
  ];
}

export function bridgeDeckRect(): Rect {
  const b = FIXTURE.roads.bridge;
  const hw = b.deckWidth / 2;
  return {
    minX: b.minX,
    maxX: b.maxX,
    minZ: b.centerZ - hw,
    maxZ: b.centerZ + hw,
  };
}

export function roadEdgeForParcel(parcel: ParcelDef): number {
  const main = FIXTURE.roads.main;
  const lane = FIXTURE.roads.lane;
  const mh = main.carriagewayWidth / 2;
  const lh = lane.carriagewayWidth / 2;
  if (parcel.front === 'main') {
    if (parcel.id === 'M01') return main.centerCoord - mh - main.footwayWidth;
    if (parcel.frontEdge === 'south') return main.centerCoord - mh - main.footwayWidth; // 54.95
    return main.centerCoord + mh + main.footwayWidth; // 65.05
  }
  // Orchard Lane
  if (parcel.frontEdge === 'west') return lane.centerCoord + lh + lane.footwayWidth; // 64.0
  return lane.centerCoord - lh; // 57.5 (west side of lane has no footway)
}

function facingAngleForEdge(edge: EdgeSide): number {
  switch (edge) {
    case 'south':
      return 0; // +z
    case 'east':
      return Math.PI / 2; // +x
    case 'north':
      return Math.PI; // -z
    case 'west':
      return -Math.PI / 2; // -x
  }
}

function outwardVecForEdge(edge: EdgeSide): Vec2 {
  switch (edge) {
    case 'south':
      return [0, 1];
    case 'east':
      return [1, 0];
    case 'north':
      return [0, -1];
    case 'west':
      return [-1, 0];
  }
}

export function computeBuildingGeometry(b: BuildingDef): BuildingGeometry {
  const parcel = getParcel(b.parcelId);
  const fam = FIXTURE.families[b.family];
  const fe = parcel.frontEdge;
  const outward = outwardVecForEdge(fe);
  const facingAngle = facingAngleForEdge(fe);

  let footprint: Rect;
  if (b.footprintOverride) {
    footprint = { ...b.footprintOverride };
  } else {
    const cxParcel = (parcel.minX + parcel.maxX) / 2;
    const czParcel = (parcel.minZ + parcel.maxZ) / 2;
    const w = fam.widthAlongStreet;
    const d = fam.depthFromStreet;
    const sb = fam.setback;
    if (fe === 'south') {
      const cx = cxParcel + b.shiftAlongStreet;
      footprint = { minX: cx - w / 2, maxX: cx + w / 2, minZ: parcel.maxZ - sb - d, maxZ: parcel.maxZ - sb };
    } else if (fe === 'north') {
      const cx = cxParcel + b.shiftAlongStreet;
      footprint = { minX: cx - w / 2, maxX: cx + w / 2, minZ: parcel.minZ + sb, maxZ: parcel.minZ + sb + d };
    } else if (fe === 'east') {
      const cz = czParcel + b.shiftAlongStreet;
      footprint = { minX: parcel.maxX - sb - d, maxX: parcel.maxX - sb, minZ: cz - w / 2, maxZ: cz + w / 2 };
    } else {
      const cz = czParcel + b.shiftAlongStreet;
      footprint = { minX: parcel.minX + sb, maxX: parcel.minX + sb + d, minZ: cz - w / 2, maxZ: cz + w / 2 };
    }
  }

  const center: Vec2 = [(footprint.minX + footprint.maxX) / 2, (footprint.minZ + footprint.maxZ) / 2];

  // Door position along the front wall
  let door: Vec2;
  const off = fam.doorOffset;
  if (fe === 'south') {
    door = [center[0] + off, footprint.maxZ];
  } else if (fe === 'north') {
    door = [center[0] + off, footprint.minZ];
  } else if (fe === 'east') {
    door = [footprint.maxX, center[1] + off];
  } else {
    door = [footprint.minX, center[1] + off];
  }

  // Front path connecting door to the road/footway edge
  const pathHalfW = b.family === 'shopfront' ? 1.0 : 0.7;
  let gatePoint: Vec2;
  let frontPath: Rect;

  if (b.id === 'M01') {
    // Mill accesses main road through mill_drive (x=104, z=38..56.75)
    door = [104.0, 38.0];
    gatePoint = [104.0, 56.75];
    frontPath = { minX: 102.25, maxX: 105.75, minZ: 38.0, maxZ: 56.75 };
  } else {
    const edgeCoord = roadEdgeForParcel(parcel);
    if (fe === 'south') {
      gatePoint = [door[0], edgeCoord];
      frontPath = { minX: door[0] - pathHalfW, maxX: door[0] + pathHalfW, minZ: door[1], maxZ: edgeCoord };
    } else if (fe === 'north') {
      gatePoint = [door[0], edgeCoord];
      frontPath = { minX: door[0] - pathHalfW, maxX: door[0] + pathHalfW, minZ: edgeCoord, maxZ: door[1] };
    } else if (fe === 'east') {
      gatePoint = [edgeCoord, door[1]];
      frontPath = { minX: door[0], maxX: edgeCoord, minZ: door[1] - pathHalfW, maxZ: door[1] + pathHalfW };
    } else {
      gatePoint = [edgeCoord, door[1]];
      frontPath = { minX: edgeCoord, maxX: door[0], minZ: door[1] - pathHalfW, maxZ: door[1] + pathHalfW };
    }
  }

  const additionsForState = (state: LifecycleStateId): Partial<Record<AdditionId, Rect>> => {
    const stateDef = FIXTURE.lifecycleStates[state];
    const out: Partial<Record<AdditionId, Rect>> = {};
    if (stateDef.additions.includes('side_extension')) {
      if (fe === 'south' || fe === 'north') {
        // East side extension: 3.5 wide x 6.0 deep
        out.side_extension = {
          minX: footprint.maxX,
          maxX: footprint.maxX + 3.5,
          minZ: center[1] - 3.0,
          maxZ: center[1] + 3.0,
        };
      } else {
        // South side extension along lane frontage
        out.side_extension = {
          minX: center[0] - 3.0,
          maxX: center[0] + 3.0,
          minZ: footprint.maxZ,
          maxZ: footprint.maxZ + 3.5,
        };
      }
    }
    if (stateDef.additions.includes('porch')) {
      if (fe === 'south') {
        out.porch = { minX: door[0] - 1.2, maxX: door[0] + 1.2, minZ: door[1], maxZ: door[1] + 1.6 };
      } else if (fe === 'north') {
        out.porch = { minX: door[0] - 1.2, maxX: door[0] + 1.2, minZ: door[1] - 1.6, maxZ: door[1] };
      } else if (fe === 'east') {
        out.porch = { minX: door[0], maxX: door[0] + 1.6, minZ: door[1] - 1.2, maxZ: door[1] + 1.2 };
      } else {
        out.porch = { minX: door[0] - 1.6, maxX: door[0], minZ: door[1] - 1.2, maxZ: door[1] + 1.2 };
      }
    }
    if (stateDef.additions.includes('dormer')) {
      if (fe === 'south') {
        out.dormer = { minX: center[0] - 1.1, maxX: center[0] + 1.1, minZ: footprint.maxZ - 2.4, maxZ: footprint.maxZ - 0.5 };
      } else if (fe === 'north') {
        out.dormer = { minX: center[0] - 1.1, maxX: center[0] + 1.1, minZ: footprint.minZ + 0.5, maxZ: footprint.minZ + 2.4 };
      } else if (fe === 'east') {
        out.dormer = { minX: footprint.maxX - 2.4, maxX: footprint.maxX - 0.5, minZ: center[1] - 1.1, maxZ: center[1] + 1.1 };
      } else {
        out.dormer = { minX: footprint.minX + 0.5, maxX: footprint.minX + 2.4, minZ: center[1] - 1.1, maxZ: center[1] + 1.1 };
      }
    }
    if (stateDef.additions.includes('garden_shed')) {
      if (fe === 'south') {
        out.garden_shed = { minX: parcel.minX + 1.5, maxX: parcel.minX + 4.3, minZ: parcel.minZ + 1.8, maxZ: parcel.minZ + 4.0 };
      } else if (fe === 'north') {
        out.garden_shed = { minX: parcel.minX + 1.5, maxX: parcel.minX + 4.3, minZ: parcel.maxZ - 4.0, maxZ: parcel.maxZ - 1.8 };
      } else if (fe === 'east') {
        out.garden_shed = { minX: parcel.minX + 1.8, maxX: parcel.minX + 4.0, minZ: parcel.minZ + 1.5, maxZ: parcel.minZ + 4.3 };
      } else {
        out.garden_shed = { minX: parcel.maxX - 4.0, maxX: parcel.maxX - 1.8, minZ: parcel.minZ + 1.5, maxZ: parcel.minZ + 4.3 };
      }
    }
    return out;
  };

  return {
    id: b.id,
    parcelId: b.parcelId,
    family: b.family,
    frontEdge: fe,
    facingAngle,
    footprint,
    center,
    door,
    doorOutward: outward,
    frontPath,
    gatePoint,
    additionsForState,
  };
}

export function allBuildingGeometries(): BuildingGeometry[] {
  return FIXTURE.buildings.map(computeBuildingGeometry);
}

export function getBuildingGeometry(id: string): BuildingGeometry {
  const b = FIXTURE.buildings.find((item) => item.id === id);
  if (!b) throw new Error(`Unknown building: ${id}`);
  return computeBuildingGeometry(b);
}

export function pointInPolygon(x: number, z: number, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInRect(x: number, z: number, r: Rect, eps = 0): boolean {
  return x >= r.minX - eps && x <= r.maxX + eps && z >= r.minZ - eps && z <= r.maxZ + eps;
}

export function publicGreenPaths(): Vec2[][] {
  // Diagonal crossing path across Village Green G01 ([40,56] x [66,90])
  return [
    [
      [41.0, 66.0],
      [48.0, 78.0],
      [55.0, 89.0],
    ],
    [
      [41.0, 88.0],
      [48.0, 78.0],
      [56.0, 68.0],
    ],
  ];
}

export function riversideFootpath(): Vec2[] {
  // Path through P02 from main road footway down along the river bank
  return [
    [101.0, 65.05],
    [104.5, 76.0],
    [107.0, 88.0],
    [107.5, 102.0],
  ];
}

export function cameraPoseForView(view: 'far' | 'near' | 'lifecycle'): {
  target: [number, number, number];
  visibleWidth: number;
  azimuthDeg: number;
  elevationDeg: number;
} {
  const { azimuthDeg, elevationDeg, far, near, lifecycle } = FIXTURE.cameras;
  if (view === 'far') return { target: [...far.target], visibleWidth: far.visibleWidth, azimuthDeg, elevationDeg };
  if (view === 'near') return { target: [...near.target], visibleWidth: near.visibleWidth, azimuthDeg, elevationDeg };
  const r05 = getBuildingGeometry(lifecycle.target);
  return {
    target: [r05.center[0], FIXTURE.terrain.valleyElevation, r05.center[1]],
    visibleWidth: lifecycle.visibleWidth,
    azimuthDeg,
    elevationDeg,
  };
}
