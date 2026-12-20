import rawData from './neighborhood.json';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type FamilyId = 'cottage' | 'townhouse' | 'longhouse' | 'shopfront' | 'workshop' | 'mill';
export type LifecycleStateId = 'new' | 'established' | 'expanded' | 'vacant';
export type EdgeSide = 'north' | 'south' | 'east' | 'west';
export type AdditionId = 'side_extension' | 'porch' | 'dormer' | 'garden_shed';
export type BoundaryKind = 'picket' | 'stone_wall' | 'hedge' | 'fence' | 'open';

export interface ParcelDef extends Rect {
  id: string;
  front: 'main' | 'lane';
  frontEdge: EdgeSide;
  use: 'res' | 'public' | 'shop' | 'workshop' | 'mill';
  corner: boolean;
  label?: string;
  boundaries: { front: BoundaryKind; sides: BoundaryKind };
}

export interface FamilyDef {
  id: FamilyId;
  label: string;
  storeys: number;
  eavesHeight: number;
  ridgeHeight: number;
  widthAlongStreet: number;
  depthFromStreet: number;
  ridgeOrientation: 'parallel' | 'perpendicular';
  doorOffset: number;
  setback: number;
  roofStyle: string;
  waterwheel?: { diameter: number; width: number; center: Vec3; axis: 'x' | 'z' };
}

export interface LifecycleStateDef {
  id: LifecycleStateId;
  label: string;
  occupied: boolean;
  years: number;
  condition: number;
  gardenMaturity: number;
  overgrowth: number;
  additions: AdditionId[];
  householdSize: number;
  litAtNight: boolean;
  cues: string[];
}

export interface BuildingDef {
  id: string;
  parcelId: string;
  family: FamilyId;
  state: LifecycleStateId;
  seed: number;
  household: string;
  doorColor: string;
  signature: string;
  wallTone: string;
  roofTone: string;
  shiftAlongStreet: number;
  conditionOverride?: number;
  yearsOverride?: number;
  footprintOverride?: Rect;
}

export interface TreeItem {
  id: string;
  kind: 'street_lime' | 'oak' | 'willow' | 'fruit' | 'sapling' | 'orchard';
  x: number;
  z: number;
  height: number;
  crownRadius: number;
  seed: number;
  parcelId?: string;
  onlyWhenState?: LifecycleStateId[];
}

export interface BenchItem {
  id: string;
  x: number;
  z: number;
  facing: EdgeSide;
  parcelId: string;
}

export interface LampItem {
  id: string;
  x: number;
  z: number;
  kind: 'street' | 'intersection' | 'bridge' | 'green';
}

export interface PersonDef {
  id: string;
  name: string;
  household: string;
  garment: string;
  activity: 'walk' | 'garden' | 'play_loop' | 'work_yard' | 'chat' | 'watch_river';
  path?: Vec2[];
  point?: Vec2;
  facing?: EdgeSide;
  speed?: number;
}

export interface VehicleDef {
  id: string;
  kind: 'handcart';
  label: string;
  cargo: string;
  color: string;
  path: Vec2[];
  speed: number;
}

export interface NeighborhoodData {
  meta: {
    name: string;
    version: string;
    units: string;
    axes: Record<string, string>;
    period: string;
    lifecycleSubjectId: string;
  };
  scale: Record<string, number>;
  terrain: {
    bounds: Rect;
    valleyElevation: number;
    hillBlendDistance: number;
    flatZones: (Rect & { id: string })[];
    hills: { cx: number; cz: number; peak: number; radius: number }[];
    forestZones: {
      id: string;
      cx: number;
      cz: number;
      rx: number;
      rz: number;
      density: number;
      seed: number;
      species: string;
    }[];
    river: {
      name: string;
      waterY: number;
      halfWidth: number;
      bankOuterRadius: number;
      maxDepth: number;
      sampleStep: number;
      controlPoints: Vec2[];
    };
  };
  roads: {
    main: {
      id: string;
      name: string;
      class: 'main';
      axis: 'x';
      centerCoord: number;
      start: number;
      end: number;
      carriagewayWidth: number;
      footwayWidth: number;
      footwaySides: EdgeSide[];
      footwayStart: number;
      footwayEnd: number;
    };
    lane: {
      id: string;
      name: string;
      class: 'lane';
      axis: 'z';
      centerCoord: number;
      start: number;
      end: number;
      carriagewayWidth: number;
      footwayWidth: number;
      footwaySides: EdgeSide[];
      footwayStart: number;
      footwayEnd: number;
      northFeature: string;
      southFeature: string;
    };
    intersection: {
      id: string;
      name: string;
      x: number;
      z: number;
      cornerRadius: number;
      arcStepDeg: number;
    };
    bridge: {
      id: string;
      name: string;
      roadId: string;
      minX: number;
      maxX: number;
      centerZ: number;
      deckWidth: number;
      deckElevation: number;
      maxAllowedHump: number;
      arches: number;
      pier: Vec2;
      parapetHeight: number;
      parapetWidth: number;
      material: string;
    };
    driveways: { id: string; parcelId: string; surface: string; rect: Rect }[];
  };
  families: Record<FamilyId, FamilyDef>;
  lifecycleStates: Record<LifecycleStateId, LifecycleStateDef>;
  parcels: ParcelDef[];
  buildings: BuildingDef[];
  landscape: {
    seed: number;
    trees: TreeItem[];
    benches: BenchItem[];
    lamps: LampItem[];
    noticeBoard: { id: string; x: number; z: number; facing: EdgeSide };
    hedgerows: { id: string; from: Vec2; to: Vec2; seed: number }[];
  };
  people: PersonDef[];
  vehicles: VehicleDef[];
  cameras: {
    azimuthDeg: number;
    elevationDeg: number;
    referenceViewport: { width: number; height: number };
    far: { target: Vec3; visibleWidth: number };
    near: { target: Vec3; visibleWidth: number };
    lifecycle: { target: string; visibleWidth: number };
  };
  times: { day: number; golden: number; night: number };
}

export const FIXTURE = rawData as unknown as NeighborhoodData;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function centripetalCatmullRom(pts: Vec2[], step: number): Vec2[] {
  const alpha = 0.5;
  const n = pts.length;
  const getP = (i: number): Vec2 => {
    if (i < 0) return [pts[0][0] * 2 - pts[1][0], pts[0][1] * 2 - pts[1][1]];
    if (i >= n) return [pts[n - 1][0] * 2 - pts[n - 2][0], pts[n - 1][1] * 2 - pts[n - 2][1]];
    return pts[i];
  };
  const tj = (ti: number, pi: Vec2, pj: Vec2): number => {
    const d = Math.hypot(pj[0] - pi[0], pj[1] - pi[1]);
    return ti + Math.pow(Math.max(d, 1e-4), alpha);
  };
  const lerpP = (p0: Vec2, p1: Vec2, t0: number, t1: number, t: number): Vec2 => {
    const w = (t - t0) / Math.max(t1 - t0, 1e-6);
    return [p0[0] + (p1[0] - p0[0]) * w, p0[1] + (p1[1] - p0[1]) * w];
  };

  const out: Vec2[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = getP(i - 1);
    const p1 = getP(i);
    const p2 = getP(i + 1);
    const p3 = getP(i + 2);
    const t0 = 0;
    const t1 = tj(t0, p0, p1);
    const t2 = tj(t1, p1, p2);
    const t3 = tj(t2, p2, p3);
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(2, Math.ceil(segLen / step));
    for (let s = 0; s < steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps;
      const a1 = lerpP(p0, p1, t0, t1, t);
      const a2 = lerpP(p1, p2, t1, t2, t);
      const a3 = lerpP(p2, p3, t2, t3, t);
      const b1 = lerpP(a1, a2, t0, t2, t);
      const b2 = lerpP(a2, a3, t1, t3, t);
      out.push(lerpP(b1, b2, t1, t2, t));
    }
  }
  out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

let cachedRiver: Vec2[] | null = null;

export function riverCenterline(): Vec2[] {
  if (!cachedRiver) {
    cachedRiver = centripetalCatmullRom(FIXTURE.terrain.river.controlPoints, FIXTURE.terrain.river.sampleStep);
  }
  return cachedRiver;
}

export function distToRiver(x: number, z: number): number {
  const line = riverCenterline();
  let minD2 = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = line[i][0];
    const az = line[i][1];
    const bx = line[i + 1][0];
    const bz = line[i + 1][1];
    const abx = bx - ax;
    const abz = bz - az;
    const len2 = abx * abx + abz * abz;
    const t = len2 > 0 ? clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dx = x - px;
    const dz = z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

function distToRect(x: number, z: number, r: Rect): number {
  const dx = x < r.minX ? r.minX - x : x > r.maxX ? x - r.maxX : 0;
  const dz = z < r.minZ ? r.minZ - z : z > r.maxZ ? z - r.maxZ : 0;
  return Math.hypot(dx, dz);
}

function distToNearestFlatZone(x: number, z: number): number {
  let d = Infinity;
  for (const r of FIXTURE.terrain.flatZones) {
    const dr = distToRect(x, z, r);
    if (dr < d) d = dr;
  }
  return d;
}

export function heightAt(x: number, z: number): number {
  const { valleyElevation, hillBlendDistance, hills, river } = FIXTURE.terrain;
  const dFlat = distToNearestFlatZone(x, z);
  let h = valleyElevation;
  if (dFlat > 0) {
    let hillSum = 0;
    for (const hill of hills) {
      const dx = x - hill.cx;
      const dz = z - hill.cz;
      const r2 = hill.radius * hill.radius;
      hillSum += hill.peak * Math.exp(-(dx * dx + dz * dz) / (2 * r2));
    }
    h = valleyElevation + hillSum * smoothstep(0, hillBlendDistance, dFlat);
  }
  const dRiver = distToRiver(x, z);
  if (dRiver < river.halfWidth) {
    const norm = dRiver / river.halfWidth;
    return river.waterY - river.maxDepth * (1 - norm * norm);
  }
  if (dRiver < river.bankOuterRadius) {
    const t = smoothstep(river.halfWidth, river.bankOuterRadius, dRiver);
    return river.waterY + (h - river.waterY) * t;
  }
  return h;
}

export function isFlatBuildable(x: number, z: number): boolean {
  if (distToRiver(x, z) < FIXTURE.terrain.river.bankOuterRadius) return false;
  return distToNearestFlatZone(x, z) === 0;
}

export function getParcel(id: string): ParcelDef {
  const p = FIXTURE.parcels.find((item) => item.id === id);
  if (!p) throw new Error(`Unknown parcel: ${id}`);
  return p;
}

export function getBuilding(id: string): BuildingDef {
  const b = FIXTURE.buildings.find((item) => item.id === id);
  if (!b) throw new Error(`Unknown building: ${id}`);
  return b;
}

export function getLifecycleState(id: LifecycleStateId): LifecycleStateDef {
  return FIXTURE.lifecycleStates[id];
}

export function riverCenterXAtZ(z: number): number {
  const line = riverCenterline();
  for (let i = 0; i < line.length - 1; i++) {
    const z0 = line[i][1];
    const z1 = line[i + 1][1];
    if ((z >= z0 && z <= z1) || (z >= z1 && z <= z0)) {
      const t = z1 === z0 ? 0 : (z - z0) / (z1 - z0);
      return line[i][0] + (line[i + 1][0] - line[i][0]) * t;
    }
  }
  return line[0][0];
}
