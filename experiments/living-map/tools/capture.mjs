import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../web/node_modules/playwright-core/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../shots');
const base = process.env.LAB_URL ?? 'http://127.0.0.1:5194/';
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const shots = [
  { name: 'catalog-regional-painted', q: 'hud=0&scene=catalog&scale=regional&treatment=painted' },
  { name: 'catalog-city-painted', q: 'hud=0&scene=catalog&scale=city&treatment=painted' },
  { name: 'mixed-city-painted', q: 'hud=0&scene=mixed&scale=city&treatment=painted' },
  { name: 'mixed-city-graphic', q: 'hud=0&scene=mixed&scale=city&treatment=graphic' },
  { name: 'mixed-city-cartographic', q: 'hud=0&scene=mixed&scale=city&treatment=cartographic' },
  { name: 'mixed-regional-painted', q: 'hud=0&scene=mixed&scale=regional&treatment=painted' },
  { name: 'mixed-neighborhood-painted', q: 'hud=0&scene=mixed&scale=neighborhood&treatment=painted' },
  { name: 'mixed-grayscale', q: 'hud=0&scene=mixed&scale=city&treatment=painted&evalMode=grayscale' },
  { name: 'mixed-silhouette', q: 'hud=0&scene=mixed&scale=city&treatment=painted&evalMode=silhouette' },
  { name: 'mixed-night', q: 'hud=0&scene=mixed&scale=city&treatment=painted&time=night' },
  { name: 'street-epoch-0', q: 'hud=0&scene=street&scale=city&treatment=painted&epoch=0' },
  { name: 'street-epoch-4', q: 'hud=0&scene=street&scale=city&treatment=painted&epoch=4' },
  { name: 'unequal-city', q: 'hud=0&scene=unequal&scale=city&treatment=painted' },
  { name: 'dense-city', q: 'hud=0&scene=dense&scale=city&treatment=painted' },
  { name: 'dense-regional', q: 'hud=0&scene=dense&scale=regional&treatment=painted' },
  { name: 'lab-hud', q: 'hud=1&scene=mixed&scale=city&treatment=painted' },
];

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const metrics = {};

for (const shot of shots) {
  await page.goto(`${base}?${shot.q}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__LIVING_MAP__?.ready === true);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, `${shot.name}.png`) });
  metrics[shot.name] = await page.evaluate(() => window.__LIVING_MAP__.stats());
}

const perfViews = [
  { name: 'mixed-city', q: 'hud=0&scene=mixed&scale=city&treatment=painted' },
  { name: 'dense-city', q: 'hud=0&scene=dense&scale=city&treatment=painted' },
  { name: 'catalog-regional', q: 'hud=0&scene=catalog&scale=regional&treatment=painted' },
];
const perf = {};
for (const view of perfViews) {
  await page.goto(`${base}?${view.q}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__LIVING_MAP__?.ready === true);
  await page.waitForTimeout(1200);
  const samples = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(250);
    samples.push(await page.evaluate(() => window.__LIVING_MAP__.stats()));
  }
  const fps = samples.map((s) => s.fps).filter((n) => n > 0);
  perf[view.name] = {
    fpsAvg: fps.reduce((a, b) => a + b, 0) / fps.length,
    fpsMin: Math.min(...fps),
    drawCalls: samples.at(-1).drawCalls,
    triangles: samples.at(-1).triangles,
    buildings: samples.at(-1).buildings,
    samples: fps,
  };
}

fs.writeFileSync(path.join(outDir, 'metrics.json'), JSON.stringify({ shots: metrics, perf, capturedAt: new Date().toISOString() }, null, 2));
await browser.close();
console.log(JSON.stringify(perf, null, 2));
