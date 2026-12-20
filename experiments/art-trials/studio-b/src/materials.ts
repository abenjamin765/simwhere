import * as THREE from 'three';
import { TextureLibrary } from './textures';

export interface MaterialPalette {
  tex: TextureLibrary;
  stoneFoundation: THREE.MeshStandardMaterial; stoneMill: THREE.MeshStandardMaterial;
  dryStone: THREE.MeshStandardMaterial; stoneSill: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial; oak: THREE.MeshStandardMaterial;
  oakDark: THREE.MeshStandardMaterial; oakWorkshop: THREE.MeshStandardMaterial;
  clapboard: THREE.MeshStandardMaterial; copper: THREE.MeshStandardMaterial;
  lead: THREE.MeshStandardMaterial; iron: THREE.MeshStandardMaterial; brass: THREE.MeshStandardMaterial;
  windowFrame: THREE.MeshStandardMaterial; windowFrameWeathered: THREE.MeshStandardMaterial;
  noticeBoard: THREE.MeshStandardMaterial; terracotta: THREE.MeshStandardMaterial; soil: THREE.MeshStandardMaterial;
  picketWhite: THREE.MeshStandardMaterial; picketWeathered: THREE.MeshStandardMaterial;
  boardedWood: THREE.MeshStandardMaterial; roofRidgeClay: THREE.MeshStandardMaterial; roofRidgeSlate: THREE.MeshStandardMaterial;
  awning: THREE.MeshStandardMaterial; shopSign: THREE.MeshStandardMaterial; sundial: THREE.MeshStandardMaterial;
  noticePaper: THREE.MeshStandardMaterial; lampGlass: THREE.MeshStandardMaterial; smokeBase: THREE.SpriteMaterial;
  plasterFor(hex: string, weathered: boolean): THREE.MeshStandardMaterial;
  roofFor(hex: string, weathered: boolean, isSlate: boolean): THREE.MeshStandardMaterial;
  paintFor(hex: string, roughness?: number): THREE.MeshStandardMaterial;
  windowGlassFor(occupied: boolean): THREE.MeshStandardMaterial;
  setNightFactor(nightFactor: number): void;
  dispose(): void;
}

export function createMaterialPalette(tex: TextureLibrary): MaterialPalette {
  const disposable: THREE.Material[] = [];
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const reg = <T extends THREE.Material>(m: T): T => { disposable.push(m); return m; };
  const occupiedWindows: THREE.MeshStandardMaterial[] = [];

  const vacantGlass = reg(new THREE.MeshStandardMaterial({
    map: tex.windowDark, color: 0x5c6670, roughness: 0.34, metalness: 0.16, emissive: 0x000000, emissiveIntensity: 0,
  }));
  const lampGlass = reg(new THREE.MeshStandardMaterial({
    color: 0xf4e3bd, roughness: 0.24, metalness: 0.06, emissive: 0xffb858, emissiveIntensity: 0,
  }));

  const plasterFor = (hex: string, w: boolean) => {
    const k = `pl:${hex}:${w ? 1 : 0}`;
    if (!cache.has(k)) {
      const b = w ? tex.plasterWeathered : tex.plaster;
      const c = new THREE.Color(hex); if (w) c.lerp(new THREE.Color('#978f7b'), 0.32);
      cache.set(k, reg(new THREE.MeshStandardMaterial({ color: c, map: b.color, bumpMap: b.bump, bumpScale: 0.055, roughness: w ? 0.96 : 0.9 })));
    }
    return cache.get(k)!;
  };
  const roofFor = (hex: string, w: boolean, isSlate: boolean) => {
    const k = `rf:${hex}:${w ? 1 : 0}:${isSlate ? 1 : 0}`;
    if (!cache.has(k)) {
      const b = isSlate ? tex.slateTile : w ? tex.clayTileWeathered : tex.clayTile;
      const c = new THREE.Color(hex);
      if (!isSlate) c.lerp(new THREE.Color('#c58762'), 0.28); // Warm earthy terracotta balance
      if (w) c.lerp(new THREE.Color('#6a6456'), 0.38);
      cache.set(k, reg(new THREE.MeshStandardMaterial({ color: c, map: b.color, bumpMap: b.bump, bumpScale: isSlate ? 0.065 : 0.11, roughness: isSlate ? 0.66 : w ? 0.94 : 0.82, metalness: isSlate ? 0.08 : 0 })));
    }
    return cache.get(k)!;
  };
  const paintFor = (hex: string, roughness = 0.6) => {
    const k = `pt:${hex}:${roughness.toFixed(2)}`;
    if (!cache.has(k)) cache.set(k, reg(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.04 })));
    return cache.get(k)!;
  };
  const windowGlassFor = (occ: boolean) => {
    if (!occ) return vacantGlass;
    const k = 'win:occ';
    if (!cache.has(k)) {
      const m = reg(new THREE.MeshStandardMaterial({
        color: 0xffffff, map: tex.windowDark, roughness: 0.22, metalness: 0.2,
        emissive: 0xffb34e, emissiveMap: tex.windowLit, emissiveIntensity: 0,
      }));
      occupiedWindows.push(m); cache.set(k, m);
    }
    return cache.get(k)!;
  };

  return {
    tex,
    stoneFoundation: reg(new THREE.MeshStandardMaterial({ color: 0xc7beab, map: tex.stoneWall.color, bumpMap: tex.stoneWall.bump, bumpScale: 0.09, roughness: 0.9 })),
    stoneMill: reg(new THREE.MeshStandardMaterial({ color: 0xb5ac9d, map: tex.stoneWall.color, bumpMap: tex.stoneWall.bump, bumpScale: 0.12, roughness: 0.92 })),
    dryStone: reg(new THREE.MeshStandardMaterial({ color: 0xc2bbaa, map: tex.dryStone.color, bumpMap: tex.dryStone.bump, bumpScale: 0.11, roughness: 0.95 })),
    stoneSill: reg(new THREE.MeshStandardMaterial({ color: 0xd6cebc, roughness: 0.88 })),
    brick: reg(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.brick.color, bumpMap: tex.brick.bump, bumpScale: 0.07, roughness: 0.9 })),
    oak: reg(new THREE.MeshStandardMaterial({ color: 0xc8aa84, map: tex.oakTimber.color, bumpMap: tex.oakTimber.bump, bumpScale: 0.06, roughness: 0.82 })),
    oakDark: reg(new THREE.MeshStandardMaterial({ color: 0x86694d, map: tex.oakTimber.color, bumpMap: tex.oakTimber.bump, bumpScale: 0.06, roughness: 0.86 })),
    oakWorkshop: reg(new THREE.MeshStandardMaterial({ color: 0x997654, map: tex.clapboard.color, bumpMap: tex.clapboard.bump, bumpScale: 0.08, roughness: 0.88 })),
    clapboard: reg(new THREE.MeshStandardMaterial({ color: 0xc7b8a2, map: tex.clapboard.color, bumpMap: tex.clapboard.bump, bumpScale: 0.08, roughness: 0.9 })),
    copper: reg(new THREE.MeshStandardMaterial({ color: 0x728a79, roughness: 0.44, metalness: 0.62 })),
    lead: reg(new THREE.MeshStandardMaterial({ color: 0x62676e, roughness: 0.58, metalness: 0.5 })),
    iron: reg(new THREE.MeshStandardMaterial({ color: 0x34373b, roughness: 0.5, metalness: 0.72 })),
    brass: reg(new THREE.MeshStandardMaterial({ color: 0xd2ac5b, roughness: 0.3, metalness: 0.84 })),
    windowFrame: reg(new THREE.MeshStandardMaterial({ color: 0xece4d5, roughness: 0.65 })),
    windowFrameWeathered: reg(new THREE.MeshStandardMaterial({ color: 0x9d9482, roughness: 0.88 })),
    noticeBoard: reg(new THREE.MeshStandardMaterial({ color: 0x80664c, roughness: 0.86 })),
    terracotta: reg(new THREE.MeshStandardMaterial({ color: 0xb96845, roughness: 0.86 })),
    soil: reg(new THREE.MeshStandardMaterial({ color: 0x72593e, roughness: 0.98 })),
    picketWhite: reg(new THREE.MeshStandardMaterial({ color: 0xeae2d2, roughness: 0.8 })),
    picketWeathered: reg(new THREE.MeshStandardMaterial({ color: 0xa9a08d, roughness: 0.94 })),
    boardedWood: reg(new THREE.MeshStandardMaterial({ color: 0xa68966, map: tex.oakTimber.color, bumpMap: tex.oakTimber.bump, bumpScale: 0.06, roughness: 0.93 })),
    roofRidgeClay: reg(new THREE.MeshStandardMaterial({ color: 0xa35a3d, roughness: 0.84 })),
    roofRidgeSlate: reg(new THREE.MeshStandardMaterial({ color: 0x4b5158, roughness: 0.66, metalness: 0.1 })),
    awning: reg(new THREE.MeshStandardMaterial({ map: tex.awning, roughness: 0.92, side: THREE.DoubleSide })),
    shopSign: reg(new THREE.MeshStandardMaterial({ map: tex.shopSign, roughness: 0.44, metalness: 0.2 })),
    sundial: reg(new THREE.MeshStandardMaterial({ map: tex.sundial, roughness: 0.42, metalness: 0.4 })),
    noticePaper: reg(new THREE.MeshStandardMaterial({ map: tex.noticePaper, roughness: 0.92 })),
    lampGlass,
    smokeBase: reg(new THREE.SpriteMaterial({ map: tex.smokePuff, transparent: true, opacity: 0.4, depthWrite: false })),
    plasterFor, roofFor, paintFor, windowGlassFor,
    setNightFactor(nf: number) {
      const wg = Math.max(0, (nf - 0.16) / 0.84), c = wg * wg * (3 - 2 * wg);
      for (const m of occupiedWindows) {
        m.emissiveIntensity = c * 2.4;
        m.color.setHex(c > 0.22 ? 0xffe6ba : 0xffffff);
      }
      lampGlass.emissiveIntensity = c * 3.1;
    },
    dispose() { for (const m of disposable) m.dispose(); },
  };
}
