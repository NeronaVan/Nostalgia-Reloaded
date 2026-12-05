import * as THREE from 'three';
import { FACTIONS } from './manifest';
import { getAssetTextures } from './textures';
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
 * Articulated stylized low-poly unit rig with hand-painted textures,
 * distinct silhouettes (Peon, Super Peon warlock, Peasant, Blood Elf, Ghoul),
 * and live-swappable 3D Pimp Gear (Weapon, Helmet, Shield, Wings).
 */
export function createUnitRig(faction: FactionId, teamColor: number, isSuper = false): AnimatedRig {
  const cfg = FACTIONS[faction];
  const tex = getAssetTextures();
  const scale = isSuper ? 1.5 : 1.0;

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // Team selection ring
  const selectRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 24),
    new THREE.MeshBasicMaterial({ color: teamColor, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.05;
  selectRing.visible = false;
  root.add(selectRing);

  // Ground blob shadow
  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  const body = new THREE.Group();
  body.position.y = 0.78;
  root.add(body);

  const skinMap = faction === 'peon' ? (isSuper ? tex.chaosSkin : tex.orcSkin) : undefined;
  const skinMat = getMat(skinMap ? 0xffffff : cfg.palette.skin, 0.78, 0.05, 0, skinMap);
  const vestMat = getMat(isSuper && faction === 'peon' ? 0x8f1c18 : teamColor, 0.72, 0.12);
  const leatherMat = getMat(0xffffff, 0.8, 0.08, 0, tex.hideThatch);
  const darkStrapMat = getMat(0x262220, 0.82, 0.15);
  const metalMat = getMat(0xd0d8e4, 0.4, 0.65, 0, tex.forgedMetal);
  const accentMat = getMat(cfg.palette.accent, 0.45, 0.5);
  const boneMat = getMat(0xf2ead6, 0.55, 0.08);

  const torsoW = faction === 'peon' ? 0.68 : faction === 'belf' ? 0.48 : faction === 'ghoul' ? 0.52 : 0.56;
  const torsoH = faction === 'belf' ? 0.72 : faction === 'ghoul' ? 0.56 : 0.62;

  // Tapered muscular torso (broader shoulders than waist)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(torsoW * 0.56, torsoW * 0.42, torsoH, 6), vestMat);
  torso.scale.set(1.08, 1, 0.78);
  torso.castShadow = true;
  if (faction === 'peon') torso.rotation.x = 0.12; // hunched Orc posture
  if (faction === 'ghoul') torso.rotation.x = 0.28;
  body.add(torso);

  // Crossed leather chest harness + gold belt
  if (faction === 'peon') {
    const strap1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, torsoH * 0.95, 0.42), darkStrapMat);
    strap1.rotation.z = 0.55;
    strap1.position.z = 0.03;
    body.add(strap1);
    const strap2 = strap1.clone();
    strap2.rotation.z = -0.55;
    body.add(strap2);
  }

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(torsoW * 0.46, torsoW * 0.48, 0.15, 6), leatherMat);
  belt.scale.set(1.08, 1, 0.82);
  belt.position.y = -torsoH * 0.4;
  body.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.08), accentMat);
  buckle.position.set(0, -torsoH * 0.4, 0.22);
  body.add(buckle);

  // Asymmetric notched pauldrons on Peon / Super Peon
  const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.21, 6, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), metalMat);
  pauldronL.position.set(-torsoW * 0.55, torsoH * 0.34, 0);
  pauldronL.rotation.z = 0.35;
  body.add(pauldronL);
  if (faction === 'peon' || isSuper) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), boneMat);
    spike.position.set(-0.04, 0.18, 0);
    pauldronL.add(spike);
  }
  const pauldronR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), accentMat);
  pauldronR.position.set(torsoW * 0.55, torsoH * 0.32, 0);
  body.add(pauldronR);

  // Super Peon mantle/cape (inspired by OrcWarlockRed)
  if (isSuper) {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.88, 0.08), vestMat);
    cape.position.set(0, -0.05, -0.26);
    cape.rotation.x = 0.14;
    body.add(cape);
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0, torsoH * 0.62, faction === 'peon' ? 0.07 : faction === 'ghoul' ? 0.15 : 0);
  body.add(head);

  const headMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), skinMat);
  headMesh.scale.set(1.02, faction === 'belf' ? 1.12 : 0.94, 1.0);
  head.add(headMesh);

  // Eyes (bright amber-gold Orc eyes / glowing faction eyes)
  const eyeColor = faction === 'peon' ? 0xffc83d : cfg.palette.glow;
  const eyeMat = getMat(eyeColor, 0.25, 0.1, eyeColor);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.05), eyeMat);
  eyeL.position.set(-0.095, 0.05, 0.22);
  head.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.095;
  head.add(eyeR);

  if (faction === 'peon') {
    // Prominent Orc lower jaw + curved tusks + furrowed brow + swept pointed ears + braided topknot
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.22), skinMat);
    jaw.position.set(0, -0.14, 0.11);
    head.add(jaw);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.14), skinMat);
    brow.position.set(0, 0.11, 0.2);
    head.add(brow);

    const tuskGeo = new THREE.ConeGeometry(0.042, 0.17, 5);
    const tL = new THREE.Mesh(tuskGeo, boneMat);
    tL.position.set(-0.11, -0.07, 0.24);
    tL.rotation.set(0.42, 0, -0.18);
    head.add(tL);
    const tR = tL.clone();
    tR.position.x = 0.11;
    tR.rotation.z = 0.18;
    head.add(tR);

    const earGeo = new THREE.ConeGeometry(0.05, 0.22, 4);
    const eL = new THREE.Mesh(earGeo, skinMat);
    eL.position.set(-0.27, 0.04, -0.02);
    eL.rotation.z = 1.2;
    head.add(eL);
    const eR = eL.clone();
    eR.position.x = 0.27;
    eR.rotation.z = -1.2;
    head.add(eR);

    // Subtle iterated detail: braided dark topknot or white warlock beard
    const hairMat = getMat(isSuper ? 0xeae5dc : 0x1e1a18, 0.85, 0.05);
    if (isSuper) {
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 5), hairMat);
      beard.position.set(0, -0.26, 0.16);
      beard.rotation.x = Math.PI - 0.15;
      head.add(beard);
    } else {
      const topknot = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 5), hairMat);
      topknot.position.set(0, 0.28, -0.06);
      topknot.rotation.x = -0.35;
      head.add(topknot);
    }
  } else if (faction === 'belf') {
    const earGeo = new THREE.ConeGeometry(0.05, 0.25, 4);
    const eL = new THREE.Mesh(earGeo, skinMat);
    eL.position.set(-0.27, 0.04, 0);
    eL.rotation.z = 1.15;
    head.add(eL);
    const eR = eL.clone();
    eR.position.x = 0.27;
    eR.rotation.z = -1.15;
    head.add(eR);
  } else if (faction === 'ghoul') {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), boneMat);
    spine.position.set(0, 0.2, -0.14);
    spine.rotation.x = -0.6;
    head.add(spine);
  }

  const helmetAnchor = new THREE.Group();
  helmetAnchor.position.set(0, 0.14, 0);
  head.add(helmetAnchor);

  // Arms (upper + thicker bracer forearm)
  const leftArm = new THREE.Group();
  leftArm.position.set(-torsoW * 0.62, torsoH * 0.24, 0);
  body.add(leftArm);
  const uArmGeo = new THREE.CylinderGeometry(0.1, 0.09, 0.28, 6);
  const lArmMesh = new THREE.Mesh(uArmGeo, skinMat);
  lArmMesh.position.y = -0.12;
  leftArm.add(lArmMesh);
  const bracerGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.24, 6);
  const lBracer = new THREE.Mesh(bracerGeo, leatherMat);
  lBracer.position.y = -0.32;
  leftArm.add(lBracer);

  const shieldAnchor = new THREE.Group();
  shieldAnchor.position.set(-0.14, -0.3, 0.14);
  leftArm.add(shieldAnchor);

  const rightArm = new THREE.Group();
  rightArm.position.set(torsoW * 0.62, torsoH * 0.24, 0);
  body.add(rightArm);
  const rArmMesh = new THREE.Mesh(uArmGeo, skinMat);
  rArmMesh.position.y = -0.12;
  rightArm.add(rArmMesh);
  const rBracer = new THREE.Mesh(bracerGeo, leatherMat);
  rBracer.position.y = -0.32;
  rightArm.add(rBracer);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.04, -0.4, 0.14);
  rightArm.add(weaponAnchor);

  // Legs with cuffed boots
  const legGeo = new THREE.CylinderGeometry(0.12, 0.1, 0.34, 6);
  const bootGeo = new THREE.BoxGeometry(0.22, 0.16, 0.28);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.17, -torsoH * 0.48, 0);
  body.add(leftLeg);
  const lLegMesh = new THREE.Mesh(legGeo, leatherMat);
  lLegMesh.position.y = -0.18;
  leftLeg.add(lLegMesh);
  const lBoot = new THREE.Mesh(bootGeo, darkStrapMat);
  lBoot.position.set(0, -0.36, 0.04);
  leftLeg.add(lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.17, -torsoH * 0.48, 0);
  body.add(rightLeg);
  const rLegMesh = new THREE.Mesh(legGeo, leatherMat);
  rLegMesh.position.y = -0.18;
  rightLeg.add(rLegMesh);
  const rBoot = new THREE.Mesh(bootGeo, darkStrapMat);
  rBoot.position.set(0, -0.36, 0.04);
  rightLeg.add(rBoot);

  // Wings anchor on back
  const wingsAnchor = new THREE.Group();
  wingsAnchor.position.set(0, torsoH * 0.18, -0.24);
  body.add(wingsAnchor);

  if (isSuper) {
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.055, 8, 24),
      getMat(cfg.palette.glow, 0.2, 0.5, cfg.palette.glow)
    );
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.16;
    root.add(aura);
  }

  // Overhead HP bar
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x111318, side: THREE.DoubleSide })
  );
  hpBg.position.set(0, 1.98, 0);
  root.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x52c41a, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 1.98, 0.01);
  root.add(hpBarFill);

  return {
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
}

/**
 * Equips/updates detailed 3D Weapon, Helmet, Shield, and multi-feather Wings on a rig.
 */
export function applyPimpGearToRig(rig: AnimatedRig, upgrades: UpgradeState): void {
  const cfg = FACTIONS[rig.faction];
  const tex = getAssetTextures();

  rig.weaponAnchor.clear();
  rig.helmetAnchor.clear();
  rig.shieldAnchor.clear();
  rig.wingsAnchor.clear();
  rig.leftWing = undefined;
  rig.rightWing = undefined;

  // 1. WEAPON (Lv 0 = curved wood+iron Peon war pickaxe; Lv 1..5 = war cleavers / titan battleaxes)
  const wLv = upgrades.weapon + (rig.isSuper ? 2 : 0);
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.046, 0.8 + wLv * 0.09, 6),
    getMat(0xffffff, 0.85, 0.05, 0, tex.timber)
  );
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.28;
  rig.weaponAnchor.add(handle);

  if (wLv === 0) {
    // Classic WC3 Peon pickaxe with curved iron prongs
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), getMat(0x7c8591, 0.5, 0.5, 0, tex.forgedMetal));
    collar.position.z = 0.62;
    rig.weaponAnchor.add(collar);
    const prongTop = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 4), getMat(0xaeb8c4, 0.35, 0.7));
    prongTop.position.set(0, 0.16, 0.64);
    prongTop.rotation.x = -0.25;
    rig.weaponAnchor.add(prongTop);
    const prongBot = prongTop.clone();
    prongBot.position.y = -0.16;
    prongBot.rotation.x = Math.PI + 0.25;
    rig.weaponAnchor.add(prongBot);
  } else {
    const bladeColors = [0xa4aebc, 0xc9d4e2, 0xf2c94c, 0x5ce1e6, 0xff6b2b];
    const bladeColor = bladeColors[Math.min(wLv - 1, bladeColors.length - 1)];
    const emissive = wLv >= 4 ? bladeColor : 0x000000;
    const bladeMat = getMat(bladeColor, 0.28, 0.72, emissive, tex.forgedMetal);

    const axeBlade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 + wLv * 0.035, 0.24 + wLv * 0.04, 0.08, 5),
      bladeMat
    );
    axeBlade.rotation.z = Math.PI / 2;
    axeBlade.position.set(0, 0.12, 0.68 + wLv * 0.07);
    rig.weaponAnchor.add(axeBlade);

    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.09 + wLv * 0.02, 0.34, 4), bladeMat);
    spearTip.rotation.x = Math.PI / 2;
    spearTip.position.z = 0.84 + wLv * 0.08;
    rig.weaponAnchor.add(spearTip);

    if (wLv >= 3) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.1), getMat(0xe8a838, 0.35, 0.7));
      guard.position.z = 0.44;
      rig.weaponAnchor.add(guard);
    }
  }

  // 2. HELMET (Lv 1..5)
  const hLv = upgrades.helmet + (rig.isSuper ? 1 : 0);
  if (hLv > 0) {
    const helmColors = [0x8b6236, 0x8e99a8, 0xd9a84e, 0x5aa9e6, 0xe85d38];
    const hColor = helmColors[Math.min(hLv - 1, helmColors.length - 1)];
    const hMat = getMat(hColor, 0.38, 0.62, hLv >= 5 ? cfg.palette.glow : 0, tex.forgedMetal);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), hMat);
    rig.helmetAnchor.add(dome);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.32, 0.07, 8), getMat(0xf2c94c, 0.35, 0.7));
    rig.helmetAnchor.add(rim);

    if (hLv >= 2) {
      const hornGeo = new THREE.ConeGeometry(0.058, 0.26 + hLv * 0.035, 5);
      const hornMat = getMat(hLv >= 4 ? 0xf2c94c : 0xeae2cf, 0.4, 0.4);
      const hL = new THREE.Mesh(hornGeo, hornMat);
      hL.position.set(-0.27, 0.16, 0);
      hL.rotation.z = 0.68;
      rig.helmetAnchor.add(hL);
      const hR = hL.clone();
      hR.position.x = 0.27;
      hR.rotation.z = -0.68;
      rig.helmetAnchor.add(hR);
    }
    if (hLv >= 4) {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.4), getMat(cfg.palette.glow, 0.3, 0.3, cfg.palette.glow));
      crest.position.set(0, 0.28, -0.02);
      rig.helmetAnchor.add(crest);
    }
  }

  // 3. BATTLE SHIELD (Lv 1..5)
  const sLv = upgrades.shield + (rig.isSuper ? 1 : 0);
  if (sLv > 0) {
    const shieldColors = [0x8b5a2b, 0x7f8c9a, 0xd4a33b, 0x3b8eea, 0xc93b2b];
    const sColor = shieldColors[Math.min(sLv - 1, shieldColors.length - 1)];
    const sMat = getMat(sColor, 0.4, 0.55, sLv >= 5 ? cfg.palette.glow : 0, tex.forgedMetal);
    const r = 0.24 + sLv * 0.038;
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, 0.07, 6), sMat);
    shield.rotation.z = Math.PI / 2;
    rig.shieldAnchor.add(shield);

    const boss = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 5), getMat(0xf2c94c, 0.3, 0.7));
    boss.rotation.z = Math.PI / 2;
    boss.position.x = -0.06;
    rig.shieldAnchor.add(boss);
  }

  // 4. LAYERED FEATHER WINGS (Lv 1..5)
  const wiLv = upgrades.wings + (rig.isSuper ? 1 : 0);
  if (wiLv > 0) {
    const wingColors = [0xd8d2c5, 0xa8d5e5, 0xf2c94c, 0x63e6be, 0xff7a45];
    const wColor = wingColors[Math.min(wiLv - 1, wingColors.length - 1)];
    const wMat = getMat(wColor, 0.35, 0.25, wiLv >= 4 ? wColor : 0);
    const span = 0.48 + wiLv * 0.13;

    const buildWing = (dir: number) => {
      const pivot = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.BoxGeometry(span, 0.22 + wiLv * 0.03, 0.045), wMat);
      upper.position.set(dir * span * 0.55, 0.12, -0.04);
      upper.rotation.z = -dir * 0.28;
      pivot.add(upper);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(span * 0.75, 0.16, 0.04), wMat);
      lower.position.set(dir * span * 0.42, -0.06, -0.06);
      lower.rotation.z = -dir * 0.08;
      pivot.add(lower);
      return pivot;
    };

    const leftWingPivot = buildWing(-1);
    const rightWingPivot = buildWing(1);
    rig.wingsAnchor.add(leftWingPivot, rightWingPivot);
    rig.leftWing = leftWingPivot;
    rig.rightWing = rightWingPivot;
  }
}

/**
 * Calibrated to WC3 Peon.mdx animation timings (Stand ~3.3s, Walk ~0.6s, Attack ~1.0s)
 * with a subtle original iteration (+8% overhead anticipation & bouncier Orc swagger).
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

  if (rig.leftWing && rig.rightWing) {
    const flapSpeed = state === 'walk' ? 11.2 : 4.8;
    const flapAmp = state === 'walk' ? 0.54 : 0.25;
    const flap = Math.sin(t * flapSpeed) * flapAmp;
    rig.leftWing.rotation.y = 0.35 + flap;
    rig.rightWing.rotation.y = -0.35 - flap;
  }

  if (state === 'walk') {
    const freq = style === 'lope' ? 11.5 : style === 'glide' ? 7.2 : 10.4; // ~0.6s WC3 Peon walk cycle
    const stride = Math.sin(t * freq);
    const bounce = Math.abs(Math.cos(t * freq)) * (style === 'swagger' ? 0.14 : style === 'glide' ? 0.05 : 0.08);
    rig.body.position.y = 0.78 + bounce;
    rig.body.rotation.z = stride * (style === 'swagger' ? 0.13 : 0.05);
    rig.body.rotation.x = style === 'lope' ? 0.24 : style === 'swagger' ? 0.12 : 0.06;
    rig.leftLeg.rotation.x = stride * 0.76;
    rig.rightLeg.rotation.x = -stride * 0.76;
    rig.leftArm.rotation.x = -stride * 0.6;
    rig.rightArm.rotation.x = stride * 0.6;
    rig.head.rotation.y = Math.sin(t * freq * 0.5) * 0.14;
  } else if (state === 'attack') {
    // Subtly tweaked swing: 34% overhead anticipation wind-up, fast downward cleave, brief follow-through
    const p = attackProgress;
    let swing = 0;
    let twist = 0;
    if (p < 0.34) {
      const k = p / 0.34;
      swing = -1.52 * k;
      twist = -0.32 * k;
    } else if (p < 0.74) {
      const k = (p - 0.34) / 0.4;
      swing = -1.52 + 2.88 * Math.sin(k * Math.PI * 0.5);
      twist = -0.32 + 0.68 * k;
    } else {
      const k = (p - 0.74) / 0.26;
      swing = 1.36 * (1 - k);
      twist = 0.36 * (1 - k);
    }
    rig.body.position.y = 0.78 + Math.sin(p * Math.PI) * 0.1;
    rig.body.rotation.y = twist;
    rig.body.rotation.z = 0;
    rig.rightArm.rotation.x = swing;
    rig.leftArm.rotation.x = -0.45 + Math.sin(p * Math.PI) * 0.3;
    rig.leftLeg.rotation.x = 0.26;
    rig.rightLeg.rotation.x = -0.26;
  } else {
    // Stand (3.33s slow breathing & look-around)
    rig.body.position.y = 0.78 + Math.sin(t * 1.9) * 0.04;
    rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.15);
    rig.body.rotation.z = Math.sin(t * 1.1) * 0.025;
    rig.body.rotation.x = style === 'swagger' ? 0.07 : 0;
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, 0.15);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, 0.15);
    rig.leftArm.rotation.x = Math.sin(t * 1.9) * 0.09;
    rig.rightArm.rotation.x = -Math.sin(t * 1.9) * 0.09;
    rig.head.rotation.y = Math.sin(t * 0.95) * 0.22;
  }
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
