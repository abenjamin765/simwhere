import { FIXTURE, LifecycleStateId, Vec2, heightAt, riverCenterline } from '../../fixture/fixture';
import {
  allBuildingGeometries,
  bridgeDeckRect,
  carriagewayPolygon,
  footwayPolygons,
  getBuildingGeometry,
  pointInRect,
  publicGreenPaths,
  riversideFootpath,
} from '../../fixture/geometry';

type ViewId = 'far' | 'near' | 'lifecycle';

const params = new URLSearchParams(window.location.search);
let view: ViewId = (params.get('view') as ViewId) || 'near';
let timeOfDay = Number(params.get('time') ?? '0.5');
let paused = params.get('paused') === '1';
let hudVisible = params.get('hud') !== '0';
let r05State: LifecycleStateId = (params.get('state') as LifecycleStateId) || 'established';
let selectedId: string | null = params.get('select') || null;
const tileN = Math.max(1, Math.min(8, Number(params.get('tile') ?? '1') || 1));

const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const hud = document.getElementById('hud')!;
const selEl = document.getElementById('sel')!;
const timeSlider = document.getElementById('timeSlider') as HTMLInputElement;
const timeLabel = document.getElementById('timeLabel')!;

const riverPts = riverCenterline();
const cwPoly = carriagewayPolygon();
const fwPolys = footwayPolygons();
const bridgeRect = bridgeDeckRect();
const bGeoms = allBuildingGeometries();
const greenPaths = publicGreenPaths();
const bankPath = riversideFootpath();

let camX = 76;
let camZ = 60;
let visW = 200;
let simTime = 0;
let lastRenderMs = 0;

function applyView(v: ViewId) {
  view = v;
  if (v === 'far') {
    camX = 76;
    camZ = 60;
    visW = tileN > 1 ? 200 * tileN : 200;
    if (tileN > 1) {
      camX = 76 + (tileN - 1) * 60;
      camZ = 60 + (tileN - 1) * 60;
    }
  } else if (v === 'near') {
    camX = 44;
    camZ = 70;
    visW = 56;
  } else {
    const r05 = getBuildingGeometry('R05');
    camX = r05.center[0];
    camZ = r05.center[1];
    visW = 30;
  }
}

function updateHud() {
  hud.style.display = hudVisible ? 'flex' : 'none';
  timeSlider.value = String(timeOfDay);
  const hh = Math.floor(timeOfDay * 24) % 24;
  const mm = Math.floor((timeOfDay * 24 - Math.floor(timeOfDay * 24)) * 60);
  timeLabel.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  if (hudVisible && selectedId) {
    const b = FIXTURE.buildings.find((item) => item.id === selectedId);
    if (b) {
      const st = b.id === 'R05' ? r05State : b.state;
      selEl.style.display = 'block';
      selEl.innerHTML = `<strong>${b.id} — ${b.household}</strong>${b.family} · ${st}<br><span style="color:#655f52">${b.signature}</span>`;
      return;
    }
  }
  selEl.style.display = 'none';
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function toScreen(wx: number, wz: number): [number, number] {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const s = w / visW;
  return [w / 2 + (wx - camX) * s, h / 2 + (wz - camZ) * s];
}

function toWorld(sx: number, sy: number): [number, number] {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const s = w / visW;
  return [camX + (sx - w / 2) / s, camZ + (sy - h / 2) / s];
}

function pathPoly(poly: Vec2[], ox = 0, oz = 0) {
  ctx.beginPath();
  poly.forEach(([x, z], i) => {
    const [sx, sy] = toScreen(x + ox, z + oz);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
}

function drawTile(ox: number, oz: number, s: number, nightFactor: number) {
  // Parcels
  for (const p of FIXTURE.parcels) {
    const [x, y] = toScreen(p.minX + ox, p.minZ + oz);
    ctx.fillStyle = p.use === 'public' ? '#95b27a' : p.use === 'shop' ? '#cfc0a2' : p.use === 'workshop' ? '#c5b79f' : '#c0c89c';
    ctx.fillRect(x, y, (p.maxX - p.minX) * s, (p.maxZ - p.minZ) * s);
    ctx.strokeStyle = 'rgba(60,62,48,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, (p.maxX - p.minX) * s, (p.maxZ - p.minZ) * s);
  }
  // Driveways & green paths
  ctx.fillStyle = '#b9ae98';
  for (const d of FIXTURE.roads.driveways) {
    const [x, y] = toScreen(d.rect.minX + ox, d.rect.minZ + oz);
    ctx.fillRect(x, y, (d.rect.maxX - d.rect.minX) * s, (d.rect.maxZ - d.rect.minZ) * s);
  }
  ctx.strokeStyle = '#c5b99d';
  ctx.lineWidth = Math.max(1.5, 1.4 * s);
  for (const gp of [...greenPaths, bankPath]) {
    ctx.beginPath();
    gp.forEach(([px, pz], i) => {
      const [sx, sy] = toScreen(px + ox, pz + oz);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
  }
  // Footways & carriageway
  ctx.fillStyle = '#c7c2b6';
  for (const fw of fwPolys) {
    pathPoly(fw.polygon, ox, oz);
    ctx.fill();
  }
  ctx.fillStyle = '#57534e';
  pathPoly(cwPoly, ox, oz);
  ctx.fill();
  // Bridge
  const [bx, by] = toScreen(bridgeRect.minX + ox, bridgeRect.minZ + oz);
  ctx.fillStyle = '#8b8478';
  ctx.fillRect(bx, by, (bridgeRect.maxX - bridgeRect.minX) * s, (bridgeRect.maxZ - bridgeRect.minZ) * s);
  // Buildings
  for (const b of FIXTURE.buildings) {
    const g = bGeoms.find((it) => it.id === b.id)!;
    const st = b.id === 'R05' ? r05State : b.state;
    const r = g.footprint;
    const [fpx, fpy] = toScreen(g.frontPath.minX + ox, g.frontPath.minZ + oz);
    ctx.fillStyle = '#cbc1ab';
    ctx.fillRect(fpx, fpy, (g.frontPath.maxX - g.frontPath.minX) * s, (g.frontPath.maxZ - g.frontPath.minZ) * s);
    const [x, y] = toScreen(r.minX + ox, r.minZ + oz);
    ctx.fillStyle = st === 'vacant' ? '#7a7069' : st === 'new' ? '#e3b88d' : b.roofTone;
    ctx.fillRect(x, y, (r.maxX - r.minX) * s, (r.maxZ - r.minZ) * s);
    ctx.strokeStyle = b.id === selectedId && ox === 0 && oz === 0 ? '#ffd166' : '#26211c';
    ctx.lineWidth = b.id === selectedId && ox === 0 && oz === 0 ? 3 : 1;
    ctx.strokeRect(x, y, (r.maxX - r.minX) * s, (r.maxZ - r.minZ) * s);
    const adds = g.additionsForState(st);
    for (const ar of Object.values(adds)) {
      if (!ar) continue;
      const [ax, ay] = toScreen(ar.minX + ox, ar.minZ + oz);
      ctx.fillStyle = st === 'vacant' ? '#6c635c' : '#a8654e';
      ctx.fillRect(ax, ay, (ar.maxX - ar.minX) * s, (ar.maxZ - ar.minZ) * s);
      ctx.strokeRect(ax, ay, (ar.maxX - ar.minX) * s, (ar.maxZ - ar.minZ) * s);
    }
    const [dx, dy] = toScreen(g.door[0] + ox, g.door[1] + oz);
    ctx.fillStyle = b.doorColor;
    ctx.beginPath();
    ctx.arc(dx, dy, Math.max(2, 0.55 * s), 0, Math.PI * 2);
    ctx.fill();
    if (nightFactor > 0.35 && st !== 'vacant') {
      ctx.fillStyle = `rgba(255, 200, 100, ${0.85 * nightFactor})`;
      ctx.fillRect(x + 0.25 * (r.maxX - r.minX) * s, y + 0.3 * (r.maxZ - r.minZ) * s, Math.max(2, 1.8 * s), Math.max(2, 1.2 * s));
    }
  }
  // Trees
  for (const t of FIXTURE.landscape.trees) {
    if (t.onlyWhenState && !t.onlyWhenState.includes(r05State)) continue;
    const [tx, ty] = toScreen(t.x + ox, t.z + oz);
    ctx.fillStyle = t.kind === 'oak' ? 'rgba(60,96,52,0.72)' : t.kind === 'willow' ? 'rgba(110,145,88,0.72)' : 'rgba(92,130,68,0.68)';
    ctx.beginPath();
    ctx.arc(tx, ty, Math.max(2, t.crownRadius * 0.72 * s), 0, Math.PI * 2);
    ctx.fill();
  }
  // People
  for (const p of FIXTURE.people) {
    let pt: Vec2 = p.point ?? p.path![0];
    if (p.path && p.path.length > 1) {
      const idx = Math.floor(simTime * 0.4) % p.path.length;
      pt = p.path[idx];
    }
    const [px, py] = toScreen(pt[0] + ox, pt[1] + oz);
    ctx.fillStyle = p.garment;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.5, 0.7 * s), 0, Math.PI * 2);
    ctx.fill();
  }
}

function render() {
  const t0 = performance.now();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const s = w / visW;
  const nightFactor = Math.max(0, Math.min(1, Math.abs(timeOfDay - 0.5) * 2.4 - 0.45));
  const goldenFactor = Math.max(0, 1 - Math.abs(timeOfDay - 0.72) / 0.14);

  ctx.fillStyle = '#a8ba89';
  ctx.fillRect(0, 0, w, h);

  // River on primary tile
  ctx.beginPath();
  riverPts.forEach(([rx, rz], i) => {
    const [sx, sy] = toScreen(rx, rz);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.strokeStyle = '#5a94b5';
  ctx.lineWidth = FIXTURE.terrain.river.halfWidth * 2 * s;
  ctx.lineCap = 'round';
  ctx.stroke();

  for (let tx = 0; tx < tileN; tx++) {
    for (let tz = 0; tz < tileN; tz++) {
      drawTile(tx * 120, tz * 120, s, nightFactor);
    }
  }

  // Lighting wash
  if (goldenFactor > 0.02) {
    ctx.fillStyle = `rgba(255, 160, 70, ${0.18 * goldenFactor})`;
    ctx.fillRect(0, 0, w, h);
  }
  if (nightFactor > 0.02) {
    ctx.fillStyle = `rgba(18, 28, 56, ${0.58 * nightFactor})`;
    ctx.fillRect(0, 0, w, h);
    // Warm street lamps at night
    for (const lp of FIXTURE.landscape.lamps) {
      const [lx, ly] = toScreen(lp.x, lp.z);
      const grad = ctx.createRadialGradient(lx, ly, 1, lx, ly, Math.max(8, 5.5 * s));
      grad.addColorStop(0, `rgba(255, 220, 140, ${0.65 * nightFactor})`);
      grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(8, 5.5 * s), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  void heightAt;
  lastRenderMs = performance.now() - t0;
}

let lastT = performance.now();
function loop(now: number) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  if (!paused) simTime += dt;
  render();
  requestAnimationFrame(loop);
}

// Pan, zoom, select
let dragging = false;
let dragX = 0;
let dragY = 0;
let moved = false;
canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  moved = false;
  dragX = e.clientX;
  dragY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - dragX;
  const dy = e.clientY - dragY;
  if (Math.hypot(dx, dy) > 2) moved = true;
  const s = window.innerWidth / visW;
  camX -= dx / s;
  camZ -= dy / s;
  dragX = e.clientX;
  dragY = e.clientY;
});
window.addEventListener('pointerup', (e) => {
  if (dragging && !moved) {
    const [wx, wz] = toWorld(e.clientX, e.clientY);
    const hit = bGeoms.find((g) => pointInRect(wx, wz, g.footprint, 0.5));
    selectedId = hit ? hit.id : null;
    updateHud();
  }
  dragging = false;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  visW = Math.max(12, Math.min(900, visW * (e.deltaY > 0 ? 1.1 : 0.91)));
}, { passive: false });
timeSlider.addEventListener('input', () => {
  timeOfDay = Number(timeSlider.value);
  updateHud();
});
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'n') {
    timeOfDay = timeOfDay > 0.75 ? 0.5 : 0.92;
    updateHud();
  }
});
window.addEventListener('resize', resize);

resize();
applyView(view);
updateHud();
render();

window.__TRIAL__ = {
  ready: true,
  setView: (v) => {
    applyView(v);
    render();
  },
  setTime: (t) => {
    timeOfDay = t;
    updateHud();
    render();
  },
  setPaused: (p) => {
    paused = p;
  },
  select: (id) => {
    selectedId = id;
    updateHud();
    render();
  },
  setLifecycleState: (s) => {
    r05State = s;
    updateHud();
    render();
  },
  setHudVisible: (v) => {
    hudVisible = v;
    updateHud();
    render();
  },
  stats: () => ({ renderMs: Number(lastRenderMs.toFixed(2)), notes: 'Canvas2D top-down reference' }),
};

requestAnimationFrame(loop);

declare global {
  interface Window {
    __TRIAL__?: {
      ready: boolean;
      setView(v: ViewId): void;
      setTime(t: number): void;
      setPaused(p: boolean): void;
      select(id: string | null): void;
      setLifecycleState(s: LifecycleStateId): void;
      setHudVisible(v: boolean): void;
      stats(): { renderMs: number; drawCalls?: number; triangles?: number; textureMB?: number; notes?: string };
    };
  }
}
