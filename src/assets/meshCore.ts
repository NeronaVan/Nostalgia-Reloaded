import * as THREE from 'three';

/**
 * Smooth organic mesh builders shared by the articulated unit rigs.
 * All builders emit an interleaved Float32Array with 11 floats per vertex:
 *   position(3), normal(3), color(3, sRGB ambient-occlusion tint), uv(2)
 * Use {@link toBufferGeometry} to convert into a THREE.BufferGeometry.
 */

export type Vec3 = [number, number, number];
export const FLOATS_PER_VERTEX = 11;

/** Generic smooth-shaded grid mesh. pts[r][i] = point, cols[r] = row color, centers[r] = row center (orients normals outward). */
export function gridMeshVerts(pts: Vec3[][], cols: Vec3[], centers: Vec3[]): Float32Array {
  const R = pts.length;
  const C = pts[0].length;
  const nrm: Vec3[][] = pts.map((row) => row.map(() => [0, 0, 0] as Vec3));
  const acc = (r0: number, i0: number, r1: number, i1: number, r2: number, i2: number) => {
    const a = pts[r0][i0];
    const b = pts[r1][i1];
    const c = pts[r2][i2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const [r, i] of [[r0, i0], [r1, i1], [r2, i2]]) {
      const n = nrm[r][i];
      n[0] += nx; n[1] += ny; n[2] += nz;
    }
  };
  for (let r = 0; r < R - 1; r++) {
    for (let i = 0; i < C - 1; i++) {
      acc(r, i, r, i + 1, r + 1, i + 1);
      acc(r, i, r + 1, i + 1, r + 1, i);
    }
  }
  // Weld the seam of closed rings so the shading is continuous
  for (let r = 0; r < R; r++) {
    const a = pts[r][0];
    const b = pts[r][C - 1];
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-5) {
      for (let k = 0; k < 3; k++) {
        const s = nrm[r][0][k] + nrm[r][C - 1][k];
        nrm[r][0][k] = s;
        nrm[r][C - 1][k] = s;
      }
    }
  }
  let facing = 0;
  for (let r = 0; r < R; r++) {
    for (let i = 0; i < C; i++) {
      const n = nrm[r][i];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      n[0] /= l; n[1] /= l; n[2] /= l;
      const p = pts[r][i];
      const c = centers[r];
      facing += n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) + n[2] * (p[2] - c[2]);
    }
  }
  const flip = facing < 0 ? -1 : 1;
  const out = new Float32Array((R - 1) * (C - 1) * 6 * FLOATS_PER_VERTEX);
  let o = 0;
  const emit = (r: number, i: number) => {
    const p = pts[r][i];
    const n = nrm[r][i];
    const c = cols[r] || [1, 1, 1];
    out[o++] = p[0]; out[o++] = p[1]; out[o++] = p[2];
    out[o++] = n[0] * flip; out[o++] = n[1] * flip; out[o++] = n[2] * flip;
    out[o++] = c[0]; out[o++] = c[1]; out[o++] = c[2];
    out[o++] = i / (C - 1); out[o++] = r / (R - 1);
  };
  for (let r = 0; r < R - 1; r++) {
    for (let i = 0; i < C - 1; i++) {
      emit(r, i); emit(r, i + 1); emit(r + 1, i + 1);
      emit(r, i); emit(r + 1, i + 1); emit(r + 1, i);
    }
  }
  return out;
}

export function concatF32(...arrs: Float32Array[]): Float32Array {
  let n = 0;
  for (const a of arrs) n += a.length;
  const out = new Float32Array(n);
  let o = 0;
  for (const a of arrs) {
    out.set(a, o);
    o += a.length;
  }
  return out;
}

export interface LoftRing {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  frontBulge?: number;
  backHump?: number;
  tiltX?: number;
  col?: Vec3;
}

/**
 * Smoothly lofts sculpted elliptical rings along a 3D spine with smooth vertex normals.
 * Optional arc [a0, a1] builds an open surface (e.g. an open-front vest).
 */
export function createLoftedVerts(rings: LoftRing[], segs = 12, arc?: [number, number]): Float32Array {
  const a0 = arc ? arc[0] : 0;
  const a1 = arc ? arc[1] : Math.PI * 2;
  const pts: Vec3[][] = [];
  const cols: Vec3[] = [];
  const centers: Vec3[] = [];
  for (const rg of rings) {
    const row: Vec3[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (a1 - a0) * (i / segs);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      let px = ca * rg.rx;
      let py = 0;
      let pz = sa * rg.rz;
      if (rg.frontBulge && sa > 0) pz += sa * rg.frontBulge;
      if (rg.backHump && sa < 0) pz += sa * rg.backHump;
      if (rg.tiltX) {
        const ct = Math.cos(rg.tiltX);
        const st = Math.sin(rg.tiltX);
        const ny = py * ct - pz * st;
        const nz = py * st + pz * ct;
        py = ny;
        pz = nz;
      }
      row.push([rg.x + px, rg.y + py, rg.z + pz]);
    }
    pts.push(row);
    cols.push(rg.col || [1, 1, 1]);
    centers.push([rg.x, rg.y, rg.z]);
  }
  return gridMeshVerts(pts, cols, centers);
}

export interface TubePoint {
  p: Vec3;
  /** radius along N */
  a: number;
  /** radius along B (defaults to a) */
  b?: number;
  /** preferred N direction */
  n?: Vec3;
  col?: Vec3;
}

/** Smooth tube along an arbitrary 3D path (parallel-transport frames). */
export function createTubeVerts(path: TubePoint[], segs = 12): Float32Array {
  const P = path.length;
  const pts: Vec3[][] = [];
  const cols: Vec3[] = [];
  const centers: Vec3[] = [];
  const gT: Vec3 = [path[P - 1].p[0] - path[0].p[0], path[P - 1].p[1] - path[0].p[1], path[P - 1].p[2] - path[0].p[2]];
  let prevN: Vec3 | null = null;
  for (let i = 0; i < P; i++) {
    const p = path[i].p;
    const pa = path[Math.max(0, i - 1)].p;
    const pb = path[Math.min(P - 1, i + 1)].p;
    let T: Vec3 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    let tl = Math.hypot(T[0], T[1], T[2]);
    if (tl < 1e-6) {
      T = [gT[0], gT[1], gT[2]];
      tl = Math.hypot(T[0], T[1], T[2]) || 1;
    }
    T = [T[0] / tl, T[1] / tl, T[2] / tl];
    const pn = path[i].n;
    let N: Vec3 = pn
      ? [pn[0], pn[1], pn[2]]
      : prevN
        ? [prevN[0], prevN[1], prevN[2]]
        : Math.abs(T[1]) < 0.95
          ? [0, 1, 0]
          : [1, 0, 0];
    let d = N[0] * T[0] + N[1] * T[1] + N[2] * T[2];
    N = [N[0] - T[0] * d, N[1] - T[1] * d, N[2] - T[2] * d];
    let nl = Math.hypot(N[0], N[1], N[2]);
    if (nl < 1e-5) {
      N = Math.abs(T[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      d = N[0] * T[0] + N[1] * T[1] + N[2] * T[2];
      N = [N[0] - T[0] * d, N[1] - T[1] * d, N[2] - T[2] * d];
      nl = Math.hypot(N[0], N[1], N[2]);
    }
    N = [N[0] / nl, N[1] / nl, N[2] / nl];
    const B: Vec3 = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]];
    prevN = N;
    const ra = path[i].a;
    const rb = path[i].b !== undefined ? (path[i].b as number) : ra;
    const row: Vec3[] = [];
    for (let k = 0; k <= segs; k++) {
      const ang = (k / segs) * Math.PI * 2;
      const c = Math.cos(ang) * ra;
      const s = Math.sin(ang) * rb;
      row.push([p[0] + N[0] * c + B[0] * s, p[1] + N[1] * c + B[1] * s, p[2] + N[2] * c + B[2] * s]);
    }
    pts.push(row);
    cols.push(path[i].col || [1, 1, 1]);
    centers.push(p);
  }
  return gridMeshVerts(pts, cols, centers);
}

/** Row for vertical limb tubes: [y, radiusX, radiusZ?, zOffset?, xOffset?, col?] */
export type TubeYRow = [number, number, number?, number?, number?, Vec3?];

/** Vertical limb tube (top -> bottom). */
export function tubeY(rows: TubeYRow[], segs = 14): Float32Array {
  return createTubeVerts(
    rows.map((s) => ({
      p: [s[4] || 0, s[0], s[3] || 0] as Vec3,
      a: s[1],
      b: s[2] !== undefined ? s[2] : s[1],
      n: [1, 0, 0] as Vec3,
      col: s[5],
    })),
    segs
  );
}

/** Closed torus-like ring in the XZ plane. */
export function ringTube(rx: number, rz: number, r: number, n = 28, segs = 8): Float32Array {
  const path: TubePoint[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    path.push({ p: [Math.cos(a) * rx, 0, Math.sin(a) * rz], a: r, b: r, n: [0, 1, 0] });
  }
  return createTubeVerts(path, segs);
}

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/**
 * Converts an 11-float interleaved vertex array into a non-indexed BufferGeometry
 * (position, normal, color [converted sRGB -> linear], uv). Triangle winding is
 * re-oriented to agree with the supplied smooth normals so FrontSide culling works.
 */
export function toBufferGeometry(data: Float32Array): THREE.BufferGeometry {
  const count = data.length / FLOATS_PER_VERTEX;
  const pos = new Float32Array(count * 3);
  const nrm = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  for (let v = 0; v < count; v++) {
    const o = v * FLOATS_PER_VERTEX;
    pos[v * 3] = data[o]; pos[v * 3 + 1] = data[o + 1]; pos[v * 3 + 2] = data[o + 2];
    nrm[v * 3] = data[o + 3]; nrm[v * 3 + 1] = data[o + 4]; nrm[v * 3 + 2] = data[o + 5];
    col[v * 3] = srgbToLinear(data[o + 6]); col[v * 3 + 1] = srgbToLinear(data[o + 7]); col[v * 3 + 2] = srgbToLinear(data[o + 8]);
    uv[v * 2] = data[o + 9]; uv[v * 2 + 1] = data[o + 10];
  }
  // Fix winding per triangle (geometric normal must agree with the averaged vertex normals)
  const swap = (arr: Float32Array, a: number, b: number, n: number) => {
    for (let k = 0; k < n; k++) {
      const t = arr[a * n + k];
      arr[a * n + k] = arr[b * n + k];
      arr[b * n + k] = t;
    }
  };
  for (let t = 0; t + 2 < count; t += 3) {
    const a = t * 3, b = (t + 1) * 3, c = (t + 2) * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    const sx = nrm[a] + nrm[b] + nrm[c], sy = nrm[a + 1] + nrm[b + 1] + nrm[c + 1], sz = nrm[a + 2] + nrm[b + 2] + nrm[c + 2];
    if (gx * sx + gy * sy + gz * sz < 0) {
      swap(pos, t + 1, t + 2, 3);
      swap(nrm, t + 1, t + 2, 3);
      swap(col, t + 1, t + 2, 3);
      swap(uv, t + 1, t + 2, 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  return geo;
}
