import * as THREE from 'three';
import { FIXTURE, LifecycleStateId } from '../../fixture/fixture';
import { allBuildingGeometries, cameraPoseForView } from '../../fixture/geometry';
import { createStudioTextures } from './textures';
import { createLightingRig } from './lighting';
import { buildTerrainAndRoads } from './terrain';
import { buildParcels } from './parcels';
import { buildBuildings } from './buildings';
import { buildLandscape } from './landscape';
import { buildTiledNeighbors } from './tiles';

type TrialView = 'far' | 'near' | 'lifecycle';

interface TrialStats {
  renderMs: number;
  drawCalls?: number;
  triangles?: number;
  textureMB?: number;
  notes?: string;
}

interface TrialApi {
  ready: boolean;
  setView(v: TrialView): void;
  setTime(t: number): void;
  setPaused(p: boolean): void;
  select(id: string | null): void;
  setLifecycleState(s: LifecycleStateId): void;
  setHudVisible(v: boolean): void;
  stats(): TrialStats;
}

declare global {
  interface Window {
    __TRIAL__?: TrialApi;
  }
}

const params = new URLSearchParams(window.location.search);
let currentView: TrialView = (params.get('view') as TrialView) || 'near';
if (currentView !== 'far' && currentView !== 'near' && currentView !== 'lifecycle') currentView = 'near';
let timeOfDay = Number(params.get('time') ?? '0.5');
if (!Number.isFinite(timeOfDay)) timeOfDay = 0.5;
let paused = params.get('paused') === '1';
let hudVisible = params.get('hud') !== '0';
let r05State: LifecycleStateId = (params.get('state') as LifecycleStateId) || 'established';
if (!FIXTURE.lifecycleStates[r05State]) r05State = 'established';
let selectedId: string | null = params.get('select') || null;
const tileN = Math.max(1, Math.min(8, Number(params.get('tile') ?? '1') || 1));

const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
const selEl = document.getElementById('sel')!;
const timeSlider = document.getElementById('timeSlider') as HTMLInputElement;
const timeLabel = document.getElementById('timeLabel')!;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-50, 50, 30, -30, 0.5, 1400);

const textures = createStudioTextures();
const lighting = createLightingRig(scene);
const bGeoms = allBuildingGeometries();

const terrainRig = buildTerrainAndRoads(textures, tileN);
scene.add(terrainRig.group);

const parcelRig = buildParcels(textures, bGeoms, r05State);
scene.add(parcelRig.group);

const buildingsRig = buildBuildings(textures, bGeoms, r05State);
scene.add(buildingsRig.group);

const landscapeRig = buildLandscape(textures, r05State, tileN);
scene.add(landscapeRig.group);

if (tileN > 1) {
  scene.add(buildTiledNeighbors(bGeoms, tileN));
}

// Camera orbit / pan / zoom state
let targetX = 44;
let targetY = 2.5;
let targetZ = 70;
let visibleWidth = 56;
let azDeg = FIXTURE.cameras.azimuthDeg; // 45 = SE looking NW
let elDeg = FIXTURE.cameras.elevationDeg; // 30
let targetAzDeg = azDeg;

function syncCamera() {
  const aspect = Math.max(0.2, window.innerWidth / Math.max(1, window.innerHeight));
  const halfW = visibleWidth / 2;
  const halfH = halfW / aspect;
  camera.left = -halfW;
  camera.right = halfW;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.updateProjectionMatrix();

  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  const dist = 280;
  // azimuth 45 deg = (+x east, +z south) looking NW toward target
  const cx = targetX + Math.sin(az) * Math.cos(el) * dist;
  const cy = targetY + Math.sin(el) * dist;
  const cz = targetZ + Math.cos(az) * Math.cos(el) * dist;
  camera.position.set(cx, cy, cz);
  camera.lookAt(targetX, targetY, targetZ);
  camera.updateMatrixWorld();
}

function applyView(v: TrialView) {
  currentView = v;
  const pose = cameraPoseForView(v);
  targetX = pose.target[0];
  targetY = pose.target[1];
  targetZ = pose.target[2];
  visibleWidth = pose.visibleWidth;
  azDeg = pose.azimuthDeg;
  targetAzDeg = azDeg;
  elDeg = pose.elevationDeg;

  if (v === 'far' && tileN > 1) {
    targetX = 76 + (tileN - 1) * 60;
    targetZ = 60 + (tileN - 1) * 60;
    visibleWidth = 200 * Math.min(tileN, 2.2);
  }
  lighting.fitShadowToTarget(targetX, targetZ, Math.min(visibleWidth * 1.15, 220));
  syncCamera();
}

function updateHud() {
  hud.style.display = hudVisible ? 'flex' : 'none';
  timeSlider.value = String(timeOfDay);
  const t = ((timeOfDay % 1) + 1) % 1;
  const hh = Math.floor(t * 24) % 24;
  const mm = Math.floor((t * 24 - Math.floor(t * 24)) * 60);
  timeLabel.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  if (hudVisible && selectedId) {
    const b = FIXTURE.buildings.find((it) => it.id === selectedId);
    if (b) {
      const fam = FIXTURE.families[b.family];
      const st = b.id === 'R05' ? r05State : b.state;
      const stDef = FIXTURE.lifecycleStates[st];
      selEl.style.display = 'block';
      selEl.innerHTML =
        `<div class="title">${b.id} — ${b.household}</div>` +
        `<div class="meta">${fam.label} · ${stDef.label}</div>` +
        `<div class="sig">${b.signature}</div>`;
      return;
    }
  }
  selEl.style.display = 'none';
}

function estimateTextureMB(): number {
  const seen = new Set<string>();
  let bytes = 0;
  for (const val of Object.values(textures)) {
    const list = 'map' in val ? [val.map, val.bumpMap, val.roughnessMap] : [val];
    for (const tex of list) {
      if (!tex || seen.has(tex.uuid)) continue;
      seen.add(tex.uuid);
      const img = tex.image as HTMLCanvasElement | undefined;
      if (img && img.width && img.height) bytes += img.width * img.height * 4;
    }
  }
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

const cachedTextureMB = estimateTextureMB();

let simTime = 0;
let lastRenderMs = 0;

function renderFrame() {
  const t0 = performance.now();
  const { nightFactor, windowGlow, lampGlow } = lighting.update(timeOfDay, scene, renderer);
  terrainRig.updateWater(simTime, nightFactor);
  buildingsRig.updateLighting(windowGlow, lampGlow, simTime, nightFactor);
  landscapeRig.update(simTime, lampGlow, nightFactor, camera.quaternion);

  if (buildingsRig.waterwheel) {
    buildingsRig.waterwheel.rotation.x = simTime * 0.62;
  }

  // Billboard chimney smoke puffs toward camera
  for (const e of buildingsRig.entries) {
    for (const sp of e.smokePuffs) sp.quaternion.copy(camera.quaternion);
  }

  renderer.render(scene, camera);
  lastRenderMs = performance.now() - t0;
}

// Initial setup
applyView(currentView);
buildingsRig.setSelection(selectedId);
updateHud();
renderFrame();

// Pointer interactions: left-drag pan, right-drag orbit, wheel zoom, click select
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let dragging = false;
let orbitDrag = false;
let moved = false;
let lastX = 0;
let lastY = 0;

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  orbitDrag = e.button === 2 || e.altKey;
  moved = false;
  lastX = e.clientX;
  lastY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  if (Math.hypot(dx, dy) > 2) moved = true;
  lastX = e.clientX;
  lastY = e.clientY;

  if (orbitDrag) {
    targetAzDeg -= dx * 0.35;
    azDeg = targetAzDeg;
    elDeg = Math.max(18, Math.min(68, elDeg + dy * 0.28));
    syncCamera();
  } else {
    // Pan along camera ground plane basis
    const wPerPx = visibleWidth / Math.max(1, window.innerWidth);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    right.y = 0;
    right.normalize();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    fwd.y = 0;
    fwd.normalize();
    const scaleY = 1 / Math.max(0.28, Math.sin((elDeg * Math.PI) / 180));
    targetX -= right.x * dx * wPerPx - fwd.x * dy * wPerPx * scaleY;
    targetZ -= right.z * dx * wPerPx - fwd.z * dy * wPerPx * scaleY;
    syncCamera();
  }
});
window.addEventListener('pointerup', (e) => {
  if (dragging && !moved && !orbitDrag) {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(buildingsRig.entries.map((it) => it.hitBox), false);
    selectedId = hits.length > 0 ? (hits[0].object.userData.buildingId as string) : null;
    buildingsRig.setSelection(selectedId);
    updateHud();
    renderFrame();
  }
  dragging = false;
  orbitDrag = false;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  visibleWidth = Math.max(14, Math.min(480, visibleWidth * (e.deltaY > 0 ? 1.1 : 0.91)));
  syncCamera();
}, { passive: false });

timeSlider.addEventListener('input', () => {
  timeOfDay = Number(timeSlider.value);
  updateHud();
  renderFrame();
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'n') {
    timeOfDay = timeOfDay > 0.75 ? 0.5 : 0.92;
    updateHud();
    renderFrame();
  } else if (k === 'q') {
    targetAzDeg -= 90;
  } else if (k === 'e') {
    targetAzDeg += 90;
  }
});

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  syncCamera();
  renderFrame();
});

// Animation loop
let lastNow = performance.now();
function loop(now: number) {
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  if (!paused) simTime += dt;
  // Smooth 90-degree SC4 camera snap transitions
  if (Math.abs(targetAzDeg - azDeg) > 0.05 && !orbitDrag) {
    azDeg += (targetAzDeg - azDeg) * Math.min(1, dt * 8.5);
    syncCamera();
  }
  renderFrame();
  requestAnimationFrame(loop);
}

window.__TRIAL__ = {
  ready: true,
  setView: (v) => {
    applyView(v);
    renderFrame();
  },
  setTime: (t) => {
    timeOfDay = t;
    updateHud();
    renderFrame();
  },
  setPaused: (p) => {
    paused = p;
  },
  select: (id) => {
    selectedId = id;
    buildingsRig.setSelection(id);
    updateHud();
    renderFrame();
  },
  setLifecycleState: (s) => {
    if (!FIXTURE.lifecycleStates[s]) return;
    r05State = s;
    parcelRig.rebuildR05Parcel(s);
    buildingsRig.rebuildR05(s);
    landscapeRig.setR05State(s);
    if (selectedId === 'R05') buildingsRig.setSelection('R05');
    updateHud();
    renderFrame();
  },
  setHudVisible: (v) => {
    hudVisible = v;
    updateHud();
    renderFrame();
  },
  stats: () => ({
    renderMs: Number(lastRenderMs.toFixed(2)),
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    textureMB: cachedTextureMB,
    notes: tileN > 1 ? `Hybrid ortho 3D + instanced tile=${tileN}` : 'Hybrid ortho 3D + baked PBR/sprig atlases',
  }),
};

requestAnimationFrame(loop);
