import * as THREE from 'three';
import { FIXTURE, PersonDef, Vec2, heightAt } from '../../fixture/fixture';
import { ChimneyEmitter } from './architecture';
import { MaterialPalette } from './materials';

export interface InhabitantsRig {
  group: THREE.Group;
  update(elapsed: number): void;
  dispose(): void;
}

interface WalkerEntry {
  obj: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  person: PersonDef;
  pathLen: number;
  segLens: number[];
  loop: boolean;
}

interface SmokeWisp {
  sprite: THREE.Sprite;
  emitter: ChimneyEmitter;
  phase: number;
  speed: number;
  driftX: number;
  driftZ: number;
}

function surfaceY(x: number, z: number): number {
  const br = FIXTURE.roads.bridge;
  if (x >= br.minX && x <= br.maxX && z >= br.centerZ - br.deckWidth / 2 && z <= br.centerZ + br.deckWidth / 2) {
    return br.deckElevation + 0.08;
  }
  return heightAt(x, z) + 0.08;
}

function samplePath(path: Vec2[], segLens: number[], totalLen: number, dist: number, loop: boolean): { x: number; z: number; yaw: number } {
  let d = dist;
  if (loop) {
    d = ((d % totalLen) + totalLen) % totalLen;
  } else {
    const cycle = totalLen * 2;
    const mod = ((d % cycle) + cycle) % cycle;
    d = mod <= totalLen ? mod : cycle - mod;
  }
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    const sl = segLens[i];
    if (d <= acc + sl || i === segLens.length - 1) {
      const f = sl > 0 ? (d - acc) / sl : 0;
      const a = path[i];
      const b = path[i + 1];
      const dir = !loop && (((dist % (totalLen * 2)) + totalLen * 2) % (totalLen * 2) > totalLen) ? -1 : 1;
      const x = a[0] + (b[0] - a[0]) * f;
      const z = a[1] + (b[1] - a[1]) * f;
      const yaw = Math.atan2((b[0] - a[0]) * dir, (b[1] - a[1]) * dir);
      return { x, z, yaw };
    }
    acc += sl;
  }
  return { x: path[0][0], z: path[0][1], yaw: 0 };
}

function facingToYaw(f?: PersonDef['facing']): number {
  switch (f) {
    case 'east': return Math.PI / 2;
    case 'west': return -Math.PI / 2;
    case 'north': return Math.PI;
    default: return 0;
  }
}

function buildPersonFigure(p: PersonDef, pal: MaterialPalette): {
  obj: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
} {
  const g = new THREE.Group();
  g.name = `person_${p.id}`;
  const coatMat = pal.paintFor(p.garment, 0.78);
  const pantsMat = pal.paintFor('#3e3934', 0.9);
  const skinMat = pal.paintFor('#e2c1a0', 0.72);
  const hairMat = pal.paintFor(p.id.charCodeAt(2) % 2 === 0 ? '#4d3a2c' : '#2d2520', 0.9);

  // Subtle painted-miniature scale (~1.75m height)
  const legGeo = new THREE.BoxGeometry(0.14, 0.66, 0.16);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.1, 0.33, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.1, 0.33, 0);
  rightLeg.castShadow = true;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.64, 7), coatMat);
  torso.position.set(0, 0.96, 0);
  torso.scale.set(1.08, 1, 0.78);
  torso.castShadow = true;

  const armGeo = new THREE.BoxGeometry(0.11, 0.52, 0.12);
  const leftArm = new THREE.Mesh(armGeo, coatMat);
  leftArm.position.set(-0.24, 1.0, 0);
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, coatMat);
  rightArm.position.set(0.24, 1.0, 0);
  rightArm.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 7), skinMat);
  head.position.set(0, 1.48, 0);
  head.castShadow = true;

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  cap.position.set(0, 1.5, -0.01);

  g.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, cap);
  return { obj: g, leftLeg, rightLeg, leftArm, rightArm };
}

function buildHandcart(pal: MaterialPalette): { obj: THREE.Group; wheels: THREE.Group[] } {
  const g = new THREE.Group();
  g.name = 'vehicle_V01';
  const v = FIXTURE.vehicles[0];
  const bedMat = pal.paintFor(v.color, 0.86);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 2.05), bedMat);
  bed.position.y = 0.68;
  bed.castShadow = true;
  g.add(bed);
  // Slatted wooden sideboards
  for (const sx of [-0.55, 0.55]) {
    for (const sy of [0.88, 1.08]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 2.02), bedMat);
      side.position.set(sx, sy, 0);
      side.castShadow = true;
      g.add(side);
    }
  }
  // Pulling shafts extending forward (+z)
  for (const sx of [-0.42, 0.42]) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.2), pal.oakDark);
    shaft.position.set(sx, 0.72, 1.45);
    g.add(shaft);
  }
  // Linen flour sacks tied with twine
  const sackMat = pal.paintFor('#dfd3ba', 0.94);
  const sackCoords: [number, number, number, number][] = [
    [-0.22, 0.95, -0.45, 0.35],
    [0.24, 0.94, -0.4, -0.25],
    [0.02, 0.96, 0.25, 0.12],
    [-0.08, 1.25, -0.15, 0.45],
  ];
  for (const [sx, sy, sz, rot] of sackCoords) {
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), sackMat);
    sack.scale.set(0.95, 0.72, 1.35);
    sack.position.set(sx, sy, sz);
    sack.rotation.y = rot;
    sack.castShadow = true;
    g.add(sack);
  }

  // Twin spoked oak wheels
  const wheels: THREE.Group[] = [];
  for (const sx of [-0.66, 0.66]) {
    const wg = new THREE.Group();
    wg.position.set(sx, 0.56, -0.15);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.055, 6, 16), pal.oakDark);
    rim.rotation.y = Math.PI / 2;
    rim.castShadow = true;
    wg.add(rim);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.022, 4, 16), pal.iron);
    tire.rotation.y = Math.PI / 2;
    wg.add(tire);
    for (let s = 0; s < 4; s++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.055), pal.oak);
      sp.rotation.x = (s * Math.PI) / 4;
      wg.add(sp);
    }
    wheels.push(wg);
    g.add(wg);
  }
  return { obj: g, wheels };
}

export function buildInhabitantsAndMotion(
  pal: MaterialPalette,
  chimneys: ChimneyEmitter[]
): InhabitantsRig {
  const group = new THREE.Group();
  group.name = 'inhabitants_and_motion';
  const walkers: WalkerEntry[] = [];
  const staticPeople: { obj: THREE.Group; p: PersonDef; armR: THREE.Mesh }[] = [];

  for (const p of FIXTURE.people) {
    const fig = buildPersonFigure(p, pal);
    if (p.path && p.path.length > 1) {
      const segLens: number[] = [];
      let total = 0;
      for (let i = 0; i < p.path.length - 1; i++) {
        const sl = Math.hypot(p.path[i + 1][0] - p.path[i][0], p.path[i + 1][1] - p.path[i][1]);
        segLens.push(sl);
        total += sl;
      }
      walkers.push({
        obj: fig.obj,
        leftLeg: fig.leftLeg,
        rightLeg: fig.rightLeg,
        leftArm: fig.leftArm,
        rightArm: fig.rightArm,
        person: p,
        pathLen: total,
        segLens,
        loop: p.activity === 'play_loop',
      });
    } else if (p.point) {
      fig.obj.position.set(p.point[0], surfaceY(p.point[0], p.point[1]), p.point[1]);
      fig.obj.rotation.y = facingToYaw(p.facing);
      staticPeople.push({ obj: fig.obj, p, armR: fig.rightArm });
    }
    group.add(fig.obj);
  }

  // Strictly 1 fixture vehicle: Miller's handcart V01
  const v = FIXTURE.vehicles[0];
  const cart = buildHandcart(pal);
  const cartSegLens: number[] = [];
  let cartTotal = 0;
  for (let i = 0; i < v.path.length - 1; i++) {
    const sl = Math.hypot(v.path[i + 1][0] - v.path[i][0], v.path[i + 1][1] - v.path[i][1]);
    cartSegLens.push(sl);
    cartTotal += sl;
  }
  group.add(cart.obj);

  // Restrained chimney smoke wisps (strictly from active occupied chimneys)
  const wisps: SmokeWisp[] = [];
  chimneys.forEach((em, ei) => {
    for (let k = 0; k < 3; k++) {
      const mat = pal.smokeBase.clone();
      const s = new THREE.Sprite(mat);
      s.position.copy(em.position);
      group.add(s);
      wisps.push({
        sprite: s,
        emitter: em,
        phase: (ei * 0.37 + k * 0.33) % 1,
        speed: 0.14,
        driftX: 1.8 + (ei % 3) * 0.25,
        driftZ: -1.1 - (ei % 2) * 0.3,
      });
    }
  });

  const update = (elapsed: number) => {
    for (const w of walkers) {
      const speed = w.person.speed ?? 1.2;
      // Offset initial progress so walkers start visibly along Mill Road / Lane / Green
      const d0 = w.person.id === 'P01' ? 14 : w.person.id === 'P07' ? 8 : 6;
      const pos = samplePath(w.person.path!, w.segLens, w.pathLen, d0 + elapsed * speed, w.loop);
      const bob = Math.abs(Math.sin(elapsed * speed * 4.2)) * 0.06;
      w.obj.position.set(pos.x, surfaceY(pos.x, pos.z) + bob, pos.z);
      w.obj.rotation.y = pos.yaw;
      const swing = Math.sin(elapsed * speed * 4.2) * 0.42;
      w.leftLeg.rotation.x = swing;
      w.rightLeg.rotation.x = -swing;
      w.leftArm.rotation.x = -swing * 0.7;
      w.rightArm.rotation.x = swing * 0.7;
    }

    for (const sp of staticPeople) {
      if (sp.p.activity === 'garden') {
        sp.obj.rotation.x = 0.2 + Math.sin(elapsed * 1.4) * 0.08;
      } else if (sp.p.activity === 'work_yard') {
        sp.armR.rotation.x = -0.6 + Math.sin(elapsed * 3.1) * 0.35;
      } else if (sp.p.activity === 'chat') {
        sp.armR.rotation.x = -0.25 + Math.sin(elapsed * 1.8 + (sp.p.id === 'P05' ? 0 : 1.7)) * 0.2;
      }
    }

    const cartDist = 34 + elapsed * v.speed;
    const cPos = samplePath(v.path, cartSegLens, cartTotal, cartDist, false);
    cart.obj.position.set(cPos.x, surfaceY(cPos.x, cPos.z), cPos.z);
    cart.obj.rotation.y = cPos.yaw;
    for (const wh of cart.wheels) wh.rotation.x = cartDist / 0.55;

    for (const w of wisps) {
      if (!w.emitter.active()) {
        w.sprite.visible = false;
        continue;
      }
      w.sprite.visible = true;
      const life = (elapsed * w.speed + w.phase) % 1;
      w.sprite.position.set(
        w.emitter.position.x + w.driftX * life * life * 1.35 + Math.sin(elapsed + w.phase * 9) * 0.14,
        w.emitter.position.y + life * 4.4,
        w.emitter.position.z + w.driftZ * life * 1.1
      );
      const scale = 0.55 + life * 2.15;
      w.sprite.scale.set(scale, scale, 1);
      (w.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(life * Math.PI) * 0.34;
    }
  };
  update(0);

  return {
    group,
    update,
    dispose() {
      for (const w of wisps) (w.sprite.material as THREE.SpriteMaterial).dispose();
    },
  };
}
