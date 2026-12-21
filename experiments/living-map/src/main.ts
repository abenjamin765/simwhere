import { LivingMapLab } from './lab';
import { treatmentDefaults } from './palette';
import { mountUi, readUrl } from './ui';

const viewport = document.getElementById('viewport')!;
const hud = document.getElementById('hud')!;
const params = new URLSearchParams(location.search);
const settings = readUrl();
const treatment = treatmentDefaults(settings.treatment);
const lab = new LivingMapLab(viewport, {
  ...settings,
  ...treatment,
  treatment: settings.treatment,
  scene: settings.scene,
  scale: settings.scale,
  evalMode: settings.evalMode,
  time: settings.time,
  season: settings.season,
  epoch: settings.epoch,
  seed: settings.seed,
  motion: settings.motion,
  hud: settings.hud,
  colorMode: params.has('colorMode') ? settings.colorMode : (treatment.colorMode ?? settings.colorMode),
});
mountUi(lab, hud);
if (!settings.hud) hud.hidden = true;

declare global {
  interface Window {
    __LIVING_MAP__?: {
      ready: boolean;
      apply: (next: Record<string, unknown>) => void;
      stats: () => ReturnType<LivingMapLab['stats']>;
      screenshot: () => string;
      settings: () => typeof settings;
    };
  }
}

window.__LIVING_MAP__ = {
  ready: true,
  apply: (next) => lab.applySettings(next as never, true),
  stats: () => lab.stats(),
  screenshot: () => lab.screenshot(),
  settings: () => lab.settings,
};
