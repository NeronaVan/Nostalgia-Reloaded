import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function paintBrushStrokes(
  ctx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
  count: number,
  lightColor: string,
  darkColor: string,
  maxLen = 28
) {
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * maxLen;
    const ang = (rand() - 0.5) * 0.6;
    ctx.strokeStyle = rand() > 0.5 ? lightColor : darkColor;
    ctx.lineWidth = 1.5 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
}

export interface AssetTextures {
  orcSkin: THREE.CanvasTexture;
  chaosSkin: THREE.CanvasTexture;
  timber: THREE.CanvasTexture;
  hideThatch: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  goldRock: THREE.CanvasTexture;
  forgedMetal: THREE.CanvasTexture;
  hauntedObsidian: THREE.CanvasTexture;
  humanPlaster: THREE.CanvasTexture;
  elvenMarble: THREE.CanvasTexture;
}

let cachedTextures: AssetTextures | null = null;

/**
 * Generates original 256x256 stylized hand-painted textures calibrated to classic fantasy RTS palettes.
 */
export function getAssetTextures(): AssetTextures {
  if (cachedTextures) return cachedTextures;

  // 1. Olive-moss Orc skin with subtle hand-painted muscle shading
  const [cOrc, gOrc] = makeCanvas(256);
  const r1 = seededRand(101);
  gOrc.fillStyle = '#5e8c26';
  gOrc.fillRect(0, 0, 256, 256);
  paintBrushStrokes(gOrc, 256, r1, 240, 'rgba(138, 192, 54, 0.25)', 'rgba(42, 68, 14, 0.26)', 34);

  // 2. Crimson Chaos Orc skin
  const [cChaos, gChaos] = makeCanvas(256);
  const r2 = seededRand(202);
  gChaos.fillStyle = '#a82316';
  gChaos.fillRect(0, 0, 256, 256);
  paintBrushStrokes(gChaos, 256, r2, 240, 'rgba(232, 82, 42, 0.28)', 'rgba(64, 10, 6, 0.30)', 32);

  // 3. Weathered War Timber (planks, grain knots, rope/stud accents)
  const [cTim, gTim] = makeCanvas(256);
  const r3 = seededRand(303);
  gTim.fillStyle = '#733b1d';
  gTim.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    const y0 = row * 64;
    gTim.fillStyle = row % 2 === 0 ? '#7d4120' : '#683418';
    gTim.fillRect(0, y0 + 2, 256, 60);
    gTim.fillStyle = '#2e1508';
    gTim.fillRect(0, y0, 256, 3);
    // Iron rivets
    gTim.fillStyle = '#9aa4b2';
    gTim.fillRect(14, y0 + 12, 6, 6);
    gTim.fillRect(236, y0 + 12, 6, 6);
    gTim.fillRect(14, y0 + 44, 6, 6);
    gTim.fillRect(236, y0 + 44, 6, 6);
  }
  paintBrushStrokes(gTim, 256, r3, 280, 'rgba(196, 122, 62, 0.22)', 'rgba(34, 14, 4, 0.28)', 44);

  // 4. Stitched Tanned Hide & Thatch (Burrow dome & Watchtower roof)
  const [cHide, gHide] = makeCanvas(256);
  const r4 = seededRand(404);
  gHide.fillStyle = '#926736';
  gHide.fillRect(0, 0, 256, 256);
  paintBrushStrokes(gHide, 256, r4, 300, 'rgba(210, 166, 98, 0.22)', 'rgba(68, 42, 16, 0.26)', 26);
  // Hand-stitched seams
  gHide.strokeStyle = '#3a220c';
  gHide.lineWidth = 3;
  gHide.beginPath();
  gHide.moveTo(0, 128);
  gHide.lineTo(256, 128);
  gHide.moveTo(128, 0);
  gHide.lineTo(128, 256);
  gHide.stroke();
  gHide.strokeStyle = '#d6b472';
  gHide.lineWidth = 2.5;
  for (let x = 8; x < 252; x += 16) {
    gHide.beginPath();
    gHide.moveTo(x, 120);
    gHide.lineTo(x + 6, 136);
    gHide.moveTo(120, x);
    gHide.lineTo(136, x + 6);
    gHide.stroke();
  }

  // 5. Hand-Painted Fantasy Stone Masonry
  const [cStone, gStone] = makeCanvas(256);
  const r5 = seededRand(505);
  gStone.fillStyle = '#43464b';
  gStone.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    const y0 = row * 64;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 4; col++) {
      const x0 = col * 64 + offset;
      const tone = 92 + Math.floor(r5() * 34);
      gStone.fillStyle = `rgb(${tone}, ${tone - 3}, ${tone - 8})`;
      gStone.fillRect(x0 + 3, y0 + 3, 58, 58);
      gStone.fillStyle = 'rgba(235, 228, 210, 0.16)';
      gStone.fillRect(x0 + 3, y0 + 3, 58, 5);
    }
  }
  paintBrushStrokes(gStone, 256, r5, 160, 'rgba(210, 210, 195, 0.12)', 'rgba(20, 22, 24, 0.2)', 22);

  // 6. Mossy Craggy Gold Mine Rock
  const [cRock, gRock] = makeCanvas(256);
  const r6 = seededRand(606);
  gRock.fillStyle = '#5e594d';
  gRock.fillRect(0, 0, 256, 256);
  paintBrushStrokes(gRock, 256, r6, 360, 'rgba(176, 168, 152, 0.25)', 'rgba(34, 32, 26, 0.34)', 30);
  paintBrushStrokes(gRock, 256, r6, 90, 'rgba(84, 110, 46, 0.24)', 'rgba(60, 80, 32, 0.22)', 22);

  // 7. Hammered Forged Iron
  const [cMet, gMet] = makeCanvas(256);
  const r7 = seededRand(707);
  gMet.fillStyle = '#626c78';
  gMet.fillRect(0, 0, 256, 256);
  paintBrushStrokes(gMet, 256, r7, 260, 'rgba(218, 228, 240, 0.22)', 'rgba(22, 26, 32, 0.30)', 20);

  // 8. Haunted Obsidian Stone (Tiers 5-6 Gold Mine & Undead Ziggurat)
  const [cObs, gObs] = makeCanvas(256);
  const r8 = seededRand(808);
  gObs.fillStyle = '#232638';
  gObs.fillRect(0, 0, 256, 256);
  paintBrushStrokes(gObs, 256, r8, 220, 'rgba(78, 92, 138, 0.25)', 'rgba(10, 12, 20, 0.42)', 26);
  gObs.strokeStyle = 'rgba(110, 235, 190, 0.35)';
  gObs.lineWidth = 2;
  gObs.strokeRect(18, 18, 220, 220);

  // 9. Human Timber-Framed Plaster
  const [cHum, gHum] = makeCanvas(256);
  const r9 = seededRand(909);
  gHum.fillStyle = '#d8ccb4';
  gHum.fillRect(0, 0, 256, 256);
  paintBrushStrokes(gHum, 256, r9, 150, 'rgba(255, 250, 238, 0.2)', 'rgba(140, 120, 92, 0.18)', 22);
  gHum.fillStyle = '#5a361d';
  gHum.fillRect(0, 0, 256, 18);
  gHum.fillRect(0, 238, 256, 18);
  gHum.fillRect(0, 0, 18, 256);
  gHum.fillRect(238, 0, 18, 256);
  gHum.fillRect(120, 0, 16, 256);

  // 10. Elven Gilded Sandstone / Marble
  const [cElf, gElf] = makeCanvas(256);
  const r10 = seededRand(1010);
  gElf.fillStyle = '#dfd0a8';
  gElf.fillRect(0, 0, 256, 256);
  paintBrushStrokes(gElf, 256, r10, 180, 'rgba(255, 248, 224, 0.25)', 'rgba(156, 126, 72, 0.2)', 24);
  gElf.strokeStyle = '#d4a238';
  gElf.lineWidth = 5;
  gElf.strokeRect(10, 10, 236, 236);

  cachedTextures = {
    orcSkin: finalizeTexture(cOrc),
    chaosSkin: finalizeTexture(cChaos),
    timber: finalizeTexture(cTim),
    hideThatch: finalizeTexture(cHide),
    stone: finalizeTexture(cStone),
    goldRock: finalizeTexture(cRock),
    forgedMetal: finalizeTexture(cMet),
    hauntedObsidian: finalizeTexture(cObs),
    humanPlaster: finalizeTexture(cHum),
    elvenMarble: finalizeTexture(cElf),
  };

  return cachedTextures;
}
