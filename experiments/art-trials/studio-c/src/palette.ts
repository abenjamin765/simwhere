/** Curated hue-shifted color ramps and material/normal encoding for Studio C. */
export type RGBA = number;

export const enum Mat {
  Empty = 0, Terrain = 1, Road = 2, Footway = 3, Water = 4, Plaster = 5, Roof = 6,
  Stone = 7, Timber = 8, Foliage = 9, Glass = 10, LitWindow = 11, LampGlow = 12,
  Metal = 13, Smoke = 14, Highlight = 15,
}

export const enum Nrm {
  Up = 0, EastWall = 1, SouthWall = 2, WestWall = 3, NorthWall = 4,
  RoofSlopeE = 5, RoofSlopeS = 6, RoofSlopeW = 7, RoofSlopeN = 8,
  LeafNW = 9, LeafNE = 10, LeafSE = 11, LeafSW = 12, LeafTop = 13,
  Water = 14, Unlit = 15,
}

export const NORMAL_LUT: ReadonlyArray<[number, number, number]> = [
  [0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1],
  [0.72, 0.69, 0], [0, 0.69, 0.72], [-0.72, 0.69, 0], [0, 0.69, -0.72],
  [-0.55, 0.68, -0.48], [0.55, 0.68, -0.48], [0.52, 0.56, 0.64], [-0.52, 0.56, 0.64],
  [0.08, 0.96, 0.25], [0, 1, 0], [0, 1, 0],
];

export type Ramp5 = readonly [RGBA, RGBA, RGBA, RGBA, RGBA];

export function packHex(hex: string, a = 255): RGBA {
  const n = parseInt(hex.charCodeAt(0) === 35 ? hex.slice(1) : hex, 16);
  return ((a & 255) << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | ((n >> 16) & 255);
}

export function packRgb(r: number, g: number, b: number, a = 255): RGBA {
  const cr = r < 0 ? 0 : r > 255 ? 255 : r | 0;
  const cg = g < 0 ? 0 : g > 255 ? 255 : g | 0;
  const cb = b < 0 ? 0 : b > 255 ? 255 : b | 0;
  return ((a & 255) << 24) | (cb << 16) | (cg << 8) | cr;
}

export function mixColor(c0: RGBA, c1: RGBA, t: number): RGBA {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  const ik = 1 - k;
  return packRgb(
    Math.round((c0 & 255) * ik + (c1 & 255) * k),
    Math.round(((c0 >> 8) & 255) * ik + ((c1 >> 8) & 255) * k),
    Math.round(((c0 >> 16) & 255) * ik + ((c1 >> 16) & 255) * k),
    Math.round(((c0 >> 24) & 255) * ik + ((c1 >> 24) & 255) * k)
  );
}

export function darkenColor(c: RGBA, f: number): RGBA {
  const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255, a = (c >> 24) & 255;
  return packRgb(
    Math.round(r * (1 - f * 1.04) + 7 * f),
    Math.round(g * (1 - f * 1.0) + 8 * f),
    Math.round(b * (1 - f * 0.86) + 17 * f),
    a
  );
}

export function desaturateColor(c: RGBA, amount: number): RGBA {
  const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255, a = (c >> 24) & 255;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  return packRgb(
    Math.round(r + (lum - r) * amount + 1),
    Math.round(g + (lum - g) * amount),
    Math.round(b + (lum - b) * amount - 1),
    a
  );
}

export function makeHueRamp(baseHex: string, desat = 0): Ramp5 {
  const mid = desat > 0 ? desaturateColor(packHex(baseHex), desat) : packHex(baseHex);
  const r = mid & 255, g = (mid >> 8) & 255, b = (mid >> 16) & 255;
  return [
    packRgb(Math.round(r * 0.48 + 14), Math.round(g * 0.48 + 16), Math.round(b * 0.56 + 26)),
    packRgb(Math.round(r * 0.74 + 10), Math.round(g * 0.74 + 12), Math.round(b * 0.80 + 18)),
    mid,
    packRgb(Math.round(r * 0.90 + 25), Math.round(g * 0.90 + 24), Math.round(b * 0.90 + 20)),
    packRgb(Math.round(r * 0.76 + 61), Math.round(g * 0.76 + 59), Math.round(b * 0.76 + 50)),
  ];
}

export const PAL = {
  bgDeep: packHex('#1d2628'),
  earthSideA: packHex('#735b45'),
  earthSideB: packHex('#594635'),
  earthStone: packHex('#45403d'),
  earthDeep: packHex('#2f2c2d'),
  // Richer, calmer meadow sage-emerald ramp (avoids bright highlight blowout)
  grass: [packHex('#364f36'), packHex('#4c6b40'), packHex('#63834a'), packHex('#789854'), packHex('#8eaa61'), packHex('#a3ba6e')] as const,
  greenLawn: [packHex('#44653a'), packHex('#5b7f45'), packHex('#739851'), packHex('#8aad60')] as const,
  gardenGrass: packHex('#6c8c4b'),
  gardenGrassLight: packHex('#82a158'),
  gardenGrassDark: packHex('#516e3a'),
  bareSoil: [packHex('#664b34'), packHex('#7d5e42'), packHex('#947252'), packHex('#a88663')] as const,
  overgrownWeed: [packHex('#384d2e'), packHex('#4a6237'), packHex('#5e7642'), packHex('#73844e')] as const,
  moss: [packHex('#364b2c'), packHex('#4b6337'), packHex('#607844')] as const,
  hillGrassHi: packHex('#7c9955'),
  hillGrassMid: packHex('#668348'),
  hillGrassLow: packHex('#4f6b3d'),
  hillGrassDeep: packHex('#3b5434'),
  road: [packHex('#3c393c'), packHex('#4f4b4a'), packHex('#625c58'), packHex('#756e67'), packHex('#877e74')] as const,
  lane: [packHex('#584d41'), packHex('#6f6252'), packHex('#867763'), packHex('#9d8d76'), packHex('#b0a087')] as const,
  footway: [packHex('#645f57'), packHex('#837d71'), packHex('#a19a8a'), packHex('#bbb3a1'), packHex('#d1c9b7')] as const,
  gravel: [packHex('#706451'), packHex('#8b7d65'), packHex('#a6967c'), packHex('#bcac90')] as const,
  water: [packHex('#1c3c4e'), packHex('#29586d'), packHex('#397389'), packHex('#518fa2'), packHex('#78aeb9'), packHex('#cbe3e0')] as const,
  riverBankMud: [packHex('#52463a'), packHex('#6a5b4a'), packHex('#82725e')] as const,
  lime: [packHex('#223627'), packHex('#355231'), packHex('#4e723d'), packHex('#6d944a'), packHex('#94b05f')] as const,
  oak: [packHex('#192c21'), packHex('#27432c'), packHex('#3b5d33'), packHex('#537840'), packHex('#769650')] as const,
  willow: [packHex('#203530'), packHex('#325145'), packHex('#486e58'), packHex('#678c68'), packHex('#8da97e')] as const,
  fruit: [packHex('#223825'), packHex('#365430'), packHex('#50733d'), packHex('#6f944c'), packHex('#92af61')] as const,
  hedge: [packHex('#1e3021'), packHex('#2f4a2c'), packHex('#456736'), packHex('#608345'), packHex('#7e9c56')] as const,
  bark: [packHex('#2f231c'), packHex('#473528'), packHex('#614936'), packHex('#7b6048')] as const,
  stone: [packHex('#38373b'), packHex('#514f52'), packHex('#6e6a65'), packHex('#8c867c'), packHex('#aba498'), packHex('#c6bfb2')] as const,
  timber: [packHex('#2e2018'), packHex('#463225'), packHex('#624734'), packHex('#7f5f44'), packHex('#9b7959')] as const,
  picket: [packHex('#857e72'), packHex('#aea696'), packHex('#d0c8b8'), packHex('#e5dfd0')] as const,
  boardPlank: [packHex('#3e2f20'), packHex('#5c4630'), packHex('#7b5f41'), packHex('#977854')] as const,
  glassDark: packHex('#23303e'), glassMid: packHex('#3d5568'), glassHi: packHex('#6e91a5'),
  curtain: packHex('#dfd5bd'), litCore: packHex('#fff1bf'), litMid: packHex('#f2b850'), litEdge: packHex('#cc7a2e'),
  lampIron: [packHex('#1b1e23'), packHex('#2c323a'), packHex('#444c56')] as const,
  lampGlow: packHex('#ffeaad'),
  sundialBrass: [packHex('#543c1c'), packHex('#8b6428'), packHex('#bd8e36'), packHex('#e3c368')] as const,
  noticePaper: [packHex('#938872'), packHex('#c2b8a2'), packHex('#e2dac6')] as const,
  waxSeal: packHex('#a3342a'),
  terracottaPot: [packHex('#663123'), packHex('#914833'), packHex('#b66242')] as const,
  flowers: [packHex('#cb585a'), packHex('#dfb246'), packHex('#b77eb1'), packHex('#e6dfd2'), packHex('#5f86b6')] as const,
  blossom: packHex('#e8c7be'), apple: packHex('#c1473b'),
  smoke: [packHex('#bec5c7'), packHex('#d3d8d5'), packHex('#e7e5de')] as const,
  awningCream: packHex('#e6dac0'), awningGreen: packHex('#285443'),
  flourSack: [packHex('#928672'), packHex('#bcb097'), packHex('#dcd2bc')] as const,
  skin: [packHex('#9f7358'), packHex('#c89a7b'), packHex('#e2b898')] as const,
  hair: [packHex('#28201b'), packHex('#4b3627'), packHex('#6e4e32'), packHex('#8c6e48')] as const,
  selectEdge: packHex('#f7d574'), outlineDark: packHex('#212026'),
} as const;
