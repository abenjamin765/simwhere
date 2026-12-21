import * as THREE from 'three';
import type { BuildingSpec, ConditionId, LabSettings, OccupancyId, ScaleId } from './types';
import {
  accentColor,
  facadeColor,
  fade,
  functionColor,
  mix,
  roofColor,
  shiftLight,
  worldPalette,
} from './palette';
import { MeshBag, gableRoofGeometry, hipRoofGeometry, lambert, mergeBag, sawtoothGeometry } from './primitives';
import { clamp, hashSeed, mulberry32 } from './rng';

const STOREY = 2.7;

export function buildBuilding(spec: BuildingSpec, settings: LabSettings, scale: ScaleId): THREE.Group {
  const pal = worldPalette(settings);
  const bag = new MeshBag();
  const rng = mulberry32(hashSeed(spec.id, spec.seed + settings.seed));
  const detail = detailLevel(settings, scale);
  const cond = conditionTone(spec.condition);
  const wall = fade(facadeColor(spec.function, settings, spec.identity.roofShift, pal.plaster), cond.fade);
  const roof = fade(roofColor(spec.function, settings, spec.identity.roofShift), cond.fade * 0.7);
  const accent = accentColor(spec.function, settings, spec.identity.doorHue);
  const trim = fade(pal.trim, cond.fade * 0.4);
  const glass = settings.time === 'night' || settings.time === 'dusk' ? pal.glass : mix(pal.glass, pal.trim, 0.15);
  const lit = occupancyLit(spec.occupancy, settings.time === 'night' || settings.time === 'dusk');

  const mass = grammarMass(spec, rng);
  const wallH = spec.storeys * STOREY * mass.heightScale;
  bag.box(mass.w, wallH, mass.d, wall, 0, wallH / 2, 0);
  bag.box(mass.w + 0.16, 0.28, mass.d + 0.16, shiftLight(wall, -0.08), 0, 0.14, 0);
  let roofY = wallH;
  if (spec.grammar === 'tower' || spec.grammar === 'midrise') {
    const setH = Math.min(3.4, Math.max(1.8, wallH * 0.18));
    bag.box(mass.w * 0.7, setH, mass.d * 0.7, wall, 0, wallH + setH / 2, 0);
    roofY = wallH + setH;
  }
  if (spec.storeys >= 3 && (spec.grammar === 'apartment' || spec.grammar === 'midrise' || spec.grammar === 'tower' || spec.grammar === 'courtyard')) {
    const band = mix(wall, roof, settings.colorMode === 'mass' ? 0.15 : 0.62);
    for (let s = 1; s < spec.storeys; s++) {
      const y = s * STOREY * mass.heightScale + 0.15;
      bag.box(mass.w + 0.08, 0.62, 0.1, band, 0, y, mass.d / 2 + 0.05);
      bag.box(0.1, 0.62, mass.d + 0.08, band, mass.w / 2 + 0.05, y, 0);
    }
  }

  if (mass.roof === 'gable' && detail >= 0.3) {
    addGableEnds(bag, mass, wallH, wall);
  }

  addRoof(bag, spec, mass, roofY, roof, trim, pal, detail);
  addFunctionCues(bag, spec, mass, wallH, wall, roof, accent, trim, glass, pal, detail, lit);
  addIdentity(bag, spec, mass, wallH, accent, trim, detail);
  addAmenities(bag, spec, mass, wallH, wall, roof, accent, trim, pal, detail);
  addCondition(bag, spec, mass, wallH, pal, cond, detail);
  addOccupancy(bag, spec, mass, wallH, accent, pal, detail, lit);

  if (spec.convertedFrom && detail >= 1) {
    bag.box(0.18, 0.7, 0.08, pal.timber, mass.w / 2 - 0.2, 1.4, mass.d / 2 + 0.05);
  }

  const group = mergeBag(bag, (item) => lambert(item.color, item.emissive, item.emissiveIntensity ?? 0));
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.rot;
  group.userData.buildingId = spec.id;
  group.traverse((obj) => {
    obj.userData.buildingId = spec.id;
  });
  return group;
}

function detailLevel(settings: LabSettings, scale: ScaleId): number {
  const base = settings.archDetail;
  if (scale === 'regional') return settings.treatment === 'cartographic' ? 0 : base * 0.25;
  if (scale === 'city') return settings.treatment === 'cartographic' ? base * 0.45 : base * 0.7;
  return base;
}

function conditionTone(condition: ConditionId): { fade: number; weeds: number; damage: number } {
  switch (condition) {
    case 'new':
      return { fade: 0, weeds: 0, damage: 0 };
    case 'maintained':
      return { fade: 0.04, weeds: 0.05, damage: 0 };
    case 'aging':
      return { fade: 0.14, weeds: 0.18, damage: 0.05 };
    case 'neglected':
      return { fade: 0.28, weeds: 0.55, damage: 0.12 };
    case 'damaged':
      return { fade: 0.32, weeds: 0.4, damage: 0.7 };
    case 'derelict':
      return { fade: 0.46, weeds: 0.85, damage: 0.9 };
    case 'repair':
      return { fade: 0.12, weeds: 0.15, damage: 0.35 };
    default: {
      const _never: never = condition;
      return _never;
    }
  }
}

function occupancyLit(occupancy: OccupancyId, night: boolean): number {
  if (!night) return 0;
  switch (occupancy) {
    case 'occupied':
      return 0.85;
    case 'partial':
      return 0.4;
    case 'temporary':
      return 0.08;
    case 'vacant':
      return 0;
    case 'abandoned':
      return 0;
    case 'renovation':
      return 0.12;
    default: {
      const _never: never = occupancy;
      return _never;
    }
  }
}

interface Mass {
  w: number;
  d: number;
  heightScale: number;
  roof: 'gable' | 'hip' | 'flat' | 'sawtooth' | 'shed' | 'mansard';
  rise: number;
}

function grammarMass(spec: BuildingSpec, rng: () => number): Mass {
  const jitter = (rng() - 0.5) * 0.6;
  switch (spec.grammar) {
    case 'detached':
      return { w: 7.2 + jitter, d: 8.4 + jitter * 0.4, heightScale: 1, roof: spec.identity.windowRhythm > 0.55 ? 'hip' : 'gable', rise: 2.1 + rng() * 0.8 };
    case 'duplex':
      return { w: 12.4, d: 8.2, heightScale: 1, roof: 'gable', rise: 2.3 };
    case 'terrace':
      return { w: 5.4 * Math.max(3, Math.round(spec.density / 2)), d: 8.6, heightScale: 1.05, roof: 'gable', rise: 2.0 };
    case 'apartment':
      return { w: 11.2, d: 9.6, heightScale: 1.08, roof: 'flat', rise: 0.28 };
    case 'shop':
      return { w: 9.2, d: 8.4, heightScale: 0.78, roof: 'flat', rise: 0.3 };
    case 'workshop':
      return { w: 12.5, d: 13.5, heightScale: 1.15, roof: 'sawtooth', rise: 1.8 };
    case 'factory':
      return { w: 20, d: 16, heightScale: 1.25, roof: 'sawtooth', rise: 2.2 };
    case 'civic':
      return { w: 14.5, d: 12.2, heightScale: 1.2, roof: 'hip', rise: 1.6 };
    case 'barn':
      return { w: 14.2, d: 9.2, heightScale: 1.05, roof: 'gable', rise: 3.6 };
    case 'mixedUse':
      return { w: 9.2, d: 10.4, heightScale: 1, roof: 'gable', rise: 2.0 };
    case 'courtyard':
      return { w: 16, d: 16, heightScale: 1, roof: 'flat', rise: 0.4 };
    case 'midrise':
      return { w: 12.4, d: 11.2, heightScale: 1.02, roof: 'flat', rise: 0.28 };
    case 'tower':
      return { w: 9.6, d: 9.6, heightScale: 1.05, roof: 'flat', rise: 0.32 };
    default: {
      const _never: never = spec.grammar;
      return _never;
    }
  }
}

function addGableEnds(bag: MeshBag, mass: Mass, wallH: number, wall: THREE.Color): void {
  const hx = mass.w / 2;
  const hz = mass.d / 2;
  const rise = mass.rise;
  for (const side of [-1, 1]) {
    const x = side * hx;
    const positions = new Float32Array([
      x, wallH, -hz, x, wallH, hz, x, wallH + rise, 0,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    bag.add(geo, wall, 0, 0, 0);
  }
}

function addRoof(
  bag: MeshBag,
  spec: BuildingSpec,
  mass: Mass,
  wallH: number,
  roof: THREE.Color,
  trim: THREE.Color,
  pal: ReturnType<typeof worldPalette>,
  detail: number,
): void {
  const roofKind = mass.roof;
  if (roofKind === 'gable') {
    const geo = gableRoofGeometry(mass.w, mass.d, mass.rise, 0.38);
    bag.add(geo, roof, 0, wallH, 0);
    if (detail >= 1) bag.box(mass.w + 0.7, 0.12, 0.16, trim, 0, wallH + mass.rise + 0.04, 0);
  } else if (roofKind === 'hip' || roofKind === 'mansard') {
    const geo = hipRoofGeometry(mass.w, mass.d, mass.rise, 0.34);
    bag.add(geo, roof, 0, wallH, 0);
  } else if (roofKind === 'sawtooth') {
    const teeth = spec.grammar === 'factory' ? 4 : 3;
    bag.add(sawtoothGeometry(mass.w + 0.3, mass.d + 0.3, mass.rise, teeth), roof, 0, wallH, 0);
  } else if (roofKind === 'shed') {
    bag.box(mass.w + 0.5, 0.22, mass.d + 0.6, roof, 0, wallH + 0.35, -0.1, 0);
    bag.add(sharedShed(mass.w + 0.5, mass.d + 0.4, mass.rise), roof, 0, wallH, 0);
  } else {
    bag.box(mass.w + 0.35, 0.28, mass.d + 0.35, roof, 0, wallH + 0.16, 0);
    if (detail >= 1) {
      bag.box(mass.w + 0.5, 0.55, 0.16, shiftLight(roof, -0.08), 0, wallH + 0.4, mass.d / 2 + 0.1);
      bag.box(mass.w + 0.5, 0.55, 0.16, shiftLight(roof, -0.08), 0, wallH + 0.4, -mass.d / 2 - 0.1);
    }
  }

  if (spec.grammar === 'barn' || spec.grammar === 'detached' || spec.grammar === 'duplex') {
    const cx = spec.identity.chimneySide * (mass.w / 2 - 0.7);
    bag.box(0.55, 1.5, 0.55, pal.timber, cx, wallH + mass.rise * 0.55, -mass.d * 0.15);
  }
  if (spec.grammar === 'factory' || spec.grammar === 'workshop') {
    bag.cyl(0.45, 0.55, spec.grammar === 'factory' ? 6.5 : 3.8, pal.timber, mass.w / 2 - 1.2, wallH + 2.4, -mass.d / 2 + 1.4);
  }
  if (spec.grammar === 'civic' && detail >= 0.4) {
    bag.box(1.4, 3.4, 1.4, roof, 0, wallH + mass.rise + 1.5, 0);
    bag.box(1.7, 0.25, 1.7, trim, 0, wallH + mass.rise + 3.3, 0);
  }
}

function sharedShed(w: number, d: number, rise: number): THREE.BufferGeometry {
  const hx = w / 2;
  const hz = d / 2;
  const positions = new Float32Array([
    -hx, 0, hz, hx, 0, hz, hx, rise, -hz,
    -hx, 0, hz, hx, rise, -hz, -hx, rise, -hz,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function addFunctionCues(
  bag: MeshBag,
  spec: BuildingSpec,
  mass: Mass,
  wallH: number,
  wall: THREE.Color,
  roof: THREE.Color,
  accent: THREE.Color,
  trim: THREE.Color,
  glass: THREE.Color,
  pal: ReturnType<typeof worldPalette>,
  detail: number,
  lit: number,
): void {
  const front = mass.d / 2 + 0.04;
  const windowColor = lit > 0 ? pal.glassLit : glass;
  const emit = lit > 0 ? pal.glassLit : undefined;
  const emitI = lit;

  if (spec.grammar === 'shop' || spec.grammar === 'mixedUse' || spec.function === 'mixed') {
    bag.box(mass.w * 0.78, 1.85, 0.14, windowColor, -0.3, 1.15, front, 0, emit, emitI);
    const stripe = Math.max(4, Math.round(mass.w / 1.3));
    for (let i = 0; i < stripe; i++) {
      const x = -mass.w * 0.46 + (i + 0.5) * (mass.w * 0.92 / stripe);
      bag.box(mass.w * 0.92 / stripe - 0.04, 0.14, 1.45, i % 2 === 0 ? roof : trim, x, 2.2, front + 0.55);
    }
    bag.box(mass.w * 0.55, 0.42, 0.1, trim, 0, 2.62, front + 0.04);
    bag.box(0.95, 1.95, 0.12, accent, mass.w * 0.3, 0.98, front);
  } else if (spec.grammar === 'workshop' || spec.grammar === 'factory') {
    bag.box(mass.w * 0.46, 2.9, 0.14, pal.timber, 0, 1.45, front);
    bag.box(mass.w + 2.4, 0.06, 3.2, pal.apron, 0, 0.04, front + 1.8);
    bag.box(mass.w * 0.22, 0.7, 0.1, windowColor, -mass.w * 0.28, wallH - 0.8, front, 0, emit, emitI * 0.5);
  } else if (spec.grammar === 'civic') {
    bag.box(4.2, 0.28, 2.4, trim, 0, 0.2, front + 1.1);
    bag.box(3.6, 2.6, 0.18, accent, 0, 1.5, front);
    for (const x of [-1.5, -0.5, 0.5, 1.5]) {
      bag.cyl(0.16, 0.18, 2.5, trim, x, 1.35, front + 1.15);
    }
    bag.add(gableRoofGeometry(4.4, 2.2, 0.9, 0.1), roof, 0, 2.7, front + 1.0);
  } else if (spec.grammar === 'barn') {
    bag.box(3.2, 3.0, 0.12, pal.timber, 0, 1.5, front);
    bag.box(1.4, 1.1, 0.1, windowColor, 0, wallH - 0.4, front);
  } else if (spec.grammar === 'apartment' || spec.grammar === 'midrise' || spec.grammar === 'tower' || spec.grammar === 'courtyard') {
    bag.box(1.4, 2.2, 0.12, accent, 0, 1.1, front);
    bag.box(2.2, 0.16, 1.1, trim, 0, 2.3, front + 0.4);
  } else if (spec.grammar === 'duplex') {
    bag.box(0.85, 1.9, 0.1, accent, -mass.w * 0.22, 0.95, front);
    bag.box(0.85, 1.9, 0.1, shiftLight(accent, 0.08), mass.w * 0.22, 0.95, front);
  } else if (spec.grammar === 'terrace') {
    const units = Math.max(3, Math.round(spec.density / 2));
    const unitW = mass.w / units;
    for (let i = 0; i < units; i++) {
      const x = -mass.w / 2 + unitW * (i + 0.5);
      bag.box(0.75, 1.85, 0.1, hslDoor(spec, i), x, 0.92, front);
    }
  } else {
    bag.box(0.9, 1.95, 0.1, accent, spec.identity.accent > 0.5 ? 1.1 : -1.1, 0.98, front);
  }

  if (detail < 0.35) return;
  addWindows(bag, spec, mass, wallH, windowColor, trim, emit, emitI, detail);
}

function hslDoor(spec: BuildingSpec, i: number): THREE.Color {
  return new THREE.Color().setHSL(((spec.identity.doorHue + i * 28) % 360) / 360, 0.4, 0.38);
}

function addWindows(
  bag: MeshBag,
  spec: BuildingSpec,
  mass: Mass,
  wallH: number,
  windowColor: THREE.Color,
  trim: THREE.Color,
  emit: THREE.Color | undefined,
  emitI: number,
  detail: number,
): void {
  const cols = spec.grammar === 'terrace' ? Math.max(3, Math.round(spec.density / 2)) : spec.grammar === 'factory' ? 5 : spec.storeys > 3 ? 4 : 2;
  const rows = Math.max(1, spec.storeys - (spec.grammar === 'shop' || spec.grammar === 'mixedUse' ? 1 : 0));
  const startY = spec.grammar === 'shop' || spec.grammar === 'mixedUse' ? STOREY + 0.7 : 1.55;
  const front = mass.d / 2 + 0.03;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (spec.occupancy === 'partial' && (c + r) % 2 === 0 && emitI > 0) {
        bag.box(0.7, 0.9, 0.08, windowColor.clone().offsetHSL(0, -0.1, -0.08), xAt(mass.w, cols, c), startY + r * STOREY, front);
        continue;
      }
      const boarded = spec.occupancy === 'abandoned' || spec.condition === 'derelict';
      const color = boarded ? new THREE.Color('#6a5a48') : windowColor;
      bag.box(1.18, 1.32, 0.06, trim, xAt(mass.w, cols, c), startY + r * STOREY, front - 0.01);
      bag.box(0.98, 1.14, 0.08, color, xAt(mass.w, cols, c), startY + r * STOREY, front, 0, boarded ? undefined : emit, boarded ? 0 : emitI);
    }
  }
  if (detail >= 0.55 && spec.grammar !== 'factory') {
    const sideCols = spec.storeys > 3 ? 3 : 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < sideCols; c++) {
        const z = -mass.d / 2 + ((c + 0.5) * mass.d) / sideCols;
        bag.box(0.08, 1.05, 0.78, windowColor, mass.w / 2 + 0.03, startY + r * STOREY, z, 0, emit, emitI * 0.7);
      }
    }
  }
  void wallH;
}

function xAt(width: number, cols: number, c: number): number {
  return -width / 2 + ((c + 0.5) * width) / cols;
}

function addIdentity(
  bag: MeshBag,
  spec: BuildingSpec,
  mass: Mass,
  wallH: number,
  accent: THREE.Color,
  trim: THREE.Color,
  detail: number,
): void {
  if (detail < 0.5) return;
  if (spec.identity.accent > 0.66) {
    bag.box(0.18, 0.18, 0.18, accent, mass.w / 2 - 0.3, wallH - 0.4, mass.d / 2 + 0.08);
  }
  if (spec.identity.windowRhythm > 0.7 && spec.grammar === 'detached') {
    bag.box(1.3, 1.1, 1.1, trim, 0, wallH + 0.4, mass.d / 2 - 0.2);
  }
}

function addAmenities(
  bag: MeshBag,
  spec: BuildingSpec,
  mass: Mass,
  wallH: number,
  wall: THREE.Color,
  roof: THREE.Color,
  accent: THREE.Color,
  trim: THREE.Color,
  pal: ReturnType<typeof worldPalette>,
  detail: number,
): void {
  const a = spec.amenities;
  const front = mass.d / 2;
  if (a.porch) {
    bag.box(2.6, 0.12, 1.5, trim, 0, 0.12, front + 0.75);
    bag.box(2.4, 0.1, 1.4, roof, 0, 2.25, front + 0.7);
    bag.cyl(0.08, 0.08, 2.1, pal.timber, -1.0, 1.15, front + 1.25);
    bag.cyl(0.08, 0.08, 2.1, pal.timber, 1.0, 1.15, front + 1.25);
  }
  if (a.extension) {
    bag.box(3.2, wallH * 0.72, 3.4, wall, mass.w / 2 + 1.5, wallH * 0.36, -0.4);
    bag.add(gableRoofGeometry(3.3, 3.5, 1.1, 0.15), roof, mass.w / 2 + 1.5, wallH * 0.72, -0.4);
  }
  if (a.garage) {
    bag.box(3.4, 2.3, 4.2, shiftLight(wall, -0.04), -mass.w / 2 - 1.9, 1.15, 0.6);
    bag.box(2.4, 1.8, 0.1, pal.timber, -mass.w / 2 - 1.9, 0.95, 2.75);
  }
  if (a.conservatory) {
    bag.box(2.8, 2.1, 2.2, mix(pal.glass, pal.trim, 0.35), mass.w / 2 + 1.5, 1.05, front - 0.4);
  }
  if (detail < 0.55) return;
  if (a.path) bag.box(1.1, 0.06, 3.2, pal.path, 0, 0.03, front + 2.4);
  if (a.fence) {
    bag.box(mass.w + 3.2, 0.7, 0.08, pal.timber, 0, 0.35, front + 4.1);
    bag.box(0.08, 0.7, mass.d + 5.5, pal.timber, mass.w / 2 + 1.8, 0.35, 1.2);
    bag.box(0.08, 0.7, mass.d + 5.5, pal.timber, -mass.w / 2 - 1.8, 0.35, 1.2);
  }
  if (a.garden) {
    bag.box(2.2, 0.18, 1.1, pal.vegetation, -mass.w / 2 + 0.4, 0.1, front + 2.2);
    bag.box(1.6, 0.22, 0.8, shiftLight(pal.vegetation, 0.06), mass.w / 2 - 0.6, 0.12, front + 2.4);
  }
  if (a.dormer) {
    bag.box(1.4, 1.0, 1.2, wall, 1.2, wallH + 0.7, front - 0.8);
  }
  void accent;
}

function addCondition(
  bag: MeshBag,
  spec: BuildingSpec,
  mass: Mass,
  wallH: number,
  pal: ReturnType<typeof worldPalette>,
  cond: { fade: number; weeds: number; damage: number },
  detail: number,
): void {
  if (cond.weeds > 0.3) {
    bag.box(1.8, 0.45 + cond.weeds * 0.55, 0.9, mix(pal.vegetation, pal.terrain, 0.15), mass.w / 2 - 0.2, 0.28, mass.d / 2 + 0.9);
    bag.box(1.4, 0.5, 0.8, pal.vegetation, -mass.w / 2 + 0.4, 0.3, -mass.d / 2 - 0.6);
  }
  if (cond.damage > 0.4) {
    bag.box(1.8, 0.16, 2.1, shiftLight(pal.timber, -0.12), 0.6, wallH + 0.55, 0.3);
    bag.box(1.1, 0.14, 1.4, shiftLight(pal.timber, -0.18), -1.1, wallH + 0.35, -0.5);
  }
  if (spec.condition === 'repair' || spec.occupancy === 'renovation') {
    bag.box(0.12, wallH + 1.2, 0.12, pal.scaffold, mass.w / 2 + 0.4, (wallH + 1.2) / 2, mass.d / 2 + 0.3);
    bag.box(0.12, wallH + 1.2, 0.12, pal.scaffold, -mass.w / 2 - 0.4, (wallH + 1.2) / 2, mass.d / 2 + 0.3);
    bag.box(mass.w + 1.0, 0.1, 0.1, pal.scaffold, 0, wallH * 0.55, mass.d / 2 + 0.3);
    bag.box(mass.w + 1.0, 0.1, 0.1, pal.scaffold, 0, wallH * 0.9, mass.d / 2 + 0.3);
  }
  if (spec.condition === 'new' && detail >= 0.5) {
    bag.box(1.4, 0.5, 0.8, pal.timber, mass.w / 2 + 1.2, 0.25, -mass.d / 2);
  }
}

function addOccupancy(
  bag: MeshBag,
  spec: BuildingSpec,
  mass: Mass,
  wallH: number,
  accent: THREE.Color,
  pal: ReturnType<typeof worldPalette>,
  detail: number,
  lit: number,
): void {
  if (detail < 0.5) return;
  const front = mass.d / 2 + 0.7;
  switch (spec.occupancy) {
    case 'occupied':
      bag.box(0.45, 0.4, 0.45, accent, 1.6, 0.22, front);
      if (spec.amenities.garden) bag.box(0.9, 0.08, 0.08, pal.timber, -1.4, 1.5, front);
      break;
    case 'partial':
      bag.box(0.4, 0.35, 0.4, accent, -1.5, 0.2, front);
      break;
    case 'temporary':
      bag.box(0.7, 1.6, 0.08, pal.timber, 0, 0.85, mass.d / 2 + 0.08);
      break;
    case 'vacant':
      bag.box(0.9, 0.12, 0.08, pal.trim, 0, 1.5, mass.d / 2 + 0.08);
      break;
    case 'abandoned':
      bag.box(0.85, 1.7, 0.1, pal.timber, 0, 0.9, mass.d / 2 + 0.08);
      bag.box(1.6, 0.12, 0.1, pal.timber, -1.4, 1.6, mass.d / 2 + 0.08);
      break;
    case 'renovation':
      bag.box(0.8, 0.5, 0.6, pal.scaffold, 1.8, 0.28, front);
      break;
    default: {
      const _never: never = spec.occupancy;
      return _never;
    }
  }
  void wallH;
  void lit;
  void clamp;
  void functionColor;
}
