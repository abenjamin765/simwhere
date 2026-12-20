import * as THREE from 'three';
import { mulberry32 } from '../../fixture/fixture';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

export interface StudioTextures {
  limewash: PbrTextureSet;
  limewashWeathered: PbrTextureSet;
  limewashFresh: PbrTextureSet;
  ashlar: PbrTextureSet;
  timber: PbrTextureSet;
  brick: PbrTextureSet;
  pantile: PbrTextureSet;
  pantileWeathered: PbrTextureSet;
  slate: PbrTextureSet;
  slateWeathered: PbrTextureSet;
  macadam: PbrTextureSet;
  gravel: PbrTextureSet;
  flagstone: PbrTextureSet;
  cobble: PbrTextureSet;
  lawn: PbrTextureSet;
  meadow: PbrTextureSet;
  soil: PbrTextureSet;
  overgrown: PbrTextureSet;
  bark: PbrTextureSet;
  windowLit: THREE.CanvasTexture;
  windowDark: THREE.CanvasTexture;
  windowEmissive: THREE.CanvasTexture;
  windowBoarded: THREE.CanvasTexture;
  windowShuttered: THREE.CanvasTexture;
  shopfrontMap: THREE.CanvasTexture;
  shopfrontEmissive: THREE.CanvasTexture;
  awningStripe: THREE.CanvasTexture;
  shopSign: THREE.CanvasTexture;
  noticeBoard: THREE.CanvasTexture;
  vacantNotice: THREE.CanvasTexture;
  sundial: THREE.CanvasTexture;
  foliageOak: THREE.CanvasTexture;
  foliageLime: THREE.CanvasTexture;
  foliageFruit: THREE.CanvasTexture;
  foliageWillow: THREE.CanvasTexture;
  foliageHedge: THREE.CanvasTexture;
  foliageIvy: THREE.CanvasTexture;
  foliageFlower: THREE.CanvasTexture;
  lampHalo: THREE.CanvasTexture;
  aoDisc: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
}

const mkCanvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
};

function toTex(c: HTMLCanvasElement, srgb: boolean, wrap: THREE.Wrapping = THREE.RepeatWrapping): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = wrap;
  t.wrapT = wrap;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const cloneRep = (t: THREE.CanvasTexture, rx: number, ry: number) => {
  const c = t.clone();
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
};

export const pbrRepeat = (set: PbrTextureSet, rx: number, ry: number): PbrTextureSet => ({
  map: cloneRep(set.map, rx, ry),
  bumpMap: cloneRep(set.bumpMap, rx, ry),
  roughnessMap: set.roughnessMap ? cloneRep(set.roughnessMap, rx, ry) : undefined,
});

function drawTileableDisc(ctx: CanvasRenderingContext2D, S: number, x: number, y: number, r: number, ry?: number) {
  for (const ox of [-S, 0, S]) {
    for (const oy of [-S, 0, S]) {
      if (x + ox + r < 0 || x + ox - r > S || y + oy + (ry ?? r) < 0 || y + oy - (ry ?? r) > S) continue;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, r, ry ?? r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function speckle(ctx: CanvasRenderingContext2D, S: number, rng: () => number, n: number, a: number, r0: number, r1: number, dark: boolean) {
  for (let i = 0; i < n; i++) {
    const v = dark ? Math.floor(20 + rng() * 55) : Math.floor(205 + rng() * 48);
    ctx.fillStyle = `rgba(${v},${v},${v},${a * (0.4 + rng() * 0.6)})`;
    const x = rng() * S, y = rng() * S, r = r0 + rng() * (r1 - r0);
    ctx.fillRect(x, y, r, r);
  }
}

function bakeLimewash(mode: 'fresh' | 'normal' | 'weathered'): PbrTextureSet {
  const S = 512, rng = mulberry32(mode === 'fresh' ? 1001 : mode === 'normal' ? 1002 : 1003);
  const [ac, actx] = mkCanvas(S, S), [bc, bctx] = mkCanvas(S, S), [rc, rctx] = mkCanvas(S, S);
  actx.fillStyle = mode === 'weathered' ? '#dad5ca' : mode === 'fresh' ? '#ffffff' : '#f7f5f0';
  actx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = mode === 'fresh' ? '#d4d4d4' : '#e0e0e0'; rctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 360; i++) {
    const x = rng() * S, y = rng() * S, rw = 16 + rng() * 48, rh = 6 + rng() * 18;
    const al = mode === 'fresh' ? 0.025 : 0.045;
    actx.fillStyle = rng() > 0.5 ? `rgba(255,254,250,${al})` : `rgba(110,104,96,${al})`;
    drawTileableDisc(actx, S, x, y, rw, rh);
    bctx.fillStyle = rng() > 0.5 ? 'rgba(175,175,175,0.08)' : 'rgba(92,92,92,0.08)';
    drawTileableDisc(bctx, S, x, y, rw, rh);
  }
  speckle(actx, S, rng, 3400, mode === 'fresh' ? 0.04 : 0.065, 0.8, 2.0, true);
  speckle(bctx, S, rng, 4200, 0.14, 0.8, 2.2, true);
  if (mode !== 'fresh') {
    const dg = actx.createLinearGradient(0, S, 0, S * (mode === 'weathered' ? 0.48 : 0.82));
    dg.addColorStop(0, mode === 'weathered' ? 'rgba(62,68,52,0.52)' : 'rgba(84,82,70,0.14)');
    dg.addColorStop(1, 'rgba(62,68,52,0)');
    actx.fillStyle = dg; actx.fillRect(0, 0, S, S);
    for (let i = 0; i < (mode === 'weathered' ? 40 : 12); i++) {
      const sx = rng() * S, sh = 50 + rng() * (mode === 'weathered' ? 170 : 90), sw = 3 + rng() * 10;
      const g = actx.createLinearGradient(sx, 0, sx, sh);
      g.addColorStop(0, mode === 'weathered' ? 'rgba(64,62,50,0.34)' : 'rgba(92,88,78,0.1)');
      g.addColorStop(1, 'rgba(64,62,50,0)');
      actx.fillStyle = g; actx.fillRect(sx, 0, sw, sh);
    }
  }
  if (mode === 'weathered') {
    for (let i = 0; i < 12; i++) {
      const px = 28 + rng() * (S - 56), py = 48 + rng() * (S - 96), rx = 10 + rng() * 24, ry = 6 + rng() * 16;
      actx.fillStyle = '#8b5c43'; actx.beginPath(); actx.ellipse(px, py, rx, ry, rng() * 3, 0, Math.PI * 2); actx.fill();
      actx.strokeStyle = 'rgba(235,230,218,0.75)'; actx.lineWidth = 2; actx.stroke();
    }
    actx.strokeStyle = 'rgba(54,50,46,0.45)'; actx.lineWidth = 1.2;
    for (let i = 0; i < 14; i++) {
      let cx = rng() * S, cy = rng() * S;
      actx.beginPath(); actx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) { cx += (rng() - 0.5) * 28; cy += 10 + rng() * 22; actx.lineTo(cx, cy); }
      actx.stroke();
    }
    for (let i = 0; i < 100; i++) {
      actx.fillStyle = `rgba(${72 + Math.floor(rng() * 30)},${96 + Math.floor(rng() * 28)},${46 + Math.floor(rng() * 20)},${0.2 + rng() * 0.25})`;
      actx.beginPath(); actx.arc(rng() * S, S * 0.42 + rng() * S * 0.58, 2 + rng() * 7, 0, Math.PI * 2); actx.fill();
    }
  }
  return { map: toTex(ac, true), bumpMap: toTex(bc, false), roughnessMap: toTex(rc, false) };
}

function bakeAshlar(): PbrTextureSet {
  const S = 512, rng = mulberry32(1010);
  const [ac, actx] = mkCanvas(S, S), [bc, bctx] = mkCanvas(S, S), [rc, rctx] = mkCanvas(S, S);
  actx.fillStyle = '#8b867a'; actx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#2d2d2d'; bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#e8e8e8'; rctx.fillRect(0, 0, S, S);
  const rows = 12, rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = -((r % 2) * 34);
    while (x < S) {
      const bw = 54 + Math.floor(rng() * 50), t = 212 + Math.floor((rng() - 0.5) * 40), w = Math.floor((rng() - 0.4) * 16);
      actx.fillStyle = `rgb(${t + w},${t + Math.floor(w * 0.5)},${t - 8})`;
      actx.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
      actx.fillStyle = 'rgba(255,252,242,0.22)'; actx.fillRect(x + 2, r * rh + 2, bw - 4, 3);
      actx.fillStyle = 'rgba(40,36,30,0.2)'; actx.fillRect(x + 2, (r + 1) * rh - 5, bw - 4, 3);
      const bv = 180 + Math.floor((rng() - 0.5) * 50);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`; bctx.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
      rctx.fillStyle = `rgb(${bv},${bv},${bv})`; rctx.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
      x += bw;
    }
  }
  speckle(actx, S, rng, 2800, 0.08, 0.8, 2.2, true);
  return { map: toTex(ac, true), bumpMap: toTex(bc, false), roughnessMap: toTex(rc, false) };
}

function bakeTimber(): PbrTextureSet {
  const S = 512, rng = mulberry32(1020);
  const [ac, actx] = mkCanvas(S, S), [bc, bctx] = mkCanvas(S, S), [rc, rctx] = mkCanvas(S, S);
  actx.fillStyle = '#ddd6ca'; actx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#909090'; bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#d4d4d4'; rctx.fillRect(0, 0, S, S);
  const n = 14, bh = S / n;
  for (let i = 0; i < n; i++) {
    const y = i * bh, t = 224 + Math.floor((rng() - 0.5) * 32);
    actx.fillStyle = `rgb(${t},${t - 6},${t - 12})`; actx.fillRect(0, y, S, bh);
    for (let g = 0; g < 16; g++) {
      const gy = y + rng() * bh;
      actx.strokeStyle = rng() > 0.5 ? 'rgba(92,70,50,0.14)' : 'rgba(255,248,236,0.12)';
      actx.lineWidth = 1.2; actx.beginPath(); actx.moveTo(0, gy); actx.lineTo(S, gy); actx.stroke();
    }
    const sg = actx.createLinearGradient(0, y + bh - 6, 0, y + bh);
    sg.addColorStop(0, 'rgba(30,22,16,0)'); sg.addColorStop(1, 'rgba(30,22,16,0.44)');
    actx.fillStyle = sg; actx.fillRect(0, y + bh - 6, S, 6);
    const bg = bctx.createLinearGradient(0, y, 0, y + bh);
    bg.addColorStop(0, '#555'); bg.addColorStop(0.92, '#dcdcdc'); bg.addColorStop(1, '#202020');
    bctx.fillStyle = bg; bctx.fillRect(0, y, S, bh);
  }
  return { map: toTex(ac, true), bumpMap: toTex(bc, false), roughnessMap: toTex(rc, false) };
}

function bakeBrick(): PbrTextureSet {
  const S = 256, rng = mulberry32(1030);
  const [ac, actx] = mkCanvas(S, S), [bc, bctx] = mkCanvas(S, S);
  actx.fillStyle = '#d4cbb8'; actx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#383838'; bctx.fillRect(0, 0, S, S);
  const rows = 16, rh = S / rows, bw = 32;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 16;
    for (let x = -bw; x < S + bw; x += bw) {
      actx.fillStyle = `rgb(${164 + Math.floor((rng() - 0.5) * 42)},${86 + Math.floor((rng() - 0.5) * 24)},${62 + Math.floor((rng() - 0.5) * 18)})`;
      actx.fillRect(x + off + 1.5, r * rh + 1.5, bw - 3, rh - 3);
      bctx.fillStyle = '#c8c8c8'; bctx.fillRect(x + off + 1.5, r * rh + 1.5, bw - 3, rh - 3);
    }
  }
  return { map: toTex(ac, true), bumpMap: toTex(bc, false) };
}

function bakeRoof(slate: boolean, weathered: boolean): PbrTextureSet {
  const S = 512, rng = mulberry32((slate ? 1050 : 1040) + (weathered ? 1 : 0));
  const [ac, actx] = mkCanvas(S, S), [bc, bctx] = mkCanvas(S, S), [rc, rctx] = mkCanvas(S, S);
  actx.fillStyle = slate ? '#bcc5cf' : '#caa694'; actx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#606060'; bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = slate ? '#a4a4a4' : '#c8c8c8'; rctx.fillRect(0, 0, S, S);
  const cols = 16, rows = slate ? 20 : 16, cw = S / cols, rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const off = slate ? (r % 2) * (cw * 0.5) : 0;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off, y = r * rh;
      // High-value neutral albedo so building roofTone multiplies brightly without turning muddy
      const v = (weathered ? 196 : 232) + Math.floor((rng() - 0.5) * 34);
      if (slate) {
        const bl = Math.floor((rng() - 0.35) * 18);
        actx.fillStyle = `rgb(${v - 4},${v + 2},${v + bl + 10})`;
        actx.fillRect(x + 1, y, cw - 2, rh - 1);
        actx.fillStyle = 'rgba(20,26,34,0.42)'; actx.fillRect(x, y + rh - 3, cw, 3);
        actx.fillStyle = 'rgba(235,245,255,0.22)'; actx.fillRect(x + 1, y + 1, cw - 2, 2);
        bctx.fillStyle = `rgb(${165 + Math.floor((rng() - 0.5) * 60)},170,170)`;
        bctx.fillRect(x + 1, y + 1, cw - 2, rh - 3);
      } else {
        const tg = actx.createLinearGradient(x, 0, x + cw, 0);
        tg.addColorStop(0, `rgb(${v - 38},${v - 42},${v - 42})`);
        tg.addColorStop(0.28, `rgb(${Math.min(255, v + 18)},${Math.min(255, v + 12)},${v + 6})`);
        tg.addColorStop(0.62, `rgb(${v - 4},${v - 8},${v - 10})`);
        tg.addColorStop(1, `rgb(${v - 44},${v - 46},${v - 46})`);
        actx.fillStyle = tg; actx.fillRect(x, y, cw + 0.5, rh);
        actx.fillStyle = 'rgba(26,18,14,0.44)'; actx.fillRect(x, y + rh - 4, cw, 4);
        const bg = bctx.createLinearGradient(x, 0, x + cw, 0);
        bg.addColorStop(0, '#383838'); bg.addColorStop(0.32, '#f0f0f0'); bg.addColorStop(1, '#303030');
        bctx.fillStyle = bg; bctx.fillRect(x, y, cw, rh);
      }
      if (weathered) {
        if (rng() < 0.08) { actx.fillStyle = 'rgba(42,36,30,0.48)'; actx.fillRect(x + 1, y + 3, cw - 2, rh - 4); }
        if (rng() < 0.44) {
          actx.fillStyle = `rgba(${86 + Math.floor(rng() * 28)},${112 + Math.floor(rng() * 28)},${52 + Math.floor(rng() * 22)},${0.4 + rng() * 0.35})`;
          actx.beginPath(); actx.ellipse(x + rng() * cw, y + rh - 4, 4 + rng() * 7, 3 + rng() * 5, 0, 0, Math.PI * 2); actx.fill();
        }
      }
      const rv = weathered ? 220 : slate ? 128 + Math.floor(rng() * 75) : 176 + Math.floor(rng() * 40);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`; rctx.fillRect(x, y, cw, rh);
    }
  }
  return { map: toTex(ac, true), bumpMap: toTex(bc, false), roughnessMap: toTex(rc, false) };
}

function bakeGround(kind: 'macadam' | 'gravel' | 'flagstone' | 'cobble' | 'lawn' | 'meadow' | 'soil' | 'overgrown' | 'bark'): PbrTextureSet {
  const S = kind === 'macadam' || kind === 'flagstone' || kind === 'meadow' ? 512 : 256;
  const rng = mulberry32(2000 + kind.length * 17 + kind.charCodeAt(0));
  const [ac, actx] = mkCanvas(S, S), [bc, bctx] = mkCanvas(S, S);
  bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, S, S);

  if (kind === 'macadam') {
    actx.fillStyle = '#8b8882'; actx.fillRect(0, 0, S, S);
    speckle(actx, S, rng, 12000, 0.22, 0.8, 2.2, true);
    speckle(actx, S, rng, 10000, 0.18, 0.7, 2.0, false);
    speckle(bctx, S, rng, 10000, 0.24, 0.8, 2.0, true);
  } else if (kind === 'gravel') {
    actx.fillStyle = '#cfc2a8'; actx.fillRect(0, 0, S, S);
    for (let i = 0; i < 4800; i++) {
      const t = 165 + Math.floor((rng() - 0.5) * 65);
      actx.fillStyle = `rgba(${t + 8},${t},${t - 18},0.65)`;
      drawTileableDisc(actx, S, rng() * S, rng() * S, 1 + rng() * 2);
    }
    speckle(bctx, S, rng, 3000, 0.25, 1, 2.5, true);
  } else if (kind === 'flagstone') {
    actx.fillStyle = '#868276'; actx.fillRect(0, 0, S, S);
    bctx.fillStyle = '#303030'; bctx.fillRect(0, 0, S, S);
    const rows = 8, rh = S / rows;
    for (let r = 0; r < rows; r++) {
      let x = -((r % 2) * 32);
      while (x < S) {
        const bw = 58 + Math.floor(rng() * 54), t = 212 + Math.floor((rng() - 0.5) * 28), w = Math.floor((rng() - 0.45) * 14);
        actx.fillStyle = `rgb(${t + w},${t + Math.floor(w * 0.5)},${t - 8})`;
        actx.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
        actx.fillStyle = 'rgba(255,252,242,0.22)'; actx.fillRect(x + 2, r * rh + 2, bw - 4, 3);
        bctx.fillStyle = '#c8c8c8'; bctx.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
        x += bw;
      }
    }
    speckle(actx, S, rng, 2000, 0.08, 0.7, 2.0, true);
  } else if (kind === 'cobble') {
    actx.fillStyle = '#736d62'; actx.fillRect(0, 0, S, S);
    bctx.fillStyle = '#202020'; bctx.fillRect(0, 0, S, S);
    for (let r = 0; r < S / 12; r++) {
      const off = (r % 2) * 8;
      for (let x = -16; x < S + 16; x += 16) {
        const t = 178 + Math.floor((rng() - 0.5) * 40), w = Math.floor((rng() - 0.4) * 16);
        actx.fillStyle = `rgb(${t + w},${t},${t - 6})`;
        actx.beginPath(); actx.roundRect(x + off + 1.5, r * 12 + 1.5, 13, 9, 3); actx.fill();
        bctx.fillStyle = '#dedede'; bctx.beginPath(); bctx.roundRect(x + off + 2, r * 12 + 2, 12, 8, 3); bctx.fill();
      }
    }
  } else if (kind === 'lawn') {
    // Classic crisp SimCity-4 striped garden lawn
    for (let i = 0; i < 8; i++) {
      actx.fillStyle = i % 2 === 0 ? '#87ac5e' : '#94b868';
      actx.fillRect((i * S) / 8, 0, S / 8, S);
    }
    speckle(actx, S, rng, 5000, 0.14, 1.2, 2.4, true);
    speckle(bctx, S, rng, 3500, 0.18, 1.0, 2.0, false);
  } else if (kind === 'meadow') {
    // Seamless wrapped meadow patches — zero tile grid seams!
    actx.fillStyle = '#a3ba76'; actx.fillRect(0, 0, S, S);
    for (let i = 0; i < 160; i++) {
      actx.fillStyle = rng() > 0.5 ? 'rgba(130,152,82,0.14)' : 'rgba(182,202,118,0.14)';
      drawTileableDisc(actx, S, rng() * S, rng() * S, 24 + rng() * 52, 24 + rng() * 52);
    }
    speckle(actx, S, rng, 6500, 0.13, 1.2, 2.6, true);
    for (let i = 0; i < 95; i++) {
      actx.fillStyle = rng() > 0.65 ? 'rgba(242,226,142,0.55)' : 'rgba(248,246,238,0.48)';
      drawTileableDisc(actx, S, rng() * S, rng() * S, 1.2 + rng() * 1.1);
    }
    speckle(bctx, S, rng, 4000, 0.14, 1, 2.5, true);
  } else if (kind === 'soil') {
    actx.fillStyle = '#9c7f5e'; actx.fillRect(0, 0, S, S);
    for (let i = 0; i < 3000; i++) {
      const t = Math.floor(105 + rng() * 76);
      actx.fillStyle = `rgba(${t + 26},${t + 8},${t - 16},0.48)`;
      drawTileableDisc(actx, S, rng() * S, rng() * S, 1 + rng() * 3.5);
    }
  } else if (kind === 'overgrown') {
    actx.fillStyle = '#8b915e'; actx.fillRect(0, 0, S, S);
    for (let i = 0; i < 160; i++) {
      const c = rng();
      actx.fillStyle = c < 0.35 ? 'rgba(148,132,78,0.4)' : c < 0.72 ? 'rgba(84,104,50,0.38)' : 'rgba(124,142,72,0.38)';
      drawTileableDisc(actx, S, rng() * S, rng() * S, 8 + rng() * 20);
    }
    speckle(actx, S, rng, 2000, 0.28, 1.8, 3.2, true);
  } else {
    actx.fillStyle = '#685544'; actx.fillRect(0, 0, S, S);
    for (let i = 0; i < 200; i++) {
      const x = rng() * S;
      actx.strokeStyle = rng() > 0.5 ? 'rgba(42,32,24,0.5)' : 'rgba(138,118,96,0.32)';
      actx.lineWidth = 1.5; actx.beginPath(); actx.moveTo(x, 0); actx.lineTo(x + (rng() - 0.5) * 6, S); actx.stroke();
      bctx.strokeStyle = rng() > 0.5 ? '#353535' : '#cbcbcb';
      bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, S); bctx.stroke();
    }
  }
  return { map: toTex(ac, true), bumpMap: toTex(bc, false) };
}

function bakeWindows() {
  const W = 128, H = 192;
  const [lc, lctx] = mkCanvas(W, H), [ec, ectx] = mkCanvas(W, H), [dc, dctx] = mkCanvas(W, H);
  const ig = lctx.createLinearGradient(0, 0, 0, H);
  ig.addColorStop(0, '#3e5972'); ig.addColorStop(1, '#263646');
  lctx.fillStyle = ig; lctx.fillRect(0, 0, W, H);
  lctx.fillStyle = 'rgba(210,234,255,0.28)';
  lctx.beginPath(); lctx.moveTo(10, 12); lctx.lineTo(66, 12); lctx.lineTo(28, 125); lctx.lineTo(10, 110); lctx.closePath(); lctx.fill();
  lctx.fillStyle = 'rgba(240,232,212,0.9)';
  lctx.beginPath(); lctx.moveTo(6, 6); lctx.lineTo(36, 6); lctx.quadraticCurveTo(22, H * 0.55, 28, H - 6); lctx.lineTo(6, H - 6); lctx.fill();
  lctx.beginPath(); lctx.moveTo(W - 6, 6); lctx.lineTo(W - 36, 6); lctx.quadraticCurveTo(W - 22, H * 0.55, W - 28, H - 6); lctx.lineTo(W - 6, H - 6); lctx.fill();

  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, W, H);
  const eg = ectx.createRadialGradient(W / 2, H * 0.55, 6, W / 2, H * 0.55, H * 0.56);
  eg.addColorStop(0, '#ffe092'); eg.addColorStop(0.55, '#f2ab4e'); eg.addColorStop(1, '#844818');
  ectx.fillStyle = eg; ectx.fillRect(10, 10, W - 20, H - 20);
  ectx.fillStyle = 'rgba(130,68,18,0.42)'; ectx.fillRect(8, 8, 22, H - 16); ectx.fillRect(W - 30, 8, 22, H - 16);

  dctx.fillStyle = '#262c32'; dctx.fillRect(0, 0, W, H);
  const frame = (ctx: CanvasRenderingContext2D, col: string) => {
    ctx.strokeStyle = col; ctx.lineWidth = 10; ctx.strokeRect(5, 5, W - 10, H - 10);
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(W / 2, 6); ctx.lineTo(W / 2, H - 6);
    ctx.moveTo(6, H * 0.34); ctx.lineTo(W - 6, H * 0.34); ctx.moveTo(6, H * 0.67); ctx.lineTo(W - 6, H * 0.67); ctx.stroke();
  };
  frame(lctx, '#f2ede3'); frame(dctx, '#736f66'); frame(ectx, '#000');

  const [bc, bctx] = mkCanvas(W, H); bctx.drawImage(dc, 0, 0);
  [{ y: 24, a: -0.14 }, { y: 74, a: 0.08 }, { y: 120, a: -0.05 }, { y: 158, a: 0.11 }].forEach((p, i) => {
    bctx.save(); bctx.translate(W / 2, p.y); bctx.rotate(p.a);
    bctx.fillStyle = i % 2 === 0 ? '#a4845c' : '#927450'; bctx.fillRect(-W * 0.56, -15, W * 1.12, 30);
    bctx.strokeStyle = '#4f3c26'; bctx.lineWidth = 2; bctx.strokeRect(-W * 0.56, -15, W * 1.12, 30);
    bctx.fillStyle = '#2a2422';
    for (const nx of [-W * 0.4, W * 0.4]) for (const ny of [-7, 7]) { bctx.beginPath(); bctx.arc(nx, ny, 2.2, 0, Math.PI * 2); bctx.fill(); }
    bctx.restore();
  });

  const [sc, sctx] = mkCanvas(W, H); sctx.fillStyle = '#fff'; sctx.fillRect(0, 0, W, H);
  sctx.strokeStyle = 'rgba(0,0,0,0.4)'; sctx.lineWidth = 4;
  sctx.strokeRect(2, 2, W / 2 - 4, H - 4); sctx.strokeRect(W / 2 + 2, 2, W / 2 - 4, H - 4);
  for (let y = 14; y < H - 14; y += 9) {
    sctx.fillStyle = 'rgba(0,0,0,0.22)';
    sctx.fillRect(10, y, W / 2 - 20, 4); sctx.fillRect(W / 2 + 10, y, W / 2 - 20, 4);
  }
  sctx.fillStyle = '#25292e'; sctx.fillRect(W / 2 - 2, 0, 4, H);
  return {
    lit: toTex(lc, true, THREE.ClampToEdgeWrapping), dark: toTex(dc, true, THREE.ClampToEdgeWrapping),
    emissive: toTex(ec, true, THREE.ClampToEdgeWrapping), boarded: toTex(bc, true, THREE.ClampToEdgeWrapping),
    shuttered: toTex(sc, true, THREE.ClampToEdgeWrapping),
  };
}

function bakeShopAndSigns() {
  const [sc, sctx] = mkCanvas(256, 192), [sec, sectx] = mkCanvas(256, 192);
  sctx.fillStyle = '#8b6844'; sctx.fillRect(16, 18, 224, 156);
  sectx.fillStyle = '#f5be60'; sectx.fillRect(16, 18, 224, 156);
  for (let sy = 62; sy < 164; sy += 34) {
    sctx.fillStyle = '#5c4128'; sctx.fillRect(20, sy, 216, 6);
    sectx.fillStyle = 'rgba(70,38,14,0.45)'; sectx.fillRect(20, sy, 216, 6);
    for (let sx = 32; sx < 220; sx += 26) {
      sctx.fillStyle = sx % 52 === 0 ? '#dca04c' : '#d2cab2';
      sctx.beginPath(); sctx.roundRect(sx, sy - 16, 16, 16, 4); sctx.fill();
    }
  }
  sctx.fillStyle = 'rgba(220,238,255,0.26)';
  sctx.beginPath(); sctx.moveTo(22, 22); sctx.lineTo(106, 22); sctx.lineTo(54, 170); sctx.lineTo(22, 170); sctx.fill();
  for (const [ctx, col] of [[sctx, '#2c5b48'], [sectx, '#000']] as const) {
    ctx.strokeStyle = col; ctx.lineWidth = 18; ctx.strokeRect(9, 9, 238, 174);
    ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(128, 16); ctx.lineTo(128, 176); ctx.moveTo(16, 56); ctx.lineTo(240, 56); ctx.stroke();
  }
  const [ac, actx] = mkCanvas(256, 128);
  for (let i = 0; i < 12; i++) { actx.fillStyle = i % 2 === 0 ? '#2c5b48' : '#f2ead6'; actx.fillRect((i * 256) / 12, 0, 256 / 12 + 0.5, 128); }
  const [sgc, sgctx] = mkCanvas(256, 128);
  sgctx.fillStyle = '#264d3e'; sgctx.fillRect(0, 0, 256, 128);
  sgctx.strokeStyle = '#d9be76'; sgctx.lineWidth = 6; sgctx.strokeRect(8, 8, 240, 112);
  sgctx.fillStyle = '#f4ebd4'; sgctx.font = 'bold 28px Georgia, serif'; sgctx.textAlign = 'center';
  sgctx.fillText('WREN & DAUGHTERS', 128, 56); sgctx.font = 'italic 21px Georgia, serif'; sgctx.fillStyle = '#e5cf8e'; sgctx.fillText('Provisions', 128, 90);
  const [nbc, nbctx] = mkCanvas(256, 160);
  nbctx.fillStyle = '#6c5a44'; nbctx.fillRect(0, 0, 256, 160); nbctx.fillStyle = '#927959'; nbctx.fillRect(10, 10, 236, 140);
  [[22, 22, 62, 52], [98, 26, 70, 88], [180, 24, 54, 48], [24, 86, 62, 50], [178, 82, 56, 54]].forEach(([x, y, w, h]) => {
    nbctx.fillStyle = '#f0e8d2'; nbctx.fillRect(x, y, w, h); nbctx.fillStyle = '#4c463d';
    for (let ly = y + 12; ly < y + h - 8; ly += 8) nbctx.fillRect(x + 8, ly, w - 16, 2);
    nbctx.fillStyle = '#9c3b2e'; nbctx.beginPath(); nbctx.arc(x + w / 2, y + 6, 2.5, 0, Math.PI * 2); nbctx.fill();
  });
  const [vnc, vnctx] = mkCanvas(96, 128);
  vnctx.fillStyle = '#e6dcc2'; vnctx.fillRect(0, 0, 96, 128);
  vnctx.strokeStyle = '#7c2e26'; vnctx.lineWidth = 6; vnctx.strokeRect(6, 6, 84, 116);
  vnctx.fillStyle = '#7c2e26'; vnctx.fillRect(14, 16, 68, 16);
  vnctx.fillStyle = '#3d362d'; for (let y = 44; y < 104; y += 11) vnctx.fillRect(14, y, 68 - (y % 22), 4);
  const [sdc, sdctx] = mkCanvas(256, 256);
  sdctx.fillStyle = '#ddd6c4'; sdctx.strokeStyle = '#5c5546'; sdctx.lineWidth = 10; sdctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const px = 128 + Math.cos(a) * 116, py = 128 + Math.sin(a) * 116;
    if (i === 0) sdctx.moveTo(px, py); else sdctx.lineTo(px, py);
  }
  sdctx.closePath(); sdctx.fill(); sdctx.stroke();
  sdctx.strokeStyle = '#9e762c'; sdctx.lineWidth = 12; sdctx.beginPath(); sdctx.arc(128, 128, 92, 0, Math.PI * 2); sdctx.stroke();
  sdctx.fillStyle = '#f5eedc'; sdctx.beginPath(); sdctx.arc(128, 128, 86, 0, Math.PI * 2); sdctx.fill();
  sdctx.strokeStyle = '#20364c'; sdctx.lineWidth = 4.5;
  for (let h = 0; h < 12; h++) {
    const a = -Math.PI + (h * Math.PI) / 11;
    sdctx.beginPath(); sdctx.moveTo(128, 128); sdctx.lineTo(128 + Math.cos(a) * 80, 128 - Math.sin(a) * 80); sdctx.stroke();
  }
  sdctx.fillStyle = '#c89834'; sdctx.beginPath(); sdctx.arc(128, 128, 26, 0, Math.PI * 2); sdctx.fill();
  return {
    shopfrontMap: toTex(sc, true, THREE.ClampToEdgeWrapping), shopfrontEmissive: toTex(sec, true, THREE.ClampToEdgeWrapping),
    awningStripe: toTex(ac, true, THREE.ClampToEdgeWrapping), shopSign: toTex(sgc, true, THREE.ClampToEdgeWrapping),
    noticeBoard: toTex(nbc, true, THREE.ClampToEdgeWrapping), vacantNotice: toTex(vnc, true, THREE.ClampToEdgeWrapping),
    sundial: toTex(sdc, true, THREE.ClampToEdgeWrapping),
  };
}

function bakeSprig(seed: number, palette: string[], shape: 'broad' | 'willow' | 'fruit' | 'hedge' | 'ivy' | 'flower'): THREE.CanvasTexture {
  const S = 256, rng = mulberry32(seed), [c, ctx] = mkCanvas(S, S);
  if (shape === 'willow') {
    for (let s = 0; s < 16; s++) {
      const sx = 24 + rng() * (S - 48);
      ctx.strokeStyle = '#73854c'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(sx, 8);
      ctx.quadraticCurveTo(sx + (rng() - 0.5) * 20, 128, sx + (rng() - 0.5) * 26, 244); ctx.stroke();
      for (let y = 14; y < 242; y += 10) {
        ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
        ctx.beginPath(); ctx.ellipse(sx + (rng() - 0.5) * 12, y, 4.5 + rng() * 3, 10 + rng() * 5, (rng() - 0.5) * 0.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    return toTex(c, true, THREE.ClampToEdgeWrapping);
  }
  const n = shape === 'hedge' ? 165 : shape === 'flower' ? 110 : 140;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, rad = Math.pow(rng(), 0.62) * (shape === 'ivy' ? 96 : 108);
    ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
    ctx.save(); ctx.translate(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad * (shape === 'hedge' ? 0.88 : 0.96));
    ctx.rotate(rng() * Math.PI * 2);
    ctx.beginPath(); ctx.ellipse(0, 0, 12 + rng() * 14, 7 + rng() * 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  if (shape === 'fruit') {
    for (let i = 0; i < 15; i++) {
      const a = rng() * Math.PI * 2, rad = rng() * 82;
      ctx.fillStyle = rng() > 0.35 ? '#cf3f2e' : '#e4aa38';
      ctx.beginPath(); ctx.arc(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad, 5.5 + rng() * 2.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (shape === 'flower') {
    const fCols = ['#d25258', '#e8b242', '#9b74c4', '#f2ece0', '#db7886'];
    for (let i = 0; i < 24; i++) {
      const a = rng() * Math.PI * 2, rad = rng() * 88;
      ctx.fillStyle = fCols[Math.floor(rng() * fCols.length)];
      ctx.beginPath(); ctx.arc(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad, 5 + rng() * 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  return toTex(c, true, THREE.ClampToEdgeWrapping);
}

function bakeSoftDisc(inner: string, outer: string): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(0.55, inner.replace(/[\d.]+\)$/, '0.34)')); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return toTex(c, true, THREE.ClampToEdgeWrapping);
}

function bakeWaterBump(): THREE.CanvasTexture {
  const S = 256, rng = mulberry32(3001), [c, ctx] = mkCanvas(S, S);
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(225,225,225,0.34)' : 'rgba(30,30,30,0.3)';
    ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(rng() * S, rng() * S, 14 + rng() * 34, 4 + rng() * 9, (rng() - 0.5) * 0.2, 0, Math.PI * 2); ctx.stroke();
  }
  return toTex(c, false);
}

export function createStudioTextures(): StudioTextures {
  const w = bakeWindows();
  const s = bakeShopAndSigns();
  return {
    limewash: bakeLimewash('normal'), limewashWeathered: bakeLimewash('weathered'), limewashFresh: bakeLimewash('fresh'),
    ashlar: bakeAshlar(), timber: bakeTimber(), brick: bakeBrick(),
    pantile: bakeRoof(false, false), pantileWeathered: bakeRoof(false, true),
    slate: bakeRoof(true, false), slateWeathered: bakeRoof(true, true),
    macadam: bakeGround('macadam'), gravel: bakeGround('gravel'), flagstone: bakeGround('flagstone'),
    cobble: bakeGround('cobble'), lawn: bakeGround('lawn'), meadow: bakeGround('meadow'),
    soil: bakeGround('soil'), overgrown: bakeGround('overgrown'), bark: bakeGround('bark'),
    windowLit: w.lit, windowDark: w.dark, windowEmissive: w.emissive, windowBoarded: w.boarded, windowShuttered: w.shuttered,
    ...s,
    foliageOak: bakeSprig(4001, ['#446e36', '#528040', '#62924c', '#375c2b', '#76a458'], 'broad'),
    foliageLime: bakeSprig(4002, ['#588a42', '#6a9e4e', '#7db05c', '#497535', '#92c26b'], 'broad'),
    foliageFruit: bakeSprig(4003, ['#54823e', '#66944b', '#7aa656', '#446d32', '#8db462'], 'fruit'),
    foliageWillow: bakeSprig(4004, ['#799c56', '#8cae65', '#a0be74', '#668746', '#b2cc84'], 'willow'),
    foliageHedge: bakeSprig(4005, ['#466f38', '#568244', '#669450', '#385c2d', '#76a25c'], 'hedge'),
    foliageIvy: bakeSprig(4006, ['#335629', '#426a33', '#507c3c', '#627c42', '#445a2c'], 'ivy'),
    foliageFlower: bakeSprig(4007, ['#456e35', '#558042', '#68924e', '#385c2b'], 'flower'),
    lampHalo: bakeSoftDisc('rgba(255,222,140,0.95)', 'rgba(255,176,72,0)'),
    aoDisc: bakeSoftDisc('rgba(16,22,18,0.46)', 'rgba(16,22,18,0)'),
    waterBump: bakeWaterBump(),
    smokePuff: bakeSoftDisc('rgba(232,230,226,0.45)', 'rgba(232,230,226,0)'),
  };
}
