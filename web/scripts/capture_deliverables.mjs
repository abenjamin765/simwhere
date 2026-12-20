import { chromium } from '../node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SHOTS_DIR = path.join(ROOT, 'docs', 'media', 'screenshots');
const VIDEO_TMP_DIR = path.join(ROOT, 'docs', 'media', 'tmp-video');
const BENCH_OUT = path.join(ROOT, 'docs', 'benchmarks', 'chrome-m1max-raw.json');

fs.mkdirSync(SHOTS_DIR, { recursive: true });
fs.mkdirSync(VIDEO_TMP_DIR, { recursive: true });
fs.mkdirSync(path.dirname(BENCH_OUT), { recursive: true });

const URL = process.env.DIORAMA_URL || 'http://127.0.0.1:5179';
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=metal',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ],
});

// ============================================================
// 1. SCREENSHOT MATRIX (1440x900)
// ============================================================
const shotPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await shotPage.goto(`${URL}/?study=miniature&paused=1&time=0.28`, { waitUntil: 'networkidle' });
await shotPage.waitForFunction(() => Boolean(window.__DIORAMA__));
await shotPage.waitForTimeout(450);

// 00: Untouched valley as the player first sees it (with minimal HUD)
await shotPage.screenshot({ path: path.join(SHOTS_DIR, '00-initial-valley-hud.png') });

// Populate a charming lived-in village for the Dawn/Noon/Dusk/Night matrix
await shotPage.evaluate(() => {
  const api = window.__DIORAMA__;
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 19 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 19 }, { x: 26, z: 19 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 26, z: 19 }, { x: 26, z: 20 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 29 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 27 }, { x: 14, z: 27 }] });

  api.applyCommand({
    type: 'Designate',
    kind: 'homes',
    tiles: [
      { x: 17, z: 22 },
      { x: 17, z: 20 },
      { x: 19, z: 21 },
      { x: 17, z: 26 },
      { x: 15, z: 26 },
      { x: 16, z: 28 },
    ],
  });
  api.applyCommand({
    type: 'Designate',
    kind: 'work',
    tiles: [
      { x: 22, z: 18 },
      { x: 24, z: 18 },
    ],
  });
  api.applyCommand({
    type: 'Designate',
    kind: 'green',
    tiles: [
      { x: 16, z: 22 },
      { x: 15, z: 23 },
      { x: 19, z: 26 },
      { x: 20, z: 22 },
    ],
  });

  api.setSpeed(1);
  api.stepSeconds(135);
  api.setSpeed(0);
});

// Capture UI-on Inspector Card shot (click the reopened Old Mill / cottage)
await shotPage.evaluate(() => {
  const api = window.__DIORAMA__;
  api.setTimeOfDay(0.46);
  api.setCameraPose(-1.5, -1.5, 1.75, 45);
  api.inspectEntity({ kind: 'building', id: 1 });
});
await shotPage.waitForTimeout(350);
await shotPage.screenshot({ path: path.join(SHOTS_DIR, '01-inspector-hud.png') });

// Hide HUD for Screenshot / Squint / Night tests (Dawn, Noon, Dusk, Night x Far & Near)
await shotPage.evaluate(() => {
  window.__DIORAMA__.inspectEntity(null);
  window.__DIORAMA__.setHudVisible(false);
});

const times = [
  { name: 'dawn', t: 0.25 },
  { name: 'noon', t: 0.49 },
  { name: 'dusk', t: 0.74 },
  { name: 'night', t: 0.93 },
];

for (const slot of times) {
  await shotPage.evaluate((t) => {
    window.__DIORAMA__.setTimeOfDay(t);
    window.__DIORAMA__.setCameraPose(-1.5, 0.0, 0.72, 45);
  }, slot.t);
  await shotPage.waitForTimeout(300);
  await shotPage.screenshot({ path: path.join(SHOTS_DIR, `${slot.name}-far.png`) });

  await shotPage.evaluate((t) => {
    window.__DIORAMA__.setTimeOfDay(t);
    window.__DIORAMA__.setCameraPose(-1.8, -1.2, 1.85, 45);
  }, slot.t);
  await shotPage.waitForTimeout(300);
  await shotPage.screenshot({ path: path.join(SHOTS_DIR, `${slot.name}-near.png`) });
  console.log(`Captured ${slot.name} (far & near)`);
}

// ============================================================
// 2. PERFORMANCE BENCHMARK (1920x1080)
// ============================================================
const benchPage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await benchPage.goto(`${URL}/?study=miniature`, { waitUntil: 'networkidle' });
await benchPage.waitForFunction(() => Boolean(window.__DIORAMA__));

await benchPage.evaluate(() => {
  const api = window.__DIORAMA__;
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 18 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 19 }, { x: 26, z: 19 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 30 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 27 }, { x: 13, z: 27 }] });
  api.applyCommand({
    type: 'Designate',
    kind: 'homes',
    tiles: [
      { x: 17, z: 22 }, { x: 17, z: 20 }, { x: 19, z: 21 },
      { x: 17, z: 26 }, { x: 15, z: 26 }, { x: 16, z: 28 },
      { x: 14, z: 26 }, { x: 19, z: 28 },
    ],
  });
  api.applyCommand({
    type: 'Designate',
    kind: 'work',
    tiles: [{ x: 22, z: 18 }, { x: 24, z: 18 }],
  });
  api.stepSeconds(140);
});

async function measureView(label, pose) {
  await benchPage.evaluate((p) => {
    window.__DIORAMA__.setCameraPose(p.x, p.z, p.zoom, p.az);
  }, pose);
  await benchPage.waitForTimeout(500);

  return benchPage.evaluate(async (viewLabel) => {
    const deltas = [];
    let last = performance.now();
    await new Promise((resolve) => {
      let count = 0;
      function step(now) {
        deltas.push(now - last);
        last = now;
        count++;
        if (count >= 180) resolve();
        else requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
    const sorted = [...deltas].sort((a, b) => a - b);
    const avgMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    const p95Ms = sorted[Math.floor(sorted.length * 0.95)];
    const p99Ms = sorted[Math.floor(sorted.length * 0.99)];
    const stats = window.__DIORAMA__.getStats();
    const summary = window.__DIORAMA__.getFrameSummary();
    return {
      view: viewLabel,
      framesMeasured: deltas.length,
      avgFps: Number((1000 / avgMs).toFixed(1)),
      avgFrameMs: Number(avgMs.toFixed(2)),
      p95FrameMs: Number(p95Ms.toFixed(2)),
      p99FrameMs: Number(p99Ms.toFixed(2)),
      renderCpuMs: stats.frameTimeMs,
      drawCalls: stats.drawCalls,
      triangles: stats.triangles,
      geometries: stats.geometries,
      textures: stats.textures,
      buildings: summary.buildings?.length ?? 0,
      activeTrips: summary.trips?.length ?? 0,
    };
  }, label);
}

const farBench = await measureView('far-overview-1080p', { x: -1.5, z: 0, zoom: 0.72, az: 45 });
const nearBench = await measureView('near-village-1080p', { x: -1.8, z: -1.2, zoom: 1.85, az: 45 });

const benchPayload = {
  timestamp: new Date().toISOString(),
  viewport: '1920x1080',
  browser: 'Google Chrome (Headless Metal WebGL2)',
  hardware: 'Apple M1 Max (macOS)',
  results: [farBench, nearBench],
};
fs.writeFileSync(BENCH_OUT, JSON.stringify(benchPayload, null, 2));
console.log('Benchmark results:', JSON.stringify(benchPayload, null, 2));
await benchPage.close();
await shotPage.close();

// ============================================================
// 3. ~60-SECOND GAMEPLAY VIDEO RECORDING (1280x720)
// ============================================================
const videoContext = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: {
    dir: VIDEO_TMP_DIR,
    size: { width: 1280, height: 720 },
  },
});
const vPage = await videoContext.newPage();
await vPage.goto(`${URL}/?study=miniature&time=0.28`, { waitUntil: 'networkidle' });
await vPage.waitForFunction(() => Boolean(window.__DIORAMA__));

// 0-7s: Contemplative dawn opening + gentle camera pan/rotate
await vPage.waitForTimeout(3500);
await vPage.keyboard.press('KeyE');
await vPage.waitForTimeout(2000);
await vPage.keyboard.press('KeyQ');
await vPage.waitForTimeout(2000);

// 7-17s: Select Road tool and lay village lanes + connect to Old Mill
await vPage.keyboard.press('Digit1');
await vPage.waitForTimeout(1200);
await vPage.evaluate(() => {
  const api = window.__DIORAMA__;
  api.setCameraPose(-2.0, -0.5, 1.35, 45);
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 19 }] });
});
await vPage.waitForTimeout(2200);
await vPage.evaluate(() => {
  window.__DIORAMA__.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 19 }, { x: 26, z: 19 }] });
  window.__DIORAMA__.applyCommand({ type: 'BuildRoad', path: [{ x: 26, z: 19 }, { x: 26, z: 20 }] });
});
await vPage.waitForTimeout(3500);
await vPage.evaluate(() => {
  window.__DIORAMA__.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 29 }] });
  window.__DIORAMA__.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 27 }, { x: 14, z: 27 }] });
});
await vPage.waitForTimeout(2000);

// 17-27s: Designate Homes, Work, and Green
await vPage.keyboard.press('Digit2');
await vPage.waitForTimeout(1000);
await vPage.evaluate(() => {
  window.__DIORAMA__.applyCommand({
    type: 'Designate',
    kind: 'homes',
    tiles: [{ x: 17, z: 22 }, { x: 17, z: 20 }, { x: 19, z: 21 }],
  });
});
await vPage.waitForTimeout(2500);
await vPage.evaluate(() => {
  window.__DIORAMA__.applyCommand({
    type: 'Designate',
    kind: 'homes',
    tiles: [{ x: 17, z: 26 }, { x: 15, z: 26 }, { x: 16, z: 28 }],
  });
});
await vPage.waitForTimeout(2000);
await vPage.keyboard.press('Digit3');
await vPage.evaluate(() => {
  window.__DIORAMA__.applyCommand({
    type: 'Designate',
    kind: 'work',
    tiles: [{ x: 22, z: 18 }, { x: 24, z: 18 }],
  });
});
await vPage.waitForTimeout(2000);
await vPage.keyboard.press('Digit4');
await vPage.evaluate(() => {
  window.__DIORAMA__.applyCommand({
    type: 'Designate',
    kind: 'green',
    tiles: [{ x: 16, z: 22 }, { x: 15, z: 23 }, { x: 19, z: 26 }],
  });
});
await vPage.keyboard.press('Escape');

// 27-45s: Speed up 3x to watch carts arrive, construction scaffolds rise, cottages accrete, walkers commute
await vPage.evaluate(() => {
  window.__DIORAMA__.setSpeed(3);
  window.__DIORAMA__.setCameraPose(-2.5, -1.0, 1.75, 45);
});
await vPage.waitForTimeout(11000);

// Inspect the reopened Old Mill
await vPage.evaluate(() => {
  window.__DIORAMA__.setSpeed(1);
  window.__DIORAMA__.inspectEntity({ kind: 'building', id: 1 });
});
await vPage.waitForTimeout(4500);

// Inspect a cottage
await vPage.evaluate(() => {
  const s = window.__DIORAMA__.getFrameSummary();
  const cottage = s.buildings?.find((b) => b.kind === 'cottage' && b.state === 'occupied');
  if (cottage) window.__DIORAMA__.inspectEntity({ kind: 'building', id: cottage.id });
});
await vPage.waitForTimeout(4500);
await vPage.keyboard.press('Escape');

// 45-60s: Smooth transition through Dusk into Night with glowing windows, pull out to full plinth
await vPage.evaluate(() => {
  window.__DIORAMA__.setTimeOfDay(0.73);
  window.__DIORAMA__.setSpeed(3);
});
await vPage.waitForTimeout(6000);
await vPage.evaluate(() => {
  window.__DIORAMA__.setTimeOfDay(0.92);
  window.__DIORAMA__.setSpeed(1);
  window.__DIORAMA__.setCameraPose(-1.5, 0.0, 0.78, 45);
});
await vPage.waitForTimeout(6500);

const videoPath = await vPage.video()?.path();
await videoContext.close();
await browser.close();

console.log('Recorded raw video:', videoPath);
