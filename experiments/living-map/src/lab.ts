import * as THREE from 'three';
import type { BuildingSpec, LabSettings, ScaleId, SceneSpec } from './types';
import { DEFAULT_SETTINGS } from './types';
import { treatmentDefaults, worldPalette } from './palette';
import { sceneById } from './scenes';
import { buildWorld, updateActors } from './world';

export interface LabStats {
  fps: number;
  ms: number;
  drawCalls: number;
  triangles: number;
  buildings: number;
}

const LIGHT_SCALE = Math.PI;

export class LivingMapLab {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  settings: LabSettings;
  world: THREE.Group | null = null;
  sceneSpec: SceneSpec;
  selected: BuildingSpec | null = null;
  private ambient: THREE.AmbientLight;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private fill: THREE.DirectionalLight;
  private target = new THREE.Vector3(0, 0, 0);
  private frustum = 42;
  private azimuth = Math.PI / 4;
  private dragging: 'pan' | 'orbit' | null = null;
  private lastX = 0;
  private lastY = 0;
  private frames = 0;
  private fps = 0;
  private lastFps = performance.now();
  private clock = new THREE.Clock();
  onSelect: ((spec: BuildingSpec | null) => void) | null = null;
  onStats: ((stats: LabStats) => void) | null = null;

  constructor(private canvasHost: HTMLElement, settings: LabSettings) {
    this.settings = { ...settings };
    this.sceneSpec = sceneById(this.settings.scene, this.settings.seed, this.settings.epoch);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvasHost.appendChild(this.renderer.domElement);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    this.ambient = new THREE.AmbientLight(0xf7f4ee, 0.6 * LIGHT_SCALE);
    this.hemi = new THREE.HemisphereLight(0xf8f6f0, 0xe4dfd4, 0.22 * LIGHT_SCALE);
    this.sun = new THREE.DirectionalLight(0xfff8ee, 0.36 * LIGHT_SCALE);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -60;
    this.sun.shadow.camera.right = 60;
    this.sun.shadow.camera.top = 60;
    this.sun.shadow.camera.bottom = -60;
    this.fill = new THREE.DirectionalLight(0xd5e2f0, 0.12 * LIGHT_SCALE);
    this.scene.add(this.ambient, this.hemi, this.sun, this.fill);
    this.bind();
    this.resize();
    this.rebuild();
    this.applyScale(this.settings.scale);
    this.renderer.setAnimationLoop(() => this.tick());
  }

  applySettings(next: Partial<LabSettings>, rebuild = true): void {
    const treatmentChanged = next.treatment && next.treatment !== this.settings.treatment;
    this.settings = { ...this.settings, ...next };
    if (treatmentChanged && next.treatment) {
      this.settings = { ...this.settings, ...treatmentDefaults(next.treatment), treatment: next.treatment };
    }
    if (rebuild) this.rebuild();
    this.applyEval();
    this.applyLight();
    if (next.scale) this.applyScale(next.scale);
  }

  reset(): void {
    this.settings = { ...DEFAULT_SETTINGS };
    this.rebuild();
    this.applyScale(this.settings.scale);
    this.applyEval();
  }

  setCameraPreset(scale: ScaleId): void {
    this.settings.scale = scale;
    this.applyScale(scale);
    this.rebuild();
  }

  rebuild(): void {
    if (this.world) {
      this.scene.remove(this.world);
      disposeGroup(this.world);
    }
    this.sceneSpec = sceneById(this.settings.scene, this.settings.seed, this.settings.epoch);
    this.world = buildWorld(this.sceneSpec, this.settings, this.settings.scale);
    this.scene.add(this.world);
    const pal = worldPalette(this.settings);
    this.scene.background = pal.void;
    this.applyLight();
    this.applyEval();
    this.applyScale(this.settings.scale);
    this.selected = null;
    this.onSelect?.(null);
  }

  stats(): LabStats {
    const info = this.renderer.info.render;
    return {
      fps: this.fps,
      ms: this.fps > 0 ? 1000 / this.fps : 0,
      drawCalls: info.calls,
      triangles: info.triangles,
      buildings: this.sceneSpec.buildings.length,
    };
  }

  screenshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private applyScale(scale: ScaleId): void {
    const span = this.sceneSpec.size;
    if (scale === 'regional') this.frustum = Math.max(72, span * 0.92);
    else if (scale === 'city') this.frustum = Math.max(48, span * 0.62);
    else this.frustum = 22;
    this.target.set(0, 0, this.settings.scene === 'catalog' ? 0 : 4);
    this.updateCamera();
  }

  private applyLight(): void {
    const night = this.settings.time === 'night';
    const dusk = this.settings.time === 'dusk';
    this.ambient.intensity = (night ? 0.2 : dusk ? 0.38 : 0.66) * LIGHT_SCALE;
    this.ambient.color.set(night ? 0x8aa0c8 : dusk ? 0xf0c9a0 : 0xf8fbff);
    this.hemi.intensity = (night ? 0.12 : dusk ? 0.2 : 0.26) * LIGHT_SCALE;
    this.hemi.color.set(night ? 0x8aa0c8 : dusk ? 0xf0c9a0 : 0xffffff);
    this.hemi.groundColor.set(night ? 0x2a3140 : 0xe8eef4);
    this.sun.intensity = (night ? 0.12 : dusk ? 0.3 : 0.38) * (0.88 + this.settings.shadow * 0.2) * LIGHT_SCALE;
    this.sun.color.set(night ? 0x9bb0d8 : dusk ? 0xffc48a : 0xfffdf8);
    this.sun.position.set(28, night ? 18 : 46, 18);
    this.sun.castShadow = this.settings.shadow > 0.08;
    this.renderer.shadowMap.enabled = this.settings.shadow > 0.08;
    this.fill.intensity = (night ? 0.08 : 0.2) * LIGHT_SCALE;
  }

  private applyEval(): void {
    const host = this.canvasHost;
    host.classList.remove('eval-grayscale', 'eval-silhouette', 'eval-squint', 'eval-deuteranopia', 'eval-protanopia', 'eval-tritanopia');
    if (this.settings.evalMode !== 'normal') host.classList.add(`eval-${this.settings.evalMode}`);
    if (this.settings.evalMode === 'silhouette' && this.world) {
      this.world.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const building = Boolean(mesh.userData.buildingId);
        const road = Boolean(mesh.userData.road);
        mesh.material = new THREE.MeshBasicMaterial({ color: building || road ? 0x1a1a1a : 0xf3efe6 });
        mesh.castShadow = false;
      });
      this.scene.background = new THREE.Color('#f4f1ea');
    }
  }

  private updateCamera(): void {
    const aspect = this.canvasHost.clientWidth / Math.max(1, this.canvasHost.clientHeight);
    const h = this.frustum;
    const w = h * aspect;
    this.camera.left = -w / 2;
    this.camera.right = w / 2;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    const elev = THREE.MathUtils.degToRad(35.264);
    const dist = 90;
    this.camera.position.set(
      this.target.x + Math.sin(this.azimuth) * Math.cos(elev) * dist,
      Math.sin(elev) * dist,
      this.target.z + Math.cos(this.azimuth) * Math.cos(elev) * dist,
    );
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
  }

  private resize(): void {
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    this.renderer.setSize(w, h, false);
    this.updateCamera();
  }

  private tick(): void {
    const t = this.clock.getElapsedTime();
    if (this.world && this.settings.motion) updateActors(this.world, t);
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    const now = performance.now();
    if (now - this.lastFps > 500) {
      this.fps = (this.frames * 1000) / (now - this.lastFps);
      this.frames = 0;
      this.lastFps = now;
      this.onStats?.(this.stats());
    }
  }

  private bind(): void {
    window.addEventListener('resize', () => this.resize());
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      this.dragging = e.button === 2 || e.shiftKey ? 'orbit' : 'pan';
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (this.dragging === 'orbit') {
        this.azimuth -= dx * 0.008;
      } else {
        const pan = this.frustum * 0.0022;
        this.target.x -= Math.cos(this.azimuth) * dx * pan;
        this.target.z += Math.sin(this.azimuth) * dx * pan;
        this.target.x -= Math.sin(this.azimuth) * dy * pan;
        this.target.z -= Math.cos(this.azimuth) * dy * pan;
      }
      this.updateCamera();
    });
    el.addEventListener('pointerup', (e) => {
      const moved = Math.hypot(e.clientX - this.lastX, e.clientY - this.lastY);
      this.dragging = null;
      if (moved < 3) this.pick(e);
    });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.frustum = THREE.MathUtils.clamp(this.frustum * (e.deltaY > 0 ? 1.08 : 0.92), 12, 110);
      this.updateCamera();
    }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.key === 'q' || e.key === 'Q') {
        this.azimuth += Math.PI / 2;
        this.updateCamera();
      }
      if (e.key === 'e' || e.key === 'E') {
        this.azimuth -= Math.PI / 2;
        this.updateCamera();
      }
      if (e.key === '1') this.setCameraPreset('regional');
      if (e.key === '2') this.setCameraPreset('city');
      if (e.key === '3') this.setCameraPreset('neighborhood');
    });
  }

  private pick(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects(this.world?.children ?? [], true);
    const id = hits.find((h) => h.object.userData.buildingId)?.object.userData.buildingId as string | undefined;
    this.selected = this.sceneSpec.buildings.find((b) => b.id === id) ?? null;
    this.onSelect?.(this.selected);
  }
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    }
  });
}
