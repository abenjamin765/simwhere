/**
 * Crisp pixel-art sprites for vegetation (tapered branching trunks + connected layered crowns!),
 * lush rounded continuous hedges, picket fences, lamps, benches, notice board, lifecycle props,
 * animated waterwheel, smoke wisps, 8 named inhabitants (P01..P08), and handcart (V01).
 */
import { BoundaryKind, FIXTURE, PersonDef, TreeItem } from '../../fixture/fixture';
import { YawStep, ZoomPreset, bayer4, clamp, hash2, isoDepth, isoRel } from './iso';
import { Mat, Nrm, PAL, RGBA, Ramp5, darkenColor, makeHueRamp } from './palette';
import { PixelSurface, SpriteBox } from './pixelbuf';

function drawCanopyLobe(
  surf: PixelSurface, cx: number, cy: number, rx: number, ry: number,
  ramp: Ramp5, depth: number, seed: number, accents?: 'blossom' | 'apple' | 'willow_fronds'
): void {
  surf.fillEllipse(cx, cy, rx, ry, (px, py, nx, ny) => {
    const dist = Math.hypot(nx, ny);
    const jitter = (hash2(px, py, seed) - 0.5) * 0.28;
    if (dist > 0.88 + jitter * 0.72) return null;
    const v = clamp(-nx * 0.36 - ny * 0.58 + 0.54 + jitter * 0.35 + (bayer4(px, py) - 0.5) * 0.14, 0, 0.99);
    let c: RGBA = v > 0.78 ? ramp[4] : v > 0.56 ? ramp[3] : v > 0.34 ? ramp[2] : v > 0.16 ? ramp[1] : ramp[0];
    if (accents === 'apple' && hash2(px, py, seed + 17) > 0.962 && v > 0.35) c = PAL.apple;
    else if (accents === 'blossom' && hash2(px, py, seed + 19) > 0.92 && v > 0.45) c = PAL.blossom;
    const nrm = ny < -0.35 ? Nrm.LeafTop : nx > 0.15 ? (ny > 0 ? Nrm.LeafSE : Nrm.LeafNE) : ny > 0 ? Nrm.LeafSW : Nrm.LeafNW;
    return { c, mat: Mat.Foliage, nrm, d: depth + Math.round((1 - dist) * 4) };
  }, 0, true);

  if (accents === 'willow_fronds') {
    const strands = Math.max(6, Math.floor(rx * 1.25));
    for (let i = 0; i < strands; i++) {
      const fx = Math.round(cx - rx * 0.88 + (i / (strands - 1)) * rx * 1.76);
      const len = Math.round(ry * (0.85 + hash2(i, seed, 3) * 1.2));
      const fy0 = Math.round(cy + ry * 0.12);
      for (let t = 0; t < len; t++) {
        if (hash2(fx, fy0 + t, seed) < 0.12) continue;
        const c = t > len * 0.65 ? ramp[1] : t < len * 0.25 ? ramp[3] : ramp[2];
        surf.setPx(fx, fy0 + t, c, Mat.Foliage, Nrm.LeafSE, depth + 2);
      }
    }
  }
}

export function buildTreeSprite(tree: TreeItem, zp: ZoomPreset): SpriteBox {
  const s = zp.s, vScale = zp.vScale;
  const rPx = Math.max(3, tree.crownRadius * s * 0.98);
  const hPx = Math.max(6, tree.height * vScale * 0.86);
  const pad = Math.ceil(rPx * 1.25 + 8);
  const w = pad * 2, h = Math.ceil(hPx + rPx * 1.25 + 12);
  const ax = pad, ay = h - 5;
  const surf = new PixelSurface(w, h);
  const ramp: Ramp5 = (tree.kind === 'oak' ? PAL.oak : tree.kind === 'willow' ? PAL.willow : tree.kind === 'street_lime' ? PAL.lime : PAL.fruit) as unknown as Ramp5;

  if (tree.kind === 'sapling') {
    const th = Math.max(5, Math.round(hPx * 0.72));
    surf.drawLine(ax, ay, ax, ay - th, PAL.bark[2], Mat.Timber, Nrm.SouthWall, 0);
    surf.drawLine(ax + 2, ay, ax + 1, ay - Math.round(th * 0.78), PAL.timber[3], Mat.Timber, Nrm.EastWall, 1);
    drawCanopyLobe(surf, ax, ay - th - 1, Math.max(3, rPx * 0.9), Math.max(3, rPx * 0.8), PAL.lime as unknown as Ramp5, 2, tree.seed);
    surf.applySelOut(0.26);
    return { surface: surf, anchorX: ax, anchorY: ay };
  }

  // Tapered organic trunk splitting into branching forks tucked cleanly INSIDE the canopy!
  const cy = ay - Math.round(hPx * 0.56);
  const baseW = Math.max(1.5, rPx * 0.14);
  const forkY = Math.round(cy + rPx * 0.36);
  const trunkEndY = Math.round(cy + rPx * 0.02);
  for (let y = trunkEndY; y <= ay; y++) {
    const t = (y - trunkEndY) / Math.max(1, ay - trunkEndY); // 0 top, 1 base
    const halfW = Math.max(1, Math.round(baseW * (0.48 + t * 0.65) + (t > 0.86 ? 1 : 0)));
    const sway = Math.round(Math.sin(t * 3.1 + tree.seed) * 0.8);
    for (let dx = -halfW; dx <= halfW; dx++) {
      const c = dx === halfW ? PAL.bark[0] : dx >= 0 ? PAL.bark[1] : PAL.bark[2];
      surf.setPx(ax + sway + dx, y, c, Mat.Timber, dx > 0 ? Nrm.EastWall : Nrm.SouthWall, 0);
    }
  }
  // Forking angled boughs leading right up behind the foliage lobes (zero gap!)
  const branchSpread = Math.round(rPx * 0.42);
  surf.drawLine(ax - 1, forkY, ax - branchSpread, cy - Math.round(rPx * 0.05), PAL.bark[1], Mat.Timber, Nrm.SouthWall, 0);
  surf.drawLine(ax, forkY, ax + branchSpread, cy - Math.round(rPx * 0.08), PAL.bark[0], Mat.Timber, Nrm.EastWall, 0);

  const accent = tree.kind === 'willow' ? 'willow_fronds' : (tree.kind === 'fruit' || tree.kind === 'orchard') ? (hash2(tree.seed, 1, 9) > 0.45 ? 'apple' : 'blossom') : undefined;
  // Dense lower skirt lobes guarantee seamless trunk-to-crown junction!
  drawCanopyLobe(surf, ax, cy + rPx * 0.24, rPx * 0.72, rPx * 0.50, ramp, 1, tree.seed + 3, accent);
  drawCanopyLobe(surf, ax - rPx * 0.44, cy + rPx * 0.14, rPx * 0.62, rPx * 0.48, ramp, 2, tree.seed + 1, accent);
  drawCanopyLobe(surf, ax + rPx * 0.44, cy + rPx * 0.16, rPx * 0.60, rPx * 0.46, ramp, 2, tree.seed + 2, accent);
  const lobes = tree.kind === 'oak' ? 6 : 4;
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + hash2(tree.seed, i, 4);
    drawCanopyLobe(surf, ax + Math.cos(a) * rPx * 0.36, cy + Math.sin(a) * rPx * 0.24 - rPx * 0.16,
      rPx * (0.48 + hash2(i, tree.seed, 7) * 0.2), rPx * (0.38 + hash2(i, tree.seed, 8) * 0.16), ramp, 4 + i, tree.seed + 10 + i, i === 0 ? accent : undefined);
  }
  drawCanopyLobe(surf, ax - rPx * 0.08, cy - rPx * 0.36, rPx * 0.56, rPx * 0.42, ramp, 12, tree.seed + 99, accent);
  surf.applySelOut(0.26);
  return { surface: surf, anchorX: ax, anchorY: ay };
}

export function drawBoundarySegment(
  surf: PixelSurface, ax: number, az: number, bx: number, bz: number, kind: BoundaryKind,
  ox: number, oy: number, zp: ZoomPreset, yaw: YawStep, seed: number, overgrown = false, isTemp = false, gateBlueAccent = false
): void {
  if (kind === 'open') return;
  const s = zp.s, vScale = zp.vScale, valleyY = FIXTURE.terrain.valleyElevation;
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 0.2) return;
  const heightM = isTemp ? 1.05 : kind === 'hedge' ? (overgrown ? 1.75 : 1.32) : kind === 'stone_wall' ? 1.05 : 1.05;
  const hPx = Math.max(4, Math.round(heightM * vScale));
  const steps = Math.max(2, Math.ceil(len * (s >= 8 ? 2.4 : 1.6)));

  let prevX = 0, prevY = 0, prevD = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, wx = ax + (bx - ax) * t, wz = az + (bz - az) * t;
    const [rx, ry] = isoRel(wx, valleyY, wz, s, vScale, yaw);
    const px = Math.round(ox + rx), py = Math.round(oy + ry);
    const d = Math.round(isoDepth(wx, wz, yaw) * 24) - 20;

    if (kind === 'hedge' && !isTemp) {
      // Lush overlapping rounded leafy pixel tufts — zero comb striping!
      const radX = s >= 8 ? 3.2 : 2.1, radY = hPx * 0.56 + (overgrown ? 1.2 : 0);
      const cy = py - Math.round(hPx * 0.45 + (hash2(i, seed, 4) - 0.5) * 1.4);
      surf.fillEllipse(px, cy, radX, radY, (x, y, nx, ny) => {
        if (Math.hypot(nx, ny) > 0.92 + (hash2(x, y, seed) - 0.5) * 0.24) return null;
        const v = -ny * 0.55 - nx * 0.22 + 0.5 + (hash2(x, y, seed + 3) - 0.5) * 0.28;
        const c = v > 0.72 ? PAL.hedge[3] : v > 0.44 ? PAL.hedge[2] : v > 0.2 ? PAL.hedge[1] : PAL.hedge[0];
        return { c, mat: Mat.Foliage, nrm: ny < -0.25 ? Nrm.LeafTop : Nrm.SouthWall, d: d + (y < cy ? 1 : 0) };
      }, 0, true);
    } else if (kind === 'stone_wall' && !isTemp) {
      if (i > 0) {
        for (let dy = 0; dy <= hPx; dy++) {
          const isCap = dy === hPx;
          surf.drawLine(prevX, prevY - dy, px, py - dy, isCap ? PAL.stone[4] : (dy & 1) === 0 ? PAL.stone[3] : PAL.stone[2], Mat.Stone, isCap ? Nrm.Up : Nrm.SouthWall, Math.min(prevD, d));
        }
      }
    } else if (isTemp) {
      if (i % Math.max(4, Math.round(steps / 4)) === 0) {
        surf.drawLine(px, py, px, py - hPx, PAL.timber[2], Mat.Timber, Nrm.SouthWall, d);
        surf.setPx(px, py - hPx + 2, PAL.terracottaPot[2], Mat.Plaster, Nrm.Unlit, d + 1);
      }
      if (i > 0) {
        surf.drawLine(prevX, prevY - Math.round(hPx * 0.72), px, py - Math.round(hPx * 0.72), PAL.terracottaPot[2], Mat.Plaster, Nrm.Up, d);
        surf.drawLine(prevX, prevY - Math.round(hPx * 0.36), px, py - Math.round(hPx * 0.36), PAL.timber[3], Mat.Timber, Nrm.Up, d);
      }
    } else if (kind === 'picket') {
      const sag = overgrown ? Math.round((hash2(i, seed, 8) - 0.3) * 2.0) : 0;
      const isEndPost = (i === 0 || i === steps) && gateBlueAccent;
      const top = py - hPx + sag - (isEndPost ? 2 : 0);
      if (i > 0) {
        const rail = overgrown ? PAL.picket[0] : PAL.picket[2];
        surf.drawLine(prevX, prevY - Math.round(hPx * 0.68), px, py - Math.round(hPx * 0.68) + sag, rail, Mat.Timber, Nrm.SouthWall, d - 1);
        surf.drawLine(prevX, prevY - Math.round(hPx * 0.28), px, py - Math.round(hPx * 0.28) + sag, rail, Mat.Timber, Nrm.SouthWall, d - 1);
      }
      if (isEndPost) surf.drawLine(px, py, px, top, makeHueRamp('#2d608e')[2], Mat.Timber, Nrm.SouthWall, d + 1);
      else if (i % 1 === 0) surf.drawLine(px, py, px, top, overgrown ? PAL.picket[1] : PAL.picket[3], Mat.Timber, Nrm.SouthWall, d);
    } else {
      if (i % Math.max(4, Math.round(steps / 5)) === 0) surf.drawLine(px, py, px, py - hPx, PAL.timber[1], Mat.Timber, Nrm.SouthWall, d);
      if (i > 0) {
        surf.drawLine(prevX, prevY - Math.round(hPx * 0.75), px, py - Math.round(hPx * 0.75), PAL.timber[2], Mat.Timber, Nrm.Up, d);
        surf.drawLine(prevX, prevY - Math.round(hPx * 0.38), px, py - Math.round(hPx * 0.38), PAL.timber[2], Mat.Timber, Nrm.Up, d);
      }
    }
    prevX = px; prevY = py; prevD = d;
  }
}

export function buildLampSprite(zp: ZoomPreset): SpriteBox {
  const hPx = Math.max(12, Math.round(3.7 * zp.vScale)), ax = 6, ay = hPx + 7;
  const surf = new PixelSurface(13, hPx + 10);
  surf.drawLine(ax, ay, ax, ay - hPx, PAL.lampIron[1], Mat.Metal, Nrm.SouthWall, 0);
  surf.setPx(ax - 1, ay, PAL.lampIron[0], Mat.Metal, Nrm.SouthWall, 0);
  surf.setPx(ax + 1, ay, PAL.lampIron[0], Mat.Metal, Nrm.EastWall, 0);
  const ly = ay - hPx - 1;
  surf.setPx(ax, ly - 2, PAL.lampIron[0], Mat.Metal, Nrm.Up, 2);
  for (const dx of [-1, 0, 1]) {
    surf.setPx(ax + dx, ly - 1, PAL.lampIron[1], Mat.Metal, Nrm.Up, 2);
    surf.setPx(ax + dx, ly, dx === 0 ? PAL.litCore : PAL.lampGlow, Mat.LampGlow, Nrm.Unlit, dx === 0 ? 4 : 3);
  }
  surf.setPx(ax, ly + 1, PAL.lampIron[0], Mat.Metal, Nrm.Up, 2);
  return { surface: surf, anchorX: ax, anchorY: ay };
}

export function buildBenchSprite(zp: ZoomPreset): SpriteBox {
  const s = zp.s, w = Math.max(12, Math.round(s * 2.2)), h = Math.max(10, Math.round(s * 1.4));
  const ax = w >> 1, ay = h - 2, bw = Math.max(4, Math.floor(s * 0.72)), surf = new PixelSurface(w, h);
  surf.drawLine(ax - bw, ay - 3, ax + bw, ay - 3 + Math.round(bw * 0.35), PAL.timber[3], Mat.Timber, Nrm.Up, 1);
  surf.drawLine(ax - bw, ay - 5, ax + bw, ay - 5 + Math.round(bw * 0.35), PAL.timber[2], Mat.Timber, Nrm.SouthWall, 2);
  surf.drawLine(ax - bw + 1, ay - 1, ax - bw + 1, ay - 5, PAL.lampIron[0], Mat.Metal, Nrm.SouthWall, 0);
  surf.drawLine(ax + bw - 1, ay, ax + bw - 1, ay - 4, PAL.lampIron[0], Mat.Metal, Nrm.EastWall, 0);
  return { surface: surf, anchorX: ax, anchorY: ay };
}

export function buildNoticeBoardSprite(zp: ZoomPreset): SpriteBox {
  const v = zp.vScale, w = Math.max(14, Math.round(v * 1.8)), h = Math.max(18, Math.round(v * 2.6));
  const ax = w >> 1, ay = h - 2, ph = Math.round(v * 2.1), surf = new PixelSurface(w, h);
  surf.drawLine(ax - 3, ay, ax - 3, ay - ph, PAL.timber[1], Mat.Timber, Nrm.SouthWall, 0);
  surf.drawLine(ax + 3, ay, ax + 3, ay - ph, PAL.timber[1], Mat.Timber, Nrm.SouthWall, 0);
  for (let y = ay - ph + 2; y <= ay - Math.round(ph * 0.45); y++) {
    for (let x = ax - 4; x <= ax + 4; x++) {
      const paper = (x >= ax - 3 && x <= ax - 1 && y >= ay - ph + 4 && y <= ay - ph + 8) || (x >= ax + 1 && x <= ax + 3 && y >= ay - ph + 5 && y <= ay - ph + 9);
      surf.setPx(x, y, paper ? PAL.noticePaper[2] : PAL.timber[2], paper ? Mat.Plaster : Mat.Timber, Nrm.SouthWall, 2);
    }
  }
  surf.drawLine(ax - 5, ay - ph + 2, ax + 5, ay - ph + 2, PAL.timber[0], Mat.Roof, Nrm.Up, 3);
  surf.drawLine(ax - 4, ay - ph + 1, ax + 4, ay - ph + 1, PAL.timber[3], Mat.Roof, Nrm.Up, 3);
  return { surface: surf, anchorX: ax, anchorY: ay };
}

export function buildConstructionPropsSprite(zp: ZoomPreset): SpriteBox {
  const s = zp.s, w = Math.max(36, Math.round(s * 6.4)), h = Math.max(22, Math.round(s * 3.4));
  const ax = w >> 1, ay = h - 4, surf = new PixelSurface(w, h);
  // Subtle contact shadows
  surf.fillEllipse(ax - s * 1.1, ay + 1, s * 1.5, s * 0.72, () => ({ c: PAL.bareSoil[0], mat: Mat.Terrain, nrm: Nrm.Up, d: 1 }));
  // Excavated ochre soil mound
  surf.fillEllipse(ax - s * 1.1, ay - 2, s * 1.45, s * 0.92, (px, py, nx, ny) => ({
    c: PAL.bareSoil[clamp((ny < -0.28 ? 3 : ny < 0.18 ? 2 : nx > 0.25 ? 0 : 1) + (hash2(px, py, 91) > 0.74 ? -1 : 0), 0, 3)],
    mat: Mat.Terrain, nrm: ny < -0.1 ? Nrm.LeafTop : Nrm.SouthWall, d: 2,
  }));
  // Stacked lumber pallet & plank bundles beside soil mound
  const px0 = ax + Math.round(s * 0.55), py0 = ay;
  const pw = Math.round(s * 1.9);
  for (let x = px0; x <= px0 + pw; x += Math.max(3, Math.round(s * 0.5))) {
    surf.drawLine(x, py0, x, py0 - 2, PAL.timber[0], Mat.Timber, Nrm.SouthWall, 2);
  }
  for (let y = py0 - Math.max(6, Math.round(s * 0.95)); y <= py0 - 2; y++) {
    for (let x = px0; x <= px0 + pw; x++) {
      const c = (y & 1) === 0 ? (x === px0 + pw ? PAL.timber[2] : PAL.timber[4]) : PAL.timber[2];
      surf.setPx(x, y, c, Mat.Timber, Nrm.SouthWall, 3);
    }
  }
  surf.applySelOut(0.28);
  return { surface: surf, anchorX: ax, anchorY: ay };
}

export function buildSignaturePropSprite(kind: 'beehives' | 'firewood' | 'dovecote', zp: ZoomPreset): SpriteBox {
  const h = Math.round(zp.vScale * 3.8 + 8), ax = 12, ay = h - 3, surf = new PixelSurface(24, h);
  if (kind === 'beehives') {
    for (const dx of [-5, 3]) {
      for (let y = ay - 7; y <= ay; y++) for (let x = ax + dx - 2; x <= ax + dx + 2; x++) surf.setPx(x, y, y <= ay - 6 ? PAL.flourSack[0] : PAL.flourSack[2], Mat.Timber, Nrm.SouthWall, 2);
      surf.setPx(ax + dx, ay - 2, PAL.outlineDark, Mat.Timber, Nrm.SouthWall, 3);
    }
  } else if (kind === 'firewood') {
    for (let y = ay - 6; y <= ay; y++) for (let x = ax - 7; x <= ax + 7; x++) surf.setPx(x, y, (x + y) % 2 === 0 ? PAL.timber[3] : PAL.timber[1], Mat.Timber, Nrm.SouthWall, 2);
  } else {
    surf.drawLine(ax, ay, ax, ay - Math.round(zp.vScale * 2.4), PAL.timber[1], Mat.Timber, Nrm.SouthWall, 0);
    const by = ay - Math.round(zp.vScale * 2.5);
    for (let y = by - 6; y <= by; y++) for (let x = ax - 4; x <= ax + 4; x++) surf.setPx(x, y, y < by - 4 ? PAL.stone[1] : PAL.picket[3], Mat.Plaster, Nrm.SouthWall, 2);
    surf.setPx(ax - 1, by - 2, PAL.outlineDark, Mat.Timber, Nrm.SouthWall, 3);
    surf.setPx(ax + 1, by - 2, PAL.outlineDark, Mat.Timber, Nrm.SouthWall, 3);
  }
  return { surface: surf, anchorX: ax, anchorY: ay };
}

export function drawAnimatedWaterwheel(surf: PixelSurface, ox: number, oy: number, zp: ZoomPreset, yaw: YawStep, angle: number): void {
  const wheelR = FIXTURE.families.mill.waterwheel!.diameter * 0.5, d = Math.round(isoDepth(115.2, 32, yaw) * 24) + 32;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + angle, wy = Math.sin(a) * wheelR, wz = Math.cos(a) * wheelR;
    const [rx, ry] = isoRel(0.75, wy, wz, zp.s, zp.vScale, yaw);
    const [rx2, ry2] = isoRel(1.15, wy, wz, zp.s, zp.vScale, yaw);
    surf.drawLine(ox + rx, oy + ry, ox + rx2, oy + ry2, wy < 0.25 ? PAL.water[5] : PAL.timber[4], wy < 0.25 ? Mat.Water : Mat.Timber, Nrm.EastWall, d);
    surf.setPx(Math.round(ox + rx), Math.round(oy + ry) + 1, PAL.timber[0], Mat.Timber, Nrm.EastWall, d);
    if (i % 4 === 0) {
      const [bx, by] = isoRel(1.25, Math.sin(a) * (wheelR + 0.35), Math.cos(a) * (wheelR + 0.35), zp.s, zp.vScale, yaw);
      surf.drawLine(ox + rx2, oy + ry2, ox + bx, oy + by, wy < 0.2 ? PAL.water[5] : PAL.timber[3], wy < 0.2 ? Mat.Water : Mat.Timber, Nrm.EastWall, d + 2);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + angle;
    const [rx, ry] = isoRel(0.9, Math.sin(a) * wheelR, Math.cos(a) * wheelR, zp.s, zp.vScale, yaw);
    surf.drawLine(ox, oy, ox + rx, oy + ry, PAL.timber[2], Mat.Timber, Nrm.EastWall, d + 1);
  }
  surf.fillEllipse(ox, oy, Math.max(2.0, zp.s * 0.32), Math.max(2.0, zp.s * 0.32), () => ({ c: PAL.lampIron[1], mat: Mat.Metal, nrm: Nrm.EastWall, d: d + 4 }));
}

export function drawPersonPixel(surf: PixelSurface, p: PersonDef, ox: number, oy: number, zp: ZoomPreset, bobPhase: number): void {
  const hPx = Math.max(8, Math.round(FIXTURE.scale.personHeight * zp.vScale));
  const coat = makeHueRamp(p.garment), hair = PAL.hair[p.id.charCodeAt(2) % PAL.hair.length], skin = PAL.skin[(p.id.charCodeAt(2) + 1) % PAL.skin.length];
  const moving = p.activity === 'walk' || p.activity === 'play_loop';
  const stride = moving ? Math.sin(bobPhase * 6.5) : 0, bob = moving ? Math.round(Math.abs(stride) * 1.4) : 0;
  const ax = Math.round(ox), ay = Math.round(oy);
  for (const dx of [-1, 0, 1, 2]) surf.darkenShadowPx(ax + dx, ay, dx === 0 ? 0.42 : 0.3);
  const legH = Math.max(3, Math.round(hPx * 0.34)), torsoH = Math.max(4, Math.round(hPx * 0.38)), headH = Math.max(2, Math.round(hPx * 0.22));
  const sp = Math.round(stride * (zp.vScale >= 10 ? 1.8 : 1.0));
  for (let y = 0; y < legH; y++) {
    surf.setPx(ax - (sp > 0 ? 1 : 0), ay - y, PAL.outlineDark, Mat.Plaster, Nrm.SouthWall, 31000, 0, false);
    surf.setPx(ax + (sp < 0 ? 1 : 1), ay - y, PAL.outlineDark, Mat.Plaster, Nrm.EastWall, 31000, 0, false);
  }
  const tBase = ay - legH - bob, wHalf = zp.vScale >= 10 ? 2 : 1;
  for (let y = 0; y < torsoH; y++) for (let dx = -wHalf; dx <= wHalf; dx++) surf.setPx(ax + dx, tBase - y, dx === wHalf ? coat[1] : dx === -wHalf ? coat[3] : coat[2], Mat.Plaster, dx > 0 ? Nrm.EastWall : Nrm.SouthWall, 31001, 0, false);
  if (p.activity === 'chat' && Math.sin(bobPhase * 2.4) > 0.2) surf.setPx(ax + (p.facing === 'west' ? -wHalf - 1 : wHalf + 1), tBase - torsoH + 2, skin, Mat.Plaster, Nrm.SouthWall, 31002, 0, false);
  const hBase = tBase - torsoH;
  for (let y = 0; y < headH; y++) for (let dx = -1; dx <= 1; dx++) surf.setPx(ax + dx, hBase - y, y >= headH - 1 || (y === headH - 2 && dx === 1) ? hair : skin, Mat.Plaster, Nrm.LeafTop, 31002, 0, false);
}

export function drawHandcartPixel(surf: PixelSurface, ox: number, oy: number, zp: ZoomPreset, yaw: YawStep, wheelPhase: number): void {
  const s = zp.s, vScale = zp.vScale, ax = Math.round(ox), ay = Math.round(oy);
  for (let dx = -Math.round(s * 1.1); dx <= Math.round(s * 1.1); dx++) { surf.darkenShadowPx(ax + dx, ay + 1, 0.34); surf.darkenShadowPx(ax + dx, ay, 0.3); }
  const cart = makeHueRamp(FIXTURE.vehicles[0].color);
  const [hx, hy] = isoRel(1.25, 0, 0, s, vScale, yaw), [wx, wy] = isoRel(0, 0, 0.55, s, vScale, yaw);
  surf.fillQuadUV({ x: ax - hx - wx, y: ay - hy - wy - 4 }, { x: ax + hx - wx, y: ay + hy - wy - 4 },
    { x: ax + hx + wx, y: ay + hy + wy - 4 }, { x: ax - hx + wx, y: ay - hy + wy - 4 },
    30500, 30500, 30500, 30500, (_px, _py, u, v) => ({
      c: u > 0.14 && u < 0.86 && v > 0.14 && v < 0.86 ? PAL.flourSack[Math.floor((u + v) * 2) % 3] : cart[2], mat: Mat.Timber, nrm: Nrm.Up,
    }), 0, false);
  for (const i of [-1, 1]) surf.fillEllipse(ax + i * s * 0.42, ay - Math.round(vScale * 0.82), Math.max(2, s * 0.48), Math.max(2, vScale * 0.36), (_px, _py, _nx, ny) => ({ c: ny < 0 ? PAL.flourSack[2] : PAL.flourSack[1], mat: Mat.Plaster, nrm: Nrm.LeafTop, d: 30502 }), 0, false);
  const wr = Math.max(2.5, s * 0.46);
  surf.fillEllipse(ax, ay - Math.round(wr * 0.55) + 2, wr, wr * 0.9, (_px, _py, nx, ny) => {
    const d = Math.hypot(nx, ny);
    if (d < 0.72 && Math.abs(Math.sin(Math.atan2(ny, nx) * 3 + wheelPhase)) >= 0.25) return null;
    return { c: d > 0.8 ? PAL.timber[0] : PAL.timber[2], mat: Mat.Timber, nrm: Nrm.SouthWall, d: 30504 };
  }, 0, false);
  surf.drawLine(ax + hx, ay + hy - 4, ax + hx * 1.45, ay + hy * 1.45 - 2, cart[1], Mat.Timber, Nrm.Up, 30501);
}

export function drawSmokePuff(surf: PixelSurface, ox: number, oy: number, elapsed: number, seed: number, zp: ZoomPreset): void {
  for (let i = 0; i < 4; i++) {
    const cycle = (elapsed * 0.32 + i / 4 + hash2(seed, i, 2)) % 1;
    const px = Math.round(ox + cycle * (zp.s * 1.4) + Math.sin(cycle * 6 + i) * 1.5);
    const py = Math.round(oy - cycle * (zp.vScale * 3.4));
    const r = Math.max(1.2, (0.9 + cycle * 1.7) * (zp.s / 8));
    const col = cycle > 0.68 ? PAL.smoke[0] : cycle > 0.3 ? PAL.smoke[1] : PAL.smoke[2];
    surf.fillEllipse(px, py, r, r * 0.85, (x, y) => (cycle > 0.55 && bayer4(x, y) < (cycle - 0.5) * 1.4 ? null : { c: col, mat: Mat.Smoke, nrm: Nrm.Unlit, d: 31500 }), 0, false);
  }
}
