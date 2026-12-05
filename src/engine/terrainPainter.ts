import * as THREE from 'three';

/**
 * Full-map hand-painted ground texture + tileable detail noise.
 * One big painted picture across the whole map (no repeating squares), generated from the
 * map's tile / height data: domain-warped tile blending, large noise patches, dry vs lush grass,
 * dirt clearings, sandy shores, wet ground under water, rock strata on slopes, plus painterly
 * strokes (grass tufts, flowers, pebbles, sand grains, rock cracks).
 */

const NOISE_PERM = (() => {
  const p = new Uint8Array(512);
  let s = 1337;
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  return p;
})();

export function vnoise(x: number, y: number, period = 0): number {
  let ix = Math.floor(x);
  let iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  let ix1 = ix + 1;
  let iy1 = iy + 1;
  if (period) {
    ix = ((ix % period) + period) % period;
    iy = ((iy % period) + period) % period;
    ix1 = (ix + 1) % period;
    iy1 = (iy + 1) % period;
  }
  const P = NOISE_PERM;
  const a = P[(P[ix & 255] + iy) & 255];
  const b = P[(P[ix1 & 255] + iy) & 255];
  const c = P[(P[ix & 255] + iy1) & 255];
  const d = P[(P[ix1 & 255] + iy1) & 255];
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) / 255;
}

function fbm(x: number, y: number, oct: number): number {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  let n = 0;
  for (let o = 0; o < oct; o++) {
    s += vnoise(x * f + o * 17.3, y * f + o * 9.1) * amp;
    n += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return s / n;
}

interface NoiseLayers {
  S: number;
  macro: Float32Array;
  mid: Float32Array;
  fine: Float32Array;
  wx: Float32Array;
  wy: Float32Array;
}
let noiseLayers: NoiseLayers | null = null;

function ensureNoiseLayers(S: number): NoiseLayers {
  if (noiseLayers && noiseLayers.S === S) return noiseLayers;
  const N = S * S;
  const L: NoiseLayers = { S, macro: new Float32Array(N), mid: new Float32Array(N), fine: new Float32Array(N), wx: new Float32Array(N), wy: new Float32Array(N) };
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const u = px / S;
      const i = py * S + px;
      L.macro[i] = fbm(u * 5, v * 5, 4);
      L.mid[i] = fbm(u * 19 + 5.2, v * 19 + 1.7, 3);
      L.fine[i] = vnoise(u * 150, v * 150) * 0.55 + vnoise(u * 320 + 3.1, v * 320 + 7.7) * 0.45;
      L.wx[i] = fbm(u * 7 + 11.0, v * 7 + 3.0, 2);
      L.wy[i] = fbm(u * 7 + 41.0, v * 7 + 29.0, 2);
    }
  }
  noiseLayers = L;
  return L;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export interface TerrainPaintInput {
  /** grid width / height in vertices (tiles) */
  W: number;
  H: number;
  /** world size of one grid cell */
  cellW: number;
  /** smooth height sampler in grid coordinates (world units) */
  sampleHeight: (fx: number, fy: number) => number;
  /** per-cell base tile color, 0..1 display space, length W*H*3 */
  tileRgb: Float32Array;
}

/** Paints the full-map ground picture into `canvas` (S x S). Canvas row 0 = grid row 0. */
export function paintTerrainCanvas(canvas: HTMLCanvasElement, S: number, inp: TerrainPaintInput): void {
  const { W: DW, H: DH, cellW, sampleHeight, tileRgb } = inp;
  const L = ensureNoiseLayers(S);
  if (canvas.width !== S) canvas.width = S;
  if (canvas.height !== S) canvas.height = S;
  const g = canvas.getContext('2d');
  if (!g) return;
  const img = g.createImageData(S, S);
  const d = img.data;

  // Height + slope on a coarse grid, bilinearly upsampled
  const HS = (S >> 2) + 1;
  const hA = new Float32Array(HS * HS);
  const sA = new Float32Array(HS * HS);
  for (let j = 0; j < HS; j++) {
    for (let i = 0; i < HS; i++) {
      const fx = (i / (HS - 1)) * (DW - 1);
      const fy = (j / (HS - 1)) * (DH - 1);
      const e = 0.08;
      hA[j * HS + i] = sampleHeight(fx, fy);
      const dx = sampleHeight(fx + e, fy) - sampleHeight(fx - e, fy);
      const dy = sampleHeight(fx, fy + e) - sampleHeight(fx, fy - e);
      sA[j * HS + i] = Math.hypot(dx, dy) / (2 * e * cellW);
    }
  }

  const cat = new Uint8Array(S * S);
  for (let py = 0; py < S; py++) {
    const v = py / (S - 1);
    const gyf = v * (HS - 1);
    const gy0 = Math.min(HS - 2, gyf | 0);
    const gty = gyf - gy0;
    for (let px = 0; px < S; px++) {
      const idx = py * S + px;
      const u = px / (S - 1);
      const gxf = u * (HS - 1);
      const gx0 = Math.min(HS - 2, gxf | 0);
      const gtx = gxf - gx0;
      const k00 = gy0 * HS + gx0;
      const h = (hA[k00] * (1 - gtx) + hA[k00 + 1] * gtx) * (1 - gty) + (hA[k00 + HS] * (1 - gtx) + hA[k00 + HS + 1] * gtx) * gty;
      const slope = (sA[k00] * (1 - gtx) + sA[k00 + 1] * gtx) * (1 - gty) + (sA[k00 + HS] * (1 - gtx) + sA[k00 + HS + 1] * gtx) * gty;
      const m = L.macro[idx];
      const md = L.mid[idx];
      const fn = L.fine[idx];

      // Organic (domain-warped, noise-sharpened) blending between map tiles
      const fx = Math.max(0, Math.min(DW - 1.001, u * (DW - 1) + (L.wx[idx] - 0.5) * 1.7));
      const fy = Math.max(0, Math.min(DH - 1.001, v * (DH - 1) + (L.wy[idx] - 0.5) * 1.7));
      const x0 = fx | 0;
      const y0 = fy | 0;
      const shp = (md - 0.5) * 0.7;
      let tx = Math.max(0, Math.min(1, (fx - x0 - 0.5) * 1.8 + 0.5 + shp));
      tx = tx * tx * (3 - 2 * tx);
      let ty = Math.max(0, Math.min(1, (fy - y0 - 0.5) * 1.8 + 0.5 - shp));
      ty = ty * ty * (3 - 2 * ty);
      const x1 = Math.min(DW - 1, x0 + 1);
      const y1 = Math.min(DH - 1, y0 + 1);
      const i00 = (y0 * DW + x0) * 3;
      const i10 = (y0 * DW + x1) * 3;
      const i01 = (y1 * DW + x0) * 3;
      const i11 = (y1 * DW + x1) * 3;
      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;
      let r = tileRgb[i00] * w00 + tileRgb[i10] * w10 + tileRgb[i01] * w01 + tileRgb[i11] * w11;
      let gg = tileRgb[i00 + 1] * w00 + tileRgb[i10 + 1] * w10 + tileRgb[i01 + 1] * w01 + tileRgb[i11 + 1] * w11;
      let b = tileRgb[i00 + 2] * w00 + tileRgb[i10 + 2] * w10 + tileRgb[i01 + 2] * w01 + tileRgb[i11 + 2] * w11;

      // Large painted light/dark patches
      const shade = 0.8 + 0.4 * m;
      r *= shade; gg *= shade; b *= shade;
      const green = Math.max(0, Math.min(1, (gg - r) * 6));
      // Dry yellowish meadow vs lush dark grass
      const dry = smoothstep(0.52, 0.78, md) * 0.42 * green;
      r += (0.64 - r) * dry; gg += (0.6 - gg) * dry; b += (0.28 - b) * dry;
      const lush = smoothstep(0.42, 0.18, md) * 0.38 * green;
      r += (0.15 - r) * lush; gg += (0.33 - gg) * lush; b += (0.11 - b) * lush;
      // Occasional bare dirt clearings inside grass
      const patch = smoothstep(0.64, 0.73, m * 0.6 + md * 0.4) * green * 0.85;
      r += (0.47 - r) * patch; gg += (0.37 - gg) * patch; b += (0.23 - b) * patch;
      // Sandy beaches along the water line
      const sandK = (1 - smoothstep(-0.15, 0.55 + (md - 0.5) * 0.5, h)) * 0.85;
      r += (0.79 - r) * sandK; gg += (0.69 - gg) * sandK; b += (0.47 - b) * sandK;
      // Wet, darker ground under water
      const deep = smoothstep(-0.45, -1.4, h);
      r += (0.2 - r) * deep; gg += (0.27 - gg) * deep; b += (0.24 - b) * deep;
      // Rocky cliffs with layered strata on steep slopes
      const rockK = smoothstep(0.3, 0.6, slope + (fn - 0.5) * 0.18);
      const strata = 0.8 + 0.24 * Math.sin(h * 7.5 + md * 5.0) + (fn - 0.5) * 0.12;
      r += (0.47 * strata - r) * rockK; gg += (0.42 * strata - gg) * rockK; b += (0.35 * strata - b) * rockK;
      // Fine painterly grain
      const grain = 0.9 + 0.2 * fn;
      const o4 = idx * 4;
      d[o4] = Math.min(255, r * grain * 255);
      d[o4 + 1] = Math.min(255, gg * grain * 255);
      d[o4 + 2] = Math.min(255, b * grain * 255);
      d[o4 + 3] = 255;
      cat[idx] = rockK > 0.5 ? 3 : deep > 0.5 ? 4 : sandK > 0.45 ? 2 : patch > 0.45 || green < 0.25 ? 1 : 0;
    }
  }
  g.putImageData(img, 0, 0);

  // Hand-painted detail strokes: grass tufts, flowers, pebbles, sand grains, rock cracks
  let s = 9001;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const k = S / 1024;
  const count = Math.floor((S * S) / 75);
  g.lineCap = 'round';
  const flowers = ['#f4e36b', '#ffffff', '#c9a0ff', '#ff9d6b'];
  for (let n = 0; n < count; n++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const c = cat[(y | 0) * S + (x | 0)];
    if (c === 0) {
      g.strokeStyle = rnd() > 0.45 ? 'rgba(200,226,126,0.30)' : 'rgba(26,56,18,0.30)';
      g.lineWidth = 0.9 * k + 0.4;
      g.beginPath();
      for (let q = 0; q < 3; q++) {
        const a = -Math.PI / 2 + (rnd() - 0.5) * 1.5;
        const l = (1.4 + rnd() * 2.6) * k;
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      }
      g.stroke();
      if (rnd() < 0.018) {
        g.fillStyle = flowers[(rnd() * 4) | 0];
        g.fillRect(x, y, 1.4 * k + 0.4, 1.4 * k + 0.4);
      }
    } else if (c === 1) {
      if (rnd() < 0.5) continue;
      const pr = (0.8 + rnd() * 1.6) * k;
      g.fillStyle = rnd() > 0.5 ? 'rgba(70,56,40,0.45)' : 'rgba(150,130,104,0.45)';
      g.beginPath();
      g.ellipse(x, y, pr * 1.3, pr, rnd() * 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(232,214,182,0.35)';
      g.fillRect(x - pr * 0.4, y - pr * 0.5, pr * 0.6, pr * 0.4);
    } else if (c === 2) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,240,200,0.35)' : 'rgba(120,96,60,0.25)';
      g.fillRect(x, y, 1.0 * k + 0.3, 1.0 * k + 0.3);
    } else if (c === 3) {
      if (rnd() < 0.6) continue;
      g.strokeStyle = 'rgba(34,28,22,0.40)';
      g.lineWidth = 0.8 * k + 0.3;
      g.beginPath();
      g.moveTo(x, y);
      let cx = x;
      let cy = y;
      for (let q = 0; q < 3; q++) {
        cx += (rnd() - 0.5) * 6 * k;
        cy += (rnd() - 0.2) * 5 * k;
        g.lineTo(cx, cy);
      }
      g.stroke();
    }
  }
}

let detailTexture: THREE.CanvasTexture | null = null;

/** Tileable fine detail noise (sampled at 2 scales/rotations in world space -> no visible repeat). */
export function getDetailNoiseTexture(): THREE.CanvasTexture {
  if (detailTexture) return detailTexture;
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = vnoise(x / 8, y / 8, 32) * 0.45 + vnoise(x / 4, y / 4, 64) * 0.35 + vnoise(x / 2, y / 2, 128) * 0.2;
      const val = Math.max(0, Math.min(255, n * 255));
      const o = (y * S + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = val;
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  detailTexture = tex;
  return tex;
}
