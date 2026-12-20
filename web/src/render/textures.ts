import * as THREE from 'three';

/**
 * Procedural handcrafted canvas textures.
 * Zero external assets; creates warm tactile micro-detail (plaster, clay tiles,
 * stone masonry, wood grain, felt meadow, gravel road, geological strata, water).
 */

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface TextureLibrary {
  plaster: THREE.CanvasTexture;
  clayTiles: THREE.CanvasTexture;
  slateTiles: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  timber: THREE.CanvasTexture;
  walnut: THREE.CanvasTexture;
  strata: THREE.CanvasTexture;
  meadowFelt: THREE.CanvasTexture;
  gouachePaper: THREE.CanvasTexture;
  gravelRoad: THREE.CanvasTexture;
  waterRipples: THREE.CanvasTexture;
  dispose(): void;
}

export function createTextureLibrary(): TextureLibrary {
  // 1. Warm limewash plaster
  const plaster = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(11);
    ctx.fillStyle = '#efe7d8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 2 + rng() * 14;
      const v = rng() > 0.5 ? 255 : 196;
      ctx.fillStyle = `rgba(${v}, ${v - 8}, ${v - 22}, ${0.03 + rng() * 0.05})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine trowel grain
    for (let i = 0; i < 2400; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(130,115,96,0.06)' : 'rgba(255,252,244,0.08)';
      ctx.fillRect(x, y, 2, 1);
    }
  }, 1, 1);

  // 2. Hand-laid clay roof tiles
  const clayTiles = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(22);
    ctx.fillStyle = '#c46c47';
    ctx.fillRect(0, 0, w, h);
    const rows = 10;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset;
        const y = r * rh;
        const shade = Math.floor((rng() - 0.5) * 28);
        ctx.fillStyle = `rgb(${194 + shade}, ${106 + Math.floor(shade * 0.7)}, ${72 + Math.floor(shade * 0.5)})`;
        ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
        // Subtle shadow lip at bottom of tile
        ctx.fillStyle = 'rgba(58, 28, 18, 0.22)';
        ctx.fillRect(x, y + rh - 3, cw, 3);
        ctx.fillStyle = 'rgba(255, 224, 198, 0.14)';
        ctx.fillRect(x + 2, y + 1, cw - 4, 2);
      }
    }
  }, 2, 2);

  // 3. Weathered slate roof tiles (for workshops, mill, railway study)
  const slateTiles = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(33);
    ctx.fillStyle = '#5a636e';
    ctx.fillRect(0, 0, w, h);
    const rows = 12;
    const cols = 10;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset;
        const y = r * rh;
        const shade = Math.floor((rng() - 0.5) * 22);
        ctx.fillStyle = `rgb(${88 + shade}, ${96 + shade}, ${106 + shade})`;
        ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
        ctx.fillStyle = 'rgba(20, 25, 32, 0.28)';
        ctx.fillRect(x, y + rh - 2, cw, 2);
      }
    }
  }, 2, 2);

  // 4. Warm valley limestone masonry
  const stone = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(44);
    ctx.fillStyle = '#b4ab9c';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rng() * 18;
      while (x < w) {
        const bw = 28 + rng() * 26;
        const shade = Math.floor((rng() - 0.5) * 26);
        ctx.fillStyle = `rgb(${168 + shade}, ${160 + shade}, ${146 + Math.floor(shade * 0.9)})`;
        ctx.fillRect(x + 1.5, r * rh + 1.5, bw - 3, rh - 3);
        ctx.fillStyle = 'rgba(65, 58, 48, 0.16)';
        ctx.fillRect(x + 1.5, (r + 1) * rh - 3, bw - 3, 2);
        x += bw;
      }
    }
  }, 2, 2);

  // 5. Warm oak timber planks
  const timber = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(55);
    ctx.fillStyle = '#8b6240';
    ctx.fillRect(0, 0, w, h);
    const planks = 8;
    const ph = h / planks;
    for (let p = 0; p < planks; p++) {
      const shade = Math.floor((rng() - 0.5) * 20);
      ctx.fillStyle = `rgb(${136 + shade}, ${96 + Math.floor(shade * 0.7)}, ${64 + Math.floor(shade * 0.5)})`;
      ctx.fillRect(0, p * ph, w, ph - 1.5);
      // Wood grain streaks
      for (let g = 0; g < 18; g++) {
        const gy = p * ph + rng() * ph;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(54, 34, 18, 0.12)' : 'rgba(218, 178, 134, 0.08)';
        ctx.fillRect(0, gy, w, 1.5);
      }
    }
  }, 1, 1);

  // 6. Rich walnut plinth wood grain
  const walnut = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(66);
    ctx.fillStyle = '#473022';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const y = rng() * h;
      const thickness = 1 + rng() * 3.5;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(32, 18, 10, 0.24)' : 'rgba(116, 80, 52, 0.15)';
      ctx.fillRect(0, y, w, thickness);
    }
  }, 3, 1);

  // 7. Geological strata cut-edge (soil -> ochre clay -> limestone bedrock)
  const strata = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(77);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#6a5239');
    grad.addColorStop(0.16, '#876847');
    grad.addColorStop(0.42, '#a4835f');
    grad.addColorStop(0.68, '#8d8072');
    grad.addColorStop(1.0, '#675e56');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const y = rng() * h;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(42,32,22,0.14)' : 'rgba(220,204,180,0.1)';
      ctx.fillRect(0, y, w, 1 + rng() * 3);
    }
    for (let i = 0; i < 600; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(30,24,18,0.12)' : 'rgba(235,220,196,0.1)';
      ctx.fillRect(x, y, 2 + rng() * 3, 2);
    }
  }, 4, 1);

  // 8. Flocked felt meadow subtle grain
  const meadowFelt = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(88);
    ctx.fillStyle = '#e7eadf';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4500; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const dark = rng() > 0.5;
      ctx.fillStyle = dark ? 'rgba(72, 92, 54, 0.08)' : 'rgba(255, 252, 232, 0.09)';
      ctx.fillRect(x, y, 2, 2);
    }
  }, 12, 12);

  // 9. Gouache watercolor paper grain (Treatment B)
  const gouachePaper = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(99);
    ctx.fillStyle = '#f6f2e8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const rw = 8 + rng() * 24;
      const rh = 4 + rng() * 14;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,238,0.09)' : 'rgba(175,165,148,0.06)';
      ctx.fillRect(x, y, rw, rh);
    }
  }, 8, 8);

  // 10. Packed gravel / country road texture
  const gravelRoad = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(110);
    ctx.fillStyle = '#c8b89b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const sz = 1 + rng() * 2.5;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(112, 96, 74, 0.16)' : 'rgba(248, 240, 224, 0.18)';
      ctx.fillRect(x, y, sz, sz);
    }
  }, 1, 1);

  // 11. Subtle water ripples bump/pattern
  const waterRipples = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = seededRandom(121);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const len = 18 + rng() * 44;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(235,235,235,0.28)' : 'rgba(40,40,40,0.22)';
      ctx.lineWidth = 1.5 + rng() * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y + (rng() - 0.5) * 6, x + len, y);
      ctx.stroke();
    }
  }, 3, 10, false);

  return {
    plaster,
    clayTiles,
    slateTiles,
    stone,
    timber,
    walnut,
    strata,
    meadowFelt,
    gouachePaper,
    gravelRoad,
    waterRipples,
    dispose() {
      plaster.dispose();
      clayTiles.dispose();
      slateTiles.dispose();
      stone.dispose();
      timber.dispose();
      walnut.dispose();
      strata.dispose();
      meadowFelt.dispose();
      gouachePaper.dispose();
      gravelRoad.dispose();
      waterRipples.dispose();
    },
  };
}
