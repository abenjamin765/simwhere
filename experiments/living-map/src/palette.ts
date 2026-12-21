import * as THREE from 'three';
import type { ColorMode, FunctionKind, LabSettings, SeasonId, TreatmentId } from './types';
import { clamp, lerp } from './rng';

export const STARTING = {
  terrain: '#EAECE0',
  water: '#9ACBD7',
  vegetation: '#85AB83',
  roads: '#555C62',
  residential: '#D88168',
  commercial: '#438D9C',
  industrial: '#7B8298',
  civic: '#E0B65C',
  agricultural: '#C4A15A',
  mixed: '#6F9A8A',
} as const;

const FUNCTION_HUE: Record<FunctionKind, number> = {
  residential: 14,
  commercial: 188,
  industrial: 228,
  civic: 42,
  agricultural: 28,
  mixed: 162,
};

export function hexToColor(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

export function hsl(h: number, s: number, l: number): THREE.Color {
  return new THREE.Color().setHSL(
    ((h % 360) + 360) % 360 / 360,
    clamp(s, 0, 1),
    clamp(l, 0, 1),
    THREE.SRGBColorSpace,
  );
}

export function mix(a: THREE.Color, b: THREE.Color, t: number): THREE.Color {
  return a.clone().lerp(b, clamp(t, 0, 1));
}

export function shiftLight(c: THREE.Color, dl: number): THREE.Color {
  const hslValue = { h: 0, s: 0, l: 0 };
  c.getHSL(hslValue, THREE.SRGBColorSpace);
  return hsl(hslValue.h * 360, hslValue.s, clamp(hslValue.l + dl, 0.04, 0.96));
}

export function fade(c: THREE.Color, amount: number): THREE.Color {
  const gray = new THREE.Color('#8d877c');
  return mix(c, gray, amount);
}

export interface WorldPalette {
  terrain: THREE.Color;
  water: THREE.Color;
  vegetation: THREE.Color;
  road: THREE.Color;
  roadEdge: THREE.Color;
  path: THREE.Color;
  rail: THREE.Color;
  lot: THREE.Color;
  field: THREE.Color;
  plaza: THREE.Color;
  apron: THREE.Color;
  parking: THREE.Color;
  plaster: THREE.Color;
  timber: THREE.Color;
  glass: THREE.Color;
  glassLit: THREE.Color;
  trim: THREE.Color;
  scaffold: THREE.Color;
  void: THREE.Color;
}

export function worldPalette(settings: LabSettings): WorldPalette {
  const sat = settings.terrainSat;
  const light = settings.terrainLight;
  const season = settings.season;
  const terrain = seasonTerrain(season, sat, light);
  const veg = seasonVegetation(season, sat);
  return {
    terrain,
    water: hexToColor('#8FCFE0'),
    vegetation: veg,
    road: hsl(214, 0.08, lerp(0.54, 0.4, settings.roadContrast)),
    roadEdge: hsl(210, 0.05, 0.82),
    path: hsl(40, 0.08, 0.86),
    rail: hsl(220, 0.08, 0.32),
    lot: mix(terrain, hsl(210, 0.05, 0.74), 0.4),
    field: hsl(118, 0.52, 0.52),
    plaza: hsl(42, 0.05, 0.93),
    apron: hsl(210, 0.05, 0.8),
    parking: hsl(214, 0.06, 0.68),
    plaster: hsl(40, 0.08, 0.97),
    timber: hsl(28, 0.22, 0.42),
    glass: hsl(198, 0.48, 0.58),
    glassLit: hsl(42, 0.78, 0.68),
    trim: hsl(40, 0.06, 0.96),
    scaffold: hsl(32, 0.22, 0.55),
    void: new THREE.Color('#eef2f6'),
  };
}

function seasonTerrain(season: SeasonId, sat: number, light: number): THREE.Color {
  switch (season) {
    case 'summer':
      return hsl(210, sat * 0.12, Math.min(0.8, light));
    case 'autumn':
      return hsl(48, sat * 0.4, light * 0.96);
    case 'winter':
      return hsl(90, sat * 0.12, Math.min(0.94, light + 0.04));
    default: {
      const _never: never = season;
      return _never;
    }
  }
}

function seasonVegetation(season: SeasonId, sat: number): THREE.Color {
  switch (season) {
    case 'summer':
      return hsl(118, 0.55 + sat * 0.15, 0.48);
    case 'autumn':
      return hsl(32, 0.38, 0.46);
    case 'winter':
      return hsl(140, 0.08, 0.5);
    default: {
      const _never: never = season;
      return _never;
    }
  }
}

export function functionColor(
  fn: FunctionKind,
  settings: LabSettings,
  identityShift = 0,
): THREE.Color {
  const sep = settings.semanticSep;
  const intensity = settings.archIntensity;
  const hue = FUNCTION_HUE[fn] + identityShift * 10 * (1 - sep);
  const sat = lerp(0.38, 0.78, intensity) * lerp(0.7, 1, sep);
  let light = 0.56;
  if (fn === 'civic') light = 0.64;
  if (fn === 'agricultural') light = 0.5;
  if (fn === 'industrial') light = 0.46;
  if (fn === 'commercial') light = 0.48;
  if (fn === 'mixed') light = 0.52;
  if (settings.treatment === 'graphic') {
    light = fn === 'civic' ? 0.7 : fn === 'industrial' ? 0.42 : 0.54;
  }
  return hsl(hue, sat, light);
}

export function facadeColor(
  fn: FunctionKind,
  settings: LabSettings,
  identityShift: number,
  plaster: THREE.Color,
): THREE.Color {
  const semantic = functionColor(fn, settings, identityShift);
  switch (settings.colorMode) {
    case 'mass':
      return semantic;
    case 'facade':
      return mix(plaster, semantic, 0.72);
    case 'roof':
      return mix(plaster, semantic, 0.04 + identityShift * 0.02);
    case 'accent':
      return mix(plaster, semantic, 0.04);
    default: {
      const _never: never = settings.colorMode;
      return _never;
    }
  }
}

export function roofColor(
  fn: FunctionKind,
  settings: LabSettings,
  identityShift: number,
): THREE.Color {
  const semantic = functionColor(fn, settings, identityShift);
  switch (settings.colorMode) {
    case 'mass':
    case 'roof':
      return semantic;
    case 'facade':
      return mix(semantic, hsl(24, 0.18, 0.38), 0.45);
    case 'accent':
      return mix(hsl(24, 0.22, 0.4), semantic, 0.28);
    default: {
      const _never: never = settings.colorMode;
      return _never;
    }
  }
}

export function accentColor(
  fn: FunctionKind,
  settings: LabSettings,
  doorHue: number,
): THREE.Color {
  const semantic = functionColor(fn, settings, 0);
  if (settings.colorMode === 'accent' || settings.treatment === 'painted') {
    return hsl(doorHue, 0.42, 0.38);
  }
  return mix(semantic, hsl(doorHue, 0.4, 0.36), 0.35);
}

export function treatmentDefaults(treatment: TreatmentId): Partial<LabSettings> {
  switch (treatment) {
    case 'graphic':
      return {
        colorMode: 'mass',
        terrainSat: 0.06,
        terrainLight: 0.8,
        roadContrast: 0.94,
        archIntensity: 0.92,
        semanticSep: 0.95,
        materialComplexity: 0.08,
        surfaceDetail: 0.02,
        archDetail: 0.45,
        shadow: 0.22,
        edge: 0.7,
        vegetation: 0.7,
      };
    case 'painted':
      return {
        colorMode: 'roof',
        terrainSat: 0.08,
        terrainLight: 0.79,
        roadContrast: 0.9,
        archIntensity: 0.78,
        semanticSep: 0.84,
        materialComplexity: 0.35,
        surfaceDetail: 0.12,
        archDetail: 0.72,
        shadow: 0.24,
        edge: 0.4,
        vegetation: 0.85,
      };
    case 'cartographic':
      return {
        colorMode: 'roof',
        terrainSat: 0.07,
        terrainLight: 0.795,
        roadContrast: 0.92,
        archIntensity: 0.86,
        semanticSep: 0.9,
        materialComplexity: 0.18,
        surfaceDetail: 0.06,
        archDetail: 0.55,
        shadow: 0.28,
        edge: 0.55,
        vegetation: 0.72,
      };
    default: {
      const _never: never = treatment;
      return _never;
    }
  }
}

export function applyColorModeDefaults(mode: ColorMode): Partial<LabSettings> {
  return { colorMode: mode };
}
