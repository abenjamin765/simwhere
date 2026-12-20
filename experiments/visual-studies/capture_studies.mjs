import { chromium } from '../../web/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve(import.meta.dirname, 'screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const URL = process.env.DIORAMA_URL || 'http://127.0.0.1:4173';
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=metal',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--window-size=1440,900',
  ],
});

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${URL}/?hud=0&paused=1`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => Boolean(window.__DIORAMA__));

// Build a shared representative hamlet so all 3 visual studies are compared on the exact same village
await page.evaluate(() => {
  const api = window.__DIORAMA__;
  // Build a village lane north from country road toward the Old Mill and a south spur
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 19 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 19 }, { x: 26, z: 19 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 24 }, { x: 18, z: 29 }] });
  api.applyCommand({ type: 'BuildRoad', path: [{ x: 18, z: 27 }, { x: 14, z: 27 }] });

  // Designate homes, a workshop, and green space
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
      { x: 24, z: 20 },
    ],
  });
  api.applyCommand({
    type: 'Designate',
    kind: 'green',
    tiles: [
      { x: 16, z: 22 },
      { x: 15, z: 23 },
      { x: 19, z: 26 },
    ],
  });

  // Advance scripted fixture so cottages rise & accrete, workshop opens, mill reopens, and walkers appear
  api.setSpeed(1);
  api.stepSeconds(130);
  api.setSpeed(0);
});

const studies = ['miniature', 'storybook', 'railway'];

for (const study of studies) {
  await page.evaluate((s) => {
    window.__DIORAMA__.setStudy(s);
    window.__DIORAMA__.setTimeOfDay(0.46);
    window.__DIORAMA__.setCameraPose(-2.0, 0.0, 0.72, 45);
  }, study);
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT_DIR, `study-${study}-overview.png`) });

  await page.evaluate(() => {
    window.__DIORAMA__.setTimeOfDay(0.48);
    window.__DIORAMA__.setCameraPose(-3.2, -1.2, 1.85, 45);
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT_DIR, `study-${study}-closeup.png`) });

  await page.evaluate(() => {
    window.__DIORAMA__.setTimeOfDay(0.92);
    window.__DIORAMA__.setCameraPose(-3.2, -1.2, 1.85, 45);
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT_DIR, `study-${study}-night.png`) });

  console.log(`Captured visual study: ${study}`);
}

await browser.close();
