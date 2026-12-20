/**
 * Studio C pixel-art scene renderer with static scene bake + ultra-fast water index &
 * dynamic-layer compositing so even `far` @ 1920x1080 runs cleanly at high FPS!
 */
import { BuildingDef, FIXTURE, LifecycleStateId, ParcelDef, TreeItem, Vec2, distToRiver, heightAt, mulberry32 } from '../../fixture/fixture';
import { BuildingGeometry, allBuildingGeometries, pointInRect } from '../../fixture/geometry';
import { CameraState, ZOOM_PRESETS, isoDepth, worldToLogical } from './iso';
import { buildBridgeSprite, buildBuildingSprite, buildShedSprite } from './buildings';
import { LightPoint, PixelLightingCompositor } from './lighting';
import { Mat, Nrm, PAL } from './palette';
import { PixelSurface, SpriteBox } from './pixelbuf';
import {
  buildBenchSprite, buildConstructionPropsSprite, buildLampSprite, buildNoticeBoardSprite,
  buildSignaturePropSprite, buildTreeSprite, drawAnimatedWaterwheel, drawBoundarySegment,
  drawHandcartPixel, drawPersonPixel, drawSmokePuff,
} from './props';
import { WaterPixel, getTileOffsets, paintAnimatedWaterFast, renderStaticGround } from './terrain';

interface DrawableItem { depth: number; draw: (surf: PixelSurface) => void; }

function interpolatePathPingPong(path: ReadonlyArray<Vec2>, speed: number, elapsed: number, loop = false): Vec2 {
  if (path.length <= 1) return path[0] ?? [0, 0];
  const lens: number[] = [];
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) { const d = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); lens.push(d); total += d; }
  if (total < 1e-4) return path[0];
  let dist = elapsed * speed;
  if (loop) dist = ((dist % total) + total) % total;
  else { const cyc = total * 2; dist = ((dist % cyc) + cyc) % cyc; if (dist > total) dist = cyc - dist; }
  let acc = 0;
  for (let i = 0; i < lens.length; i++) {
    if (acc + lens[i] >= dist || i === lens.length - 1) {
      const t = lens[i] > 0 ? (dist - acc) / lens[i] : 0;
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t];
    }
    acc += lens[i];
  }
  return path[path.length - 1];
}

function generateForestTrees(): TreeItem[] {
  const out: TreeItem[] = [], { river, forestZones, bounds } = FIXTURE.terrain, occ = allBuildingGeometries();
  for (const fz of forestZones) {
    const rng = mulberry32(fz.seed), count = Math.floor(fz.density * 38);
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng());
      const x = fz.cx + Math.cos(a) * fz.rx * r, z = fz.cz + Math.sin(a) * fz.rz * r;
      if (x < bounds.minX + 3 || x > bounds.maxX - 3 || z < bounds.minZ + 3 || z > bounds.maxZ - 3) continue;
      if (Math.abs(z - 60) < 9.5 || (Math.abs(x - 60) < 7.5 && z > 0 && z < 122) || distToRiver(x, z) < river.halfWidth + 4.8) continue;
      if (FIXTURE.parcels.some((p) => pointInRect(x, z, p, 3.0)) || occ.some((g) => pointInRect(x, z, g.footprint, 4.0))) continue;
      const alder = fz.species === 'alder_willow';
      out.push({ id: `${fz.id}_${i}`, kind: alder ? 'willow' : rng() > 0.35 ? 'oak' : 'street_lime', x, z,
        height: alder ? 9 + rng() * 3.5 : 10 + rng() * 7, crownRadius: alder ? 3.2 + rng() * 1.4 : 3.4 + rng() * 2.1, seed: Math.floor(rng() * 100000) });
    }
  }
  return out;
}

export class PixelSceneRenderer {
  private readonly compositor: PixelLightingCompositor;
  private readonly geoms = allBuildingGeometries();
  private readonly forestTrees = generateForestTrees();
  private readonly idToPick = new Map<string, number>();
  private readonly pickToId = new Map<number, string>();

  private staticScene: PixelSurface | null = null;
  private frameSurf: PixelSurface | null = null;
  private waterPixels: WaterPixel[] = [];
  private smokeOrigins: { x: number; y: number; seed: number }[] = [];
  private lights: LightPoint[] = [];
  private sceneKey = '';
  private cacheDirty = true;

  private bldgCache = new Map<string, { sprite: SpriteBox; chimneyTop?: [number, number, number] }>();
  private shedCache = new Map<string, SpriteBox>();
  private bridgeCache = new Map<string, SpriteBox>();
  private treeCache = new Map<string, SpriteBox>();
  private lampCache = new Map<number, SpriteBox>();
  private benchCache = new Map<number, SpriteBox>();
  private noticeCache = new Map<number, SpriteBox>();
  private constrCache = new Map<number, SpriteBox>();
  private sigCache = new Map<string, SpriteBox>();

  private lastRenderMs = 0;
  private lastSprites = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.compositor = new PixelLightingCompositor(canvas);
    FIXTURE.buildings.forEach((b, i) => { this.idToPick.set(b.id, i + 1); this.pickToId.set(i + 1, b.id); });
  }

  invalidate(): void { this.cacheDirty = true; }

  pickAtCss(cssX: number, cssY: number, viewW: number, viewH: number): string | null {
    if (!this.staticScene) return null;
    const lx = Math.floor((cssX / Math.max(1, viewW)) * this.staticScene.w);
    const ly = Math.floor((cssY / Math.max(1, viewH)) * this.staticScene.h);
    if (lx < 0 || ly < 0 || lx >= this.staticScene.w || ly >= this.staticScene.h) return null;
    const pk = this.staticScene.pickId[ly * this.staticScene.w + lx];
    return pk > 0 ? this.pickToId.get(pk) ?? null : null;
  }

  getStats() {
    const bytes = (this.frameSurf ? this.frameSurf.w * this.frameSurf.h * 5 : 0) + (this.staticScene ? this.staticScene.w * this.staticScene.h * 5 : 0);
    return {
      renderMs: Number(this.lastRenderMs.toFixed(2)),
      sprites: this.lastSprites,
      textureMB: Number((bytes / (1024 * 1024)).toFixed(2)),
      notes: `Cached: ${this.bldgCache.size} bldg, ${this.treeCache.size} tree, ${this.waterPixels.length} water px`,
    };
  }

  private getBldg(b: BuildingDef, g: BuildingGeometry, st: LifecycleStateId, zIdx: number, yaw: CameraState['yaw']) {
    const k = `${b.id}|${st}|${zIdx}|${yaw}`;
    let hit = this.bldgCache.get(k);
    if (!hit) { hit = buildBuildingSprite(b, g, st, ZOOM_PRESETS[zIdx], yaw, this.idToPick.get(b.id) ?? 0); this.bldgCache.set(k, hit); }
    return hit;
  }
  private getTree(t: TreeItem, zIdx: number) {
    const k = `${t.id}|${zIdx}`;
    let hit = this.treeCache.get(k);
    if (!hit) { hit = buildTreeSprite(t, ZOOM_PRESETS[zIdx]); this.treeCache.set(k, hit); }
    return hit;
  }
  private castShadowRect(surf: PixelSurface, fp: { minX: number; maxX: number; minZ: number; maxZ: number }, ox: number, oz: number, dxS: number, dzS: number, factor: number, cam: CameraState): void {
    const y = FIXTURE.terrain.valleyElevation;
    const pts = [
      worldToLogical(fp.minX + ox + dxS, y, fp.minZ + oz + dzS, cam, surf.w, surf.h),
      worldToLogical(fp.maxX + ox + dxS, y, fp.minZ + oz + dzS, cam, surf.w, surf.h),
      worldToLogical(fp.maxX + ox + dxS, y, fp.maxZ + oz + dzS, cam, surf.w, surf.h),
      worldToLogical(fp.minX + ox + dxS, y, fp.maxZ + oz + dzS, cam, surf.w, surf.h),
    ];
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
    for (let py = Math.max(0, Math.floor(minY)); py <= Math.min(surf.h - 1, Math.ceil(maxY)); py++) {
      const xs: number[] = [];
      for (let i = 0, j = 3; i < 4; j = i++) {
        if ((pts[i][1] <= py + 0.5 && pts[j][1] > py + 0.5) || (pts[j][1] <= py + 0.5 && pts[i][1] > py + 0.5)) {
          xs.push(pts[i][0] + ((py + 0.5 - pts[i][1]) / (pts[j][1] - pts[i][1])) * (pts[j][0] - pts[i][0]));
        }
      }
      if (xs.length < 2) continue;
      for (let px = Math.max(0, Math.floor(Math.min(xs[0], xs[1]))); px <= Math.min(surf.w - 1, Math.ceil(Math.max(xs[0], xs[1]))); px++) surf.darkenShadowPx(px, py, factor, -10000);
    }
  }

  private drawBoundaries(surf: PixelSurface, ox: number, oz: number, cam: CameraState, r05State: LifecycleStateId, isPrimary: boolean): void {
    const zp = ZOOM_PRESETS[cam.zoomIdx];
    const [orgX, orgY] = worldToLogical(ox, FIXTURE.terrain.valleyElevation, oz, cam, surf.w, surf.h);
    const drawEdge = (p: ParcelDef, ax: number, az: number, bx: number, bz: number, side: 'front' | 'sides', seed: number, skip?: [number, number]) => {
      const isR05 = isPrimary && p.id === 'R05';
      const st: LifecycleStateId = isR05 ? r05State : FIXTURE.buildings.find((b) => b.parcelId === p.id)?.state ?? 'established';
      const isTemp = isR05 && st === 'new', overgrown = st === 'vacant', blueGate = isR05 && (st === 'established' || st === 'expanded');
      const kind = side === 'front' ? p.boundaries.front : p.boundaries.sides;
      if (kind === 'open' && !isTemp) return;
      if (skip && Math.hypot(bx - ax, bz - az) > 0.5) {
        const horiz = Math.abs(bz - az) < 0.1, a0 = horiz ? ax : az, b0 = horiz ? bx : bz;
        if (skip[0] > a0 && skip[0] < b0) {
          drawBoundarySegment(surf, ax, az, horiz ? skip[0] : ax, horiz ? az : skip[0], kind, orgX, orgY, zp, cam.yaw, seed, overgrown, isTemp, blueGate);
          drawBoundarySegment(surf, horiz ? skip[1] : ax, horiz ? az : skip[1], bx, bz, kind, orgX, orgY, zp, cam.yaw, seed + 5, overgrown, isTemp, blueGate);
          return;
        }
      }
      drawBoundarySegment(surf, ax, az, bx, bz, kind, orgX, orgY, zp, cam.yaw, seed, overgrown, isTemp, blueGate);
    };
    for (const p of FIXTURE.parcels) {
      if (p.use === 'public') continue;
      const g = this.geoms.find((it) => it.parcelId === p.id);
      const gap: [number, number] | undefined = g ? (p.frontEdge === 'south' || p.frontEdge === 'north' ? [g.door[0] - 1.1, g.door[0] + 1.1] : [g.door[1] - 1.1, g.door[1] + 1.1]) : undefined;
      const sd = p.minX * 17 + p.minZ * 31;
      if (p.frontEdge === 'south') drawEdge(p, p.minX, p.maxZ, p.maxX, p.maxZ, 'front', sd + 1, gap);
      if (p.frontEdge === 'north') drawEdge(p, p.minX, p.minZ, p.maxX, p.minZ, 'front', sd + 1, gap);
      if (p.frontEdge === 'east') drawEdge(p, p.maxX, p.minZ, p.maxX, p.maxZ, 'front', sd + 1, gap);
      if (p.frontEdge === 'west') drawEdge(p, p.minX, p.minZ, p.minX, p.maxZ, 'front', sd + 1, gap);
      if (p.frontEdge !== 'south') drawEdge(p, p.minX, p.maxZ, p.maxX, p.maxZ, 'sides', sd + 2);
      if (p.frontEdge !== 'north') drawEdge(p, p.minX, p.minZ, p.maxX, p.minZ, 'sides', sd + 3);
      if (p.frontEdge !== 'east' && p.use !== 'mill') drawEdge(p, p.maxX, p.minZ, p.maxX, p.maxZ, 'sides', sd + 4);
      if (p.frontEdge !== 'west') drawEdge(p, p.minX, p.minZ, p.minX, p.maxZ, 'sides', sd + 5);
    }
  }

  /** Rebuild the complete static scene surface (terrain + shadows + buildings + trees + props). */
  private bakeStaticScene(lw: number, lh: number, cam: CameraState, r05State: LifecycleStateId, tileN: number): void {
    const zp = ZOOM_PRESETS[cam.zoomIdx], valleyY = FIXTURE.terrain.valleyElevation;
    if (!this.staticScene || this.staticScene.w !== lw || this.staticScene.h !== lh) {
      this.staticScene = new PixelSurface(lw, lh);
      this.frameSurf = new PixelSurface(lw, lh);
    }
    const surf = this.staticScene;
    this.waterPixels = renderStaticGround(surf, cam, tileN, r05State);
    this.smokeOrigins = [];
    this.lights = [];

    const tiles = getTileOffsets(tileN);
    for (const tile of tiles) {
      const [tcx, tcy] = worldToLogical(70 + tile.ox, valleyY, 60 + tile.oz, cam, lw, lh);
      if (Math.abs(tcx - lw * 0.5) > lw + 500 || Math.abs(tcy - lh * 0.5) > lh + 500) continue;
      for (let i = 0; i < this.geoms.length; i++) {
        const g = this.geoms[i], b = FIXTURE.buildings[i];
        const st: LifecycleStateId = tile.isPrimary && b.id === 'R05' ? r05State : b.state;
        this.castShadowRect(surf, g.footprint, tile.ox, tile.oz, 3.0, 2.4, 0.24, cam);
        const shed = g.additionsForState(st).garden_shed;
        if (shed) this.castShadowRect(surf, shed, tile.ox, tile.oz, 0.9, 1.35, 0.30, cam);
      }
      // Soft elliptical ground shadows beneath garden & park trees
      for (const tree of FIXTURE.landscape.trees) {
        if (tree.onlyWhenState && !tree.onlyWhenState.includes(tile.isPrimary && tree.parcelId === 'R05' ? r05State : 'established')) continue;
        const [sx, sy] = worldToLogical(tree.x + tile.ox + 1.4, valleyY, tree.z + tile.oz + 1.0, cam, lw, lh);
        const r = Math.max(2, tree.crownRadius * zp.s * 0.62);
        for (let py = Math.floor(sy - r * 0.4); py <= Math.ceil(sy + r * 0.4); py++) {
          for (let px = Math.floor(sx - r); px <= Math.ceil(sx + r); px++) {
            if (((px - sx) / r) ** 2 + ((py - sy) / (r * 0.42)) ** 2 <= 1) surf.darkenShadowPx(px, py, 0.18, -10000);
          }
        }
      }
    }

    const lampSpr = this.lampCache.get(cam.zoomIdx) ?? (() => { const v = buildLampSprite(zp); this.lampCache.set(cam.zoomIdx, v); return v; })();
    const benchSpr = this.benchCache.get(cam.zoomIdx) ?? (() => { const v = buildBenchSprite(zp); this.benchCache.set(cam.zoomIdx, v); return v; })();
    const noticeSpr = this.noticeCache.get(cam.zoomIdx) ?? (() => { const v = buildNoticeBoardSprite(zp); this.noticeCache.set(cam.zoomIdx, v); return v; })();
    const constrSpr = this.constrCache.get(cam.zoomIdx) ?? (() => { const v = buildConstructionPropsSprite(zp); this.constrCache.set(cam.zoomIdx, v); return v; })();
    const drawables: DrawableItem[] = [];

    for (const tile of tiles) {
      const { ox, oz, isPrimary } = tile;
      const [tcx, tcy] = worldToLogical(70 + ox, valleyY, 60 + oz, cam, lw, lh);
      const tSpan = 160 * zp.s;
      if (tcx + tSpan < -120 || tcx - tSpan > lw + 120 || tcy + tSpan < -120 || tcy - tSpan > lh + 120) continue;

      drawables.push({ depth: -1000, draw: (dst) => this.drawBoundaries(dst, ox, oz, cam, r05State, isPrimary) });
      if (tileN <= 1 || isPrimary) {
        const bk = `${cam.zoomIdx}|${cam.yaw}`;
        const br = this.bridgeCache.get(bk) ?? (() => { const v = buildBridgeSprite(zp, cam.yaw); this.bridgeCache.set(bk, v); return v; })();
        const [bx, by] = worldToLogical(123 + ox, valleyY, 60 + oz, cam, lw, lh);
        drawables.push({ depth: isoDepth(123 + ox, 60 + oz, cam.yaw) - 0.5, draw: (dst) => dst.blit(br.surface, Math.round(bx) - br.anchorX, Math.round(by) - br.anchorY) });
      }
      for (let i = 0; i < FIXTURE.buildings.length; i++) {
        const b = FIXTURE.buildings[i], g = this.geoms[i], st: LifecycleStateId = isPrimary && b.id === 'R05' ? r05State : b.state;
        const [bx, by] = worldToLogical(g.center[0] + ox, valleyY, g.center[1] + oz, cam, lw, lh);
        if (bx < -220 || bx > lw + 220 || by < -220 || by > lh + 260) continue;
        const { sprite, chimneyTop } = this.getBldg(b, g, st, cam.zoomIdx, cam.yaw);
        const pk = isPrimary ? this.idToPick.get(b.id) ?? 0 : 0;
        drawables.push({ depth: isoDepth(g.center[0] + ox, g.center[1] + oz, cam.yaw) + (b.family === 'mill' ? 4 : 0),
          draw: (dst) => dst.blit(sprite.surface, Math.round(bx) - sprite.anchorX, Math.round(by) - sprite.anchorY, pk) });
        if (chimneyTop && isPrimary) {
          const [sx, sy] = worldToLogical(chimneyTop[0] + ox, chimneyTop[1], chimneyTop[2] + oz, cam, lw, lh);
          this.smokeOrigins.push({ x: sx, y: sy, seed: b.seed });
        }
        const stDef = FIXTURE.lifecycleStates[st];
        if (stDef.litAtNight && stDef.occupied && isPrimary) {
          const [lx, ly] = worldToLogical(g.center[0] + ox, valleyY + 1.8, g.center[1] + oz + 2.5, cam, lw, lh);
          if (lx > -80 && lx < lw + 80 && ly > -80 && ly < lh + 80) this.lights.push({ lx, ly, radius: zp.s * (b.family === 'shopfront' ? 10.5 : 8.6), strength: b.family === 'shopfront' ? 0.62 : 0.44 });
        }
        const sr = g.additionsForState(st).garden_shed;
        if (sr) {
          const scx = (sr.minX + sr.maxX) * 0.5, scz = (sr.minZ + sr.maxZ) * 0.5, sk = `${b.id}|${st === 'vacant' ? 'v' : 'e'}|${cam.zoomIdx}|${cam.yaw}`;
          const ss = this.shedCache.get(sk) ?? (() => { const v = buildShedSprite(sr, b.seed + 500, st === 'vacant', zp, cam.yaw, pk); this.shedCache.set(sk, v); return v; })();
          const [sx, sy] = worldToLogical(scx + ox, valleyY, scz + oz, cam, lw, lh);
          drawables.push({ depth: isoDepth(scx + ox, scz + oz, cam.yaw), draw: (dst) => dst.blit(ss.surface, Math.round(sx) - ss.anchorX, Math.round(sy) - ss.anchorY, pk) });
        }
        if (isPrimary && b.id === 'R05' && st === 'new') {
          const [cx, cy] = worldToLogical(32.5 + ox, valleyY, 84.2 + oz, cam, lw, lh);
          drawables.push({ depth: isoDepth(32.5 + ox, 84.2 + oz, cam.yaw), draw: (dst) => dst.blit(constrSpr.surface, Math.round(cx) - constrSpr.anchorX, Math.round(cy) - constrSpr.anchorY) });
        }
        if (isPrimary && (b.id === 'R04' || b.id === 'R08' || b.id === 'R10')) {
          const kind = b.id === 'R04' ? 'beehives' : b.id === 'R08' ? 'firewood' : 'dovecote', pk2 = `${kind}|${cam.zoomIdx}`;
          const ps = this.sigCache.get(pk2) ?? (() => { const v = buildSignaturePropSprite(kind, zp); this.sigCache.set(pk2, v); return v; })();
          const pxW = b.id === 'R04' ? 14.5 : b.id === 'R08' ? 40.5 : 80.5, pzW = b.id === 'R04' ? 84.5 : b.id === 'R08' ? 16.5 : 23.5;
          const [spx, spy] = worldToLogical(pxW + ox, valleyY, pzW + oz, cam, lw, lh);
          drawables.push({ depth: isoDepth(pxW + ox, pzW + oz, cam.yaw), draw: (dst) => dst.blit(ps.surface, Math.round(spx) - ps.anchorX, Math.round(spy) - ps.anchorY) });
        }
      }
      for (const tree of FIXTURE.landscape.trees) {
        if (tree.onlyWhenState && !tree.onlyWhenState.includes(isPrimary && tree.parcelId === 'R05' ? r05State : 'established')) continue;
        const [tx, ty] = worldToLogical(tree.x + ox, valleyY, tree.z + oz, cam, lw, lh);
        if (tx < -110 || tx > lw + 110 || ty < -130 || ty > lh + 110) continue;
        const spr = this.getTree(tree, cam.zoomIdx);
        drawables.push({ depth: isoDepth(tree.x + ox, tree.z + oz, cam.yaw) + (tree.kind === 'street_lime' ? 1.5 : 0),
          draw: (dst) => dst.blit(spr.surface, Math.round(tx) - spr.anchorX, Math.round(ty) - spr.anchorY) });
      }
      if (isPrimary && tileN <= 1) {
        for (const t of this.forestTrees) {
          const [tx, ty] = worldToLogical(t.x, heightAt(t.x, t.z), t.z, cam, lw, lh);
          if (tx < -100 || tx > lw + 100 || ty < -120 || ty > lh + 100) continue;
          const spr = this.getTree(t, cam.zoomIdx);
          drawables.push({ depth: isoDepth(t.x, t.z, cam.yaw), draw: (dst) => dst.blit(spr.surface, Math.round(tx) - spr.anchorX, Math.round(ty) - spr.anchorY) });
        }
      }
      for (const bn of FIXTURE.landscape.benches) {
        const [bx, by] = worldToLogical(bn.x + ox, valleyY, bn.z + oz, cam, lw, lh);
        if (bx > -40 && bx < lw + 40 && by > -40 && by < lh + 40) drawables.push({ depth: isoDepth(bn.x + ox, bn.z + oz, cam.yaw), draw: (dst) => dst.blit(benchSpr.surface, Math.round(bx) - benchSpr.anchorX, Math.round(by) - benchSpr.anchorY) });
      }
      const nb = FIXTURE.landscape.noticeBoard;
      const [nbx, nby] = worldToLogical(nb.x + ox, valleyY, nb.z + oz, cam, lw, lh);
      drawables.push({ depth: isoDepth(nb.x + ox, nb.z + oz, cam.yaw), draw: (dst) => dst.blit(noticeSpr.surface, Math.round(nbx) - noticeSpr.anchorX, Math.round(nby) - noticeSpr.anchorY) });
      for (const lp of FIXTURE.landscape.lamps) {
        const [lx, ly] = worldToLogical(lp.x + ox, valleyY, lp.z + oz, cam, lw, lh);
        if (lx > -40 && lx < lw + 40 && ly > -40 && ly < lh + 40) drawables.push({ depth: isoDepth(lp.x + ox, lp.z + oz, cam.yaw), draw: (dst) => dst.blit(lampSpr.surface, Math.round(lx) - lampSpr.anchorX, Math.round(ly) - lampSpr.anchorY) });
        if (isPrimary) {
          const [glx, gly] = worldToLogical(lp.x + ox, valleyY + 3.4, lp.z + oz, cam, lw, lh);
          if (glx > -100 && glx < lw + 100 && gly > -100 && gly < lh + 100) this.lights.push({ lx: glx, ly: gly, radius: zp.s * (lp.kind === 'bridge' ? 11 : 9.5), strength: 0.65 });
        }
      }
    }

    drawables.sort((a, b) => a.depth - b.depth);
    for (const item of drawables) item.draw(surf);
    this.lastSprites = drawables.length;

    // Seed frameSurf once from staticScene (subsequent frames only update water + rgba/meta!)
    this.frameSurf!.copyFrom(surf);
    // Keep only water pixels that remain visible (not occluded by bridge/mill walls!)
    this.waterPixels = this.waterPixels.filter((wp) => (surf.meta[wp.idx] & 15) === Mat.Water);
  }

  render(viewW: number, viewH: number, cam: CameraState, timeOfDay: number, elapsed: number, r05State: LifecycleStateId, selectedId: string | null, tileN: number): void {
    const t0 = performance.now(), zp = ZOOM_PRESETS[cam.zoomIdx];
    const lw = Math.max(160, Math.floor(viewW / zp.pixelScale)), lh = Math.max(100, Math.floor(viewH / zp.pixelScale));
    const key = `${lw}x${lh}|${cam.targetX.toFixed(2)},${cam.targetZ.toFixed(2)}|${cam.zoomIdx}|${cam.yaw}|${r05State}|${tileN}`;
    if (this.cacheDirty || this.sceneKey !== key || !this.staticScene || !this.frameSurf) {
      this.bakeStaticScene(lw, lh, cam, r05State, tileN);
      this.sceneKey = key; this.cacheDirty = false;
    }

    const surf = this.frameSurf!, base = this.staticScene!;
    // Fast copy of ONLY rgba + meta (skip depth & pickId which never change during animation!)
    surf.rgba.set(base.rgba);
    surf.meta.set(base.meta);
    paintAnimatedWaterFast(surf, this.waterPixels, elapsed, tileN);

    const valleyY = FIXTURE.terrain.valleyElevation;
    // Animated Ø5.5m waterwheel on M01 east facade
    const ww = FIXTURE.families.mill.waterwheel!;
    const [wx, wy] = worldToLogical(ww.center[0], ww.center[1], ww.center[2], cam, lw, lh);
    if (wx > -80 && wx < lw + 80 && wy > -80 && wy < lh + 80) drawAnimatedWaterwheel(surf, wx, wy, zp, cam.yaw, elapsed * 0.85);

    // Strict I11: ONLY the 8 named inhabitants & 1 handcart V01
    for (const p of FIXTURE.people) {
      const pos = p.path ? interpolatePathPingPong(p.path, p.speed ?? 1.2, elapsed, p.activity === 'play_loop') : p.point ?? [60, 60];
      const [px, py] = worldToLogical(pos[0], valleyY, pos[1], cam, lw, lh);
      if (px > -30 && px < lw + 30 && py > -40 && py < lh + 30) drawPersonPixel(surf, p, px, py, zp, elapsed + p.id.charCodeAt(2) * 1.1);
    }
    for (const v of FIXTURE.vehicles) {
      const pos = interpolatePathPingPong(v.path, v.speed, elapsed, false);
      const [vx, vy] = worldToLogical(pos[0], valleyY, pos[1], cam, lw, lh);
      if (vx > -60 && vx < lw + 60 && vy > -50 && vy < lh + 50) drawHandcartPixel(surf, vx, vy, zp, cam.yaw, elapsed * 3.8);
    }
    for (const sm of this.smokeOrigins) drawSmokePuff(surf, sm.x, sm.y, elapsed, sm.seed, zp);

    if (selectedId) {
      const sb = FIXTURE.buildings.find((it) => it.id === selectedId), sg = this.geoms.find((it) => it.id === selectedId);
      if (sb && sg) {
        const parcel = FIXTURE.parcels.find((p) => p.id === sb.parcelId);
        const drawRect = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, col: number) => {
          const y = valleyY + 0.1, c = [
            worldToLogical(r.minX, y, r.minZ, cam, lw, lh), worldToLogical(r.maxX, y, r.minZ, cam, lw, lh),
            worldToLogical(r.maxX, y, r.maxZ, cam, lw, lh), worldToLogical(r.minX, y, r.maxZ, cam, lw, lh),
          ];
          for (let i = 0; i < 4; i++) surf.drawLine(c[i][0], c[i][1], c[(i + 1) & 3][0], c[(i + 1) & 3][1], col, Mat.Highlight, Nrm.Unlit, 31900);
        };
        if (parcel) drawRect(parcel, PAL.selectEdge);
        drawRect({ minX: sg.footprint.minX - 0.3, maxX: sg.footprint.maxX + 0.3, minZ: sg.footprint.minZ - 0.3, maxZ: sg.footprint.maxZ + 0.3 }, PAL.litCore);
      }
    }

    this.compositor.present(surf, zp.pixelScale, timeOfDay, cam.yaw, elapsed, this.lights);
    this.lastRenderMs = performance.now() - t0;
  }
}
