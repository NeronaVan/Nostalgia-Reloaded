import { MPQArchive } from './mpq';
import type { DoodadPlacement, NostalgiaMap, StartLocation, W3ObjectEntry } from './types';

const decoder = new TextDecoder('utf-8');

function readTag(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset] || 0,
    bytes[offset + 1] || 0,
    bytes[offset + 2] || 0,
    bytes[offset + 3] || 0
  );
}

export function stripWc3Colors(text: string): string {
  return text.replace(/\|c[0-9a-fA-F]{8}/g, '').replace(/\|r/g, '');
}

export function parseWTS(bytes: Uint8Array | null): Record<string, string> {
  if (!bytes) return {};
  const text = decoder.decode(bytes);
  const map: Record<string, string> = {};
  const re = /STRING\s+(\d+)\s*(?:\/\/[^\n]*\n)?\s*\{\s*([\s\S]*?)\s*\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const num = parseInt(m[1], 10);
    const val = m[2].trim();
    map[`TRIGSTR_${String(num).padStart(3, '0')}`] = val;
    map[`TRIGSTR_${num}`] = val;
  }
  return map;
}

export function parseW3E(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0;
  const magic = readTag(bytes, off); off += 4;
  if (magic !== 'W3E!') throw new Error(`Invalid W3E header: ${magic}`);
  off += 4; // version
  const tileset = String.fromCharCode(bytes[off]); off += 1;
  off += 4; // custom tileset flag

  const nGround = dv.getUint32(off, true); off += 4;
  const groundTiles: string[] = [];
  for (let i = 0; i < nGround; i++) {
    groundTiles.push(readTag(bytes, off));
    off += 4;
  }

  const nCliff = dv.getUint32(off, true); off += 4;
  const cliffTiles: string[] = [];
  for (let i = 0; i < nCliff; i++) {
    cliffTiles.push(readTag(bytes, off));
    off += 4;
  }

  const width = dv.getUint32(off, true); off += 4;
  const height = dv.getUint32(off, true); off += 4;
  const centerX = dv.getFloat32(off, true); off += 4;
  const centerY = dv.getFloat32(off, true); off += 4;

  const total = width * height;
  const heights = new Array<number>(total);
  const tiles = new Array<number>(total);
  const layers = new Array<number>(total);
  const water = new Array<number>(total);

  for (let i = 0; i < total; i++) {
    const gh = dv.getUint16(off, true);
    const b4 = bytes[off + 4];
    const b6 = bytes[off + 6];
    off += 7;
    const layer = b6 & 0x0f;
    heights[i] = Math.round(((gh - 8192) / 512 + (layer - 2) * 1.4) * 100) / 100;
    tiles[i] = b4 & 0x0f;
    layers[i] = layer;
    water[i] = (b4 & 0x40) !== 0 ? 1 : 0;
  }

  return { tileset, width, height, centerX, centerY, groundTiles, cliffTiles, heights, tiles, layers, water };
}

export function parseObjectTable(
  bytes: Uint8Array | null,
  strings: Record<string, string>,
  hasLevel: boolean
): W3ObjectEntry[] {
  if (!bytes) return [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 4; // skip version
  const out: W3ObjectEntry[] = [];

  for (let t = 0; t < 2; t++) {
    if (pos + 4 > bytes.length) break;
    const count = dv.getUint32(pos, true); pos += 4;
    for (let i = 0; i < count; i++) {
      const baseId = readTag(bytes, pos); pos += 4;
      const newIdRaw = readTag(bytes, pos); pos += 4;
      const id = newIdRaw === '\0\0\0\0' ? baseId : newIdRaw;
      const modCount = dv.getUint32(pos, true); pos += 4;
      const mods: Record<string, string | number> = {};
      for (let m = 0; m < modCount; m++) {
        const fid = readTag(bytes, pos); pos += 4;
        const vtype = dv.getUint32(pos, true); pos += 4;
        if (hasLevel) pos += 8;
        let val: string | number = 0;
        if (vtype === 0) {
          val = dv.getInt32(pos, true); pos += 4;
        } else if (vtype === 1 || vtype === 2) {
          val = dv.getFloat32(pos, true); pos += 4;
        } else if (vtype === 3) {
          let end = pos;
          while (end < bytes.length && bytes[end] !== 0) end++;
          const rawStr = decoder.decode(bytes.subarray(pos, end));
          val = strings[rawStr] ?? rawStr;
          pos = end + 1;
        }
        pos += 4; // trailing id
        if (!(fid in mods)) mods[fid] = val;
      }
      out.push({ baseId, id, mods });
    }
  }
  return out;
}

export function parseDOO(bytes: Uint8Array | null): DoodadPlacement[] {
  if (!bytes || bytes.length < 16 || readTag(bytes, 0) !== 'W3do') return [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ver = dv.getUint32(4, true);
  const count = dv.getUint32(12, true);
  let pos = 16;
  const list: DoodadPlacement[] = [];

  for (let i = 0; i < count; i++) {
    if (pos + 42 > bytes.length) break;
    const id = readTag(bytes, pos);
    const x = dv.getFloat32(pos + 8, true);
    const y = dv.getFloat32(pos + 12, true);
    const angle = dv.getFloat32(pos + 20, true);
    const sx = dv.getFloat32(pos + 24, true);
    pos += 38;
    if (ver >= 8) {
      const itemSets = dv.getInt32(pos + 4, true);
      pos += 8;
      for (let s = 0; s < Math.max(0, itemSets); s++) {
        const nItems = dv.getUint32(pos, true);
        pos += 4 + nItems * 8;
      }
    }
    pos += 4; // editor id
    list.push({
      id,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      scale: Math.max(0.4, Math.min(2.2, Math.round(sx * 100) / 100)),
      angle: Math.round(angle * 100) / 100,
    });
  }
  return list;
}

export function parseJassMetadata(bytes: Uint8Array | null, strings: Record<string, string>) {
  if (!bytes) return { starts: [] as StartLocation[], mapName: '', lineCount: 0, sampleFunctions: [] as string[] };
  const text = decoder.decode(bytes);
  const starts: StartLocation[] = [];
  const startRe = /DefineStartLocation\((\d+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = startRe.exec(text)) !== null) {
    starts.push({ slot: parseInt(m[1], 10), x: parseFloat(m[2]), y: parseFloat(m[3]) });
  }
  const nameMatch = text.match(/SetMapName\("([^"]+)"\)/);
  const rawName = nameMatch ? nameMatch[1] : '';
  const mapName = stripWc3Colors(strings[rawName] ?? rawName);

  const fnMatches = [...text.matchAll(/function\s+(\w+)\s+takes/g)].map((x) => x[1]);
  return {
    starts,
    mapName,
    lineCount: text.split('\n').length,
    sampleFunctions: fnMatches.slice(0, 12),
  };
}

export function loadW3XFromBuffer(buffer: ArrayBuffer): NostalgiaMap {
  const mpq = new MPQArchive(buffer);
  const strings = parseWTS(mpq.readFile('war3map.wts'));
  const w3eBytes = mpq.readFile('war3map.w3e');
  if (!w3eBytes) throw new Error('Map archive is missing war3map.w3e terrain data.');
  const w3e = parseW3E(w3eBytes);
  const jassBytes = mpq.readFile('war3map.j') ?? mpq.readFile('scripts\\war3map.j');
  const jass = parseJassMetadata(jassBytes, strings);
  const doodads = parseDOO(mpq.readFile('war3map.doo'));
  const units = parseObjectTable(mpq.readFile('war3map.w3u'), strings, false);
  const upgrades = parseObjectTable(mpq.readFile('war3map.w3q'), strings, true);
  const items = parseObjectTable(mpq.readFile('war3map.w3t'), strings, false);

  return {
    meta: {
      name: jass.mapName || stripWc3Colors(mpq.mapTitle) || 'Imported W3X Map',
      sourceFormat: 'w3x',
      tileset: w3e.tileset,
      width: w3e.width,
      height: w3e.height,
      centerX: w3e.centerX,
      centerY: w3e.centerY,
      tileSize: 128,
      groundTiles: w3e.groundTiles,
      cliffTiles: w3e.cliffTiles,
    },
    terrain: {
      heights: w3e.heights,
      tiles: w3e.tiles,
      layers: w3e.layers,
      water: w3e.water,
    },
    startLocations: jass.starts,
    doodads: doodads.slice(0, 500),
    units,
    upgrades,
    items,
    jassSummary: {
      lineCount: jass.lineCount,
      hasTriggers: jass.lineCount > 0,
      sampleFunctions: jass.sampleFunctions,
    },
  };
}
