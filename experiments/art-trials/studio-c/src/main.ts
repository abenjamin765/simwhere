/** Studio C entry point: URL params, `window.__TRIAL__` API, controls, minimal HUD. */
import { FIXTURE, LifecycleStateId } from '../../fixture/fixture';
import { cameraPoseForView } from '../../fixture/geometry';
import { CameraState, YawStep, ZOOM_PRESETS, clamp, formatTime, unrotateXZ } from './iso';
import { PixelSceneRenderer } from './renderer';

type TrialView = 'far' | 'near' | 'lifecycle';
interface TrialApi {
  ready: boolean;
  setView(v: TrialView): void; setTime(t: number): void; setPaused(p: boolean): void;
  select(id: string | null): void; setLifecycleState(s: LifecycleStateId): void;
  setHudVisible(v: boolean): void;
  stats(): { renderMs: number; drawCalls?: number; triangles?: number; textureMB?: number; notes?: string };
}
declare global { interface Window { __TRIAL__?: TrialApi; } }

const VALID_STATES: ReadonlyArray<LifecycleStateId> = ['new', 'established', 'expanded', 'vacant'];
const zoomIdxForView = (v: TrialView) => (v === 'far' ? 0 : v === 'lifecycle' ? 3 : 2);

function parseParams() {
  const sp = new URLSearchParams(window.location.search);
  const vr = sp.get('view');
  const view: TrialView = vr === 'far' || vr === 'lifecycle' ? vr : 'near';
  const stRaw = sp.get('state') as LifecycleStateId | null;
  const sel = sp.get('select');
  return {
    view,
    time: clamp(Number.parseFloat(sp.get('time') ?? '0.5') || 0.5, 0, 1),
    paused: sp.get('paused') === '1',
    hud: sp.get('hud') !== '0',
    state: stRaw && VALID_STATES.includes(stRaw) ? stRaw : 'established',
    select: sel && FIXTURE.buildings.some((b) => b.id === sel) ? sel : null,
    tile: Math.max(1, Math.min(8, Number.parseInt(sp.get('tile') ?? '1', 10) || 1)),
  };
}

function main(): void {
  const params = parseParams();
  const canvas = document.getElementById('viewport') as HTMLCanvasElement;
  const hudEl = document.getElementById('hud') as HTMLDivElement;
  const cardEl = document.getElementById('selection-card') as HTMLDivElement;
  const cardIdEl = document.getElementById('card-id') as HTMLSpanElement;
  const cardNameEl = document.getElementById('card-name') as HTMLDivElement;
  const cardMetaEl = document.getElementById('card-meta') as HTMLDivElement;
  const cardSigEl = document.getElementById('card-sig') as HTMLDivElement;
  const timeSlider = document.getElementById('time-slider') as HTMLInputElement;
  const timeLabel = document.getElementById('time-label') as HTMLSpanElement;
  const timeIcon = document.getElementById('time-icon') as HTMLSpanElement;

  const renderer = new PixelSceneRenderer(canvas);
  const p0 = cameraPoseForView(params.view);
  const cam: CameraState = { targetX: p0.target[0], targetY: p0.target[1], targetZ: params.view === 'lifecycle' ? p0.target[2] + 4.5 : p0.target[2], zoomIdx: zoomIdxForView(params.view), yaw: 0 };
  let timeOfDay = params.time, paused = params.paused, hudVisible = params.hud, r05State = params.state, selectedId = params.select;
  let elapsed = 0, lastNow = performance.now();

  const updateHud = () => {
    hudEl.classList.toggle('hidden', !hudVisible);
    timeSlider.value = String(timeOfDay);
    timeLabel.textContent = formatTime(timeOfDay);
    timeIcon.textContent = timeOfDay < 0.22 || timeOfDay > 0.80 ? '☾' : timeOfDay > 0.65 || timeOfDay < 0.30 ? '◐' : '☀';
    const b = selectedId ? FIXTURE.buildings.find((it) => it.id === selectedId) : undefined;
    cardEl.classList.toggle('hidden', !b);
    if (!b) return;
    const st = b.id === 'R05' ? r05State : b.state, fam = FIXTURE.families[b.family], stDef = FIXTURE.lifecycleStates[st];
    cardIdEl.textContent = `${b.id} · ${b.family.toUpperCase()}`;
    cardNameEl.textContent = b.household;
    cardMetaEl.textContent = `${fam.label} · ${stDef.label} (${b.yearsOverride ?? stDef.years} yrs)`;
    cardSigEl.textContent = b.signature;
  };
  const renderNow = () => renderer.render(window.innerWidth, window.innerHeight, cam, timeOfDay, elapsed, r05State, selectedId, params.tile);

  const api: TrialApi = {
    ready: false,
    setView(v) {
      const p = cameraPoseForView(v);
      cam.targetX = p.target[0]; cam.targetY = p.target[1]; cam.targetZ = v === 'lifecycle' ? p.target[2] + 4.5 : p.target[2];
      cam.zoomIdx = zoomIdxForView(v); cam.yaw = 0; renderer.invalidate(); renderNow();
    },
    setTime(t) { timeOfDay = clamp(t, 0, 1); updateHud(); renderNow(); },
    setPaused(p) { paused = p; },
    select(id) { selectedId = id && FIXTURE.buildings.some((b) => b.id === id) ? id : null; updateHud(); renderNow(); },
    setLifecycleState(s) { if (VALID_STATES.includes(s)) { r05State = s; renderer.invalidate(); updateHud(); renderNow(); } },
    setHudVisible(v) { hudVisible = v; updateHud(); },
    stats() { const st = renderer.getStats(); return { renderMs: st.renderMs, drawCalls: 1, triangles: 2, textureMB: st.textureMB, notes: `${st.notes} · zoom=${ZOOM_PRESETS[cam.zoomIdx].id} (${ZOOM_PRESETS[cam.zoomIdx].pixelScale}x)` }; },
  };
  window.__TRIAL__ = api;

  let dragging = false, moved = false, dragX = 0, dragY = 0;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; moved = false; dragX = e.clientX; dragY = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.classList.add('dragging'); });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      const dx = e.clientX - dragX, dy = e.clientY - dragY;
      if (Math.hypot(dx, dy) > 4) moved = true;
      dragX = e.clientX; dragY = e.clientY;
      const zp = ZOOM_PRESETS[cam.zoomIdx], px = -dx / zp.pixelScale / zp.s, py = -dy / zp.pixelScale / (zp.s * 0.5);
      const [wx, wz] = unrotateXZ(0.5 * (py + px), 0.5 * (py - px), cam.yaw);
      cam.targetX += wx; cam.targetZ += wz; renderNow();
    } else canvas.classList.toggle('hovering', Boolean(renderer.pickAtCss(e.clientX, e.clientY, window.innerWidth, window.innerHeight)));
  });
  const end = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false; canvas.classList.remove('dragging');
    if (!moved) api.select(renderer.pickAtCss(e.clientX, e.clientY, window.innerWidth, window.innerHeight));
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const next = clamp(cam.zoomIdx + (e.deltaY < 0 ? 1 : -1), 0, ZOOM_PRESETS.length - 1);
    if (next !== cam.zoomIdx) { cam.zoomIdx = next; renderer.invalidate(); renderNow(); }
  }, { passive: false });
  timeSlider.addEventListener('input', () => api.setTime(Number.parseFloat(timeSlider.value)));
  document.getElementById('card-close')!.addEventListener('click', () => api.select(null));
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'n') api.setTime(timeOfDay < 0.62 ? 0.72 : timeOfDay < 0.85 ? 0.92 : 0.5);
    else if (k === 'q') { cam.yaw = ((cam.yaw + 3) % 4) as YawStep; renderer.invalidate(); renderNow(); }
    else if (k === 'e') { cam.yaw = ((cam.yaw + 1) % 4) as YawStep; renderer.invalidate(); renderNow(); }
    else if (k === '+' || k === '=') { cam.zoomIdx = clamp(cam.zoomIdx + 1, 0, ZOOM_PRESETS.length - 1); renderer.invalidate(); renderNow(); }
    else if (k === '-' || k === '_') { cam.zoomIdx = clamp(cam.zoomIdx - 1, 0, ZOOM_PRESETS.length - 1); renderer.invalidate(); renderNow(); }
    else if (k === '1') api.setLifecycleState('new');
    else if (k === '2') api.setLifecycleState('established');
    else if (k === '3') api.setLifecycleState('expanded');
    else if (k === '4') api.setLifecycleState('vacant');
    else if (k === 'escape') api.select(null);
  });
  window.addEventListener('resize', () => { renderer.invalidate(); renderNow(); });

  updateHud(); renderNow(); api.ready = true;
  const tick = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000)); lastNow = now;
    if (!paused) { elapsed += dt; renderNow(); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

main();
