import * as THREE from 'three';

export interface DrawItem {
  geo: THREE.BufferGeometry;
  color: THREE.Color;
  matrix: THREE.Matrix4;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
}

export class MeshBag {
  items: DrawItem[] = [];

  add(
    geo: THREE.BufferGeometry,
    color: THREE.Color,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
    emissive?: THREE.Color,
    emissiveIntensity = 0,
  ): void {
    const matrix = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    matrix.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
    this.items.push({ geo, color, matrix, emissive, emissiveIntensity });
  }

  box(
    w: number,
    h: number,
    d: number,
    color: THREE.Color,
    x: number,
    y: number,
    z: number,
    ry = 0,
    emissive?: THREE.Color,
    emissiveIntensity = 0,
  ): void {
    this.add(shared.box, color, x, y, z, 0, ry, 0, w, h, d, emissive, emissiveIntensity);
  }

  cyl(
    rTop: number,
    rBot: number,
    h: number,
    color: THREE.Color,
    x: number,
    y: number,
    z: number,
    rx = 0,
    rz = 0,
  ): void {
    this.add(shared.cyl, color, x, y, z, rx, 0, rz, rTop, h, rBot);
  }
}

const shared = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
};

export function gableRoofGeometry(spanX: number, spanZ: number, rise: number, overhang: number): THREE.BufferGeometry {
  const hx = spanX / 2 + overhang;
  const hz = spanZ / 2 + overhang;
  const extra = (overhang / (spanZ / 2)) * rise;
  const y0 = -extra;
  const positions = new Float32Array([
    -hx, y0, hz, hx, y0, hz, hx, rise, 0,
    -hx, y0, hz, hx, rise, 0, -hx, rise, 0,
    hx, y0, -hz, -hx, y0, -hz, -hx, rise, 0,
    hx, y0, -hz, -hx, rise, 0, hx, rise, 0,
    -hx, y0, hz, -hx, rise, 0, -hx, y0, -hz,
    hx, y0, -hz, hx, rise, 0, hx, y0, hz,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function hipRoofGeometry(spanX: number, spanZ: number, rise: number, overhang: number): THREE.BufferGeometry {
  const hx = spanX / 2 + overhang;
  const hz = spanZ / 2 + overhang;
  const ridge = Math.max(0.4, spanX * 0.28);
  const positions = new Float32Array([
    -hx, 0, hz, hx, 0, hz, ridge, rise, 0,
    -hx, 0, hz, ridge, rise, 0, -ridge, rise, 0,
    hx, 0, -hz, -hx, 0, -hz, -ridge, rise, 0,
    hx, 0, -hz, -ridge, rise, 0, ridge, rise, 0,
    -hx, 0, hz, -ridge, rise, 0, -hx, 0, -hz,
    hx, 0, -hz, ridge, rise, 0, hx, 0, hz,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function sawtoothGeometry(spanX: number, spanZ: number, rise: number, teeth: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const tooth = spanZ / teeth;
  const hx = spanX / 2;
  for (let i = 0; i < teeth; i++) {
    const z0 = -spanZ / 2 + i * tooth;
    const z1 = z0 + tooth;
    positions.push(-hx, 0, z1, hx, 0, z1, hx, rise, z0, -hx, 0, z1, hx, rise, z0, -hx, rise, z0);
    positions.push(-hx, 0, z0, -hx, rise, z0, hx, rise, z0, -hx, 0, z0, hx, rise, z0, hx, 0, z0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function mergeBag(
  bag: MeshBag,
  materialFactory: (item: DrawItem) => THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const buckets = new Map<string, DrawItem[]>();
  for (const item of bag.items) {
    const key = `${item.color.getHexString()}|${item.emissive?.getHexString() ?? 'none'}|${item.emissiveIntensity ?? 0}`;
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
  }
  for (const list of buckets.values()) {
    const geos: THREE.BufferGeometry[] = [];
    for (const item of list) {
      const g = item.geo.index ? item.geo.toNonIndexed() : item.geo.clone();
      g.applyMatrix4(item.matrix);
      geos.push(g);
    }
    const merged = mergeGeometries(geos);
    const mesh = new THREE.Mesh(merged, materialFactory(list[0]!));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const g of geos) g.dispose();
  }
  return group;
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertCount = 0;
  for (const g of geos) {
    const pos = g.getAttribute('position');
    vertCount += pos.count;
  }
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  let offset = 0;
  for (const g of geos) {
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      positions[(offset + i) * 3] = pos.getX(i);
      positions[(offset + i) * 3 + 1] = pos.getY(i);
      positions[(offset + i) * 3 + 2] = pos.getZ(i);
      normals[(offset + i) * 3] = nor.getX(i);
      normals[(offset + i) * 3 + 1] = nor.getY(i);
      normals[(offset + i) * 3 + 2] = nor.getZ(i);
    }
    offset += pos.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

export function lambert(color: THREE.Color, emissive?: THREE.Color, intensity = 0): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    color,
    emissive: emissive ?? new THREE.Color(0x000000),
    emissiveIntensity: intensity,
  });
}
