/**
 * Crisp 2:1 dimetric pixel-art architecture for all 6 families, R05's 4 lifecycle states,
 * all signature props, and Millbrook two-arch stone bridge (B1).
 */
import { BuildingDef, EdgeSide, FIXTURE, LifecycleStateId, Rect } from '../../fixture/fixture';
import { BuildingGeometry } from '../../fixture/geometry';
import { YawStep, ZoomPreset, bayer4, hash2, isoDepth, isoRel } from './iso';
import { Mat, Nrm, PAL, RGBA, Ramp5, darkenColor, makeHueRamp, mixColor } from './palette';
import { PixelSurface, Point2, SpriteBox } from './pixelbuf';

interface WallCtx {
  surf: PixelSurface; ox: number; oy: number; s: number; vScale: number; yaw: YawStep; pick: number; baseBias: number;
}

const proj = (ctx: WallCtx, x: number, y: number, z: number): Point2 => {
  const [rx, ry] = isoRel(x, y, z, ctx.s, ctx.vScale, ctx.yaw);
  return { x: ctx.ox + rx, y: ctx.oy + ry };
};
const pDepth = (ctx: WallCtx, x: number, y: number, z: number, bias = 0): number =>
  Math.round(isoDepth(x, z, ctx.yaw) * 24 + y * 2) + ctx.baseBias + bias;

function isSideVisible(side: EdgeSide, yaw: YawStep): boolean {
  if (yaw === 0) return side === 'east' || side === 'south';
  if (yaw === 1) return side === 'north' || side === 'east';
  if (yaw === 2) return side === 'west' || side === 'north';
  return side === 'south' || side === 'west';
}
const wallNormal = (side: EdgeSide): Nrm =>
  side === 'east' ? Nrm.EastWall : side === 'south' ? Nrm.SouthWall : side === 'west' ? Nrm.WestWall : Nrm.NorthWall;

function wallCornersXZ(fp: Rect, side: EdgeSide): [[number, number], [number, number]] {
  if (side === 'south') return [[fp.minX, fp.maxZ], [fp.maxX, fp.maxZ]];
  if (side === 'east') return [[fp.maxX, fp.maxZ], [fp.maxX, fp.minZ]];
  if (side === 'north') return [[fp.maxX, fp.minZ], [fp.minX, fp.minZ]];
  return [[fp.minX, fp.minZ], [fp.minX, fp.maxZ]];
}

function drawWallFace(
  ctx: WallCtx, fp: Rect, side: EdgeSide, y0: number, y1: number,
  shader: (px: number, py: number, u: number, v: number) => { c: RGBA; mat: Mat; nrm: Nrm } | null, bias = 0
): void {
  if (!isSideVisible(side, ctx.yaw)) return;
  const [[ax, az], [bx, bz]] = wallCornersXZ(fp, side);
  ctx.surf.fillQuadUV(
    proj(ctx, ax, y1, az), proj(ctx, bx, y1, bz), proj(ctx, bx, y0, bz), proj(ctx, ax, y0, az),
    pDepth(ctx, ax, y1, az, bias), pDepth(ctx, bx, y1, bz, bias),
    pDepth(ctx, bx, y0, bz, bias), pDepth(ctx, ax, y0, az, bias), shader, ctx.pick, true
  );
}

function drawWallPatch(
  ctx: WallCtx, fp: Rect, side: EdgeSide, y0: number, y1: number,
  u0: number, u1: number, v0: number, v1: number,
  shader: (px: number, py: number, u: number, v: number) => { c: RGBA; mat: Mat; nrm: Nrm } | null, bias = 4
): void {
  if (!isSideVisible(side, ctx.yaw)) return;
  const [[ax, az], [bx, bz]] = wallCornersXZ(fp, side);
  const xA = ax + (bx - ax) * u0, zA = az + (bz - az) * u0;
  const xB = ax + (bx - ax) * u1, zB = az + (bz - az) * u1;
  const ya = y1 + (y0 - y1) * v0, yb = y1 + (y0 - y1) * v1;
  ctx.surf.fillQuadUV(
    proj(ctx, xA, ya, zA), proj(ctx, xB, ya, zB), proj(ctx, xB, yb, zB), proj(ctx, xA, yb, zA),
    pDepth(ctx, xA, ya, zA, bias), pDepth(ctx, xB, ya, zB, bias),
    pDepth(ctx, xB, yb, zB, bias), pDepth(ctx, xA, yb, zA, bias), shader, ctx.pick, true
  );
}

function plasterShader(
  ramp: Ramp5, nrm: Nrm, seed: number, isStoneBase: boolean, isAshlar: boolean,
  isTimber: boolean, overgrowth: number, condition: number
) {
  const weather = 1 - condition;
  return (px: number, py: number, u: number, v: number) => {
    if (isStoneBase && v > 0.80) {
      const row = Math.floor(v * 20), col = Math.floor(u * 10 + (row & 1) * 0.5);
      const mortar = ((v * 20) % 1) < 0.14 || (((u * 10 + (row & 1) * 0.5) % 1) < 0.08);
      const h = hash2(col, row, seed);
      return { c: mortar ? PAL.stone[1] : PAL.stone[v > 0.94 ? 1 : h > 0.65 ? 3 : 2], mat: Mat.Stone, nrm };
    }
    if (isAshlar) {
      const row = Math.floor(v * 14), off = (row & 1) * 0.5, col = Math.floor(u * 8 + off);
      const mortar = ((v * 14) % 1) < 0.12 || (((u * 8 + off) % 1) < 0.08);
      const h = hash2(col, row, seed);
      let c = mortar ? PAL.stone[1] : h > 0.72 ? PAL.stone[4] : h > 0.3 ? PAL.stone[3] : PAL.stone[2];
      if (v > 0.82) c = darkenColor(c, 0.25);
      if (v < 0.06) c = darkenColor(c, 0.18);
      return { c, mat: Mat.Stone, nrm };
    }
    if (isTimber) {
      const row = Math.floor(v * 14), h = hash2(Math.floor(u * 6), row, seed);
      let c = ((v * 14) % 1) < 0.13 ? ramp[0] : h > 0.65 ? ramp[3] : h > 0.25 ? ramp[2] : ramp[1];
      if (v < 0.08) c = darkenColor(c, 0.2);
      return { c, mat: Mat.Timber, nrm };
    }
    if ((u < 0.065 || u > 0.935) && ((Math.floor(v * 9) & 1) === 0)) {
      return { c: weather > 0.45 ? PAL.stone[2] : PAL.stone[4], mat: Mat.Stone, nrm };
    }
    const fine = hash2(px, py, seed), patch = hash2(Math.floor(u * 5), Math.floor(v * 5), seed + 9);
    let c = fine > 0.72 && patch > 0.35 ? ramp[3] : fine < 0.24 || patch < 0.24 ? ramp[1] : ramp[2];
    if (v < 0.09) c = darkenColor(c, 0.28);
    else if (v < 0.16 && bayer4(px, py) > 0.45) c = darkenColor(c, 0.14);
    if (weather > 0.4) {
      if (v > 0.64 && patch < 0.52) c = mixColor(c, PAL.stone[2], 0.42);
      if (v < 0.24 && fine > 0.55 && patch < 0.5) c = mixColor(c, PAL.stone[1], 0.35);
      const vd1 = Math.abs(Math.sin(u * 9 + seed) * 0.18 + u - 0.14);
      const vd2 = Math.abs(Math.cos(u * 7 + seed) * 0.12 + u - 0.86);
      if ((vd1 < 0.09 || vd2 < 0.08) && v > 0.22 + fine * 0.15 && overgrowth > 0.5) {
        return { c: fine > 0.52 ? PAL.hedge[2] : PAL.hedge[0], mat: Mat.Foliage, nrm };
      }
    }
    return { c, mat: Mat.Plaster, nrm };
  };
}

function drawWindow(
  ctx: WallCtx, fp: Rect, side: EdgeSide, y0: number, y1: number,
  u0: number, u1: number, v0: number, v1: number,
  opts: { lit: boolean; boarded: boolean; shutters?: RGBA; flowerBox?: boolean; seed: number; curtain?: boolean }
): void {
  const nrm = wallNormal(side);
  drawWallPatch(ctx, fp, side, y0, y1, u0, u1, v0, v1, (px, py, u, v) => {
    if (v > 0.88) return { c: PAL.stone[4], mat: Mat.Stone, nrm };
    if (v < 0.10) return { c: PAL.timber[2], mat: Mat.Timber, nrm };
    if (u < 0.12 || u > 0.88) return { c: PAL.picket[3], mat: Mat.Timber, nrm };
    if (opts.boarded) {
      if (Math.abs(u - v) < 0.21 || Math.abs(u + v - 1.0) < 0.18 || (v > 0.42 && v < 0.58)) {
        const g = hash2(px, py, opts.seed);
        return { c: PAL.boardPlank[g > 0.6 ? 2 : g > 0.25 ? 1 : 0], mat: Mat.Timber, nrm };
      }
      return { c: PAL.glassDark, mat: Mat.Glass, nrm };
    }
    if (Math.abs(u - 0.5) < 0.08 || Math.abs(v - 0.48) < 0.07) return { c: PAL.picket[2], mat: Mat.Timber, nrm };
    if (opts.lit) {
      const core = v > 0.26 && v < 0.78 && u > 0.22 && u < 0.78;
      return { c: core ? (bayer4(px, py) > 0.35 ? PAL.litCore : PAL.litMid) : PAL.litEdge, mat: Mat.LitWindow, nrm: Nrm.Unlit };
    }
    if (opts.curtain && (u < 0.28 || u > 0.72) && v < 0.78) return { c: PAL.curtain, mat: Mat.Glass, nrm };
    return { c: u + v > 0.58 && u + v < 0.76 ? PAL.glassHi : PAL.glassMid, mat: Mat.Glass, nrm };
  }, 5);
  if (opts.shutters !== undefined && !opts.boarded) {
    const sw = (u1 - u0) * 0.38, sc = opts.shutters, sd = darkenColor(sc, 0.25);
    const sSh = (_px: number, _py: number, u: number, v: number) => ({
      c: (Math.floor(v * 8) & 1) === 0 || u < 0.2 || u > 0.8 ? sc : sd, mat: Mat.Timber, nrm,
    });
    drawWallPatch(ctx, fp, side, y0, y1, u0 - sw - 0.01, u0 - 0.01, v0 + 0.04, v1 - 0.08, sSh, 4);
    drawWallPatch(ctx, fp, side, y0, y1, u1 + 0.01, u1 + sw + 0.01, v0 + 0.04, v1 - 0.08, sSh, 4);
  }
  if (opts.flowerBox && !opts.boarded) {
    drawWallPatch(ctx, fp, side, y0, y1, u0 - 0.02, u1 + 0.02, v1 - 0.05, v1 + 0.14, (px, py, _u, v) => {
      if (v < 0.52) {
        const h = hash2(px, py, opts.seed + 11);
        return { c: h > 0.65 ? PAL.flowers[Math.floor(h * 10) % PAL.flowers.length] : PAL.hedge[2], mat: Mat.Foliage, nrm };
      }
      return { c: PAL.terracottaPot[1], mat: Mat.Stone, nrm };
    }, 7);
  }
}

function drawDoor(
  ctx: WallCtx, fp: Rect, side: EdgeSide, y0: number, y1: number,
  u0: number, u1: number, v0: number, doorHex: string,
  opts: { vacant: boolean; climbingRose?: boolean; seed: number }
): void {
  const nrm = wallNormal(side), dRamp = makeHueRamp(doorHex, opts.vacant ? 0.45 : 0);
  drawWallPatch(ctx, fp, side, y0, y1, u0, u1, v0, 1.0, (_px, _py, u, v) => {
    if (v > 0.94) return { c: PAL.stone[3], mat: Mat.Stone, nrm };
    if (v < 0.07 || u < 0.11 || u > 0.89) return { c: PAL.picket[2], mat: Mat.Timber, nrm };
    if (opts.vacant && u > 0.28 && u < 0.72 && v > 0.24 && v < 0.56) {
      if (u > 0.44 && u < 0.56 && v > 0.47 && v < 0.53) return { c: PAL.waxSeal, mat: Mat.Plaster, nrm };
      const line = v > 0.30 && v < 0.44 && (Math.floor(v * 35) & 1) === 0 && u > 0.33 && u < 0.67;
      return { c: line ? PAL.noticePaper[0] : PAL.noticePaper[2], mat: Mat.Plaster, nrm };
    }
    if (u > 0.70 && u < 0.82 && v > 0.48 && v < 0.55) return { c: PAL.sundialBrass[2], mat: Mat.Metal, nrm };
    const inPanel = u > 0.24 && u < 0.76 && ((v > 0.16 && v < 0.42) || (v > 0.54 && v < 0.84));
    return { c: inPanel ? dRamp[1] : dRamp[2], mat: Mat.Timber, nrm };
  }, 6);
  if (opts.climbingRose && !opts.vacant) {
    drawWallPatch(ctx, fp, side, y0, y1, u0 - 0.04, u1 + 0.04, v0 - 0.12, 0.95, (px, py, u, v) => {
      if (!(u < 0.18 || u > 0.82 || v < 0.22)) return null;
      const h = hash2(px, py, opts.seed + 55);
      if (h < 0.28) return null;
      return { c: h > 0.72 ? PAL.flowers[0] : h > 0.62 ? PAL.blossom : PAL.hedge[2], mat: Mat.Foliage, nrm };
    }, 8);
  }
}

function drawSundial(ctx: WallCtx, fp: Rect, side: EdgeSide, y0: number, y1: number, u0: number, u1: number, v0: number, v1: number, vacant: boolean): void {
  const nrm = wallNormal(side);
  drawWallPatch(ctx, fp, side, y0, y1, u0, u1, v0, v1, (_px, _py, u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2, r2 = dx * dx + dy * dy;
    if (r2 > 1.05) return null;
    if (r2 > 0.78) return { c: vacant ? PAL.stone[2] : PAL.sundialBrass[1], mat: Mat.Metal, nrm };
    if (Math.abs(dx - dy * 0.6) < 0.14 && dy > -0.1 && dy < 0.65) return { c: PAL.sundialBrass[0], mat: Mat.Metal, nrm };
    if (Math.abs(dx) < 0.08 && dy > -0.55 && dy < 0.15) return { c: PAL.sundialBrass[3], mat: Mat.Metal, nrm };
    const tick = r2 > 0.45 && r2 < 0.74 && (Math.abs(dx) < 0.12 || Math.abs(dy) < 0.12);
    return { c: tick ? PAL.sundialBrass[0] : vacant ? PAL.stone[3] : PAL.sundialBrass[2], mat: vacant ? Mat.Stone : Mat.Metal, nrm };
  }, 8);
}

function drawGableRoof(
  ctx: WallCtx, fp: Rect, eavesY: number, ridgeY: number, ridgeAlongX: boolean,
  roofRamp: Ramp5, gableRamp: Ramp5,
  opts: { overhang: number; seed: number; style: 'clay' | 'slate' | 'thatch'; condition: number; overgrowth: number; isStoneGable?: boolean; roundGableWindow?: boolean; lit?: boolean }
): void {
  const ov = opts.overhang, x0 = fp.minX - ov, x1 = fp.maxX + ov, z0 = fp.minZ - ov, z1 = fp.maxZ + ov;
  const midX = (fp.minX + fp.maxX) * 0.5, midZ = (fp.minZ + fp.maxZ) * 0.5, weather = 1 - opts.condition;

  const tileSh = (nrm: Nrm) => (px: number, py: number, u: number, v: number) => {
    const rows = opts.style === 'slate' ? 14 : 11, cols = opts.style === 'slate' ? 12 : 10;
    const row = Math.floor(v * rows), rv = v * rows - row, colOff = (row & 1) * 0.5;
    const col = Math.floor(u * cols + colOff), cu = u * cols + colOff - col, h = hash2(col, row, opts.seed);
    let c = roofRamp[2];
    if (opts.style === 'clay') {
      c = rv > 0.80 ? roofRamp[0] : cu < 0.14 ? roofRamp[1] : h > 0.72 ? roofRamp[3] : h < 0.24 ? roofRamp[1] : roofRamp[2];
      if (v < 0.08) c = roofRamp[4];
    } else if (opts.style === 'slate') {
      c = rv > 0.84 ? roofRamp[0] : h > 0.68 ? roofRamp[3] : h < 0.30 ? roofRamp[1] : roofRamp[2];
      if (v < 0.08) c = PAL.stone[4];
    } else {
      const s = hash2(Math.floor(u * 20), row, opts.seed);
      c = rv > 0.82 ? roofRamp[0] : s > 0.68 ? roofRamp[3] : s < 0.28 ? roofRamp[1] : roofRamp[2];
    }
    if (weather > 0.35 || opts.overgrowth > 0.45) {
      const mp = hash2(Math.floor(u * 6), Math.floor(v * 6), opts.seed + 19);
      if (mp < opts.overgrowth * 0.44 && hash2(px, py, opts.seed) > 0.3) c = mixColor(c, PAL.moss[mp < 0.18 ? 0 : 1], 0.72);
      else if (weather > 0.55 && h > 0.88 && rv > 0.18 && rv < 0.8) c = roofRamp[0];
    }
    if (v > 0.90 && bayer4(px, py) > 0.25) c = darkenColor(c, 0.22);
    return { c, mat: Mat.Roof, nrm };
  };

  // Textured gable end triangle with limewash grain, bargeboard shadow & attic detail!
  const drawGableEnd = (side: EdgeSide, gTop: Point2, gA: Point2, gB: Point2, dMid: number, dTop: number, dA: number, dB: number) => {
    const nrm = wallNormal(side);
    const minGY = Math.min(gTop.y, gA.y, gB.y), maxGY = Math.max(gTop.y, gA.y, gB.y);
    const spanY = Math.max(1, maxGY - minGY);
    const midGX = (gA.x + gB.x) * 0.5;
    ctx.surf.fillPoly([gTop, gA, gB], (px, py) => {
      const h = hash2(px, py, opts.seed + 3), p = hash2(Math.floor(px / 3), Math.floor(py / 3), opts.seed + 7);
      const vn = (py - minGY) / spanY;
      let c = opts.isStoneGable
        ? (p > 0.65 || h > 0.72 ? PAL.stone[3] : (Math.floor(py / 3) & 1) === 0 && h < 0.18 ? PAL.stone[1] : PAL.stone[2])
        : (h > 0.72 && p > 0.3 ? gableRamp[3] : h < 0.22 || p < 0.22 ? gableRamp[1] : gableRamp[2]);
      if (vn < 0.22) c = darkenColor(c, 0.2); // shadow right beneath overhanging bargeboard!
      else if (vn > 0.88) c = darkenColor(c, 0.14); // timber frieze band at eaves line
      if (weather > 0.45 && p < 0.48) c = mixColor(c, PAL.stone[2], 0.38);
      // Small louvered attic vent slit on residential gables
      if (!opts.roundGableWindow && !opts.isStoneGable && Math.abs(px - midGX) <= 2 && vn > 0.42 && vn < 0.56) {
        c = (py & 1) === 0 ? PAL.timber[0] : PAL.timber[2];
      }
      return { c, mat: opts.isStoneGable ? Mat.Stone : Mat.Plaster, nrm, d: dMid };
    }, ctx.pick, true);
    ctx.surf.drawLine(gTop.x, gTop.y, gA.x, gA.y, PAL.timber[1], Mat.Timber, nrm, dTop + 3, dA + 3, ctx.pick);
    ctx.surf.drawLine(gTop.x, gTop.y, gB.x, gB.y, PAL.timber[1], Mat.Timber, nrm, dTop + 3, dB + 3, ctx.pick);
    // Horizontal eaves tie beam line separating gable from wall cleanly
    ctx.surf.drawLine(gA.x, gA.y, gB.x, gB.y, darkenColor(gableRamp[1], 0.18), Mat.Timber, nrm, dA + 2, dB + 2, ctx.pick);
    if (opts.roundGableWindow) {
      ctx.surf.fillEllipse(midGX, minGY + spanY * 0.48, ctx.s * 0.45, ctx.s * 0.55, () => ({
        c: opts.lit ? PAL.litMid : PAL.glassMid, mat: opts.lit ? Mat.LitWindow : Mat.Glass, nrm: opts.lit ? Nrm.Unlit : nrm, d: dMid + 6,
      }), ctx.pick, true);
    }
  };

  if (ridgeAlongX) {
    const rW = proj(ctx, x0, ridgeY, midZ), rE = proj(ctx, x1, ridgeY, midZ);
    const sW = proj(ctx, x0, eavesY - 0.12, z1), sE = proj(ctx, x1, eavesY - 0.12, z1);
    const nE = proj(ctx, x1, eavesY - 0.12, z0), nW = proj(ctx, x0, eavesY - 0.12, z0);
    const dRW = pDepth(ctx, x0, ridgeY, midZ, 3), dRE = pDepth(ctx, x1, ridgeY, midZ, 3);
    ctx.surf.fillQuadUV(rW, rE, sE, sW, dRW, dRE, pDepth(ctx, x1, eavesY - 0.12, z1, 3), pDepth(ctx, x0, eavesY - 0.12, z1, 3), tileSh(Nrm.RoofSlopeS), ctx.pick, true);
    ctx.surf.fillQuadUV(rE, rW, nW, nE, dRE, dRW, pDepth(ctx, x0, eavesY - 0.12, z0, 3), pDepth(ctx, x1, eavesY - 0.12, z0, 3), tileSh(Nrm.RoofSlopeN), ctx.pick, true);
    ctx.surf.drawLine(rW.x, rW.y, rE.x, rE.y, roofRamp[4], Mat.Roof, Nrm.Up, dRW + 2, dRE + 2, ctx.pick);
    for (const side of ['east', 'west'] as EdgeSide[]) {
      if (!isSideVisible(side, ctx.yaw)) continue;
      const gx = side === 'east' ? fp.maxX : fp.minX;
      drawGableEnd(side, proj(ctx, gx, ridgeY - 0.1, midZ), proj(ctx, gx, eavesY, fp.maxZ), proj(ctx, gx, eavesY, fp.minZ),
        pDepth(ctx, gx, eavesY + 0.5, midZ, 1), pDepth(ctx, gx, ridgeY - 0.1, midZ, 1), pDepth(ctx, gx, eavesY, fp.maxZ, 1), pDepth(ctx, gx, eavesY, fp.minZ, 1));
    }
  } else {
    const rN = proj(ctx, midX, ridgeY, z0), rS = proj(ctx, midX, ridgeY, z1);
    const eS = proj(ctx, x1, eavesY - 0.12, z1), eN = proj(ctx, x1, eavesY - 0.12, z0);
    const wN = proj(ctx, x0, eavesY - 0.12, z0), wS = proj(ctx, x0, eavesY - 0.12, z1);
    const dRN = pDepth(ctx, midX, ridgeY, z0, 3), dRS = pDepth(ctx, midX, ridgeY, z1, 3);
    ctx.surf.fillQuadUV(rS, rN, eN, eS, dRS, dRN, pDepth(ctx, x1, eavesY - 0.12, z0, 3), pDepth(ctx, x1, eavesY - 0.12, z1, 3), tileSh(Nrm.RoofSlopeE), ctx.pick, true);
    ctx.surf.fillQuadUV(rN, rS, wS, wN, dRN, dRS, pDepth(ctx, x0, eavesY - 0.12, z1, 3), pDepth(ctx, x0, eavesY - 0.12, z0, 3), tileSh(Nrm.RoofSlopeW), ctx.pick, true);
    ctx.surf.drawLine(rN.x, rN.y, rS.x, rS.y, roofRamp[4], Mat.Roof, Nrm.Up, dRN + 2, dRS + 2, ctx.pick);
    for (const side of ['south', 'north'] as EdgeSide[]) {
      if (!isSideVisible(side, ctx.yaw)) continue;
      const gz = side === 'south' ? fp.maxZ : fp.minZ;
      drawGableEnd(side, proj(ctx, midX, ridgeY - 0.1, gz), proj(ctx, fp.maxX, eavesY, gz), proj(ctx, fp.minX, eavesY, gz),
        pDepth(ctx, midX, eavesY + 0.5, gz, 1), pDepth(ctx, midX, ridgeY - 0.1, gz, 1), pDepth(ctx, fp.maxX, eavesY, gz, 1), pDepth(ctx, fp.minX, eavesY, gz, 1));
    }
  }
}

function drawSimpleBox(
  ctx: WallCtx, rect: Rect, y0: number, y1: number, wallRamp: Ramp5, topRamp: Ramp5,
  matWall: Mat, matTop: Mat, seed: number, bias = 0
): void {
  for (const side of ['south', 'east', 'north', 'west'] as EdgeSide[]) {
    drawWallFace(ctx, rect, side, y0, y1, (px, py, _u, v) => {
      const h = hash2(px, py, seed);
      let c = h > 0.65 ? wallRamp[3] : h < 0.25 ? wallRamp[1] : wallRamp[2];
      if (v > 0.85) c = darkenColor(c, 0.2);
      else if (v < 0.1) c = darkenColor(c, 0.12);
      return { c, mat: matWall, nrm: wallNormal(side) };
    }, bias);
  }
  ctx.surf.fillQuadUV(
    proj(ctx, rect.minX, y1, rect.minZ), proj(ctx, rect.maxX, y1, rect.minZ),
    proj(ctx, rect.maxX, y1, rect.maxZ), proj(ctx, rect.minX, y1, rect.maxZ),
    pDepth(ctx, rect.minX, y1, rect.minZ, bias + 1), pDepth(ctx, rect.maxX, y1, rect.minZ, bias + 1),
    pDepth(ctx, rect.maxX, y1, rect.maxZ, bias + 1), pDepth(ctx, rect.minX, y1, rect.maxZ, bias + 1),
    (px, py) => ({ c: hash2(px, py, seed + 5) > 0.6 ? topRamp[3] : topRamp[2], mat: matTop, nrm: Nrm.Up }), ctx.pick, true
  );
}

export function buildBuildingSprite(
  b: BuildingDef, g: BuildingGeometry, stateId: LifecycleStateId, zPreset: ZoomPreset, yaw: YawStep, pickId: number
): { sprite: SpriteBox; chimneyTop?: [number, number, number] } {
  const s = zPreset.s, vScale = zPreset.vScale, fam = FIXTURE.families[b.family], st = FIXTURE.lifecycleStates[stateId];
  const condition = b.conditionOverride ?? st.condition;
  const overgrowth = stateId === 'vacant' ? st.overgrowth : b.state === 'vacant' ? 0.85 : st.overgrowth;
  const isVacant = stateId === 'vacant', isLit = st.litAtNight && st.occupied;
  const wallRamp = makeHueRamp(b.wallTone, isVacant ? 0.36 : b.family === 'mill' ? 0.08 : 0);
  const roofRamp = makeHueRamp(b.roofTone, isVacant ? 0.32 : 0);
  const cx = g.center[0], cz = g.center[1], valleyY = FIXTURE.terrain.valleyElevation;
  const adds = g.additionsForState(stateId);
  const localFp: Rect = { minX: g.footprint.minX - cx, maxX: g.footprint.maxX - cx, minZ: g.footprint.minZ - cz, maxZ: g.footprint.maxZ - cz };
  const spanX = Math.max(Math.abs(localFp.minX), Math.abs(localFp.maxX)) + 7.5;
  const spanZ = Math.max(Math.abs(localFp.minZ), Math.abs(localFp.maxZ)) + 7.5;
  const halfW = Math.ceil((spanX + spanZ) * s + (b.family === 'mill' ? 28 : 22) * (s / 8));
  const upPx = Math.ceil((fam.ridgeHeight + 3.2) * vScale + spanZ * s * 0.6 + 16);
  const downPx = Math.ceil((b.family === 'mill' ? 3.8 * vScale : 0) + (spanX + spanZ) * s * 0.52 + 20);
  const surf = new PixelSurface(halfW * 2, upPx + downPx);
  const ctx: WallCtx = { surf, ox: halfW, oy: upPx, s, vScale, yaw, pick: pickId, baseBias: 0 };

  const ridgeAlongX = g.frontEdge === 'south' || g.frontEdge === 'north' ? fam.ridgeOrientation === 'parallel' : fam.ridgeOrientation === 'perpendicular';
  const roofStyle: 'clay' | 'slate' | 'thatch' = b.family === 'longhouse' ? 'thatch' : b.family === 'cottage' ? 'clay' : 'slate';

  if (b.family === 'mill') {
    const fnd: Rect = { minX: localFp.minX - 0.35, maxX: localFp.maxX + 0.55, minZ: localFp.minZ - 0.35, maxZ: localFp.maxZ + 0.35 };
    for (const side of ['south', 'east', 'north', 'west'] as EdgeSide[]) {
      drawWallFace(ctx, fnd, side, -valleyY - 0.4, 0, plasterShader(PAL.stone.slice(0, 5) as unknown as Ramp5, wallNormal(side), b.seed + 7, false, true, false, 0.2, 0.55), -4);
    }
    drawWallPatch(ctx, fnd, 'east', -valleyY, 0.7, 0.26, 0.74, 0.08, 1.0, () => ({ c: PAL.outlineDark, mat: Mat.Stone, nrm: Nrm.EastWall }), 3);
  }

  for (const side of ['south', 'east', 'north', 'west'] as EdgeSide[]) {
    drawWallFace(ctx, localFp, side, 0, fam.eavesHeight, plasterShader(wallRamp, wallNormal(side), b.seed + side.charCodeAt(0), b.family !== 'mill', b.family === 'mill', b.family === 'workshop', overgrowth, condition));
  }
  drawGableRoof(ctx, localFp, fam.eavesHeight, fam.ridgeHeight, ridgeAlongX, roofRamp, wallRamp, {
    overhang: b.family === 'mill' ? 0.3 : 0.42, seed: b.seed + 101, style: roofStyle, condition, overgrowth, isStoneGable: b.family === 'mill', roundGableWindow: b.id === 'R02', lit: isLit,
  });

  const span = g.frontEdge === 'south' || g.frontEdge === 'north' ? localFp.maxX - localFp.minX : localFp.maxZ - localFp.minZ;
  const dMid = 0.5 + fam.doorOffset / span, dHalf = 0.58 / span;
  drawDoor(ctx, localFp, g.frontEdge, 0, fam.eavesHeight, dMid - dHalf, dMid + dHalf, Math.max(0.18, 1 - 2.15 / fam.eavesHeight), b.doorColor, { vacant: isVacant, climbingRose: b.id === 'R01', seed: b.seed });

  const shutters = b.id === 'R07' ? PAL.hedge[1] : b.family === 'cottage' && !isVacant ? darkenColor(wallRamp[1], 0.16) : undefined;
  if (b.family === 'cottage') {
    for (const side of ['south', 'north'] as EdgeSide[]) {
      drawWindow(ctx, localFp, side, 0, fam.eavesHeight, 0.16, 0.34, 0.34, 0.68, { lit: isLit, boarded: isVacant, shutters, curtain: !isVacant, seed: b.seed + 1 });
      drawWindow(ctx, localFp, side, 0, fam.eavesHeight, 0.66, 0.84, 0.34, 0.68, { lit: isLit, boarded: isVacant, shutters, curtain: !isVacant, seed: b.seed + 2 });
    }
    if (b.id === 'R05') {
      drawSundial(ctx, localFp, 'south', 0, fam.eavesHeight, 0.43, 0.57, 0.24, 0.50, isVacant);
      drawDoor(ctx, localFp, 'south', 0, fam.eavesHeight, 0.44, 0.56, 0.56, b.doorColor, { vacant: isVacant, seed: b.seed + 42 });
    }
    if (!adds.side_extension) drawWindow(ctx, localFp, 'east', 0, fam.eavesHeight, 0.38, 0.62, 0.34, 0.66, { lit: isLit, boarded: isVacant, curtain: !isVacant, seed: b.seed + 4 });
  } else if (b.family === 'townhouse') {
    const opp: EdgeSide = g.frontEdge === 'south' ? 'north' : g.frontEdge === 'north' ? 'south' : g.frontEdge === 'east' ? 'west' : 'east';
    for (const side of [g.frontEdge, opp]) {
      drawWindow(ctx, localFp, side, 0, fam.eavesHeight, 0.55, 0.78, 0.60, 0.82, { lit: isLit, boarded: isVacant, flowerBox: b.id === 'R11', curtain: !isVacant, seed: b.seed + 10 });
      drawWindow(ctx, localFp, side, 0, fam.eavesHeight, 0.20, 0.43, 0.16, 0.38, { lit: isLit, boarded: isVacant, flowerBox: b.id === 'R11', curtain: !isVacant, seed: b.seed + 11 });
      drawWindow(ctx, localFp, side, 0, fam.eavesHeight, 0.55, 0.78, 0.16, 0.38, { lit: isLit, boarded: isVacant, flowerBox: b.id === 'R11', curtain: !isVacant, seed: b.seed + 12 });
    }
    const adj: EdgeSide = g.frontEdge === 'south' || g.frontEdge === 'north' ? 'east' : 'south';
    drawWindow(ctx, localFp, adj, 0, fam.eavesHeight, 0.24, 0.39, 0.18, 0.38, { lit: isLit, boarded: isVacant, curtain: !isVacant, seed: b.seed + 13 });
    drawWindow(ctx, localFp, adj, 0, fam.eavesHeight, 0.61, 0.76, 0.18, 0.38, { lit: isLit, boarded: isVacant, curtain: !isVacant, seed: b.seed + 14 });
    drawWindow(ctx, localFp, adj, 0, fam.eavesHeight, 0.61, 0.76, 0.58, 0.80, { lit: isLit, boarded: isVacant, curtain: !isVacant, seed: b.seed + 15 });
    if (b.id === 'R09') {
      drawSimpleBox(ctx, { minX: localFp.minX - 0.85, maxX: localFp.minX, minZ: -1.6, maxZ: 1.6 }, 3.0, 3.25, PAL.timber as unknown as Ramp5, PAL.timber as unknown as Ramp5, Mat.Timber, Mat.Timber, b.seed + 88, 6);
    }
  } else if (b.family === 'longhouse') {
    for (const side of (g.frontEdge === 'south' || g.frontEdge === 'north' ? ['south', 'north'] : ['east', 'west']) as EdgeSide[]) {
      for (const u of [0.16, 0.42, 0.70]) drawWindow(ctx, localFp, side, 0, fam.eavesHeight, u, u + 0.13, 0.34, 0.68, { lit: isLit, boarded: isVacant, curtain: !isVacant, seed: b.seed + Math.floor(u * 20) });
    }
  } else if (b.family === 'shopfront') {
    drawWindow(ctx, localFp, 'south', 0, fam.eavesHeight, 0.36, 0.90, 0.54, 0.90, { lit: isLit, boarded: false, curtain: false, seed: b.seed + 21 });
    drawWindow(ctx, localFp, 'south', 0, fam.eavesHeight, 0.16, 0.38, 0.16, 0.39, { lit: isLit, boarded: false, curtain: true, seed: b.seed + 22 });
    drawWindow(ctx, localFp, 'south', 0, fam.eavesHeight, 0.60, 0.82, 0.16, 0.39, { lit: isLit, boarded: false, curtain: true, seed: b.seed + 23 });
    drawWindow(ctx, localFp, 'east', 0, fam.eavesHeight, 0.25, 0.48, 0.18, 0.40, { lit: isLit, boarded: false, curtain: true, seed: b.seed + 24 });
    drawWindow(ctx, localFp, 'east', 0, fam.eavesHeight, 0.62, 0.84, 0.56, 0.86, { lit: isLit, boarded: false, curtain: false, seed: b.seed + 25 });
    surf.fillQuadUV(
      proj(ctx, localFp.minX + 0.2, 3.3, localFp.maxZ), proj(ctx, localFp.maxX - 0.2, 3.3, localFp.maxZ),
      proj(ctx, localFp.maxX - 0.2, 2.55, localFp.maxZ + 1.85), proj(ctx, localFp.minX + 0.2, 2.55, localFp.maxZ + 1.85),
      pDepth(ctx, localFp.minX + 0.2, 3.3, localFp.maxZ, 12), pDepth(ctx, localFp.maxX - 0.2, 3.3, localFp.maxZ, 12),
      pDepth(ctx, localFp.maxX - 0.2, 2.55, localFp.maxZ + 1.85, 14), pDepth(ctx, localFp.minX + 0.2, 2.55, localFp.maxZ + 1.85, 14),
      (_px, _py, u, v) => {
        const stripe = Math.floor(u * 10) & 1;
        return { c: v > 0.86 ? darkenColor(stripe ? PAL.awningGreen : PAL.awningCream, 0.22) : stripe ? PAL.awningGreen : PAL.awningCream, mat: Mat.Plaster, nrm: Nrm.RoofSlopeS };
      }, pickId, true
    );
    const sg0 = proj(ctx, localFp.minX + 0.3, 4.3, localFp.maxZ + 0.2), sg1 = proj(ctx, localFp.minX + 0.3, 4.3, localFp.maxZ + 1.4);
    surf.drawLine(sg0.x, sg0.y, sg1.x, sg1.y, PAL.lampIron[0], Mat.Metal, Nrm.SouthWall, pDepth(ctx, localFp.minX, 4.3, localFp.maxZ + 1, 18));
    drawSimpleBox(ctx, { minX: localFp.minX + 0.2, maxX: localFp.minX + 0.4, minZ: localFp.maxZ + 0.6, maxZ: localFp.maxZ + 1.35 }, 3.4, 4.15, [...PAL.sundialBrass, PAL.sundialBrass[3]] as unknown as Ramp5, PAL.timber as unknown as Ramp5, Mat.Timber, Mat.Timber, b.seed + 5, 18);
  } else if (b.family === 'workshop') {
    drawWindow(ctx, localFp, 'south', 0, fam.eavesHeight, 0.56, 0.84, 0.32, 0.64, { lit: isLit, boarded: false, curtain: false, seed: b.seed + 31 });
    drawWindow(ctx, localFp, 'east', 0, fam.eavesHeight, 0.25, 0.72, 0.32, 0.60, { lit: isLit, boarded: false, curtain: false, seed: b.seed + 32 });
    const lRect: Rect = { minX: localFp.minX + 2.4, maxX: localFp.maxX - 2.4, minZ: localFp.minZ + 3.1, maxZ: localFp.maxZ - 3.1 };
    drawSimpleBox(ctx, lRect, fam.ridgeHeight - 0.8, fam.ridgeHeight + 1.1, PAL.timber as unknown as Ramp5, roofRamp, Mat.Timber, Mat.Roof, b.seed + 35, 12);
    drawWindow(ctx, lRect, 'south', fam.ridgeHeight - 0.6, fam.ridgeHeight + 1.0, 0.1, 0.9, 0.15, 0.85, { lit: isLit, boarded: false, curtain: false, seed: b.seed + 36 });
  } else if (b.family === 'mill') {
    for (const side of ['south', 'east', 'north', 'west'] as EdgeSide[]) {
      for (const fl of [0.16, 0.44, 0.72]) {
        drawWindow(ctx, localFp, side, 0, fam.eavesHeight, 0.22, 0.36, fl, fl + 0.14, { lit: isLit && fl < 0.5, boarded: false, curtain: false, seed: b.seed + 41 });
        drawWindow(ctx, localFp, side, 0, fam.eavesHeight, 0.64, 0.78, fl, fl + 0.14, { lit: isLit && fl < 0.5, boarded: false, curtain: false, seed: b.seed + 42 });
      }
    }
    const hb0 = proj(ctx, 0, fam.ridgeHeight - 1.4, localFp.maxZ), hb1 = proj(ctx, 0, fam.ridgeHeight - 1.4, localFp.maxZ + 2.4);
    surf.drawLine(hb0.x, hb0.y, hb1.x, hb1.y, PAL.timber[2], Mat.Timber, Nrm.Up, pDepth(ctx, 0, fam.ridgeHeight, localFp.maxZ + 2, 16));
    const re = proj(ctx, 0, fam.ridgeHeight - 4.2, localFp.maxZ + 2.3);
    surf.drawLine(hb1.x, hb1.y, re.x, re.y, PAL.flourSack[0], Mat.Timber, Nrm.SouthWall, pDepth(ctx, 0, fam.ridgeHeight - 2, localFp.maxZ + 2.3, 16));
  }

  let chimneyTop: [number, number, number] | undefined;
  if (b.family !== 'workshop' && b.family !== 'mill') {
    const chX = ridgeAlongX ? localFp.minX + 0.85 : localFp.maxX - 1.2, chZ = ridgeAlongX ? 0 : localFp.minZ + 1.0;
    const chTopY = fam.ridgeHeight + 1.7;
    drawSimpleBox(ctx, { minX: chX - 0.6, maxX: chX + 0.6, minZ: chZ - 0.55, maxZ: chZ + 0.55 }, fam.eavesHeight + 1.2, chTopY, PAL.stone.slice(1, 6) as unknown as Ramp5, PAL.stone.slice(0, 5) as unknown as Ramp5, Mat.Stone, Mat.Stone, b.seed + 71, 6);
    drawSimpleBox(ctx, { minX: chX - 0.28, maxX: chX + 0.28, minZ: chZ - 0.28, maxZ: chZ + 0.28 }, chTopY, chTopY + 0.65, makeHueRamp('#9c5039', isVacant ? 0.35 : 0), makeHueRamp('#6e3627'), Mat.Roof, Mat.Roof, b.seed + 72, 8);
    if (!isVacant && stateId !== 'new') chimneyTop = [cx + chX, valleyY + chTopY + 0.7, cz + chZ];
  }

  if (adds.side_extension) {
    const r: Rect = { minX: adds.side_extension.minX - cx, maxX: adds.side_extension.maxX - cx, minZ: adds.side_extension.minZ - cz, maxZ: adds.side_extension.maxZ - cz };
    for (const side of ['south', 'east', 'north', 'west'] as EdgeSide[]) drawWallFace(ctx, r, side, 0, 2.85, plasterShader(wallRamp, wallNormal(side), b.seed + 211, true, false, false, overgrowth, condition), 3);
    drawGableRoof(ctx, r, 2.85, 4.9, (r.maxX - r.minX) >= (r.maxZ - r.minZ), roofRamp, wallRamp, { overhang: 0.3, seed: b.seed + 212, style: roofStyle, condition, overgrowth });
    drawWindow(ctx, r, g.frontEdge === 'south' || g.frontEdge === 'north' ? 'south' : 'east', 0, 2.85, 0.26, 0.72, 0.28, 0.72, { lit: isLit, boarded: isVacant, curtain: !isVacant, seed: b.seed + 215 });
  }
  if (adds.porch) {
    const r: Rect = { minX: adds.porch.minX - cx, maxX: adds.porch.maxX - cx, minZ: adds.porch.minZ - cz, maxZ: adds.porch.maxZ - cz };
    for (const side of ['south', 'east', 'north', 'west'] as EdgeSide[]) drawWallFace(ctx, r, side, 0, 2.35, plasterShader(wallRamp, wallNormal(side), b.seed + 301, true, false, false, overgrowth, condition), 5);
    drawDoor(ctx, r, g.frontEdge, 0, 2.35, 0.24, 0.76, 0.14, b.doorColor, { vacant: isVacant, seed: b.seed + 302 });
    drawGableRoof(ctx, r, 2.35, 3.45, (r.maxX - r.minX) < (r.maxZ - r.minZ), roofRamp, wallRamp, { overhang: 0.22, seed: b.seed + 303, style: roofStyle, condition, overgrowth });
  }
  if (adds.dormer) {
    const r: Rect = { minX: adds.dormer.minX - cx, maxX: adds.dormer.maxX - cx, minZ: adds.dormer.minZ - cz, maxZ: adds.dormer.maxZ - cz };
    const dY0 = fam.eavesHeight + 0.6, dY1 = fam.ridgeHeight - 0.85;
    for (const side of ['south', 'east', 'north', 'west'] as EdgeSide[]) drawWallFace(ctx, r, side, dY0, dY1, plasterShader(wallRamp, wallNormal(side), b.seed + 401, false, false, false, overgrowth, condition), 14);
    drawWindow(ctx, r, g.frontEdge, dY0, dY1, 0.18, 0.82, 0.16, 0.82, { lit: isLit, boarded: isVacant, curtain: !isVacant, seed: b.seed + 402 });
    drawGableRoof(ctx, r, dY1, dY1 + 0.95, g.frontEdge === 'east' || g.frontEdge === 'west', roofRamp, wallRamp, { overhang: 0.16, seed: b.seed + 403, style: roofStyle, condition, overgrowth });
  }
  if (b.id === 'R03') {
    const v0 = proj(ctx, 0, fam.ridgeHeight, 0), v1 = proj(ctx, 0, fam.ridgeHeight + 2.2, 0);
    surf.drawLine(v0.x, v0.y, v1.x, v1.y, PAL.sundialBrass[2], Mat.Metal, Nrm.Up, pDepth(ctx, 0, fam.ridgeHeight + 2, 0, 16));
    surf.drawLine(v1.x - 4, v1.y + 1, v1.x + 4, v1.y + 1, PAL.sundialBrass[3], Mat.Metal, Nrm.Up, pDepth(ctx, 0, fam.ridgeHeight + 2, 0, 17));
  }
  surf.applySelOut(0.32);
  return { sprite: { surface: surf, anchorX: halfW, anchorY: upPx }, chimneyTop };
}

export function buildShedSprite(shedRect: Rect, seed: number, vacant: boolean, zPreset: ZoomPreset, yaw: YawStep, pickId: number): SpriteBox {
  const s = zPreset.s, vScale = zPreset.vScale;
  const cx = (shedRect.minX + shedRect.maxX) * 0.5, cz = (shedRect.minZ + shedRect.maxZ) * 0.5;
  const local: Rect = { minX: shedRect.minX - cx, maxX: shedRect.maxX - cx, minZ: shedRect.minZ - cz, maxZ: shedRect.maxZ - cz };
  const halfW = Math.ceil(6 * s + 12), upPx = Math.ceil(5 * vScale + 14), downPx = Math.ceil(4 * s + 12);
  const surf = new PixelSurface(halfW * 2, upPx + downPx);
  const ctx: WallCtx = { surf, ox: halfW, oy: upPx, s, vScale, yaw, pick: pickId, baseBias: 0 };
  const tRamp = makeHueRamp(vacant ? '#6e5e4e' : '#8d6847', vacant ? 0.3 : 0);
  const rRamp = makeHueRamp(vacant ? '#4c5245' : '#585c60', vacant ? 0.25 : 0);
  for (const side of ['south', 'east', 'north', 'west'] as EdgeSide[]) drawWallFace(ctx, local, side, 0, 2.2, plasterShader(tRamp, wallNormal(side), seed, false, false, true, vacant ? 0.8 : 0.05, vacant ? 0.3 : 0.85));
  drawGableRoof(ctx, local, 2.2, 3.2, true, rRamp, tRamp, { overhang: 0.22, seed: seed + 1, style: 'slate', condition: vacant ? 0.3 : 0.85, overgrowth: vacant ? 0.85 : 0.05 });
  drawDoor(ctx, local, 'north', 0, 2.2, 0.35, 0.65, 0.14, '#4e634e', { vacant, seed: seed + 2 });
  drawWindow(ctx, local, 'east', 0, 2.2, 0.3, 0.7, 0.25, 0.65, { lit: false, boarded: vacant, seed: seed + 3 });
  surf.applySelOut(0.32);
  return { surface: surf, anchorX: halfW, anchorY: upPx };
}

export function buildBridgeSprite(zPreset: ZoomPreset, yaw: YawStep): SpriteBox {
  const s = zPreset.s, vScale = zPreset.vScale, b = FIXTURE.roads.bridge;
  const cx = (b.minX + b.maxX) * 0.5, hw = b.deckWidth * 0.5, lx0 = b.minX - cx, lx1 = b.maxX - cx;
  const halfW = Math.ceil((lx1 - lx0 + b.deckWidth) * s + 16), upPx = Math.ceil(6 * vScale + 36);
  const downPx = Math.ceil(5.5 * vScale + b.deckWidth * s + 28);
  const surf = new PixelSurface(halfW * 2, upPx + downPx);
  const ctx: WallCtx = { surf, ox: halfW, oy: upPx, s, vScale, yaw, pick: 0, baseBias: 0 };
  const deckRect: Rect = { minX: lx0, maxX: lx1, minZ: -hw, maxZ: hw }, sRamp = PAL.stone.slice(1, 6) as unknown as Ramp5;

  const archSh = (nrm: Nrm) => (_px: number, _py: number, u: number, v: number) => {
    const xL = lx0 + (lx1 - lx0) * u, yL = -3.0 * v;
    const a1 = Math.hypot((xL + 7.2) / 5.7, (yL + 2.8) / 2.45), a2 = Math.hypot((xL - 7.2) / 5.7, (yL + 2.8) / 2.45);
    if ((a1 < 1.0 && yL < -0.45) || (a2 < 1.0 && yL < -0.45)) return null;
    if ((a1 >= 1.0 && a1 < 1.18 && yL < -0.45) || (a2 >= 1.0 && a2 < 1.18 && yL < -0.45)) return { c: PAL.stone[4], mat: Mat.Stone, nrm };
    const row = Math.floor(v * 9), off = (row & 1) * 0.5, col = Math.floor(u * 22 + off);
    const mortar = ((v * 9) % 1) < 0.14 || (((u * 22 + off) % 1) < 0.08);
    let c = mortar ? PAL.stone[0] : hash2(col, row, 711) > 0.65 ? PAL.stone[3] : PAL.stone[2];
    if (v > 0.72) c = darkenColor(c, 0.3);
    return { c, mat: Mat.Stone, nrm };
  };
  drawWallFace(ctx, deckRect, 'south', -3.0, 0.05, archSh(Nrm.SouthWall), 0);
  drawWallFace(ctx, deckRect, 'north', -3.0, 0.05, archSh(Nrm.NorthWall), 0);
  drawSimpleBox(ctx, { minX: -1.4, maxX: 1.4, minZ: -hw - 0.65, maxZ: hw + 0.95 }, -3.0, -0.1, sRamp, sRamp, Mat.Stone, Mat.Stone, 733, 2);
  surf.fillQuadUV(
    proj(ctx, lx0, 0.05, -hw), proj(ctx, lx1, 0.05, -hw), proj(ctx, lx1, 0.05, hw), proj(ctx, lx0, 0.05, hw),
    pDepth(ctx, lx0, 0.05, -hw, 6), pDepth(ctx, lx1, 0.05, -hw, 6), pDepth(ctx, lx1, 0.05, hw, 6), pDepth(ctx, lx0, 0.05, hw, 6),
    (px, py, u, v) => v < 0.15 || v > 0.85
      ? { c: hash2(px, py, 722) > 0.5 ? PAL.footway[3] : PAL.footway[2], mat: Mat.Footway, nrm: Nrm.Up }
      : { c: hash2(Math.floor(u * 40), Math.floor(v * 10), 723) > 0.6 ? PAL.road[3] : PAL.road[2], mat: Mat.Road, nrm: Nrm.Up }, 0, true
  );
  drawSimpleBox(ctx, { minX: lx0, maxX: lx1, minZ: -hw, maxZ: -hw + b.parapetWidth }, 0.05, b.parapetHeight, sRamp, PAL.stone.slice(1, 6) as unknown as Ramp5, Mat.Stone, Mat.Stone, 741, 8);
  drawSimpleBox(ctx, { minX: lx0, maxX: lx1, minZ: hw - b.parapetWidth, maxZ: hw }, 0.05, b.parapetHeight, sRamp, PAL.stone.slice(1, 6) as unknown as Ramp5, Mat.Stone, Mat.Stone, 742, 12);
  surf.applySelOut(0.30);
  return { surface: surf, anchorX: halfW, anchorY: upPx };
}
