import * as THREE from 'three';
import { FACTIONS } from './manifest';
import { getAssetTextures } from './textures';
import type { FactionId } from '../w3x/types';

export { createUnitRig, applyPimpGearToRig, updateRigAnimation } from './unitRig';
export type { AnimatedRig, RigJoints } from './unitRig';

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function getMat(
  color: number,
  roughness = 0.72,
  metalness = 0.12,
  emissive = 0x000000,
  map?: THREE.Texture
): THREE.MeshStandardMaterial {
  const mapId = map ? map.uuid : 'nomap';
  const key = `${color}_${roughness}_${metalness}_${emissive}_${mapId}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      map: map ?? null,
      roughness,
      metalness,
      emissive,
      emissiveIntensity: emissive ? 0.55 : 0,
      flatShading: true,
    });
    matCache.set(key, m);
  }
  return m;
}

/**
 * Detailed multi-part Pimp My Peon player buildings inspired by the WC3 originals
 * (Orc Burrow Garage, Chaos Peon Pimpery Forge, Spiked Watchtower, Gold Mine 1-6 + Haunted Mine, and rival bases).
 */
export function createBuildingMesh(
  kind: 'garage' | 'pimpery' | 'tower' | 'mine',
  faction: FactionId,
  teamColor: number,
  tier = 1
): THREE.Group {
  const g = new THREE.Group();
  const cfg = FACTIONS[faction];
  const tex = getAssetTextures();

  const timberMat = getMat(0xffffff, 0.84, 0.06, 0, tex.timber);
  const hideMat = getMat(0xffffff, 0.84, 0.05, 0, tex.hideThatch);
  const stoneMat = getMat(0xffffff, 0.88, 0.08, 0, tex.stone);
  const rockMat = getMat(0xffffff, 0.92, 0.04, 0, tex.goldRock);
  const metalMat = getMat(0xb8c2cf, 0.42, 0.65, 0, tex.forgedMetal);
  const obsidianMat = getMat(0xffffff, 0.65, 0.35, 0, tex.hauntedObsidian);
  const teamMat = getMat(teamColor, 0.58, 0.14);
  const boneMat = getMat(0xf2ead6, 0.52, 0.08);
  const darkMat = getMat(0x161412, 0.95, 0.0);

  if (kind === 'garage') {
    if (faction === 'peon') {
      // ORC BURROW (Pimp Garage): mossy stone plinth, banded timber bunker wall, 8 sharpened stakes,
      // domed stitched-hide roof with wood ribs, doorway w/ crossed tusks & hanging red team banner
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 0.36, 10), rockMat);
      plinth.position.y = 0.18;
      g.add(plinth);

      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.92, 1.45, 10), timberMat);
      wall.position.y = 1.05;
      wall.castShadow = true;
      g.add(wall);

      const hideDome = new THREE.Mesh(new THREE.SphereGeometry(1.88, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), hideMat);
      hideDome.position.y = 1.72;
      hideDome.scale.set(1, 0.72, 1);
      hideDome.castShadow = true;
      g.add(hideDome);

      // Curved wood roof ribs + team cap
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 3.65), timberMat);
        rib.position.y = 2.45;
        rib.rotation.y = (i / 4) * Math.PI;
        g.add(rib);
      }
      const smokeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 0.42, 6), teamMat);
      smokeCap.position.y = 3.08;
      g.add(smokeCap);

      // 8 angled perimeter spikes
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.35;
        if (Math.abs(Math.sin(a) - 1) < 0.18 && Math.cos(a) > -0.4) continue; // keep entrance clear
        const stake = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.25, 5), timberMat);
        stake.position.set(Math.cos(a) * 2.15, 0.72, Math.sin(a) * 2.15);
        stake.rotation.z = -Math.cos(a) * 0.52;
        stake.rotation.x = Math.sin(a) * 0.52;
        g.add(stake);
      }

      // Recessed timber doorframe + tusks + banner
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.32, 0.42), timberMat);
      frame.position.set(0, 0.85, 1.78);
      g.add(frame);
      const voidDoor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.05, 0.48), darkMat);
      voidDoor.position.set(0, 0.72, 1.8);
      g.add(voidDoor);

      const tuskL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.65, 5), boneMat);
      tuskL.position.set(-0.62, 1.38, 1.98);
      tuskL.rotation.set(0.55, 0, 0.5);
      g.add(tuskL);
      const tuskR = tuskL.clone();
      tuskR.position.x = 0.62;
      tuskR.rotation.z = -0.5;
      g.add(tuskR);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.82, 0.06), teamMat);
      banner.position.set(0.85, 1.45, 1.84);
      g.add(banner);
    } else if (faction === 'human') {
      // Human Peasant Garage (WC3 Farm): timber-framed plaster cottage + pitched shingled gable roof
      const plasterMat = getMat(0xffffff, 0.82, 0.04, 0, tex.humanPlaster);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.45, 2.4), plasterMat);
      base.position.y = 0.72;
      base.castShadow = true;
      g.add(base);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 1.45, 4), teamMat);
      roof.position.y = 2.15;
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 0.45), stoneMat);
      chimney.position.set(0.85, 2.3, -0.55);
      g.add(chimney);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 0.14), timberMat);
      door.position.set(0, 0.48, 1.22);
      g.add(door);
    } else if (faction === 'belf') {
      // Blood Elf Garage (WC3 Elven Farm): gilded sandstone pavilion + crimson domed canopy
      const marbleMat = getMat(0xffffff, 0.65, 0.15, 0, tex.elvenMarble);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.95, 1.25, 8), marbleMat);
      base.position.y = 0.62;
      g.add(base);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.72, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), teamMat);
      dome.position.y = 1.28;
      g.add(dome);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.2, 6), getMat(0xf2c94c, 0.3, 0.75));
      spire.position.y = 3.15;
      g.add(spire);
    } else {
      // Ghoul Garage (WC3 Ziggurat): stepped dark obsidian pyramid + glowing blight crystal
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.75, 3.3), obsidianMat);
      s1.position.y = 0.38;
      g.add(s1);
      const s2 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.75, 2.3), obsidianMat);
      s2.position.y = 1.1;
      g.add(s2);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.35, 4), teamMat);
      cap.position.y = 2.1;
      cap.rotation.y = Math.PI / 4;
      g.add(cap);
    }
  } else if (kind === 'pimpery') {
    // PEON PIMPERY: Raised runed stone forge dais + anvil + glowing coal brazier + floating upgrade crystal
    // + Chaos Peon Forge-Master figurine for Orc Peons!
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.85, 0.75, 8), stoneMat);
    dais.position.y = 0.38;
    g.add(dais);

    const forgeBase = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.95), stoneMat);
    forgeBase.position.set(-0.6, 1.1, -0.35);
    g.add(forgeBase);
    const coals = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.42, 0),
      getMat(0xff6b2b, 0.25, 0.1, cfg.palette.glow)
    );
    coals.position.set(-0.6, 1.55, -0.35);
    g.add(coals);

    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.34), metalMat);
    anvil.position.set(0.62, 0.95, 0.35);
    g.add(anvil);

    // Stylized Chaos Peon Forge-Master figure tending the Pimpery
    if (faction === 'peon') {
      const chaosSkin = getMat(0xffffff, 0.75, 0.06, 0, tex.chaosSkin);
      const masterTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.55, 6), darkMat);
      masterTorso.position.set(0.15, 1.12, 0.42);
      g.add(masterTorso);
      const masterHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), chaosSkin);
      masterHead.position.set(0.15, 1.54, 0.46);
      g.add(masterHead);
      const eyeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), getMat(0xffc83d, 0.2, 0.2, 0xffaa00));
      eyeGlow.position.set(0.15, 1.56, 0.65);
      g.add(eyeGlow);
    }

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.09, 6, 16), teamMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.8;
    g.add(ring);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      getMat(cfg.palette.glow, 0.2, 0.45, cfg.palette.glow)
    );
    crystal.position.set(-0.6, 2.45, -0.35);
    crystal.name = 'floatingCrystal';
    g.add(crystal);
  } else if (kind === 'tower') {
    if (faction === 'peon') {
      // ORC WATCHTOWER (BrokenTower): Stone plinth, 4 angled rope-lashed timber legs,
      // elevated plank parapet deck, 4 corner iron spear spikes, hide canopy roof, glowing beacon orb
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.35, 0.38, 8), stoneMat);
      plinth.position.y = 0.19;
      g.add(plinth);

      for (let i = 0; i < 4; i++) {
        const sx = i % 2 === 0 ? -0.68 : 0.68;
        const sz = i < 2 ? -0.68 : 0.68;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.75, 6), timberMat);
        leg.position.set(sx * 0.85, 1.45, sz * 0.85);
        leg.rotation.z = sx * 0.16;
        leg.rotation.x = -sz * 0.16;
        leg.castShadow = true;
        g.add(leg);
      }

      // Cross braces
      const brace = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.5), timberMat);
      brace.position.y = 1.45;
      g.add(brace);

      // Lookout platform + parapet walls
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.35, 2.05), timberMat);
      deck.position.y = 2.75;
      deck.castShadow = true;
      g.add(deck);

      const parapet = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.52, 2.15), teamMat);
      parapet.position.y = 3.15;
      g.add(parapet);

      // 4 corner jagged iron spikes
      for (let i = 0; i < 4; i++) {
        const sx = i % 2 === 0 ? -1.02 : 1.02;
        const sz = i < 2 ? -1.02 : 1.02;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 4), metalMat);
        spike.position.set(sx, 3.65, sz);
        spike.rotation.z = -sx * 0.3;
        spike.rotation.x = sz * 0.3;
        g.add(spike);
      }

      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.48, 0.92, 4), hideMat);
      canopy.position.y = 3.92;
      canopy.rotation.y = Math.PI / 4;
      g.add(canopy);

      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.38, 0),
        getMat(cfg.palette.glow, 0.25, 0.5, cfg.palette.glow)
      );
      orb.position.y = 4.65;
      orb.name = 'towerOrb';
      g.add(orb);
    } else if (faction === 'human' || faction === 'belf') {
      // Stone Keep / Arcane Spire
      const mat = faction === 'belf' ? getMat(0xffffff, 0.6, 0.2, 0, tex.elvenMarble) : stoneMat;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 3.2, 8), mat);
      shaft.position.y = 1.6;
      g.add(shaft);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.65, 1.85), teamMat);
      crown.position.y = 3.35;
      g.add(crown);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        getMat(cfg.palette.glow, 0.25, 0.5, cfg.palette.glow)
      );
      orb.position.y = 4.25;
      orb.name = 'towerOrb';
      g.add(orb);
    } else {
      // Undead Gothic Obelisk
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.0, 3.6, 4), obsidianMat);
      shaft.position.y = 1.8;
      shaft.rotation.y = Math.PI / 4;
      g.add(shaft);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.44, 0),
        getMat(cfg.palette.glow, 0.25, 0.5, cfg.palette.glow)
      );
      orb.position.y = 4.15;
      orb.name = 'towerOrb';
      g.add(orb);
    }
  } else {
    // GOLD MINE (Tiers 1-4 = Craggy Rock + Timber Tunnel + Minecart Rails + Scaling Gold Veins;
    // Tiers 5-6 = Haunted Obsidian Gold Mine transformation!)
    const goldMat = getMat(0xf4c842, 0.32, 0.72, tier >= 4 ? 0xd99b1e : 0);

    if (tier >= 5) {
      // Haunted Gold Mine (n006 / n007)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 1.05, 6), obsidianMat);
      base.position.y = 0.52;
      g.add(base);
      const runeColor = tier >= 6 ? 0x4ef2d2 : 0x93f542;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.1, 6, 18), getMat(runeColor, 0.25, 0.4, runeColor));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.1;
      g.add(ring);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.85 + (tier === 6 ? 0.35 : 0), 4), obsidianMat);
        spire.position.set(Math.cos(a) * 1.45, 1.45, Math.sin(a) * 1.45);
        spire.rotation.z = Math.cos(a) * 0.22;
        spire.rotation.x = -Math.sin(a) * 0.22;
        g.add(spire);
      }

      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), goldMat);
      core.position.y = 2.05;
      core.name = 'floatingCrystal';
      g.add(core);
    } else {
      // Tiers 1-4: Jagged rock cavern boulders + timber entrance + shingles + rails
      const offsets = [
        [0, 1.05, -0.15, 1.35],
        [-1.05, 0.78, 0.18, 0.95],
        [1.05, 0.78, 0.18, 0.92],
        [-0.55, 0.95, -0.88, 1.02],
        [0.65, 0.9, -0.82, 0.98],
      ];
      offsets.forEach(([ox, oy, oz, sc], idx) => {
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(sc, 0), rockMat);
        b.position.set(ox, oy, oz);
        b.rotation.set(idx * 0.5, idx * 1.1, 0);
        b.scale.set(1.15, 0.85, 1.08);
        g.add(b);
      });

      // Timber entrance arch & warm terracotta shingle awning
      const archL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.25, 0.45), timberMat);
      archL.position.set(-0.58, 0.62, 1.32);
      g.add(archL);
      const archR = archL.clone();
      archR.position.x = 0.58;
      g.add(archR);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.52), timberMat);
      lintel.position.set(0, 1.28, 1.32);
      g.add(lintel);

      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.16, 0.85), getMat(0xa65432, 0.8, 0.05));
      awning.position.set(0, 1.44, 1.48);
      awning.rotation.x = 0.3;
      g.add(awning);

      const tunnel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.3), darkMat);
      tunnel.position.set(0, 0.55, 1.26);
      g.add(tunnel);

      // Minecart iron rails extending forward
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.3), metalMat);
      railL.position.set(-0.26, 0.05, 1.82);
      g.add(railL);
      const railR = railL.clone();
      railR.position.x = 0.26;
      g.add(railR);
      for (let t = 0; t < 4; t++) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.12), timberMat);
        tie.position.set(0, 0.03, 1.35 + t * 0.34);
        g.add(tie);
      }

      // Gold ore veins scaling with tier 1..4
      const veinCount = 2 + tier * 2;
      for (let i = 0; i < veinCount; i++) {
        const a = (i / veinCount) * Math.PI * 2;
        const nugget = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + tier * 0.05, 0), goldMat);
        nugget.position.set(Math.cos(a) * 1.45, 0.72 + (i % 2) * 0.45, Math.sin(a) * 1.25 - 0.15);
        g.add(nugget);
      }
    }
  }

  return g;
}

export function createTreeMesh(scale = 1, seed = 0): THREE.Group {
  const g = new THREE.Group();
  const tex = getAssetTextures();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 1.4, 6),
    getMat(0xffffff, 0.9, 0.02, 0, tex.timber)
  );
  trunk.position.y = 0.7;
  g.add(trunk);

  const leafColors = [0x3d7334, 0x4b873c, 0x2f6132, 0x56823a];
  const lMat = getMat(leafColors[Math.abs(Math.floor(seed * 17)) % leafColors.length], 0.82, 0.02);

  const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.08, 1.9, 6), lMat);
  c1.position.y = 2.05;
  g.add(c1);

  const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.45, 6), lMat);
  c2.position.y = 3.05;
  g.add(c2);

  g.scale.setScalar(scale);
  return g;
}
