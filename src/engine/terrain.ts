import * as THREE from 'three';
import { TILE_COLORS } from '../assets/manifest';
import { createTreeMesh } from '../assets/proceduralModels';
import type { NostalgiaMap } from '../w3x/types';

export const WC3_TO_WORLD = 1 / 64; // 1 WC3 tile (128 units) = 2 Three.js units

export class TerrainSystem {
  public group = new THREE.Group();
  public mesh!: THREE.Mesh;
  public doodadsGroup = new THREE.Group();
  public map: NostalgiaMap;
  private geo!: THREE.PlaneGeometry;
  private width: number;
  private height: number;
  private tileWorldSize: number;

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

  public getHeightAtWorld(x: number, z: number): number {
    const fx = x / this.tileWorldSize;
    const fy = -z / this.tileWorldSize;
    const x0 = Math.max(0, Math.min(this.width - 1, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(this.height - 1, Math.floor(fy)));
    const x1 = Math.min(this.width - 1, x0 + 1);
    const y1 = Math.min(this.height - 1, y0 + 1);
    const tx = Math.max(0, Math.min(1, fx - x0));
    const ty = Math.max(0, Math.min(1, fy - y0));

    const h = this.map.terrain.heights;
    const h00 = h[y0 * this.width + x0] ?? 0;
    const h10 = h[y0 * this.width + x1] ?? 0;
    const h01 = h[y1 * this.width + x0] ?? 0;
    const h11 = h[y1 * this.width + x1] ?? 0;

    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return (hx0 + (hx1 - hx0) * ty) * 0.7;
  }

  public getWorldBounds() {
    const w = (this.width - 1) * this.tileWorldSize;
    const h = (this.height - 1) * this.tileWorldSize;
    return { minX: 0, maxX: w, minZ: -h, maxZ: 0, centerX: w / 2, centerZ: -h / 2 };
  }

  private buildTerrain() {
    const w = (this.width - 1) * this.tileWorldSize;
    const h = (this.height - 1) * this.tileWorldSize;

    // PlaneGeometry starts on XY; rotateX(-PI/2) maps +X -> +X, +Y -> -Z
    this.geo = new THREE.PlaneGeometry(w, h, this.width - 1, this.height - 1);
    this.geo.rotateX(-Math.PI / 2);
    // Shift so grid (0,0) is at (0,0) and (width-1, height-1) is at (w, -h)
    this.geo.translate(w / 2, 0, -h / 2);

    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    this.geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.syncGeometryFromData();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: false,
    });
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

  public syncGeometryFromData() {
    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    const col = this.geo.attributes.color as THREE.BufferAttribute;
    const { heights, tiles, water } = this.map.terrain;
    const tileNames = this.map.meta.groundTiles;

    for (let gy = 0; gy < this.height; gy++) {
      const planeRow = this.height - 1 - gy;
      for (let gx = 0; gx < this.width; gx++) {
        const vIdx = planeRow * this.width + gx;
        const mIdx = gy * this.width + gx;
        const elev = (heights[mIdx] ?? 0) * 0.7;
        pos.setY(vIdx, elev);

        // Smooth 3x3 weighted ground tile blending (removes hard checkerboard edges)
        let cr = 0;
        let cg = 0;
        let cb = 0;
        let wSum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = Math.max(0, Math.min(this.width - 1, gx + dx));
            const ny = Math.max(0, Math.min(this.height - 1, gy + dy));
            const nIdx = ny * this.width + nx;
            const w = dx === 0 && dy === 0 ? 2.5 : dx === 0 || dy === 0 ? 1.0 : 0.45;
            const tileCode = tileNames[tiles[nIdx] ?? 0] ?? 'Lgrs';
            const rgb = TILE_COLORS[tileCode] ?? [86, 128, 66];
            cr += rgb[0] * w;
            cg += rgb[1] * w;
            cb += rgb[2] * w;
            wSum += w;
          }
        }

        let r = cr / wSum / 255;
        let g = cg / wSum / 255;
        let b = cb / wSum / 255;

        // Warm sandy shoreline transition
        if (elev > -0.55 && elev < 0.4) {
          r = r * 0.55 + 0.78 * 0.45;
          g = g * 0.55 + 0.68 * 0.45;
          b = b * 0.55 + 0.44 * 0.45;
        }

        const jitter = (((Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1) * 0.03) - 0.015;
        const shade = water[mIdx] ? 0.72 : 0.96 + Math.max(-0.14, Math.min(0.18, elev * 0.035));

        col.setXYZ(
          vIdx,
          Math.max(0, Math.min(1, r * shade + jitter)),
          Math.max(0, Math.min(1, g * shade + jitter)),
          Math.max(0, Math.min(1, b * shade + jitter))
        );
      }
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.geo.computeVertexNormals();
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
