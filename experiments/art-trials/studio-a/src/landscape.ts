import * as THREE from 'three';
import { FIXTURE, LifecycleStateId, PersonDef, TreeItem, Vec2, distToRiver, heightAt, isFlatBuildable, mulberry32 } from '../../fixture/fixture';
import { StudioTextures, pbrRepeat } from './textures';
import { FOOTWAY_TOP_Y, ROAD_TOP_Y } from './terrain';

export interface LandscapeRig {
  group: THREE.Group;
  setR05State: (state: LifecycleStateId) => void;
  update: (simTime: number, lampGlow: number, nightFactor: number, camQuat: THREE.Quaternion) => void;
}

const addBox = (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = true) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
};

/** Front-and-back paired quad whose normals ALWAYS point slightly upward (+y), preventing dark DoubleSide flipped normals! */
function makeDoubleLeafGeo(): THREE.BufferGeometry {
  const positions = new Float32Array([
    -0.5, -0.5, 0,  0.5, -0.5, 0,  0.5, 0.5, 0,  -0.5, -0.5, 0,  0.5, 0.5, 0,  -0.5, 0.5, 0,
     0.5, -0.5, 0, -0.5, -0.5, 0, -0.5, 0.5, 0,   0.5, -0.5, 0, -0.5, 0.5, 0,   0.5, 0.5, 0,
  ]);
  const normals = new Float32Array([
    0, 0.9, 0.43,  0, 0.9, 0.43,  0, 0.9, 0.43,  0, 0.9, 0.43,  0, 0.9, 0.43,  0, 0.9, 0.43,
    0, 0.9, -0.43, 0, 0.9, -0.43, 0, 0.9, -0.43, 0, 0.9, -0.43, 0, 0.9, -0.43, 0, 0.9, -0.43,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1,  0, 0, 1, 1, 0, 1,
    1, 0, 0, 0, 0, 1,  1, 0, 0, 1, 1, 1,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function makeTree(
  t: TreeItem,
  tex: StudioTextures,
  barkMat: THREE.Material,
  leafGeo: THREE.BufferGeometry,
  leafMats: Record<string, THREE.MeshStandardMaterial>
): THREE.Group {
  const rng = mulberry32(t.seed), g = new THREE.Group();
  const baseY = t.parcelId === 'P02' || distToRiver(t.x, t.z) < FIXTURE.terrain.river.bankOuterRadius
    ? heightAt(t.x, t.z)
    : Math.abs(t.z - 54.45) < 0.8 || Math.abs(t.z - 65.55) < 0.8 ? FOOTWAY_TOP_Y : 2.52;
  g.position.set(t.x, baseY, t.z);

  const ao = new THREE.Mesh(new THREE.PlaneGeometry(t.crownRadius * 2.0, t.crownRadius * 2.0), new THREE.MeshBasicMaterial({ map: tex.aoDisc, transparent: true, opacity: t.kind === 'sapling' ? 0.25 : 0.38, depthWrite: false }));
  ao.rotation.x = -Math.PI / 2; ao.position.y = 0.025; g.add(ao);
  if (t.kind === 'street_lime') addBox(g, 1.15, 0.04, 1.15, 0, 0.02, 0, new THREE.MeshStandardMaterial({ color: '#3b4046', roughness: 0.7, metalness: 0.45 }), false);

  const trunkH = t.kind === 'sapling' ? t.height * 0.65 : t.kind === 'willow' ? t.height * 0.38 : t.height * 0.42;
  const trunkR = t.kind === 'oak' ? 0.54 : t.kind === 'sapling' ? 0.08 : t.kind === 'fruit' || t.kind === 'orchard' ? 0.24 : 0.33;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(trunkR * 0.52, trunkR, trunkH, 7), barkMat);
  trunk.position.y = trunkH / 2; trunk.rotation.z = t.kind === 'willow' ? 0.14 : (rng() - 0.5) * 0.08;
  trunk.castShadow = true; trunk.receiveShadow = true; g.add(trunk);

  if (t.kind === 'sapling') {
    const sm = new THREE.MeshStandardMaterial({ color: '#8f6d48', roughness: 0.9 });
    addBox(g, 0.055, 1.25, 0.055, -0.22, 0.62, 0, sm); addBox(g, 0.055, 1.25, 0.055, 0.22, 0.62, 0, sm);
    addBox(g, 0.48, 0.05, 0.04, 0, 1.05, 0, sm, false);
  } else {
    for (let i = 0; i < (t.kind === 'oak' ? 4 : 3); i++) {
      const a = (i / (t.kind === 'oak' ? 4 : 3)) * Math.PI * 2 + rng() * 0.5, bLen = t.crownRadius * 0.68;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(trunkR * 0.22, trunkR * 0.38, bLen, 5), barkMat);
      limb.position.set(Math.cos(a) * bLen * 0.28, trunkH + bLen * 0.28, Math.sin(a) * bLen * 0.28);
      limb.rotation.set(Math.sin(a) * 0.68, 0, -Math.cos(a) * 0.68); limb.castShadow = true; g.add(limb);
    }
  }

  const key = t.kind === 'oak' ? 'oak' : t.kind === 'willow' ? 'willow' : t.kind === 'fruit' || t.kind === 'orchard' ? 'fruit' : 'lime';
  const cY = t.kind === 'sapling' ? t.height * 0.72 : t.kind === 'willow' ? t.height * 0.56 : t.height * 0.63;
  const cH = t.height - trunkH;
  const radScale = t.id === 'T_G01_1' ? 0.64 : t.kind === 'willow' ? 0.92 : 0.74;
  const count = t.kind === 'oak' ? 16 : t.kind === 'willow' ? 16 : t.kind === 'sapling' ? 5 : 12;

  const inst = new THREE.InstancedMesh(leafGeo, leafMats[key], count);
  inst.castShadow = true; inst.receiveShadow = true;
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const phi = rng() * Math.PI * 2, rad = Math.pow(rng(), 0.62) * t.crownRadius * radScale, dy = (rng() - 0.44) * cH * 0.68;
    const sz = t.kind === 'sapling' ? 1.05 + rng() * 0.4 : t.kind === 'willow' ? 3.1 + rng() * 1.4 : t.crownRadius * (t.id === 'T_G01_1' ? 0.74 : 0.9 + rng() * 0.36);
    dummy.position.set(Math.cos(phi) * rad, cY + dy, Math.sin(phi) * rad);
    if (t.kind === 'willow') dummy.rotation.set((rng() - 0.5) * 0.28, phi + Math.PI / 2, (rng() - 0.5) * 0.2);
    else dummy.rotation.set((rng() - 0.5) * 0.72, rng() * Math.PI, (rng() - 0.5) * 0.42);
    dummy.scale.set(sz, t.kind === 'willow' ? sz * 1.38 : sz * 0.92, 1);
    dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
    const sh = 0.85 + ((dy / Math.max(1, cH)) + 0.5) * 0.25;
    inst.setColorAt(i, col.setRGB(sh, sh * 1.02, sh * 0.96));
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  g.add(inst);
  g.userData = { baseRotZ: g.rotation.z, swayPhase: rng() * Math.PI * 2 };
  return g;
}

function addForestBackdrop(parent: THREE.Group, barkMat: THREE.Material, leafGeo: THREE.BufferGeometry, leafMats: Record<string, THREE.MeshStandardMaterial>) {
  const tMats: THREE.Matrix4[] = [], cData: { m: THREE.Matrix4; k: string }[] = [], dummy = new THREE.Object3D();
  for (const fz of FIXTURE.terrain.forestZones) {
    const rng = mulberry32(fz.seed), cnt = Math.round(fz.rx * fz.rz * 0.032 * fz.density);
    for (let i = 0; i < cnt; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()), x = fz.cx + Math.cos(a) * fz.rx * r, z = fz.cz + Math.sin(a) * fz.rz * r;
      if (Math.abs(z - 60) < 9.5 || distToRiver(x, z) < FIXTURE.terrain.river.halfWidth + 4.5 || (x > -2 && x < 118 && z > 2 && z < 122) || (isFlatBuildable(x, z) && x > -8 && x < 112)) continue;
      const y = heightAt(x, z), sc = 0.78 + rng() * 0.65;
      dummy.position.set(x, y + 2.4 * sc, z); dummy.rotation.set(0, rng() * Math.PI * 2, (rng() - 0.5) * 0.08); dummy.scale.setScalar(sc); dummy.updateMatrix();
      tMats.push(dummy.matrix.clone());
      const k = fz.species === 'alder_willow' ? 'willow' : rng() > 0.45 ? 'oak' : 'lime';
      for (let j = 0; j < 4; j++) {
        dummy.position.set(x + (rng() - 0.5) * 2.2 * sc, y + (6.0 + rng() * 3.0) * sc, z + (rng() - 0.5) * 2.2 * sc);
        dummy.rotation.set((rng() - 0.5) * 0.65, (j / 4) * Math.PI + rng() * 0.5, (rng() - 0.5) * 0.3);
        const s = sc * (6.8 + rng() * 2.4); dummy.scale.set(s, s * 0.92, 1); dummy.updateMatrix();
        cData.push({ m: dummy.matrix.clone(), k });
      }
    }
  }
  if (tMats.length) {
    const ti = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.45, 5.2, 5), barkMat, tMats.length);
    tMats.forEach((m, i) => ti.setMatrixAt(i, m)); ti.instanceMatrix.needsUpdate = true; parent.add(ti);
  }
  for (const k of ['oak', 'lime', 'willow']) {
    const sub = cData.filter((d) => d.k === k); if (!sub.length) continue;
    const ci = new THREE.InstancedMesh(leafGeo, leafMats[k], sub.length);
    ci.castShadow = true; ci.receiveShadow = true;
    sub.forEach((d, i) => ci.setMatrixAt(i, d.m)); ci.instanceMatrix.needsUpdate = true; parent.add(ci);
  }
}

function buildPerson(p: PersonDef): THREE.Group {
  const g = new THREE.Group();
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.68, 6), new THREE.MeshStandardMaterial({ color: '#33363b', roughness: 0.88 }));
  legL.position.set(-0.09, 0.34, 0); const legR = legL.clone(); legR.position.x = 0.09; g.add(legL, legR);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.68, 7), new THREE.MeshStandardMaterial({ color: p.garment, roughness: 0.82 }));
  torso.position.y = 1.02; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 9, 7), new THREE.MeshStandardMaterial({ color: '#e2bd9b', roughness: 0.72 }));
  head.position.y = 1.54; head.castShadow = true; g.add(head);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.09, 8), new THREE.MeshStandardMaterial({ color: '#4a3829', roughness: 0.9 }));
  hat.position.y = 1.66; g.add(hat);
  g.userData = { legL, legR };
  return g;
}

function buildHandcart(color: string): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color, roughness: 0.88 }), iron = new THREE.MeshStandardMaterial({ color: '#34383d', metalness: 0.65, roughness: 0.45 }), sack = new THREE.MeshStandardMaterial({ color: '#eee4ca', roughness: 0.94 });
  addBox(g, 2.0, 0.14, 1.18, 0, 0.62, 0, wood); addBox(g, 2.0, 0.36, 0.08, 0, 0.86, 0.56, wood); addBox(g, 2.0, 0.36, 0.08, 0, 0.86, -0.56, wood); addBox(g, 0.08, 0.36, 1.18, -0.96, 0.86, 0, wood);
  addBox(g, 1.55, 0.07, 0.07, 1.55, 0.68, 0.36, wood); addBox(g, 1.55, 0.07, 0.07, 1.55, 0.68, -0.36, wood); addBox(g, 0.07, 0.07, 0.78, 2.22, 0.68, 0, wood, false);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 7), sack); s.scale.set(1.22, 0.65, 0.92);
    s.position.set(-0.4 + (i % 2) * 0.78, 0.9 + Math.floor(i / 2) * 0.28, i % 2 === 0 ? -0.14 : 0.16); s.castShadow = true; g.add(s);
  }
  const wheels: THREE.Mesh[] = [];
  for (const sz of [-0.66, 0.66]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 6, 16), iron); w.position.set(0, 0.46, sz); w.castShadow = true; g.add(w);
    for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), wood); sp.rotation.z = (k * Math.PI) / 4; w.add(sp); }
    wheels.push(w);
  }
  return { group: g, wheels };
}

function samplePath(path: Vec2[], dist: number, pingPong: boolean): { pos: Vec2; yaw: number } {
  const segs: number[] = []; let total = 0;
  for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); segs.push(l); total += l; }
  if (total < 1e-4) return { pos: path[0], yaw: 0 };
  let d = dist % (pingPong ? total * 2 : total), rev = false;
  if (pingPong && d > total) { d = total * 2 - d; rev = true; }
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    if (d <= acc + segs[i] || i === segs.length - 1) {
      const t = segs[i] > 0 ? (d - acc) / segs[i] : 0, a = path[i], b = path[i + 1];
      return { pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], yaw: rev ? Math.atan2(a[0] - b[0], a[1] - b[1]) : Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
    acc += segs[i];
  }
  return { pos: path[0], yaw: 0 };
}

export function buildLandscape(tex: StudioTextures, r05State: LifecycleStateId, tileN = 1): LandscapeRig {
  const group = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.bark, 1, 2.2), roughness: 0.94, bumpScale: 0.14 });
  const leafGeo = makeDoubleLeafGeo();
  const leafMats: Record<string, THREE.MeshStandardMaterial> = {
    oak: new THREE.MeshStandardMaterial({ map: tex.foliageOak, alphaTest: 0.34, roughness: 0.88 }),
    lime: new THREE.MeshStandardMaterial({ map: tex.foliageLime, alphaTest: 0.34, roughness: 0.88 }),
    fruit: new THREE.MeshStandardMaterial({ map: tex.foliageFruit, alphaTest: 0.34, roughness: 0.88 }),
    willow: new THREE.MeshStandardMaterial({ map: tex.foliageWillow, alphaTest: 0.34, roughness: 0.88 }),
  };

  const treeEntries = FIXTURE.landscape.trees.map((t) => {
    const node = makeTree(t, tex, barkMat, leafGeo, leafMats); if (t.onlyWhenState) node.visible = t.onlyWhenState.includes(r05State);
    group.add(node); return { item: t, node };
  });
  if (tileN === 1) addForestBackdrop(group, barkMat, leafGeo, leafMats);

  const bWood = new THREE.MeshStandardMaterial({ color: '#876340', roughness: 0.84 }), iron = new THREE.MeshStandardMaterial({ color: '#2b3036', metalness: 0.62, roughness: 0.48 });
  for (const bn of FIXTURE.landscape.benches) {
    const bg = new THREE.Group(); bg.position.set(bn.x, 2.52, bn.z);
    bg.rotation.y = bn.facing === 'east' ? Math.PI / 2 : bn.facing === 'west' ? -Math.PI / 2 : bn.facing === 'north' ? Math.PI : 0;
    addBox(bg, 1.8, 0.08, 0.46, 0, 0.46, 0, bWood); addBox(bg, 1.8, 0.4, 0.07, 0, 0.72, -0.2, bWood);
    addBox(bg, 0.08, 0.46, 0.44, -0.78, 0.23, 0, iron); addBox(bg, 0.08, 0.46, 0.44, 0.78, 0.23, 0, iron); group.add(bg);
  }
  const nb = FIXTURE.landscape.noticeBoard, nbG = new THREE.Group(); nbG.position.set(nb.x, 2.52, nb.z); nbG.rotation.y = nb.facing === 'north' ? Math.PI : 0;
  addBox(nbG, 0.14, 2.25, 0.14, -0.82, 1.12, 0, bWood); addBox(nbG, 0.14, 2.25, 0.14, 0.82, 1.12, 0, bWood);
  addBox(nbG, 1.56, 1.0, 0.12, 0, 1.52, 0, new THREE.MeshStandardMaterial({ map: tex.noticeBoard, roughness: 0.85 }));
  addBox(nbG, 1.98, 0.14, 0.56, 0, 2.2, 0, new THREE.MeshStandardMaterial({ color: '#635346', roughness: 0.84 })); group.add(nbG);

  const bulbs: THREE.MeshStandardMaterial[] = [], halos: THREE.Mesh[] = [], pools: THREE.Mesh[] = [];
  for (const lp of FIXTURE.landscape.lamps) {
    const lg = new THREE.Group(), poleH = lp.kind === 'bridge' ? 2.1 : 3.35;
    lg.position.set(lp.x, lp.kind === 'bridge' ? ROAD_TOP_Y + 1.48 : lp.kind === 'green' ? 2.52 : FOOTWAY_TOP_Y, lp.z);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.72, 8), iron); ped.position.y = 0.36; ped.castShadow = true; lg.add(ped);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, poleH, 8), iron); shaft.position.y = poleH / 2 + 0.1; shaft.castShadow = true; lg.add(shaft);
    addBox(lg, 0.42, 0.06, 0.06, 0, poleH - 0.15, 0, iron, false);
    const bm = new THREE.MeshStandardMaterial({ color: '#d8d4c8', emissive: '#ffcf78', emissiveIntensity: 0, roughness: 0.2 }); bulbs.push(bm);
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.42, 6), bm); gl.position.y = poleH + 0.25; lg.add(gl);
    const cp = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 6), iron); cp.position.y = poleH + 0.56; lg.add(cp);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: tex.lampHalo, color: '#ffd080', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = poleH + 0.25; lg.add(halo); halos.push(halo);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5), new THREE.MeshBasicMaterial({ map: tex.lampHalo, color: '#ffb85c', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = lp.kind === 'bridge' ? -1.46 : 0.03; lg.add(pool); pools.push(pool);
    group.add(lg);
  }
  const nightPts = [[56, 6.2, 60], [76, 6.2, 56], [32, 6.2, 65], [123, 6.8, 60]].map(([px, py, pz]) => {
    const pl = new THREE.PointLight('#ffbd66', 0, 30, 1.45); pl.position.set(px, py, pz); group.add(pl); return pl;
  });

  const people = FIXTURE.people.map((p, idx) => { const m = buildPerson(p); group.add(m); return { def: p, mesh: m, phase: idx * 2.1 }; });
  const vDef = FIXTURE.vehicles[0], cart = buildHandcart(vDef.color); group.add(cart.group);

  return {
    group,
    setR05State: (st) => { for (const te of treeEntries) if (te.item.onlyWhenState) te.node.visible = te.item.onlyWhenState.includes(st); },
    update: (simTime, lampGlow, nightFactor, camQuat) => {
      for (const te of treeEntries) if (te.node.visible) te.node.rotation.z = (te.node.userData.baseRotZ as number) + Math.sin(simTime * 0.75 + (te.node.userData.swayPhase as number)) * 0.012;
      for (const bm of bulbs) bm.emissiveIntensity = lampGlow * 3.2;
      for (const h of halos) { h.quaternion.copy(camQuat); (h.material as THREE.MeshBasicMaterial).opacity = lampGlow * 0.65; }
      for (const p of pools) (p.material as THREE.MeshBasicMaterial).opacity = lampGlow * (0.44 + nightFactor * 0.14);
      for (const pl of nightPts) pl.intensity = lampGlow * 16.0;
      for (const pn of people) {
        const p = pn.def;
        if (p.path && p.path.length > 1) {
          const spd = p.speed ?? 1.2, { pos, yaw } = samplePath(p.path, simTime * spd + pn.phase * 4, p.activity !== 'play_loop');
          pn.mesh.position.set(pos[0], (p.id === 'P03' ? 2.52 : FOOTWAY_TOP_Y) + Math.abs(Math.sin(simTime * spd * 4.5 + pn.phase)) * 0.05, pos[1]);
          pn.mesh.rotation.y = yaw;
          const sw = Math.sin(simTime * spd * 4.5 + pn.phase) * 0.42;
          (pn.mesh.userData.legL as THREE.Mesh).rotation.x = sw; (pn.mesh.userData.legR as THREE.Mesh).rotation.x = -sw;
        } else if (p.point) {
          pn.mesh.position.set(p.point[0], p.id === 'P08' ? ROAD_TOP_Y : p.id === 'P05' || p.id === 'P06' ? FOOTWAY_TOP_Y : 2.52, p.point[1]);
          pn.mesh.rotation.y = p.facing === 'east' ? Math.PI / 2 : p.facing === 'west' ? -Math.PI / 2 : p.facing === 'north' ? Math.PI : 0;
          if (p.activity === 'garden' || p.activity === 'work_yard') pn.mesh.rotation.x = 0.08 * Math.sin(simTime * 1.4 + pn.phase);
        }
      }
      const { pos: cP, yaw: cY } = samplePath(vDef.path, simTime * vDef.speed + 24, true);
      cart.group.position.set(cP[0], ROAD_TOP_Y, cP[1]); cart.group.rotation.y = cY - Math.PI / 2;
      for (const w of cart.wheels) w.rotation.z = -(simTime * vDef.speed) / 0.46;
    },
  };
}
