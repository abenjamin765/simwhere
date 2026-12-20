import * as THREE from 'three';
import { FIXTURE, LifecycleStateId } from '../../fixture/fixture';
import { cameraPoseForView } from '../../fixture/geometry';
import { createTextureLibrary } from './textures';
import { createMaterialPalette } from './materials';
import { buildTerrainAndRoads } from './terrain';
import { buildAllBuildings } from './architecture';
import { buildLandscape } from './landscape';
import { buildInhabitantsAndMotion } from './inhabitants';
import { createLightingRig } from './lighting';

export type TrialView = 'far' | 'near' | 'lifecycle';

export interface TrialStats {
  renderMs: number;
  drawCalls?: number;
  triangles?: number;
  textureMB?: number;
  notes?: string;
}

export interface StudioBOptions {
  view: TrialView;
  time: number;
  paused: boolean;
  hud: boolean;
  state: LifecycleStateId;
  select: string | null;
  tile: number;
  onSelectChange?: (id: string | null, state: LifecycleStateId) => void;
  onTimeChange?: (t: number) => void;
  onHudChange?: (v: boolean) => void;
}

export interface StudioBController {
  setView(v: TrialView): void;
  setTime(t: number): void;
  setPaused(p: boolean): void;
  select(id: string | null): void;
  setLifecycleState(s: LifecycleStateId): void;
  setHudVisible(v: boolean): void;
  stats(): TrialStats;
  dispose(): void;
}

export function mountStudioB(container: HTMLElement, opts: StudioBOptions): StudioBController {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const isTiled = opts.tile > 1;
  const tex = createTextureLibrary();
  const pal = createMaterialPalette(tex);
  const lighting = createLightingRig(renderer, scene, !isTiled);
  scene.add(lighting.group);

  const terrain = isTiled ? null : buildTerrainAndRoads(tex, pal);
  if (terrain) scene.add(terrain.group);

  const buildings = buildAllBuildings(pal, opts.state, !isTiled);
  scene.add(buildings.group);

  const landscape = isTiled ? null : buildLandscape(pal, opts.state, true);
  if (landscape) scene.add(landscape.group);

  const inhabitants = isTiled ? null : buildInhabitantsAndMotion(pal, buildings.chimneys);
  if (inhabitants) scene.add(inhabitants.group);

  // Tiled benchmark mode (N×N replicated developed neighborhood on flat continuous ground)
  if (isTiled) {
    const n = Math.max(2, Math.min(8, Math.floor(opts.tile)));
    const tileW = 120;
    const tileD = 120;
    const totalW = n * tileW;
    const totalD = n * tileD;
    const y = FIXTURE.terrain.valleyElevation;
    const gPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(totalW + 80, totalD + 80),
      new THREE.MeshStandardMaterial({ color: 0x899b63, map: tex.meadowFelt.color, roughness: 0.96 })
    );
    gPlane.rotation.x = -Math.PI / 2;
    gPlane.position.set(totalW / 2 - 6, y, totalD / 2 - 6);
    gPlane.receiveShadow = true;
    scene.add(gPlane);

    const roadMat = new THREE.MeshStandardMaterial({ color: 0x857f74, map: tex.roadMacadam.color, roughness: 0.94 });
    // Continuous X and Z roads across the N×N grid
    for (let i = 0; i < n; i++) {
      const rx = new THREE.Mesh(new THREE.PlaneGeometry(totalW + 80, 6.5), roadMat);
      rx.rotation.x = -Math.PI / 2;
      rx.position.set(totalW / 2 - 6, y + 0.05, i * tileD + 60);
      rx.receiveShadow = true;
      scene.add(rx);

      const rz = new THREE.Mesh(new THREE.PlaneGeometry(5.0, totalD + 80), roadMat);
      rz.rotation.x = -Math.PI / 2;
      rz.position.set(i * tileW + 60, y + 0.06, totalD / 2 - 6);
      rz.receiveShadow = true;
      scene.add(rz);
    }

    for (let ix = 0; ix < n; ix++) {
      for (let iz = 0; iz < n; iz++) {
        if (ix === 0 && iz === 0) continue;
        const copy = buildings.group.clone(true);
        copy.position.set(ix * tileW, 0, iz * tileD);
        scene.add(copy);
      }
    }
  }

  // Camera state (orthographic matching fixture/geometry.ts)
  const pose = cameraPoseForView(opts.view);
  const target = new THREE.Vector3(...pose.target);
  let azimuthRad = (pose.azimuthDeg * Math.PI) / 180;
  let targetAzimuthRad = azimuthRad;
  let elevationRad = (pose.elevationDeg * Math.PI) / 180;
  let visibleWidth = pose.visibleWidth;
  let targetVisibleWidth = pose.visibleWidth;

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
  const updateCamera = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    const visH = visibleWidth / aspect;
    camera.left = -visibleWidth / 2;
    camera.right = visibleWidth / 2;
    camera.top = visH / 2;
    camera.bottom = -visH / 2;
    camera.updateProjectionMatrix();

    const dist = 260;
    const cosE = Math.cos(elevationRad);
    camera.position.set(
      target.x + dist * cosE * Math.sin(azimuthRad),
      target.y + dist * Math.sin(elevationRad),
      target.z + dist * cosE * Math.cos(azimuthRad)
    );
    camera.lookAt(target);
  };
  updateCamera();

  // State
  let currentTime = opts.time;
  let paused = opts.paused;
  let currentState: LifecycleStateId = opts.state;
  let selectedId: string | null = opts.select;
  let nightFactor = 0;
  let simElapsed = 0;
  let lastFrameNow = performance.now();
  let lastRenderMs = 0;
  let disposed = false;
  let rafId = 0;
  const textureMB = tex.estimateTextureMB();

  const applyTime = (t: number) => {
    currentTime = ((t % 1) + 1) % 1;
    const res = lighting.applyTime(currentTime, pal);
    nightFactor = res.nightFactor;
    if (landscape) landscape.setNightFactor(nightFactor);
    if (terrain) terrain.setTime(simElapsed, nightFactor, lighting.sunDirection, lighting.fog.color);
    opts.onTimeChange?.(currentTime);
  };

  const applyState = (s: LifecycleStateId) => {
    currentState = s;
    buildings.setR05State(s);
    if (landscape) landscape.setR05State(s);
    if (terrain) terrain.setR05State(s);
    opts.onSelectChange?.(selectedId, currentState);
  };

  const applySelect = (id: string | null) => {
    selectedId = id;
    buildings.select(id);
    opts.onSelectChange?.(selectedId, currentState);
  };

  const applyView = (v: TrialView) => {
    const p = cameraPoseForView(v);
    target.set(...p.target);
    azimuthRad = targetAzimuthRad = (p.azimuthDeg * Math.PI) / 180;
    elevationRad = (p.elevationDeg * Math.PI) / 180;
    visibleWidth = targetVisibleWidth = p.visibleWidth;
    updateCamera();
  };

  applyTime(currentTime);
  applyState(currentState);
  applySelect(selectedId);

  // Interactive pointer / wheel / keyboard navigation
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  let dragging = false;
  let orbiting = false;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;

  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    orbiting = e.button === 2 || e.altKey || e.shiftKey;
    downX = lastX = e.clientX;
    downY = lastY = e.clientY;
    renderer.domElement.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (orbiting) {
      targetAzimuthRad -= dx * 0.0065;
      azimuthRad = targetAzimuthRad;
      elevationRad = Math.max(0.24, Math.min(1.22, elevationRad + dy * 0.005));
    } else {
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const scale = visibleWidth / w;
      const right = new THREE.Vector3(Math.cos(azimuthRad), 0, -Math.sin(azimuthRad));
      const forward = new THREE.Vector3(-Math.sin(azimuthRad), 0, -Math.cos(azimuthRad));
      target.addScaledVector(right, -dx * scale);
      target.addScaledVector(forward, dy * scale / Math.max(0.35, Math.sin(elevationRad)));
    }
    updateCamera();
  };

  const onPointerUp = (e: PointerEvent) => {
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    const wasOrbit = orbiting;
    dragging = false;
    orbiting = false;
    if (renderer.domElement.hasPointerCapture(e.pointerId)) {
      renderer.domElement.releasePointerCapture(e.pointerId);
    }
    if (!wasOrbit && moved < 5) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(buildings.hitMeshes, false);
      const picked = hits.find((h) => h.object.userData.buildingId)?.object.userData.buildingId as string | undefined;
      applySelect(picked ?? null);
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = Math.exp(e.deltaY * 0.0011);
    targetVisibleWidth = Math.max(14, Math.min(280, targetVisibleWidth * factor));
  };

  const onContextMenu = (e: MouseEvent) => e.preventDefault();

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'n' || e.key === 'N') {
      const cycle = [FIXTURE.times.day, FIXTURE.times.golden, FIXTURE.times.night];
      const idx = cycle.findIndex((t) => Math.abs(currentTime - t) < 0.08);
      applyTime(cycle[(idx + 1) % cycle.length]);
    } else if (e.key === 'q' || e.key === 'Q') {
      targetAzimuthRad -= Math.PI / 2;
    } else if (e.key === 'e' || e.key === 'E') {
      targetAzimuthRad += Math.PI / 2;
    } else if (e.key === '+' || e.key === '=') {
      targetVisibleWidth = Math.max(14, targetVisibleWidth * 0.82);
    } else if (e.key === '-' || e.key === '_') {
      targetVisibleWidth = Math.min(280, targetVisibleWidth * 1.2);
    }
  };

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    updateCamera();
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
  renderer.domElement.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onResize);

  const renderFrame = (now: number) => {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameNow) / 1000));
    lastFrameNow = now;

    if (!paused) {
      simElapsed += dt;
      if (buildings.waterwheel) buildings.waterwheel.rotation.x = simElapsed * 0.52;
      if (inhabitants) inhabitants.update(simElapsed);
      if (landscape) landscape.update(simElapsed);
      if (terrain) terrain.setTime(simElapsed, nightFactor, lighting.sunDirection, lighting.fog.color);
    }

    // Smooth camera easing for Q/E rotation and wheel zoom
    const azDiff = targetAzimuthRad - azimuthRad;
    const zwDiff = targetVisibleWidth - visibleWidth;
    if (Math.abs(azDiff) > 0.0005 || Math.abs(zwDiff) > 0.01) {
      azimuthRad += azDiff * Math.min(1, dt * 8);
      visibleWidth += zwDiff * Math.min(1, dt * 10);
      updateCamera();
    }

    const t0 = performance.now();
    renderer.render(scene, camera);
    lastRenderMs = performance.now() - t0;

    rafId = requestAnimationFrame(renderFrame);
  };

  // Render initial frame synchronously before returning ready
  renderer.render(scene, camera);
  rafId = requestAnimationFrame(renderFrame);

  return {
    setView: applyView,
    setTime: applyTime,
    setPaused(p: boolean) {
      paused = p;
    },
    select: applySelect,
    setLifecycleState: applyState,
    setHudVisible(v: boolean) {
      opts.onHudChange?.(v);
    },
    stats(): TrialStats {
      return {
        renderMs: Number(lastRenderMs.toFixed(2)),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        textureMB,
        notes: isTiled
          ? `Studio B tile=${opts.tile}x${opts.tile} benchmark`
          : `Studio B architectural miniature (state=${currentState}, time=${currentTime.toFixed(2)})`,
      };
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      buildings.dispose();
      terrain?.dispose();
      landscape?.dispose();
      inhabitants?.dispose();
      lighting.dispose();
      pal.dispose();
      tex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
