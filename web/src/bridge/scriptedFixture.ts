import {
  BuildingView,
  CommandResult,
  DesignatePreview,
  DesignatePreviewTile,
  DesignationKind,
  EntityRef,
  Inspection,
  MAP_SIZE,
  RoadPreview,
  RoadPreviewTile,
  SimBridge,
  StewardCommand,
  TileCoord,
  TileData,
  TripView,
  ViewFrame,
  WorldEvent,
} from './types';
import {
  BRIDGE_TILES,
  EAST_GATEWAY,
  OLD_MILL_TILE,
  WEST_GATEWAY,
  generateValleyTiles,
  inBounds,
  tileIndex,
} from './valleyMap';

/**
 * ScriptedValleyFixture — clearly isolated presentation fixture for M1 Track V.
 *
 * NOT a real simulation engine. Implements the SimBridge contract so the renderer,
 * input tools, and contextual UI can be built, felt, and evaluated before M2 wires
 * up the deterministic Rust/WASM simulation.
 */

const HOUSEHOLD_ROSTER = [
  { surname: 'Moreau', adult: 'Inès Moreau', color: '#c45b3d', homeName: 'Moreau Cottage' },
  { surname: 'Okafor', adult: 'Tomas Okafor', color: '#3b6ea5', homeName: 'Okafor House' },
  { surname: 'Lindqvist', adult: 'Freja Lindqvist', color: '#5c8a58', homeName: 'Lindqvist Cottage' },
  { surname: 'Haddad', adult: 'Samir Haddad', color: '#b8842e', homeName: 'Haddad Home' },
  { surname: 'Sato', adult: 'Kenji Sato', color: '#8f4f6e', homeName: 'Sato Cottage' },
  { surname: 'Vance', adult: 'Clara Vance', color: '#477b78', homeName: 'Vance House' },
  { surname: 'Kowalski', adult: 'Marek Kowalski', color: '#9c5234', homeName: 'Kowalski Cottage' },
  { surname: 'Alvarez', adult: 'Lucía Alvarez', color: '#6b5b95', homeName: 'Alvarez Home' },
];

const WORKSHOP_ROSTER = [
  { name: 'Bramwell Carpentry', owner: 'Arthur Bramwell', color: '#9a6332' },
  { name: 'Alder Wheelwright', owner: 'Maren Alder', color: '#6e503b' },
  { name: 'Riverstone Pottery', owner: 'Nadia Bell', color: '#b56746' },
  { name: 'Oak & Iron Smithy', owner: 'Owen Croft', color: '#515862' },
];

const ROAD_COST_PER_TILE = 6;
const GREEN_COST_PER_TILE = 4;

interface UndoSnapshot {
  createdAtMs: number;
  tiles: Array<{
    index: number;
    road: TileData['road'];
    roadBuiltTick: number;
    designation: DesignationKind;
    designatedTick: number;
    terrain: TileData['terrain'];
    buildingId: number | null;
  }>;
  treasury: number;
}

export class ScriptedValleyFixture implements SimBridge {
  private tiles: TileData[];
  private buildings: BuildingView[] = [];
  private trips: TripView[] = [];
  private events: WorldEvent[] = [];

  private tick = 0;
  private day = 1;
  /** Starts at gentle morning (~0.30 = 7:15 AM) so the valley feels warm and inviting immediately. */
  private timeOfDay = 0.31;
  private speed: 0 | 1 | 3 = 1;
  private treasury = 240;

  private nextBuildingId = 2;
  private nextTripId = 1;
  private nextEventId = 1;
  private householdCursor = 0;
  private workshopCursor = 0;

  private terrainVersion = 1;
  private buildingVersion = 1;

  private pendingArrivals = new Set<string>();
  private millReopened = false;
  private undoStack: UndoSnapshot[] = [];

  /** 1 game day = ~48 real seconds at 1x (smooth, contemplative). 144 ticks/day -> 3 ticks/sec. */
  private readonly ticksPerSecond = 3.0;
  private readonly ticksPerDay = 144;
  private tickAccumulator = 0;
  private lastAmbientCartTick = -20;
  private lastWalkerSpawnTick = 0;

  constructor() {
    this.tiles = generateValleyTiles();

    // Place the abandoned Old Mill by the river
    const millTile = this.getTile(OLD_MILL_TILE.x, OLD_MILL_TILE.z);
    if (millTile) {
      millTile.buildingId = 1;
    }
    this.buildings.push({
      id: 1,
      kind: 'mill',
      name: 'The Old Mill',
      tile: { ...OLD_MILL_TILE },
      facing: Math.PI * 0.5,
      state: 'abandoned',
      progress: 1,
      stage: 2,
      additions: ['waterwheel', 'chimney'],
      lit: false,
      seed: 101,
      occupantName: null,
      smokeActive: false,
      builtTick: -1000,
    });

    // Spawn an initial passing cart along the country road (just like GAME_DESIGN.md 0:00)
    this.spawnPassingCart();
  }

  public getTile(x: number, z: number): TileData | null {
    if (!inBounds(x, z)) return null;
    return this.tiles[tileIndex(x, z)];
  }

  public viewFrame(): ViewFrame {
    const now = performance.now();
    this.undoStack = this.undoStack.filter((u) => now - u.createdAtMs <= 10_000);
    return {
      tick: this.tick,
      day: this.day,
      timeOfDay: this.timeOfDay,
      speed: this.speed,
      treasury: this.treasury,
      canUndo: this.undoStack.length > 0,
      mapSize: MAP_SIZE,
      tiles: this.tiles,
      buildings: this.buildings,
      trips: this.trips,
      events: this.events.slice(-6),
      terrainVersion: this.terrainVersion,
      buildingVersion: this.buildingVersion,
    };
  }

  public apply(command: StewardCommand): CommandResult {
    switch (command.type) {
      case 'SetSpeed':
        this.speed = command.speed;
        return { accepted: true };

      case 'SetTimeOfDay': {
        const norm = ((command.normalized % 1) + 1) % 1;
        this.timeOfDay = norm;
        this.refreshLighting();
        return { accepted: true };
      }

      case 'Undo':
        return this.performUndo();

      case 'BuildRoad':
        return this.applyBuildRoad(command.path);

      case 'Designate':
        return this.applyDesignate(command.tiles, command.kind);

      case 'Clear':
        return this.applyClear(command.tiles);
    }
  }

  public previewRoad(from: TileCoord, to: TileCoord): RoadPreview {
    const path = this.buildOrthogonalPath(from, to);
    const tiles: RoadPreviewTile[] = [];
    let newTiles = 0;
    let connected = false;
    let firstError: string | undefined;

    for (const pt of path) {
      const t = this.getTile(pt.x, pt.z);
      if (!t) {
        tiles.push({ x: pt.x, z: pt.z, valid: false, alreadyRoad: false, reason: 'Outside valley' });
        firstError ??= 'Outside the valley';
        continue;
      }
      if (t.road !== 'none') {
        connected = true;
        tiles.push({ x: pt.x, z: pt.z, valid: true, alreadyRoad: true });
        continue;
      }
      if (this.hasAdjacentRoad(pt.x, pt.z)) {
        connected = true;
      }
      if (t.terrain === 'water') {
        tiles.push({ x: pt.x, z: pt.z, valid: false, alreadyRoad: false, reason: 'Needs a bridge' });
        firstError ??= 'Cannot lay a lane across water';
        continue;
      }
      if (t.terrain === 'rock' || t.height > 3.6) {
        tiles.push({ x: pt.x, z: pt.z, valid: false, alreadyRoad: false, reason: 'Too steep' });
        firstError ??= 'Hillside is too steep';
        continue;
      }
      if (t.buildingId !== null) {
        tiles.push({ x: pt.x, z: pt.z, valid: false, alreadyRoad: false, reason: 'Occupied' });
        firstError ??= 'A building stands here';
        continue;
      }
      newTiles++;
      tiles.push({ x: pt.x, z: pt.z, valid: true, alreadyRoad: false });
    }

    const cost = newTiles * ROAD_COST_PER_TILE;
    if (!connected) {
      firstError ??= 'Start or connect to an existing road';
    } else if (cost > this.treasury) {
      firstError ??= `Needs ${cost} (purse has ${this.treasury})`;
    }

    const valid = !firstError && connected && newTiles > 0 && cost <= this.treasury;
    if (!connected) {
      for (const tile of tiles) {
        if (!tile.alreadyRoad) tile.valid = false;
      }
    }

    return { tiles, valid, cost, reason: firstError };
  }

  public previewDesignate(coords: TileCoord[], kind: DesignationKind): DesignatePreview {
    const tiles: DesignatePreviewTile[] = [];
    let validCount = 0;
    for (const pt of coords) {
      const t = this.getTile(pt.x, pt.z);
      if (!t || t.terrain === 'water' || t.terrain === 'rock' || t.road !== 'none' || t.buildingId !== null) {
        tiles.push({ x: pt.x, z: pt.z, valid: false, hasRoadAccess: false, reason: 'Unavailable' });
        continue;
      }
      if (kind === 'green') {
        validCount++;
        tiles.push({ x: pt.x, z: pt.z, valid: true, hasRoadAccess: true });
        continue;
      }
      const hasRoadAccess = this.hasNearbyRoad(pt.x, pt.z, 2);
      const valid = hasRoadAccess && t.designation !== kind;
      if (valid) validCount++;
      tiles.push({
        x: pt.x,
        z: pt.z,
        valid: hasRoadAccess,
        hasRoadAccess,
        reason: hasRoadAccess ? undefined : 'Needs a nearby road',
      });
    }
    const cost = kind === 'green' ? validCount * GREEN_COST_PER_TILE : 0;
    return { tiles, validCount, cost };
  }

  public step(dtSeconds: number): void {
    const effectiveDt = dtSeconds * this.speed;
    if (effectiveDt <= 0) return;

    this.tickAccumulator += effectiveDt * this.ticksPerSecond;
    while (this.tickAccumulator >= 1) {
      this.tickAccumulator -= 1;
      this.advanceOneTick();
    }
  }

  public inspect(ref: EntityRef): Inspection | null {
    if (ref.kind === 'building') {
      const b = this.buildings.find((item) => item.id === ref.id);
      if (!b) return null;
      return this.inspectBuilding(b);
    }

    if (ref.kind === 'trip') {
      const tr = this.trips.find((item) => item.id === ref.id);
      if (!tr) return null;
      return this.inspectTrip(tr);
    }

    if (ref.kind === 'landmark') {
      if (ref.id === 'bridge') {
        return {
          ref,
          title: 'Old Stone Bridge',
          subtitle: 'Single-lane crossing',
          badge: 'Landmark',
          summary: 'A weathered limestone arch carrying the country road across the valley river.',
          factors: [
            { label: 'Connects the eastern meadow', sign: '+' },
            { label: 'Narrow for heavy carts', sign: '~' },
          ],
          history: [
            'Built Year −84 by valley stonemasons.',
            'Repaired after the spring flood of Year −21.',
          ],
          worldPos: BRIDGE_TILES[1],
        };
      }
      if (ref.id === 'country_road') {
        return {
          ref,
          title: 'Holloway Country Road',
          subtitle: 'Link to the outside world',
          badge: 'Public realm',
          summary: 'Travellers, newcomers and market carts pass along this road between the valley and Holloway.',
          factors: [
            { label: 'Gateway for arriving families', sign: '+' },
            { label: '40 min walk to Holloway jobs', sign: '-' },
          ],
          history: ['Oldest track through the valley; predates the mill.'],
          worldPos: { x: 12, z: 24 },
        };
      }
    }

    if (ref.kind === 'tile') {
      const t = this.getTile(ref.x, ref.z);
      if (!t) return null;
      if (t.buildingId !== null) {
        const b = this.buildings.find((item) => item.id === t.buildingId);
        if (b) return this.inspectBuilding(b);
      }
      if (t.road === 'bridge') {
        return this.inspect({ kind: 'landmark', id: 'bridge' });
      }
      if (t.road === 'country') {
        return this.inspect({ kind: 'landmark', id: 'country_road' });
      }
      if (t.road === 'lane') {
        return {
          ref,
          title: 'Village Lane',
          subtitle: 'Public road',
          badge: 'Public realm',
          summary: 'A newly laid gravel lane opening neighbouring parcels for settlement.',
          factors: [
            { label: 'Connected to country road', sign: '+' },
            { label: 'Frontage ready for lots', sign: '+' },
          ],
          history: [`Laid on Day ${Math.max(1, Math.floor(t.roadBuiltTick / this.ticksPerDay) + 1)}.`],
          worldPos: { x: t.x, z: t.z },
        };
      }
      if (t.designation !== 'none') {
        const label =
          t.designation === 'homes'
            ? 'Designated for Homes'
            : t.designation === 'work'
              ? 'Designated for Work'
              : 'Village Green';
        const hasRoad = this.hasNearbyRoad(t.x, t.z, 2);
        const nearRiver = this.isNearTerrain(t.x, t.z, 'water', 5);
        const nearWorkshop = this.isNearBuildingKind(t.x, t.z, 'workshop', 4);
        const factors: Inspection['factors'] = [];
        if (t.designation !== 'green') {
          factors.push(
            hasRoad
              ? { label: 'Road frontage', sign: '+' }
              : { label: 'No road access yet', sign: '-' },
          );
        }
        if (nearRiver) factors.push({ label: 'Close to the river', sign: '+' });
        if (t.designation === 'homes' && nearWorkshop) {
          factors.push({ label: 'Workshop noise nearby', sign: '-' });
        }
        if (t.designation === 'green') {
          factors.push({ label: 'Lifts nearby home desirability', sign: '+' });
        }
        return {
          ref,
          title: label,
          subtitle: t.designation === 'green' ? 'Public open space' : 'Waiting for a builder',
          badge: 'Parcel',
          summary:
            t.designation === 'homes'
              ? 'Chalked out for a cottage. A family arriving down the country road can settle here.'
              : t.designation === 'work'
                ? 'Set aside for a small workshop once local hands are looking for work.'
                : 'A leafy pocket of meadow and planted trees kept open for the village.',
          factors,
          history: [`Marked on Day ${Math.max(1, Math.floor(t.designatedTick / this.ticksPerDay) + 1)}.`],
          worldPos: { x: t.x, z: t.z },
        };
      }
      return {
        ref,
        title:
          t.terrain === 'water'
            ? 'Valley River'
            : t.terrain === 'forest'
              ? 'Hillside Woodland'
              : t.terrain === 'rock'
                ? 'Limestone Ridge'
                : 'Open Meadow',
        subtitle: t.terrain === 'grass' ? 'Unclaimed valley floor' : 'Natural landscape',
        badge: 'Terrain',
        summary:
          t.terrain === 'water'
            ? 'Cool snowmelt water winding beneath the stone bridge and past the Old Mill.'
            : t.terrain === 'forest'
              ? 'Old oaks and birches sheltering the valley rim.'
              : t.terrain === 'rock'
                ? 'Steep weathered stone framing the northern ridge.'
                : 'Gentle sunlit pasture ready for a road and the first homes.',
        factors:
          t.terrain === 'grass'
            ? [{ label: 'Level ground for building', sign: '+' }]
            : [{ label: 'Natural valley feature', sign: '~' }],
        history: ['Part of the valley long before the first road was laid.'],
        worldPos: { x: t.x, z: t.z },
      };
    }

    return null;
  }

  private inspectBuilding(b: BuildingView): Inspection {
    if (b.kind === 'mill') {
      return {
        ref: { kind: 'building', id: b.id },
        title: b.name,
        subtitle: b.state === 'abandoned' ? 'Abandoned watermill' : 'Reopened · Hale & Daughters',
        badge: b.state === 'abandoned' ? 'Abandoned' : 'Active Mill',
        summary:
          b.state === 'abandoned'
            ? 'Weathered stone and timber mill beside the river. Connect a lane nearby so a miller can reach it.'
            : 'The waterwheel turns again! Grain carts and local hands keep the mill humming.',
        factors:
          b.state === 'abandoned'
            ? [
                { label: 'River power ready', sign: '+' },
                { label: 'No lane to the mill yard', sign: '-' },
              ]
            : [
                { label: 'Connected by village lane', sign: '+' },
                { label: 'Local jobs for valley adults', sign: '+' },
                { label: 'River waterwheel turning', sign: '+' },
              ],
        history:
          b.state === 'abandoned'
            ? [
                'Built Year −62 by the original valley settlers.',
                'Closed Year −9 when the miller’s family moved to the coast.',
              ]
            : [
                'Built Year −62 by the original valley settlers.',
                'Closed Year −9 when the miller’s family moved to the coast.',
                `Reopened on Day ${this.day} by Hale & Daughters.`,
              ],
        worldPos: b.tile,
      };
    }

    if (b.state === 'site') {
      return {
        ref: { kind: 'building', id: b.id },
        title: b.name,
        subtitle: `Under construction (${Math.round(b.progress * 100)}%)`,
        badge: 'Building Site',
        summary:
          b.kind === 'cottage'
            ? `Timber framing is going up for ${b.occupantName ?? 'a new household'}.`
            : 'Carpenters are raising walls and roof beams for a new local workshop.',
        factors: [
          { label: 'Road frontage', sign: '+' },
          { label: 'Materials delivered by cart', sign: '+' },
        ],
        history: [`Ground broken on Day ${Math.max(1, Math.floor(b.builtTick / this.ticksPerDay) + 1)}.`],
        worldPos: b.tile,
      };
    }

    const nearGreen = this.isNearTerrain(b.tile.x, b.tile.z, 'forest', 4) || this.isNearDesignation(b.tile.x, b.tile.z, 'green', 4);
    const nearWorkshop = this.isNearBuildingKind(b.tile.x, b.tile.z, 'workshop', 3);
    const hasLocalWork = this.hasActiveWorkplaces();

    if (b.kind === 'cottage') {
      const stageDesc =
        b.stage === 1
          ? 'Modest one-storey cottage'
          : b.stage === 2
            ? 'Cottage with timber porch'
            : 'Two-storey family house with hearth';
      const factors: Inspection['factors'] = [
        { label: 'Quiet village lane', sign: '+' },
        hasLocalWork
          ? { label: 'Short walk to local work', sign: '+' }
          : { label: 'Long commute to Holloway', sign: '-' },
      ];
      if (nearGreen) factors.push({ label: 'Trees & meadow nearby', sign: '+' });
      if (nearWorkshop) factors.push({ label: 'Sawdust & hammering nearby', sign: '-' });

      const history = [`Built on Day ${Math.max(1, Math.floor(b.builtTick / this.ticksPerDay) + 1)} by the ${b.occupantName ?? 'settler'} family.`];
      if (b.stage >= 2) history.push('Added a front porch after settling in.');
      if (b.stage >= 3) history.push('Raised a second storey as the household flourished.');

      return {
        ref: { kind: 'building', id: b.id },
        title: b.name,
        subtitle: stageDesc,
        badge: b.lit ? 'Home · Lights On' : 'Home',
        summary: b.lit
          ? `The ${b.occupantName} household is home for the evening; warm lamplight glows through the windows.`
          : `Home to the ${b.occupantName} household.`,
        factors,
        history,
        worldPos: b.tile,
      };
    }

    return {
      ref: { kind: 'building', id: b.id },
      title: b.name,
      subtitle: b.stage >= 2 ? 'Busy timber workshop & yard' : 'Small local workshop',
      badge: 'Workshop',
      summary: `Run by ${b.occupantName ?? 'local craftspeople'}. Gives valley residents work close to home.`,
      factors: [
        { label: 'Road access for timber & goods', sign: '+' },
        { label: 'Local hands available nearby', sign: '+' },
        { label: 'Light hammering noise next door', sign: '~' },
      ],
      history: [`Opened on Day ${Math.max(1, Math.floor(b.builtTick / this.ticksPerDay) + 1)}.`],
      worldPos: b.tile,
    };
  }

  private inspectTrip(tr: TripView): Inspection {
    const pos = tr.path[Math.min(tr.path.length - 1, Math.floor(tr.path.length * 0.5))] ?? WEST_GATEWAY;
    if (tr.kind === 'cart') {
      return {
        ref: { kind: 'trip', id: tr.id },
        title: tr.purpose === 'arrive' ? `${tr.householdName} Family Cart` : 'Country Road Cart',
        subtitle: tr.purpose === 'arrive' ? 'Arriving to settle' : 'Passing through toward Holloway',
        badge: 'Cart',
        summary:
          tr.purpose === 'arrive'
            ? `Loaded with trunks and timber beams, heading for ${tr.destinationLabel}.`
            : 'A market wagon travelling the old country road beyond the valley.',
        factors:
          tr.purpose === 'arrive'
            ? [
                { label: 'Designated home lot ready', sign: '+' },
                { label: 'Connected lane from country road', sign: '+' },
              ]
            : [{ label: 'Through-traffic on Holloway Road', sign: '~' }],
        history: [`Entered valley along the country road on Day ${this.day}.`],
        worldPos: pos,
      };
    }

    return {
      ref: { kind: 'trip', id: tr.id },
      title: tr.personName,
      subtitle:
        tr.purpose === 'work_commute'
          ? 'Walking to work in Holloway (40 min)'
          : tr.purpose === 'work_local'
            ? `Walking to ${tr.destinationLabel}`
            : `Strolling toward ${tr.destinationLabel}`,
      badge: 'Resident',
      summary:
        tr.purpose === 'work_commute'
          ? 'Would much rather work closer to home — designating Work lots or reaching the Old Mill would help.'
          : tr.purpose === 'work_local'
            ? 'Enjoys a pleasant five-minute walk along the village lane to work.'
            : 'Taking in the valley air along the lane.',
      factors:
        tr.purpose === 'work_commute'
          ? [
              { label: 'Long walk out of the valley', sign: '-' },
              { label: 'Likes living in the valley', sign: '+' },
            ]
          : [
              { label: 'Short walk to work', sign: '+' },
              { label: 'Peaceful village streets', sign: '+' },
            ],
      history: [`Resident of ${tr.householdName} Cottage.`],
      worldPos: pos,
    };
  }

  private applyBuildRoad(path: TileCoord[]): CommandResult {
    if (path.length === 0) return { accepted: false, reason: 'Empty road path' };
    const preview = this.previewRoad(path[0], path[path.length - 1]);
    if (!preview.valid) {
      return { accepted: false, reason: preview.reason ?? 'Invalid road placement' };
    }

    const undoTiles: UndoSnapshot['tiles'] = [];
    for (const pt of preview.tiles) {
      if (pt.alreadyRoad) continue;
      const t = this.getTile(pt.x, pt.z)!;
      undoTiles.push({
        index: tileIndex(pt.x, pt.z),
        road: t.road,
        roadBuiltTick: t.roadBuiltTick,
        designation: t.designation,
        designatedTick: t.designatedTick,
        terrain: t.terrain,
        buildingId: t.buildingId,
      });
      t.road = 'lane';
      t.roadBuiltTick = this.tick;
      t.designation = 'none';
      if (t.terrain === 'forest') t.terrain = 'grass';
    }

    this.pushUndo(undoTiles);
    this.treasury -= preview.cost;
    this.terrainVersion++;

    // Check if the new road reached near the Old Mill!
    this.checkOldMillConnection();

    return { accepted: true };
  }

  private applyDesignate(coords: TileCoord[], kind: DesignationKind): CommandResult {
    const preview = this.previewDesignate(coords, kind);
    if (preview.validCount === 0) {
      return { accepted: false, reason: 'No eligible tiles' };
    }
    if (preview.cost > this.treasury) {
      return { accepted: false, reason: 'Not enough funds' };
    }

    const undoTiles: UndoSnapshot['tiles'] = [];
    for (const pt of preview.tiles) {
      if (!pt.valid) continue;
      const t = this.getTile(pt.x, pt.z)!;
      if (t.designation === kind) continue;
      undoTiles.push({
        index: tileIndex(pt.x, pt.z),
        road: t.road,
        roadBuiltTick: t.roadBuiltTick,
        designation: t.designation,
        designatedTick: t.designatedTick,
        terrain: t.terrain,
        buildingId: t.buildingId,
      });
      t.designation = kind;
      t.designatedTick = this.tick;
      if (kind !== 'green' && t.terrain === 'forest') {
        t.terrain = 'grass';
      }
    }

    if (undoTiles.length === 0) return { accepted: false, reason: 'Already designated' };
    this.pushUndo(undoTiles);
    this.treasury -= preview.cost;
    this.terrainVersion++;
    return { accepted: true };
  }

  private applyClear(coords: TileCoord[]): CommandResult {
    const undoTiles: UndoSnapshot['tiles'] = [];
    let refunded = 0;

    for (const pt of coords) {
      const t = this.getTile(pt.x, pt.z);
      if (!t) continue;
      // Never demolish the country road, stone bridge, or the Old Mill
      if (t.road === 'country' || t.road === 'bridge' || t.buildingId === 1) continue;
      if (t.road === 'none' && t.designation === 'none' && t.buildingId === null) continue;

      undoTiles.push({
        index: tileIndex(pt.x, pt.z),
        road: t.road,
        roadBuiltTick: t.roadBuiltTick,
        designation: t.designation,
        designatedTick: t.designatedTick,
        terrain: t.terrain,
        buildingId: t.buildingId,
      });

      if (t.road === 'lane') {
        t.road = 'none';
        refunded += Math.floor(ROAD_COST_PER_TILE * 0.5);
      }
      if (t.designation !== 'none') {
        t.designation = 'none';
      }
      if (t.buildingId !== null && t.buildingId !== 1) {
        this.buildings = this.buildings.filter((b) => b.id !== t.buildingId);
        t.buildingId = null;
        this.buildingVersion++;
      }
    }

    if (undoTiles.length === 0) return { accepted: false, reason: 'Nothing clearable here' };
    this.pushUndo(undoTiles);
    this.treasury += refunded;
    this.terrainVersion++;
    return { accepted: true };
  }

  private pushUndo(tiles: UndoSnapshot['tiles']): void {
    this.undoStack.push({
      createdAtMs: performance.now(),
      tiles,
      treasury: this.treasury,
    });
    if (this.undoStack.length > 12) this.undoStack.shift();
  }

  private performUndo(): CommandResult {
    const now = performance.now();
    this.undoStack = this.undoStack.filter((u) => now - u.createdAtMs <= 10_000);
    const snap = this.undoStack.pop();
    if (!snap) return { accepted: false, reason: 'Nothing to undo' };

    for (const prev of snap.tiles) {
      const t = this.tiles[prev.index];
      t.road = prev.road;
      t.roadBuiltTick = prev.roadBuiltTick;
      t.designation = prev.designation;
      t.designatedTick = prev.designatedTick;
      t.terrain = prev.terrain;
      t.buildingId = prev.buildingId;
    }
    this.treasury = snap.treasury;
    this.terrainVersion++;
    this.buildingVersion++;
    return { accepted: true };
  }

  private advanceOneTick(): void {
    this.tick++;
    this.timeOfDay += 1 / this.ticksPerDay;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.day++;
      // Gentle seasonal/daily levy so players can keep building comfortably
      const activeCount = this.buildings.filter((b) => b.state === 'occupied').length;
      if (activeCount > 0) {
        this.treasury += activeCount * 8;
      }
    }

    // 1. Prune completed trips and handle arrivals
    const activeTrips: TripView[] = [];
    for (const tr of this.trips) {
      if (this.tick >= tr.arriveTick) {
        if (tr.kind === 'cart' && tr.purpose === 'arrive') {
          const dest = tr.path[tr.path.length - 1];
          this.onArrivalCartReached(dest, tr.householdName);
        }
      } else {
        activeTrips.push(tr);
      }
    }
    this.trips = activeTrips;

    // 2. Advance building construction and scripted accretion
    let bChanged = false;
    for (const b of this.buildings) {
      if (b.state === 'site') {
        b.progress = Math.min(1, b.progress + 0.048); // ~7s at 1x
        if (b.progress >= 1) {
          b.state = 'occupied';
          b.stage = 1;
          b.smokeActive = true;
          this.pushEvent({
            kind: 'built',
            title: `${b.name} is complete`,
            subtitle: b.kind === 'cottage' ? `The ${b.occupantName} household moved in` : 'Now open for local hands',
            tile: b.tile,
          });
        }
        bChanged = true;
      } else if (b.state === 'occupied' && b.kind === 'cottage') {
        const age = this.tick - b.builtTick;
        if (b.stage === 1 && age > 42) {
          b.stage = 2;
          b.additions = ['porch', 'chimney'];
          bChanged = true;
        } else if (b.stage === 2 && age > 96) {
          b.stage = 3;
          b.additions = ['porch', 'chimney', 'second_storey'];
          bChanged = true;
        }
      } else if (b.state === 'occupied' && b.kind === 'workshop') {
        const age = this.tick - b.builtTick;
        if (b.stage === 1 && age > 50) {
          b.stage = 2;
          b.additions = ['shed', 'chimney'];
          bChanged = true;
        }
      }
    }
    if (bChanged) this.buildingVersion++;

    // 3. Check designated lots for scripted development (paced so growth is readable)
    if (this.tick % 7 === 0) {
      this.trySpawnDevelopment();
    }

    // 4. Periodic passing country cart if road is quiet
    if (this.tick - this.lastAmbientCartTick > 48 && this.trips.length < 3) {
      this.spawnPassingCart();
    }

    // 5. Spawn scripted walkers from occupied cottages
    if (this.tick - this.lastWalkerSpawnTick >= 11) {
      this.trySpawnWalker();
    }

    // 6. Honest window lighting (I11: only occupied buildings glow at dusk/night)
    this.refreshLighting();
  }

  private refreshLighting(): void {
    const isEveningOrNight = this.timeOfDay > 0.72 || this.timeOfDay < 0.24;
    let changed = false;
    for (const b of this.buildings) {
      const shouldBeLit = isEveningOrNight && b.state === 'occupied';
      if (b.lit !== shouldBeLit) {
        b.lit = shouldBeLit;
        changed = true;
      }
    }
    if (changed) this.buildingVersion++;
  }

  private trySpawnDevelopment(): void {
    // Limit simultaneous construction sites so growth feels organic and legible
    const activeSites = this.buildings.filter((b) => b.state === 'site').length;
    if (activeSites + this.pendingArrivals.size >= 2) return;

    // Look for an empty designated Homes tile with road frontage
    for (const t of this.tiles) {
      if (t.designation !== 'homes' || t.buildingId !== null) continue;
      const key = `${t.x},${t.z}`;
      if (this.pendingArrivals.has(key)) continue;
      const adjRoad = this.findAdjacentRoadTile(t.x, t.z);
      if (!adjRoad) continue;

      const path = this.findRoadPath(WEST_GATEWAY, adjRoad);
      if (!path) continue;

      const hh = HOUSEHOLD_ROSTER[this.householdCursor % HOUSEHOLD_ROSTER.length];
      this.householdCursor++;
      this.pendingArrivals.add(key);

      const fullPath = [...path, { x: t.x, z: t.z }];
      const travelTicks = Math.max(14, Math.min(34, fullPath.length * 1.1));
      this.trips.push({
        id: this.nextTripId++,
        personName: hh.adult,
        householdName: hh.surname,
        garmentColor: hh.color,
        kind: 'cart',
        purpose: 'arrive',
        path: fullPath,
        departTick: this.tick,
        arriveTick: this.tick + travelTicks,
        destinationLabel: hh.homeName,
      });

      this.pushEvent({
        kind: 'arrival',
        title: `The ${hh.surname} family is arriving`,
        subtitle: 'Coming down the country road to build a cottage',
        tile: { x: t.x, z: t.z },
      });
      return;
    }

    // Look for an empty designated Work tile with road frontage
    for (const t of this.tiles) {
      if (t.designation !== 'work' || t.buildingId !== null) continue;
      const adjRoad = this.findAdjacentRoadTile(t.x, t.z);
      if (!adjRoad) continue;

      const ws = WORKSHOP_ROSTER[this.workshopCursor % WORKSHOP_ROSTER.length];
      this.workshopCursor++;
      const id = this.nextBuildingId++;
      t.buildingId = id;
      this.buildings.push({
        id,
        kind: 'workshop',
        name: ws.name,
        tile: { x: t.x, z: t.z },
        facing: this.facingToward(t, adjRoad),
        state: 'site',
        progress: 0.05,
        stage: 0,
        additions: [],
        lit: false,
        seed: id * 97 + 13,
        occupantName: ws.owner,
        smokeActive: false,
        builtTick: this.tick,
      });
      this.buildingVersion++;
      this.terrainVersion++;
      return;
    }
  }

  private onArrivalCartReached(dest: TileCoord, surname: string): void {
    const key = `${dest.x},${dest.z}`;
    this.pendingArrivals.delete(key);
    const t = this.getTile(dest.x, dest.z);
    if (!t || t.designation !== 'homes' || t.buildingId !== null) return;

    const adjRoad = this.findAdjacentRoadTile(dest.x, dest.z);
    const id = this.nextBuildingId++;
    t.buildingId = id;
    this.buildings.push({
      id,
      kind: 'cottage',
      name: `${surname} Cottage`,
      tile: { x: dest.x, z: dest.z },
      facing: adjRoad ? this.facingToward(dest, adjRoad) : 0,
      state: 'site',
      progress: 0.05,
      stage: 0,
      additions: [],
      lit: false,
      seed: id * 131 + 17,
      occupantName: surname,
      smokeActive: false,
      builtTick: this.tick,
    });
    this.buildingVersion++;
    this.terrainVersion++;
  }

  private checkOldMillConnection(): void {
    if (this.millReopened) return;
    // If any road tile is within 2 tiles of the Old Mill, reopen it!
    if (this.hasNearbyRoad(OLD_MILL_TILE.x, OLD_MILL_TILE.z, 2)) {
      this.millReopened = true;
      const mill = this.buildings.find((b) => b.id === 1);
      if (mill) {
        mill.state = 'occupied';
        mill.occupantName = 'Hale & Daughters';
        mill.smokeActive = true;
        this.buildingVersion++;
        this.pushEvent({
          kind: 'reopened',
          title: 'Hale & Daughters reopened the Old Mill',
          subtitle: 'The waterwheel turns again beside the river',
          tile: OLD_MILL_TILE,
        });
      }
    }
  }

  private spawnPassingCart(): void {
    const path = this.findRoadPath(WEST_GATEWAY, EAST_GATEWAY);
    if (!path) return;
    this.lastAmbientCartTick = this.tick;
    this.trips.push({
      id: this.nextTripId++,
      personName: 'Travelling Merchant',
      householdName: 'Holloway Carrier',
      garmentColor: '#7d5a3b',
      kind: 'cart',
      purpose: 'leisure',
      path,
      departTick: this.tick,
      arriveTick: this.tick + Math.round(path.length * 1.15),
      destinationLabel: 'Holloway',
    });
  }

  private trySpawnWalker(): void {
    const occupiedHomes = this.buildings.filter((b) => b.kind === 'cottage' && b.state === 'occupied');
    if (occupiedHomes.length === 0 || this.trips.length >= 9) return;

    this.lastWalkerSpawnTick = this.tick;
    const home = occupiedHomes[(this.tick + occupiedHomes.length) % occupiedHomes.length];
    const startRoad = this.findAdjacentRoadTile(home.tile.x, home.tile.z);
    if (!startRoad) return;

    const rosterEntry =
      HOUSEHOLD_ROSTER.find((h) => h.surname === home.occupantName) ?? HOUSEHOLD_ROSTER[0];

    const workplaces = this.buildings.filter(
      (b) => (b.kind === 'workshop' || b.kind === 'mill') && b.state === 'occupied',
    );

    let destRoad: TileCoord | null = null;
    let purpose: TripView['purpose'] = 'work_commute';
    let destinationLabel = 'Holloway';

    if (workplaces.length > 0) {
      const wp = workplaces[this.tick % workplaces.length];
      destRoad = this.findAdjacentRoadTile(wp.tile.x, wp.tile.z) ?? this.findNearbyRoadTile(wp.tile.x, wp.tile.z, 2);
      if (destRoad) {
        purpose = 'work_local';
        destinationLabel = wp.name;
      }
    }
    if (!destRoad) {
      destRoad = this.tick % 2 === 0 ? EAST_GATEWAY : WEST_GATEWAY;
      purpose = 'work_commute';
      destinationLabel = 'Holloway';
    }

    const path = this.findRoadPath(startRoad, destRoad);
    if (!path || path.length < 2) return;

    // Bump foot traffic slightly along walked road tiles
    for (const pt of path) {
      const t = this.getTile(pt.x, pt.z);
      if (t) t.footTraffic = Math.min(1, t.footTraffic + 0.05);
    }

    const travelTicks = Math.max(12, Math.round(path.length * 1.55));
    this.trips.push({
      id: this.nextTripId++,
      personName: rosterEntry.adult,
      householdName: rosterEntry.surname,
      garmentColor: rosterEntry.color,
      kind: 'walker',
      purpose,
      path,
      departTick: this.tick,
      arriveTick: this.tick + travelTicks,
      destinationLabel,
    });
  }

  private buildOrthogonalPath(from: TileCoord, to: TileCoord): TileCoord[] {
    const path: TileCoord[] = [];
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const sx = dx >= 0 ? 1 : -1;
    const sz = dz >= 0 ? 1 : -1;

    // L-shaped snapped path favoring the longer axis first
    if (Math.abs(dx) >= Math.abs(dz)) {
      for (let x = from.x; x !== to.x + sx; x += sx) {
        path.push({ x, z: from.z });
      }
      for (let z = from.z + sz; z !== to.z + sz; z += sz) {
        path.push({ x: to.x, z });
      }
    } else {
      for (let z = from.z; z !== to.z + sz; z += sz) {
        path.push({ x: from.x, z });
      }
      for (let x = from.x + sx; x !== to.x + sx; x += sx) {
        path.push({ x, z: to.z });
      }
    }
    return path;
  }

  private hasAdjacentRoad(x: number, z: number): boolean {
    return this.findAdjacentRoadTile(x, z) !== null;
  }

  private findAdjacentRoadTile(x: number, z: number): TileCoord | null {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      const t = this.getTile(x + dx, z + dz);
      if (t && t.road !== 'none') return { x: t.x, z: t.z };
    }
    return null;
  }

  private hasNearbyRoad(x: number, z: number, radius: number): boolean {
    return this.findNearbyRoadTile(x, z, radius) !== null;
  }

  private findNearbyRoadTile(x: number, z: number, radius: number): TileCoord | null {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) + Math.abs(dz) > radius) continue;
        const t = this.getTile(x + dx, z + dz);
        if (t && t.road !== 'none') return { x: t.x, z: t.z };
      }
    }
    return null;
  }

  private isNearTerrain(x: number, z: number, terrain: TileData['terrain'], radius: number): boolean {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const t = this.getTile(x + dx, z + dz);
        if (t && t.terrain === terrain) return true;
      }
    }
    return false;
  }

  private isNearDesignation(x: number, z: number, des: DesignationKind, radius: number): boolean {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const t = this.getTile(x + dx, z + dz);
        if (t && t.designation === des) return true;
      }
    }
    return false;
  }

  private isNearBuildingKind(x: number, z: number, kind: BuildingView['kind'], radius: number): boolean {
    return this.buildings.some(
      (b) => b.kind === kind && Math.hypot(b.tile.x - x, b.tile.z - z) <= radius,
    );
  }

  private hasActiveWorkplaces(): boolean {
    return this.buildings.some((b) => (b.kind === 'workshop' || b.kind === 'mill') && b.state === 'occupied');
  }

  private facingToward(from: TileCoord, to: TileCoord): number {
    return Math.atan2(to.x - from.x, to.z - from.z);
  }

  private findRoadPath(start: TileCoord, goal: TileCoord): TileCoord[] | null {
    const startKey = tileIndex(start.x, start.z);
    const goalKey = tileIndex(goal.x, goal.z);
    const queue: number[] = [startKey];
    const cameFrom = new Map<number, number>();
    cameFrom.set(startKey, -1);

    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (cur === goalKey) break;
      const cx = cur % MAP_SIZE;
      const cz = Math.floor(cur / MAP_SIZE);
      const neighbors = [
        [cx + 1, cz],
        [cx - 1, cz],
        [cx, cz + 1],
        [cx, cz - 1],
      ];
      for (const [nx, nz] of neighbors) {
        if (!inBounds(nx, nz)) continue;
        const ni = tileIndex(nx, nz);
        if (cameFrom.has(ni)) continue;
        if (this.tiles[ni].road === 'none') continue;
        cameFrom.set(ni, cur);
        queue.push(ni);
      }
    }

    if (!cameFrom.has(goalKey)) return null;
    const path: TileCoord[] = [];
    let cur = goalKey;
    while (cur !== -1) {
      path.push({ x: cur % MAP_SIZE, z: Math.floor(cur / MAP_SIZE) });
      cur = cameFrom.get(cur) ?? -1;
    }
    path.reverse();
    return path;
  }

  private pushEvent(ev: Omit<WorldEvent, 'id' | 'tick'>): void {
    this.events.push({
      ...ev,
      id: this.nextEventId++,
      tick: this.tick,
    });
    if (this.events.length > 30) this.events.shift();
  }
}
