import * as THREE from 'three';
import { TILE_COLORS } from '../assets/manifest';
import { createTreeMesh } from '../assets/proceduralModels';
import type { NostalgiaMap } from '../w3x/types';
import { getDetailNoiseTexture, paintTerrainCanvas } from './terrainPainter';

export const WC3_TO_WORLD = 1 / 64; // 1 WC3 tile (128 units) = 2 Three.js units

const HEIGHT_SCALE = 0.7;
const IS_MOBILE_UA = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const TERRAIN_TEX_SIZE = IS_MOBILE_UA ? 512 : 1024;
/** World size of one grid cell in the reference preview (detail-noise scale is calibrated to it). */
const PREVIEW_CELL_SIZE = 5;
/** Keep the subdivided terrain mesh light enough for mobile browsers. */
const MAX_TERRAIN_VERTS_PER_SIDE = 400;

// Catmull-Rom interpolation (rounded hills instead of sharp facets)
function crInterp(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

const srgbToLinear = (c: number) => Math.pow(Math.max(0, c), 2.2);

export class TerrainSystem {
  public group = new THREE.Group();
  public mesh!: THREE.Mesh;
  public doodadsGroup = new THREE.Group();
  public map: NostalgiaMap;
  private geo!: THREE.BufferGeometry;
  private width: number;
  private height: number;
  private tileWorldSize: number;
  /** Mesh subdivisions per map cell */
  private sub = 4;
  private vw = 0;
  private vh = 0;
  private terrainCanvas: HTMLCanvasElement | null = null;
  private terrainTex: THREE.CanvasTexture | null = null;
  private lastPaint = -1e9;
  private paintTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(map: NostalgiaMap) {
    this.map = map;
    this.width = map.meta.width;
    this.height = map.meta.height;
    this.tileWorldSize = map.meta.tileSize * WC3_TO_WORLD;
    this.buildTerrain();
    this.buildDoodads();
    this.group.add(this.doodadsGroup);
  }

  public wc3ToWorld(wx: number, wy: number): THREE.Vector3 {
    const x = (wx - this.map.meta.centerX) * WC3_TO_WORLD;
    const z = -(wy - this.map.meta.centerY) * WC3_TO_WORLD;
    const y = this.getHeightAtWorld(x, z);
    return new THREE.Vector3(x, y, z);
  }

  public worldToGrid(x: number, z: number): { gx: number; gy: number } {
    const gx = Math.round(x / this.tileWorldSize);
    const gy = Math.round(-z / this.tileWorldSize);
    return {
      gx: Math.max(0, Math.min(this.width - 1, gx)),
      gy: Math.max(0, Math.min(this.height - 1, gy)),
    };
  }

  /** Raw grid height (world units) with edge clamping. */
  private gH(x: number, y: number): number {
    x = x < 0 ? 0 : x > this.width - 1 ? this.width - 1 : x;
    y = y < 0 ? 0 : y > this.height - 1 ? this.height - 1 : y;
    return (this.map.terrain.heights[y * this.width + x] ?? 0) * HEIGHT_SCALE;
  }

  /** Smooth bicubic (Catmull-Rom) height in grid coordinates — identical to the rendered surface. */
  public sampleHeightGrid(fx: number, fy: number): number {
    const W = this.width;
    const H = this.height;
    if (W < 2 || H < 2) return this.gH(0, 0);
    fx = Math.max(0, Math.min(W - 1, fx));
    fy = Math.max(0, Math.min(H - 1, fy));
    const x1 = Math.min(W - 2, Math.floor(fx));
    const y1 = Math.min(H - 2, Math.floor(fy));
    const tx = fx - x1;
    const ty = fy - y1;
    const row = (y: number) => crInterp(this.gH(x1 - 1, y), this.gH(x1, y), this.gH(x1 + 1, y), this.gH(x1 + 2, y), tx);
    return crInterp(row(y1 - 1), row(y1), row(y1 + 1), row(y1 + 2), ty);
  }

  public getHeightAtWorld(x: number, z: number): number {
    return this.sampleHeightGrid(x / this.tileWorldSize, -z / this.tileWorldSize);
  }

  public getWorldBounds() {
    const w = (this.width - 1) * this.tileWorldSize;
    const h = (this.height - 1) * this.tileWorldSize;
    return { minX: 0, maxX: w, minZ: -h, maxZ: 0, centerX: w / 2, centerZ: -h / 2 };
  }

  private buildTerrain() {
    const w = (this.width - 1) * this.tileWorldSize;
    const h = (this.height - 1) * this.tileWorldSize;

    // Subdivided grid (up to 4x per cell) sampled from the smooth height field
    const maxCells = Math.max(1, Math.max(this.width, this.height) - 1);
    this.sub = Math.max(1, Math.min(4, Math.floor((MAX_TERRAIN_VERTS_PER_SIDE - 1) / maxCells)));
    this.vw = (this.width - 1) * this.sub + 1;
    this.vh = (this.height - 1) * this.sub + 1;
    const count = this.vw * this.vh;

    this.geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    for (let gy = 0; gy < this.vh; gy++) {
      for (let gx = 0; gx < this.vw; gx++) {
        const i = gy * this.vw + gx;
        pos[i * 3] = (gx / this.sub) * this.tileWorldSize;
        pos[i * 3 + 2] = -(gy / this.sub) * this.tileWorldSize;
        uv[i * 2] = gx / (this.vw - 1);
        uv[i * 2 + 1] = gy / (this.vh - 1);
      }
    }
    const quads = (this.vw - 1) * (this.vh - 1);
    const index = count > 65535 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6);
    let o = 0;
    for (let gy = 0; gy < this.vh - 1; gy++) {
      for (let gx = 0; gx < this.vw - 1; gx++) {
        const a = gy * this.vw + gx;
        const b = a + 1;
        const c = a + this.vw + 1;
        const d = a + this.vw;
        index[o++] = a; index[o++] = b; index[o++] = c;
        index[o++] = a; index[o++] = c; index[o++] = d;
      }
    }
    this.geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

    // One full-map hand-painted ground texture (no repeating tiles)
    this.terrainCanvas = document.createElement('canvas');
    this.terrainCanvas.width = TERRAIN_TEX_SIZE;
    this.terrainCanvas.height = TERRAIN_TEX_SIZE;
    const tex = new THREE.CanvasTexture(this.terrainCanvas);
    tex.flipY = false; // canvas row 0 == grid row 0 == uv.v 0
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8; // clamped by three.js to the GPU maximum
    this.terrainTex = tex;

    this.syncGeometryFromData();

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
    });
    // Fine non-repeating world-space detail layer (detail noise sampled at 2 scales / rotations)
    const detailTex = getDetailNoiseTexture();
    const detailScale = PREVIEW_CELL_SIZE / this.tileWorldSize;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDetailTex = { value: detailTex };
      shader.uniforms.uDetailScale = { value: detailScale };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vDetailWP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDetailWP = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uDetailTex;\nuniform float uDetailScale;\nvarying vec2 vDetailWP;')
        .replace(
          '#include <map_fragment>',
          [
            '#include <map_fragment>',
            'vec2 dwp = vDetailWP * uDetailScale;',
            'float dn1 = texture2D(uDetailTex, dwp * 0.23).r;',
            'float dn2 = texture2D(uDetailTex, mat2(0.8, -0.6, 0.6, 0.8) * dwp * 0.71 + 0.37).r;',
            'diffuseColor.rgb *= pow(0.80 + 0.40 * (dn1 * 0.55 + dn2 * 0.45), 2.2);',
          ].join('\n')
        );
    };
    mat.customProgramCacheKey = () => 'nostalgia-terrain-detail-v1';

    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'terrainMesh';
    this.group.add(this.mesh);

    // Subtle translucent water plane for low/water cells
    const hasAnyWater = this.map.terrain.water.some((v) => v === 1);
    if (hasAnyWater) {
      const waterGeo = new THREE.PlaneGeometry(w, h);
      waterGeo.rotateX(-Math.PI / 2);
      waterGeo.translate(w / 2, -0.35, -h / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x246b8f,
        roughness: 0.25,
        metalness: 0.2,
        transparent: true,
        opacity: 0.76,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      this.group.add(waterMesh);
    }
  }

  /** Rebuilds the smooth surface (heights, normals, cavity shading) and repaints the ground texture. */
  public syncGeometryFromData() {
    const VW = this.vw;
    const VH = this.vh;
    const sub = this.sub;
    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    const nrmAttr = this.geo.attributes.normal as THREE.BufferAttribute;
    const colAttr = this.geo.attributes.color as THREE.BufferAttribute;
    const p = pos.array as Float32Array;
    const nrm = nrmAttr.array as Float32Array;
    const col = colAttr.array as Float32Array;
    const stepX = this.tileWorldSize / sub;
    const stepZ = this.tileWorldSize / sub;

    const hs = new Float32Array(VW * VH);
    for (let gy = 0; gy < VH; gy++) {
      for (let gx = 0; gx < VW; gx++) hs[gy * VW + gx] = this.sampleHeightGrid(gx / sub, gy / sub);
    }
    const Hs = (x: number, y: number) => hs[Math.max(0, Math.min(VH - 1, y)) * VW + Math.max(0, Math.min(VW - 1, x))];
    const cav = Math.max(1, Math.round((3 * sub) / 4));
    for (let gy = 0; gy < VH; gy++) {
      for (let gx = 0; gx < VW; gx++) {
        const i = gy * VW + gx;
        p[i * 3 + 1] = hs[i];
        const dhdx = (Hs(gx + 1, gy) - Hs(gx - 1, gy)) / (2 * stepX);
        // grid +y runs toward world -z
        const dhdz = (Hs(gx, gy - 1) - Hs(gx, gy + 1)) / (2 * stepZ);
        let nx = -dhdx;
        let ny = 1;
        let nz = -dhdz;
        const l = Math.hypot(nx, ny, nz);
        nx /= l; ny /= l; nz /= l;
        nrm[i * 3] = nx; nrm[i * 3 + 1] = ny; nrm[i * 3 + 2] = nz;
        // Soft cavity darkening in hollows / under cliffs
        const avg = (Hs(gx - cav, gy) + Hs(gx + cav, gy) + Hs(gx, gy - cav) + Hs(gx, gy + cav)) * 0.25;
        const s = srgbToLinear(Math.max(0.8, Math.min(1.06, 1 + (hs[i] - avg) * 0.18)));
        col[i * 3] = s; col[i * 3 + 1] = s; col[i * 3 + 2] = s;
      }
    }
    pos.needsUpdate = true;
    nrmAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.geo.computeBoundingBox();
    this.geo.computeBoundingSphere();
    this.requestTexturePaint();
  }

  /** Repaints the full-map ground texture (throttled while sculpting / painting with the brush). */
  private requestTexturePaint() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastPaint > 350) {
      this.paintTerrainTexture();
      return;
    }
    if (this.paintTimer) return;
    this.paintTimer = setTimeout(() => {
      this.paintTimer = null;
      this.paintTerrainTexture();
    }, 350);
  }

  private paintTerrainTexture() {
    if (!this.terrainCanvas || !this.terrainTex) return;
    const W = this.width;
    const H = this.height;
    const { tiles } = this.map.terrain;
    const tileNames = this.map.meta.groundTiles;
    const tileRgb = new Float32Array(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      const code = tileNames[tiles[i] ?? 0] ?? 'Lgrs';
      const rgb = TILE_COLORS[code] ?? [86, 128, 66];
      tileRgb[i * 3] = rgb[0] / 255;
      tileRgb[i * 3 + 1] = rgb[1] / 255;
      tileRgb[i * 3 + 2] = rgb[2] / 255;
    }
    paintTerrainCanvas(this.terrainCanvas, TERRAIN_TEX_SIZE, {
      W,
      H,
      cellW: this.tileWorldSize,
      sampleHeight: (fx, fy) => this.sampleHeightGrid(fx, fy),
      tileRgb,
    });
    this.terrainTex.needsUpdate = true;
    this.lastPaint = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  /**
   * Live Map Builder brush: sculpt height or paint ground tile on the 3D terrain.
   */
  public applyBrush(
    worldX: number,
    worldZ: number,
    mode: 'raise' | 'lower' | 'flatten' | 'paint',
    radiusTiles = 3,
    tileIndex = 2
  ) {
    const { gx, gy } = this.worldToGrid(worldX, worldZ);
    const centerH = this.map.terrain.heights[gy * this.width + gx] ?? 0;

    for (let dy = -radiusTiles; dy <= radiusTiles; dy++) {
      for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
        const dist = Math.hypot(dx, dy);
        if (dist > radiusTiles) continue;
        const falloff = 1 - dist / (radiusTiles + 0.5);
        const idx = ny * this.width + nx;

        if (mode === 'raise') {
          this.map.terrain.heights[idx] = Math.min(8, (this.map.terrain.heights[idx] ?? 0) + 0.45 * falloff);
        } else if (mode === 'lower') {
          this.map.terrain.heights[idx] = Math.max(-4, (this.map.terrain.heights[idx] ?? 0) - 0.45 * falloff);
        } else if (mode === 'flatten') {
          const cur = this.map.terrain.heights[idx] ?? 0;
          this.map.terrain.heights[idx] = cur + (centerH - cur) * 0.35 * falloff;
        } else if (mode === 'paint') {
          this.map.terrain.tiles[idx] = tileIndex % Math.max(1, this.map.meta.groundTiles.length);
        }
      }
    }
    this.syncGeometryFromData();
  }

  public addDoodadAtWorld(worldX: number, worldZ: number, id = 'LTlt') {
    const tree = createTreeMesh(0.95 + Math.random() * 0.3, Math.random());
    tree.position.set(worldX, this.getHeightAtWorld(worldX, worldZ), worldZ);
    tree.rotation.y = Math.random() * Math.PI * 2;
    this.doodadsGroup.add(tree);

    const wc3X = worldX / WC3_TO_WORLD + this.map.meta.centerX;
    const wc3Y = -worldZ / WC3_TO_WORLD + this.map.meta.centerY;
    this.map.doodads.push({
      id,
      x: Math.round(wc3X),
      y: Math.round(wc3Y),
      scale: 1,
      angle: tree.rotation.y,
    });
  }

  private buildDoodads() {
    this.doodadsGroup.clear();
    // Cap rendered decorative doodads to keep draw calls super light on mobile browsers
    const step = Math.max(1, Math.floor(this.map.doodads.length / 180));
    for (let i = 0; i < this.map.doodads.length; i += step) {
      const d = this.map.doodads[i];
      const pos = this.wc3ToWorld(d.x, d.y);
      const tree = createTreeMesh(Math.max(0.65, Math.min(1.4, d.scale * 0.85)), i * 0.37);
      tree.position.copy(pos);
      tree.rotation.y = d.angle;
      this.doodadsGroup.add(tree);
    }
  }
}
