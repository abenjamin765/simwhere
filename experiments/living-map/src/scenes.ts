import type {
  ActorSpec,
  AmenityFlags,
  BuildingSpec,
  ConditionId,
  FunctionKind,
  GrammarId,
  InvestmentId,
  OccupancyId,
  Patch,
  RoadSeg,
  SceneSpec,
  TreeSpec,
} from './types';
import { hashSeed, mulberry32 } from './rng';

const none: AmenityFlags = {
  porch: false,
  extension: false,
  garage: false,
  conservatory: false,
  garden: false,
  fence: false,
  path: false,
  dormer: false,
};

function amenities(partial: Partial<AmenityFlags>): AmenityFlags {
  return { ...none, ...partial };
}

function identity(id: string, seed: number) {
  const rng = mulberry32(hashSeed(id, seed));
  return {
    doorHue: Math.floor(rng() * 360),
    roofShift: rng() * 2 - 1,
    chimneySide: (rng() > 0.5 ? 1 : -1) as -1 | 1,
    windowRhythm: rng(),
    accent: rng(),
  };
}

function b(
  id: string,
  name: string,
  grammar: GrammarId,
  fn: FunctionKind,
  x: number,
  z: number,
  opts: Partial<BuildingSpec> & { seed?: number } = {},
): BuildingSpec {
  const seed = opts.seed ?? 17;
  return {
    id,
    name,
    grammar,
    function: fn,
    seed,
    x,
    z,
    rot: opts.rot ?? 0,
    storeys: opts.storeys ?? defaultStoreys(grammar),
    density: opts.density ?? defaultDensity(grammar),
    investment: opts.investment ?? 'comfortable',
    condition: opts.condition ?? 'maintained',
    occupancy: opts.occupancy ?? 'occupied',
    amenities: opts.amenities ?? defaultAmenities(grammar, opts.investment ?? 'comfortable'),
    identity: opts.identity ?? identity(id, seed),
    historyNote: opts.historyNote,
    convertedFrom: opts.convertedFrom,
  };
}

function defaultStoreys(grammar: GrammarId): number {
  switch (grammar) {
    case 'apartment':
      return 3;
    case 'midrise':
      return 5;
    case 'tower':
      return 8;
    case 'mixedUse':
      return 3;
    case 'civic':
      return 2;
    case 'factory':
      return 2;
    case 'courtyard':
      return 3;
    default:
      return 2;
  }
}

function defaultDensity(grammar: GrammarId): number {
  switch (grammar) {
    case 'detached':
      return 1;
    case 'duplex':
      return 2;
    case 'terrace':
      return 8;
    case 'apartment':
      return 6;
    case 'courtyard':
      return 10;
    case 'midrise':
      return 16;
    case 'tower':
      return 28;
    case 'mixedUse':
      return 4;
    default:
      return 1;
  }
}

function defaultAmenities(grammar: GrammarId, investment: InvestmentId): AmenityFlags {
  const residential = grammar === 'detached' || grammar === 'duplex' || grammar === 'terrace';
  return amenities({
    garden: residential,
    fence: residential,
    path: true,
    porch: residential && investment !== 'modest',
    extension: investment === 'invested' || investment === 'lavish',
    garage: investment === 'lavish' || (investment === 'invested' && grammar === 'detached'),
    conservatory: investment === 'lavish',
    dormer: grammar === 'detached' && investment !== 'modest',
  });
}

function cloneBuilding(src: BuildingSpec, patch: Partial<BuildingSpec>): BuildingSpec {
  return {
    ...src,
    ...patch,
    amenities: patch.amenities ?? { ...src.amenities },
    identity: { ...src.identity },
  };
}

function catalogFootprint(grammar: GrammarId, density: number): { w: number; d: number } {
  switch (grammar) {
    case 'detached':
      return { w: 8.4, d: 9.4 };
    case 'duplex':
      return { w: 13.4, d: 9.2 };
    case 'terrace':
      return { w: 5.4 * Math.max(3, Math.round(density / 2)) + 1.2, d: 9.6 };
    case 'apartment':
      return { w: 12.6, d: 11.2 };
    case 'shop':
      return { w: 10.4, d: 9.6 };
    case 'workshop':
      return { w: 13.6, d: 14.6 };
    case 'factory':
      return { w: 21.2, d: 17.2 };
    case 'civic':
      return { w: 15.6, d: 13.4 };
    case 'barn':
      return { w: 15.4, d: 10.4 };
    case 'mixedUse':
      return { w: 10.4, d: 11.4 };
    case 'courtyard':
      return { w: 17.2, d: 17.2 };
    case 'midrise':
      return { w: 14.2, d: 13.2 };
    case 'tower':
      return { w: 11.6, d: 11.6 };
    default: {
      const _never: never = grammar;
      return _never;
    }
  }
}

function packCatalogColumn(
  rows: Array<{ grammar: GrammarId; fn: FunctionKind; names: string[] }>,
  originX: number,
  seed: number,
  buildings: BuildingSpec[],
): { width: number; depth: number } {
  const gapX = 3.4;
  const gapZ = 4.2;
  let z = 0;
  let width = 0;
  for (const row of rows) {
    let x = 0;
    let rowDepth = 0;
    row.names.forEach((name, i) => {
      const density = defaultDensity(row.grammar);
      const fp = catalogFootprint(row.grammar, density);
      const id = `${row.grammar}-${i}`;
      buildings.push(
        b(id, name, row.grammar, row.fn, originX + x + fp.w / 2, z + fp.d / 2, {
          seed,
          rot: 0,
          investment: i === 0 ? 'modest' : i === 2 ? 'invested' : 'comfortable',
        }),
      );
      x += fp.w + gapX;
      rowDepth = Math.max(rowDepth, fp.d);
    });
    width = Math.max(width, x - gapX);
    z += rowDepth + gapZ;
  }
  return { width, depth: Math.max(0, z - gapZ) };
}

export function catalogScene(seed: number): SceneSpec {
  const buildings: BuildingSpec[] = [];
  const left = packCatalogColumn(
    [
      { grammar: 'detached', fn: 'residential', names: ['Alder Cottage', 'Mill Lane House', 'Orchard Gable', 'West Porch'] },
      { grammar: 'duplex', fn: 'residential', names: ['Twinwell', 'Pair House', 'North Pair'] },
      { grammar: 'terrace', fn: 'residential', names: ['Long Row', 'Station Terrace'] },
      { grammar: 'apartment', fn: 'residential', names: ['Court Flats', 'Lane Apartments'] },
    ],
    0,
    seed,
    buildings,
  );
  const right = packCatalogColumn(
    [
      { grammar: 'shop', fn: 'commercial', names: ['Corner Bakery', 'High Street Goods'] },
      { grammar: 'workshop', fn: 'industrial', names: ['Joinery', 'Tin Shop'] },
      { grammar: 'factory', fn: 'industrial', names: ['Foundry Hall'] },
      { grammar: 'civic', fn: 'civic', names: ['Assembly Hall'] },
      { grammar: 'barn', fn: 'agricultural', names: ['East Barn', 'Hay Barn'] },
      { grammar: 'mixedUse', fn: 'mixed', names: ['Cafe Over Shop', 'Printer Below'] },
    ],
    left.width + 8,
    seed,
    buildings,
  );
  const width = left.width + 8 + right.width;
  const depth = Math.max(left.depth, right.depth);
  const shiftX = width / 2;
  const shiftZ = depth / 2;
  for (const item of buildings) {
    item.x -= shiftX;
    item.z -= shiftZ;
  }
  const size = Math.ceil(Math.max(width, depth) + 18);
  const edge = size / 2 - 4;
  return {
    id: 'catalog',
    title: 'Architectural catalog',
    purpose: 'Compare grammars and variations without neighborhood context.',
    authored: true,
    size,
    buildings,
    roads: [{ x0: -edge, z0: edge - 2, x1: edge, z1: edge - 2, kind: 'local' }],
    patches: buildings.map((item) => ({
      x: item.x,
      z: item.z,
      w: 12,
      d: 11,
      kind: item.function === 'agricultural' ? 'yard' : 'lot',
    })),
    trees: [],
    actors: [],
  };
}

export function mixedScene(seed: number): SceneSpec {
  const buildings: BuildingSpec[] = [
    b('H1', 'Alder Cottage', 'detached', 'residential', -20, -12, { seed, amenities: amenities({ garden: true, fence: true, path: true, porch: true }) }),
    b('H2', 'Mill House', 'detached', 'residential', -8, -12, { seed, investment: 'invested' }),
    b('H3', 'Orchard Home', 'detached', 'residential', 6, -12, { seed, investment: 'modest', amenities: amenities({ garden: true, fence: true, path: true }) }),
    b('D1', 'Twinwell', 'duplex', 'residential', 20, -12, { seed }),
    b('T1', 'Long Row', 'terrace', 'residential', -18, 12, { seed, rot: Math.PI }),
    b('A1', 'Court Flats', 'apartment', 'residential', 6, 13, { seed, storeys: 3 }),
    b('S1', 'Corner Bakery', 'shop', 'commercial', 18, 12, { seed, rot: Math.PI }),
    b('S2', 'Goods', 'shop', 'commercial', 28, 12, { seed, rot: Math.PI }),
    b('M1', 'Cafe Over Shop', 'mixedUse', 'mixed', 30, -12, { seed }),
    b('W1', 'Joinery', 'workshop', 'industrial', -30, 14, { seed, rot: Math.PI / 2 }),
    b('F1', 'Foundry Hall', 'factory', 'industrial', -30, 30, { seed, rot: Math.PI / 2 }),
    b('C1', 'Assembly Hall', 'civic', 'civic', 8, 28, { seed, rot: Math.PI }),
    b('B1', 'East Barn', 'barn', 'agricultural', 32, 30, { seed }),
    b('B2', 'Hay Barn', 'barn', 'agricultural', 32, 18, { seed, investment: 'modest' }),
    b('H4', 'West Porch', 'detached', 'residential', -8, 12, { seed, rot: Math.PI, occupancy: 'vacant', condition: 'aging' }),
  ];
  const roads: RoadSeg[] = [
    { x0: -40, z0: 0, x1: 40, z1: 0, kind: 'arterial' },
    { x0: 0, z0: -24, x1: 0, z1: 40, kind: 'local' },
    { x0: -40, z0: 0, x1: -40, z1: 40, kind: 'local' },
    { x0: 24, z0: 0, x1: 24, z1: 38, kind: 'local' },
    { x0: -10, z0: -20, x1: 20, z1: -20, kind: 'path' },
    { x0: -42, z0: 42, x1: 42, z1: 42, kind: 'rail' },
    { x0: 40, z0: -10, x1: 52, z1: -10, kind: 'highway' },
  ];
  const patches: Patch[] = [
    { x: -2, z: 20, w: 18, d: 12, kind: 'park' },
    { x: 30, z: 22, w: 16, d: 22, kind: 'field' },
    { x: 8, z: 24, w: 16, d: 12, kind: 'plaza' },
    { x: -26, z: 26, w: 16, d: 22, kind: 'apron' },
    { x: 18, z: 4, w: 12, d: 6, kind: 'parking' },
    { x: 38, z: -18, w: 18, d: 28, kind: 'water' },
    ...buildings.map((item) => ({ x: item.x, z: item.z, w: 12, d: 12, kind: 'lot' as const })),
  ];
  const trees: TreeSpec[] = [
    { x: -4, z: 18, s: 1.1, kind: 'round' },
    { x: 12, z: 18, s: 0.9, kind: 'round' },
    { x: -8, z: 22, s: 0.95, kind: 'round' },
    { x: 2, z: 22, s: 1.05, kind: 'round' },
    { x: -12, z: -18, s: 1, kind: 'orchard' },
    { x: 28, z: -4, s: 1.2, kind: 'column' },
    { x: 34, z: 8, s: 1, kind: 'round' },
    { x: -30, z: -8, s: 1.1, kind: 'round' },
    { x: -22, z: 4, s: 0.9, kind: 'round' },
    { x: 14, z: -4, s: 0.85, kind: 'round' },
    { x: -6, z: -4, s: 0.8, kind: 'round' },
  ];
  const actors: ActorSpec[] = [
    { id: 'p1', kind: 'walker', path: [{ x: -16, z: 1.4 }, { x: 16, z: 1.4 }, { x: 16, z: 8 }], speed: 1.1, hue: 18 },
    { id: 'p2', kind: 'walker', path: [{ x: 1.4, z: -12 }, { x: 1.4, z: 20 }], speed: 0.9, hue: 200 },
    { id: 'v1', kind: 'van', path: [{ x: -30, z: -1.4 }, { x: 30, z: -1.4 }], speed: 3.2, hue: 190 },
    { id: 'c1', kind: 'cart', path: [{ x: -24, z: 18 }, { x: -24, z: 32 }], speed: 1.4, hue: 30 },
  ];
  return {
    id: 'mixed',
    title: 'The Mixed Neighborhood',
    purpose: 'Functional recognition, spatial separation, and visual hierarchy.',
    authored: true,
    size: 96,
    buildings,
    roads,
    patches,
    trees,
    actors,
  };
}

export function streetScene(seed: number): SceneSpec {
  const base = [
    b('ST1', 'Alder Cottage', 'detached', 'residential', -18, -8, { seed, investment: 'modest', amenities: amenities({ garden: true, fence: true, path: true }) }),
    b('ST2', 'Moreau House', 'detached', 'residential', -6, -8, { seed, amenities: amenities({ garden: true, fence: true, path: true, porch: true }) }),
    b('ST3', 'West Porch', 'detached', 'residential', 6, -8, { seed }),
    b('ST4', 'Lane House', 'detached', 'residential', 18, -8, { seed, investment: 'modest' }),
    b('ST5', 'Joinery', 'workshop', 'industrial', -18, 10, { seed, rot: Math.PI }),
    b('ST6', 'Corner Shop', 'shop', 'commercial', 18, 10, { seed, rot: Math.PI }),
  ];
  const epochs: SceneSpec['epochs'] = [
    { label: 'Original construction', buildings: base.map((item) => cloneBuilding(item, { condition: 'new', occupancy: item.grammar === 'workshop' ? 'occupied' : 'occupied', investment: 'modest', amenities: amenities({ path: true }) })) },
    {
      label: 'Household investment',
      buildings: base.map((item) =>
        item.id === 'ST2'
          ? cloneBuilding(item, { investment: 'invested', amenities: amenities({ garden: true, fence: true, path: true, porch: true, dormer: true }) })
          : cloneBuilding(item, { condition: 'maintained' }),
      ),
    },
    {
      label: 'Extensions and gardens',
      buildings: base.map((item) =>
        item.id === 'ST2' || item.id === 'ST3'
          ? cloneBuilding(item, { investment: 'invested', amenities: amenities({ garden: true, fence: true, path: true, porch: true, extension: true, dormer: item.id === 'ST2' }) })
          : item,
      ),
    },
    {
      label: 'Occupancy change and conversion',
      buildings: base.map((item) => {
        if (item.id === 'ST4') return cloneBuilding(item, { occupancy: 'vacant', condition: 'aging' });
        if (item.id === 'ST5') {
          return cloneBuilding(item, {
            function: 'mixed',
            convertedFrom: 'workshop',
            name: 'Joinery Cafe',
            occupancy: 'occupied',
            historyNote: 'Workshop converted; original mass retained.',
          });
        }
        return item;
      }),
    },
    {
      label: 'Deterioration, repair, landscaping',
      buildings: base.map((item) => {
        if (item.id === 'ST1') return cloneBuilding(item, { condition: 'neglected', occupancy: 'occupied', amenities: amenities({ garden: true, fence: true, path: true }) });
        if (item.id === 'ST2') return cloneBuilding(item, { investment: 'invested', amenities: amenities({ garden: true, fence: true, path: true, porch: true, extension: true, dormer: true }) });
        if (item.id === 'ST3') return cloneBuilding(item, { investment: 'lavish', amenities: amenities({ garden: true, fence: true, path: true, porch: true, extension: true, conservatory: true, garage: true }) });
        if (item.id === 'ST4') return cloneBuilding(item, { condition: 'repair', occupancy: 'renovation', amenities: amenities({ path: true, fence: true }) });
        if (item.id === 'ST5') {
          return cloneBuilding(item, {
            function: 'mixed',
            convertedFrom: 'workshop',
            name: 'Joinery Cafe',
            occupancy: 'occupied',
            historyNote: 'Workshop converted; original mass retained.',
          });
        }
        return item;
      }),
    },
  ];
  return {
    id: 'street',
    title: 'The Street Through Time',
    purpose: 'Persistent identity across investment, conversion, vacancy, and repair.',
    authored: true,
    size: 64,
    buildings: epochs[0]!.buildings,
    roads: [
      { x0: -28, z0: 0, x1: 28, z1: 0, kind: 'local' },
      { x0: -28, z0: 0, x1: -28, z1: -16, kind: 'path' },
    ],
    patches: [{ x: 18, z: -12, w: 14, d: 10, kind: 'park' }],
    trees: [
      { x: -24, z: -14, s: 1, kind: 'orchard' },
      { x: 24, z: 16, s: 1.1, kind: 'round' },
    ],
    actors: [{ id: 'sp', kind: 'walker', path: [{ x: -20, z: 1.3 }, { x: 20, z: 1.3 }], speed: 1, hue: 12 }],
    epochs,
  };
}

export function unequalScene(seed: number): SceneSpec {
  const buildings: BuildingSpec[] = [
    b('U1', 'Immaculate Cottage', 'detached', 'residential', -20, -10, {
      seed,
      investment: 'modest',
      condition: 'maintained',
      occupancy: 'occupied',
      amenities: amenities({ garden: true, fence: true, path: true }),
      historyNote: 'Modest but immaculate.',
    }),
    b('U2', 'Neglected Manor', 'detached', 'residential', -6, -10, {
      seed,
      storeys: 3,
      investment: 'lavish',
      condition: 'neglected',
      occupancy: 'occupied',
      amenities: amenities({ garden: true, fence: true, path: true, porch: true, extension: true, garage: true, conservatory: true }),
      historyNote: 'Expensive but neglected.',
    }),
    b('U3', 'Garden Court', 'apartment', 'residential', 10, -10, {
      seed,
      storeys: 4,
      investment: 'lavish',
      condition: 'maintained',
      occupancy: 'occupied',
      amenities: amenities({ garden: true, path: true }),
      historyNote: 'Luxurious apartment building.',
    }),
    b('U4', 'Kept Flats', 'apartment', 'residential', 22, -10, {
      seed,
      storeys: 3,
      investment: 'modest',
      condition: 'maintained',
      occupancy: 'occupied',
      amenities: amenities({ path: true }),
      historyNote: 'Well-maintained affordable apartments.',
    }),
    b('U5', 'Fresh Vacancy', 'detached', 'residential', -20, 10, {
      seed,
      investment: 'invested',
      condition: 'new',
      occupancy: 'vacant',
      amenities: amenities({ garden: true, fence: true, path: true, porch: true }),
      historyNote: 'Recently renovated and vacant.',
    }),
    b('U6', 'Lived-in Wear', 'detached', 'residential', -6, 10, {
      seed,
      investment: 'comfortable',
      condition: 'neglected',
      occupancy: 'occupied',
      amenities: amenities({ garden: true, fence: true, path: true, porch: true }),
      historyNote: 'Occupied but deteriorating.',
    }),
    b('U7', 'Quiet Means', 'detached', 'residential', 8, 10, {
      seed,
      investment: 'modest',
      condition: 'aging',
      occupancy: 'occupied',
      amenities: amenities({ garden: true, path: true }),
      historyNote: 'Prosperous household living modestly.',
    }),
    b('U8', 'Shared Garden Court', 'courtyard', 'residential', 22, 12, {
      seed,
      storeys: 3,
      density: 10,
      investment: 'comfortable',
      condition: 'maintained',
      occupancy: 'occupied',
      amenities: amenities({ garden: true, path: true }),
      historyNote: 'Dense housing with shared gardens.',
    }),
    b('U9', 'Abandoned Shop', 'shop', 'commercial', -20, 24, {
      seed,
      condition: 'derelict',
      occupancy: 'abandoned',
    }),
    b('U10', 'Busy Bakery', 'shop', 'commercial', -6, 24, { seed, occupancy: 'occupied', condition: 'maintained' }),
  ];
  return {
    id: 'unequal',
    title: 'The Unequal City',
    purpose: 'Prosperity, condition, occupancy, and density as independent dimensions.',
    authored: true,
    size: 80,
    buildings,
    roads: [
      { x0: -32, z0: 0, x1: 32, z1: 0, kind: 'local' },
      { x0: 0, z0: -22, x1: 0, z1: 30, kind: 'local' },
    ],
    patches: [
      { x: -22, z: 16, w: 16, d: 12, kind: 'park' },
      { x: 22, z: 12, w: 14, d: 14, kind: 'lot' },
    ],
    trees: [
      { x: 22, z: 12, s: 0.8, kind: 'round' },
      { x: 18, z: 16, s: 0.7, kind: 'orchard' },
      { x: -28, z: -16, s: 1, kind: 'round' },
    ],
    actors: [],
  };
}

export function denseScene(seed: number): SceneSpec {
  const buildings: BuildingSpec[] = [];
  const add = (spec: BuildingSpec) => buildings.push(spec);
  for (let i = 0; i < 6; i++) {
    add(b(`DH${i}`, `House ${i + 1}`, 'detached', 'residential', -28 + (i % 3) * 10, -22 + Math.floor(i / 3) * 10, { seed, investment: i % 2 ? 'modest' : 'comfortable' }));
  }
  add(b('DX1', 'West Pair', 'duplex', 'residential', 6, -22, { seed }));
  add(b('DX2', 'East Pair', 'duplex', 'residential', 20, -22, { seed }));
  add(b('TR1', 'North Terrace', 'terrace', 'residential', -18, 2, { seed, rot: 0 }));
  add(b('TR2', 'South Terrace', 'terrace', 'residential', 10, 2, { seed }));
  add(b('AP1', 'Court Flats', 'apartment', 'residential', -26, 16, { seed, storeys: 3 }));
  add(b('AP2', 'Lane Flats', 'apartment', 'residential', -12, 16, { seed, storeys: 4, condition: 'aging' }));
  add(b('MX1', 'Corner Mixed', 'mixedUse', 'mixed', 6, 16, { seed, storeys: 3 }));
  add(b('MX2', 'Market Mixed', 'mixedUse', 'mixed', 18, 16, { seed, storeys: 3, occupancy: 'partial' }));
  add(b('CY1', 'Garden Court', 'courtyard', 'residential', 28, 4, { seed, storeys: 3 }));
  add(b('MR1', 'Midrise', 'midrise', 'residential', -4, 28, { seed, storeys: 5 }));
  add(b('TW1', 'Tower', 'tower', 'residential', 12, 30, { seed, storeys: 8, investment: 'invested' }));
  add(b('SH1', 'Market Shop', 'shop', 'commercial', 26, 18, { seed }));
  add(b('CV1', 'Hall', 'civic', 'civic', -28, 30, { seed }));
  add(b('WS1', 'Works', 'workshop', 'industrial', 28, 30, { seed }));

  const roads: RoadSeg[] = [
    { x0: -36, z0: -8, x1: 36, z1: -8, kind: 'arterial' },
    { x0: -36, z0: 10, x1: 36, z1: 10, kind: 'local' },
    { x0: -36, z0: 24, x1: 36, z1: 24, kind: 'local' },
    { x0: -20, z0: -32, x1: -20, z1: 36, kind: 'local' },
    { x0: 0, z0: -32, x1: 0, z1: 36, kind: 'arterial' },
    { x0: 22, z0: -32, x1: 22, z1: 36, kind: 'local' },
    { x0: -36, z0: 38, x1: 36, z1: 38, kind: 'rail' },
    { x0: -8, z0: -8, x1: -8, z1: 10, kind: 'path' },
  ];
  return {
    id: 'dense',
    title: 'The Dense Neighborhood',
    purpose: 'Recognition as architectural density increases.',
    authored: true,
    size: 88,
    buildings,
    roads,
    patches: [
      { x: 28, z: 4, w: 12, d: 12, kind: 'park' },
      { x: 28, z: 4, w: 14, d: 14, kind: 'lot' },
      { x: 18, z: -8, w: 10, d: 6, kind: 'parking' },
    ],
    trees: [
      { x: 28, z: 4, s: 0.7, kind: 'round' },
      { x: -8, z: 4, s: 0.8, kind: 'column' },
      { x: 8, z: -16, s: 0.7, kind: 'round' },
    ],
    actors: [
      { id: 'dw1', kind: 'walker', path: [{ x: -18, z: -6.6 }, { x: 18, z: -6.6 }], speed: 1.2, hue: 24 },
      { id: 'dv1', kind: 'van', path: [{ x: 1.5, z: -28 }, { x: 1.5, z: 32 }], speed: 3.4, hue: 200 },
    ],
  };
}

export function sceneById(id: SceneSpec['id'], seed: number, epoch: number): SceneSpec {
  switch (id) {
    case 'catalog':
      return catalogScene(seed);
    case 'mixed':
      return mixedScene(seed);
    case 'street': {
      const scene = streetScene(seed);
      const e = scene.epochs?.[Math.max(0, Math.min(epoch, (scene.epochs?.length ?? 1) - 1))];
      if (e) scene.buildings = e.buildings;
      return scene;
    }
    case 'unequal':
      return unequalScene(seed);
    case 'dense':
      return denseScene(seed);
    default: {
      const _never: never = id;
      return _never;
    }
  }
}

export type { ConditionId, OccupancyId };
