<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ScriptedValleyFixture } from '../bridge/scriptedFixture';
import { EntityRef, Inspection, ViewFrame, WorldEvent } from '../bridge/types';
import { ActiveTool, CursorFeedback, ToolController } from '../input/toolController';
import { DioramaAudio } from '../platform/audio';
import { DioramaRenderer } from '../render/dioramaRenderer';
import { STUDY_ORDER, VISUAL_STUDIES, VisualStudyId } from '../render/styles';

const canvasHost = ref<HTMLElement | null>(null);

const params = new URLSearchParams(window.location.search);
const initialStudyParam = params.get('study') as VisualStudyId | null;
const initialStudy: VisualStudyId =
  initialStudyParam && initialStudyParam in VISUAL_STUDIES ? initialStudyParam : 'miniature';
const hideHud = ref(params.get('hud') === '0');
const showStudyBar = ref(params.get('studies') === '1');

const currentStudy = ref<VisualStudyId>(initialStudy);
const activeTool = ref<ActiveTool>('look');
const treasury = ref(240);
const speed = ref<0 | 1 | 3>(1);
const timeOfDay = ref(0.31);
const day = ref(1);
const canUndo = ref(false);
const muted = ref(false);

const inspectedRef = ref<EntityRef | null>(null);
const inspection = ref<Inspection | null>(null);
const inspectorPos = ref<{ x: number; y: number }>({ x: 24, y: 80 });

const activeRibbon = ref<WorldEvent | null>(null);
let ribbonTimer: number | null = null;
let lastSeenEventId = 0;

const cursorFb = ref<CursorFeedback>({
  visible: false,
  x: 0,
  y: 0,
  label: '',
  valid: true,
});

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const bridge = new ScriptedValleyFixture();
const audio = new DioramaAudio();
let renderer: DioramaRenderer | null = null;
let toolController: ToolController | null = null;
let rafId = 0;

const timePhaseLabel = computed(() => {
  const t = timeOfDay.value;
  if (t >= 0.2 && t < 0.34) return 'Dawn';
  if (t >= 0.34 && t < 0.68) return 'Day';
  if (t >= 0.68 && t < 0.82) return 'Dusk';
  return 'Night';
});

function selectTool(tool: ActiveTool) {
  audio.playWoodClick();
  const next = activeTool.value === tool ? 'look' : tool;
  toolController?.setTool(next);
  if (next !== 'look') {
    inspectedRef.value = null;
    inspection.value = null;
  }
}

function setSpeed(s: 0 | 1 | 3) {
  audio.playWoodClick();
  bridge.apply({ type: 'SetSpeed', speed: s });
  speed.value = s;
}

function cycleTimeOfDay() {
  audio.playWoodClick();
  const stops = [0.25, 0.5, 0.75, 0.94];
  const next = stops.find((s) => s > timeOfDay.value + 0.04) ?? stops[0];
  bridge.apply({ type: 'SetTimeOfDay', normalized: next });
  timeOfDay.value = next;
}

function triggerUndo() {
  const res = bridge.apply({ type: 'Undo' });
  if (res.accepted) audio.playWoodClick();
}

function toggleMute() {
  muted.value = audio.toggleMute();
}

function rotateCamera(dir: -1 | 1) {
  audio.playWoodClick();
  renderer?.camera.rotateStep(dir);
}

function switchStudy(id: VisualStudyId) {
  audio.playWoodClick();
  currentStudy.value = id;
  renderer?.setStudy(id);
}

function closeInspector() {
  inspectedRef.value = null;
  inspection.value = null;
}

function showEventRibbon(ev: WorldEvent) {
  activeRibbon.value = ev;
  if (ev.kind === 'arrival' || ev.kind === 'reopened') {
    audio.playGentleChime();
  }
  if (ribbonTimer !== null) window.clearTimeout(ribbonTimer);
  ribbonTimer = window.setTimeout(() => {
    activeRibbon.value = null;
  }, 5200);
}

function syncInspectorPosition(insp: Inspection) {
  if (!renderer) return;
  const pt = renderer.projectTileToScreen(insp.worldPos);
  if (!pt) return;
  const cardW = 280;
  const cardH = 220;
  const x = Math.max(16, Math.min(window.innerWidth - cardW - 16, pt.x + 18));
  const y = Math.max(64, Math.min(window.innerHeight - cardH - 96, pt.y - 40));
  inspectorPos.value = { x, y };
}

function onKeyDown(e: KeyboardEvent) {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

  renderer?.camera.onKeyDown(e.code);

  if (e.code === 'Escape') {
    toolController?.setTool('look');
    closeInspector();
  } else if (e.code === 'Digit1') {
    selectTool('road');
  } else if (e.code === 'Digit2') {
    selectTool('homes');
  } else if (e.code === 'Digit3') {
    selectTool('work');
  } else if (e.code === 'Digit4') {
    selectTool('green');
  } else if (e.code === 'Digit5') {
    selectTool('clear');
  } else if (e.code === 'Space') {
    e.preventDefault();
    setSpeed(speed.value === 0 ? 1 : 0);
  } else if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') {
    e.preventDefault();
    triggerUndo();
  } else if (e.code === 'KeyV') {
    showStudyBar.value = !showStudyBar.value;
  }
}

function onKeyUp(e: KeyboardEvent) {
  renderer?.camera.onKeyUp(e.code);
}

function onResize() {
  if (!canvasHost.value || !renderer) return;
  renderer.resize(canvasHost.value.clientWidth, canvasHost.value.clientHeight);
}

onMounted(() => {
  if (!canvasHost.value) return;

  const initialTimeParam = params.get('time');
  if (initialTimeParam !== null) {
    const parsed = Number(initialTimeParam);
    if (!Number.isNaN(parsed)) {
      bridge.apply({ type: 'SetTimeOfDay', normalized: parsed });
    }
  }
  if (params.get('paused') === '1') {
    bridge.apply({ type: 'SetSpeed', speed: 0 });
  }

  renderer = new DioramaRenderer(canvasHost.value, initialStudy);
  toolController = new ToolController(renderer, bridge, audio, {
    onInspect(ref) {
      inspectedRef.value = ref;
      if (ref) {
        const insp = bridge.inspect(ref);
        inspection.value = insp;
        if (insp) syncInspectorPosition(insp);
      } else {
        inspection.value = null;
      }
    },
    onCursorFeedback(fb) {
      cursorFb.value = fb;
    },
    onToolChanged(tool) {
      activeTool.value = tool;
    },
  });

  // Expose deterministic inspection/benchmark hook for Playwright screenshot & perf runs
  (window as unknown as Record<string, unknown>).__DIORAMA__ = {
    setStudy: (id: VisualStudyId) => switchStudy(id),
    setTimeOfDay: (t: number) => {
      bridge.apply({ type: 'SetTimeOfDay', normalized: t });
      timeOfDay.value = t;
    },
    setSpeed: (s: 0 | 1 | 3) => setSpeed(s),
    setHudVisible: (v: boolean) => {
      hideHud.value = !v;
    },
    setCameraPose: (x: number, z: number, zoom: number, azimuthDeg?: number) => {
      renderer?.camera.setPose(x, z, zoom, azimuthDeg);
    },
    applyCommand: (cmd: Parameters<ScriptedValleyFixture['apply']>[0]) => bridge.apply(cmd),
    stepSeconds: (sec: number) => {
      const steps = Math.ceil(sec * 10);
      for (let i = 0; i < steps; i++) bridge.step(0.1);
    },
    inspectEntity: (ref: EntityRef | null) => {
      inspectedRef.value = ref;
      inspection.value = ref ? bridge.inspect(ref) : null;
      if (inspection.value) syncInspectorPosition(inspection.value);
    },
    getStats: () => renderer?.getStats(),
    getFrameSummary: (): Partial<ViewFrame> => {
      const f = bridge.viewFrame();
      return {
        tick: f.tick,
        day: f.day,
        timeOfDay: f.timeOfDay,
        treasury: f.treasury,
        buildings: f.buildings,
        trips: f.trips,
      };
    },
  };

  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  let lastMs = performance.now();
  const loop = (nowMs: number) => {
    const dt = Math.min(0.08, (nowMs - lastMs) / 1000);
    lastMs = nowMs;

    bridge.step(dt);
    const frame = bridge.viewFrame();

    treasury.value = frame.treasury;
    speed.value = frame.speed;
    timeOfDay.value = frame.timeOfDay;
    day.value = frame.day;
    canUndo.value = frame.canUndo;

    for (const ev of frame.events) {
      if (ev.id > lastSeenEventId) {
        lastSeenEventId = ev.id;
        showEventRibbon(ev);
      }
    }

    renderer?.renderFrame(frame, dt, nowMs * 0.001, reducedMotion);

    if (inspectedRef.value) {
      const fresh = bridge.inspect(inspectedRef.value);
      inspection.value = fresh;
      if (fresh) syncInspectorPosition(fresh);
    }

    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId);
  window.removeEventListener('resize', onResize);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  toolController?.dispose();
  renderer?.dispose();
  audio.dispose();
});
</script>

<template>
  <div class="viewport">
    <div ref="canvasHost" class="canvas-host" aria-label="The Valley diorama canvas"></div>

    <!-- Minimal top-left Purse & Clock -->
    <header v-if="!hideHud" class="hud-top-left">
      <div class="pill" title="Valley purse">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9e6d2c" stroke-width="2">
          <circle cx="12" cy="13" r="8" fill="#ebd39e" />
          <path d="M9 5h6l-1.5 3h-3L9 5Z" fill="#c99a4e" />
        </svg>
        <span class="purse-value">{{ treasury }}</span>
      </div>

      <div class="pill" aria-label="Time controls">
        <button
          class="time-label"
          type="button"
          title="Click to cycle Dawn · Day · Dusk · Night"
          @click="cycleTimeOfDay"
        >
          {{ timePhaseLabel }}
        </button>
        <button
          class="clock-btn"
          :class="{ active: speed === 0 }"
          type="button"
          aria-label="Pause"
          @click="setSpeed(0)"
        >
          ❚❚
        </button>
        <button
          class="clock-btn"
          :class="{ active: speed === 1 }"
          type="button"
          aria-label="Normal speed"
          @click="setSpeed(1)"
        >
          1×
        </button>
        <button
          class="clock-btn"
          :class="{ active: speed === 3 }"
          type="button"
          aria-label="Fast speed"
          @click="setSpeed(3)"
        >
          3×
        </button>
      </div>

      <div class="pill">
        <button class="icon-btn" type="button" title="Rotate left (Q)" @click="rotateCamera(-1)">⟲</button>
        <button class="icon-btn" type="button" title="Rotate right (E)" @click="rotateCamera(1)">⟳</button>
        <button class="icon-btn" type="button" :title="muted ? 'Unmute sound' : 'Mute sound'" @click="toggleMute">
          {{ muted ? '🔇' : '🔊' }}
        </button>
      </div>
    </header>

    <!-- Optional Visual Study Switcher (toggle with V or ?studies=1) -->
    <div v-if="!hideHud && showStudyBar" class="study-bar" role="group" aria-label="Visual study selector">
      <button
        v-for="id in STUDY_ORDER"
        :key="id"
        class="study-btn"
        :class="{ active: currentStudy === id }"
        type="button"
        @click="switchStudy(id)"
      >
        {{ VISUAL_STUDIES[id].name }}
      </button>
    </div>

    <!-- Subtle transient arrival / milestone ribbon -->
    <div v-if="!hideHud && activeRibbon" class="event-ribbon" role="status" aria-live="polite">
      <div class="event-ribbon-title">{{ activeRibbon.title }}</div>
      <div v-if="activeRibbon.subtitle" class="event-ribbon-sub">{{ activeRibbon.subtitle }}</div>
    </div>

    <!-- Contextual Inspector Card -->
    <aside
      v-if="!hideHud && inspection"
      class="inspector-card"
      :style="{ left: inspectorPos.x + 'px', top: inspectorPos.y + 'px' }"
      role="dialog"
      :aria-label="inspection.title"
    >
      <div class="inspector-header">
        <div>
          <span class="inspector-badge">{{ inspection.badge }}</span>
          <h2 class="inspector-title">{{ inspection.title }}</h2>
          <div class="inspector-subtitle">{{ inspection.subtitle }}</div>
        </div>
        <button class="inspector-close" type="button" aria-label="Close" @click="closeInspector">×</button>
      </div>

      <p class="inspector-summary">{{ inspection.summary }}</p>

      <div v-if="inspection.factors.length" class="factor-list">
        <span
          v-for="(f, idx) in inspection.factors"
          :key="idx"
          class="factor-chip"
          :class="f.sign === '+' ? 'pos' : f.sign === '-' ? 'neg' : 'neu'"
        >
          {{ f.sign }} {{ f.label }}
        </span>
      </div>

      <ul v-if="inspection.history.length" class="inspector-history">
        <li v-for="(h, idx) in inspection.history" :key="idx">{{ h }}</li>
      </ul>
    </aside>

    <!-- Floating cursor feedback while dragging/painting -->
    <div
      v-if="!hideHud && cursorFb.visible"
      class="cursor-tag"
      :class="{ invalid: !cursorFb.valid }"
      :style="{ left: cursorFb.x + 'px', top: cursorFb.y + 'px' }"
    >
      {{ cursorFb.valid ? '✓' : '✕' }} {{ cursorFb.label }}
    </div>

    <!-- Bottom-center five handmade tool tokens -->
    <nav v-if="!hideHud" class="tool-dock" aria-label="Steward tools">
      <button
        class="tool-token"
        :class="{ active: activeTool === 'road' }"
        type="button"
        title="Drag from an existing road (1)"
        @click="selectTool('road')"
      >
        <span class="token-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M5 19L9 5M19 19L15 5" stroke-linecap="round" />
            <path d="M12 7v3M12 14v3" stroke-linecap="round" stroke-dasharray="2 2" />
          </svg>
        </span>
        <span class="token-label">Road</span>
        <span class="token-key">1</span>
      </button>

      <button
        class="tool-token"
        :class="{ active: activeTool === 'homes' }"
        type="button"
        title="Designate lots for cottages along roads (2)"
        @click="selectTool('homes')"
      >
        <span class="token-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M4 11.5L12 5l8 6.5" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M6.5 10.5V19h11v-8.5" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="token-label">Homes</span>
        <span class="token-key">2</span>
      </button>

      <button
        class="tool-token"
        :class="{ active: activeTool === 'work' }"
        type="button"
        title="Designate lots for workshops along roads (3)"
        @click="selectTool('work')"
      >
        <span class="token-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14 6l4 4-8.5 8.5a2 2 0 0 1-2.8 0l-1.2-1.2a2 2 0 0 1 0-2.8L14 6Z" />
            <path d="M12 8l4 4" />
          </svg>
        </span>
        <span class="token-label">Work</span>
        <span class="token-key">3</span>
      </button>

      <button
        class="tool-token"
        :class="{ active: activeTool === 'green' }"
        type="button"
        title="Plant trees and meadow green (4)"
        @click="selectTool('green')"
      >
        <span class="token-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="9" r="5" />
            <path d="M12 14v6M9 20h6" stroke-linecap="round" />
          </svg>
        </span>
        <span class="token-label">Green</span>
        <span class="token-key">4</span>
      </button>

      <button
        class="tool-token"
        :class="{ active: activeTool === 'clear' }"
        type="button"
        title="Clear lanes or lots (5)"
        @click="selectTool('clear')"
      >
        <span class="token-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M5 17l7-9 7 5-5 6H7l-2-2Z" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="token-label">Clear</span>
        <span class="token-key">5</span>
      </button>

      <button
        v-if="canUndo"
        class="tool-token undo-token"
        type="button"
        title="Undo last action (Cmd/Ctrl+Z)"
        @click="triggerUndo"
      >
        <span class="token-icon" aria-hidden="true">↩</span>
        <span class="token-label">Undo</span>
        <span class="token-key">⌘Z</span>
      </button>
    </nav>
  </div>
</template>
