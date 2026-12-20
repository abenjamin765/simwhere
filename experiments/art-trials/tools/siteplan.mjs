import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../web/node_modules/playwright-core/index.mjs';
import {
  bridgeDeckRect,
  carriagewayPolygon,
  computeBuildingGeometry,
  footwayPolygons,
  heightAt,
  loadFixture,
  riverCenterline,
} from './fixture-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_SVG = path.resolve(__dirname, '..', 'fixture', 'siteplan.svg');
const OUT_PNG = path.resolve(__dirname, '..', 'fixture', 'siteplan.png');
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const fx = loadFixture();
const line = riverCenterline(fx);
const cwPoly = carriagewayPolygon(fx);
const fwPolys = footwayPolygons(fx);
const bridgeRect = bridgeDeckRect(fx);

const { minX, maxX, minZ, maxZ } = fx.terrain.bounds;
const W = 1200;
const H = 1000;
const sx = (x) => ((x - minX) / (maxX - minX)) * W;
const sz = (z) => ((z - minZ) / (maxZ - minZ)) * H;
const sw = (d) => (d / (maxX - minX)) * W;
const polyStr = (poly) => poly.map(([x, z]) => `${sx(x).toFixed(1)},${sz(z).toFixed(1)}`).join(' ');

// Build contour dots / subtle elevation grid
const elevRects = [];
const step = 4;
for (let z = minZ; z < maxZ; z += step) {
  for (let x = minX; x < maxX; x += step) {
    const h = heightAt(x + step / 2, z + step / 2, fx, line);
    let fill = '#dbe3c7';
    if (h < 0) fill = '#7cb2cf';
    else if (h < 2.48) fill = '#b8c49b';
    else if (h > 10) fill = '#b3bf98';
    else if (h > 6) fill = '#c3ceaa';
    else if (h > 3.2) fill = '#cfdab5';
    elevRects.push(
      `<rect x="${sx(x).toFixed(1)}" y="${sz(z).toFixed(1)}" width="${(sw(step) + 0.6).toFixed(1)}" height="${((step / (maxZ - minZ)) * H + 0.6).toFixed(1)}" fill="${fill}"/>`
    );
  }
}

// Forest zones
const forests = fx.terrain.forestZones
  .map(
    (fz) =>
      `<ellipse cx="${sx(fz.cx).toFixed(1)}" cy="${sz(fz.cz).toFixed(1)}" rx="${sw(fz.rx).toFixed(1)}" ry="${((fz.rz / (maxZ - minZ)) * H).toFixed(1)}" fill="#8fa875" opacity="0.32"/>`
  )
  .join('\n');

// River band
const riverPath = line.map(([x, z], i) => `${i === 0 ? 'M' : 'L'}${sx(x).toFixed(1)},${sz(z).toFixed(1)}`).join(' ');
const riverStrokeW = sw(fx.terrain.river.halfWidth * 2).toFixed(1);
const bankStrokeW = sw(fx.terrain.river.bankOuterRadius * 2).toFixed(1);

// Parcels
const parcelSvg = fx.parcels
  .map((p) => {
    const fill =
      p.use === 'public' ? '#b7d09c' : p.use === 'shop' ? '#efe2c7' : p.use === 'workshop' ? '#e5d9c6' : p.use === 'mill' ? '#d8d5cc' : '#e4e8cf';
    const stroke = p.id === 'R05' ? '#1f5a8a' : '#7b8068';
    const strokeW = p.id === 'R05' ? 2.4 : 1.0;
    return `<rect x="${sx(p.minX).toFixed(1)}" y="${sz(p.minZ).toFixed(1)}" width="${sw(p.maxX - p.minX).toFixed(1)}" height="${((p.maxZ - p.minZ) / (maxZ - minZ) * H).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-dasharray="${p.use === 'public' ? '4,3' : 'none'}"/>
    <text x="${sx(p.minX + 1.1).toFixed(1)}" y="${sz(p.minZ + 3.0).toFixed(1)}" font-family="system-ui,sans-serif" font-size="10" font-weight="600" fill="${p.id === 'R05' ? '#1f5a8a' : '#4a4e40'}">${p.id}</text>`;
  })
  .join('\n');

// Driveways
const driveSvg = fx.roads.driveways
  .map((d) => `<rect x="${sx(d.rect.minX).toFixed(1)}" y="${sz(d.rect.minZ).toFixed(1)}" width="${sw(d.rect.maxX - d.rect.minX).toFixed(1)}" height="${((d.rect.maxZ - d.rect.minZ) / (maxZ - minZ) * H).toFixed(1)}" fill="#c8bca4"/>`)
  .join('\n');

// Footways & continuous carriageway
const fwSvg = fwPolys.map((fw) => `<polygon points="${polyStr(fw.polygon)}" fill="#d4cfc3" stroke="#9d9689" stroke-width="0.7"/>`).join('\n');
const cwSvg = `<polygon points="${polyStr(cwPoly)}" fill="#6e6a63" stroke="#4d4943" stroke-width="1"/>`;
const bridgeSvg = `<rect x="${sx(bridgeRect.minX).toFixed(1)}" y="${sz(bridgeRect.minZ).toFixed(1)}" width="${sw(bridgeRect.maxX - bridgeRect.minX).toFixed(1)}" height="${((bridgeRect.maxZ - bridgeRect.minZ) / (maxZ - minZ) * H).toFixed(1)}" fill="#9c9588" stroke="#4c463d" stroke-width="2"/>`;

// Buildings + R05 expanded outline + front paths
const bldgSvg = fx.buildings
  .map((b) => {
    const g = computeBuildingGeometry(b, fx);
    const r = g.footprint;
    const fp = g.frontPath;
    const stateFill =
      b.state === 'vacant' ? '#9e8f86' : b.state === 'new' ? '#e6c5a3' : b.family === 'mill' ? '#8c887e' : b.family === 'workshop' ? '#8f6d4f' : b.family === 'shopfront' ? '#c98862' : '#c06b50';
    let extra = '';
    if (b.id === 'R05') {
      const adds = g.additionsForState('expanded');
      for (const ar of Object.values(adds)) {
        extra += `<rect x="${sx(ar.minX).toFixed(1)}" y="${sz(ar.minZ).toFixed(1)}" width="${sw(ar.maxX - ar.minX).toFixed(1)}" height="${((ar.maxZ - ar.minZ) / (maxZ - minZ) * H).toFixed(1)}" fill="none" stroke="#1f5a8a" stroke-width="1.2" stroke-dasharray="3,2"/>`;
      }
    }
    return `
      <rect x="${sx(fp.minX).toFixed(1)}" y="${sz(fp.minZ).toFixed(1)}" width="${sw(fp.maxX - fp.minX).toFixed(1)}" height="${((fp.maxZ - fp.minZ) / (maxZ - minZ) * H).toFixed(1)}" fill="#cfc4ad"/>
      <rect x="${sx(r.minX).toFixed(1)}" y="${sz(r.minZ).toFixed(1)}" width="${sw(r.maxX - r.minX).toFixed(1)}" height="${((r.maxZ - r.minZ) / (maxZ - minZ) * H).toFixed(1)}" fill="${stateFill}" stroke="#332c26" stroke-width="1.2"/>
      ${extra}
      <circle cx="${sx(g.door[0]).toFixed(1)}" cy="${sz(g.door[1]).toFixed(1)}" r="3.2" fill="${b.doorColor}" stroke="#fff" stroke-width="0.9"/>
      <text x="${sx(g.center[0]).toFixed(1)}" y="${sz(g.center[1] + 0.8).toFixed(1)}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="700" fill="#fff">${b.id}</text>
    `;
  })
  .join('\n');

// Mill waterwheel marker
const [wx, , wz] = fx.families.mill.waterwheel.center;
const wheelSvg = `<rect x="${sx(wx - 0.7).toFixed(1)}" y="${sz(wz - 2.75).toFixed(1)}" width="${sw(1.4).toFixed(1)}" height="${((5.5 / (maxZ - minZ)) * H).toFixed(1)}" fill="#4b382a" stroke="#1f1812" stroke-width="1"/>`;

// Trees
const treeSvg = fx.landscape.trees
  .filter((t) => !t.onlyWhenState || t.onlyWhenState.includes('established'))
  .map((t) => {
    const color =
      t.kind === 'oak' ? '#4d7340' : t.kind === 'willow' ? '#7b9c63' : t.kind === 'street_lime' ? '#668c4d' : t.kind === 'fruit' ? '#7f9b53' : '#8aa668';
    return `<circle cx="${sx(t.x).toFixed(1)}" cy="${sz(t.z).toFixed(1)}" r="${sw(t.crownRadius * 0.8).toFixed(1)}" fill="${color}" fill-opacity="0.65" stroke="#364c2b" stroke-width="0.7"/>`;
  })
  .join('\n');

// People & vehicle
const peopleSvg = fx.people
  .map((p) => {
    const pt = p.point || p.path[0];
    const pathEl = p.path
      ? `<polyline points="${polyStr(p.path)}" fill="none" stroke="${p.garment}" stroke-width="1.4" stroke-dasharray="3,2"/>`
      : '';
    return `${pathEl}<circle cx="${sx(pt[0]).toFixed(1)}" cy="${sz(pt[1]).toFixed(1)}" r="4.2" fill="${p.garment}" stroke="#fff" stroke-width="1.1"/>
    <text x="${sx(pt[0] + 1.4).toFixed(1)}" y="${sz(pt[1] - 1.2).toFixed(1)}" font-family="system-ui,sans-serif" font-size="8" font-weight="700" fill="#222">${p.id}</text>`;
  })
  .join('\n');

const v01 = fx.vehicles[0];
const vehicleSvg = `<line x1="${sx(v01.path[0][0]).toFixed(1)}" y1="${sz(v01.path[0][1]).toFixed(1)}" x2="${sx(v01.path[1][0]).toFixed(1)}" y2="${sz(v01.path[1][1]).toFixed(1)}" stroke="${v01.color}" stroke-width="1.8" stroke-dasharray="5,3"/>
<rect x="${sx(52).toFixed(1)}" y="${sz(v01.path[0][1] - 0.8).toFixed(1)}" width="${sw(2.2).toFixed(1)}" height="${((1.6 / (maxZ - minZ)) * H).toFixed(1)}" fill="${v01.color}" stroke="#fff" stroke-width="0.8"/>`;

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#dbe3c7"/>
  ${elevRects.join('')}
  ${forests}
  <path d="${riverPath}" fill="none" stroke="#b6c29b" stroke-width="${bankStrokeW}" stroke-linecap="round"/>
  <path d="${riverPath}" fill="none" stroke="#6aa6c7" stroke-width="${riverStrokeW}" stroke-linecap="round"/>
  ${parcelSvg}
  ${driveSvg}
  ${fwSvg}
  ${cwSvg}
  ${bridgeSvg}
  ${bldgSvg}
  ${wheelSvg}
  ${treeSvg}
  ${vehicleSvg}
  ${peopleSvg}
  <rect x="16" y="16" width="330" height="72" rx="6" fill="rgba(255,253,246,0.9)" stroke="#7a7669"/>
  <text x="28" y="38" font-family="system-ui,sans-serif" font-size="14" font-weight="700" fill="#2c2a24">Mill Road &amp; Orchard Lane — Shared Fixture</text>
  <text x="28" y="56" font-family="system-ui,sans-serif" font-size="11" fill="#545147">15 buildings (12 res, C01 shop, W01 workshop, M01 mill) · 8 people · 1 cart</text>
  <text x="28" y="72" font-family="system-ui,sans-serif" font-size="11" fill="#1f5a8a">Blue dashed outline on R05 = expanded lifecycle state footprint</text>
</svg>`;

fs.writeFileSync(OUT_SVG, svg, 'utf8');

const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.setContent(`<!doctype html><body style="margin:0;overflow:hidden;background:#dbe3c7">${svg}</body>`);
await page.screenshot({ path: OUT_PNG });
await browser.close();
console.log(`Generated ${OUT_SVG} and ${OUT_PNG}`);
