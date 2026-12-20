import * as THREE from 'three';
import { BuildingDef, FIXTURE, LifecycleStateId, Rect, mulberry32 } from '../../fixture/fixture';
import { BuildingGeometry } from '../../fixture/geometry';
import { StudioTextures, pbrRepeat } from './textures';

export interface BuildingEntry {
  id: string;
  def: BuildingDef;
  geom: BuildingGeometry;
  group: THREE.Group;
  hitBox: THREE.Mesh;
  emissiveMats: THREE.MeshStandardMaterial[];
  lanternMeshes: THREE.Mesh[];
  smokePuffs: THREE.Mesh[];
  state: LifecycleStateId;
  litAtNight: boolean;
}

export interface BuildingsRig {
  group: THREE.Group;
  entries: BuildingEntry[];
  waterwheel: THREE.Group | null;
  selectionRing: THREE.Group;
  rebuildR05: (state: LifecycleStateId) => void;
  setSelection: (id: string | null) => void;
  updateLighting: (windowGlow: number, lampGlow: number, simTime: number, nightFactor: number) => void;
}

function addBox(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = true, recv = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
}

function makeGable(w: number, d: number, wallH: number, ridgeH: number, alongX: boolean, wallMat: THREE.Material, roofMat: THREE.Material, trimMat: THREE.Material, ridgeMat: THREE.Material, gutMat: THREE.Material, overhang = 0.42): THREE.Group {
  const g = new THREE.Group(), rise = ridgeH - wallH;
  addBox(g, w, wallH, d, 0, wallH / 2, 0, wallMat);
  const span = alongX ? d : w, run = alongX ? w : d, hs = span / 2;
  const gs = new THREE.Shape(); gs.moveTo(-hs, 0); gs.lineTo(hs, 0); gs.lineTo(0, rise); gs.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gs, { depth: run, bevelEnabled: false });
  gGeo.translate(0, wallH, -run / 2); if (alongX) gGeo.rotateY(Math.PI / 2);
  const gp = gGeo.attributes.position, gu = gGeo.attributes.uv;
  for (let i = 0; i < gp.count; i++) gu.setXY(i, (gp.getX(i) + gp.getZ(i)) * 0.25, gp.getY(i) * 0.25);
  gGeo.computeVertexNormals();
  const gm = new THREE.Mesh(gGeo, wallMat); gm.castShadow = true; gm.receiveShadow = true; g.add(gm);

  const sLen = Math.hypot(hs + overhang, rise + (overhang * rise) / hs), pitch = Math.atan2(rise, hs);
  const rLen = run + overhang * 1.65, midY = wallH + rise / 2 - (overhang * rise) / (2 * hs) + 0.08, off = (hs + overhang) / 2;
  for (const side of [-1, 1]) {
    const rm = new THREE.Mesh(new THREE.BoxGeometry(alongX ? rLen : sLen, 0.22, alongX ? sLen : rLen), roofMat);
    if (alongX) { rm.position.set(0, midY, side * off); rm.rotation.x = side * pitch; }
    else { rm.position.set(side * off, midY, 0); rm.rotation.z = -side * pitch; }
    rm.castShadow = true; rm.receiveShadow = true; g.add(rm);
    for (const end of [-1, 1]) {
      const bm = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.14 : sLen + 0.08, 0.28, alongX ? sLen + 0.08 : 0.14), trimMat);
      if (alongX) { bm.position.set(end * (rLen / 2 - 0.06), midY - 0.04, side * off); bm.rotation.x = side * pitch; }
      else { bm.position.set(side * off, midY - 0.04, end * (rLen / 2 - 0.06)); bm.rotation.z = -side * pitch; }
      g.add(bm);
    }
    const ey = wallH - (overhang * rise) / hs - 0.06;
    const gut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, rLen, 8), gutMat);
    if (alongX) { gut.rotation.z = Math.PI / 2; gut.position.set(0, ey, side * (hs + overhang)); }
    else { gut.rotation.x = Math.PI / 2; gut.position.set(side * (hs + overhang), ey, 0); }
    g.add(gut);
    const ds = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, ey, 6), gutMat);
    if (alongX) ds.position.set(run / 2 - 0.18, ey / 2, side * (hs + 0.08));
    else ds.position.set(side * (hs + 0.08), ey / 2, run / 2 - 0.18);
    g.add(ds);
  }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, rLen + 0.12, 8), ridgeMat);
  if (alongX) ridge.rotation.z = Math.PI / 2; else ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, ridgeH + 0.14, 0); ridge.castShadow = true; g.add(ridge);
  return g;
}

function addChimney(p: THREE.Group, x: number, y0: number, z: number, h: number, tex: StudioTextures, smoke: boolean, out: THREE.Mesh[]) {
  addBox(p, 0.92, h, 0.78, x, y0 + h / 2, z, new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.brick, 1, Math.max(1, h * 0.6)), color: '#d8a68e', roughness: 0.88, bumpScale: 0.1 }));
  const cap = new THREE.MeshStandardMaterial({ color: '#c4baaa', roughness: 0.86 });
  addBox(p, 1.12, 0.16, 0.98, x, y0 + h + 0.04, z, cap); addBox(p, 1.0, 0.14, 0.86, x, y0 + h + 0.18, z, cap);
  const potMat = new THREE.MeshStandardMaterial({ color: '#bd6846', roughness: 0.76 });
  for (const ox of [-0.22, 0.22]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.48, 8), potMat); pot.position.set(x + ox, y0 + h + 0.46, z); pot.castShadow = true; p.add(pot);
  }
  if (smoke) for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.6 + i * 0.3, 0.6 + i * 0.3), new THREE.MeshBasicMaterial({ map: tex.smokePuff, color: '#ebe8e2', transparent: true, opacity: 0.22, depthWrite: false }));
    sp.position.set(x, y0 + h + 1.0 + i * 0.6, z);
    sp.userData = { baseX: x, baseY: y0 + h + 0.9, baseZ: z, phase: i * 1.9 };
    p.add(sp); out.push(sp);
  }
}

function addWin(p: THREE.Group, x: number, y: number, z: number, rotY: number, w: number, h: number, tex: StudioTextures, opts: { lit: boolean; boarded: boolean; shut: boolean; shutCol?: string; fBox?: boolean; emOut: THREE.MeshStandardMaterial[] }) {
  const u = new THREE.Group(); u.position.set(x, y, z); u.rotation.y = rotY;
  const sm = new THREE.MeshStandardMaterial({ color: '#dfd6c4', roughness: 0.84 });
  addBox(u, w + 0.24, 0.14, 0.18, 0, h / 2 + 0.08, 0.06, sm); addBox(u, w + 0.28, 0.13, 0.24, 0, -h / 2 - 0.06, 0.09, sm);
  let pm: THREE.MeshStandardMaterial;
  if (opts.boarded) pm = new THREE.MeshStandardMaterial({ map: tex.windowBoarded, roughness: 0.92 });
  else if (opts.lit) { pm = new THREE.MeshStandardMaterial({ map: tex.windowLit, emissive: '#ffbe64', emissiveMap: tex.windowEmissive, emissiveIntensity: 0, roughness: 0.22, metalness: 0.12 }); opts.emOut.push(pm); }
  else pm = new THREE.MeshStandardMaterial({ map: tex.windowDark, roughness: 0.35 });
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pm); gl.position.z = 0.06; u.add(gl);
  if (opts.shutCol) {
    const shm = new THREE.MeshStandardMaterial({ color: opts.shutCol, map: tex.windowShuttered, roughness: 0.78 });
    if (opts.shut) addBox(u, w + 0.04, h, 0.06, 0, 0, 0.12, shm);
    else for (const s of [-1, 1]) addBox(u, w * 0.42, h, 0.05, s * (w / 2 + w * 0.24), 0, 0.09, shm);
  }
  if (opts.fBox) {
    addBox(u, w + 0.1, 0.22, 0.24, 0, -h / 2 - 0.16, 0.18, new THREE.MeshStandardMaterial({ color: '#70523a', roughness: 0.88 }));
    const fm = new THREE.MeshStandardMaterial({ map: tex.foliageFlower, alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.9 });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.18, 0.44), fm); fl.position.set(0, -h / 2 + 0.02, 0.28); u.add(fl);
  }
  p.add(u);
}

function addDoor(p: THREE.Group, x: number, y0: number, z: number, rotY: number, col: string, tex: StudioTextures, opts: { lit: boolean; notice: boolean; lOut: THREE.Mesh[]; trim?: string; dbl?: boolean; compact?: boolean }) {
  const u = new THREE.Group(); u.position.set(x, y0, z); u.rotation.y = rotY;
  const w = opts.dbl ? 2.1 : 1.05, h = opts.compact ? 1.88 : 2.15;
  const fm = new THREE.MeshStandardMaterial({ color: opts.trim ?? '#f2ede2', roughness: 0.76 });
  addBox(u, w + 0.36, 0.16, 0.65, 0, 0.08, 0.28, new THREE.MeshStandardMaterial({ color: '#d4ccc0', roughness: 0.88 }));
  addBox(u, w + 0.2, h + 0.12, 0.14, 0, h / 2 + 0.06, 0.05, fm);
  addBox(u, w, h, 0.1, 0, h / 2 + 0.05, 0.1, new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshStandardMaterial({ color: '#d4ab4e', metalness: 0.72, roughness: 0.3 }));
  knob.position.set(w * 0.32, h * 0.45, 0.18); u.add(knob);
  if (!opts.compact) addBox(u, w + 0.52, 0.14, 0.4, 0, h + 0.22, 0.2, fm);
  else addBox(u, w + 0.3, 0.1, 0.18, 0, h + 0.12, 0.08, fm);

  const iron = new THREE.MeshStandardMaterial({ color: '#2b2f33', metalness: 0.5, roughness: 0.55 });
  addBox(u, 0.06, 0.06, 0.2, -w / 2 - 0.28, h - 0.25, 0.14, iron);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), new THREE.MeshStandardMaterial({ color: opts.lit ? '#ffe2a0' : '#4f555c', emissive: opts.lit ? '#ffbd5c' : '#000', emissiveIntensity: 0, roughness: 0.3 }));
  bulb.position.set(-w / 2 - 0.28, h - 0.36, 0.24); u.add(bulb);
  if (opts.lit) opts.lOut.push(bulb);
  if (opts.notice) {
    const nt = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.62), new THREE.MeshStandardMaterial({ map: tex.vacantNotice, roughness: 0.9 }));
    nt.position.set(0, h * 0.56, 0.165); nt.rotation.z = -0.05; u.add(nt);
  }
  p.add(u);
}

function addIvy(p: THREE.Group, x: number, y: number, z: number, rotY: number, w: number, h: number, tex: StudioTextures, seed: number) {
  const rng = mulberry32(seed), mat = new THREE.MeshStandardMaterial({ map: tex.foliageIvy, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.9 });
  for (let i = 0; i < Math.max(3, Math.floor(w * h * 0.72)); i++) {
    const s = 0.95 + rng() * 0.85, c = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mat);
    c.position.set(x + Math.cos(rotY) * (rng() - 0.5) * w + Math.sin(rotY) * 0.14, y + (rng() - 0.5) * h, z - Math.sin(rotY) * (rng() - 0.5) * w + Math.cos(rotY) * 0.14);
    c.rotation.set(0, rotY + (rng() - 0.5) * 0.3, (rng() - 0.5) * 1.4); p.add(c);
  }
}

function buildWaterwheel(tex: StudioTextures): THREE.Group {
  const ww = new THREE.Group(); ww.position.set(115.2, 2.0, 32.0);
  const oak = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.timber, 2, 1), color: '#6b5038', roughness: 0.5 });
  const iron = new THREE.MeshStandardMaterial({ color: '#33363b', metalness: 0.72, roughness: 0.45 });
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.4, 12), iron); axle.rotation.z = Math.PI / 2; axle.position.x = -0.5; ww.add(axle);
  for (const sx of [-0.7, 0.7]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.16, 8, 28), oak); rim.rotation.y = Math.PI / 2; rim.position.x = sx; rim.castShadow = true; ww.add(rim);
    for (let i = 0; i < 8; i++) { const sp = addBox(ww, 0.12, 5.5, 0.16, sx, 0, 0, oak); sp.rotation.x = (i / 8) * Math.PI * 2; }
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const bkt = addBox(ww, 1.4, 0.46, 0.12, 0, Math.sin(a) * 2.63, Math.cos(a) * 2.63, oak); bkt.rotation.x = -a + 0.35;
  }
  return ww;
}

function buildOne(b: BuildingDef, bg: BuildingGeometry, stateOverride: LifecycleStateId | undefined, tex: StudioTextures): { entry: BuildingEntry; waterwheel?: THREE.Group } {
  const st = stateOverride ?? b.state, stDef = FIXTURE.lifecycleStates[st], fam = FIXTURE.families[b.family];
  const cond = stateOverride ? stDef.condition : b.conditionOverride ?? stDef.condition;
  const isVacant = st === 'vacant', isNew = st === 'new', lit = stDef.litAtNight && !isVacant;
  const group = new THREE.Group(), fp = bg.footprint;
  const cx = (fp.minX + fp.maxX) / 2, cz = (fp.minZ + fp.maxZ) / 2, wX = fp.maxX - fp.minX, dZ = fp.maxZ - fp.minZ;
  const baseY = 2.52, plinthH = 0.38, pTop = baseY + plinthH;
  const emOut: THREE.MeshStandardMaterial[] = [], lOut: THREE.Mesh[] = [], smokeOut: THREE.Mesh[] = [];

  const ao = new THREE.Mesh(new THREE.PlaneGeometry(wX + 3.2, dZ + 3.2), new THREE.MeshBasicMaterial({ map: tex.aoDisc, transparent: true, opacity: 0.48, depthWrite: false }));
  ao.rotation.x = -Math.PI / 2; ao.position.set(cx, 2.527, cz); group.add(ao);

  const wallSet = b.family === 'mill' ? tex.ashlar : b.family === 'workshop' ? tex.timber : cond < 0.55 ? tex.limewashWeathered : isNew ? tex.limewashFresh : tex.limewash;
  const isSlate = b.family === 'townhouse' || b.family === 'mill' || b.family === 'workshop' || b.family === 'shopfront';
  const roofSet = isSlate ? (cond < 0.55 ? tex.slateWeathered : tex.slate) : (cond < 0.55 ? tex.pantileWeathered : tex.pantile);

  // Brighten texture tints so map * color keeps SC4 slate blue-greys, limestone, and honey-timber crisp!
  const wallTint = b.family === 'mill' ? new THREE.Color('#dbd4c6') : b.family === 'workshop' ? new THREE.Color('#b68c64') : new THREE.Color(b.wallTone).lerp(new THREE.Color('#ffffff'), 0.14);
  const roofTint = new THREE.Color(b.roofTone).lerp(new THREE.Color('#ffffff'), isVacant ? 0.08 : isSlate ? 0.34 : 0.18);

  const wallMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(wallSet, Math.max(2, wX / 4), Math.max(1.2, fam.eavesHeight / 3.4)), color: wallTint, roughness: 0.88, bumpScale: cond < 0.55 ? 0.16 : 0.08 });
  const roofMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(roofSet, Math.max(2.5, wX / 3), Math.max(2, dZ / 2.8)), color: roofTint, roughness: isSlate ? 0.68 : 0.8, bumpScale: 0.18 });
  const plinthMat = new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.ashlar, Math.max(2, wX / 3.5), 0.4), color: isVacant ? '#9a9484' : '#d2cab8', roughness: 0.9, bumpScale: 0.12 });
  const trimMat = new THREE.MeshStandardMaterial({ color: isVacant ? '#736c5f' : '#f2ece0', roughness: 0.76 });
  const ridgeMat = new THREE.MeshStandardMaterial({ color: isSlate ? '#505760' : isVacant ? '#6a4434' : '#8c412d', roughness: 0.76 });
  const gutMat = new THREE.MeshStandardMaterial({ color: isVacant ? '#5f5044' : '#647074', metalness: 0.45, roughness: 0.55 });
  const qMat = new THREE.MeshStandardMaterial({ color: isVacant ? '#a49d8e' : '#e4dcc8', roughness: 0.86 });

  const pBot = b.id === 'M01' ? -1.7 : 2.38;
  addBox(group, wX + 0.24, pTop - pBot, dZ + 0.24, cx, (pTop + pBot) / 2, cz, plinthMat);
  if (b.family !== 'workshop') for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const layers = Math.max(4, Math.floor(fam.eavesHeight / 0.55));
    for (let i = 0; i < layers; i++) {
      const lx = i % 2 === 0;
      addBox(group, lx ? 0.56 : 0.34, 0.36, lx ? 0.34 : 0.56, cx + sx * (wX / 2 - (lx ? 0.22 : 0.11) + 0.04), pTop + 0.22 + i * 0.54, cz + sz * (dZ / 2 - (lx ? 0.11 : 0.22) + 0.04), qMat);
    }
  }

  const alongX = fam.ridgeOrientation === 'parallel' ? (bg.frontEdge === 'north' || bg.frontEdge === 'south') : (bg.frontEdge === 'east' || bg.frontEdge === 'west');
  const body = makeGable(wX, dZ, fam.eavesHeight, fam.ridgeHeight, alongX, wallMat, roofMat, trimMat, ridgeMat, gutMat, b.family === 'mill' ? 0.34 : 0.44);
  body.position.set(cx, pTop, cz); group.add(body);
  if (fam.storeys >= 2) addBox(group, wX + 0.16, 0.18, dZ + 0.16, cx, pTop + 3.15, cz, qMat);

  if (b.family === 'workshop') {
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.2, 10), new THREE.MeshStandardMaterial({ color: '#686e74', metalness: 0.6, roughness: 0.45 }));
    flue.position.set(cx + 3.8, pTop + fam.ridgeHeight + 0.4, cz - 1.4); flue.castShadow = true; group.add(flue);
    addBox(group, 6.2, 1.05, 2.2, cx, pTop + fam.ridgeHeight - 0.1, cz, wallMat);
    const lGl = new THREE.MeshStandardMaterial({ color: '#d8e8f2', emissive: '#ffb854', emissiveIntensity: 0, roughness: 0.25 }); emOut.push(lGl);
    for (const sz of [-1.12, 1.12]) { const pn = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.72), lGl); pn.position.set(cx, pTop + fam.ridgeHeight - 0.05, cz + sz); if (sz < 0) pn.rotation.y = Math.PI; group.add(pn); }
    addBox(group, 6.6, 0.16, 2.7, cx, pTop + fam.ridgeHeight + 0.5, cz, roofMat);
  } else {
    addChimney(group, alongX ? cx - wX * 0.36 : cx, pTop + fam.ridgeHeight - 0.8, alongX ? cz : cz - dZ * 0.34, 2.1, tex, !isVacant && !isNew, smokeOut);
  }

  const dRot = bg.frontEdge === 'south' ? 0 : bg.frontEdge === 'north' ? Math.PI : bg.frontEdge === 'east' ? Math.PI / 2 : -Math.PI / 2;
  if (b.id !== 'M01') addDoor(group, bg.door[0], pTop, bg.door[1], dRot, b.doorColor, tex, { lit, notice: isVacant, lOut, dbl: b.family === 'workshop', trim: b.family === 'shopfront' ? '#2c5b48' : undefined });
  else addDoor(group, 104.6, pTop, 38.0, 0, b.doorColor, tex, { lit, notice: false, lOut, dbl: true });

  const shutCol = b.id === 'R05' ? (isVacant ? '#3c566d' : '#2d608e') : b.id === 'R07' ? '#4f6b56' : undefined;
  const popWins = (side: 'south' | 'north' | 'east' | 'west', yC: number, ww: number, wh: number, cnt: number, skipDoor = false) => {
    const rotY = side === 'south' ? 0 : side === 'north' ? Math.PI : side === 'east' ? Math.PI / 2 : -Math.PI / 2;
    const span = side === 'south' || side === 'north' ? wX : dZ;
    for (let i = 0; i < cnt; i++) {
      const off = cnt === 1 ? 0 : ((i / (cnt - 1)) * 2 - 1) * (span * 0.31);
      const wx = side === 'south' || side === 'north' ? cx + off : side === 'east' ? fp.maxX : fp.minX;
      const wz = side === 'east' || side === 'west' ? cz + off : side === 'south' ? fp.maxZ : fp.minZ;
      if (skipDoor && Math.hypot(wx - bg.door[0], wz - bg.door[1]) < 1.35) continue;
      const boarded = isVacant && (i % 2 === 0 || yC < pTop + 2.5);
      addWin(group, wx, yC, wz, rotY, ww, wh, tex, { lit, boarded, shut: isVacant && !boarded && Boolean(shutCol), shutCol, fBox: (b.id === 'R11' || (b.id === 'R05' && !isNew && !isVacant)) && yC < pTop + 2.5 && (side === 'south' || side === 'north'), emOut });
    }
  };

  const gfY = pTop + 1.62, ufY = pTop + 4.55;
  if (b.family === 'shopfront') {
    const sm = new THREE.MeshStandardMaterial({ map: tex.shopfrontMap, emissive: '#ffcb70', emissiveMap: tex.shopfrontEmissive, emissiveIntensity: 0, roughness: 0.25 }); emOut.push(sm);
    const dsp = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.35), sm); dsp.position.set(cx + 1.5, pTop + 1.35, fp.maxZ + 0.06); group.add(dsp);
    const awm = new THREE.MeshStandardMaterial({ map: tex.awningStripe, roughness: 0.84, side: THREE.DoubleSide });
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(wX - 0.6, 2.3), awm); aw.position.set(cx, pTop + 2.85, fp.maxZ + 1.0); aw.rotation.x = -Math.PI / 2 + 0.48; aw.castShadow = true; group.add(aw);
    const val = new THREE.Mesh(new THREE.PlaneGeometry(wX - 0.6, 0.34), awm); val.position.set(cx, pTop + 2.15, fp.maxZ + 2.02); group.add(val);
    addBox(group, 0.08, 0.08, 1.5, fp.minX - 0.04, pTop + 4.2, fp.maxZ + 0.72, new THREE.MeshStandardMaterial({ color: '#262a2e', metalness: 0.6 }));
    addBox(group, 0.08, 0.78, 1.48, fp.minX - 0.04, pTop + 3.74, fp.maxZ + 0.75, new THREE.MeshStandardMaterial({ map: tex.shopSign, roughness: 0.6 }));
    popWins('south', ufY, 1.05, 1.55, 3); popWins('east', ufY, 1.05, 1.55, 3); popWins('west', ufY, 1.05, 1.55, 3); popWins('north', ufY, 1.05, 1.55, 2); popWins('east', gfY, 1.15, 1.55, 2);
  } else if (b.family === 'mill') {
    popWins('south', gfY + 0.4, 1.0, 1.35, 3, true); popWins('south', ufY + 0.1, 1.0, 1.35, 3); popWins('south', pTop + 7.4, 1.0, 1.3, 2);
    popWins('west', gfY + 0.4, 1.0, 1.35, 3); popWins('west', ufY + 0.1, 1.0, 1.35, 3); popWins('east', ufY + 0.1, 1.0, 1.35, 2);
    const hw = new THREE.MeshStandardMaterial({ color: '#6b5038', roughness: 0.88 });
    addBox(group, 1.8, 2.0, 1.5, cx + 1.4, pTop + fam.ridgeHeight - 1.5, fp.maxZ + 0.7, hw);
    addBox(group, 2.2, 0.18, 1.9, cx + 1.4, pTop + fam.ridgeHeight - 0.42, fp.maxZ + 0.8, roofMat);
    addBox(group, 0.2, 0.24, 2.6, cx + 1.4, pTop + fam.ridgeHeight - 0.75, fp.maxZ + 1.2, hw);
    const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 5.2, 6), new THREE.MeshStandardMaterial({ color: '#b8a482' })); rp.position.set(cx + 1.4, pTop + fam.ridgeHeight - 3.4, fp.maxZ + 2.2); group.add(rp);
  } else if (b.family === 'townhouse') {
    for (const s of ['south', 'north', 'east', 'west'] as const) {
      popWins(s, gfY + 0.15, 0.94, 1.54, 2, bg.frontEdge === s); popWins(s, ufY + 0.1, 0.94, 1.5, 2);
    }
    if (b.id === 'R02') {
      const om = new THREE.MeshStandardMaterial({ color: '#2c3e52', emissive: '#ffbe64', emissiveIntensity: 0 }); emOut.push(om);
      const oc = new THREE.Mesh(new THREE.CircleGeometry(0.52, 16), om); oc.position.set(cx, pTop + fam.eavesHeight + 1.45, fp.maxZ + 0.08); group.add(oc);
      const rg = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.09, 6, 16), trimMat); rg.position.set(cx, pTop + fam.eavesHeight + 1.45, fp.maxZ + 0.1); group.add(rg);
    }
    if (b.id === 'R09') {
      addBox(group, 0.85, 0.1, 2.4, fp.minX - 0.42, pTop + 3.45, cz, qMat);
      addBox(group, 0.08, 0.85, 2.4, fp.minX - 0.82, pTop + 3.9, cz, new THREE.MeshStandardMaterial({ color: '#262b30', metalness: 0.65 }));
    }
  } else if (b.family === 'longhouse') {
    popWins('south', gfY, 1.05, 1.25, 4, bg.frontEdge === 'south'); popWins('north', gfY, 1.05, 1.25, 3, bg.frontEdge === 'north');
    popWins('east', gfY, 1.0, 1.25, 2, bg.frontEdge === 'east'); popWins('west', gfY, 1.0, 1.25, 2, bg.frontEdge === 'west');
    if (b.id === 'R03') {
      const vn = new THREE.MeshStandardMaterial({ color: '#2e3032', metalness: 0.72, roughness: 0.4 });
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 6), vn); pl.position.set(cx + 3.2, pTop + fam.ridgeHeight + 0.85, cz); group.add(pl);
      addBox(group, 0.85, 0.08, 0.08, cx + 3.2, pTop + fam.ridgeHeight + 1.42, cz, vn);
    }
  } else if (b.family === 'workshop') {
    popWins('south', gfY + 0.5, 1.35, 1.65, 3, true); popWins('east', gfY + 0.5, 1.35, 1.65, 2); popWins('west', gfY + 0.5, 1.35, 1.65, 2);
  } else if (b.id === 'R05') {
    // Symmetric 3-bay south garden elevation: flanking shuttered casements + central blue garden door + SUNLIT over-door sundial!
    popWins('north', gfY, 1.08, 1.28, 3, true);
    popWins('east', gfY, 0.96, 1.2, 1); popWins('west', gfY, 0.96, 1.2, 1);
    popWins('east', pTop + fam.eavesHeight + 1.2, 0.72, 0.95, 1); popWins('west', pTop + fam.eavesHeight + 1.2, 0.72, 0.95, 1);
    addWin(group, cx - 2.85, gfY - 0.12, fp.maxZ, 0, 1.02, 1.2, tex, { lit, boarded: isVacant, shut: false, shutCol, fBox: !isNew && !isVacant, emOut });
    addWin(group, cx + 2.85, gfY - 0.12, fp.maxZ, 0, 1.02, 1.2, tex, { lit, boarded: isVacant, shut: false, shutCol, fBox: !isNew && !isVacant, emOut });
    addDoor(group, cx, pTop, fp.maxZ, 0, isVacant ? '#3c5a74' : '#2d608e', tex, { lit, notice: isVacant, lOut, compact: true });
    // Prominent carved limestone & brass sundial mounted lower (pTop+2.54) so it sits fully sunlit below the eaves overhang!
    const dialBack = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 8), new THREE.MeshStandardMaterial({ color: isVacant ? '#aaa28c' : '#e0d8c4', roughness: 0.85 }));
    dialBack.rotation.x = Math.PI / 2; dialBack.rotation.y = Math.PI / 8; dialBack.position.set(cx, pTop + 2.54, fp.maxZ + 0.08); group.add(dialBack);
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), new THREE.MeshStandardMaterial({ map: tex.sundial, alphaTest: 0.25, color: isVacant ? '#c4bca6' : '#ffffff', roughness: 0.5 }));
    dial.position.set(cx, pTop + 2.54, fp.maxZ + 0.13); group.add(dial);
    const gn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.34, 4), new THREE.MeshStandardMaterial({ color: isVacant ? '#635d42' : '#b28830', metalness: 0.78, roughness: 0.26 }));
    gn.rotation.x = Math.PI / 2 + 0.44; gn.position.set(cx, pTop + 2.52, fp.maxZ + 0.27); gn.castShadow = true; group.add(gn);
  } else {
    popWins('south', gfY, 1.08, 1.28, 2, bg.frontEdge === 'south'); popWins('north', gfY, 1.08, 1.28, 3, bg.frontEdge === 'north');
    popWins('east', gfY, 0.96, 1.2, 1, bg.frontEdge === 'east'); popWins('west', gfY, 0.96, 1.2, 1, bg.frontEdge === 'west');
    popWins('east', pTop + fam.eavesHeight + 1.2, 0.72, 0.95, 1); popWins('west', pTop + fam.eavesHeight + 1.2, 0.72, 0.95, 1);
  }

  if (b.id === 'R01') {
    addBox(group, 1.65, 2.35, 0.14, bg.door[0], pTop + 1.18, fp.maxZ + 0.25, new THREE.MeshStandardMaterial({ color: '#785a40', roughness: 0.88 }));
    addIvy(group, bg.door[0], pTop + 2.25, fp.maxZ + 0.28, 0, 1.9, 1.2, tex, 1019);
  }

  const adds: Partial<Record<string, Rect>> = bg.additionsForState(st);
  if (adds.side_extension) {
    const r = adds.side_extension, ew = r.maxX - r.minX, ed = r.maxZ - r.minZ, ecx = (r.minX + r.maxX) / 2, ecz = (r.minZ + r.maxZ) / 2;
    addBox(group, ew + 0.14, plinthH + 0.1, ed + 0.14, ecx, baseY + plinthH / 2, ecz, plinthMat);
    addBox(group, ew, 2.75, ed, ecx, pTop + 1.375, ecz, wallMat);
    const er = new THREE.Mesh(new THREE.BoxGeometry(ew + 0.55, 0.2, ed + 0.6), roofMat);
    er.position.set(ecx + 0.1, pTop + 3.05, ecz); er.rotation.z = -0.32; er.castShadow = true; er.receiveShadow = true; group.add(er);
    addWin(group, ecx + 0.1, pTop + 1.5, r.maxZ, 0, 1.4, 1.32, tex, { lit, boarded: isVacant, shut: false, shutCol, emOut });
    addWin(group, r.maxX, pTop + 1.5, ecz, Math.PI / 2, 1.1, 1.22, tex, { lit, boarded: isVacant, shut: false, emOut });
  }
  if (adds.porch) {
    const r = adds.porch, pw = r.maxX - r.minX, pd = r.maxZ - r.minZ, pcx = (r.minX + r.maxX) / 2, pcz = (r.minZ + r.maxZ) / 2;
    addBox(group, pw + 0.1, plinthH, pd + 0.1, pcx, baseY + plinthH / 2, pcz, plinthMat);
    const pb = makeGable(pw, pd, 2.45, 3.4, bg.frontEdge === 'east' || bg.frontEdge === 'west', wallMat, roofMat, trimMat, ridgeMat, gutMat, 0.24);
    pb.position.set(pcx, pTop, pcz); group.add(pb);
    addDoor(group, bg.frontEdge === 'north' || bg.frontEdge === 'south' ? pcx : r.maxX, pTop, bg.frontEdge === 'north' ? r.minZ : bg.frontEdge === 'south' ? r.maxZ : pcz, dRot, b.id === 'R05' ? (isVacant ? '#3c5a74' : '#2d608e') : b.doorColor, tex, { lit, notice: isVacant, lOut });
  }
  if (adds.dormer) {
    const r = adds.dormer, dcx = (r.minX + r.maxX) / 2, dcz = (r.minZ + r.maxZ) / 2, dy = pTop + fam.eavesHeight + 0.4;
    const db = makeGable(r.maxX - r.minX, r.maxZ - r.minZ + 0.8, 1.55, 2.35, false, new THREE.MeshStandardMaterial({ color: isVacant ? '#6a665b' : '#8a8e92', roughness: 0.84 }), roofMat, trimMat, ridgeMat, gutMat, 0.16);
    db.position.set(dcx, dy, dcz); group.add(db);
    addWin(group, dcx, dy + 0.8, bg.frontEdge === 'north' ? r.minZ - 0.4 : r.maxZ + 0.4, bg.frontEdge === 'north' ? Math.PI : 0, 0.92, 0.95, tex, { lit, boarded: isVacant, shut: false, emOut });
  }
  if (adds.garden_shed) {
    const r = adds.garden_shed, sw = r.maxX - r.minX, sd = r.maxZ - r.minZ, scx = (r.minX + r.maxX) / 2, scz = (r.minZ + r.maxZ) / 2;
    addBox(group, sw, 2.15, sd, scx, baseY + 1.08, scz, new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.timber, 2, 1.5), color: isVacant ? '#737660' : '#96a682', roughness: 0.9 }));
    const sr = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.4, 0.12, sd + 0.42), new THREE.MeshStandardMaterial({ ...pbrRepeat(tex.slate, 1.5, 1.2), color: isVacant ? '#5f6654' : '#707a84', roughness: 0.8 }));
    sr.position.set(scx, baseY + 2.26, scz); sr.rotation.x = 0.22; sr.castShadow = true; group.add(sr);
    addDoor(group, scx + 0.25, baseY + 0.02, r.maxZ - 0.02, 0, isVacant ? '#595046' : '#785a3e', tex, { lit: false, notice: false, lOut: [], compact: true });
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.82, 10), new THREE.MeshStandardMaterial({ color: '#58483a', roughness: 0.82 }));
    bar.position.set(r.maxX + 0.34, baseY + 0.42, r.maxZ - 0.4); bar.castShadow = true; group.add(bar);
  }

  if (isVacant) {
    addIvy(group, fp.minX + 1.2, pTop + 1.5, fp.maxZ, 0, 1.6, 2.4, tex, b.seed + 50);
    addIvy(group, fp.maxX - 1.1, pTop + 1.6, fp.maxZ, 0, 1.5, 2.2, tex, b.seed + 51);
    addIvy(group, fp.maxX, pTop + 1.8, cz, Math.PI / 2, 3.0, 2.4, tex, b.seed + 52);
    if (adds.side_extension) addIvy(group, adds.side_extension.maxX, pTop + 1.5, (adds.side_extension.minZ + adds.side_extension.maxZ) / 2, Math.PI / 2, 2.6, 2.0, tex, b.seed + 53);
  }

  const maxX = adds.side_extension ? Math.max(fp.maxX, adds.side_extension.maxX) : fp.maxX;
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(maxX - fp.minX + 0.6, fam.ridgeHeight + 1.0, dZ + 0.8), new THREE.MeshBasicMaterial({ visible: false }));
  hitBox.position.set((fp.minX + maxX) / 2, baseY + (fam.ridgeHeight + 1.0) / 2, cz); hitBox.userData.buildingId = b.id; group.add(hitBox);
  const waterwheel = b.id === 'M01' ? buildWaterwheel(tex) : undefined;
  if (waterwheel) group.add(waterwheel);
  return { entry: { id: b.id, def: b, geom: bg, group, hitBox, emissiveMats: emOut, lanternMeshes: lOut, smokePuffs: smokeOut, state: st, litAtNight: lit }, waterwheel };
}

export function buildBuildings(tex: StudioTextures, geoms: BuildingGeometry[], r05State: LifecycleStateId): BuildingsRig {
  const group = new THREE.Group(), entries: BuildingEntry[] = [];
  let waterwheel: THREE.Group | null = null;
  for (const b of FIXTURE.buildings) {
    const built = buildOne(b, geoms.find((g) => g.id === b.id)!, b.id === 'R05' ? r05State : undefined, tex);
    group.add(built.entry.group); entries.push(built.entry);
    if (built.waterwheel) waterwheel = built.waterwheel;
  }
  const selMat = new THREE.MeshBasicMaterial({ color: '#e6b248', transparent: true, opacity: 0.92, depthWrite: false });
  const selectionRing = new THREE.Group();
  const edges = [0, 1, 2, 3].map(() => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.26), selMat);
    selectionRing.add(m); return m;
  });
  selectionRing.visible = false; group.add(selectionRing);

  return {
    group, entries, waterwheel, selectionRing,
    rebuildR05: (state) => {
      const idx = entries.findIndex((e) => e.id === 'R05'); if (idx === -1) return;
      const old = entries[idx]; group.remove(old.group);
      const rebuilt = buildOne(old.def, old.geom, state, tex);
      group.add(rebuilt.entry.group); entries[idx] = rebuilt.entry;
    },
    setSelection: (id) => {
      const e = id ? entries.find((it) => it.id === id) : undefined;
      if (!e) { selectionRing.visible = false; return; }
      const fp = e.geom.footprint, adds = e.geom.additionsForState(e.state), maxX = adds.side_extension ? Math.max(fp.maxX, adds.side_extension.maxX) : fp.maxX, pad = 1.15;
      const x0 = fp.minX - pad, x1 = maxX + pad, z0 = fp.minZ - pad, z1 = fp.maxZ + pad, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, bw = x1 - x0, bd = z1 - z0;
      edges[0].position.set(cx, 2.6, z0); edges[0].scale.set(bw + 0.26, 1, 1);
      edges[1].position.set(cx, 2.6, z1); edges[1].scale.set(bw + 0.26, 1, 1);
      edges[2].position.set(x0, 2.6, cz); edges[2].scale.set(0.26 / bw || 1, 1, 1); edges[2].geometry.dispose(); edges[2].geometry = new THREE.BoxGeometry(0.26, 0.08, bd + 0.26); edges[2].scale.set(1, 1, 1);
      edges[3].position.set(x1, 2.6, cz); edges[3].scale.set(1, 1, 1); edges[3].geometry.dispose(); edges[3].geometry = new THREE.BoxGeometry(0.26, 0.08, bd + 0.26);
      selectionRing.visible = true;
    },
    updateLighting: (wGlow, lGlow, simTime, nightFactor) => {
      for (const e of entries) {
        const wI = e.litAtNight ? wGlow * 2.2 : 0, lI = e.litAtNight ? lGlow * 2.5 : 0;
        for (const m of e.emissiveMats) m.emissiveIntensity = wI;
        for (const lm of e.lanternMeshes) (lm.material as THREE.MeshStandardMaterial).emissiveIntensity = lI;
        for (const sp of e.smokePuffs) {
          const ph = sp.userData.phase as number, t = ((simTime * 0.26 + ph) % 4.0) / 4.0;
          sp.position.set((sp.userData.baseX as number) + t * 2.2, (sp.userData.baseY as number) + t * 4.0, (sp.userData.baseZ as number) - t * 1.4);
          sp.scale.setScalar(0.6 + t * 1.5);
          (sp.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * (0.18 - nightFactor * 0.13);
        }
      }
    },
  };
}
