import * as THREE from 'three';
import {
  concatF32,
  createLoftedVerts,
  createTubeVerts,
  gridMeshVerts,
  ringTube,
  toBufferGeometry,
  tubeY,
  type LoftRing,
  type TubePoint,
  type TubeYRow,
  type Vec3,
} from './meshCore';

/**
 * Smooth organic body parts for the articulated worker rig (Peon silhouette; other
 * factions reuse the same parts with their own colors). Units: ~1.7 world units tall.
 */

const AO = (k: number): Vec3 => [k, k, k];

export function createSmoothSphereVerts(segs = 18, rings = 12, hemi = false): Float32Array {
  const rs: LoftRing[] = [];
  const maxPhi = hemi ? Math.PI / 2 : Math.PI;
  for (let j = 0; j <= rings; j++) {
    const ph = (j / rings) * maxPhi;
    rs.push({ x: 0, y: Math.cos(ph) * 0.5, z: 0, rx: Math.max(0.0005, Math.sin(ph) * 0.5), rz: Math.max(0.0005, Math.sin(ph) * 0.5) });
  }
  if (hemi) rs.push({ x: 0, y: 0, z: 0, rx: 0.0005, rz: 0.0005, col: [0.7, 0.7, 0.7] });
  return createLoftedVerts(rs, segs);
}

/** Ragged double-sided cloth flap hanging down from y=0 */
function createClothVerts(w: number, len: number, curve: number): Float32Array {
  const cols = 6;
  const rows = 5;
  const pts: Vec3[][] = [];
  const cl: Vec3[] = [];
  const centers: Vec3[] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const y = -len * v;
    const row: Vec3[] = [];
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const x = (u - 0.5) * w * (1 - 0.16 * v);
      const yy = r === rows ? y - (c % 2 ? 0.035 : 0) : y;
      const z = curve * Math.cos((u - 0.5) * Math.PI) + 0.012 * Math.sin(v * 3.1 + u * 2.0);
      row.push([x, yy, z]);
    }
    pts.push(row);
    cl.push(AO(0.78 + 0.22 * v));
    centers.push([0, y, -1]);
  }
  const front = gridMeshVerts(pts, cl, centers);
  const back = new Float32Array(front.length);
  for (let i = 0; i < front.length; i += 11) {
    back.set(front.subarray(i, i + 11), i);
    back[i + 2] -= 0.006;
    back[i + 3] *= -1; back[i + 4] *= -1; back[i + 5] *= -1;
    back[i + 6] *= 0.8; back[i + 7] *= 0.8; back[i + 8] *= 0.8;
  }
  return concatF32(front, back);
}

/** Smooth beveled crescent axe blade in the YZ plane (cutting edge toward +Z) */
function createAxeBladeVerts(): Float32Array {
  const N = 24;
  const pts: Vec3[][] = [];
  const cols: Vec3[] = [];
  const centers: Vec3[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const th = -1.25 + 2.5 * t;
    const sn = Math.sin(th);
    const cs = Math.cos(th);
    const C: Vec3 = [0, 0.46 * sn, 0.1 + 0.34 * cs];
    const I: Vec3 = [0, 0.2 * sn, 0.03 + 0.05 * cs];
    const M: Vec3 = [0, I[1] + (C[1] - I[1]) * 0.62, I[2] + (C[2] - I[2]) * 0.62];
    const thI = 0.008 + 0.05 * Math.pow(Math.sin(Math.PI * t), 0.6);
    const thM = thI * 0.55;
    const thC = 0.003;
    pts.push([
      [thI, I[1], I[2]],
      [thM, M[1], M[2]],
      [thC, C[1], C[2]],
      [-thC, C[1], C[2]],
      [-thM, M[1], M[2]],
      [-thI, I[1], I[2]],
      [thI, I[1], I[2]],
    ]);
    cols.push([1, 1, 1]);
    centers.push([0, (I[1] + C[1]) * 0.5, (I[2] + C[2]) * 0.5]);
  }
  return gridMeshVerts(pts, cols, centers);
}

/** Feathered wing: curved leading bone + fan of tapered feathers (extends toward +X) */
function createFeatherWingVerts(): Float32Array {
  const parts: Float32Array[] = [];
  const bone = (s: number): Vec3 => [s * 1.0, 0.4 * Math.sin(s * Math.PI * 0.55), -0.17 * s];
  const bp: TubePoint[] = [];
  for (let i = 0; i <= 8; i++) {
    const s = i / 8;
    bp.push({ p: bone(s), a: 0.042 * (1 - s * 0.85), b: 0.042 * (1 - s * 0.85) });
  }
  parts.push(createTubeVerts(bp, 8));
  const F = 7;
  for (let f = 0; f < F; f++) {
    const s = 0.18 + 0.82 * (f / (F - 1));
    const root = bone(s);
    let dx = 0.22 + 0.55 * s;
    let dy = -1.0;
    let dz = -0.12;
    const dl = Math.hypot(dx, dy, dz);
    dx /= dl; dy /= dl; dz /= dl;
    const L = 0.28 + 0.42 * s;
    const fp: TubePoint[] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const bend = 0.1 * t * t;
      fp.push({
        p: [root[0] + dx * L * t + bend, root[1] + dy * L * t, root[2] + dz * L * t - 0.01 * f],
        a: 0.012,
        b: Math.max(0.004, 0.065 * (1 - t * t) + 0.012 * (1 - t)),
        n: [0, 0, 1],
        col: AO(0.86 + 0.14 * t),
      });
    }
    parts.push(createTubeVerts(fp, 8));
  }
  return concatF32(...parts);
}

export type PeonPartName =
  | 'sSphere' | 'sDome'
  | 'pTorso' | 'pVest' | 'pPelvis' | 'pBelt' | 'pThigh' | 'pShin' | 'pFoot'
  | 'pUpperArm' | 'pForearm' | 'pBracer' | 'pFist' | 'pBand'
  | 'pHead' | 'pBrow' | 'pMouth' | 'pTusk' | 'pEar'
  | 'pHaft' | 'pPick' | 'pAxe' | 'pShield' | 'pRim' | 'pHorn' | 'pWing' | 'pCloth';

function buildPeonVerts(): Record<PeonPartName, Float32Array> {
  const M = {} as Record<PeonPartName, Float32Array>;
  M.sSphere = createSmoothSphereVerts(18, 12, false);
  M.sDome = createSmoothSphereVerts(20, 8, true);
  // Hunched barrel torso: pot belly, big pecs, lats, heavy trapezius hump
  M.pTorso = createLoftedVerts([
    { x: 0, y: -0.08, z: 0.0, rx: 0.235, rz: 0.19, col: AO(0.78) },
    { x: 0, y: 0.02, z: 0.01, rx: 0.265, rz: 0.215, frontBulge: 0.03, col: AO(0.86) },
    { x: 0, y: 0.14, z: 0.02, rx: 0.3, rz: 0.235, frontBulge: 0.05, col: AO(0.93) },
    { x: 0, y: 0.26, z: 0.01, rx: 0.35, rz: 0.245, frontBulge: 0.065, backHump: 0.05, col: AO(1.0) },
    { x: 0, y: 0.36, z: -0.01, rx: 0.39, rz: 0.245, frontBulge: 0.05, backHump: 0.09, col: AO(1.0) },
    { x: 0, y: 0.45, z: -0.03, rx: 0.37, rz: 0.225, frontBulge: 0.02, backHump: 0.1, col: AO(0.97) },
    { x: 0, y: 0.52, z: -0.03, rx: 0.27, rz: 0.19, backHump: 0.07, col: AO(0.92) },
    { x: 0, y: 0.58, z: 0.01, rx: 0.14, rz: 0.13, col: AO(0.86) },
    { x: 0, y: 0.62, z: 0.02, rx: 0.1, rz: 0.1, col: AO(0.85) },
    { x: 0, y: 0.64, z: 0.02, rx: 0.02, rz: 0.02, col: AO(0.85) },
  ], 22);
  // Open-front dark leather vest
  M.pVest = createLoftedVerts([
    { x: 0, y: 0.0, z: 0.01, rx: 0.283, rz: 0.233, frontBulge: 0.03, col: AO(0.8) },
    { x: 0, y: 0.14, z: 0.02, rx: 0.318, rz: 0.253, frontBulge: 0.05, col: AO(0.9) },
    { x: 0, y: 0.26, z: 0.01, rx: 0.367, rz: 0.263, frontBulge: 0.065, backHump: 0.055, col: AO(1.0) },
    { x: 0, y: 0.36, z: -0.01, rx: 0.406, rz: 0.263, frontBulge: 0.05, backHump: 0.095, col: AO(1.0) },
    { x: 0, y: 0.45, z: -0.03, rx: 0.386, rz: 0.243, frontBulge: 0.02, backHump: 0.105, col: AO(1.0) },
    { x: 0, y: 0.52, z: -0.03, rx: 0.286, rz: 0.206, backHump: 0.075, col: AO(0.95) },
    { x: 0, y: 0.565, z: 0.0, rx: 0.17, rz: 0.155, col: AO(0.85) },
  ], 22, [Math.PI / 2 + 0.55, Math.PI / 2 - 0.55 + Math.PI * 2]);
  M.pPelvis = createLoftedVerts([
    { x: 0, y: 0.12, z: 0.0, rx: 0.25, rz: 0.205, col: AO(0.9) },
    { x: 0, y: 0.04, z: 0.0, rx: 0.285, rz: 0.23, frontBulge: 0.02, col: AO(1.0) },
    { x: 0, y: -0.05, z: 0.0, rx: 0.3, rz: 0.24, frontBulge: 0.02, col: AO(0.95) },
    { x: 0, y: -0.12, z: 0.0, rx: 0.26, rz: 0.21, col: AO(0.85) },
    { x: 0, y: -0.17, z: 0.0, rx: 0.14, rz: 0.13, col: AO(0.75) },
    { x: 0, y: -0.19, z: 0.0, rx: 0.03, rz: 0.03, col: AO(0.7) },
  ], 20);
  M.pBelt = ringTube(0.278, 0.234, 0.034, 28, 8);
  // Baggy trousers gathered above the knee
  M.pThigh = tubeY([[0.05, 0.1, 0.1], [0.0, 0.145, 0.15], [-0.08, 0.16, 0.165, 0.01], [-0.17, 0.155, 0.16, 0.01], [-0.25, 0.13, 0.135], [-0.3, 0.105, 0.11], [-0.33, 0.05, 0.05], [-0.34, 0.01, 0.01]], 16);
  // Leather-wrapped shin: alternating bands read as wraps
  {
    const rows: TubeYRow[] = [[0.04, 0.02, 0.02, 0, 0, AO(0.8)]];
    for (let i = 0; i <= 11; i++) {
      const y = 0.03 - i * 0.025;
      const k = i / 11;
      const r = 0.095 + 0.016 * Math.sin(Math.min(1, k * 1.6) * Math.PI) - 0.03 * k;
      rows.push([y, r, r * 0.97, -0.012 * Math.sin(k * Math.PI), 0, AO(i % 2 ? 0.74 : 1.0)]);
    }
    rows.push([-0.265, 0.03, 0.03, 0, 0, AO(0.8)]);
    M.pShin = tubeY(rows, 14);
  }
  // Big bare orc foot with toes
  {
    const fp: TubePoint[] = [
      [-0.09, -0.035, 0.01, 0.02], [-0.075, -0.035, 0.045, 0.055], [-0.03, -0.03, 0.06, 0.075], [0.05, -0.04, 0.055, 0.09],
      [0.13, -0.05, 0.042, 0.095], [0.18, -0.055, 0.03, 0.08], [0.2, -0.058, 0.012, 0.045], [0.205, -0.058, 0.002, 0.01],
    ].map((q) => ({ p: [0, q[1], q[0]] as Vec3, a: q[2], b: q[3], n: [0, 1, 0] as Vec3 }));
    const parts = [createTubeVerts(fp, 14)];
    for (const tx of [-0.055, 0.0, 0.055]) {
      const tp: TubePoint[] = [[0.15, 0.003], [0.16, 0.026], [0.2, 0.028], [0.235, 0.02], [0.245, 0.003]].map((q) => ({
        p: [tx, -0.06, q[0]] as Vec3,
        a: q[1] * 0.9,
        b: q[1],
        n: [0, 1, 0] as Vec3,
      }));
      parts.push(createTubeVerts(tp, 8));
    }
    M.pFoot = concatF32(...parts);
  }
  // Arms: deltoid cap -> bicep -> elbow; forearm bulk -> wrist; fist
  M.pUpperArm = tubeY([[0.08, 0.03, 0.03], [0.05, 0.12, 0.12], [0.0, 0.155, 0.15], [-0.07, 0.14, 0.135, 0.012], [-0.14, 0.13, 0.125, 0.02], [-0.21, 0.11, 0.105, 0.01], [-0.27, 0.095, 0.095], [-0.31, 0.07, 0.07], [-0.33, 0.02, 0.02]], 16);
  M.pForearm = tubeY([[0.04, 0.03, 0.03], [0.02, 0.09, 0.09], [-0.03, 0.115, 0.11], [-0.09, 0.125, 0.115, 0.01], [-0.15, 0.11, 0.1], [-0.21, 0.085, 0.08], [-0.25, 0.07, 0.068], [-0.28, 0.03, 0.03]], 16);
  {
    const rows: TubeYRow[] = [];
    for (let i = 0; i <= 7; i++) {
      const k = i / 7;
      const y = -0.095 - k * 0.15;
      const r = 0.137 - 0.05 * k;
      rows.push([y, r, r * 0.93, 0.008, 0, AO(i % 2 ? 0.72 : 1.0)]);
    }
    M.pBracer = tubeY(rows, 14);
  }
  M.pFist = tubeY([[0.01, 0.04, 0.04], [-0.02, 0.075, 0.07], [-0.06, 0.098, 0.088, 0.01], [-0.1, 0.098, 0.088, 0.016], [-0.14, 0.078, 0.072, 0.012], [-0.165, 0.03, 0.03, 0.005]], 14);
  M.pBand = ringTube(0.152, 0.145, 0.024, 24, 8);
  // Head: bald cranium, sloped forehead, heavy brow, jutting underbite jaw
  M.pHead = createLoftedVerts([
    { x: 0, y: -0.02, z: 0.02, rx: 0.1, rz: 0.1, col: AO(0.8) },
    { x: 0, y: 0.04, z: 0.06, rx: 0.19, rz: 0.17, frontBulge: 0.05, col: AO(0.85) },
    { x: 0, y: 0.1, z: 0.08, rx: 0.23, rz: 0.19, frontBulge: 0.09, col: AO(0.95) },
    { x: 0, y: 0.17, z: 0.07, rx: 0.22, rz: 0.2, frontBulge: 0.07, col: AO(1.0) },
    { x: 0, y: 0.23, z: 0.05, rx: 0.205, rz: 0.2, frontBulge: 0.05, col: AO(1.0) },
    { x: 0, y: 0.29, z: 0.03, rx: 0.2, rz: 0.2, frontBulge: 0.06, col: AO(1.0) },
    { x: 0, y: 0.35, z: 0.0, rx: 0.19, rz: 0.19, frontBulge: 0.01, col: AO(1.0) },
    { x: 0, y: 0.41, z: -0.03, rx: 0.16, rz: 0.17, col: AO(1.0) },
    { x: 0, y: 0.46, z: -0.04, rx: 0.1, rz: 0.11, col: AO(0.97) },
    { x: 0, y: 0.49, z: -0.04, rx: 0.02, rz: 0.02, col: AO(0.95) },
  ], 22);
  const hx = (q: number[]): TubePoint => ({ p: [q[0], q[1], q[2]], a: q[3], b: q[4], n: [0, 1, 0] });
  M.pBrow = createTubeVerts([
    [-0.14, 0.292, 0.215, 0.006, 0.006], [-0.13, 0.292, 0.225, 0.022, 0.02], [-0.075, 0.288, 0.272, 0.028, 0.024], [0, 0.272, 0.3, 0.024, 0.022],
    [0.075, 0.288, 0.272, 0.028, 0.024], [0.13, 0.292, 0.225, 0.022, 0.02], [0.14, 0.292, 0.215, 0.006, 0.006],
  ].map(hx), 10);
  M.pMouth = createTubeVerts([
    [-0.14, 0.155, 0.27, 0.004, 0.004], [-0.13, 0.15, 0.29, 0.012, 0.012], [-0.06, 0.143, 0.335, 0.013, 0.013], [0, 0.14, 0.352, 0.013, 0.013],
    [0.06, 0.143, 0.335, 0.013, 0.013], [0.13, 0.15, 0.29, 0.012, 0.012], [0.14, 0.155, 0.27, 0.004, 0.004],
  ].map(hx), 8);
  M.pTusk = createTubeVerts([
    [0, -0.01, 0, 0.004], [0, 0.0, 0, 0.026], [0.008, 0.045, 0.012, 0.022], [0.02, 0.085, 0.012, 0.015], [0.03, 0.11, 0.0, 0.007], [0.034, 0.122, -0.006, 0.001],
  ].map((q) => ({ p: [q[0], q[1], q[2]] as Vec3, a: q[3], b: q[3] })), 10);
  M.pEar = createTubeVerts([
    [0.15, 0.25, 0.03, 0.02, 0.04], [0.17, 0.25, 0.03, 0.025, 0.058], [0.25, 0.265, 0.0, 0.02, 0.07], [0.33, 0.285, -0.05, 0.016, 0.06],
    [0.4, 0.3, -0.1, 0.012, 0.036], [0.45, 0.31, -0.13, 0.006, 0.013], [0.47, 0.315, -0.14, 0.002, 0.002],
  ].map((q) => ({ p: [q[0], q[1], q[2]] as Vec3, a: q[3], b: q[4], n: [0, 0, 1] as Vec3 })), 10);
  // Weapons & gear
  M.pHaft = tubeY([[0.18, 0.006, 0.006], [0.17, 0.033, 0.033], [0.1, 0.03, 0.03], [-0.4, 0.027, 0.027], [-0.84, 0.031, 0.031], [-0.86, 0.022, 0.022], [-0.87, 0.005, 0.005]], 10);
  {
    const spike = (dir: number) =>
      createTubeVerts([
        [0, 0, 0, 0.046, 0.052], [0, 0.01, 0.1, 0.04, 0.046], [0, 0.04, 0.2, 0.03, 0.034], [0, 0.09, 0.3, 0.018, 0.02], [0, 0.14, 0.37, 0.006, 0.007], [0, 0.16, 0.39, 0.001, 0.001],
      ].map((q) => ({ p: [q[0], q[1], q[2] * dir] as Vec3, a: q[3], b: q[4], n: [1, 0, 0] as Vec3 })), 10);
    M.pPick = concatF32(spike(1), spike(-1), tubeY([[0.07, 0.02, 0.02], [0.06, 0.05, 0.05], [-0.06, 0.05, 0.05], [-0.07, 0.02, 0.02]], 10));
  }
  M.pAxe = createAxeBladeVerts();
  M.pShield = createLoftedVerts([
    { x: 0, y: -0.42, z: 0.02, rx: 0.04, rz: 0.03 },
    { x: 0, y: -0.3, z: 0.05, rx: 0.19, rz: 0.06 },
    { x: 0, y: -0.12, z: 0.08, rx: 0.31, rz: 0.08 },
    { x: 0, y: 0.08, z: 0.1, rx: 0.36, rz: 0.09 },
    { x: 0, y: 0.26, z: 0.08, rx: 0.36, rz: 0.075 },
    { x: 0, y: 0.38, z: 0.05, rx: 0.29, rz: 0.05 },
    { x: 0, y: 0.44, z: 0.02, rx: 0.12, rz: 0.03 },
    { x: 0, y: 0.45, z: 0.01, rx: 0.02, rz: 0.02 },
  ], 22);
  M.pRim = ringTube(0.245, 0.255, 0.026, 28, 8);
  M.pHorn = createTubeVerts([
    [0, 0, 0, 0.062], [0.1, 0.04, 0, 0.052], [0.19, 0.12, -0.02, 0.04], [0.24, 0.24, -0.05, 0.028], [0.25, 0.36, -0.08, 0.014], [0.23, 0.44, -0.1, 0.002],
  ].map((q) => ({ p: [q[0], q[1], q[2]] as Vec3, a: q[3], b: q[3] })), 12);
  M.pWing = createFeatherWingVerts();
  M.pCloth = createClothVerts(0.26, 0.3, 0.03);
  return M;
}

let cachedGeos: Record<PeonPartName, THREE.BufferGeometry> | null = null;

/** Shared (cached) BufferGeometries for every peon body part and piece of gear. */
export function getPeonGeometries(): Record<PeonPartName, THREE.BufferGeometry> {
  if (cachedGeos) return cachedGeos;
  const verts = buildPeonVerts();
  const out = {} as Record<PeonPartName, THREE.BufferGeometry>;
  for (const key of Object.keys(verts) as PeonPartName[]) out[key] = toBufferGeometry(verts[key]);
  cachedGeos = out;
  return out;
}
