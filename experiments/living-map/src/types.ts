export type FunctionKind =
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'civic'
  | 'agricultural'
  | 'mixed';

export type GrammarId =
  | 'detached'
  | 'duplex'
  | 'terrace'
  | 'apartment'
  | 'shop'
  | 'workshop'
  | 'factory'
  | 'civic'
  | 'barn'
  | 'mixedUse'
  | 'courtyard'
  | 'midrise'
  | 'tower';

export type RoofKind = 'gable' | 'hip' | 'flat' | 'sawtooth' | 'shed' | 'mansard';

export type ConditionId =
  | 'new'
  | 'maintained'
  | 'aging'
  | 'neglected'
  | 'damaged'
  | 'derelict'
  | 'repair';

export type OccupancyId =
  | 'occupied'
  | 'partial'
  | 'temporary'
  | 'vacant'
  | 'abandoned'
  | 'renovation';

export type InvestmentId = 'modest' | 'comfortable' | 'invested' | 'lavish';

export type TreatmentId = 'graphic' | 'painted' | 'cartographic';

export type ColorMode = 'roof' | 'facade' | 'mass' | 'accent';

export type SceneId = 'catalog' | 'mixed' | 'street' | 'unequal' | 'dense';

export type ScaleId = 'regional' | 'city' | 'neighborhood';

export type EvalMode =
  | 'normal'
  | 'grayscale'
  | 'silhouette'
  | 'squint'
  | 'deuteranopia'
  | 'protanopia'
  | 'tritanopia';

export type TimeOfDay = 'day' | 'dusk' | 'night';

export type SeasonId = 'summer' | 'autumn' | 'winter';

export interface AmenityFlags {
  porch: boolean;
  extension: boolean;
  garage: boolean;
  conservatory: boolean;
  garden: boolean;
  fence: boolean;
  path: boolean;
  dormer: boolean;
}

export interface BuildingSpec {
  id: string;
  name: string;
  grammar: GrammarId;
  function: FunctionKind;
  seed: number;
  x: number;
  z: number;
  rot: number;
  storeys: number;
  density: number;
  investment: InvestmentId;
  condition: ConditionId;
  occupancy: OccupancyId;
  amenities: AmenityFlags;
  identity: {
    doorHue: number;
    roofShift: number;
    chimneySide: -1 | 1;
    windowRhythm: number;
    accent: number;
  };
  historyNote?: string;
  convertedFrom?: GrammarId;
}

export interface RoadSeg {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  kind: 'local' | 'arterial' | 'highway' | 'path' | 'rail';
}

export interface Patch {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'lot' | 'yard' | 'field' | 'plaza' | 'water' | 'park' | 'apron' | 'parking';
}

export interface TreeSpec {
  x: number;
  z: number;
  s: number;
  kind: 'round' | 'column' | 'orchard';
}

export interface ActorSpec {
  id: string;
  kind: 'walker' | 'cart' | 'van';
  path: Array<{ x: number; z: number }>;
  speed: number;
  hue: number;
}

export interface SceneSpec {
  id: SceneId;
  title: string;
  purpose: string;
  authored: true;
  size: number;
  buildings: BuildingSpec[];
  roads: RoadSeg[];
  patches: Patch[];
  trees: TreeSpec[];
  actors: ActorSpec[];
  epochs?: Array<{ label: string; buildings: BuildingSpec[] }>;
}

export interface LabSettings {
  scene: SceneId;
  treatment: TreatmentId;
  colorMode: ColorMode;
  scale: ScaleId;
  evalMode: EvalMode;
  time: TimeOfDay;
  season: SeasonId;
  epoch: number;
  seed: number;
  terrainSat: number;
  terrainLight: number;
  roadContrast: number;
  archIntensity: number;
  semanticSep: number;
  materialComplexity: number;
  surfaceDetail: number;
  archDetail: number;
  shadow: number;
  edge: number;
  vegetation: number;
  motion: boolean;
  hud: boolean;
}

export const DEFAULT_SETTINGS: LabSettings = {
  scene: 'catalog',
  treatment: 'painted',
  colorMode: 'roof',
  scale: 'city',
  evalMode: 'normal',
  time: 'day',
  season: 'summer',
  epoch: 0,
  seed: 17,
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
  motion: false,
  hud: true,
};
