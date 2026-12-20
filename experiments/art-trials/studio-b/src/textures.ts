import * as THREE from 'three';
import { mulberry32 } from '../../fixture/fixture';

export interface TextureBundle { color: THREE.CanvasTexture; bump?: THREE.CanvasTexture; rough?: THREE.CanvasTexture; }

export interface TextureLibrary {
  plaster: TextureBundle; plasterWeathered: TextureBundle;
  clayTile: TextureBundle; clayTileWeathered: TextureBundle; slateTile: TextureBundle;
  stoneWall: TextureBundle; dryStone: TextureBundle; brick: TextureBundle;
  oakTimber: TextureBundle; clapboard: TextureBundle; walnut: TextureBundle;
  strata: TextureBundle; roadMacadam: TextureBundle; flagstone: TextureBundle;
  gravel: TextureBundle; meadowFelt: TextureBundle;
  awning: THREE.CanvasTexture; shopSign: THREE.CanvasTexture; sundial: THREE.CanvasTexture;
  noticePaper: THREE.CanvasTexture; smokePuff: THREE.CanvasTexture; glowHalo: THREE.CanvasTexture;
  willowFrond: THREE.CanvasTexture; leafSprig: THREE.CanvasTexture; leafCanopy: THREE.CanvasTexture; grassTuft: THREE.CanvasTexture;
  windowLit: THREE.CanvasTexture; windowDark: THREE.CanvasTexture;
  estimateTextureMB(): number;
  dispose(): void;
}

const mkCanvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
};
const fin = (c: HTMLCanvasElement, rx: number, ry: number, srgb: boolean, aniso = 4) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const clampB = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : Math.round(n));

function tileNoise(grid: number, seed: number): (u: number, v: number) => number {
  const rng = mulberry32(seed);
  const vals = Float32Array.from({ length: grid * grid }, () => rng());
  const at = (ix: number, iy: number) => vals[((iy % grid) + grid) % grid * grid + (((ix % grid) + grid) % grid)];
  return (u, v) => {
    const x = u * grid, y = v * grid, x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
}
const fbm = (u: number, v: number, oct: ((u: number, v: number) => number)[]) => {
  let s = 0, a = 0.5, n = 0;
  for (const o of oct) { s += o(u, v) * a; n += a; a *= 0.5; }
  return s / n;
};

function buildPlaster(weathered: boolean): TextureBundle {
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const n1 = tileNoise(6, weathered ? 812 : 411), n2 = tileNoise(18, weathered ? 822 : 421), n3 = tileNoise(52, weathered ? 832 : 431);
  const ic = cx.createImageData(sz, sz), ib = bx.createImageData(sz, sz);
  for (let y = 0; y < sz; y++) {
    const v = y / sz;
    const damp = weathered ? Math.pow(Math.max(0, v - 0.52) / 0.48, 1.7) : Math.pow(Math.max(0, v - 0.78) / 0.22, 2.0);
    for (let x = 0; x < sz; x++) {
      const u = x / sz, m = fbm(u, v, [n1, n2]), g = n3(u, v);
      const streak = weathered ? Math.max(0, n1(u * 3.0, v * 0.45) - 0.46) * 2.0 : 0;
      const base = 240 + (m - 0.5) * 26 + (g - 0.5) * 16;
      let r = base + (weathered ? -10 : 3), gr = base + (weathered ? -12 : 1), b = base + (weathered ? -22 : -4);
      if (weathered) {
        const moss = Math.min(1, damp * 0.78 + streak * (0.28 + damp * 0.5));
        r = r * (1 - moss) + 114 * moss; gr = gr * (1 - moss) + 118 * moss; b = b * (1 - moss) + 92 * moss;
      } else { r -= damp * 14; gr -= damp * 13; b -= damp * 16; }
      const i = (y * sz + x) * 4;
      ic.data[i] = clampB(r); ic.data[i + 1] = clampB(gr); ic.data[i + 2] = clampB(b); ic.data[i + 3] = 255;
      ib.data[i] = ib.data[i + 1] = ib.data[i + 2] = clampB(128 + (m - 0.5) * 84 + (g - 0.5) * 74); ib.data[i + 3] = 255;
    }
  }
  cx.putImageData(ic, 0, 0); bx.putImageData(ib, 0, 0);
  return { color: fin(cc, 1, 1, true), bump: fin(bc, 1, 1, false) };
}

function buildClayTile(weathered: boolean): TextureBundle {
  // Neutral-warm luminance so material.color (b.roofTone) yields authentic dusty terracotta, NOT burgundy!
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const rng = mulberry32(weathered ? 391 : 211);
  cx.fillStyle = weathered ? '#b0a696' : '#d8cfc4'; cx.fillRect(0, 0, sz, sz);
  bx.fillStyle = '#505050'; bx.fillRect(0, 0, sz, sz);
  const rows = 10, cols = 12, rh = sz / rows, cw = sz / cols;
  for (let r = -1; r <= rows; r++) {
    const off = (r & 1) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const tx = c * cw + off, ty = r * rh, j = (rng() - 0.5) * 42;
      const mossy = weathered && rng() > 0.58;
      const v = clampB((weathered ? 204 : 230) + j + (mossy ? -38 : 0));
      const rr = clampB(v + (mossy ? -14 : 12)), gg = clampB(v + (mossy ? 12 : 4)), bb = clampB(v + (mossy ? -18 : -6));
      const g = cx.createLinearGradient(tx, 0, tx + cw, 0);
      g.addColorStop(0.0, `rgb(${clampB(rr - 46)},${clampB(gg - 42)},${clampB(bb - 38)})`);
      g.addColorStop(0.38, `rgb(${rr},${gg},${bb})`);
      g.addColorStop(0.66, `rgb(${clampB(rr + 18)},${clampB(gg + 15)},${clampB(bb + 12)})`);
      g.addColorStop(1.0, `rgb(${clampB(rr - 42)},${clampB(gg - 38)},${clampB(bb - 36)})`);
      cx.fillStyle = g; cx.fillRect(tx, ty, cw + 0.6, rh + 1.4);
      cx.fillStyle = 'rgba(34,26,20,0.34)'; cx.fillRect(tx, ty + rh - 2.6, cw, 2.8);
      if (weathered && rng() > 0.68) {
        cx.fillStyle = 'rgba(104,122,74,0.44)';
        cx.beginPath(); cx.ellipse(tx + cw * (0.25 + rng() * 0.5), ty + rh * 0.72, cw * 0.34, rh * 0.25, 0, 0, Math.PI * 2); cx.fill();
      }
      const bg = bx.createLinearGradient(tx, 0, tx + cw, 0);
      bg.addColorStop(0, '#383838'); bg.addColorStop(0.45, '#e2e2e2'); bg.addColorStop(1, '#323232');
      bx.fillStyle = bg; bx.fillRect(tx, ty, cw, rh - 1.5);
      bx.fillStyle = '#121212'; bx.fillRect(tx, ty + rh - 2.0, cw, 2.2);
    }
  }
  return { color: fin(cc, 2, 2, true), bump: fin(bc, 2, 2, false) };
}

function buildSlateTile(): TextureBundle {
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const rng = mulberry32(319);
  cx.fillStyle = '#a0a6ae'; cx.fillRect(0, 0, sz, sz); bx.fillStyle = '#505050'; bx.fillRect(0, 0, sz, sz);
  const rows = 12, cols = 10, rh = sz / rows, cw = sz / cols;
  for (let r = -1; r <= rows; r++) {
    const off = (r & 1) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const tx = c * cw + off, ty = r * rh, v = clampB(212 + (rng() - 0.5) * 44);
      cx.fillStyle = `rgb(${v + (rng() > 0.8 ? 8 : 0)},${v + 2},${clampB(v + (rng() - 0.35) * 14)})`;
      cx.fillRect(tx + 0.6, ty, cw - 1.2, rh - 0.6);
      cx.fillStyle = 'rgba(20,24,30,0.40)'; cx.fillRect(tx, ty + rh - 2.1, cw, 2.2);
      const bv = clampB(155 + (rng() - 0.5) * 48);
      bx.fillStyle = `rgb(${bv},${bv},${bv})`; bx.fillRect(tx + 0.6, ty, cw - 1.2, rh - 1.8);
      bx.fillStyle = '#181818'; bx.fillRect(tx, ty + rh - 1.8, cw, 1.8);
    }
  }
  return { color: fin(cc, 2, 2, true), bump: fin(bc, 2, 2, false) };
}

function buildStone(dry: boolean): TextureBundle {
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const rng = mulberry32(dry ? 907 : 617);
  cx.fillStyle = dry ? '#5d574d' : '#a19888'; cx.fillRect(0, 0, sz, sz);
  bx.fillStyle = '#202020'; bx.fillRect(0, 0, sz, sz);
  const rows = dry ? 9 : 8, rh = sz / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rng() * 18, ty = r * rh;
    while (x < sz) {
      const w = (dry ? 22 : 34) + rng() * (dry ? 26 : 32);
      const t = clampB((dry ? 172 : 206) + (rng() - 0.5) * 34), wm = (rng() - 0.45) * 16;
      cx.fillStyle = `rgb(${clampB(t + wm)},${clampB(t + wm * 0.5)},${clampB(t - wm * 0.6)})`;
      const p = dry ? 1.5 : 2.0, hj = dry ? (rng() - 0.5) * 2.5 : 0;
      cx.fillRect(x + p, ty + p + hj * 0.3, w - p * 2, rh - p * 2 - hj * 0.3);
      if (rng() > (dry ? 0.62 : 0.82)) {
        cx.fillStyle = 'rgba(88,104,64,0.34)'; cx.fillRect(x + p, ty + rh - 5, w * 0.5, 4);
      }
      const bv = clampB(152 + (rng() - 0.5) * 65);
      bx.fillStyle = `rgb(${bv},${bv},${bv})`; bx.fillRect(x + p, ty + p, w - p * 2, rh - p * 2);
      x += w;
    }
  }
  return { color: fin(cc, 2, 1.5, true), bump: fin(bc, 2, 1.5, false) };
}

function buildWood(kind: 'oak' | 'clapboard' | 'walnut'): TextureBundle {
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const rng = mulberry32(kind === 'walnut' ? 77 : kind === 'clapboard' ? 144 : 52);
  const base = kind === 'walnut' ? [76, 51, 34] : kind === 'clapboard' ? [178, 160, 136] : [164, 128, 92];
  cx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`; cx.fillRect(0, 0, sz, sz);
  bx.fillStyle = '#808080'; bx.fillRect(0, 0, sz, sz);
  if (kind === 'clapboard') {
    const ch = sz / 10;
    for (let i = 0; i < 10; i++) {
      const y = i * ch, t = (rng() - 0.5) * 18, g = cx.createLinearGradient(0, y, 0, y + ch);
      g.addColorStop(0, `rgb(${clampB(base[0] + t + 12)},${clampB(base[1] + t + 10)},${clampB(base[2] + t + 8)})`);
      g.addColorStop(0.86, `rgb(${clampB(base[0] + t - 8)},${clampB(base[1] + t - 8)},${clampB(base[2] + t - 8)})`);
      g.addColorStop(1, 'rgba(30,22,15,0.62)');
      cx.fillStyle = g; cx.fillRect(0, y, sz, ch);
      bx.fillStyle = '#bdbdbd'; bx.fillRect(0, y, sz, ch - 2);
      bx.fillStyle = '#202020'; bx.fillRect(0, y + ch - 2, sz, 2);
    }
  }
  for (let y = 0; y < sz; y++) {
    const wave = Math.sin(y * 0.11 + Math.sin(y * 0.031) * 1.4) * (kind === 'walnut' ? 14 : 9);
    const fine = (rng() - 0.5) * 10;
    cx.fillStyle = `rgba(${wave > 0 ? 255 : 22},${wave > 0 ? 235 : 14},${wave > 0 ? 210 : 8},${(kind === 'clapboard' ? 0.12 : 0.22) * Math.abs(wave + fine) / 14})`;
    cx.fillRect(0, y, sz, 1);
    const bv = clampB(128 + wave * 3 + fine * 2);
    bx.fillStyle = `rgba(${bv},${bv},${bv},0.28)`; bx.fillRect(0, y, sz, 1);
  }
  return { color: fin(cc, 1, 1, true), bump: fin(bc, 1, 1, false) };
}

function buildBrick(): TextureBundle {
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const rng = mulberry32(449);
  cx.fillStyle = '#cabfa9'; cx.fillRect(0, 0, sz, sz); bx.fillStyle = '#282828'; bx.fillRect(0, 0, sz, sz);
  const rh = sz / 14, cw = sz / 6;
  for (let r = 0; r < 14; r++) {
    const off = (r & 1) * (cw * 0.5);
    for (let c = -1; c <= 6; c++) {
      const x = c * cw + off, y = r * rh, j = (rng() - 0.5) * 32;
      cx.fillStyle = `rgb(${clampB(172 + j)},${clampB(96 + j * 0.55)},${clampB(72 + j * 0.45)})`;
      cx.fillRect(x + 1.8, y + 1.6, cw - 3.6, rh - 3.2);
      const bv = clampB(162 + (rng() - 0.5) * 40);
      bx.fillStyle = `rgb(${bv},${bv},${bv})`; bx.fillRect(x + 1.8, y + 1.6, cw - 3.6, rh - 3.2);
    }
  }
  return { color: fin(cc, 1, 2, true), bump: fin(bc, 1, 2, false) };
}

function buildStrata(): TextureBundle {
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const rng = mulberry32(701);
  const bands = [[0, 0.08, '#5f6f42'], [0.08, 0.23, '#634832'], [0.23, 0.4, '#8e6b46'], [0.4, 0.67, '#afa084'], [0.67, 0.85, '#7e786c'], [0.85, 1, '#4b4844']] as const;
  for (let x = 0; x < sz; x++) {
    const w = Math.sin(x * 0.049) * 4.5 + Math.sin(x * 0.13) * 2.2;
    for (const [a, b, col] of bands) {
      const y0 = a * sz + (a > 0 ? w * 0.8 : 0), y1 = b * sz + (b < 1 ? w * 0.8 : 0);
      cx.fillStyle = col; cx.fillRect(x, Math.max(0, y0), 1, Math.max(1, y1 - y0 + 2));
    }
  }
  for (let i = 0; i < 1100; i++) {
    const x = rng() * sz, y = rng() * sz, r = 0.8 + rng() * 3.0, l = rng() > 0.5;
    cx.fillStyle = l ? 'rgba(232,220,198,0.18)' : 'rgba(26,20,14,0.22)'; cx.fillRect(x, y, r * 2.4, r * 0.7);
    bx.fillStyle = l ? '#c2c2c2' : '#404040'; bx.fillRect(x, y, r * 2.4, r * 0.7);
  }
  return { color: fin(cc, 4, 1, true), bump: fin(bc, 4, 1, false) };
}

function buildGranular(kind: 'road' | 'gravel' | 'meadow'): TextureBundle {
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const n1 = tileNoise(6, kind === 'meadow' ? 501 : kind === 'gravel' ? 502 : 503);
  const n2 = tileNoise(24, kind === 'meadow' ? 511 : kind === 'gravel' ? 512 : 513);
  const n3 = tileNoise(64, kind === 'meadow' ? 521 : kind === 'gravel' ? 522 : 523);
  const ic = cx.createImageData(sz, sz), ib = bx.createImageData(sz, sz);
  for (let y = 0; y < sz; y++) {
    const v = y / sz;
    for (let x = 0; x < sz; x++) {
      const u = x / sz, m = fbm(u, v, [n1, n2]), g = n3(u, v);
      let r: number, gr: number, b: number, bump: number;
      if (kind === 'road') {
        const base = 132 + (m - 0.5) * 28 + (g - 0.5) * 26;
        r = base + 8; gr = base + 3; b = base - 5; bump = 128 + (g - 0.5) * 90 + (m - 0.5) * 35;
      } else if (kind === 'gravel') {
        const base = 186 + (m - 0.5) * 34 + (g - 0.5) * 48;
        r = base + 12; gr = base + 5; b = base - 10; bump = 128 + (g - 0.5) * 130;
      } else {
        r = 160 + (m - 0.5) * 36 + (g - 0.5) * 20; gr = 176 + (m - 0.5) * 32 + (g - 0.5) * 20; b = 114 + (m - 0.5) * 24 + (g - 0.5) * 14;
        bump = 128 + (g - 0.5) * 76 + (m - 0.5) * 42;
      }
      const i = (y * sz + x) * 4;
      ic.data[i] = clampB(r); ic.data[i + 1] = clampB(gr); ic.data[i + 2] = clampB(b); ic.data[i + 3] = 255;
      ib.data[i] = ib.data[i + 1] = ib.data[i + 2] = clampB(bump); ib.data[i + 3] = 255;
    }
  }
  cx.putImageData(ic, 0, 0); bx.putImageData(ib, 0, 0);
  const rep = kind === 'meadow' ? 10 : kind === 'road' ? 8 : 4;
  return { color: fin(cc, rep, rep, true), bump: fin(bc, rep, rep, false) };
}

function buildFlagstone(): TextureBundle {
  const sz = 256, [cc, cx] = mkCanvas(sz, sz), [bc, bx] = mkCanvas(sz, sz);
  const rng = mulberry32(606);
  cx.fillStyle = '#a49c8d'; cx.fillRect(0, 0, sz, sz); bx.fillStyle = '#383838'; bx.fillRect(0, 0, sz, sz);
  const rh = sz / 6;
  for (let r = 0; r < 6; r++) {
    let x = -rng() * 20;
    while (x < sz) {
      const w = 36 + rng() * 30, t = clampB(202 + (rng() - 0.5) * 28), wm = (rng() - 0.4) * 14;
      cx.fillStyle = `rgb(${clampB(t + wm)},${clampB(t + wm * 0.4)},${clampB(t - wm * 0.6)})`;
      cx.fillRect(x + 1.8, r * rh + 1.8, w - 3.6, rh - 3.6);
      const bv = clampB(170 + (rng() - 0.5) * 32);
      bx.fillStyle = `rgb(${bv},${bv},${bv})`; bx.fillRect(x + 1.8, r * rh + 1.8, w - 3.6, rh - 3.6);
      x += w;
    }
  }
  return { color: fin(cc, 6, 6, true), bump: fin(bc, 6, 6, false) };
}

function buildAwning(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 128), sw = 256 / 8;
  for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 === 0 ? '#2f5d4b' : '#efe6d2'; ctx.fillRect(i * sw, 0, sw + 0.5, 128); }
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(0, 108, 256, 20);
  return fin(c, 1, 1, true);
}
function buildShopSign(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 96);
  ctx.fillStyle = '#254437'; ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#d3b26a'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = '#f2e6c8'; ctx.textAlign = 'center'; ctx.font = 'bold 23px Georgia, serif'; ctx.fillText('WREN & DAUGHTERS', 128, 45);
  ctx.fillStyle = '#d7ba7a'; ctx.font = 'italic 16px Georgia, serif'; ctx.fillText('Provisions', 128, 72);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildSundial(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.fillStyle = '#e5dcc7'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#9f927a'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 246, 246);
  const g = ctx.createRadialGradient(110, 106, 10, 128, 128, 104);
  g.addColorStop(0, '#f0d285'); g.addColorStop(0.65, '#c79e4e'); g.addColorStop(1, '#7e602e');
  ctx.beginPath(); ctx.arc(128, 128, 102, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#4e3919'; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = '#2f210b'; ctx.lineWidth = 3;
  for (let i = -5; i <= 5; i++) {
    const a = (i * 15 * Math.PI) / 180 + Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * 18, 96 + Math.sin(a) * 18); ctx.lineTo(128 + Math.cos(a) * 92, 96 + Math.sin(a) * 92); ctx.stroke();
  }
  ctx.fillStyle = '#2a1d08'; ctx.font = 'bold 26px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('XII', 128, 212); ctx.fillText('IX', 54, 136); ctx.fillText('III', 202, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildNoticePaper(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(128, 160);
  ctx.fillStyle = '#efe5c8'; ctx.fillRect(0, 0, 128, 160);
  ctx.strokeStyle = '#b4a684'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, 120, 152);
  ctx.fillStyle = '#6d2a21'; ctx.fillRect(22, 18, 84, 12);
  ctx.fillStyle = '#3b352e'; for (let y = 46; y < 118; y += 14) ctx.fillRect(18, y, 64 + ((y * 13) % 28), 4.5);
  ctx.fillStyle = '#922a20'; ctx.beginPath(); ctx.arc(92, 130, 13, 0, Math.PI * 2); ctx.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildRadial(i: string, m: string, o: string): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(128, 128), g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, i); g.addColorStop(0.45, m); g.addColorStop(1, o);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildWillowFrond(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(96, 160), rng = mulberry32(991);
  for (let s = 0; s < 6; s++) {
    const sx = 10 + s * 15;
    ctx.strokeStyle = '#536c3c'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.quadraticCurveTo(sx + (rng() - 0.5) * 10, 80, sx + (rng() - 0.5) * 8, 152); ctx.stroke();
    for (let y = 6; y < 146; y += 7) {
      const side = y % 14 === 0 ? 1 : -1;
      ctx.fillStyle = rng() > 0.4 ? '#809b58' : '#617a42';
      ctx.beginPath(); ctx.ellipse(sx + side * 5.2, y, 6.2, 2.4, side * 0.58, 0, Math.PI * 2); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildLeafSprig(): THREE.CanvasTexture {
  // Dense organic botanical leaf cluster silhouette for handcrafted miniature trees!
  const [c, ctx] = mkCanvas(128, 128), rng = mulberry32(733);
  for (let i = 0; i < 64; i++) {
    const a = rng() * Math.PI * 2, d = Math.pow(rng(), 0.72) * 44;
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    const shade = rng();
    ctx.fillStyle = shade > 0.68 ? '#b8ca8e' : shade > 0.34 ? '#8da365' : '#637a45';
    ctx.beginPath(); ctx.ellipse(x, y, 9 + rng() * 7, 5 + rng() * 4.5, rng() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildLeafCanopy(): THREE.CanvasTexture {
  // Dense tileable stippled foliage texture so tree & hedge volumes read as handcrafted flocked leaves, never rubber balls!
  const sz = 256, [c, ctx] = mkCanvas(sz, sz), rng = mulberry32(417);
  ctx.fillStyle = '#4e6334'; ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 650; i++) {
    const x = rng() * sz, y = rng() * sz, sh = rng();
    ctx.fillStyle = sh > 0.7 ? '#8fa55e' : sh > 0.36 ? '#6b8344' : '#3d5127';
    const rx = 5 + rng() * 6, ry = 3 + rng() * 4, a = rng() * Math.PI;
    for (const ox of [-sz, 0, sz]) for (const oy of [-sz, 0, sz]) {
      if (x + ox < -12 || x + ox > sz + 12 || y + oy < -12 || y + oy > sz + 12) continue;
      ctx.beginPath(); ctx.ellipse(x + ox, y + oy, rx, ry, a, 0, Math.PI * 2); ctx.fill();
    }
  }
  return fin(c, 2, 2, true);
}
function buildGrassTuft(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(96, 96), rng = mulberry32(818);
  for (let i = 0; i < 18; i++) {
    const bx = 20 + rng() * 56, h = 42 + rng() * 44, lean = (bx - 48) * 0.65 + (rng() - 0.5) * 18;
    ctx.strokeStyle = rng() > 0.5 ? '#6d7c40' : '#85824a'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(bx, 94); ctx.quadraticCurveTo(bx + lean * 0.35, 94 - h * 0.55, bx + lean, 94 - h); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildWindowPane(lit: boolean): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(64, 96);
  const g = ctx.createLinearGradient(0, 0, 0, 96);
  if (lit) {
    g.addColorStop(0, '#ffe4a2'); g.addColorStop(0.55, '#f6b352'); g.addColorStop(1, '#ce7b28');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 96);
    ctx.fillStyle = 'rgba(255,244,216,0.45)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(24, 0); ctx.quadraticCurveTo(10, 48, 0, 96); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(40, 0); ctx.quadraticCurveTo(54, 48, 64, 96); ctx.closePath(); ctx.fill();
  } else {
    g.addColorStop(0, '#4f606b'); g.addColorStop(0.55, '#2f3a44'); g.addColorStop(1, '#1e252c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 96);
    ctx.fillStyle = 'rgba(195,214,230,0.18)';
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(46, 0); ctx.lineTo(64, 0); ctx.lineTo(0, 50); ctx.closePath(); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createTextureLibrary(): TextureLibrary {
  const all: THREE.Texture[] = [];
  const tr = <T extends THREE.Texture>(t: T): T => { all.push(t); return t; };
  const trB = (b: TextureBundle): TextureBundle => { tr(b.color); if (b.bump) tr(b.bump); if (b.rough) tr(b.rough); return b; };
  return {
    plaster: trB(buildPlaster(false)), plasterWeathered: trB(buildPlaster(true)),
    clayTile: trB(buildClayTile(false)), clayTileWeathered: trB(buildClayTile(true)),
    slateTile: trB(buildSlateTile()), stoneWall: trB(buildStone(false)), dryStone: trB(buildStone(true)),
    brick: trB(buildBrick()), oakTimber: trB(buildWood('oak')), clapboard: trB(buildWood('clapboard')),
    walnut: trB(buildWood('walnut')), strata: trB(buildStrata()), roadMacadam: trB(buildGranular('road')),
    flagstone: trB(buildFlagstone()), gravel: trB(buildGranular('gravel')), meadowFelt: trB(buildGranular('meadow')),
    awning: tr(buildAwning()), shopSign: tr(buildShopSign()), sundial: tr(buildSundial()), noticePaper: tr(buildNoticePaper()),
    smokePuff: tr(buildRadial('rgba(240,235,226,0.68)', 'rgba(222,218,210,0.28)', 'rgba(210,208,204,0)')),
    glowHalo: tr(buildRadial('rgba(255,212,130,0.92)', 'rgba(255,176,82,0.32)', 'rgba(255,140,40,0)')),
    willowFrond: tr(buildWillowFrond()), leafSprig: tr(buildLeafSprig()), leafCanopy: tr(buildLeafCanopy()), grassTuft: tr(buildGrassTuft()),
    windowLit: tr(buildWindowPane(true)), windowDark: tr(buildWindowPane(false)),
    estimateTextureMB() {
      let bytes = 0;
      for (const t of all) {
        const img = t.image as HTMLCanvasElement | undefined;
        if (img?.width && img?.height) bytes += img.width * img.height * 4 * 1.33;
      }
      return Number((bytes / (1024 * 1024)).toFixed(2));
    },
    dispose() { for (const t of all) t.dispose(); },
  };
}
