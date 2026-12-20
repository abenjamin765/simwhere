import * as THREE from 'three';

export interface LightingRig {
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fog: THREE.Fog;
  update: (timeOfDay: number, scene: THREE.Scene, renderer: THREE.WebGLRenderer) => {
    nightFactor: number;
    goldenFactor: number;
    windowGlow: number;
    lampGlow: number;
  };
  fitShadowToTarget: (cx: number, cz: number, span: number) => void;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function mixCol(a: THREE.Color, b: THREE.Color, t: number, out: THREE.Color) {
  out.setRGB(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
}

export function createLightingRig(scene: THREE.Scene): LightingRig {
  const sun = new THREE.DirectionalLight('#fff4de', 2.85);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.0;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  scene.add(sun, sun.target);

  // Cool sky bounce illuminates shadow planes in classic SC4 jewel-like clarity
  const fill = new THREE.DirectionalLight('#b4d2f4', 0.85);
  fill.position.set(-90, 72, -80);
  scene.add(fill);

  const hemi = new THREE.HemisphereLight('#d6ebff', '#9c967a', 1.25);
  scene.add(hemi);

  const fog = new THREE.Fog('#c8dced', 320, 980);
  scene.fog = fog;

  const cDaySky = new THREE.Color('#b8d2e8');
  const cGoldSky = new THREE.Color('#e2b184');
  const cNightSky = new THREE.Color('#21324e');
  const cDawnSky = new THREE.Color('#d2beca');
  const cDaySun = new THREE.Color('#fff5e0');
  const cGoldSun = new THREE.Color('#ffb86c');
  const cMoon = new THREE.Color('#9ec2ee');
  const cDayHSky = new THREE.Color('#d6ebff');
  const cGoldHSky = new THREE.Color('#f0be96');
  const cNightHSky = new THREE.Color('#4a72ac');
  const cDayHGnd = new THREE.Color('#9c9678');
  const cNightHGnd = new THREE.Color('#263244');

  const tmp = new THREE.Color();
  let targetX = 76;
  let targetZ = 60;
  const sunDir = new THREE.Vector3(-0.42, 0.72, 0.56).normalize();

  const applySunPos = () => {
    sun.target.position.set(targetX, 2.5, targetZ);
    sun.position.set(targetX + sunDir.x * 165, 2.5 + sunDir.y * 165, targetZ + sunDir.z * 165);
    sun.target.updateMatrixWorld();
  };

  const fitShadowToTarget = (cx: number, cz: number, span: number) => {
    targetX = cx;
    targetZ = cz;
    const half = Math.max(26, Math.min(180, span * 0.74));
    sun.shadow.camera.left = -half;
    sun.shadow.camera.right = half;
    sun.shadow.camera.top = half;
    sun.shadow.camera.bottom = -half;
    sun.shadow.camera.updateProjectionMatrix();
    applySunPos();
  };

  const update: LightingRig['update'] = (timeOfDay, targetScene, renderer) => {
    const t = ((timeOfDay % 1) + 1) % 1;
    const nightFactor = clamp01(t < 0.28 ? 1 - Math.max(0, (t - 0.16) / 0.12) : t > 0.77 ? (t - 0.77) / 0.12 : 0);
    const goldenFactor = Math.max(0, 1 - Math.abs(t - 0.72) / 0.13);
    const dawnFactor = Math.max(0, 1 - Math.abs(t - 0.25) / 0.11);

    const az = ((-34 + (t - 0.5) * 140) * Math.PI) / 180;
    const elev = nightFactor > 0.55 ? 0.58 : Math.max(0.24, 0.28 + Math.sin(clamp01((t - 0.15) / 0.7) * Math.PI) * 0.56);
    if (nightFactor > 0.55) sunDir.set(0.32, 0.62, 0.71).normalize();
    else sunDir.set(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev)).normalize();
    applySunPos();

    mixCol(cDaySky, cGoldSky, goldenFactor * 0.85, tmp);
    mixCol(tmp, cDawnSky, dawnFactor * 0.6, tmp);
    mixCol(tmp, cNightSky, nightFactor, tmp);
    targetScene.background = tmp.clone();
    fog.color.copy(tmp);
    fog.near = 310;
    fog.far = nightFactor > 0.5 ? 820 : 1020;

    const sunCol = tmp.clone();
    mixCol(cDaySun, cGoldSun, Math.max(goldenFactor, dawnFactor * 0.7), sunCol);
    mixCol(sunCol, cMoon, nightFactor, sunCol);
    sun.color.copy(sunCol);
    sun.intensity = nightFactor > 0.5 ? 1.05 : 2.85 - goldenFactor * 0.25 - dawnFactor * 0.45;

    const hs = new THREE.Color();
    const hg = new THREE.Color();
    mixCol(cDayHSky, cGoldHSky, Math.max(goldenFactor * 0.75, dawnFactor * 0.5), hs);
    mixCol(hs, cNightHSky, nightFactor, hs);
    mixCol(cDayHGnd, cNightHGnd, nightFactor, hg);
    hemi.color.copy(hs);
    hemi.groundColor.copy(hg);
    hemi.intensity = 1.25 - nightFactor * 0.4;

    fill.intensity = 0.84 - nightFactor * 0.34;
    fill.color.set(nightFactor > 0.5 ? '#6d94ce' : '#b2d0f2');

    renderer.toneMappingExposure = nightFactor > 0.5 ? 1.18 : 1.12 - goldenFactor * 0.04;

    const windowGlow = clamp01(Math.max((t - 0.66) / 0.14, (0.28 - t) / 0.1));
    const lampGlow = clamp01(Math.max((t - 0.64) / 0.12, (0.3 - t) / 0.1));
    return { nightFactor, goldenFactor, windowGlow, lampGlow };
  };

  fitShadowToTarget(76, 60, 140);
  return { sun, fill, hemi, fog, update, fitShadowToTarget };
}
