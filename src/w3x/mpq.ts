import pako from 'pako';

const CRYPT_TABLE = new Uint32Array(0x500);
(function initCryptTable() {
  let seed = 0x00100001;
  for (let i = 0; i < 0x100; i++) {
    let idx = i;
    for (let j = 0; j < 5; j++) {
      seed = (seed * 125 + 3) % 0x2aaaab;
      const t1 = (seed & 0xffff) << 16;
      seed = (seed * 125 + 3) % 0x2aaaab;
      const t2 = seed & 0xffff;
      CRYPT_TABLE[idx] = (t1 | t2) >>> 0;
      idx += 0x100;
    }
  }
})();

function hashString(str: string, hashType: number): number {
  let seed1 = 0x7fed7fed >>> 0;
  let seed2 = 0xeeeeeeee >>> 0;
  const upper = str.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    const ch = upper.charCodeAt(i) & 0xff;
    seed1 = (CRYPT_TABLE[(hashType << 8) + ch] ^ ((seed1 + seed2) >>> 0)) >>> 0;
    seed2 = (ch + seed1 + seed2 + ((seed2 << 5) >>> 0) + 3) >>> 0;
  }
  return seed1 >>> 0;
}

function decryptBytes(bytes: Uint8Array, key: number): Uint8Array {
  let k = key >>> 0;
  let seed = 0xeeeeeeee >>> 0;
  const out = new Uint8Array(bytes.length);
  out.set(bytes);
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const count = Math.floor(bytes.length / 4);
  for (let i = 0; i < count; i++) {
    seed = (seed + CRYPT_TABLE[0x400 + (k & 0xff)]) >>> 0;
    let val = dv.getUint32(i * 4, true);
    val = (val ^ ((k + seed) >>> 0)) >>> 0;
    k = (((((~k << 0x15) >>> 0) + 0x11111111) >>> 0) | (k >>> 0x0b)) >>> 0;
    seed = (val + seed + ((seed << 5) >>> 0) + 3) >>> 0;
    dv.setUint32(i * 4, val, true);
  }
  return out;
}

interface HashEntry {
  h1: number;
  h2: number;
  blockIndex: number;
}

interface BlockEntry {
  offset: number;
  compressedSize: number;
  fileSize: number;
  flags: number;
}

/**
 * Clean-room browser MPQ archive reader for .w3x / .w3m maps.
 * Supports HM3W headers, encrypted hash/block tables, sector decryption, and zlib sectors.
 */
export class MPQArchive {
  private data: Uint8Array;
  private sectorSize: number;
  private hashTable: HashEntry[];
  private blockTable: BlockEntry[];
  public mapTitle = '';

  constructor(buffer: ArrayBuffer) {
    const raw = new Uint8Array(buffer);
    let mpqOffset = -1;

    // Parse optional HM3W .w3x header
    if (raw.length > 512 && raw[0] === 0x48 && raw[1] === 0x4d && raw[2] === 0x33 && raw[3] === 0x57) {
      let end = 8;
      while (end < 512 && raw[end] !== 0) end++;
      this.mapTitle = new TextDecoder('utf-8').decode(raw.subarray(8, end));
    }

    for (let i = 0; i <= raw.length - 4; i += 512) {
      if (raw[i] === 0x4d && raw[i + 1] === 0x50 && raw[i + 2] === 0x51 && raw[i + 3] === 0x1a) {
        mpqOffset = i;
        break;
      }
    }
    if (mpqOffset < 0) {
      throw new Error('Invalid .w3x/.mpq file: MPQ header signature not found.');
    }

    this.data = raw.subarray(mpqOffset);
    const dv = new DataView(this.data.buffer, this.data.byteOffset, this.data.byteLength);
    const sectorShift = dv.getUint16(14, true);
    const htOff = dv.getUint32(16, true);
    const btOff = dv.getUint32(20, true);
    const htCnt = dv.getUint32(24, true);
    const btCnt = dv.getUint32(28, true);

    this.sectorSize = 512 << sectorShift;

    const htBytes = decryptBytes(
      this.data.subarray(htOff, htOff + htCnt * 16),
      hashString('(hash table)', 3)
    );
    const btBytes = decryptBytes(
      this.data.subarray(btOff, btOff + btCnt * 16),
      hashString('(block table)', 3)
    );

    const hdv = new DataView(htBytes.buffer, htBytes.byteOffset, htBytes.byteLength);
    this.hashTable = [];
    for (let i = 0; i < htCnt; i++) {
      this.hashTable.push({
        h1: hdv.getUint32(i * 16, true),
        h2: hdv.getUint32(i * 16 + 4, true),
        blockIndex: hdv.getUint32(i * 16 + 12, true),
      });
    }

    const bdv = new DataView(btBytes.buffer, btBytes.byteOffset, btBytes.byteLength);
    this.blockTable = [];
    for (let i = 0; i < btCnt; i++) {
      this.blockTable.push({
        offset: bdv.getUint32(i * 16, true),
        compressedSize: bdv.getUint32(i * 16 + 4, true),
        fileSize: bdv.getUint32(i * 16 + 8, true),
        flags: bdv.getUint32(i * 16 + 12, true),
      });
    }
  }

  private findBlock(name: string): number | null {
    const mask = this.hashTable.length - 1;
    const start = hashString(name, 0) & mask;
    const h1 = hashString(name, 1);
    const h2 = hashString(name, 2);
    for (let step = 0; step < this.hashTable.length; step++) {
      const entry = this.hashTable[(start + step) & mask];
      if (entry.blockIndex === 0xffffffff) return null;
      if (entry.h1 === h1 && entry.h2 === h2 && entry.blockIndex !== 0xfffffffe) {
        return entry.blockIndex;
      }
    }
    return null;
  }

  public readFile(name: string): Uint8Array | null {
    const bi = this.findBlock(name);
    if (bi === null || bi >= this.blockTable.length) return null;
    const blk = this.blockTable[bi];
    if ((blk.flags & 0x80000000) === 0) return null;

    const encrypted = (blk.flags & 0x00010000) !== 0;
    const fixKey = (blk.flags & 0x00020000) !== 0;
    const singleUnit = (blk.flags & 0x01000000) !== 0;
    const compressed = (blk.flags & 0x00000200) !== 0;
    const imploded = (blk.flags & 0x00000100) !== 0;
    const hasCrc = (blk.flags & 0x04000000) !== 0;

    const baseName = name.split(/[/\\]/).pop() ?? name;
    let key = hashString(baseName, 3);
    if (fixKey) {
      key = (((key + blk.offset) >>> 0) ^ blk.fileSize) >>> 0;
    }

    const raw = this.data.subarray(blk.offset, blk.offset + blk.compressedSize);

    if (singleUnit) {
      const dec = encrypted ? decryptBytes(raw, key) : raw;
      if (compressed && blk.compressedSize < blk.fileSize) {
        return this.decompressSector(dec);
      }
      return dec.slice(0, blk.fileSize);
    }

    if (!compressed && !imploded) {
      const dec = encrypted ? decryptBytes(raw, key) : raw;
      return dec.slice(0, blk.fileSize);
    }

    const nSectors = Math.ceil(blk.fileSize / this.sectorSize);
    const nOffsets = nSectors + 1 + (hasCrc ? 1 : 0);
    let offBytes = raw.subarray(0, nOffsets * 4);
    if (encrypted) {
      offBytes = decryptBytes(offBytes, (key - 1) >>> 0);
    }
    const odv = new DataView(offBytes.buffer, offBytes.byteOffset, offBytes.byteLength);
    const offsets: number[] = [];
    for (let i = 0; i < nOffsets; i++) {
      offsets.push(odv.getUint32(i * 4, true));
    }

    const out = new Uint8Array(blk.fileSize);
    let writePos = 0;
    for (let i = 0; i < nSectors; i++) {
      let sec = raw.subarray(offsets[i], offsets[i + 1]);
      if (encrypted) {
        sec = decryptBytes(sec, (key + i) >>> 0);
      }
      const expected = Math.min(this.sectorSize, blk.fileSize - writePos);
      const plain = sec.length < expected ? this.decompressSector(sec) : sec;
      out.set(plain.subarray(0, expected), writePos);
      writePos += expected;
    }
    return out;
  }

  private decompressSector(sec: Uint8Array): Uint8Array {
    const ctype = sec[0];
    const payload = sec.subarray(1);
    if (ctype === 0x02) {
      return pako.inflate(payload);
    }
    throw new Error(`Unsupported MPQ compression type 0x${ctype.toString(16)}`);
  }
}
