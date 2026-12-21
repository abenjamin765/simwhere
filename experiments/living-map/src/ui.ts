import type { BuildingSpec, LabSettings } from './types';
import { DEFAULT_SETTINGS } from './types';
import type { LabStats, LivingMapLab } from './lab';
import { treatmentDefaults } from './palette';

export function mountUi(lab: LivingMapLab, root: HTMLElement): void {
  root.innerHTML = panelHtml(lab.settings);
  const bind = () => bindPanel(lab, root);
  bind();
  lab.onSelect = (spec) => renderCard(spec);
  lab.onStats = (stats) => renderStats(stats);
  root.querySelector('#reset')?.addEventListener('click', () => {
    lab.reset();
    root.innerHTML = panelHtml(lab.settings);
    bind();
    writeUrl(lab.settings);
  });
  root.querySelector('#copy')?.addEventListener('click', async () => {
    writeUrl(lab.settings);
    await navigator.clipboard.writeText(location.href);
  });
}

function panelHtml(s: LabSettings): string {
  return `
    <aside class="panel">
      <header>
        <p class="kicker">Living Map laboratory</p>
        <h1>The Living Map</h1>
        <p class="note">Authored specimens. Not a simulation. Proposed, not adopted.</p>
      </header>
      <label>Scene
        <select data-key="scene">
          ${opt('catalog', 'Catalog', s.scene)}
          ${opt('mixed', 'A · Mixed neighborhood', s.scene)}
          ${opt('street', 'B · Street through time', s.scene)}
          ${opt('unequal', 'C · Unequal city', s.scene)}
          ${opt('dense', 'D · Dense neighborhood', s.scene)}
        </select>
      </label>
      <label>Treatment
        <select data-key="treatment">
          ${opt('graphic', 'Graphic architecture', s.treatment)}
          ${opt('painted', 'Painted architectural model', s.treatment)}
          ${opt('cartographic', 'Living cartography', s.treatment)}
        </select>
      </label>
      <label>Semantic color
        <select data-key="colorMode">
          ${opt('roof', 'Roofs + accents', s.colorMode)}
          ${opt('facade', 'Facades', s.colorMode)}
          ${opt('mass', 'Entire masses', s.colorMode)}
          ${opt('accent', 'Accents only', s.colorMode)}
        </select>
      </label>
      <div class="row">
        <button data-scale="regional">Regional</button>
        <button data-scale="city">City</button>
        <button data-scale="neighborhood">Neighborhood</button>
      </div>
      <label>Evaluation
        <select data-key="evalMode">
          ${opt('normal', 'Normal', s.evalMode)}
          ${opt('grayscale', 'Grayscale', s.evalMode)}
          ${opt('silhouette', 'Silhouette', s.evalMode)}
          ${opt('squint', 'Squint', s.evalMode)}
          ${opt('deuteranopia', 'Deuteranopia', s.evalMode)}
          ${opt('protanopia', 'Protanopia', s.evalMode)}
          ${opt('tritanopia', 'Tritanopia', s.evalMode)}
        </select>
      </label>
      <div class="row">
        <select data-key="time">${opt('day', 'Day', s.time)}${opt('dusk', 'Dusk', s.time)}${opt('night', 'Night', s.time)}</select>
        <select data-key="season">${opt('summer', 'Summer', s.season)}${opt('autumn', 'Autumn', s.season)}${opt('winter', 'Winter', s.season)}</select>
      </div>
      <label class="epoch">Street epoch
        <input data-key="epoch" type="range" min="0" max="4" step="1" value="${s.epoch}" />
      </label>
      ${slider('terrainSat', 'Terrain saturation', s.terrainSat)}
      ${slider('terrainLight', 'Terrain lightness', s.terrainLight)}
      ${slider('roadContrast', 'Road contrast', s.roadContrast)}
      ${slider('archIntensity', 'Architectural color', s.archIntensity)}
      ${slider('semanticSep', 'Semantic separation', s.semanticSep)}
      ${slider('materialComplexity', 'Material complexity', s.materialComplexity)}
      ${slider('surfaceDetail', 'Surface detail', s.surfaceDetail)}
      ${slider('archDetail', 'Architectural detail', s.archDetail)}
      ${slider('shadow', 'Shadow intensity', s.shadow)}
      ${slider('edge', 'Edge definition', s.edge)}
      ${slider('vegetation', 'Vegetation density', s.vegetation)}
      <label class="check"><input data-key="motion" type="checkbox" ${s.motion ? 'checked' : ''}/> Scripted motion</label>
      <div class="row">
        <button id="reset">Reset</button>
        <button id="copy">Copy settings URL</button>
      </div>
      <p id="stats" class="stats"></p>
      <p class="hint">Drag pan · Shift-drag orbit · Wheel zoom · Q/E rotate · 1/2/3 scales · Click a building</p>
    </aside>
    <div id="card" class="card" hidden></div>
  `;
}

function bindPanel(lab: LivingMapLab, root: HTMLElement): void {
  root.querySelectorAll<HTMLSelectElement | HTMLInputElement>('[data-key]').forEach((el) => {
    const key = el.dataset.key as keyof LabSettings;
    const apply = () => {
      let value: string | number | boolean = el.value;
      if (el instanceof HTMLInputElement && el.type === 'checkbox') value = el.checked;
      else if (el instanceof HTMLInputElement && (el.type === 'range' || el.type === 'number')) value = Number(el.value);
      const rebuild = key !== 'evalMode';
      lab.applySettings({ [key]: value } as Partial<LabSettings>, rebuild || key === 'evalMode');
      if (key === 'treatment') {
        const merged = { ...lab.settings, ...treatmentDefaults(lab.settings.treatment) };
        lab.applySettings(merged, true);
        root.innerHTML = panelHtml(lab.settings);
        bindPanel(lab, root);
      }
      writeUrl(lab.settings);
    };
    el.addEventListener('input', apply);
  });
  root.querySelectorAll<HTMLButtonElement>('[data-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      lab.setCameraPreset(btn.dataset.scale as LabSettings['scale']);
      writeUrl(lab.settings);
    });
  });
}

function renderCard(spec: BuildingSpec | null): void {
  const card = document.getElementById('card');
  if (!card) return;
  if (!spec) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  card.innerHTML = `
    <p class="kicker">${spec.id} · authored specimen</p>
    <h2>${spec.name}</h2>
    <p>${spec.grammar} · ${spec.function}</p>
    <p>Density ${spec.density} · ${spec.storeys} storeys</p>
    <p>Investment ${spec.investment} · ${spec.condition} · ${spec.occupancy}</p>
    ${spec.historyNote ? `<p class="note">${spec.historyNote}</p>` : ''}
    ${spec.convertedFrom ? `<p class="note">Converted from ${spec.convertedFrom}; identity retained.</p>` : ''}
  `;
}

function renderStats(stats: LabStats): void {
  const el = document.getElementById('stats');
  if (!el) return;
  el.textContent = `${stats.fps.toFixed(0)} fps · ${stats.drawCalls} draws · ${stats.triangles} tris · ${stats.buildings} buildings`;
}

function slider(key: keyof LabSettings, label: string, value: number): string {
  return `<label>${label}<input data-key="${key}" type="range" min="0" max="1" step="0.01" value="${value}" /></label>`;
}

function opt(value: string, label: string, current: string): string {
  return `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`;
}

export function readUrl(): LabSettings {
  const p = new URLSearchParams(location.search);
  const s = { ...DEFAULT_SETTINGS };
  const keys = Object.keys(DEFAULT_SETTINGS) as Array<keyof LabSettings>;
  for (const key of keys) {
    if (!p.has(key)) continue;
    const raw = p.get(key)!;
    const current = DEFAULT_SETTINGS[key];
    if (typeof current === 'number') (s[key] as number) = Number(raw);
    else if (typeof current === 'boolean') (s[key] as boolean) = raw === '1' || raw === 'true';
    else (s[key] as string) = raw;
  }
  if (p.get('hud') === '0') s.hud = false;
  return s;
}

export function writeUrl(settings: LabSettings): void {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(settings)) {
    if (typeof v === 'boolean') p.set(k, v ? '1' : '0');
    else p.set(k, String(v));
  }
  history.replaceState(null, '', `${location.pathname}?${p.toString()}`);
}
