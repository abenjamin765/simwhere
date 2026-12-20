import * as THREE from 'three';
import { FIXTURE } from '../../fixture/fixture';
import { MaterialPalette } from './materials';

export interface LightingRig {
  group: THREE.Group; sunLight: THREE.DirectionalLight; hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight; sunDirection: THREE.Vector3; bgColor: THREE.Color; fog: THREE.FogExp2;
  applyTime(t: number, pal: MaterialPalette): { nightFactor: number };
  dispose(): void;
}

interface KF { t: number; bg: string; sc: string; si: number; se: number; sa: number; hs: string; hg: string; hi: number; fc: string; fi: number; ex: number; nf: number; fd: number; }
const KEYFRAMES: KF[] = [
  { t: 0.0, bg: '#182133', sc: '#9ebae8', si: 0.95, se: 40, sa: -125, hs: '#4b6599', hg: '#262d3d', hi: 0.92, fc: '#6179a8', fi: 0.42, ex: 1.08, nf: 1.0, fd: 0.0012 },
  { t: 0.25, bg: '#707282', sc: '#ffcca0', si: 1.75, se: 20, sa: 105, hs: '#ccbdd0', hg: '#5f5a4a', hi: 0.78, fc: '#a0b4ce', fi: 0.4, ex: 1.05, nf: 0.4, fd: 0.0014 },
  { t: 0.5, bg: '#384048', sc: '#fff2dc', si: 2.35, se: 46, sa: 56, hs: '#c2d6ec', hg: '#7d7758', hi: 0.94, fc: '#a6bdd4', fi: 0.48, ex: 1.08, nf: 0.0, fd: 0.00068 },
  { t: 0.72, bg: '#42353b', sc: '#ffad5e', si: 2.6, se: 21, sa: -22, hs: '#dca488', hg: '#5e4c3c', hi: 0.74, fc: '#8290b2', fi: 0.42, ex: 1.08, nf: 0.56, fd: 0.0011 },
  { t: 0.92, bg: '#1b2538', sc: '#a2bfe8', si: 1.0, se: 38, sa: -120, hs: '#4e6aa0', hg: '#283142', hi: 0.96, fc: '#647db0', fi: 0.45, ex: 1.1, nf: 1.0, fd: 0.0012 },
  { t: 1.0, bg: '#182133', sc: '#9ebae8', si: 0.95, se: 40, sa: -125, hs: '#4b6599', hg: '#262d3d', hi: 0.92, fc: '#6179a8', fi: 0.42, ex: 1.08, nf: 1.0, fd: 0.0012 },
];
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

export function createLightingRig(renderer: THREE.WebGLRenderer, scene: THREE.Scene, includeLocalLights: boolean): LightingRig {
  const group = new THREE.Group();
  const center = new THREE.Vector3(76, FIXTURE.terrain.valleyElevation, 60);
  const sunDirection = new THREE.Vector3(0.4, 0.8, 0.4).normalize();
  const bgColor = new THREE.Color('#384048');
  const fog = new THREE.FogExp2('#384048', 0.00068);
  scene.background = bgColor; scene.fog = fog;

  const envScene = new THREE.Scene(); envScene.background = new THREE.Color('#535f6d');
  const top = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0xfff5e2, side: THREE.DoubleSide }));
  top.position.set(0, 12, 0); top.rotation.x = Math.PI / 2; envScene.add(top);
  const warm = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), new THREE.MeshBasicMaterial({ color: 0xffe2b6, side: THREE.DoubleSide }));
  warm.position.set(14, 6, 10); warm.lookAt(0, 0, 0); envScene.add(warm);
  const cool = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), new THREE.MeshBasicMaterial({ color: 0xa0bedd, side: THREE.DoubleSide }));
  cool.position.set(-14, 6, -10); cool.lookAt(0, 0, 0); envScene.add(cool);
  const pmrem = new THREE.PMREMGenerator(renderer), envRT = pmrem.fromScene(envScene, 0.05);
  scene.environment = envRT.texture; scene.environmentIntensity = 0.3; pmrem.dispose();

  const sunLight = new THREE.DirectionalLight(0xfff2dc, 2.35);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 380;
  sunLight.shadow.camera.left = -132; sunLight.shadow.camera.right = 132;
  sunLight.shadow.camera.top = 132; sunLight.shadow.camera.bottom = -132;
  sunLight.shadow.bias = -0.0005; sunLight.shadow.normalBias = 0.06;
  sunLight.target.position.copy(center); group.add(sunLight, sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0xc2d6ec, 0x7d7758, 0.94); group.add(hemiLight);
  const fillLight = new THREE.DirectionalLight(0xa6bdd4, 0.48); fillLight.position.set(-40, 60, -30); group.add(fillLight);

  const localLights: { light: THREE.PointLight; maxI: number }[] = [];
  if (includeLocalLights) {
    const spots: [number, number, number, number, number][] = [
      [64.5, 6.2, 65.4, 24, 20], [32, 6.2, 65.4, 22, 18], [48, 6.2, 66.2, 22, 16],
      [71, 5.2, 54.0, 20, 16], [84, 5.2, 52.0, 18, 14], [108, 6.2, 60.0, 22, 16],
      [123, 6.8, 60.0, 26, 22], [138, 6.2, 60.0, 20, 15], [56, 6.2, 54.6, 18, 15],
    ];
    for (const [lx, ly, lz, dist, maxI] of spots) {
      const pl = new THREE.PointLight(0xffb458, 0, dist, 1.45);
      pl.position.set(lx, ly, lz); group.add(pl); localLights.push({ light: pl, maxI });
    }
  }
  const cA = new THREE.Color(), cB = new THREE.Color();
  return {
    group, sunLight, hemiLight, fillLight, sunDirection, bgColor, fog,
    applyTime(rawT, pal) {
      const t = ((rawT % 1) + 1) % 1;
      let k0 = KEYFRAMES[0], k1 = KEYFRAMES[KEYFRAMES.length - 1];
      for (let i = 0; i < KEYFRAMES.length - 1; i++) {
        if (t >= KEYFRAMES[i].t && t <= KEYFRAMES[i + 1].t) { k0 = KEYFRAMES[i]; k1 = KEYFRAMES[i + 1]; break; }
      }
      const f0 = (t - k0.t) / Math.max(1e-5, k1.t - k0.t), s = f0 * f0 * (3 - 2 * f0);
      bgColor.copy(cA.set(k0.bg)).lerp(cB.set(k1.bg), s);
      fog.color.copy(bgColor); fog.density = lerp(k0.fd, k1.fd, s);
      sunLight.color.copy(cA.set(k0.sc)).lerp(cB.set(k1.sc), s);
      sunLight.intensity = lerp(k0.si, k1.si, s);
      const elev = (lerp(k0.se, k1.se, s) * Math.PI) / 180, az = (lerp(k0.sa, k1.sa, s) * Math.PI) / 180;
      sunDirection.set(Math.cos(elev) * Math.sin(az), Math.sin(elev), Math.cos(elev) * Math.cos(az)).normalize();
      sunLight.position.copy(center).addScaledVector(sunDirection, 165);
      hemiLight.color.copy(cA.set(k0.hs)).lerp(cB.set(k1.hs), s);
      hemiLight.groundColor.copy(cA.set(k0.hg)).lerp(cB.set(k1.hg), s);
      hemiLight.intensity = lerp(k0.hi, k1.hi, s);
      fillLight.color.copy(cA.set(k0.fc)).lerp(cB.set(k1.fc), s);
      fillLight.intensity = lerp(k0.fi, k1.fi, s);
      renderer.toneMappingExposure = lerp(k0.ex, k1.ex, s);
      const nf = lerp(k0.nf, k1.nf, s);
      scene.environmentIntensity = lerp(0.32, 0.14, nf);
      pal.setNightFactor(nf);
      const lo = Math.max(0, (nf - 0.15) / 0.85), ls = lo * lo * (3 - 2 * lo);
      for (const lp of localLights) lp.light.intensity = lp.maxI * ls;
      return { nightFactor: nf };
    },
    dispose() { envRT.dispose(); },
  };
}
