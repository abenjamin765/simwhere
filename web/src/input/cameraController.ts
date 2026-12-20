import * as THREE from 'three';

export interface CameraState {
  target: THREE.Vector3;
  /** Azimuth in radians (0.785 = classic 45° isometric SE view). */
  azimuth: number;
  targetAzimuth: number;
  elevationRad: number;
  /** Zoom factor: 1.0 = default overview, 2.8 = close inspection, 0.58 = full plinth overview. */
  zoom: number;
  targetZoom: number;
  projection: 'ortho' | 'perspective';
  perspectiveFov: number;
}

export class CameraController {
  public orthoCamera: THREE.OrthographicCamera;
  public perspCamera: THREE.PerspectiveCamera;
  public state: CameraState;

  /** Base half-height of orthographic frustum at zoom=1. */
  private readonly baseFrustum = 18.5;
  private readonly minZoom = 0.55;
  private readonly maxZoom = 3.2;
  private readonly panBounds = 22;

  private aspect = 16 / 9;
  private keys = new Set<string>();

  constructor(width: number, height: number) {
    this.aspect = Math.max(0.1, width / Math.max(1, height));
    this.orthoCamera = new THREE.OrthographicCamera(
      -this.baseFrustum * this.aspect,
      this.baseFrustum * this.aspect,
      this.baseFrustum,
      -this.baseFrustum,
      -120,
      260,
    );
    this.perspCamera = new THREE.PerspectiveCamera(24, this.aspect, 1, 360);

    // Default composition frames the sunlit settlement meadow, Old Mill, river & stone bridge
    this.state = {
      target: new THREE.Vector3(-2.5, 0.5, 0.5),
      azimuth: Math.PI * 0.25,
      targetAzimuth: Math.PI * 0.25,
      elevationRad: THREE.MathUtils.degToRad(33),
      zoom: 1.0,
      targetZoom: 1.0,
      projection: 'ortho',
      perspectiveFov: 24,
    };

    this.applyCameraTransform();
  }

  public get activeCamera(): THREE.Camera {
    return this.state.projection === 'ortho' ? this.orthoCamera : this.perspCamera;
  }

  public setProjection(projection: 'ortho' | 'perspective', elevationDeg: number, fov: number): void {
    this.state.projection = projection;
    this.state.elevationRad = THREE.MathUtils.degToRad(elevationDeg);
    this.state.perspectiveFov = fov;
    this.perspCamera.fov = fov;
    this.perspCamera.updateProjectionMatrix();
    this.applyCameraTransform();
  }

  public resize(width: number, height: number): void {
    this.aspect = Math.max(0.1, width / Math.max(1, height));
    this.perspCamera.aspect = this.aspect;
    this.perspCamera.updateProjectionMatrix();
    this.updateOrthoFrustum();
  }

  public rotateStep(direction: 1 | -1): void {
    // Snap to nearest 90° isometric quadrant (45°, 135°, 225°, 315°) + step
    const step = Math.PI / 2;
    const base = Math.round((this.state.targetAzimuth - Math.PI * 0.25) / step) * step + Math.PI * 0.25;
    this.state.targetAzimuth = base + direction * step;
  }

  public orbitDelta(deltaRad: number): void {
    this.state.targetAzimuth += deltaRad;
  }

  public zoomBy(factor: number): void {
    this.state.targetZoom = THREE.MathUtils.clamp(
      this.state.targetZoom * factor,
      this.minZoom,
      this.maxZoom,
    );
  }

  public panScreenDelta(dxPx: number, dyPx: number, viewportHeight: number): void {
    const worldUnitsPerPx = (this.baseFrustum * 2) / (this.state.zoom * Math.max(1, viewportHeight));
    const right = new THREE.Vector3(Math.cos(this.state.azimuth), 0, -Math.sin(this.state.azimuth));
    const forward = new THREE.Vector3(-Math.sin(this.state.azimuth), 0, -Math.cos(this.state.azimuth));

    this.state.target.addScaledVector(right, -dxPx * worldUnitsPerPx);
    this.state.target.addScaledVector(forward, (dyPx * worldUnitsPerPx) / Math.sin(this.state.elevationRad));
    this.clampTarget();
  }

  public setPose(targetX: number, targetZ: number, zoom: number, azimuthDeg?: number): void {
    this.state.target.set(targetX, 0.5, targetZ);
    this.clampTarget();
    this.state.zoom = THREE.MathUtils.clamp(zoom, this.minZoom, this.maxZoom);
    this.state.targetZoom = this.state.zoom;
    if (azimuthDeg !== undefined) {
      this.state.azimuth = THREE.MathUtils.degToRad(azimuthDeg);
      this.state.targetAzimuth = this.state.azimuth;
    }
    this.applyCameraTransform();
  }

  public onKeyDown(code: string): void {
    this.keys.add(code);
    if (code === 'KeyQ') this.rotateStep(-1);
    if (code === 'KeyE') this.rotateStep(1);
  }

  public onKeyUp(code: string): void {
    this.keys.delete(code);
  }

  public update(dt: number, reducedMotion: boolean): void {
    // Keyboard WASD / arrow panning
    const panSpeed = (16 / this.state.zoom) * dt;
    let panX = 0;
    let panY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) panX += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) panX -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) panY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) panY -= 1;
    if (panX !== 0 || panY !== 0) {
      const right = new THREE.Vector3(Math.cos(this.state.azimuth), 0, -Math.sin(this.state.azimuth));
      const forward = new THREE.Vector3(-Math.sin(this.state.azimuth), 0, -Math.cos(this.state.azimuth));
      this.state.target.addScaledVector(right, -panX * panSpeed);
      this.state.target.addScaledVector(forward, panY * panSpeed);
      this.clampTarget();
    }

    const lerpRate = reducedMotion ? 1 : Math.min(1, dt * 10);
    this.state.azimuth += (this.state.targetAzimuth - this.state.azimuth) * lerpRate;
    this.state.zoom += (this.state.targetZoom - this.state.zoom) * lerpRate;

    this.applyCameraTransform();
  }

  private clampTarget(): void {
    this.state.target.x = THREE.MathUtils.clamp(this.state.target.x, -this.panBounds, this.panBounds);
    this.state.target.z = THREE.MathUtils.clamp(this.state.target.z, -this.panBounds, this.panBounds);
  }

  private updateOrthoFrustum(): void {
    const halfH = this.baseFrustum / this.state.zoom;
    const halfW = halfH * this.aspect;
    this.orthoCamera.left = -halfW;
    this.orthoCamera.right = halfW;
    this.orthoCamera.top = halfH;
    this.orthoCamera.bottom = -halfH;
    this.orthoCamera.updateProjectionMatrix();
  }

  private applyCameraTransform(): void {
    this.updateOrthoFrustum();

    // Compute camera offset from spherical coordinates around target
    const orthoDist = 68;
    const perspDist = (this.baseFrustum / Math.tan(THREE.MathUtils.degToRad(this.state.perspectiveFov * 0.5))) / this.state.zoom;

    const placeCamera = (cam: THREE.Camera, dist: number) => {
      const horiz = Math.cos(this.state.elevationRad) * dist;
      const vert = Math.sin(this.state.elevationRad) * dist;
      cam.position.set(
        this.state.target.x + Math.sin(this.state.azimuth) * horiz,
        this.state.target.y + vert,
        this.state.target.z + Math.cos(this.state.azimuth) * horiz,
      );
      cam.lookAt(this.state.target);
    };

    placeCamera(this.orthoCamera, orthoDist);
    placeCamera(this.perspCamera, perspDist);
  }
}
