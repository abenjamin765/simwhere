/**
 * Terrain, smooth shaded hills (no jagged gaps), River Millbrook with pre-indexed
 * water list for fast animation, continuous filleted roads, concentric footways,
 * parcel lawns, R05 lifecycle ground, and tile=N replication.
 */
import {
  FIXTURE, LifecycleStateId, ParcelDef, Rect, Vec2, distToRiver, heightAt, riverCenterXAtZ,
} from '../../fixture/fixture';
import {
  allBuildingGeometries, carriagewayPolygon, footwayPolygons, publicGreenPaths, rectToPolygon, riversideFootpath,
} from '../../fixture/geometry';
import {
  CameraState, ZOOM_PRESETS, bayer4, clamp, hash2, logicalToWorldAtY, smoothstep, worldToLogical,
} from './iso';
import { Mat, Nrm, PAL, RGBA, mixColor } from './palette';
import { PixelSurface, packMeta } from './pixelbuf';

export interface TileOffset { ox: number; oz: number; isPrimary: boolean; }
export interface WaterPixel { idx: number; wx: number; wz: number; edge: number; px: number; py: number; }

export const TILE_STRIDE_X = 160;
export const TILE_STRIDE_Z = 140;

export function getTileOffsets(tileN: number): TileOffset[] {
  if (tileN <= 1) return [{ ox: 0, oz: 0, isPrimary: true }];
  const out: TileOffset[] = [];
  const half = Math.floor(tileN / 2);
  for (let tz = 0; tz < tileN; tz++) {
    for (let tx = 0; tx < tileN; tx++) {
      const ix = tx - half, iz = tz - half;
      out.push({ ox: ix * TILE_STRIDE_X, oz: iz * TILE_STRIDE_Z, isPrimary: ix === 0 && iz === 0 });
    }
  }
  return out;
}

function projectPoly(pts: ReadonlyArray<Vec2>, y: number, ox: number, oz: number, cam: CameraState, lw: number, lh: number): { x: number; y: number }[] {
  const out = new Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const [lx, ly] = worldToLogical(pts[i][0] + ox, y, pts[i][1] + oz, cam, lw, lh);
    out[i] = { x: lx, y: ly };
  }
  return out;
}

function ribbonPolygon(line: ReadonlyArray<Vec2>, halfW: number): Vec2[] {
  const left: Vec2[] = [], right: Vec2[] = [];
  for (let i = 0; i < line.length; i++) {
    const prev = line[Math.max(0, i - 1)], next = line[Math.min(line.length - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[1] - prev[1], len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    left.push([line[i][0] + nx * halfW, line[i][1] + nz * halfW]);
    right.push([line[i][0] - nx * halfW, line[i][1] - nz * halfW]);
  }
  return left.concat(right.reverse());
}

function grassPixel(wx: number, wz: number, px: number, py: number, tone: 'meadow' | 'green' | 'garden'): RGBA {
  const n1 = Math.sin(wx * 0.08 + wz * 0.045) * 0.5 + 0.5;
  const n2 = Math.cos(wx * 0.13 - wz * 0.10 + 1.4) * 0.5 + 0.5;
  const speck = hash2(Math.floor(wx * 3.0), Math.floor(wz * 3.0), 77);
  const v = n1 * 0.42 + n2 * 0.28 + speck * 0.22 + hash2(px, py, 19) * 0.08 + (bayer4(px, py) - 0.5) * 0.12;
  if (tone === 'green') return PAL.greenLawn[clamp(Math.floor(v * 3.7), 0, 3)];
  if (tone === 'garden') return v > 0.64 ? PAL.gardenGrassLight : v < 0.34 ? PAL.gardenGrassDark : PAL.gardenGrass;
  return PAL.grass[clamp(Math.floor((v + 0.06) * 5.1), 0, 5)];
}

function roadPixel(wx: number, wz: number, px: number, py: number, isLane: boolean): RGBA {
  const h = hash2(Math.floor(wx * 3.5), Math.floor(wz * 3.5), isLane ? 303 : 202);
  let rut = 0;
  if (!isLane) {
    const dz = Math.abs(wz - 60);
    if (Math.abs(dz - 1.35) < 0.55) rut = -0.18;
    else if (dz < 0.45) rut = 0.08;
    else if (dz > 2.75) rut = -0.14;
  } else {
    const dx = Math.abs(wx - 60);
    if (Math.abs(dx - 1.05) < 0.45) rut = -0.16;
    else if (dx < 0.35) rut = 0.09;
  }
  const ramp = isLane ? PAL.lane : PAL.road;
  const t = 0.48 + (h - 0.5) * 0.32 + (hash2(px, py, 41) - 0.5) * 0.14 + rut + (bayer4(px, py) - 0.5) * 0.10;
  return ramp[clamp(Math.floor(t * ramp.length), 0, ramp.length - 1)];
}

function footwayPixel(wx: number, wz: number, px: number, py: number): RGBA {
  const gx = wx * 0.72, gz = wz * 0.72, row = Math.floor(gz), col = Math.floor(gx + (row & 1) * 0.5);
  const seam = (gx + (row & 1) * 0.5 - col) < 0.08 || (gz - row) < 0.08;
  const fine = hash2(px, py, 63);
  if (seam && fine > 0.3) return PAL.footway[1];
  return PAL.footway[clamp(Math.floor((0.52 + (hash2(col, row, 511) - 0.5) * 0.24 + (fine - 0.5) * 0.08) * 4.5), 1, 4)];
}

function gravelPixel(wx: number, wz: number, px: number, py: number): RGBA {
  const v = hash2(Math.floor(wx * 5), Math.floor(wz * 5), 809) * 0.62 + hash2(px, py, 811) * 0.38;
  return PAL.gravel[clamp(Math.floor(v * PAL.gravel.length), 0, PAL.gravel.length - 1)];
}

function paintParcelSurface(
  surf: PixelSurface, parcel: ParcelDef, ox: number, oz: number,
  cam: CameraState, r05State: LifecycleStateId, isPrimary: boolean
): void {
  const y = FIXTURE.terrain.valleyElevation, bd = -14000;
  const poly = projectPoly(rectToPolygon(parcel), y, ox, oz, cam, surf.w, surf.h);
  const isR05 = isPrimary && parcel.id === 'R05';
  const bldg = FIXTURE.buildings.find((b) => b.parcelId === parcel.id);
  const st: LifecycleStateId = isR05 ? r05State : bldg?.state ?? 'established';

  if (parcel.use === 'public') {
    if (parcel.id === 'G01') {
      surf.fillPoly(poly, (px, py) => {
        const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, y, cam, surf.w, surf.h);
        return { c: grassPixel(wx - ox, wz - oz, px, py, 'green'), mat: Mat.Terrain, nrm: Nrm.Up, d: bd };
      }, 0, false);
    }
    return;
  }
  if (parcel.use === 'mill') {
    const yard: Rect = { minX: parcel.minX, maxX: 110, minZ: parcel.minZ, maxZ: parcel.maxZ };
    surf.fillPoly(projectPoly(rectToPolygon(yard), y, ox, oz, cam, surf.w, surf.h), (px, py) => {
      const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, y, cam, surf.w, surf.h);
      const c = hash2(Math.floor(wx * 2.5), Math.floor(wz * 2.5), 901) > 0.72 ? PAL.stone[3] : gravelPixel(wx - ox, wz - oz, px, py);
      return { c, mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 2 };
    }, 0, false);
    return;
  }
  if (parcel.use === 'shop' || parcel.use === 'workshop') {
    surf.fillPoly(poly, (px, py) => {
      const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, y, cam, surf.w, surf.h);
      const lwx = wx - ox, lwz = wz - oz;
      const isPaved = parcel.use === 'shop' ? lwz > 49.5 : lwz > 45 || (lwx > 81 && lwx < 90);
      const c = isPaved ? (parcel.use === 'shop' ? footwayPixel(lwx, lwz, px, py) : gravelPixel(lwx, lwz, px, py)) : grassPixel(lwx, lwz, px, py, 'garden');
      return { c, mat: isPaved && parcel.use === 'shop' ? Mat.Footway : Mat.Terrain, nrm: Nrm.Up, d: bd + 2 };
    }, 0, false);
    return;
  }
  surf.fillPoly(poly, (px, py) => {
    const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, y, cam, surf.w, surf.h);
    const lwx = wx - ox, lwz = wz - oz;
    const h = hash2(Math.floor(lwx * 5.0), Math.floor(lwz * 5.0), parcel.minX * 13 + parcel.minZ);
    const fine = hash2(px, py, parcel.minX * 7 + parcel.minZ);
    const dither = (bayer4(px, py) - 0.5) * 0.2;
    if (st === 'new') {
      const edge = Math.min(lwx - parcel.minX, parcel.maxX - lwx, lwz - parcel.minZ, parcel.maxZ - lwz);
      if (edge < 1.1 && h > 0.42) return { c: grassPixel(lwx, lwz, px, py, 'garden'), mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 1 };
      const furrow = Math.sin(lwx * 3.8 + h * 1.4) * 0.14;
      const si = clamp(Math.floor((h * 0.5 + fine * 0.35 + furrow + dither + 0.12) * PAL.bareSoil.length), 0, PAL.bareSoil.length - 1);
      return { c: PAL.bareSoil[si], mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 1 };
    }
    if (st === 'vacant') {
      const patch = Math.sin(lwx * 0.55) * Math.cos(lwz * 0.48) * 0.5 + 0.5;
      const v = patch * 0.52 + h * 0.32 + fine * 0.16 + dither * 0.8;
      const c = v > 0.72 ? PAL.overgrownWeed[3] : v > 0.48 ? PAL.overgrownWeed[2] : v > 0.26 ? PAL.overgrownWeed[1] : PAL.overgrownWeed[0];
      return { c, mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 1 };
    }
    let c = grassPixel(lwx, lwz, px, py, 'garden');
    if (st === 'expanded' && ((Math.floor(lwx * 0.85) & 1) === 0)) c = mixColor(c, PAL.gardenGrassLight, 0.2);
    return { c, mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 1 };
  }, 0, false);
}

function paintGardenBeds(surf: PixelSurface, cam: CameraState, ox: number, oz: number, r05State: LifecycleStateId, isPrimary: boolean): void {
  const y = FIXTURE.terrain.valleyElevation, bd = -13900;
  const geoms = allBuildingGeometries();
  for (let i = 0; i < geoms.length; i++) {
    const g = geoms[i], b = FIXTURE.buildings[i];
    const st: LifecycleStateId = isPrimary && b.id === 'R05' ? r05State : b.state;
    surf.fillPoly(projectPoly(rectToPolygon(g.frontPath), y, ox, oz, cam, surf.w, surf.h), (px, py) => {
      const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, y, cam, surf.w, surf.h);
      const lwx = wx - ox, lwz = wz - oz;
      if (st === 'vacant') {
        if (hash2(Math.floor(lwx * 3.5), Math.floor(lwz * 3.5), b.seed + 7) > 0.65) {
          return { c: PAL.overgrownWeed[1], mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 4 };
        }
        return { c: mixColor(gravelPixel(lwx, lwz, px, py), PAL.moss[1], 0.38), mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 4 };
      }
      return { c: b.family === 'shopfront' ? footwayPixel(lwx, lwz, px, py) : gravelPixel(lwx, lwz, px, py), mat: Mat.Footway, nrm: Nrm.Up, d: bd + 4 };
    }, 0, false);

    if (b.family === 'mill' || b.family === 'workshop' || b.family === 'shopfront' || st === 'new') continue;
    const fp = g.footprint, isExp = st === 'expanded' || st === 'vacant';
    const shedRect = g.additionsForState(st).garden_shed;
    if (shedRect) {
      const padRect: Rect = { minX: shedRect.minX - 0.55, maxX: shedRect.maxX + 0.55, minZ: shedRect.minZ - 0.55, maxZ: shedRect.maxZ + 0.55 };
      surf.fillPoly(projectPoly(rectToPolygon(padRect), y, ox, oz, cam, surf.w, surf.h), (px, py) => {
        const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, y, cam, surf.w, surf.h);
        const c = st === 'vacant' ? mixColor(gravelPixel(wx - ox, wz - oz, px, py), PAL.moss[0], 0.42) : gravelPixel(wx - ox, wz - oz, px, py);
        return { c, mat: Mat.Footway, nrm: Nrm.Up, d: bd + 3 };
      }, 0, false);
    }
    const beds: Rect[] = [];
    if (g.frontEdge === 'north') {
      beds.push({ minX: fp.minX + 0.4, maxX: fp.minX + 3.2, minZ: fp.minZ - 1.3, maxZ: fp.minZ - 0.3 });
      beds.push({ minX: fp.maxX - 3.2, maxX: fp.maxX - 0.4, minZ: fp.minZ - 1.3, maxZ: fp.minZ - 0.3 });
      beds.push({ minX: fp.minX + 0.6, maxX: fp.maxX - 0.6, minZ: fp.maxZ + 0.4, maxZ: fp.maxZ + 1.5 });
      if (isExp) beds.push({ minX: fp.minX + 1.2, maxX: fp.minX + 5.8, minZ: fp.maxZ + 3.8, maxZ: fp.maxZ + 6.4 });
    } else if (g.frontEdge === 'south') {
      beds.push({ minX: fp.minX + 0.5, maxX: fp.maxX - 0.5, minZ: fp.maxZ + 0.4, maxZ: fp.maxZ + 1.4 });
    }
    beds.forEach((br, bi) => {
      surf.fillPoly(projectPoly(rectToPolygon(br), y, ox, oz, cam, surf.w, surf.h), (px, py) => {
        const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, y, cam, surf.w, surf.h);
        const h = hash2(Math.floor((wx - ox) * 6), Math.floor((wz - oz) * 6), b.seed * 31 + bi);
        if (st === 'vacant') return { c: h > 0.62 ? PAL.overgrownWeed[2] : h > 0.28 ? PAL.overgrownWeed[0] : PAL.bareSoil[0], mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 5 };
        if (h > 0.80) return { c: PAL.flowers[Math.floor(hash2(px, py, b.seed + bi) * PAL.flowers.length)], mat: Mat.Foliage, nrm: Nrm.LeafTop, d: bd + 6 };
        if (h > 0.46) return { c: h > 0.66 ? PAL.hedge[3] : PAL.hedge[2], mat: Mat.Foliage, nrm: Nrm.LeafTop, d: bd + 5 };
        return { c: PAL.bareSoil[h > 0.2 ? 1 : 0], mat: Mat.Terrain, nrm: Nrm.Up, d: bd + 4 };
      }, 0, false);
    });
  }
}

/**
 * Render static terrain + roads + parcels and return pre-indexed water pixel list
 * so every subsequent animation frame updates water in < 0.4ms instead of scanning 2M pixels!
 */
export function renderStaticGround(
  surf: PixelSurface, cam: CameraState, tileN: number, r05State: LifecycleStateId
): WaterPixel[] {
  const zp = ZOOM_PRESETS[cam.zoomIdx];
  const valleyY = FIXTURE.terrain.valleyElevation, waterY = FIXTURE.terrain.river.waterY;
  const { halfWidth, bankOuterRadius } = FIXTURE.terrain.river;
  const tiles = getTileOffsets(tileN);
  const w = surf.w, h = surf.h;
  const waterPixels: WaterPixel[] = [];

  surf.clear(PAL.bgDeep, packMeta(Mat.Empty, Nrm.Unlit), -32000);
  const minXBound = tileN > 1 ? -100 - Math.floor(tileN / 2) * TILE_STRIDE_X : FIXTURE.terrain.bounds.minX;
  const maxXBound = tileN > 1 ? 220 + Math.floor(tileN / 2) * TILE_STRIDE_X : FIXTURE.terrain.bounds.maxX;
  const minZBound = tileN > 1 ? -100 - Math.floor(tileN / 2) * TILE_STRIDE_Z : FIXTURE.terrain.bounds.minZ;
  const maxZBound = tileN > 1 ? 200 + Math.floor(tileN / 2) * TILE_STRIDE_Z : FIXTURE.terrain.bounds.maxZ;
  const isHillMode = tileN <= 1;

  // 1. Base valley ground + riverbanks + sunken river + smooth analytic hill contours!
  for (let py = 0; py < h; py++) {
    const rowOff = py * w;
    for (let px = 0; px < w; px++) {
      const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, valleyY, cam, w, h);
      if (wx < minXBound || wx > maxXBound || wz < minZBound || wz > maxZBound) continue;
      const dRiv = distToRiver(wx, wz);
      if (isHillMode && dRiv < bankOuterRadius + 1.5) {
        const [rwx, rwz] = logicalToWorldAtY(px + 0.5, py + 0.5, waterY, cam, w, h);
        const dW = distToRiver(rwx, rwz);
        if (dW < halfWidth && dRiv < halfWidth + 3.6) {
          const edge = dW / halfWidth;
          const wi = edge > 0.86 ? 4 : edge > 0.70 ? 3 : edge > 0.44 ? 2 : edge > 0.2 ? 1 : 0;
          const idx = rowOff + px;
          surf.rgba[idx] = PAL.water[wi]; surf.meta[idx] = packMeta(Mat.Water, Nrm.Water); surf.depth[idx] = -20000;
          waterPixels.push({ idx, wx: rwx, wz: rwz, edge, px, py });
          continue;
        }
        let hitBank = false;
        const steps = zp.s >= 8 ? 7 : 5;
        for (let st = 1; st <= steps; st++) {
          const frac = st / steps;
          const [bwx, bwz] = logicalToWorldAtY(px + 0.5, py + 0.5, valleyY * (1 - frac) + waterY * frac, cam, w, h);
          const db = distToRiver(bwx, bwz);
          if (db >= halfWidth && db <= bankOuterRadius && Math.abs(db - (bankOuterRadius - (bankOuterRadius - halfWidth) * frac)) < (bankOuterRadius - halfWidth) / steps + 0.6) {
            const c = frac > 0.84 && hash2(Math.floor(bwx * 2), Math.floor(bwz * 2), 401) > 0.45
              ? PAL.stone[2] : frac > 0.62 ? PAL.riverBankMud[frac > 0.8 ? 0 : 1] : frac > 0.35 ? PAL.grass[1] : PAL.grass[2];
            surf.rgba[rowOff + px] = c;
            surf.meta[rowOff + px] = packMeta(Mat.Terrain, bwx > riverCenterXAtZ(bwz) ? Nrm.RoofSlopeW : Nrm.RoofSlopeE);
            surf.depth[rowOff + px] = -18000 + Math.round((1 - frac) * 2000);
            hitBank = true; break;
          }
        }
        if (hitBank) continue;
      }

      if (!isHillMode || dRiv >= bankOuterRadius) {
        let c = grassPixel(wx, wz, px, py, 'meadow');
        let nrm: Nrm = Nrm.Up;
        if (isHillMode) {
          const hh = heightAt(wx, wz);
          if (hh > valleyY + 0.15) {
            // Smooth continuous painted elevation contours (zero blocky gaps!)
            const elev = hh - valleyY;
            const band = Math.floor(elev / 2.2);
            const frac = (elev % 2.2) / 2.2;
            const base = band >= 5 ? PAL.hillGrassDeep : band >= 3 ? PAL.hillGrassLow : band >= 1 ? PAL.hillGrassMid : PAL.hillGrassHi;
            c = mixColor(c, base, 0.72);
            if (frac < 0.08) c = mixColor(c, PAL.grass[0], 0.32); // crisp subtle topo terrace line
            const gx = heightAt(wx + 2, wz) - heightAt(wx - 2, wz);
            const gz = heightAt(wx, wz + 2) - heightAt(wx, wz - 2);
            nrm = gx > 0.35 ? Nrm.RoofSlopeW : gx < -0.35 ? Nrm.RoofSlopeE : gz > 0.35 ? Nrm.RoofSlopeN : gz < -0.35 ? Nrm.RoofSlopeS : Nrm.Up;
          }
        }
        surf.rgba[rowOff + px] = c;
        surf.meta[rowOff + px] = packMeta(Mat.Terrain, nrm);
        surf.depth[rowOff + px] = -15000;
      } else {
        const c = smoothstep(halfWidth, bankOuterRadius, dRiv) < 0.45 ? PAL.riverBankMud[1] : grassPixel(wx, wz, px, py, 'meadow');
        surf.rgba[rowOff + px] = c; surf.meta[rowOff + px] = packMeta(Mat.Terrain, Nrm.Up); surf.depth[rowOff + px] = -15200;
      }
    }
  }

  // 2. Per-tile roads, footways, kerbs, driveways, parcels, paths
  const mainPoly = carriagewayPolygon();
  const fwPolys = footwayPolygons();
  const greenPaths = publicGreenPaths();
  const riverPath = riversideFootpath();
  const kerbDropPx = Math.max(1, Math.round(0.2 * zp.vScale));

  for (const tile of tiles) {
    const { ox, oz, isPrimary } = tile;
    const [tx, ty] = worldToLogical(70 + ox, valleyY, 60 + oz, cam, w, h);
    const rad = (TILE_STRIDE_X + TILE_STRIDE_Z) * zp.s * 0.75;
    if (tx + rad < -80 || tx - rad > w + 80 || ty + rad < -80 || ty - rad > h + 80) continue;

    for (const parcel of FIXTURE.parcels) paintParcelSurface(surf, parcel, ox, oz, cam, r05State, isPrimary);
    for (const gp of [...greenPaths, riverPath]) {
      surf.fillPoly(projectPoly(ribbonPolygon(gp, 0.72), valleyY, ox, oz, cam, w, h), (px, py) => {
        const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, valleyY, cam, w, h);
        const hv = hash2(Math.floor((wx - ox) * 4), Math.floor((wz - oz) * 4), 312);
        const c = hv > 0.72 ? PAL.footway[3] : hv < 0.2 ? PAL.gravel[1] : gravelPixel(wx - ox, wz - oz, px, py);
        return { c, mat: Mat.Footway, nrm: Nrm.Up, d: -13920 };
      }, 0, false);
    }
    for (const drv of FIXTURE.roads.driveways) {
      surf.fillPoly(projectPoly(rectToPolygon(drv.rect), valleyY, ox, oz, cam, w, h), (px, py) => {
        const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, valleyY, cam, w, h);
        return { c: gravelPixel(wx - ox, wz - oz, px, py), mat: Mat.Road, nrm: Nrm.Up, d: -13880 };
      }, 0, false);
    }
    paintGardenBeds(surf, cam, ox, oz, r05State, isPrimary);

    for (const fw of fwPolys) {
      const fPts = projectPoly(fw.polygon, valleyY, ox, oz, cam, w, h);
      surf.fillPoly(fPts.map((p) => ({ x: p.x, y: p.y + kerbDropPx })), () => ({ c: PAL.footway[0], mat: Mat.Stone, nrm: Nrm.SouthWall, d: -13810 }), 0, false);
      surf.fillPoly(fPts, (px, py) => {
        const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, valleyY, cam, w, h);
        return { c: footwayPixel(wx - ox, wz - oz, px, py), mat: Mat.Footway, nrm: Nrm.Up, d: -13800 };
      }, 0, false);
      for (let i = 0; i < fPts.length; i++) {
        const a = fPts[i], b = fPts[(i + 1) % fPts.length];
        surf.drawLine(a.x, a.y, b.x, b.y, PAL.footway[4], Mat.Stone, Nrm.Up, -13795, -13795, 0);
      }
    }

    const cPts = projectPoly(mainPoly, valleyY, ox, oz, cam, w, h);
    surf.fillPoly(cPts, (px, py) => {
      const [wx, wz] = logicalToWorldAtY(px + 0.5, py + 0.5, valleyY, cam, w, h);
      const lwx = wx - ox, lwz = wz - oz;
      const isLane = Math.abs(lwx - 60) < 2.6 && (lwz < 56.2 || lwz > 63.8);
      // Subtle crosswalk stone setts at intersection X1 without an artificial round disc
      const isCross = (Math.abs(lwx - 55.6) < 0.65 || Math.abs(lwx - 64.4) < 0.65) && Math.abs(lwz - 60) < 3.0 && (Math.floor(lwz * 1.6) & 1) === 0;
      return { c: isCross ? PAL.footway[2] : roadPixel(lwx, lwz, px, py, isLane), mat: isCross ? Mat.Stone : Mat.Road, nrm: Nrm.Up, d: -13805 };
    }, 0, false);
    for (let i = 0; i < cPts.length; i++) {
      const a = cPts[i], b = cPts[(i + 1) % cPts.length];
      surf.drawLine(a.x, a.y, b.x, b.y, PAL.road[0], Mat.Road, Nrm.Up, -13796, -13796, 0);
    }
  }

  // 3. Cutaway earth plinth rim on SE exposed edges
  if (isHillMode) {
    const thick = Math.max(8, Math.round(4.0 * zp.vScale));
    for (const [a, b, nrm] of [
      [[maxXBound, minZBound], [maxXBound, maxZBound], Nrm.EastWall],
      [[minXBound, maxZBound], [maxXBound, maxZBound], Nrm.SouthWall],
    ] as [Vec2, Vec2, Nrm][]) {
      const pa = worldToLogical(a[0], valleyY, a[1], cam, w, h);
      const pb = worldToLogical(b[0], valleyY, b[1], cam, w, h);
      surf.fillQuadUV(
        { x: pa[0], y: pa[1] }, { x: pb[0], y: pb[1] },
        { x: pb[0], y: pb[1] + thick }, { x: pa[0], y: pa[1] + thick },
        -16000, -16000, -16000, -16000,
        (px, py, _u, v) => ({
          c: v < 0.28 ? PAL.earthSideA : v < 0.62 ? PAL.earthSideB : hash2(px, py, 97) > 0.8 ? PAL.earthStone : PAL.earthDeep,
          mat: Mat.Stone, nrm,
        }), 0, false
      );
    }
  }
  return waterPixels;
}

/** Update ONLY pre-indexed river pixels (typically 20k–50k instead of 2M!). */
export function paintAnimatedWaterFast(
  surf: PixelSurface, waterPixels: ReadonlyArray<WaterPixel>, elapsed: number, tileN: number
): void {
  if (tileN > 1 || waterPixels.length === 0) return;
  const drift = elapsed * 2.1;
  for (let i = 0; i < waterPixels.length; i++) {
    const wp = waterPixels[i];
    const wave1 = Math.sin((wp.wz - drift) * 0.85 + Math.sin(wp.wx * 0.5) * 1.4);
    const wave2 = Math.cos((wp.wz - drift * 1.45) * 1.7 + wp.wx * 0.9);
    const sparkle = hash2(wp.px, Math.floor(wp.py - drift * 2.2), 221);
    const pierWake = Math.hypot(wp.wx - 123, wp.wz - 62.6) < 2.2 && wp.wz > 60.0;
    const wheelFoam = Math.hypot(wp.wx - 116.3, wp.wz - 32.0) < 2.5 && wave2 > 0.25 && sparkle > 0.45;
    const bankFoam = wp.edge > 0.89 && wave1 > 0.45;
    if (wheelFoam || (pierWake && wave1 > 0.12 && sparkle > 0.35) || bankFoam) {
      surf.rgba[wp.idx] = PAL.water[5];
    } else if (wave1 > 0.72 && wave2 > 0.35 && sparkle > 0.55) {
      surf.rgba[wp.idx] = PAL.water[4];
    } else if (wave1 > 0.45 && sparkle > 0.72) {
      surf.rgba[wp.idx] = PAL.water[3];
    } else {
      surf.rgba[wp.idx] = wp.edge > 0.82 ? PAL.water[3] : wp.edge > 0.5 ? PAL.water[2] : wp.edge > 0.25 ? PAL.water[1] : PAL.water[0];
    }
  }
}
