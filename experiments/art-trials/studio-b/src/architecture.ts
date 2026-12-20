import * as THREE from 'three';
import { BuildingDef, FIXTURE, LifecycleStateId, Rect, mulberry32 } from '../../fixture/fixture';
import { BuildingGeometry, computeBuildingGeometry } from '../../fixture/geometry';
import { MaterialPalette } from './materials';

export interface ChimneyEmitter { position: THREE.Vector3; active: () => boolean; }
export interface BuildingRig {
  group: THREE.Group; hitMeshes: THREE.Object3D[]; waterwheel: THREE.Group | null; chimneys: ChimneyEmitter[];
  setR05State(state: LifecycleStateId): void; select(id: string | null): void; dispose(): void;
}
interface BuildOpts { state: LifecycleStateId; pal: MaterialPalette; groundY: number; withDetails: boolean; }

function tagBuilding(obj: THREE.Object3D, id: string, hits?: THREE.Object3D[]) {
  obj.traverse((c) => { c.userData.buildingId = id; if (hits && (c as THREE.Mesh).isMesh) hits.push(c); });
}
const bx = (w: number, h: number, d: number, m: THREE.Material, cast = true, recv = true) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.castShadow = cast; mesh.receiveShadow = recv; return mesh;
};
function gablePrism(w: number, h: number, depth: number, mat: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2);
  const p = g.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + w / 2) / 5.5; uv[i * 2 + 1] = p.getY(i) / 4.5; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}

function addGableRoof(
  parent: THREE.Group, spanX: number, spanZ: number, eavesY: number, ridgeY: number,
  roofMat: THREE.Material, ridgeMat: THREE.Material, pal: MaterialPalette,
  overX = 0.34, overZ = 0.44, halfHip = false, withTrim = true,
  rafterList?: THREE.Matrix4[], parentMat?: THREE.Matrix4
): void {
  const rise = ridgeY - eavesY, halfZ = spanZ / 2, totZ = halfZ + overZ;
  const ang = Math.atan2(rise, halfZ), slLen = Math.hypot(totZ, (totZ / halfZ) * rise);
  const totX = spanX + overX * 2, drop = (overZ / halfZ) * rise;
  for (const side of [-1, 1]) {
    const slab = bx(totX, 0.2, slLen + 0.08, roofMat, true, true);
    slab.position.set(0, (ridgeY + eavesY - drop) / 2 + 0.08, side * (totZ / 2));
    slab.rotation.x = side * ang;
    const uv = slab.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (totX / 5.2), uv.getY(i) * (slLen / 3.8));
    parent.add(slab);
    if (withTrim) {
      const gutY = eavesY - drop - 0.06, gutZ = side * (totZ - 0.04);
      const gut = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, totX - 0.1, 8, 1, false, 0, Math.PI), pal.copper);
      gut.rotation.z = Math.PI / 2; gut.rotation.x = side > 0 ? Math.PI : 0; gut.position.set(0, gutY, gutZ); parent.add(gut);
      const rc = Math.max(4, Math.floor(totX / 0.95));
      for (let i = 0; i <= rc; i++) {
        const rx = -totX / 2 + 0.25 + (i / rc) * (totX - 0.5);
        const tail = bx(0.1, 0.11, 0.46, pal.oakDark, false, false);
        tail.position.set(rx, eavesY - drop * 0.55 - 0.08, side * (halfZ + overZ * 0.5)); tail.rotation.x = side * ang;
        if (rafterList && parentMat) { tail.updateMatrix(); rafterList.push(parentMat.clone().multiply(tail.matrix)); }
        else parent.add(tail);
      }
      const px = (side > 0 ? 1 : -1) * (spanX / 2 - 0.18), ph = Math.max(0.5, gutY - 0.15);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, ph, 7), pal.copper);
      pipe.position.set(px, 0.15 + ph / 2, side * (halfZ + 0.09)); pipe.castShadow = true; parent.add(pipe);
      const hop = bx(0.18, 0.19, 0.18, pal.copper, false, false); hop.position.set(px, gutY - 0.08, side * (halfZ + 0.11)); parent.add(hop);
    }
  }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, halfHip ? totX * 0.72 : totX + 0.04, 8), ridgeMat);
  ridge.rotation.z = Math.PI / 2; ridge.position.set(0, ridgeY + 0.14, 0); ridge.castShadow = true; parent.add(ridge);
  if (halfHip) {
    for (const end of [-1, 1]) {
      const hip = bx(1.9, 0.18, spanZ * 0.58, roofMat, true, true);
      hip.position.set(end * (totX / 2 - 0.65), ridgeY - rise * 0.25, 0); hip.rotation.z = -end * 0.68; parent.add(hip);
    }
  } else if (withTrim) {
    for (const end of [-1, 1]) for (const side of [-1, 1]) {
      const barge = bx(0.12, 0.26, slLen + 0.12, pal.oakDark, true, false);
      barge.position.set(end * (totX / 2 - 0.07), (ridgeY + eavesY - drop) / 2 + 0.04, side * (totZ / 2));
      barge.rotation.x = side * ang; parent.add(barge);
    }
  }
}

/** Window flush-mounted OUTSIDE solid wall box so glowing lit glass is NEVER occluded! */
function addWindow(
  parent: THREE.Group, x: number, y: number, z: number, rotY: number, w: number, h: number,
  opts: { pal: MaterialPalette; occupied: boolean; weathered: boolean; boarded?: boolean; shutters?: string; shuttersClosed?: boolean; flowerBox?: boolean; round?: boolean; rng?: () => number; }
): void {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const fm = opts.weathered ? opts.pal.windowFrameWeathered : opts.pal.windowFrame;
  const gm = opts.pal.windowGlassFor(opts.occupied && !opts.boarded);
  if (opts.round) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.48, 0.07, 8, 18), fm); ring.position.z = 0.05; g.add(ring);
    const pane = new THREE.Mesh(new THREE.CircleGeometry(w * 0.46, 18), gm); pane.position.z = 0.032; g.add(pane);
    const m1 = bx(w * 0.9, 0.045, 0.05, fm, false, false); m1.position.z = 0.06;
    const m2 = bx(0.045, w * 0.9, 0.05, fm, false, false); m2.position.z = 0.06;
    g.add(m1, m2); parent.add(g); return;
  }
  const sill = bx(w + 0.24, 0.13, 0.24, opts.pal.stoneSill, false, true); sill.position.set(0, -h / 2 - 0.05, 0.11); g.add(sill);
  const lintel = bx(w + 0.22, 0.13, 0.16, opts.pal.oakDark, false, true); lintel.position.set(0, h / 2 + 0.06, 0.07); g.add(lintel);
  // Glass pane clearly proud of wall plane (z = +0.025) so emissive night glow shines crisply!
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), gm); pane.position.z = 0.025; g.add(pane);
  const ft = 0.072;
  const bars: [number, number, number, number, number, number][] = [
    [w, ft, 0.1, 0, h / 2 - ft / 2, 0.05], [w, ft, 0.1, 0, -h / 2 + ft / 2, 0.05],
    [ft, h, 0.1, -w / 2 + ft / 2, 0, 0.05], [ft, h, 0.1, w / 2 - ft / 2, 0, 0.05],
    [0.042, h - ft, 0.06, 0, 0, 0.048], [w - ft, 0.04, 0.06, 0, h * 0.1, 0.048],
  ];
  for (const [bw, bh, bd, px, py, pz] of bars) {
    const b = bx(bw, bh, bd, fm, false, false); b.position.set(px, py, pz); g.add(b);
  }
  if (opts.shutters) {
    const sm = opts.pal.paintFor(opts.shutters, 0.8), sw = w * 0.46;
    for (const side of [-1, 1]) {
      const sh = bx(sw, h - 0.04, 0.05, sm, true, true);
      sh.position.set(opts.shuttersClosed ? side * sw * 0.51 : side * (w / 2 + sw * 0.52), 0, opts.shuttersClosed ? 0.09 : 0.07);
      if (opts.shuttersClosed && opts.weathered) sh.rotation.z = side * 0.07;
      g.add(sh);
    }
  }
  if (opts.boarded) {
    const tilt = opts.rng ? (opts.rng() - 0.5) * 0.14 : 0.08;
    for (let i = 0; i < 2; i++) {
      const p = bx(w + 0.34, 0.17, 0.055, opts.pal.boardedWood, true, false);
      p.position.set(0, (i === 0 ? 0.2 : -0.2) * h, 0.12 + i * 0.03);
      p.rotation.z = (i === 0 ? 0.24 : -0.22) + tilt; g.add(p);
    }
  }
  if (opts.flowerBox && !opts.boarded) {
    const fb = bx(w + 0.06, 0.2, 0.22, opts.pal.oakDark, true, true); fb.position.set(0, -h / 2 - 0.01, 0.21); g.add(fb);
    const fol = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.14, 0.18), opts.pal.paintFor('#4f723c', 0.92));
    fol.position.set(0, -h / 2 + 0.11, 0.21); g.add(fol);
    for (let i = -2; i <= 2; i++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), opts.pal.paintFor(i % 2 === 0 ? '#cf5244' : '#e8ad9e', 0.85));
      fl.position.set(i * w * 0.18, -h / 2 + 0.17, 0.25); g.add(fl);
    }
  }
  parent.add(g);
}

function addDoor(parent: THREE.Group, x: number, y: number, z: number, rotY: number, colorHex: string, pal: MaterialPalette, opts: { withHood?: boolean; withNotice?: boolean; w?: number; h?: number } = {}) {
  const dw = opts.w ?? 1.04, dh = opts.h ?? 2.12, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const step = bx(dw + 0.52, 0.16, 0.56, pal.stoneSill, false, true); step.position.set(0, 0.08, 0.26); g.add(step);
  const jL = bx(0.12, dh + 0.1, 0.18, pal.windowFrame, false, true); jL.position.set(-dw / 2 - 0.05, dh / 2, 0.05);
  const jR = bx(0.12, dh + 0.1, 0.18, pal.windowFrame, false, true); jR.position.set(dw / 2 + 0.05, dh / 2, 0.05);
  const jT = bx(dw + 0.34, 0.16, 0.22, pal.windowFrame, false, true); jT.position.set(0, dh + 0.08, 0.07);
  const dm = pal.paintFor(colorHex, 0.52), slab = bx(dw, dh, 0.08, dm, false, true); slab.position.set(0, dh / 2, 0.01);
  g.add(jL, jR, jT, slab);
  for (const py of [0.58, 1.48]) { const pan = bx(dw * 0.62, 0.54, 0.03, dm, false, true); pan.position.set(0, py, 0.055); g.add(pan); }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), pal.brass); knob.position.set(dw * 0.32, 0.98, 0.08); g.add(knob);
  if (opts.withHood) {
    const hood = bx(dw + 0.68, 0.08, 0.68, pal.oakDark); hood.position.set(0, dh + 0.33, 0.31); hood.rotation.x = 0.28; g.add(hood);
    for (const side of [-1, 1]) {
      const br = bx(0.08, 0.42, 0.08, pal.oakDark, true, false); br.position.set(side * (dw / 2 + 0.12), dh + 0.06, 0.24); br.rotation.x = 0.72; g.add(br);
    }
  }
  if (opts.withNotice) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.58), pal.noticePaper); n.position.set(0, 1.38, 0.082); n.rotation.z = -0.04; g.add(n);
  }
  parent.add(g);
}

function addChimney(parent: THREE.Group, x: number, topY: number, z: number, ext: number, baseY: number, mat: THREE.Material, pal: MaterialPalette, pots = 2): THREE.Vector3 {
  const h = Math.max(2.0, topY - baseY + ext);
  const stack = bx(0.88, h, 1.18, mat); stack.position.set(x, baseY + h / 2, z);
  const cy = baseY + h, c1 = bx(1.04, 0.18, 1.34, mat); c1.position.set(x, cy + 0.08, z);
  const cap = bx(1.12, 0.14, 1.42, pal.stoneSill); cap.position.set(x, cy + 0.22, z);
  parent.add(stack, c1, cap);
  for (let i = 0; i < pots; i++) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.48, 8), pal.terracotta);
    pot.position.set(x, cy + 0.52, pots === 1 ? z : z + (i === 0 ? -0.26 : 0.26)); pot.castShadow = true; parent.add(pot);
  }
  return new THREE.Vector3(x, cy + 0.78, z);
}

/** Sculpted limestone-and-brass sundial mounted prominently on sunlit cream south plaster of R05. */
function addSundial(parent: THREE.Group, x: number, y: number, z: number, pal: MaterialPalette): void {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const plaque = bx(0.86, 0.86, 0.09, pal.sundial); g.add(plaque);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 8, 22), pal.brass); bezel.position.z = 0.05; g.add(bezel);
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, 0.28); s.lineTo(0.28, 0.02); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.032, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2); geo.translate(0.016, -0.02, 0.05);
  const gn = new THREE.Mesh(geo, pal.brass); gn.castShadow = true; g.add(gn);
  parent.add(g);
}

function buildWaterwheel(pal: MaterialPalette): THREE.Group {
  const ww = FIXTURE.families.mill.waterwheel!, r = ww.diameter / 2, w = ww.width;
  const wheel = new THREE.Group(); wheel.position.set(ww.center[0], ww.center[1], ww.center[2]);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.0, 12), pal.iron);
  axle.rotation.z = Math.PI / 2; axle.position.x = -0.7; axle.castShadow = true; wheel.add(axle);
  for (const side of [-1, 1]) {
    const rx = side * (w / 2 - 0.08);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 8, 26), pal.oakDark); rim.rotation.y = Math.PI / 2; rim.position.x = rx; rim.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(r + 0.08, 0.04, 6, 26), pal.iron); band.rotation.y = Math.PI / 2; band.position.x = rx;
    wheel.add(rim, band);
    for (let s = 0; s < 8; s++) {
      const sp = bx(0.11, r * 2, 0.16, pal.oak); sp.position.x = rx; sp.rotation.x = (s / 8) * Math.PI * 2; wheel.add(sp);
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const pd = bx(w - 0.08, 0.09, 0.56, pal.oakDark); pd.position.set(0, Math.sin(a) * (r - 0.05), Math.cos(a) * (r - 0.05));
    pd.rotation.x = -a + 0.35; wheel.add(pd);
  }
  return wheel;
}

function buildCoreBuilding(b: BuildingDef, geom: BuildingGeometry, opts: BuildOpts, chimneys: ChimneyEmitter[], isR05Active: () => boolean): THREE.Group {
  const { pal, state, groundY, withDetails } = opts;
  const st = FIXTURE.lifecycleStates[state], fam = FIXTURE.families[b.family], rng = mulberry32(b.seed);
  const weathered = st.condition < 0.55 || (b.conditionOverride !== undefined && b.conditionOverride < 0.65);
  const occupied = st.occupied;
  const isSlate = b.family === 'townhouse' || b.family === 'workshop' || b.family === 'mill' || b.family === 'shopfront';
  const w = geom.frontEdge === 'south' || geom.frontEdge === 'north' ? geom.footprint.maxX - geom.footprint.minX : geom.footprint.maxZ - geom.footprint.minZ;
  const d = geom.frontEdge === 'south' || geom.frontEdge === 'north' ? geom.footprint.maxZ - geom.footprint.minZ : geom.footprint.maxX - geom.footprint.minX;

  const g = new THREE.Group(); g.position.set(geom.center[0], groundY, geom.center[1]); g.rotation.y = geom.facingAngle + (rng() - 0.5) * 0.01;
  const wallMat = b.family === 'mill' ? pal.stoneMill : b.family === 'workshop' ? pal.oakWorkshop : pal.plasterFor(b.wallTone, weathered);
  const roofMat = pal.roofFor(b.roofTone, weathered, isSlate), ridgeMat = isSlate ? pal.roofRidgeSlate : pal.roofRidgeClay;
  const eavesY = fam.eavesHeight, ridgeY = fam.ridgeHeight, plinthH = b.family === 'mill' ? 1.1 : 0.62, downExt = b.family === 'mill' ? 4.3 : 0.35;

  const plinth = bx(w + 0.16, plinthH + downExt, d + 0.16, b.family === 'mill' ? pal.stoneMill : pal.stoneFoundation);
  plinth.position.y = (plinthH - downExt) / 2; g.add(plinth);
  const body = bx(w, eavesY - plinthH + 0.1, d, wallMat); body.position.y = plinthH + (eavesY - plinthH) / 2 - 0.04;
  const uv = body.geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 5.5), uv.getY(i) * (eavesY / 4.2));
  g.add(body);

  if (withDetails && (b.family === 'mill' || b.family === 'townhouse' || b.family === 'shopfront')) {
    const qS = 0.66, cs = Math.floor(eavesY / qS);
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) for (let i = 0; i < cs; i++) {
      const lx = i % 2 === 0;
      const q = bx(lx ? 0.42 : 0.26, qS - 0.06, lx ? 0.26 : 0.42, pal.stoneSill, false, true);
      q.position.set(cx * (w / 2 - 0.06), i * qS + qS * 0.5, cz * (d / 2 - 0.06)); g.add(q);
    }
  }
  if (withDetails && (b.family === 'workshop' || b.family === 'longhouse')) {
    const belt = bx(w + 0.12, 0.18, d + 0.12, pal.oakDark); belt.position.y = 3.05; g.add(belt);
    for (const sx of [-1, 0, 1]) {
      const p1 = bx(0.18, eavesY, 0.16, pal.oakDark); p1.position.set(sx * w * 0.48, eavesY / 2, d / 2 + 0.02);
      const p2 = p1.clone(); p2.position.z = -d / 2 - 0.02; g.add(p1, p2);
    }
  } else if (withDetails && b.family === 'townhouse') {
    const band = bx(w + 0.16, 0.2, d + 0.16, pal.stoneSill); band.position.y = 3.1; g.add(band);
  }

  const perp = fam.ridgeOrientation === 'perpendicular', rg = new THREE.Group(); if (perp) rg.rotation.y = Math.PI / 2;
  const rX = perp ? d : w, rZ = perp ? w : d;
  const g1 = gablePrism(rZ, ridgeY - eavesY + 0.1, 0.22, wallMat); g1.position.set(rX / 2 - 0.11, eavesY - 0.02, 0); g1.rotation.y = Math.PI / 2;
  const g2 = g1.clone(); g2.position.x = -rX / 2 + 0.11; rg.add(g1, g2);
  addGableRoof(rg, rX, rZ, eavesY, ridgeY, roofMat, ridgeMat, pal, 0.34, 0.44, b.family === 'longhouse', withDetails);
  g.add(rg);

  const doorX = fam.doorOffset, isR05 = b.id === 'R05', boarded = state === 'vacant';
  if (b.family === 'shopfront') addDoor(g, doorX, 0, d / 2, 0, b.doorColor, pal, { w: 1.12, h: 2.24 });
  else if (b.family === 'workshop') addDoor(g, doorX, 0, d / 2, 0, b.doorColor, pal, { w: 2.1, h: 2.65 });
  else if (b.family === 'mill') addDoor(g, doorX, 0, d / 2, 0, b.doorColor, pal, { w: 1.4, h: 2.4 });
  else addDoor(g, doorX, 0, d / 2, 0, b.doorColor, pal, { withHood: !(isR05 && (state === 'expanded' || state === 'vacant')), withNotice: boarded });

  if (withDetails) {
    const wo = { pal, occupied, weathered, boarded, shutters: b.id === 'R07' ? '#46644c' : undefined, shuttersClosed: boarded, flowerBox: b.id === 'R11', rng };
    if (b.family === 'cottage') {
      addWindow(g, -w * 0.28, 1.72, d / 2, 0, 1.24, 1.18, wo); addWindow(g, w * 0.28, 1.72, d / 2, 0, 1.24, 1.18, wo);
      if (isR05) {
        addDoor(g, -0.5, 0, -d / 2, Math.PI, b.doorColor, pal, { withHood: true, withNotice: boarded, w: 0.96, h: 2.04 });
        addWindow(g, w * 0.26, 1.72, -d / 2, Math.PI, 1.24, 1.18, wo); addWindow(g, -w * 0.3, 1.72, -d / 2, Math.PI, 1.16, 1.18, wo);
      } else {
        addWindow(g, -w * 0.26, 1.72, -d / 2, Math.PI, 1.2, 1.15, wo); addWindow(g, w * 0.26, 1.72, -d / 2, Math.PI, 1.2, 1.15, wo);
      }
      addWindow(g, w / 2, 4.45, 0, Math.PI / 2, 1.05, 1.08, { ...wo, boarded: false });
      addWindow(g, -w / 2, 4.45, 0, -Math.PI / 2, 1.05, 1.08, { ...wo, boarded: false });
      addWindow(g, -w / 2, 1.72, 0, -Math.PI / 2, 1.12, 1.12, wo); addWindow(g, w / 2, 1.72, 0, Math.PI / 2, 1.12, 1.12, wo);
    } else if (b.family === 'townhouse') {
      addWindow(g, 1.35, 1.85, d / 2, 0, 1.28, 1.56, wo);
      for (const sx of [-1.5, 1.5]) {
        addWindow(g, sx, 4.55, d / 2, 0, 1.18, 1.48, wo);
        addWindow(g, sx, 4.55, -d / 2, Math.PI, 1.18, 1.48, wo); addWindow(g, sx, 1.85, -d / 2, Math.PI, 1.18, 1.48, wo);
      }
      if (b.id === 'R02') addWindow(g, 0, 7.65, d / 2, 0, 1.22, 1.22, { ...wo, round: true });
      for (const sz of [-2.4, 2.4]) {
        addWindow(g, w / 2, 4.55, sz, Math.PI / 2, 1.06, 1.32, wo); addWindow(g, -w / 2, 4.55, sz, -Math.PI / 2, 1.06, 1.32, wo);
      }
    } else if (b.family === 'longhouse') {
      for (const sx of [-4.6, 1.6, 4.6]) {
        addWindow(g, sx, 1.65, d / 2, 0, 1.18, 1.12, wo); addWindow(g, sx, 1.65, -d / 2, Math.PI, 1.18, 1.12, wo);
      }
      addWindow(g, w / 2, 4.1, 0, Math.PI / 2, 1.02, 1.02, wo); addWindow(g, -w / 2, 4.1, 0, -Math.PI / 2, 1.02, 1.02, wo);
    } else if (b.family === 'shopfront') {
      const bay = bx(4.9, 2.65, 0.34, pal.paintFor(b.doorColor, 0.58)); bay.position.set(1.5, 1.48, d / 2 + 0.14); g.add(bay);
      const dg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.75), pal.windowGlassFor(true)); dg.position.set(1.5, 1.66, d / 2 + 0.33); g.add(dg);
      for (const mx of [-0.65, 0.65]) { const ml = bx(0.08, 1.85, 0.08, pal.windowFrame, false, false); ml.position.set(1.5 + mx, 1.66, d / 2 + 0.35); g.add(ml); }
      const awn = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, 2.05), pal.awning); awn.position.set(1.35, 3.05, d / 2 + 1.02); awn.rotation.x = 0.36; awn.castShadow = true; g.add(awn);
      const arm = bx(0.1, 0.1, 1.4, pal.iron, true, false); arm.position.set(-w / 2 - 0.65, 4.05, d / 2 - 0.25);
      const sb = bx(1.26, 0.66, 0.09, pal.shopSign); sb.position.set(-w / 2 - 0.72, 3.62, d / 2 - 0.25); g.add(arm, sb);
      for (const [cx, cz] of [[-1.6, d / 2 + 0.45], [-0.9, d / 2 + 0.45]]) {
        const cr = bx(0.56, 0.42, 0.42, pal.oak); cr.position.set(cx, 0.21, cz); g.add(cr);
        const vg = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 5), pal.paintFor(cx < -1.2 ? '#c26b32' : '#5f8042', 0.9));
        vg.position.set(cx, 0.42, cz); vg.scale.set(1.2, 0.65, 0.95); g.add(vg);
      }
      for (const sx of [-2.8, 0.2, 2.8]) {
        addWindow(g, sx, 4.7, d / 2, 0, 1.18, 1.42, wo); addWindow(g, sx, 4.7, -d / 2, Math.PI, 1.18, 1.42, wo);
      }
      addWindow(g, -w / 2, 4.7, -1.8, -Math.PI / 2, 1.1, 1.38, wo); addWindow(g, -w / 2, 4.7, 2.2, -Math.PI / 2, 1.1, 1.38, wo);
    } else if (b.family === 'workshop') {
      const lant = bx(5.6, 1.15, 2.1, pal.oakDark); lant.position.set(0.4, ridgeY + 0.15, 0); g.add(lant);
      for (const side of [-1, 1]) {
        const lg = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.65), pal.windowGlassFor(true));
        lg.position.set(0.4, ridgeY + 0.2, side * 1.07); if (side < 0) lg.rotation.y = Math.PI; g.add(lg);
      }
      const lCap = bx(6.05, 0.16, 2.55, roofMat); lCap.position.set(0.4, ridgeY + 0.78, 0); g.add(lCap);
      for (const sx of [1.2, 3.8]) addWindow(g, sx, 2.3, d / 2, 0, 1.85, 1.65, wo);
      addWindow(g, -w / 2, 2.3, 0, -Math.PI / 2, 1.6, 1.5, wo); addWindow(g, w / 2, 2.3, 0, Math.PI / 2, 1.6, 1.5, wo);
      for (let t = 0; t < 3; t++) for (let p = 0; p < 3; p++) {
        const pl = bx(2.6, 0.12, 0.24, pal.oak); pl.position.set(2.4, 0.1 + t * 0.16, d / 2 + 1.45 + p * 0.3); g.add(pl);
      }
    } else if (b.family === 'mill') {
      for (const wy of [2.1, 4.9, 7.6]) {
        for (const sx of [-2.8, 2.4]) {
          addWindow(g, sx, wy, d / 2, 0, 1.15, 1.38, wo); addWindow(g, sx, wy, -d / 2, Math.PI, 1.15, 1.38, wo);
        }
        addWindow(g, w / 2, wy, -2.5, Math.PI / 2, 1.05, 1.25, wo); addWindow(g, -w / 2, wy, 0, -Math.PI / 2, 1.05, 1.25, wo);
      }
      const ld = bx(1.45, 2.15, 0.14, pal.oakDark); ld.position.set(0, 7.55, d / 2 + 0.06);
      const ho = bx(0.24, 0.24, 2.35, pal.oakDark); ho.position.set(0, 10.65, d / 2 + 1.15);
      const py = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 12), pal.iron); py.rotation.z = Math.PI / 2; py.position.set(0, 10.22, d / 2 + 2.1);
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 5.2, 6), pal.oak); rp.position.set(0, 7.6, d / 2 + 2.1);
      g.add(ld, ho, py, rp);
      for (const sx of [-4.1, 4.1]) { const tie = bx(0.14, 0.65, 0.08, pal.iron, false, false); tie.position.set(sx, 6.2, d / 2 + 0.05); g.add(tie); }
    }

    if (b.family === 'cottage' || b.family === 'longhouse' || b.family === 'townhouse') {
      const localTop = addChimney(g, -w / 2 + 0.58, ridgeY, 0.1, 1.35, eavesY - 0.6, pal.brick, pal, b.family === 'cottage' ? 2 : 1);
      g.updateMatrixWorld(true);
      chimneys.push({ position: localTop.clone().applyMatrix4(g.matrixWorld), active: isR05 ? () => occupied && isR05Active() : () => occupied });
    }

    if (b.id === 'R01') {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 6, 14, Math.PI), pal.oakDark); arch.position.set(doorX, 2.2, d / 2 + 0.42); g.add(arch);
      for (let i = 0; i < 8; i++) {
        const a = (i / 7) * Math.PI;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6), pal.paintFor('#4b703d', 0.92));
        leaf.position.set(doorX + Math.cos(a) * 0.95, 2.2 + Math.sin(a) * 0.95, d / 2 + 0.45); g.add(leaf);
        if (i % 2 === 0) {
          const bl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), pal.paintFor('#cc505a', 0.8));
          bl.position.set(doorX + Math.cos(a) * 1.0, 2.2 + Math.sin(a) * 1.04, d / 2 + 0.56); g.add(bl);
        }
      }
    } else if (b.id === 'R03') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.35, 6), pal.iron); pole.position.set(2.2, ridgeY + 0.78, 0);
      const arr = bx(1.15, 0.06, 0.04, pal.iron, false, false); arr.position.set(2.2, ridgeY + 1.36, 0);
      const fin = bx(0.24, 0.24, 0.04, pal.brass, false, false); fin.position.set(1.7, ridgeY + 1.36, 0);
      g.add(pole, arr, fin);
    } else if (b.id === 'R04') {
      for (const [hx, hz] of [[-5.2, -5.6], [-4.1, -6.1]]) {
        const stand = bx(0.56, 0.35, 0.56, pal.oakDark); stand.position.set(hx, 0.18, hz);
        const hb = bx(0.62, 0.68, 0.62, pal.picketWhite); hb.position.set(hx, 0.68, hz);
        const rf = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.28, 4), pal.lead); rf.rotation.y = Math.PI / 4; rf.position.set(hx, 1.15, hz);
        g.add(stand, hb, rf);
      }
    } else if (b.id === 'R08') {
      const ln = bx(1.1, 0.08, 4.2, roofMat); ln.position.set(-w / 2 - 0.52, 2.15, 0); ln.rotation.z = 0.28; g.add(ln);
      for (let i = 0; i < 6; i++) {
        const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.85, 6), pal.oak);
        lg.rotation.z = Math.PI / 2; lg.position.set(-w / 2 - 0.45, 0.2 + (i % 3) * 0.24, -1.2 + Math.floor(i / 3) * 1.4); g.add(lg);
      }
    } else if (b.id === 'R09') {
      const sl = bx(3.4, 0.14, 0.9, pal.stoneSill); sl.position.set(0, 3.62, d / 2 + 0.42);
      const rl = bx(3.4, 0.06, 0.06, pal.iron, false, false); rl.position.set(0, 4.46, d / 2 + 0.84); g.add(sl, rl);
      for (let i = -5; i <= 5; i++) { const br = bx(0.04, 0.84, 0.04, pal.iron, false, false); br.position.set(i * 0.31, 4.04, d / 2 + 0.84); g.add(br); }
    } else if (b.id === 'R10') {
      const pt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.3, 8), pal.oakDark); pt.position.set(5.4, 1.65, -2.5);
      const dh = bx(0.95, 0.92, 0.95, pal.picketWhite); dh.position.set(5.4, 3.72, -2.5);
      const cp = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.72, 4), pal.roofRidgeSlate); cp.rotation.y = Math.PI / 4; cp.position.set(5.4, 4.5, -2.5);
      g.add(pt, dh, cp);
    }
  }
  return g;
}

function buildAdditions(b: BuildingDef, geom: BuildingGeometry, state: LifecycleStateId, pal: MaterialPalette, groundY: number): THREE.Group {
  const g = new THREE.Group(), adds = geom.additionsForState(state);
  const weathered = state === 'vacant', occupied = FIXTURE.lifecycleStates[state].occupied;
  const isSlate = b.family === 'townhouse' || b.family === 'workshop';
  const wallMat = pal.plasterFor(b.wallTone, weathered), roofMat = pal.roofFor(b.roofTone, weathered, isSlate);
  const ridgeMat = isSlate ? pal.roofRidgeSlate : pal.roofRidgeClay;
  const sz = (r: Rect) => ({ w: r.maxX - r.minX, d: r.maxZ - r.minZ, cx: (r.minX + r.maxX) / 2, cz: (r.minZ + r.maxZ) / 2 });

  if (adds.side_extension) {
    const s = sz(adds.side_extension), ext = new THREE.Group(); ext.position.set(s.cx, groundY, s.cz);
    const pl = bx(s.w + 0.1, 0.56, s.d + 0.1, pal.stoneFoundation); pl.position.y = 0.28;
    const bd = bx(s.w, 2.55, s.d, wallMat); bd.position.y = 1.81;
    const rf = bx(s.w + 0.42, 0.18, s.d + 0.65, roofMat); rf.position.set(0.14, 3.35, 0); rf.rotation.z = -0.3;
    const fl = bx(0.14, 0.22, s.d + 0.12, pal.lead, false, false); fl.position.set(-s.w / 2 + 0.04, 3.92, 0);
    const dn = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 2.75, 7), pal.copper); dn.position.set(s.w / 2 + 0.06, 1.38, s.d / 2 - 0.14);
    ext.add(pl, bd, rf, fl, dn);
    addWindow(ext, 0.1, 1.62, s.d / 2, 0, 1.15, 1.06, { pal, occupied, weathered, boarded: state === 'vacant' });
    addWindow(ext, s.w / 2, 1.62, 0, Math.PI / 2, 1.15, 1.06, { pal, occupied, weathered, boarded: state === 'vacant' });
    g.add(ext);
  }
  if (adds.porch) {
    const s = sz(adds.porch), p = new THREE.Group(); p.position.set(s.cx, groundY, s.cz);
    if (geom.frontEdge === 'north') p.rotation.y = Math.PI;
    else if (geom.frontEdge === 'east') p.rotation.y = Math.PI / 2;
    else if (geom.frontEdge === 'west') p.rotation.y = -Math.PI / 2;
    const pw = geom.frontEdge === 'south' || geom.frontEdge === 'north' ? s.w : s.d;
    const pd = geom.frontEdge === 'south' || geom.frontEdge === 'north' ? s.d : s.w;
    const dk = bx(pw + 0.16, 0.22, pd + 0.16, pal.stoneSill); dk.position.y = 0.11; p.add(dk);
    for (const side of [-1, 1]) {
      const dw = bx(0.24, 0.92, pd - 0.12, pal.brick); dw.position.set(side * (pw / 2 - 0.14), 0.62, 0);
      const po = bx(0.16, 1.48, 0.16, pal.oakDark); po.position.set(side * (pw / 2 - 0.14), 1.82, pd / 2 - 0.14); p.add(dw, po);
    }
    const rg = new THREE.Group(); rg.rotation.y = Math.PI / 2; addGableRoof(rg, pd, pw, 2.52, 3.55, roofMat, ridgeMat, pal, 0.22, 0.34, false, false); p.add(rg);
    const lt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.18), occupied ? pal.lampGlass : pal.iron); lt.position.set(0, 2.48, pd / 2 - 0.25); p.add(lt);
    g.add(p);
  }
  if (adds.dormer) {
    const s = sz(adds.dormer), dm = new THREE.Group(); dm.position.set(s.cx, groundY + 4.95, s.cz);
    if (geom.frontEdge === 'north') dm.rotation.y = Math.PI;
    else if (geom.frontEdge === 'east') dm.rotation.y = Math.PI / 2;
    else if (geom.frontEdge === 'west') dm.rotation.y = -Math.PI / 2;
    const ch = bx(2.05, 1.55, 1.95, pal.lead); ch.position.y = 0.72; dm.add(ch);
    const rg = new THREE.Group(); rg.rotation.y = Math.PI / 2; addGableRoof(rg, 1.95, 2.05, 1.5, 2.28, roofMat, ridgeMat, pal, 0.22, 0.22, false, false); dm.add(rg);
    addWindow(dm, 0, 0.85, 0.98, 0, 1.15, 0.98, { pal, occupied, weathered, boarded: false }); g.add(dm);
  }
  if (adds.garden_shed) {
    const s = sz(adds.garden_shed), sh = new THREE.Group(); sh.position.set(s.cx, groundY, s.cz);
    const bs = bx(s.w + 0.12, 0.18, s.d + 0.12, pal.stoneFoundation); bs.position.y = 0.09;
    const bd = bx(s.w, 2.05, s.d, pal.clapboard); bd.position.y = 1.2; sh.add(bs, bd);
    const ga = gablePrism(s.d, 0.82, 0.16, pal.clapboard); ga.position.set(s.w / 2 - 0.08, 2.23, 0); ga.rotation.y = Math.PI / 2;
    const ga2 = ga.clone(); ga2.position.x = -s.w / 2 + 0.08; sh.add(ga, ga2);
    addGableRoof(sh, s.w, s.d, 2.23, 3.05, pal.roofFor('#5c6362', weathered, true), pal.roofRidgeSlate, pal, 0.2, 0.26, false, false);
    addDoor(sh, 0, 0, -s.d / 2, Math.PI, b.id === 'R05' ? '#2d608e' : '#586958', pal, { w: 0.82, h: 1.82 });
    const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.78, 10), pal.oakDark); bt.position.set(s.w / 2 + 0.34, 0.39, 0.45); bt.castShadow = true; sh.add(bt);
    g.add(sh);
  }
  return g;
}

function buildSelectionMarker(geom: BuildingGeometry, groundY: number): THREE.Group {
  const g = new THREE.Group(), fp = geom.footprint, pad = 0.85, len = 2.0, th = 0.26;
  const mat = new THREE.MeshBasicMaterial({ color: 0xf0ca6e, transparent: true, opacity: 0.98, depthTest: false });
  for (const [cx, cz, sx, sz] of [
    [fp.minX - pad, fp.minZ - pad, 1, 1], [fp.maxX + pad, fp.minZ - pad, -1, 1],
    [fp.minX - pad, fp.maxZ + pad, 1, -1], [fp.maxX + pad, fp.maxZ + pad, -1, -1],
  ]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, th), mat); a.position.set(cx + sx * (len / 2 - th / 2), groundY + 0.26, cz); a.renderOrder = 20;
    const b = new THREE.Mesh(new THREE.BoxGeometry(th, 0.18, len), mat); b.position.set(cx, groundY + 0.26, cz + sz * (len / 2 - th / 2)); b.renderOrder = 20;
    g.add(a, b);
  }
  const wash = new THREE.Mesh(
    new THREE.PlaneGeometry(fp.maxX - fp.minX + pad * 2, fp.maxZ - fp.minZ + pad * 2),
    new THREE.MeshBasicMaterial({ color: 0xf0ca6e, transparent: true, opacity: 0.14, depthWrite: false })
  );
  wash.rotation.x = -Math.PI / 2; wash.position.set(geom.center[0], groundY + 0.16, geom.center[1]); wash.renderOrder = 19; g.add(wash);
  return g;
}

export function buildAllBuildings(pal: MaterialPalette, initialR05State: LifecycleStateId, withDetails = true): BuildingRig {
  const group = new THREE.Group(), hitMeshes: THREE.Object3D[] = [], chimneys: ChimneyEmitter[] = [];
  const geoms = new Map<string, BuildingGeometry>(), r05Groups = new Map<LifecycleStateId, THREE.Group>();
  let curState = initialR05State, selMarker: THREE.Group | null = null, waterwheel: THREE.Group | null = null;
  const groundY = FIXTURE.terrain.valleyElevation;

  for (const b of FIXTURE.buildings) {
    const geom = computeBuildingGeometry(b); geoms.set(b.id, geom);
    if (b.id === 'R05') {
      for (const stId of ['new', 'established', 'expanded', 'vacant'] as LifecycleStateId[]) {
        const sg = new THREE.Group(); sg.name = `R05_${stId}`;
        sg.add(buildCoreBuilding(b, geom, { state: stId, pal, groundY, withDetails }, chimneys, () => curState === stId));
        sg.add(buildAdditions(b, geom, stId, pal, groundY));
        // Mounted clearly on wide-open sunlit cream south plaster between left window (27.78) and rear door (29.48)!
        addSundial(sg, geom.center[0] - 0.92, groundY + 2.25, geom.footprint.maxZ + 0.05, pal);
        tagBuilding(sg, b.id, hitMeshes); sg.visible = stId === initialR05State;
        r05Groups.set(stId, sg); group.add(sg);
      }
      continue;
    }
    const bg = new THREE.Group(); bg.name = b.id;
    bg.add(buildCoreBuilding(b, geom, { state: b.state, pal, groundY, withDetails }, chimneys, () => true));
    bg.add(buildAdditions(b, geom, b.state, pal, groundY));
    if (b.id === 'M01' && withDetails) {
      waterwheel = buildWaterwheel(pal);
      const flume = bx(1.45, 0.45, 7.6, pal.oakDark); flume.position.set(115.2, 4.95, 28.4);
      bg.add(flume, waterwheel);
    }
    tagBuilding(bg, b.id, hitMeshes); group.add(bg);
  }
  return {
    group, hitMeshes, waterwheel, chimneys,
    setR05State(s) { curState = s; for (const [k, sg] of r05Groups) sg.visible = k === s; },
    select(id) {
      if (selMarker) {
        group.remove(selMarker);
        selMarker.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); } });
        selMarker = null;
      }
      if (id && geoms.has(id)) { selMarker = buildSelectionMarker(geoms.get(id)!, groundY); group.add(selMarker); }
    },
    dispose() { group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); },
  };
}
