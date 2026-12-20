/**
 * Presentation ↔ Simulation contract types (see simwhere-docs architecture §4 and simulation model).
 * In M1 Track V, these types are served by ScriptedValleyFixture.
 * In M2, the Rust WASM worker implements this same contract without changing render/input/ui.
 */

export const MAP_SIZE = 48;

export interface TileCoord {
  x: number;
  z: number;
}

export type TerrainKind = 'grass' | 'forest' | 'water' | 'rock';
export type DesignationKind = 'none' | 'homes' | 'work' | 'green';
export type RoadKind = 'none' | 'country' | 'lane' | 'bridge';

export interface TileData {
  x: number;
  z: number;
  terrain: TerrainKind;
  /** World elevation in meters/units; water level is 0. */
  height: number;
  road: RoadKind;
  /** Game tick when road tile was laid (for build-in animation). */
  roadBuiltTick: number;
  designation: DesignationKind;
  /** Game tick when designation was painted (for settle animation). */
  designatedTick: number;
  /** Foot traffic warmth 0..1 (drives subtle worn paths). */
  footTraffic: number;
  /** Optional building id occupying this tile. */
  buildingId: number | null;
}

export type BuildingKind = 'cottage' | 'workshop' | 'mill';
export type BuildingState = 'site' | 'occupied' | 'vacant' | 'abandoned';
export type AdditionKind =
  | 'porch'
  | 'extension'
  | 'second_storey'
  | 'chimney'
  | 'shed'
  | 'awning'
  | 'waterwheel';

export interface BuildingView {
  id: number;
  kind: BuildingKind;
  name: string;
  tile: TileCoord;
  /** Facing direction in radians (towards frontage road). */
  facing: number;
  state: BuildingState;
  /** 0..1 construction progress while state === 'site', 1 when built. */
  progress: number;
  /** 0 = construction site, 1 = base building, 2 = accreted, 3 = mature. */
  stage: 0 | 1 | 2 | 3;
  additions: AdditionKind[];
  /** True only when occupied and dusk/night (invariant I11). */
  lit: boolean;
  /** Deterministic appearance seed. */
  seed: number;
  occupantName: string | null;
  smokeActive: boolean;
  builtTick: number;
}

export type TripKind = 'walker' | 'cart';
export type TripPurpose = 'arrive' | 'work_local' | 'work_commute' | 'leisure';

export interface TripView {
  id: number;
  personName: string;
  householdName: string;
  garmentColor: string;
  kind: TripKind;
  purpose: TripPurpose;
  path: TileCoord[];
  departTick: number;
  arriveTick: number;
  destinationLabel: string;
}

export type EntityRef =
  | { kind: 'building'; id: number }
  | { kind: 'trip'; id: number }
  | { kind: 'tile'; x: number; z: number }
  | { kind: 'landmark'; id: 'bridge' | 'river' | 'country_road' };

export interface InspectionFactor {
  label: string;
  sign: '+' | '-' | '~';
  detail?: string;
}

export interface Inspection {
  ref: EntityRef;
  title: string;
  subtitle: string;
  badge: string;
  summary: string;
  factors: InspectionFactor[];
  history: string[];
  worldPos: TileCoord;
}

export interface WorldEvent {
  id: number;
  tick: number;
  kind: 'arrival' | 'reopened' | 'built' | 'accreted' | 'road';
  title: string;
  subtitle?: string;
  tile?: TileCoord;
}

export type StewardCommand =
  | { type: 'BuildRoad'; path: TileCoord[] }
  | { type: 'Designate'; tiles: TileCoord[]; kind: DesignationKind }
  | { type: 'Clear'; tiles: TileCoord[] }
  | { type: 'Undo' }
  | { type: 'SetSpeed'; speed: 0 | 1 | 3 }
  | { type: 'SetTimeOfDay'; normalized: number };

export interface CommandResult {
  accepted: boolean;
  reason?: string;
}

export interface RoadPreviewTile {
  x: number;
  z: number;
  valid: boolean;
  alreadyRoad: boolean;
  reason?: string;
}

export interface RoadPreview {
  tiles: RoadPreviewTile[];
  valid: boolean;
  cost: number;
  reason?: string;
}

export interface DesignatePreviewTile {
  x: number;
  z: number;
  valid: boolean;
  hasRoadAccess: boolean;
  reason?: string;
}

export interface DesignatePreview {
  tiles: DesignatePreviewTile[];
  validCount: number;
  cost: number;
}

export interface ViewFrame {
  tick: number;
  day: number;
  /** 0 = midnight, 0.25 = dawn, 0.5 = noon, 0.75 = dusk */
  timeOfDay: number;
  speed: 0 | 1 | 3;
  treasury: number;
  canUndo: boolean;
  mapSize: number;
  tiles: TileData[];
  buildings: BuildingView[];
  trips: TripView[];
  events: WorldEvent[];
  /** Incremented whenever terrain/road/designation state changes. */
  terrainVersion: number;
  /** Incremented whenever building geometry/state changes. */
  buildingVersion: number;
}

export interface SimBridge {
  apply(command: StewardCommand): CommandResult;
  step(dtSeconds: number): void;
  viewFrame(): ViewFrame;
  inspect(ref: EntityRef): Inspection | null;
  previewRoad(from: TileCoord, to: TileCoord): RoadPreview;
  previewDesignate(tiles: TileCoord[], kind: DesignationKind): DesignatePreview;
}
