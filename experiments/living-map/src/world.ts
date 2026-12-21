import * as THREE from 'three';
import type { LabSettings, SceneSpec, ScaleId } from './types';
import { mix, shiftLight, worldPalette } from './palette';
import { MeshBag, lambert, mergeBag } from './primitives';
import { buildBuilding } from './architecture';

export function buildWorld(scene: SceneSpec, settings: LabSettings, scale: ScaleId): THREE.Group {
  const root = new THREE.Group();
  const pal = worldPalette(settings);
  const ground = new MeshBag();
  const size = scene.size;
  ground.box(size, 0.55, size, pal.terrain, 0, -0.22, 0);
  ground.box(size + 1.6, 1.35, size + 1.6, hslGray(pal.terrain), 0, -1.05, 0);

  for (const patch of scene.patches) {
    const color =
      patch.kind === 'water' ? pal.water
      : patch.kind === 'park' || patch.kind === 'field' ? pal.field
      : patch.kind === 'plaza' ? pal.plaza
      : patch.kind === 'apron' ? pal.apron
      : patch.kind === 'parking' ? pal.parking
      : patch.kind === 'yard' ? mix(pal.lot, pal.field, 0.3)
      : pal.lot;
    const y = patch.kind === 'water' ? -0.08 : 0.02;
    ground.box(patch.w, patch.kind === 'water' ? 0.12 : 0.05, patch.d, color, patch.x, y, patch.z);
  }

  for (const road of scene.roads) {
    addRoad(ground, road, pal, settings);
  }

  const groundGroup = mergeBag(ground, (item) => lambert(item.color));
  groundGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    const mat = mesh.material as THREE.MeshLambertMaterial;
    const hex = mat.color.getHexString();
    mesh.userData.road = hex === pal.road.getHexString() || hex === pal.rail.getHexString();
  });
  root.add(groundGroup);

  for (const building of scene.buildings) {
    root.add(buildBuilding(building, settings, scale));
  }

  const vegCount = Math.round(scene.trees.length * settings.vegetation * (scale === 'regional' ? 0.6 : 1));
  for (let i = 0; i < vegCount; i++) {
    const tree = scene.trees[i]!;
    root.add(makeTree(tree.x, tree.z, tree.s, tree.kind, pal.vegetation, pal.timber, scale));
  }

  if (settings.motion && scale !== 'regional') {
    for (const actor of scene.actors) {
      const mesh = makeActor(actor.kind, actor.hue);
      mesh.userData.actor = actor;
      root.add(mesh);
    }
  }

  return root;
}

function addRoad(
  bag: MeshBag,
  road: SceneSpec['roads'][number],
  pal: ReturnType<typeof worldPalette>,
  settings: LabSettings,
): void {
  const dx = road.x1 - road.x0;
  const dz = road.z1 - road.z0;
  const len = Math.hypot(dx, dz);
  const ang = Math.atan2(dx, dz);
  const mx = (road.x0 + road.x1) / 2;
  const mz = (road.z0 + road.z1) / 2;
  const width = road.kind === 'highway' ? 7.2 : road.kind === 'arterial' ? 5.6 : road.kind === 'local' ? 4.2 : road.kind === 'rail' ? 2.4 : 1.6;
  const color = road.kind === 'path' ? pal.path : road.kind === 'rail' ? pal.rail : pal.road;
  bag.box(width, 0.08, len, color, mx, 0.05, mz, ang);
  if (road.kind !== 'path' && road.kind !== 'rail' && settings.edge > 0.2) {
    bag.box(width + 1.15, 0.05, len, pal.roadEdge, mx, 0.035, mz, ang);
  }
  if (road.kind === 'rail') {
    bag.box(0.12, 0.08, len, shiftLight(pal.rail, 0.2), mx + 0.55, 0.1, mz, ang);
    bag.box(0.12, 0.08, len, shiftLight(pal.rail, 0.2), mx - 0.55, 0.1, mz, ang);
  }
  if (road.kind === 'highway' || road.kind === 'arterial' || road.kind === 'local') {
    const dashes = Math.max(2, Math.floor(len / 3.2));
    for (let i = 0; i < dashes; i++) {
      const t = (i + 0.5) / dashes;
      const x = road.x0 + dx * t;
      const z = road.z0 + dz * t;
      bag.box(0.16, 0.03, 1.15, pal.trim, x, 0.1, z, ang);
    }
    if (road.kind !== 'highway' && len > 10) {
      for (const end of [0.08, 0.92]) {
        for (let s = 0; s < 5; s++) {
          const t = end + (s - 2) * 0.018;
          const x = road.x0 + dx * t;
          const z = road.z0 + dz * t;
          bag.box(width * 0.82, 0.03, 0.22, pal.trim, x, 0.11, z, ang);
        }
      }
    }
  }
}

function hslGray(terrain: THREE.Color): THREE.Color {
  return shiftLight(terrain, -0.08);
}

function makeTree(
  x: number,
  z: number,
  s: number,
  kind: 'round' | 'column' | 'orchard',
  veg: THREE.Color,
  timber: THREE.Color,
  scale: ScaleId,
): THREE.Group {
  const g = new THREE.Group();
  const trunkH = kind === 'column' ? 1.7 * s : 0.72 * s;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.16 * s, trunkH, 7), lambert(timber));
  trunk.position.y = trunkH / 2;
  trunk.castShadow = scale !== 'regional';
  g.add(trunk);
  const crownR = kind === 'column' ? 0.78 * s : kind === 'orchard' ? 1.35 * s : 1.62 * s;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(crownR, 10, 8), lambert(veg));
  crown.scale.y = kind === 'column' ? 1.7 : 1.08;
  crown.position.y = trunkH + crownR * 0.72;
  crown.castShadow = scale !== 'regional';
  g.add(crown);
  g.position.set(x, 0, z);
  return g;
}

function makeActor(kind: 'walker' | 'cart' | 'van', hue: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Color().setHSL(hue / 360, 0.45, 0.42);
  if (kind === 'walker') {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.55, 3, 6), lambert(body));
    mesh.position.y = 0.55;
    mesh.castShadow = true;
    g.add(mesh);
  } else {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(kind === 'van' ? 1.8 : 1.3, 0.8, kind === 'van' ? 0.9 : 0.7), lambert(body));
    mesh.position.y = 0.5;
    mesh.castShadow = true;
    g.add(mesh);
  }
  g.userData.kind = kind;
  return g;
}

export function updateActors(root: THREE.Group, t: number): void {
  root.traverse((obj) => {
    const actor = obj.userData.actor as { path: Array<{ x: number; z: number }>; speed: number } | undefined;
    if (!actor || actor.path.length < 2) return;
    const segs: number[] = [];
    let total = 0;
    for (let i = 0; i < actor.path.length - 1; i++) {
      const a = actor.path[i]!;
      const b = actor.path[i + 1]!;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      segs.push(len);
      total += len;
    }
    let dist = ((t * actor.speed) % (total * 2) + total * 2) % (total * 2);
    const reverse = dist > total;
    if (reverse) dist = total * 2 - dist;
    let remain = dist;
    for (let i = 0; i < segs.length; i++) {
      if (remain <= segs[i]! || i === segs.length - 1) {
        const a = actor.path[i]!;
        const b = actor.path[i + 1]!;
        const u = segs[i]! === 0 ? 0 : remain / segs[i]!;
        obj.position.set(a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u);
        obj.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + (reverse ? Math.PI : 0);
        break;
      }
      remain -= segs[i]!;
    }
  });
}
