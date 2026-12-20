/**
 * Three genuinely distinct visual philosophies for the same 48×48 valley.
 * These differ across projection, world boundary, architecture proportions,
 * materials, vegetation forms, terrain shading, and atmospheric lighting.
 */

export type VisualStudyId = 'miniature' | 'storybook' | 'railway';

export interface VisualStyleConfig {
  id: VisualStudyId;
  name: string;
  tagline: string;
  /** World boundary philosophy */
  boundaryMode: 'walnut_plinth' | 'parchment_fade' | 'continuous_hills';
  /** Camera projection & elevation */
  projection: 'ortho' | 'perspective';
  elevationDeg: number;
  perspectiveFov: number;
  /** Architectural geometry & proportions */
  buildingHeightScale: number;
  roofPitchScale: number;
  /** Subtle organic hand-built tilt/offset jitter */
  imperfection: number;
  /** Optional subtle ink-like dark edge accents */
  inkOutlines: boolean;
  /** Vegetation form language */
  treeStyle: 'sculpted_clusters' | 'gouache_tufts' | 'conifer_grove';
  /** Surface material feel */
  surfaceRoughness: number;
  useGouachePaper: boolean;
  /** Terrain & water palette */
  meadowLowHex: number;
  meadowHighHex: number;
  forestFloorHex: number;
  rockHex: number;
  roadCountryHex: number;
  roadLaneHex: number;
  waterShallowHex: number;
  waterDeepHex: number;
  waterGloss: number;
  /** Building vernacular palette */
  plasterSwatches: number[];
  cottageRoofSwatches: number[];
  workshopRoofHex: number;
  millRoofHex: number;
  /** Surround / background & fog */
  dayBgHex: number;
  dawnBgHex: number;
  duskBgHex: number;
  nightBgHex: number;
  fogDensity: number;
  /** Lighting character */
  keyIntensityDay: number;
  hemiSkyDay: number;
  hemiGroundDay: number;
}

export const VISUAL_STUDIES: Record<VisualStudyId, VisualStyleConfig> = {
  miniature: {
    id: 'miniature',
    name: 'A · Museum Architectural Miniature',
    tagline: 'Beveled walnut plinth, sculpted limewash & clay, flocked felt meadow, orthographic clarity.',
    boundaryMode: 'walnut_plinth',
    projection: 'ortho',
    elevationDeg: 33,
    perspectiveFov: 28,
    buildingHeightScale: 1.0,
    roofPitchScale: 1.05,
    imperfection: 0.032,
    inkOutlines: false,
    treeStyle: 'sculpted_clusters',
    surfaceRoughness: 0.86,
    useGouachePaper: false,
    meadowLowHex: 0x89a267,
    meadowHighHex: 0xa4b475,
    forestFloorHex: 0x677e4f,
    rockHex: 0xa9a295,
    roadCountryHex: 0xcab899,
    roadLaneHex: 0xd8cab1,
    waterShallowHex: 0x62a0aa,
    waterDeepHex: 0x3b7688,
    waterGloss: 0.14,
    plasterSwatches: [0xf2e8d7, 0xeee1ca, 0xe8d9c0, 0xf4ece0, 0xe9dfd1],
    cottageRoofSwatches: [0xc66b46, 0xb85e3c, 0xcf7c4f, 0xa8553a, 0xc37449],
    workshopRoofHex: 0x6f7d8c,
    millRoofHex: 0x7d6b5d,
    dayBgHex: 0x222328,
    dawnBgHex: 0x27252d,
    duskBgHex: 0x221d26,
    nightBgHex: 0x11141d,
    fogDensity: 0.0022,
    keyIntensityDay: 2.35,
    hemiSkyDay: 0xdbe9f6,
    hemiGroundDay: 0x6d5d4b,
  },

  storybook: {
    id: 'storybook',
    name: 'B · Illustrated Storybook Diorama',
    tagline: 'Parchment mist horizon, taller whimsical gables, gouache washes, subtle sepia ink accents.',
    boundaryMode: 'parchment_fade',
    projection: 'ortho',
    elevationDeg: 39,
    perspectiveFov: 28,
    buildingHeightScale: 1.24,
    roofPitchScale: 1.34,
    imperfection: 0.055,
    inkOutlines: true,
    treeStyle: 'gouache_tufts',
    surfaceRoughness: 0.96,
    useGouachePaper: true,
    meadowLowHex: 0x95b374,
    meadowHighHex: 0xb9c782,
    forestFloorHex: 0x73925c,
    rockHex: 0xb8afa3,
    roadCountryHex: 0xd9c6a2,
    roadLaneHex: 0xe3d4b7,
    waterShallowHex: 0x6db3bd,
    waterDeepHex: 0x4b8ea3,
    waterGloss: 0.35,
    plasterSwatches: [0xfaf1df, 0xf4e3c8, 0xf7e7d3, 0xefe3d4, 0xf8edd9],
    cottageRoofSwatches: [0xd36c4a, 0xc75c43, 0xde844f, 0xb95944, 0xce7653],
    workshopRoofHex: 0x6e8596,
    millRoofHex: 0x876f61,
    dayBgHex: 0xe8dfd0,
    dawnBgHex: 0xead8c9,
    duskBgHex: 0xd5b5a7,
    nightBgHex: 0x1f263b,
    fogDensity: 0.0055,
    keyIntensityDay: 2.05,
    hemiSkyDay: 0xf6eedf,
    hemiGroundDay: 0x7b7296,
  },

  railway: {
    id: 'railway',
    name: 'C · Continental Model Railway',
    tagline: 'Continuous rolling foothills, telephoto perspective lens, slate & timber, deep conifer groves.',
    boundaryMode: 'continuous_hills',
    projection: 'perspective',
    elevationDeg: 26,
    perspectiveFov: 23,
    buildingHeightScale: 0.92,
    roofPitchScale: 0.96,
    imperfection: 0.016,
    inkOutlines: false,
    treeStyle: 'conifer_grove',
    surfaceRoughness: 0.78,
    useGouachePaper: false,
    meadowLowHex: 0x759254,
    meadowHighHex: 0x92a462,
    forestFloorHex: 0x52693e,
    rockHex: 0x8f8a81,
    roadCountryHex: 0xb7aa95,
    roadLaneHex: 0xc5baa6,
    waterShallowHex: 0x4f8490,
    waterDeepHex: 0x2d596b,
    waterGloss: 0.08,
    plasterSwatches: [0xe6dfd2, 0xddd4c3, 0xe2d8c7, 0xd8cfc0, 0xeae4d8],
    cottageRoofSwatches: [0x9e513b, 0x8f4936, 0x7a483a, 0x645b57, 0xa85d44],
    workshopRoofHex: 0x626c78,
    millRoofHex: 0x6b625a,
    dayBgHex: 0xc9d7e3,
    dawnBgHex: 0xdcc5b4,
    duskBgHex: 0x9e7d78,
    nightBgHex: 0x121926,
    fogDensity: 0.0072,
    keyIntensityDay: 2.6,
    hemiSkyDay: 0xcce0f5,
    hemiGroundDay: 0x595146,
  },
};

export const STUDY_ORDER: VisualStudyId[] = ['miniature', 'storybook', 'railway'];
