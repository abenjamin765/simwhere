import { FIXTURE, LifecycleStateId } from '../../fixture/fixture';
import { StudioBController, TrialStats, TrialView, mountStudioB } from './scene';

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
const validViews: TrialView[] = ['far', 'near', 'lifecycle'];
const validStates: LifecycleStateId[] = ['new', 'established', 'expanded', 'vacant'];

const rawView = params.get('view') as TrialView | null;
const initView: TrialView = rawView && validViews.includes(rawView) ? rawView : 'near';
const rawTime = Number(params.get('time'));
const initTime = params.has('time') && Number.isFinite(rawTime) ? Math.max(0, Math.min(1, rawTime)) : 0.5;
const initPaused = params.get('paused') === '1';
const initHud = params.get('hud') !== '0';
const rawState = params.get('state') as LifecycleStateId | null;
const initState: LifecycleStateId = rawState && validStates.includes(rawState) ? rawState : 'established';
const initSelect = params.get('select') || null;
const rawTile = Number(params.get('tile') ?? '1');
const initTile = Number.isFinite(rawTile) && rawTile > 1 ? Math.floor(rawTile) : 1;

const viewport = document.getElementById('viewport')!;
const hudRoot = document.getElementById('hud-root')!;
const card = document.getElementById('select-card')!;
const cardId = document.getElementById('card-id')!;
const cardName = document.getElementById('card-name')!;
const cardFamily = document.getElementById('card-family')!;
const cardState = document.getElementById('card-state')!;
const cardSig = document.getElementById('card-sig')!;
const cardClose = document.getElementById('card-close')!;
const timeSlider = document.getElementById('time-slider') as HTMLInputElement;
const timeLabel = document.getElementById('time-label')!;
const timeCycle = document.getElementById('time-cycle')!;

const setHudVisible = (v: boolean) => {
  hudRoot.classList.toggle('hidden', !v);
};

const formatClock = (t: number): string => {
  const mins = Math.round(((t % 1) + 1) % 1 * 24 * 60) % (24 * 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const updateTimeUi = (t: number) => {
  timeSlider.value = t.toFixed(3);
  timeLabel.textContent = formatClock(t);
  timeCycle.textContent = t < 0.22 || t > 0.8 ? '☾' : t > 0.64 ? '◐' : '☼';
};

const updateSelectUi = (id: string | null, r05State: LifecycleStateId) => {
  if (!id) {
    card.classList.remove('visible');
    return;
  }
  const b = FIXTURE.buildings.find((item) => item.id === id);
  if (!b) {
    card.classList.remove('visible');
    return;
  }
  const fam = FIXTURE.families[b.family];
  const stId = b.id === 'R05' ? r05State : b.state;
  const st = FIXTURE.lifecycleStates[stId];
  cardId.textContent = b.id;
  cardName.textContent = b.household;
  cardFamily.textContent = fam.label;
  cardState.textContent = st.label;
  cardSig.textContent = b.signature;
  card.classList.add('visible');
};

setHudVisible(initHud);
updateTimeUi(initTime);

const ctrl: StudioBController = mountStudioB(viewport, {
  view: initView,
  time: initTime,
  paused: initPaused,
  hud: initHud,
  state: initState,
  select: initSelect,
  tile: initTile,
  onSelectChange: updateSelectUi,
  onTimeChange: updateTimeUi,
  onHudChange: setHudVisible,
});

timeSlider.addEventListener('input', () => {
  ctrl.setTime(Number(timeSlider.value));
});
timeCycle.addEventListener('click', () => {
  const cur = Number(timeSlider.value);
  const stops = [FIXTURE.times.day, FIXTURE.times.golden, FIXTURE.times.night];
  const idx = stops.findIndex((s) => Math.abs(cur - s) < 0.08);
  ctrl.setTime(stops[(idx + 1) % stops.length]);
});
cardClose.addEventListener('click', () => ctrl.select(null));

window.__TRIAL__ = {
  ready: true,
  setView: (v) => ctrl.setView(v),
  setTime: (t) => ctrl.setTime(t),
  setPaused: (p) => ctrl.setPaused(p),
  select: (id) => ctrl.select(id),
  setLifecycleState: (s) => ctrl.setLifecycleState(s),
  setHudVisible: (v) => ctrl.setHudVisible(v),
  stats: () => ctrl.stats(),
};
