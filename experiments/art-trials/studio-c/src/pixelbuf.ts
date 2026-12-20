/** Aligned pixel-art framebuffer & crisp software rasterizer with dirty-rect restore. */
import { Mat, Nrm, RGBA, darkenColor } from './palette';

export function packMeta(mat: Mat, nrm: Nrm): number { return ((nrm & 15) << 4) | (mat & 15); }
export interface Point2 { x: number; y: number; }
export interface DirtyRect { x0: number; y0: number; x1: number; y1: number; }
export type PixelShaderFn = (px: number, py: number, u: number, v: number) => { c: RGBA; mat: Mat; nrm: Nrm } | null;

export class PixelSurface {
  readonly w: number;
  readonly h: number;
  readonly rgba: Uint32Array;
  readonly meta: Uint8Array;
  readonly depth: Int16Array;
  readonly pickId: Uint16Array;

  constructor(w: number, h: number) {
    this.w = w | 0;
    this.h = h | 0;
    const len = this.w * this.h;
    this.rgba = new Uint32Array(len);
    this.meta = new Uint8Array(len);
    this.depth = new Int16Array(len);
    this.pickId = new Uint16Array(len);
    this.depth.fill(-32000);
  }

  clear(fillRgba = 0, fillMeta = 0, fillDepth = -32000): void {
    this.rgba.fill(fillRgba); this.meta.fill(fillMeta);
    this.depth.fill(fillDepth); this.pickId.fill(0);
  }

  copyFrom(src: PixelSurface): void {
    this.rgba.set(src.rgba); this.meta.set(src.meta);
    this.depth.set(src.depth); this.pickId.set(src.pickId);
  }

  /** Restore a single rectangular patch of rgba/meta/pickId from a cached surface (fast!). */
  restoreRect(src: PixelSurface, x0: number, y0: number, x1: number, y1: number): void {
    const cx0 = Math.max(0, x0 | 0), cy0 = Math.max(0, y0 | 0);
    const cx1 = Math.min(this.w, x1 | 0), cy1 = Math.min(this.h, y1 | 0);
    if (cx0 >= cx1 || cy0 >= cy1) return;
    for (let y = cy0; y < cy1; y++) {
      const start = y * this.w + cx0, end = y * this.w + cx1;
      this.rgba.set(src.rgba.subarray(start, end), start);
      this.meta.set(src.meta.subarray(start, end), start);
      this.pickId.set(src.pickId.subarray(start, end), start);
    }
  }

  setPx(x: number, y: number, c: RGBA, mat: Mat, nrm: Nrm, d: number, pick = 0, depthTest = true): void {
    const ix = x | 0, iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h || (c >>> 24) === 0) return;
    const idx = iy * this.w + ix;
    const qd = d < -31999 ? -31999 : d > 31999 ? 31999 : d | 0;
    if (depthTest && qd < this.depth[idx]) return;
    this.rgba[idx] = c; this.meta[idx] = packMeta(mat, nrm); this.depth[idx] = qd;
    if (pick > 0) this.pickId[idx] = pick;
  }

  darkenShadowPx(x: number, y: number, factor: number, maxDepth = 32000): void {
    const ix = x | 0, iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const idx = iy * this.w + ix;
    const cur = this.rgba[idx];
    if ((cur >>> 24) === 0 || this.depth[idx] > maxDepth) return;
    const mat = this.meta[idx] & 15;
    if (mat === Mat.LitWindow || mat === Mat.LampGlow || mat === Mat.Water) return;
    this.rgba[idx] = darkenColor(cur, factor);
  }

  drawLine(x0: number, y0: number, x1: number, y1: number, c: RGBA, mat: Mat, nrm: Nrm, d0: number, d1 = d0, pick = 0): void {
    let ix0 = Math.round(x0), iy0 = Math.round(y0);
    const ix1 = Math.round(x1), iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0), dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1, sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    const steps = Math.max(1, Math.max(dx, dy));
    for (let step = 0; ; step++) {
      this.setPx(ix0, iy0, c, mat, nrm, Math.round(d0 + (d1 - d0) * (step / steps)), pick);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err << 1;
      if (e2 > -dy) { err -= dy; ix0 += sx; }
      if (e2 < dx) { err += dx; iy0 += sy; }
    }
  }

  fillPoly(
    pts: ReadonlyArray<{ x: number; y: number }>,
    shader: (px: number, py: number) => { c: RGBA; mat: Mat; nrm: Nrm; d: number } | null,
    pick = 0, depthTest = true
  ): void {
    if (pts.length < 3) return;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].y < minY) minY = pts[i].y;
      if (pts[i].y > maxY) maxY = pts[i].y;
    }
    const yStart = Math.max(0, Math.floor(minY)), yEnd = Math.min(this.h - 1, Math.ceil(maxY));
    const xs: number[] = [];
    for (let py = yStart; py <= yEnd; py++) {
      xs.length = 0;
      const sy = py + 0.5;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const yi = pts[i].y, yj = pts[j].y;
        if ((yi <= sy && yj > sy) || (yj <= sy && yi > sy)) xs.push(pts[i].x + ((sy - yi) / (yj - yi)) * (pts[j].x - pts[i].x));
      }
      if (xs.length < 2) continue;
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.max(0, Math.floor(xs[k])), x1 = Math.min(this.w - 1, Math.ceil(xs[k + 1]) - 1);
        for (let px = x0; px <= x1; px++) {
          const res = shader(px, py);
          if (res) this.setPx(px, py, res.c, res.mat, res.nrm, res.d, pick, depthTest);
        }
      }
    }
  }

  fillQuadUV(
    p00: Point2, p10: Point2, p11: Point2, p01: Point2,
    d00: number, d10: number, d11: number, d01: number,
    shader: PixelShaderFn, pick = 0, depthTest = true
  ): void {
    const ux = p10.x - p00.x, uy = p10.y - p00.y, vx = p01.x - p00.x, vy = p01.y - p00.y;
    const det = ux * vy - uy * vx;
    const useAffine = Math.abs(det) > 0.01;
    const minX = Math.max(0, Math.floor(Math.min(p00.x, p10.x, p11.x, p01.x)));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(p00.x, p10.x, p11.x, p01.x)));
    const minY = Math.max(0, Math.floor(Math.min(p00.y, p10.y, p11.y, p01.y)));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(p00.y, p10.y, p11.y, p01.y)));
    const poly = [p00, p10, p11, p01];
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const cx = px + 0.5, cy = py + 0.5;
        let inside = false;
        for (let i = 0, j = 3; i < 4; j = i++) {
          const yi = poly[i].y, yj = poly[j].y;
          if ((yi > cy) !== (yj > cy) && cx < ((poly[j].x - poly[i].x) * (cy - yi)) / (yj - yi) + poly[i].x) inside = !inside;
        }
        if (!inside) continue;
        let u = 0, v = 0;
        if (useAffine) {
          const dx = cx - p00.x, dy = cy - p00.y;
          u = (dx * vy - dy * vx) / det; v = (ux * dy - uy * dx) / det;
        }
        const uc = u < 0 ? 0 : u > 1 ? 1 : u, vc = v < 0 ? 0 : v > 1 ? 1 : v;
        const d = Math.round((d00 + (d10 - d00) * uc) + ((d01 + (d11 - d01) * uc) - (d00 + (d10 - d00) * uc)) * vc);
        const res = shader(px, py, uc, vc);
        if (res) this.setPx(px, py, res.c, res.mat, res.nrm, d, pick, depthTest);
      }
    }
  }

  fillEllipse(
    cx: number, cy: number, rx: number, ry: number,
    shader: (px: number, py: number, nx: number, ny: number) => { c: RGBA; mat: Mat; nrm: Nrm; d: number } | null,
    pick = 0, depthTest = true
  ): void {
    const x0 = Math.max(0, Math.floor(cx - rx - 1)), x1 = Math.min(this.w - 1, Math.ceil(cx + rx + 1));
    const y0 = Math.max(0, Math.floor(cy - ry - 1)), y1 = Math.min(this.h - 1, Math.ceil(cy + ry + 1));
    const irx = 1 / Math.max(0.5, rx), iry = 1 / Math.max(0.5, ry);
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const nx = (px + 0.5 - cx) * irx, ny = (py + 0.5 - cy) * iry;
        if (nx * nx + ny * ny > 1) continue;
        const res = shader(px, py, nx, ny);
        if (res) this.setPx(px, py, res.c, res.mat, res.nrm, res.d, pick, depthTest);
      }
    }
  }

  applySelOut(factor = 0.34): void {
    const { w, h, rgba, meta } = this;
    const copy = new Uint32Array(rgba);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if ((copy[idx] >>> 24) === 0) continue;
        const t = y === 0 || (copy[idx - w] >>> 24) === 0;
        const l = x === 0 || (copy[idx - 1] >>> 24) === 0;
        const r = x === w - 1 || (copy[idx + 1] >>> 24) === 0;
        const b = y === h - 1 || (copy[idx + w] >>> 24) === 0;
        if (!t && !l && !r && !b) continue;
        const mat = meta[idx] & 15;
        if (mat === Mat.LitWindow || mat === Mat.LampGlow || mat === Mat.Smoke) continue;
        rgba[idx] = darkenColor(copy[idx], b ? factor * 1.12 : factor * 0.8);
      }
    }
  }

  blit(src: PixelSurface, ox: number, oy: number, pickOverride = 0): void {
    const ix = ox | 0, iy = oy | 0;
    const x0 = Math.max(0, -ix), y0 = Math.max(0, -iy);
    const x1 = Math.min(src.w, this.w - ix), y1 = Math.min(src.h, this.h - iy);
    if (x0 >= x1 || y0 >= y1) return;
    for (let sy = y0; sy < y1; sy++) {
      const sRow = sy * src.w, dRow = (sy + iy) * this.w + ix;
      for (let sx = x0; sx < x1; sx++) {
        const c = src.rgba[sRow + sx];
        if ((c >>> 24) === 0) continue;
        const di = dRow + sx;
        this.rgba[di] = c; this.meta[di] = src.meta[sRow + sx];
        const pk = pickOverride || src.pickId[sRow + sx];
        if (pk > 0) this.pickId[di] = pk;
      }
    }
  }
}

export interface SpriteBox { surface: PixelSurface; anchorX: number; anchorY: number; }
