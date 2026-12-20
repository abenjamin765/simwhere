import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '../../../web/node_modules/playwright-core/index.mjs';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT_DIR = path.resolve('review/squint');
fs.mkdirSync(OUT_DIR, { recursive: true });

const targets = ['baseline', 'a', 'b', 'c'];
const shots = ['far-day', 'near-day'];

const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const items = [];
for (const t of targets) {
  for (const s of shots) {
    const file = path.resolve(`review/shots/${t}/${s}.png`);
    const b64 = fs.readFileSync(file).toString('base64');
    const outPath = path.join(OUT_DIR, `${t}-${s}-squint.png`);
    const dataUrl = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      // Downsample to 25% (360x225) with blur, then upscale back to 720x450 for crisp inspection
      const sw = Math.round(img.width * 0.25);
      const sh = Math.round(img.height * 0.25);
      const small = document.createElement('canvas');
      small.width = sw;
      small.height = sh;
      const sctx = small.getContext('2d');
      sctx.filter = 'blur(2.2px)';
      sctx.drawImage(img, 0, 0, sw, sh);

      const out = document.createElement('canvas');
      out.width = Math.round(img.width * 0.5);
      out.height = Math.round(img.height * 0.5);
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(small, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    }, b64);
    fs.writeFileSync(outPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
    items.push({ label: `${t.toUpperCase()} — ${s}`, dataUrl });
  }
}

// Build a single 2x4 comparison grid (cols: far-day, near-day; rows: baseline, a, b, c)
const sheetUrl = await page.evaluate(async (entries) => {
  const w = 720;
  const h = 450;
  const pad = 16;
  const header = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w * 2 + pad * 3;
  canvas.height = (h + header) * 4 + pad * 5;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = '#f4f4f5';

  for (let i = 0; i < entries.length; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const x = pad + col * (w + pad);
    const y = pad + row * (h + header + pad);
    const img = new Image();
    img.src = entries[i].dataUrl;
    await img.decode();
    ctx.fillText(entries[i].label, x + 4, y + 22);
    ctx.drawImage(img, x, y + header, w, h);
  }
  return canvas.toDataURL('image/png');
}, items);

fs.writeFileSync(path.join(OUT_DIR, 'squint-grid.png'), Buffer.from(sheetUrl.split(',')[1], 'base64'));
await browser.close();
console.log(`Wrote squint tests and squint-grid.png to ${OUT_DIR}`);
