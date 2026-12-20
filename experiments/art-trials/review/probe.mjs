import { chromium } from '../../../web/node_modules/playwright-core/index.mjs';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'http://127.0.0.1:5190';
const studios = [
  { id: 'a', url: `${BASE}/studio-a` },
  { id: 'b', url: `${BASE}/studio-b` },
  { id: 'c', url: `${BASE}/studio-c` },
];

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const results = {};

for (const st of studios) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

  await page.goto(`${st.url}/?view=near&time=0.5&paused=1&hud=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__TRIAL__ && window.__TRIAL__.ready), { timeout: 20000 });
  await page.waitForTimeout(300);

  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  const shot = async () => await canvas.screenshot();
  const same = (b1, b2) => b1.equals(b2);

  const bufInitial = await shot();

  // 1. Test N key day->night toggle
  await page.keyboard.press('n');
  await page.waitForTimeout(450);
  const bufAfterN = await shot();
  const nKeyChanged = !same(bufInitial, bufAfterN);
  // Restore day via slider or N again
  const slider = page.locator('input[type="range"]').first();
  const sliderCount = await slider.count();
  let sliderChanged = false;
  if (sliderCount > 0) {
    await slider.fill('0.5');
    await slider.dispatchEvent('input');
    await slider.dispatchEvent('change');
    await page.waitForTimeout(400);
    const bufAfterSlider = await shot();
    sliderChanged = !same(bufAfterN, bufAfterSlider);
  }

  // 2. Test wheel zoom
  const bufBeforeZoom = await shot();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(350);
  const bufAfterZoom = await shot();
  const zoomChanged = !same(bufBeforeZoom, bufAfterZoom);

  // 3. Test drag pan
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.4, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  const bufAfterPan = await shot();
  const panChanged = !same(bufAfterZoom, bufAfterPan);

  // 4. Reset to near view and test click-select on R05 (approximate via API verify + clicking center-left)
  await page.evaluate(() => {
    window.__TRIAL__.setView('near');
    window.__TRIAL__.setTime(0.5);
    window.__TRIAL__.select(null);
  });
  await page.waitForTimeout(300);
  const textBeforeSelect = await page.locator('body').innerText();
  // Try clicking across several spots where R05 usually sits (west of center)
  let clickSelectedText = null;
  for (const [fx, fy] of [[0.25, 0.38], [0.22, 0.35], [0.28, 0.40], [0.35, 0.45], [0.5, 0.5]]) {
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await page.waitForTimeout(200);
    const txt = (await page.locator('body').innerText()).trim();
    if (txt.includes('Moreau') || txt.includes('R05') || txt.includes('R04') || txt.includes('R03') || txt.includes('R01') || txt.includes('R02') || txt.includes('R06')) {
      clickSelectedText = txt.replace(/\s+/g, ' ').slice(0, 140);
      break;
    }
  }

  // Also verify programmatic select('R05')
  await page.evaluate(() => window.__TRIAL__.select('R05'));
  await page.waitForTimeout(200);
  const apiSelectText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();

  // Check URL param compliance: lifecycle vacant night + tile=4
  await page.goto(`${st.url}/?view=lifecycle&state=vacant&time=0.92&paused=1&hud=0`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__TRIAL__ && window.__TRIAL__.ready), { timeout: 20000 });
  const hudHiddenText = (await page.locator('body').innerText()).trim();

  results[st.id] = {
    nKeyChanged,
    sliderPresent: sliderCount > 0,
    sliderChanged,
    zoomChanged,
    panChanged,
    clickSelected: Boolean(clickSelectedText),
    clickSelectedText,
    apiSelectText: apiSelectText.slice(0, 160),
    hudHiddenEmpty: hudHiddenText.length === 0,
    hudHiddenText: hudHiddenText.slice(0, 80),
    errors,
  };
  await page.close();
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
