import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '../../../web/node_modules/playwright-core/index.mjs';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function parseArgs(argv) {
  const args = { target: '', url: '', out: '', perf: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--target') args.target = argv[++i];
    else if (a === '--url') args.url = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--perf') args.perf = true;
  }
  if (!args.target || !args.url || !args.out) {
    console.error('Usage: node tools/capture.mjs --target a|b|c|reference|baseline --url <base> --out <dir> [--perf]');
    process.exit(1);
  }
  return args;
}

const args = parseArgs(process.argv);
fs.mkdirSync(args.out, { recursive: true });

const baseUrl = args.url.replace(/\/+$/, '');
const launchArgs = [
  '--use-gl=angle',
  '--use-angle=metal',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
];

async function populateBaseline(page) {
  await page.evaluate(() => {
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
        { x: 17, z: 22 }, { x: 17, z: 20 }, { x: 19, z: 21 },
        { x: 17, z: 26 }, { x: 15, z: 26 }, { x: 16, z: 28 },
      ],
    });
    api.applyCommand({ type: 'Designate', kind: 'work', tiles: [{ x: 22, z: 18 }, { x: 24, z: 18 }] });
    api.applyCommand({
      type: 'Designate',
      kind: 'green',
      tiles: [{ x: 16, z: 22 }, { x: 15, z: 23 }, { x: 19, z: 26 }, { x: 20, z: 22 }],
    });
  });
}

async function waitTrialReady(page) {
  await page.waitForFunction(() => Boolean(window.__TRIAL__ && window.__TRIAL__.ready), { timeout: 30000 });
  await page.waitForTimeout(600);
}

async function measureRaf(page, warmupMs = 1000, frames = 300) {
  await page.waitForTimeout(warmupMs);
  return page.evaluate(async (n) => {
    const deltas = [];
    let last = performance.now();
    await new Promise((resolve) => {
      let c = 0;
      function tick(now) {
        deltas.push(now - last);
        last = now;
        c++;
        if (c >= n) resolve();
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    const sorted = [...deltas].sort((a, b) => a - b);
    const avgMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    const p50 = sorted[Math.floor(sorted.length * 0.5)];
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    const mem = performance.memory ? performance.memory.usedJSHeapSize : null;
    const resources = performance.getEntriesByType('resource');
    let transferBytes = 0;
    let decodedBytes = 0;
    for (const r of resources) {
      transferBytes += r.transferSize || 0;
      decodedBytes += r.decodedBodySize || 0;
    }
    const nav = performance.getEntriesByType('navigation')[0];
    if (nav) {
      transferBytes += nav.transferSize || 0;
      decodedBytes += nav.decodedBodySize || 0;
    }
    return {
      framesMeasured: deltas.length,
      avgFps: Number((1000 / avgMs).toFixed(1)),
      avgFrameMs: Number(avgMs.toFixed(2)),
      p50FrameMs: Number(p50.toFixed(2)),
      p95FrameMs: Number(p95.toFixed(2)),
      heapUsedMB: mem !== null ? Number((mem / (1024 * 1024)).toFixed(2)) : null,
      transferKB: Number((transferBytes / 1024).toFixed(1)),
      decodedKB: Number((decodedBytes / 1024).toFixed(1)),
      stats: window.__TRIAL__ ? window.__TRIAL__.stats() : window.__DIORAMA__ ? window.__DIORAMA__.getStats() : null,
    };
  }, frames);
}

// 1. Screenshot capture pass (1440x900)
const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true, args: launchArgs });
const consoleErrors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(`console.error: ${msg.text()}`);
});

if (args.target === 'baseline') {
  await page.goto(`${baseUrl}/?study=miniature&paused=1&time=0.49&hud=0`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__DIORAMA__), { timeout: 30000 });
  await populateBaseline(page);
  await page.evaluate(() => {
    const api = window.__DIORAMA__;
    api.setSpeed(1);
    api.stepSeconds(135);
    api.setSpeed(0);
    api.setHudVisible(false);
  });

  const shots = [
    { name: 'far-day', t: 0.49, pose: [-1.5, 0, 0.72, 45] },
    { name: 'far-golden', t: 0.72, pose: [-1.5, 0, 0.72, 45] },
    { name: 'far-night', t: 0.93, pose: [-1.5, 0, 0.72, 45] },
    { name: 'near-day', t: 0.49, pose: [-1.8, -1.2, 1.85, 45] },
    { name: 'near-night', t: 0.93, pose: [-1.8, -1.2, 1.85, 45] },
  ];
  for (const s of shots) {
    await page.evaluate(({ t, pose }) => {
      window.__DIORAMA__.setTimeOfDay(t);
      window.__DIORAMA__.setCameraPose(pose[0], pose[1], pose[2], pose[3]);
    }, s);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(args.out, `${s.name}.png`) });
  }
  // near-select (HUD on, building 1 inspected)
  await page.evaluate(() => {
    window.__DIORAMA__.setTimeOfDay(0.49);
    window.__DIORAMA__.setCameraPose(-1.8, -1.2, 1.85, 45);
    window.__DIORAMA__.setHudVisible(true);
    window.__DIORAMA__.inspectEntity({ kind: 'building', id: 1 });
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(args.out, 'near-select.png') });

  // Lifecycle shots on fresh pages (~site, ~stage1, ~stage3)
  const lcSteps = [
    { name: 'lifecycle-new-day', sec: 5, t: 0.49 },
    { name: 'lifecycle-established-day', sec: 40, t: 0.49 },
    { name: 'lifecycle-expanded-day', sec: 135, t: 0.49 },
    { name: 'lifecycle-established-night', sec: 40, t: 0.93 },
  ];
  for (const lc of lcSteps) {
    const lp = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await lp.goto(`${baseUrl}/?study=miniature&paused=1&time=${lc.t}&hud=0`, { waitUntil: 'networkidle' });
    await lp.waitForFunction(() => Boolean(window.__DIORAMA__), { timeout: 30000 });
    await lp.evaluate((sec) => {
      const api = window.__DIORAMA__;
      api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 19 }] });
      api.applyCommand({ type: 'Designate', kind: 'homes', tiles: [{ x: 17, z: 22 }] });
      api.setSpeed(1);
      api.stepSeconds(sec);
      api.setSpeed(0);
      api.setHudVisible(false);
      api.setCameraPose(-4.2, -1.2, 2.75, 45);
    }, lc.sec);
    await lp.waitForTimeout(350);
    await lp.screenshot({ path: path.join(args.out, `${lc.name}.png`) });
    await lp.close();
  }
  console.log(`Captured baseline shots to ${args.out} (vacant marked N/A in baseline)`);
} else {
  const shotList = [
    { name: 'far-day', q: 'view=far&time=0.5&paused=1&hud=0' },
    { name: 'far-golden', q: 'view=far&time=0.72&paused=1&hud=0' },
    { name: 'far-night', q: 'view=far&time=0.92&paused=1&hud=0' },
    { name: 'near-day', q: 'view=near&time=0.5&paused=1&hud=0' },
    { name: 'near-night', q: 'view=near&time=0.92&paused=1&hud=0' },
    { name: 'lifecycle-new-day', q: 'view=lifecycle&time=0.5&state=new&paused=1&hud=0' },
    { name: 'lifecycle-established-day', q: 'view=lifecycle&time=0.5&state=established&paused=1&hud=0' },
    { name: 'lifecycle-expanded-day', q: 'view=lifecycle&time=0.5&state=expanded&paused=1&hud=0' },
    { name: 'lifecycle-vacant-day', q: 'view=lifecycle&time=0.5&state=vacant&paused=1&hud=0' },
    { name: 'lifecycle-established-night', q: 'view=lifecycle&time=0.92&state=established&paused=1&hud=0' },
    { name: 'lifecycle-vacant-night', q: 'view=lifecycle&time=0.92&state=vacant&paused=1&hud=0' },
    { name: 'near-select', q: 'view=near&time=0.5&select=R05&paused=1&hud=1' },
  ];

  // Navigate once and drive via API where safe, or navigate cleanly for guaranteed URL param coverage
  for (const s of shotList) {
    await page.goto(`${baseUrl}/?${s.q}`, { waitUntil: 'networkidle' });
    await waitTrialReady(page);
    await page.screenshot({ path: path.join(args.out, `${s.name}.png`) });
  }
  console.log(`Captured ${shotList.length} shots for ${args.target} to ${args.out}`);
}

await browser.close();

// 2. Optional performance benchmark pass (1920x1080, vsync off, unpaused)
if (args.perf) {
  const perfBrowser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [...launchArgs, '--disable-gpu-vsync', '--disable-frame-rate-limit'],
  });
  const pp = await perfBrowser.newPage({ viewport: { width: 1920, height: 1080 } });
  const results = {
    target: args.target,
    url: baseUrl,
    environment: 'Apple M1 Max, headless Chrome/Metal (1920x1080, vsync disabled)',
    measuredAt: new Date().toISOString(),
    views: {},
    consoleErrors,
  };

  if (args.target === 'baseline') {
    await pp.goto(`${baseUrl}/?study=miniature`, { waitUntil: 'networkidle' });
    await pp.waitForFunction(() => Boolean(window.__DIORAMA__), { timeout: 30000 });
    await populateBaseline(pp);
    await pp.evaluate(() => {
      window.__DIORAMA__.setSpeed(1);
      window.__DIORAMA__.stepSeconds(135);
      window.__DIORAMA__.setCameraPose(-1.5, 0, 0.72, 45);
    });
    results.views.far = await measureRaf(pp);
    await pp.evaluate(() => window.__DIORAMA__.setCameraPose(-1.8, -1.2, 1.85, 45));
    results.views.near = await measureRaf(pp);
    results.views.tile4 = { status: 'N/A (not supported in baseline Diorama)' };
  } else {
    await pp.goto(`${baseUrl}/?view=far&time=0.5&paused=0`, { waitUntil: 'networkidle' });
    await waitTrialReady(pp);
    results.views.far = await measureRaf(pp);
    await pp.evaluate(() => window.__TRIAL__.setView('near'));
    results.views.near = await measureRaf(pp);
    await pp.goto(`${baseUrl}/?view=far&time=0.5&paused=0&tile=4`, { waitUntil: 'networkidle' });
    await waitTrialReady(pp);
    results.views.tile4 = await measureRaf(pp);
  }

  await perfBrowser.close();
  fs.writeFileSync(path.join(args.out, 'metrics.json'), JSON.stringify(results, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${path.join(args.out, 'metrics.json')}`);
}

if (consoleErrors.length > 0) {
  console.warn(`Console errors observed (${consoleErrors.length}):`);
  for (const e of consoleErrors.slice(0, 10)) console.warn(`  ${e}`);
}
