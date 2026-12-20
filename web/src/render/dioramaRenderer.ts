import * as THREE from 'three';
import {
  DesignatePreview,
  EntityRef,
  RoadPreview,
  TileCoord,
  ViewFrame,
} from '../bridge/types';
import { CameraController } from '../input/cameraController';
import { ActorsVisuals, buildActorsVisuals } from './actorsBuilder';
import { BuildingVisuals, buildBuildingVisuals } from './buildingBuilder';
import { VISUAL_STUDIES, VisualStudyId, VisualStyleConfig } from './styles';
import {
  TerrainVisuals,
  buildTerrainVisuals,
  sampleHeight,
  tileToWorldX,
  tileToWorldZ,
  worldToTile,
} from './terrainBuilder';
import { TextureLibrary, createTextureLibrary } from './textures';
import { VegetationVisuals, buildVegetationVisuals } from './vegetationBuilder';

export interface RenderStats {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export class DioramaRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: CameraController;

  private readonly textures: TextureLibrary;
  private style: VisualStyleConfig;

  private terrainVis: TerrainVisuals | null = null;
  private vegVis: VegetationVisuals | null = null;
  private buildingVis: BuildingVisuals | null = null;
  private actorsVis: ActorsVisuals | null = null;

  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private ambientLight: THREE.AmbientLight;

  private previewGroup = new THREE.Group();
  private hoverMesh: THREE.Mesh;
  private raycaster = new THREE.Raycaster();

  private lastTerrainVersion = -1;
  private lastBuildingVersion = -1;
  private lastFrame: ViewFrame | null = null;

  private previewTileGeo = new THREE.BoxGeometry(0.92, 0.12, 0.92);
  private previewValidMat = new THREE.MeshBasicMaterial({
    color: 0xe6d6b0,
    transparent: true,
    opacity: 0.72,
  });
  private previewInvalidMat = new THREE.MeshBasicMaterial({
    color: 0xc95242,
    transparent: true,
    opacity: 0.72,
  });
  private previewHomeMat = new THREE.MeshBasicMaterial({
    color: 0xeeb977,
    transparent: true,
    opacity: 0.68,
  });
  private previewWorkMat = new THREE.MeshBasicMaterial({
    color: 0x7ea0c4,
    transparent: true,
    opacity: 0.68,
  });
  private previewGreenMat = new THREE.MeshBasicMaterial({
    color: 0x70b460,
    transparent: true,
    opacity: 0.68,
  });

  private fpsSamples: number[] = [];
  private lastFrameTimeMs = 16.6;

  constructor(container: HTMLElement, initialStudy: VisualStudyId = 'miniature') {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // enables clean deterministic screenshot capture
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new CameraController(w, h);
    this.textures = createTextureLibrary();
    this.style = VISUAL_STUDIES[initialStudy];

    // Lighting rig (updated dynamically by timeOfDay)
    this.hemiLight = new THREE.HemisphereLight(this.style.hemiSkyDay, this.style.hemiGroundDay, 0.72);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0xfff4e6, 0.18);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, this.style.keyIntensityDay);
    this.sunLight.position.set(28, 36, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -32;
    this.sunLight.shadow.camera.right = 32;
    this.sunLight.shadow.camera.top = 32;
    this.sunLight.shadow.camera.bottom = -32;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xa4c2e6, 0.42);
    this.fillLight.position.set(-24, 18, -20);
    this.scene.add(this.fillLight);

    // Subtle tile hover frame
    const hoverGeo = new THREE.RingGeometry(0.42, 0.5, 4);
    hoverGeo.rotateX(-Math.PI / 2);
    hoverGeo.rotateY(Math.PI / 4);
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0xfff8e7,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    this.hoverMesh = new THREE.Mesh(hoverGeo, hoverMat);
    this.hoverMesh.visible = false;
    this.scene.add(this.hoverMesh);
    this.scene.add(this.previewGroup);

    this.applyStyleMeta();
  }

  public get currentStudy(): VisualStudyId {
    return this.style.id;
  }

  public setStudy(studyId: VisualStudyId): void {
    if (this.style.id === studyId && this.terrainVis) return;
    this.style = VISUAL_STUDIES[studyId];
    this.applyStyleMeta();
    if (this.lastFrame) {
      this.rebuildWorld(this.lastFrame);
    }
  }

  private applyStyleMeta(): void {
    this.camera.setProjection(
      this.style.projection,
      this.style.elevationDeg,
      this.style.perspectiveFov,
    );
    this.scene.background = new THREE.Color(this.style.dayBgHex);
    this.scene.fog = new THREE.FogExp2(this.style.dayBgHex, this.style.fogDensity);
  }

  private rebuildWorld(frame: ViewFrame): void {
    if (this.terrainVis) {
      this.scene.remove(this.terrainVis.root);
      this.terrainVis.dispose();
    }
    if (this.vegVis) {
      this.scene.remove(this.vegVis.root);
      this.vegVis.dispose();
    }
    if (this.buildingVis) {
      this.scene.remove(this.buildingVis.root);
      this.buildingVis.dispose();
    }
    if (this.actorsVis) {
      this.scene.remove(this.actorsVis.root);
      this.actorsVis.dispose();
    }

    this.terrainVis = buildTerrainVisuals(frame.tiles, this.style, this.textures);
    this.vegVis = buildVegetationVisuals(frame.tiles, this.style);
    this.buildingVis = buildBuildingVisuals(this.style, this.textures);
    this.actorsVis = buildActorsVisuals();

    this.scene.add(this.terrainVis.root);
    this.scene.add(this.vegVis.root);
    this.scene.add(this.buildingVis.root);
    this.scene.add(this.actorsVis.root);

    this.buildingVis.sync(frame.buildings, frame.tiles);
    this.lastTerrainVersion = frame.terrainVersion;
    this.lastBuildingVersion = frame.buildingVersion;
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.camera.resize(width, height);
  }

  public setHoverTile(tile: TileCoord | null): void {
    if (!tile || !this.lastFrame) {
      this.hoverMesh.visible = false;
      return;
    }
    const wx = tileToWorldX(tile.x);
    const wz = tileToWorldZ(tile.z);
    const wy = sampleHeight(this.lastFrame.tiles, wx, wz);
    this.hoverMesh.position.set(wx, wy + 0.08, wz);
    this.hoverMesh.visible = true;
  }

  public setRoadPreview(preview: RoadPreview | null): void {
    this.previewGroup.clear();
    if (!preview || !this.lastFrame) return;
    for (const pt of preview.tiles) {
      if (pt.alreadyRoad) continue;
      const wx = tileToWorldX(pt.x);
      const wz = tileToWorldZ(pt.z);
      const wy = sampleHeight(this.lastFrame.tiles, wx, wz);
      const m = new THREE.Mesh(
        this.previewTileGeo,
        pt.valid && preview.valid ? this.previewValidMat : this.previewInvalidMat,
      );
      m.position.set(wx, wy + 0.09, wz);
      this.previewGroup.add(m);
    }
  }

  public setDesignatePreview(preview: DesignatePreview | null, kind: 'homes' | 'work' | 'green' | 'clear'): void {
    this.previewGroup.clear();
    if (!preview || !this.lastFrame) return;
    const validMat =
      kind === 'homes'
        ? this.previewHomeMat
        : kind === 'work'
          ? this.previewWorkMat
          : kind === 'green'
            ? this.previewGreenMat
            : this.previewInvalidMat;

    for (const pt of preview.tiles) {
      const wx = tileToWorldX(pt.x);
      const wz = tileToWorldZ(pt.z);
      const wy = sampleHeight(this.lastFrame.tiles, wx, wz);
      const m = new THREE.Mesh(this.previewTileGeo, pt.valid ? validMat : this.previewInvalidMat);
      m.position.set(wx, wy + 0.08, wz);
      this.previewGroup.add(m);
    }
  }

  public clearPreview(): void {
    this.previewGroup.clear();
  }

  public pickTile(clientX: number, clientY: number): TileCoord | null {
    if (!this.terrainVis) return null;
    const ndc = this.clientToNdc(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera.activeCamera);
    const hits = this.raycaster.intersectObject(this.terrainVis.groundMesh, false);
    if (hits.length === 0) return null;
    const p = hits[0].point;
    const tc = worldToTile(p.x, p.z);
    if (tc.x < 0 || tc.x >= 48 || tc.z < 0 || tc.z >= 48) return null;
    return tc;
  }

  public pickEntity(clientX: number, clientY: number): EntityRef | null {
    const ndc = this.clientToNdc(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera.activeCamera);

    // Priority: walkers/carts -> buildings -> roads/bridge -> ground tile
    const targets: THREE.Object3D[] = [];
    if (this.actorsVis) targets.push(this.actorsVis.root);
    if (this.buildingVis) targets.push(this.buildingVis.root);
    if (this.terrainVis) targets.push(this.terrainVis.root);

    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      if (hit.object.userData?.entityRef) {
        return hit.object.userData.entityRef as EntityRef;
      }
    }
    const tile = this.pickTile(clientX, clientY);
    return tile ? { kind: 'tile', x: tile.x, z: tile.z } : null;
  }

  public projectTileToScreen(tile: TileCoord): { x: number; y: number } | null {
    if (!this.lastFrame) return null;
    const wx = tileToWorldX(tile.x);
    const wz = tileToWorldZ(tile.z);
    const wy = sampleHeight(this.lastFrame.tiles, wx, wz) + 1.1;
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(this.camera.activeCamera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  private clientToNdc(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  public renderFrame(frame: ViewFrame, dt: number, timeSec: number, reducedMotion: boolean): void {
    const t0 = performance.now();
    this.lastFrame = frame;

    if (!this.terrainVis) {
      this.rebuildWorld(frame);
    } else {
      if (frame.terrainVersion !== this.lastTerrainVersion) {
        this.terrainVis.rebuildRoadsAndDesignations(frame.tiles, frame.tick);
        this.vegVis?.rebuild(frame.tiles);
        this.lastTerrainVersion = frame.terrainVersion;
      }
      if (frame.buildingVersion !== this.lastBuildingVersion) {
        this.buildingVis?.sync(frame.buildings, frame.tiles);
        this.lastBuildingVersion = frame.buildingVersion;
      }
    }

    this.updateLighting(frame.timeOfDay);
    this.camera.update(dt, reducedMotion);
    this.terrainVis?.update(timeSec, frame.timeOfDay);
    this.vegVis?.update(timeSec, reducedMotion);
    this.buildingVis?.update(dt, timeSec, reducedMotion);
    this.actorsVis?.update(frame.trips, frame.tiles, frame.tick, timeSec, reducedMotion);

    this.renderer.render(this.scene, this.camera.activeCamera);

    const frameMs = Math.max(0.1, performance.now() - t0);
    this.lastFrameTimeMs = frameMs;
    if (dt > 0 && dt < 0.5) {
      this.fpsSamples.push(1 / dt);
      if (this.fpsSamples.length > 45) this.fpsSamples.shift();
    }
  }

  public getStats(): RenderStats {
    const avgFps =
      this.fpsSamples.length > 0
        ? this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length
        : 60;
    const info = this.renderer.info;
    return {
      fps: Math.round(avgFps),
      frameTimeMs: Number(this.lastFrameTimeMs.toFixed(2)),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
    };
  }

  private updateLighting(timeOfDay: number): void {
    // 0.00 = midnight, 0.25 = dawn, 0.50 = noon, 0.75 = dusk
    const sunAngle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunHeight = Math.sin(sunAngle); // -1..+1
    const daylight = THREE.MathUtils.smoothstep(sunHeight, -0.18, 0.28);
    const twilight = Math.max(0, 1 - Math.abs(sunHeight) / 0.34);

    // Move key light smoothly across the sky; at night it acts as gentle cool moonlight
    if (sunHeight >= -0.08) {
      const elev = Math.max(0.22, sunHeight * 0.92);
      const horiz = Math.cos(sunAngle);
      this.sunLight.position.set(horiz * 38, elev * 46, 18 + Math.cos(sunAngle * 0.5) * 10);
    } else {
      // Soft moonlight from high northwest
      this.sunLight.position.set(-22, 34, -18);
    }

    const cDaySun = new THREE.Color(0xfff3dd);
    const cGolden = new THREE.Color(0xffa45b);
    const cMoon = new THREE.Color(0x6c8cc4);

    const sunColor = new THREE.Color()
      .copy(cMoon)
      .lerp(cDaySun, daylight)
      .lerp(cGolden, twilight * 0.72);

    this.sunLight.color.copy(sunColor);
    this.sunLight.intensity = THREE.MathUtils.lerp(0.68, this.style.keyIntensityDay, daylight);

    // Hemisphere & ambient stay legible even at night (never pitch black!)
    const hemiDaySky = new THREE.Color(this.style.hemiSkyDay);
    const hemiNightSky = new THREE.Color(0x2d4166);
    const hemiDayGround = new THREE.Color(this.style.hemiGroundDay);
    const hemiNightGround = new THREE.Color(0x1a2232);

    this.hemiLight.color.copy(hemiNightSky).lerp(hemiDaySky, daylight);
    this.hemiLight.groundColor.copy(hemiNightGround).lerp(hemiDayGround, daylight);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.55, 0.85, daylight);

    this.fillLight.intensity = THREE.MathUtils.lerp(0.22, 0.44, daylight);
    this.ambientLight.intensity = THREE.MathUtils.lerp(0.26, 0.18, daylight);

    // Background & fog shift gracefully across dawn, day, dusk, night
    const bgDay = new THREE.Color(this.style.dayBgHex);
    const bgNight = new THREE.Color(this.style.nightBgHex);
    const bgTwilight = new THREE.Color(timeOfDay < 0.5 ? this.style.dawnBgHex : this.style.duskBgHex);

    const bg = new THREE.Color()
      .copy(bgNight)
      .lerp(bgDay, daylight)
      .lerp(bgTwilight, twilight * 0.65);

    (this.scene.background as THREE.Color).copy(bg);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(bg);
    }
  }

  public dispose(): void {
    this.terrainVis?.dispose();
    this.vegVis?.dispose();
    this.buildingVis?.dispose();
    this.actorsVis?.dispose();
    this.textures.dispose();
    this.previewTileGeo.dispose();
    this.previewValidMat.dispose();
    this.previewInvalidMat.dispose();
    this.previewHomeMat.dispose();
    this.previewWorkMat.dispose();
    this.previewGreenMat.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
