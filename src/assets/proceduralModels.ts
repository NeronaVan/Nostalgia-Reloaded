import * as THREE from 'three';
import { FACTIONS } from './manifest';
import type { FactionId, UpgradeState } from '../w3x/types';

export interface AnimatedRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponAnchor: THREE.Group;
  shieldAnchor: THREE.Group;
  helmetAnchor: THREE.Group;
  wingsAnchor: THREE.Group;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  hpBarFill: THREE.Mesh;
  selectRing: THREE.Mesh;
  faction: FactionId;
  isSuper: boolean;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function getMat(color: number, roughness = 0.72, metalness = 0.12, emissive = 0x000000): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness}_${metalness}_${emissive}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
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
 * Generates an original, WC3-inspired chunky stylized low-poly worker/hero rig
 * with slightly iterated proportions and live visual upgrade slots (Weapon, Helmet, Shield, Wings).
 */
export function createUnitRig(faction: FactionId, teamColor: number, isSuper = false): AnimatedRig {
  const cfg = FACTIONS[faction];
  const scale = isSuper ? 1.55 : 1.0;

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // Selection ring
  const ringGeo = new THREE.RingGeometry(0.58, 0.74, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: teamColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
  });
  const selectRing = new THREE.Mesh(ringGeo, ringMat);
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.05;
  selectRing.visible = false;
  root.add(selectRing);

  // Ground blob shadow (cheap & works on WebGL1 mobile without shadow maps)
  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  const body = new THREE.Group();
  body.position.y = 0.78;
  root.add(body);

  // Slightly iterated silhouette per faction
  const skinMat = getMat(cfg.palette.skin, 0.78, 0.05);
  const clothMat = getMat(teamColor, 0.7, 0.1);
  const trimMat = getMat(cfg.palette.secondary, 0.65, 0.25);
  const accentMat = getMat(cfg.palette.accent, 0.45, 0.5);

  const torsoW = faction === 'peon' ? 0.62 : faction === 'belf' ? 0.46 : faction === 'ghoul' ? 0.5 : 0.54;
  const torsoH = faction === 'belf' ? 0.72 : faction === 'ghoul' ? 0.56 : 0.62;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH, 0.42), clothMat);
  torso.castShadow = true;
  if (faction === 'ghoul') {
    torso.rotation.x = 0.26; // hunched scavenger silhouette
  }
  body.add(torso);

  // Belt / waist trim
  const belt = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.06, 0.14, 0.46), trimMat);
  belt.position.y = -torsoH * 0.38;
  body.add(belt);

  // Shoulder pauldrons (distinct chunky stylized touch)
  const pauldronGeo = new THREE.DodecahedronGeometry(0.18, 0);
  const pL = new THREE.Mesh(pauldronGeo, accentMat);
  pL.position.set(-torsoW * 0.58, torsoH * 0.34, 0);
  body.add(pL);
  const pR = new THREE.Mesh(pauldronGeo, accentMat);
  pR.position.set(torsoW * 0.58, torsoH * 0.34, 0);
  body.add(pR);

  // Head
  const head = new THREE.Group();
  head.position.set(0, torsoH * 0.62, faction === 'ghoul' ? 0.14 : 0);
  body.add(head);

  const headMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.27, 1), skinMat);
  headMesh.scale.set(1.0, faction === 'belf' ? 1.12 : 0.96, 1.0);
  head.add(headMesh);

  // Eyes (bright stylized expression)
  const eyeMat = getMat(
    faction === 'belf' || faction === 'ghoul' ? cfg.palette.glow : 0x1b1d24,
    0.3,
    0.1,
    faction === 'belf' || faction === 'ghoul' ? cfg.palette.glow : 0
  );
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.05), eyeMat);
  eyeL.position.set(-0.09, 0.04, 0.23);
  head.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;
  head.add(eyeR);

  // Faction-specific head features (tusks for peon, swept ears for belf, bone crest for ghoul)
  if (faction === 'peon') {
    const tuskGeo = new THREE.ConeGeometry(0.04, 0.14, 5);
    const tuskMat = getMat(0xf5ebd6, 0.5, 0.05);
    const tL = new THREE.Mesh(tuskGeo, tuskMat);
    tL.position.set(-0.11, -0.09, 0.24);
    tL.rotation.x = 0.4;
    head.add(tL);
    const tR = tL.clone();
    tR.position.x = 0.11;
    head.add(tR);
  } else if (faction === 'belf') {
    const earGeo = new THREE.ConeGeometry(0.05, 0.24, 4);
    const eL = new THREE.Mesh(earGeo, skinMat);
    eL.position.set(-0.27, 0.04, 0);
    eL.rotation.z = 1.15;
    head.add(eL);
    const eR = eL.clone();
    eR.position.x = 0.27;
    eR.rotation.z = -1.15;
    head.add(eR);
  } else if (faction === 'ghoul') {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), getMat(0xd6d1c4, 0.6, 0.1));
    spine.position.set(0, 0.2, -0.14);
    spine.rotation.x = -0.6;
    head.add(spine);
  }

  const helmetAnchor = new THREE.Group();
  helmetAnchor.position.set(0, 0.14, 0);
  head.add(helmetAnchor);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-torsoW * 0.62, torsoH * 0.25, 0);
  body.add(leftArm);
  const armGeo = new THREE.BoxGeometry(0.18, 0.48, 0.18);
  const leftArmMesh = new THREE.Mesh(armGeo, skinMat);
  leftArmMesh.position.y = -0.2;
  leftArm.add(leftArmMesh);

  const shieldAnchor = new THREE.Group();
  shieldAnchor.position.set(-0.12, -0.26, 0.14);
  leftArm.add(shieldAnchor);

  const rightArm = new THREE.Group();
  rightArm.position.set(torsoW * 0.62, torsoH * 0.25, 0);
  body.add(rightArm);
  const rightArmMesh = new THREE.Mesh(armGeo, skinMat);
  rightArmMesh.position.y = -0.2;
  rightArm.add(rightArmMesh);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.04, -0.4, 0.14);
  rightArm.add(weaponAnchor);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.2, 0.48, 0.22);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.16, -torsoH * 0.5, 0);
  body.add(leftLeg);
  const lLegMesh = new THREE.Mesh(legGeo, trimMat);
  lLegMesh.position.y = -0.22;
  leftLeg.add(lLegMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.16, -torsoH * 0.5, 0);
  body.add(rightLeg);
  const rLegMesh = new THREE.Mesh(legGeo, trimMat);
  rLegMesh.position.y = -0.22;
  rightLeg.add(rLegMesh);

  // Wings anchor on back
  const wingsAnchor = new THREE.Group();
  wingsAnchor.position.set(0, torsoH * 0.18, -0.24);
  body.add(wingsAnchor);

  // Super unit golden aura ring
  if (isSuper) {
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.05, 8, 24),
      getMat(cfg.palette.glow, 0.2, 0.5, cfg.palette.glow)
    );
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.18;
    root.add(aura);
  }

  // Overhead HP bar
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x111318, side: THREE.DoubleSide })
  );
  hpBg.position.set(0, 1.95, 0);
  root.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x52c41a, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 1.95, 0.01);
  root.add(hpBarFill);

  const rig: AnimatedRig = {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponAnchor,
    shieldAnchor,
    helmetAnchor,
    wingsAnchor,
    hpBarFill,
    selectRing,
    faction,
    isSuper,
  };

  return rig;
}

/**
 * Equips/updates 3D Weapon, Helmet, Shield, and Wings models on a rig based on live upgrades.
 */
export function applyPimpGearToRig(rig: AnimatedRig, upgrades: UpgradeState): void {
  const cfg = FACTIONS[rig.faction];

  // Clear previous gear
  rig.weaponAnchor.clear();
  rig.helmetAnchor.clear();
  rig.shieldAnchor.clear();
  rig.wingsAnchor.clear();
  rig.leftWing = undefined;
  rig.rightWing = undefined;

  // 1. WEAPON (Tier 0 = basic tool, Tiers 1..5 = progressively fiercer weapons)
  const wLv = upgrades.weapon + (rig.isSuper ? 2 : 0);
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.042, 0.72 + wLv * 0.08, 6),
    getMat(0x5c3d24, 0.85, 0.05)
  );
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.25;
  rig.weaponAnchor.add(handle);

  if (wLv === 0) {
    // Starter stylized pick/club
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.14), getMat(0x7c8591, 0.55, 0.45));
    head.position.set(0, 0.08, 0.56);
    rig.weaponAnchor.add(head);
  } else {
    const bladeColors = [0x9aa4b2, 0xc7d2e0, 0xf2c94c, 0x5ce1e6, 0xff6b2b];
    const bladeColor = bladeColors[Math.min(wLv - 1, bladeColors.length - 1)];
    const emissive = wLv >= 4 ? bladeColor : 0x000000;
    const bladeMat = getMat(bladeColor, 0.3, 0.7, emissive);
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.14 + wLv * 0.03, 0.5 + wLv * 0.12, 4),
      bladeMat
    );
    blade.rotation.x = Math.PI / 2;
    blade.position.z = 0.65 + wLv * 0.07;
    rig.weaponAnchor.add(blade);

    if (wLv >= 3) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.1), getMat(0xe8a838, 0.35, 0.7));
      guard.position.z = 0.42;
      rig.weaponAnchor.add(guard);
    }
  }

  // 2. HELMET (Tiers 1..5)
  const hLv = upgrades.helmet + (rig.isSuper ? 1 : 0);
  if (hLv > 0) {
    const helmColors = [0x7c5a3a, 0x8e99a8, 0xd9a84e, 0x5aa9e6, 0xe85d38];
    const hColor = helmColors[Math.min(hLv - 1, helmColors.length - 1)];
    const hMat = getMat(hColor, 0.38, 0.6, hLv >= 5 ? cfg.palette.glow : 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), hMat);
    rig.helmetAnchor.add(dome);

    if (hLv >= 2) {
      const hornGeo = new THREE.ConeGeometry(0.055, 0.24 + hLv * 0.03, 5);
      const hornMat = getMat(hLv >= 4 ? 0xf2c94c : 0xeae2cf, 0.4, 0.4);
      const hL = new THREE.Mesh(hornGeo, hornMat);
      hL.position.set(-0.26, 0.14, 0);
      hL.rotation.z = 0.65;
      rig.helmetAnchor.add(hL);
      const hR = hL.clone();
      hR.position.x = 0.26;
      hR.rotation.z = -0.65;
      rig.helmetAnchor.add(hR);
    }
    if (hLv >= 4) {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.38), getMat(cfg.palette.glow, 0.3, 0.3, cfg.palette.glow));
      crest.position.set(0, 0.28, -0.02);
      rig.helmetAnchor.add(crest);
    }
  }

  // 3. SHIELD (Tiers 1..5)
  const sLv = upgrades.shield + (rig.isSuper ? 1 : 0);
  if (sLv > 0) {
    const shieldColors = [0x8b5a2b, 0x7f8c9a, 0xd4a33b, 0x3b8eea, 0xc93b2b];
    const sColor = shieldColors[Math.min(sLv - 1, shieldColors.length - 1)];
    const sMat = getMat(sColor, 0.4, 0.55, sLv >= 5 ? cfg.palette.glow : 0);
    const r = 0.22 + sLv * 0.035;
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, 0.07, sLv >= 3 ? 6 : 8), sMat);
    shield.rotation.z = Math.PI / 2;
    rig.shieldAnchor.add(shield);

    const boss = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 5), getMat(0xf2c94c, 0.3, 0.7));
    boss.rotation.z = Math.PI / 2;
    boss.position.x = -0.06;
    rig.shieldAnchor.add(boss);
  }

  // 4. WINGS (Tiers 1..5 with live flapping animation)
  const wiLv = upgrades.wings + (rig.isSuper ? 1 : 0);
  if (wiLv > 0) {
    const wingColors = [0xd8d2c5, 0xa8d5e5, 0xf2c94c, 0x63e6be, 0xff7a45];
    const wColor = wingColors[Math.min(wiLv - 1, wingColors.length - 1)];
    const wMat = getMat(wColor, 0.35, 0.25, wiLv >= 4 ? wColor : 0);
    const span = 0.45 + wiLv * 0.13;
    const wingGeo = new THREE.BoxGeometry(span, 0.28 + wiLv * 0.04, 0.04);

    const leftWingPivot = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, wMat);
    lw.position.set(-span * 0.55, 0.08, -0.05);
    lw.rotation.z = 0.28;
    leftWingPivot.add(lw);

    const rightWingPivot = new THREE.Group();
    const rw = new THREE.Mesh(wingGeo, wMat);
    rw.position.set(span * 0.55, 0.08, -0.05);
    rw.rotation.z = -0.28;
    rightWingPivot.add(rw);

    rig.wingsAnchor.add(leftWingPivot, rightWingPivot);
    rig.leftWing = leftWingPivot;
    rig.rightWing = rightWingPivot;
  }
}

/**
 * Subtly iterated procedural animation update (smudge of extra anticipation, bounce, and faction flavor).
 */
export function updateRigAnimation(
  rig: AnimatedRig,
  time: number,
  phaseOffset: number,
  state: 'idle' | 'walk' | 'attack' | 'dead',
  attackProgress: number
): void {
  const t = time + phaseOffset;
  const style = FACTIONS[rig.faction].animStyle;

  if (state === 'dead') {
    rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, -Math.PI / 2, 0.16);
    rig.body.position.y = THREE.MathUtils.lerp(rig.body.position.y, 0.2, 0.16);
    return;
  }

  // Wing secondary spring flap
  if (rig.leftWing && rig.rightWing) {
    const flapSpeed = state === 'walk' ? 10.5 : 4.5;
    const flapAmp = state === 'walk' ? 0.52 : 0.24;
    const flap = Math.sin(t * flapSpeed) * flapAmp;
    rig.leftWing.rotation.y = 0.35 + flap;
    rig.rightWing.rotation.y = -0.35 - flap;
  }

  if (state === 'walk') {
    const freq = style === 'lope' ? 11.5 : style === 'glide' ? 7.0 : 9.4;
    const stride = Math.sin(t * freq);
    const bounce = Math.abs(Math.cos(t * freq)) * (style === 'swagger' ? 0.12 : style === 'glide' ? 0.05 : 0.08);
    rig.body.position.y = 0.78 + bounce;
    rig.body.rotation.z = stride * (style === 'swagger' ? 0.11 : 0.05);
    rig.body.rotation.x = style === 'lope' ? 0.22 : 0.06;
    rig.leftLeg.rotation.x = stride * 0.72;
    rig.rightLeg.rotation.x = -stride * 0.72;
    rig.leftArm.rotation.x = -stride * 0.55;
    rig.rightArm.rotation.x = stride * 0.55;
    rig.head.rotation.y = Math.sin(t * freq * 0.5) * 0.12;
  } else if (state === 'attack') {
    // Subtly tweaked swing curve: brief anticipation wind-up (0..0.32), snappy cleave (0.32..0.75), settle
    const p = attackProgress;
    let swing = 0;
    let twist = 0;
    if (p < 0.32) {
      const k = p / 0.32;
      swing = -1.35 * k;
      twist = -0.28 * k;
    } else if (p < 0.72) {
      const k = (p - 0.32) / 0.4;
      swing = -1.35 + 2.65 * Math.sin(k * Math.PI * 0.5);
      twist = -0.28 + 0.62 * k;
    } else {
      const k = (p - 0.72) / 0.28;
      swing = 1.3 * (1 - k);
      twist = 0.34 * (1 - k);
    }
    rig.body.position.y = 0.78 + Math.sin(p * Math.PI) * 0.09;
    rig.body.rotation.y = twist;
    rig.body.rotation.z = 0;
    rig.rightArm.rotation.x = swing;
    rig.leftArm.rotation.x = -0.4 + Math.sin(p * Math.PI) * 0.3;
    rig.leftLeg.rotation.x = 0.25;
    rig.rightLeg.rotation.x = -0.25;
  } else {
    // Idle breathing + slight glance
    rig.body.position.y = 0.78 + Math.sin(t * 2.6) * 0.035;
    rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.15);
    rig.body.rotation.z = Math.sin(t * 1.4) * 0.025;
    rig.body.rotation.x = 0;
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, 0.15);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, 0.15);
    rig.leftArm.rotation.x = Math.sin(t * 2.2) * 0.08;
    rig.rightArm.rotation.x = -Math.sin(t * 2.2) * 0.08;
    rig.head.rotation.y = Math.sin(t * 1.2) * 0.18;
  }
}

/**
 * Stylized low-poly buildings (Garage, Pimpery, Tower, Gold Mine, Tree).
 */
export function createBuildingMesh(
  kind: 'garage' | 'pimpery' | 'tower' | 'mine',
  faction: FactionId,
  teamColor: number,
  tier = 1
): THREE.Group {
  const g = new THREE.Group();
  const cfg = FACTIONS[faction];
  const stoneMat = getMat(0x6e6a65, 0.85, 0.08);
  const woodMat = getMat(0x6b472a, 0.85, 0.05);
  const teamMat = getMat(teamColor, 0.6, 0.15);
  const goldMat = getMat(0xf2c94c, 0.35, 0.65, tier >= 4 ? 0xd99b1e : 0);

  if (kind === 'garage') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 3.0), stoneMat);
    base.position.y = 0.9;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.5, 4), teamMat);
    roof.position.y = 2.55;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(roof);

    const gate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.2), getMat(0x211b17, 0.9, 0));
    gate.position.set(0, 0.6, 1.48);
    g.add(gate);
  } else if (kind === 'pimpery') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 1.3, 6), stoneMat);
    base.position.y = 0.65;
    g.add(base);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.75, 0),
      getMat(cfg.palette.glow, 0.2, 0.4, cfg.palette.glow)
    );
    crystal.position.y = 2.35;
    crystal.name = 'floatingCrystal';
    g.add(crystal);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.1, 6, 16), teamMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.35;
    g.add(ring);
  } else if (kind === 'tower') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 3.2, 6), stoneMat);
    shaft.position.y = 1.6;
    shaft.castShadow = true;
    g.add(shaft);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.65, 1.8), teamMat);
    crown.position.y = 3.35;
    g.add(crown);

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      getMat(cfg.palette.glow, 0.25, 0.5, cfg.palette.glow)
    );
    orb.position.y = 4.15;
    orb.name = 'towerOrb';
    g.add(orb);
  } else {
    // Gold mine (visual scales & shines brighter with Tier 1..6)
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.85, 0), getMat(0x5d574f, 0.9, 0.05));
    rock.scale.set(1.2, 0.78, 1.1);
    rock.position.y = 0.9;
    g.add(rock);

    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.15, 0.35), woodMat);
    arch.position.set(0, 0.6, 1.45);
    g.add(arch);

    const veinCount = Math.min(2 + tier, 7);
    for (let i = 0; i < veinCount; i++) {
      const a = (i / veinCount) * Math.PI * 2;
      const nugget = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + tier * 0.04, 0), goldMat);
      nugget.position.set(Math.cos(a) * 1.4, 0.8 + (i % 2) * 0.45, Math.sin(a) * 1.25);
      g.add(nugget);
    }
  }

  return g;
}

export function createTreeMesh(scale = 1, seed = 0): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 1.4, 5),
    getMat(0x5b3f28, 0.9, 0.02)
  );
  trunk.position.y = 0.7;
  g.add(trunk);

  const leafColors = [0x3d7334, 0x4b873c, 0x2f6132, 0x56823a];
  const lMat = getMat(leafColors[Math.abs(Math.floor(seed * 17)) % leafColors.length], 0.82, 0.02);

  const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.9, 6), lMat);
  c1.position.y = 2.05;
  g.add(c1);

  const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.45, 6), lMat);
  c2.position.y = 3.05;
  g.add(c2);

  g.scale.setScalar(scale);
  return g;
}
