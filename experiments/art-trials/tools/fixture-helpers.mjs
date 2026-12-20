import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURE_PATH = path.resolve(__dirname, '..', 'fixture', 'neighborhood.json');

export function loadFixture() {
  return JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
}

export function saveFixture(data) {
  fs.writeFileSync(FIXTURE_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function riverCenterline(fx) {
  const pts = fx.terrain.river.controlPoints;
  const step = fx.terrain.river.sampleStep;
  const alpha = 0.5;
  const n = pts.length;
  const getP = (i) => {
    if (i < 0) return [pts[0][0] * 2 - pts[1][0], pts[0][1] * 2 - pts[1][1]];
    if (i >= n) return [pts[n - 1][0] * 2 - pts[n - 2][0], pts[n - 1][1] * 2 - pts[n - 2][1]];
    return pts[i];
  };
  const tj = (ti, pi, pj) => ti + Math.pow(Math.max(Math.hypot(pj[0] - pi[0], pj[1] - pi[1]), 1e-4), alpha);
  const lerpP = (p0, p1, t0, t1, t) => {
    const w = (t - t0) / Math.max(t1 - t0, 1e-6);
    return [p0[0] + (p1[0] - p0[0]) * w, p0[1] + (p1[1] - p0[1]) * w];
  };
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = getP(i - 1);
    const p1 = getP(i);
    const p2 = getP(i + 1);
    const p3 = getP(i + 2);
    const t0 = 0;
    const t1 = tj(t0, p0, p1);
    const t2 = tj(t1, p1, p2);
    const t3 = tj(t2, p2, p3);
    const steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let s = 0; s < steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps;
      const a1 = lerpP(p0, p1, t0, t1, t);
      const a2 = lerpP(p1, p2, t1, t2, t);
      const a3 = lerpP(p2, p3, t2, t3, t);
      const b1 = lerpP(a1, a2, t0, t2, t);
      const b2 = lerpP(a2, a3, t1, t3, t);
      out.push(lerpP(b1, b2, t1, t2, t));
    }
  }
  out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

export function distToRiver(x, z, line) {
  let minD2 = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const len2 = abx * abx + abz * abz;
    const t = len2 > 0 ? clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1) : 0;
    const dx = x - (ax + abx * t);
    const dz = z - (az + abz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

export function riverCenterXAtZ(z, line) {
  for (let i = 0; i < line.length - 1; i++) {
    const z0 = line[i][1];
    const z1 = line[i + 1][1];
    if ((z >= z0 && z <= z1) || (z >= z1 && z <= z0)) {
      const t = z1 === z0 ? 0 : (z - z0) / (z1 - z0);
      return line[i][0] + (line[i + 1][0] - line[i][0]) * t;
    }
  }
  return line[0][0];
}

function distToRect(x, z, r) {
  const dx = x < r.minX ? r.minX - x : x > r.maxX ? x - r.maxX : 0;
  const dz = z < r.minZ ? r.minZ - z : z > r.maxZ ? z - r.maxZ : 0;
  return Math.hypot(dx, dz);
}

export function distToNearestFlatZone(x, z, fx) {
  let d = Infinity;
  for (const r of fx.terrain.flatZones) {
    const dr = distToRect(x, z, r);
    if (dr < d) d = dr;
  }
  return d;
}

export function heightAt(x, z, fx, line) {
  const { valleyElevation, hillBlendDistance, hills, river } = fx.terrain;
  const dFlat = distToNearestFlatZone(x, z, fx);
  let h = valleyElevation;
  if (dFlat > 0) {
    let hillSum = 0;
    for (const hill of hills) {
      const dx = x - hill.cx;
      const dz = z - hill.cz;
      hillSum += hill.peak * Math.exp(-(dx * dx + dz * dz) / (2 * hill.radius * hill.radius));
    }
    h = valleyElevation + hillSum * smoothstep(0, hillBlendDistance, dFlat);
  }
  const dRiver = distToRiver(x, z, line);
  if (dRiver < river.halfWidth) {
    const norm = dRiver / river.halfWidth;
    return river.waterY - river.maxDepth * (1 - norm * norm);
  }
  if (dRiver < river.bankOuterRadius) {
    return river.waterY + (h - river.waterY) * smoothstep(river.halfWidth, river.bankOuterRadius, dRiver);
  }
  return h;
}

export function isFlatBuildable(x, z, fx, line) {
  if (distToRiver(x, z, line) < fx.terrain.river.bankOuterRadius) return false;
  return distToNearestFlatZone(x, z, fx) === 0;
}

function arcPoints(cx, cz, r, startDeg, endDeg, stepDeg) {
  return ellipseArcPoints(cx, cz, r, r, startDeg, endDeg, stepDeg);
}

function ellipseArcPoints(cx, cz, rx, rz, startDeg, endDeg, stepDeg) {
  const pts = [];
  const dir = endDeg >= startDeg ? 1 : -1;
  const count = Math.round(Math.abs(endDeg - startDeg) / stepDeg);
  for (let i = 0; i <= count; i++) {
    const a = ((startDeg + i * dir * stepDeg) * Math.PI) / 180;
    pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]);
  }
  return pts;
}

export function carriagewayPolygon(fx) {
  const main = fx.roads.main;
  const lane = fx.roads.lane;
  const r = fx.roads.intersection.cornerRadius;
  const step = fx.roads.intersection.arcStepDeg;
  const mh = main.carriagewayWidth / 2;
  const lh = lane.carriagewayWidth / 2;
  const mx = lane.centerCoord;
  const mz = main.centerCoord;
  const mainN = mz - mh;
  const mainS = mz + mh;
  const laneW = mx - lh;
  const laneE = mx + lh;
  return [
    [main.start, mainN],
    ...arcPoints(laneW - r, mainN - r, r, 90, 0, step),
    [laneW, lane.start],
    [laneE, lane.start],
    ...arcPoints(laneE + r, mainN - r, r, 180, 90, step),
    [main.end, mainN],
    [main.end, mainS],
    ...arcPoints(laneE + r, mainS + r, r, 270, 180, step),
    [laneE, lane.end],
    [laneW, lane.end],
    ...arcPoints(laneW - r, mainS + r, r, 360, 270, step),
    [main.start, mainS],
  ];
}

export function footwayPolygons(fx) {
  const main = fx.roads.main;
  const lane = fx.roads.lane;
  const r = fx.roads.intersection.cornerRadius;
  const step = fx.roads.intersection.arcStepDeg;
  const mh = main.carriagewayWidth / 2;
  const lh = lane.carriagewayWidth / 2;
  const mfw = main.footwayWidth;
  const lfw = lane.footwayWidth;
  const mx = lane.centerCoord;
  const mz = main.centerCoord;
  const mainN = mz - mh;
  const mainS = mz + mh;
  const laneW = mx - lh;
  const laneE = mx + lh;
  const neCx = laneE + r;
  const neCy = mainN - r;
  const seCx = laneE + r;
  const seCy = mainS + r;
  return [
    {
      id: 'fw_nw',
      polygon: [
        [main.footwayStart, mainN - mfw],
        [laneW, mainN - mfw],
        [laneW, mainN - r],
        ...arcPoints(laneW - r, mainN - r, r, 0, 90, step),
        [main.footwayStart, mainN],
      ],
    },
    {
      id: 'fw_sw',
      polygon: [
        [main.footwayStart, mainS],
        ...arcPoints(laneW - r, mainS + r, r, 270, 360, step),
        [laneW, mainS + r],
        [laneW, mainS + mfw],
        [main.footwayStart, mainS + mfw],
      ],
    },
    {
      id: 'fw_ne',
      polygon: [
        [laneE, lane.footwayStart],
        [laneE + lfw, lane.footwayStart],
        ...ellipseArcPoints(neCx, neCy, r - lfw, r - mfw, 180, 90, step),
        [main.footwayEnd, mainN - mfw],
        [main.footwayEnd, mainN],
        ...arcPoints(neCx, neCy, r, 90, 180, step),
      ],
    },
    {
      id: 'fw_se',
      polygon: [
        [laneE, mainS + r],
        ...arcPoints(seCx, seCy, r, 180, 270, step),
        [main.footwayEnd, mainS],
        [main.footwayEnd, mainS + mfw],
        ...ellipseArcPoints(seCx, seCy, r - lfw, r - mfw, 270, 180, step),
        [laneE + lfw, lane.footwayEnd],
        [laneE, lane.footwayEnd],
      ],
    },
  ];
}

export function bridgeDeckRect(fx) {
  const b = fx.roads.bridge;
  return { minX: b.minX, maxX: b.maxX, minZ: b.centerZ - b.deckWidth / 2, maxZ: b.centerZ + b.deckWidth / 2 };
}

export function roadEdgeForParcel(parcel, fx) {
  const main = fx.roads.main;
  const lane = fx.roads.lane;
  const mh = main.carriagewayWidth / 2;
  const lh = lane.carriagewayWidth / 2;
  if (parcel.front === 'main') {
    return parcel.frontEdge === 'south' ? main.centerCoord - mh - main.footwayWidth : main.centerCoord + mh + main.footwayWidth;
  }
  return parcel.frontEdge === 'west' ? lane.centerCoord + lh + lane.footwayWidth : lane.centerCoord - lh;
}

export function computeBuildingGeometry(b, fx) {
  const parcel = fx.parcels.find((p) => p.id === b.parcelId);
  const fam = fx.families[b.family];
  const fe = parcel.frontEdge;
  let footprint;
  if (b.footprintOverride) {
    footprint = { ...b.footprintOverride };
  } else {
    const cxP = (parcel.minX + parcel.maxX) / 2;
    const czP = (parcel.minZ + parcel.maxZ) / 2;
    const w = fam.widthAlongStreet;
    const d = fam.depthFromStreet;
    const sb = fam.setback;
    if (fe === 'south') {
      const cx = cxP + b.shiftAlongStreet;
      footprint = { minX: cx - w / 2, maxX: cx + w / 2, minZ: parcel.maxZ - sb - d, maxZ: parcel.maxZ - sb };
    } else if (fe === 'north') {
      const cx = cxP + b.shiftAlongStreet;
      footprint = { minX: cx - w / 2, maxX: cx + w / 2, minZ: parcel.minZ + sb, maxZ: parcel.minZ + sb + d };
    } else if (fe === 'east') {
      const cz = czP + b.shiftAlongStreet;
      footprint = { minX: parcel.maxX - sb - d, maxX: parcel.maxX - sb, minZ: cz - w / 2, maxZ: cz + w / 2 };
    } else {
      const cz = czP + b.shiftAlongStreet;
      footprint = { minX: parcel.minX + sb, maxX: parcel.minX + sb + d, minZ: cz - w / 2, maxZ: cz + w / 2 };
    }
  }
  const center = [(footprint.minX + footprint.maxX) / 2, (footprint.minZ + footprint.maxZ) / 2];
  const off = fam.doorOffset;
  let door;
  if (fe === 'south') door = [center[0] + off, footprint.maxZ];
  else if (fe === 'north') door = [center[0] + off, footprint.minZ];
  else if (fe === 'east') door = [footprint.maxX, center[1] + off];
  else door = [footprint.minX, center[1] + off];

  const pathHalfW = b.family === 'shopfront' ? 1.0 : 0.7;
  let gatePoint;
  let frontPath;
  if (b.id === 'M01') {
    door = [104.0, 38.0];
    gatePoint = [104.0, 56.75];
    frontPath = { minX: 102.25, maxX: 105.75, minZ: 38.0, maxZ: 56.75 };
  } else {
    const edgeCoord = roadEdgeForParcel(parcel, fx);
    if (fe === 'south') {
      gatePoint = [door[0], edgeCoord];
      frontPath = { minX: door[0] - pathHalfW, maxX: door[0] + pathHalfW, minZ: door[1], maxZ: edgeCoord };
    } else if (fe === 'north') {
      gatePoint = [door[0], edgeCoord];
      frontPath = { minX: door[0] - pathHalfW, maxX: door[0] + pathHalfW, minZ: edgeCoord, maxZ: door[1] };
    } else if (fe === 'east') {
      gatePoint = [edgeCoord, door[1]];
      frontPath = { minX: door[0], maxX: edgeCoord, minZ: door[1] - pathHalfW, maxZ: door[1] + pathHalfW };
    } else {
      gatePoint = [edgeCoord, door[1]];
      frontPath = { minX: edgeCoord, maxX: door[0], minZ: door[1] - pathHalfW, maxZ: door[1] + pathHalfW };
    }
  }

  const additionsForState = (stateId) => {
    const s = fx.lifecycleStates[stateId];
    const out = {};
    if (s.additions.includes('side_extension')) {
      if (fe === 'south' || fe === 'north') {
        out.side_extension = { minX: footprint.maxX, maxX: footprint.maxX + 3.5, minZ: center[1] - 3.0, maxZ: center[1] + 3.0 };
      } else {
        out.side_extension = { minX: center[0] - 3.0, maxX: center[0] + 3.0, minZ: footprint.maxZ, maxZ: footprint.maxZ + 3.5 };
      }
    }
    if (s.additions.includes('porch')) {
      if (fe === 'south') out.porch = { minX: door[0] - 1.2, maxX: door[0] + 1.2, minZ: door[1], maxZ: door[1] + 1.6 };
      else if (fe === 'north') out.porch = { minX: door[0] - 1.2, maxX: door[0] + 1.2, minZ: door[1] - 1.6, maxZ: door[1] };
      else if (fe === 'east') out.porch = { minX: door[0], maxX: door[0] + 1.6, minZ: door[1] - 1.2, maxZ: door[1] + 1.2 };
      else out.porch = { minX: door[0] - 1.6, maxX: door[0], minZ: door[1] - 1.2, maxZ: door[1] + 1.2 };
    }
    if (s.additions.includes('dormer')) {
      if (fe === 'south') out.dormer = { minX: center[0] - 1.1, maxX: center[0] + 1.1, minZ: footprint.maxZ - 2.4, maxZ: footprint.maxZ - 0.5 };
      else if (fe === 'north') out.dormer = { minX: center[0] - 1.1, maxX: center[0] + 1.1, minZ: footprint.minZ + 0.5, maxZ: footprint.minZ + 2.4 };
      else if (fe === 'east') out.dormer = { minX: footprint.maxX - 2.4, maxX: footprint.maxX - 0.5, minZ: center[1] - 1.1, maxZ: center[1] + 1.1 };
      else out.dormer = { minX: footprint.minX + 0.5, maxX: footprint.minX + 2.4, minZ: center[1] - 1.1, maxZ: center[1] + 1.1 };
    }
    if (s.additions.includes('garden_shed')) {
      if (fe === 'south') out.garden_shed = { minX: parcel.minX + 1.5, maxX: parcel.minX + 4.3, minZ: parcel.minZ + 1.8, maxZ: parcel.minZ + 4.0 };
      else if (fe === 'north') out.garden_shed = { minX: parcel.minX + 1.5, maxX: parcel.minX + 4.3, minZ: parcel.maxZ - 4.0, maxZ: parcel.maxZ - 1.8 };
      else if (fe === 'east') out.garden_shed = { minX: parcel.minX + 1.8, maxX: parcel.minX + 4.0, minZ: parcel.minZ + 1.5, maxZ: parcel.minZ + 4.3 };
      else out.garden_shed = { minX: parcel.maxX - 4.0, maxX: parcel.maxX - 1.8, minZ: parcel.minZ + 1.5, maxZ: parcel.minZ + 4.3 };
    }
    return out;
  };

  return { id: b.id, parcelId: b.parcelId, parcel, frontEdge: fe, footprint, center, door, frontPath, gatePoint, additionsForState };
}

export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) inside = !inside;
  }
  return inside;
}

export function pointInRect(x, z, r, eps = 0) {
  return x >= r.minX - eps && x <= r.maxX + eps && z >= r.minZ - eps && z <= r.maxZ + eps;
}
