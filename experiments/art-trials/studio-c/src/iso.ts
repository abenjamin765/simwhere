/** Pure 2:1 dimetric projection, integer zoom tiers, 4-way rotation, and pixel math. */
export type YawStep = 0 | 1 | 2 | 3;

export interface ZoomPreset {
  id: 'far' | 'mid' | 'near' | 'lifecycle' | 'close';
  s: number;
  vScale: number;
  pixelScale: number;
}

export const ZOOM_PRESETS: ReadonlyArray<ZoomPreset> = [
  { id: 'far', s: 5, vScale: 6, pixelScale: 1 },
  { id: 'mid', s: 8, vScale: 10, pixelScale: 1 },
  { id: 'near', s: 8, vScale: 10, pixelScale: 2 },
  { id: 'lifecycle', s: 8, vScale: 10, pixelScale: 3 },
  { id: 'close', s: 8, vScale: 10, pixelScale: 4 },
];

export interface CameraState {
  targetX: number; targetY: number; targetZ: number;
  zoomIdx: number; yaw: YawStep;
}

export function rotateXZ(dx: number, dz: number, yaw: YawStep): [number, number] {
  if (yaw === 0) return [dx, dz];
  if (yaw === 1) return [-dz, dx];
  if (yaw === 2) return [-dx, -dz];
  return [dz, -dx];
}

export function unrotateXZ(rx: number, rz: number, yaw: YawStep): [number, number] {
  if (yaw === 0) return [rx, rz];
  if (yaw === 1) return [rz, -rx];
  if (yaw === 2) return [-rx, -rz];
  return [-rz, rx];
}

export function rotateVecYaw(nx: number, ny: number, nz: number, yaw: YawStep): [number, number, number] {
  const [rx, rz] = rotateXZ(nx, nz, yaw);
  return [rx, ny, rz];
}

export function worldToLogical(x: number, y: number, z: number, cam: CameraState, lw: number, lh: number): [number, number] {
  const zp = ZOOM_PRESETS[cam.zoomIdx];
  const [rx, rz] = rotateXZ(x - cam.targetX, z - cam.targetZ, cam.yaw);
  return [lw * 0.5 + (rx - rz) * zp.s, lh * 0.5 + (rx + rz) * (zp.s * 0.5) - (y - cam.targetY) * zp.vScale];
}

export function isoRel(dx: number, dy: number, dz: number, s: number, vScale: number, yaw: YawStep): [number, number] {
  const [rx, rz] = rotateXZ(dx, dz, yaw);
  return [(rx - rz) * s, (rx + rz) * (s * 0.5) - dy * vScale];
}

export function isoDepth(x: number, z: number, yaw: YawStep): number {
  const [rx, rz] = rotateXZ(x, z, yaw);
  return rx + rz;
}

export function logicalToWorldAtY(lx: number, ly: number, planeY: number, cam: CameraState, lw: number, lh: number): [number, number] {
  const zp = ZOOM_PRESETS[cam.zoomIdx];
  const px = (lx - lw * 0.5) / zp.s;
  const py = (ly - lh * 0.5 + (planeY - cam.targetY) * zp.vScale) / (zp.s * 0.5);
  const [dx, dz] = unrotateXZ(0.5 * (py + px), 0.5 * (py - px), cam.yaw);
  return [cam.targetX + dx, cam.targetZ + dz];
}

export function hash2(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16);
export function bayer4(x: number, y: number): number { return BAYER4[((y & 3) << 2) | (x & 3)]; }
export function clamp(v: number, lo: number, hi: number): number { return v < lo ? lo : v > hi ? hi : v; }
export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function formatTime(t: number): string {
  const totalMin = Math.round((((t % 1) + 1) % 1) * 1440) % 1440;
  return `${String(Math.floor(totalMin / 60)).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`;
}
