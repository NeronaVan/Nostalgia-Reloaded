import * as THREE from 'three';
import { FACTIONS } from './manifest';
import { getPeonGeometries, type PeonPartName } from './peonMeshes';
import type { Vec3 } from './meshCore';
import type { FactionId, UpgradeState } from '../w3x/types';

/**
 * Articulated smooth-organic worker rig (Peon silhouette, shared skeleton for all factions):
 *   Root -> RootFall -> Pelvis -> Spine -> Head
 *                                Spine -> Shoulder -> Elbow -> Wrist -> Weapon
 *                       Pelvis -> Hip -> Knee -> Ankle
 * Poses (idle / walk / attack / death) are eased keyframe tracks that are blended per unit.
 */

export interface RigJoints {
  rootFall: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  lShoulder: THREE.Group;
  lElbow: THREE.Group;
  lWrist: THREE.Group;
  rShoulder: THREE.Group;
  rElbow: THREE.Group;
  rWrist: THREE.Group;
  lHip: THREE.Group;
  lKnee: THREE.Group;
  lAnkle: THREE.Group;
  rHip: THREE.Group;
  rKnee: THREE.Group;
  rAnkle: THREE.Group;
  weapon: THREE.Group;
}

export interface AnimatedRig {
  root: THREE.Group;
  /** Pelvis joint (legacy name) */
  body: THREE.Group;
  head: THREE.Group;
  /** Left shoulder joint (legacy name) */
  leftArm: THREE.Group;
  /** Right shoulder joint (legacy name) */
  rightArm: THREE.Group;
  /** Left hip joint (legacy name) */
  leftLeg: THREE.Group;
  /** Right hip joint (legacy name) */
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
  joints: RigJoints;
  clothFront: THREE.Mesh;
  clothBack: THREE.Mesh;
  cape?: THREE.Mesh;
  pose?: Pose;
  poseT?: number;
  deathStart?: number;
}

// ---------------------------------------------------------------------------
// Faction look (display-space colors, same as the verified preview)
// ---------------------------------------------------------------------------
interface FactionLook {
  skin: Vec3;
  chaosSkin: Vec3;
  glow: Vec3;
}
const LOOK: Record<FactionId, FactionLook> = {
  peon: { skin: [0.46, 0.7, 0.22], chaosSkin: [0.8, 0.19, 0.13], glow: [1.0, 0.45, 0.15] },
  human: { skin: [0.92, 0.75, 0.61], chaosSkin: [0.92, 0.75, 0.61], glow: [0.34, 0.8, 0.95] },
  belf: { skin: [0.95, 0.8, 0.68], chaosSkin: [0.95, 0.8, 0.68], glow: [0.35, 1.0, 0.61] },
  ghoul: { skin: [0.48, 0.56, 0.52], chaosSkin: [0.48, 0.56, 0.52], glow: [0.5, 1.0, 0.36] },
};
const HUNCH: Record<FactionId, number> = { peon: 0.3, human: 0.06, belf: 0.03, ghoul: 0.55 };
const SUPER_SCALE = 1.48;

const hexToRgb = (hex: number): Vec3 => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const mulC = (c: Vec3, k: number): Vec3 => [c[0] * k, c[1] * k, c[2] * k];
const BLACK: Vec3 = [0, 0, 0];

type MatKind = 'skin' | 'cloth' | 'metal' | 'wood' | 'misc';
const MAT_PARAMS: Record<MatKind, [number, number]> = {
  skin: [0.72, 0.02],
  cloth: [0.9, 0.0],
  metal: [0.36, 0.45],
  wood: [0.82, 0.0],
  misc: [0.55, 0.02],
};
const charMatCache = new Map<string, THREE.MeshStandardMaterial>();
function charMat(tint: Vec3, kind: MatKind, em: Vec3 = BLACK): THREE.MeshStandardMaterial {
  const key = `${kind}|${tint.map((v) => v.toFixed(3)).join(',')}|${em.map((v) => v.toFixed(3)).join(',')}`;
  let m = charMatCache.get(key);
  if (!m) {
    const [roughness, metalness] = MAT_PARAMS[kind];
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
    m.color.setRGB(tint[0], tint[1], tint[2], THREE.SRGBColorSpace);
    if (em[0] + em[1] + em[2] > 0) {
      m.emissive.setRGB(em[0], em[1], em[2], THREE.SRGBColorSpace);
      m.emissiveIntensity = 1;
    }
    charMatCache.set(key, m);
  }
  return m;
}

function joint(parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** Equivalent of the preview's skDraw(): mesh with local offset / YXZ rotation / (possibly mirrored) scale. */
function part(
  parent: THREE.Object3D,
  name: PeonPartName,
  mat: THREE.Material,
  o: Vec3 = [0, 0, 0],
  r: Vec3 = [0, 0, 0],
  s: Vec3 = [1, 1, 1],
  shadow = false
): THREE.Mesh {
  const m = new THREE.Mesh(getPeonGeometries()[name], mat);
  m.rotation.order = 'YXZ';
  m.position.set(o[0], o[1], o[2]);
  m.rotation.set(r[0], r[1], r[2]);
  m.scale.set(s[0], s[1], s[2]);
  m.castShadow = shadow;
  parent.add(m);
  return m;
}

const L1 = 0.28;
const L2 = 0.27;
const AH = 0.07;
const HIP_Y = -0.03;

/**
 * Builds the articulated smooth-organic unit (Peon, Super Peon, Peasant, Blood Elf, Ghoul).
 * Gear (weapon / helmet / shield / wings) is attached by {@link applyPimpGearToRig}.
 */
export function createUnitRig(faction: FactionId, teamColor: number, isSuper = false): AnimatedRig {
  const cfg = FACTIONS[faction];
  const look = LOOK[faction];
  const teamC = hexToRgb(teamColor);
  const isPeon = faction === 'peon';
  const isGhoul = faction === 'ghoul';

  const root = new THREE.Group();
  root.scale.setScalar(isSuper ? SUPER_SCALE : 1.0);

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
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  // ---------- skeleton ----------
  const rootFall = joint(root);
  const pelvis = joint(rootFall, 0, 0.6, 0);
  const spine = joint(pelvis, 0, 0.07, 0);
  const head = joint(spine, 0, 0.56, 0.05);
  const lShoulder = joint(spine, -0.38, 0.44, -0.01);
  const lElbow = joint(lShoulder, 0, -0.29, 0);
  const lWrist = joint(lElbow, 0, -0.25, 0);
  const rShoulder = joint(spine, 0.38, 0.44, -0.01);
  const rElbow = joint(rShoulder, 0, -0.29, 0);
  const rWrist = joint(rElbow, 0, -0.25, 0);
  const lHip = joint(pelvis, -0.15, HIP_Y, 0);
  const lKnee = joint(lHip, 0, -L1, 0);
  const lAnkle = joint(lKnee, 0, -L2, 0);
  const rHip = joint(pelvis, 0.15, HIP_Y, 0);
  const rKnee = joint(rHip, 0, -L1, 0);
  const rAnkle = joint(rKnee, 0, -L2, 0);
  const weapon = joint(rWrist, 0, -0.09, 0);

  // ---------- colors ----------
  const skin = isPeon && isSuper ? look.chaosSkin : look.skin;
  const skinDark = mulC(skin, 0.72);
  const pantsCol: Vec3 = isPeon ? [0.5, 0.33, 0.18] : faction === 'human' ? [0.42, 0.34, 0.24] : faction === 'belf' ? [0.56, 0.13, 0.19] : [0.22, 0.23, 0.27];
  const vestCol: Vec3 = isPeon ? (isSuper ? [0.5, 0.1, 0.09] : [0.17, 0.15, 0.16]) : teamC;
  const wrapCol: Vec3 = [0.62, 0.46, 0.28];
  const ropeCol: Vec3 = [0.84, 0.68, 0.4];
  const bareFeet = isPeon || isGhoul;
  const torsoBare = isPeon || isGhoul;

  const skinMat = charMat(skin, 'skin');
  const pantsMat = charMat(pantsCol, 'cloth');

  // ---------- legs: baggy trousers, wrapped shins, big bare feet ----------
  for (let si = 0; si < 2; si++) {
    const side = si === 0 ? -1 : 1;
    const HP = si === 0 ? lHip : rHip;
    const KN = si === 0 ? lKnee : rKnee;
    const AN = si === 0 ? lAnkle : rAnkle;
    part(HP, 'pThigh', pantsMat, undefined, undefined, [side, 1, 1]);
    part(KN, 'pShin', isPeon ? charMat(wrapCol, 'cloth') : isGhoul ? skinMat : pantsMat, undefined, undefined, [side, 1, 1]);
    part(AN, 'pFoot', bareFeet ? skinMat : charMat([0.36, 0.24, 0.14], 'cloth'), undefined, undefined, [side, 1, 1]);
  }

  // ---------- pelvis, rope belt, cloth flaps ----------
  part(pelvis, 'pPelvis', pantsMat, undefined, undefined, undefined, true);
  part(pelvis, 'pBelt', charMat(isPeon ? ropeCol : [0.42, 0.28, 0.15], 'cloth'), [0, 0.085, 0]);
  part(pelvis, 'sSphere', isPeon ? charMat(ropeCol, 'cloth') : charMat([0.95, 0.78, 0.3], 'metal'), [0, 0.085, 0.245], undefined, [0.08, 0.07, 0.06]);
  const clothFront = part(pelvis, 'pCloth', charMat(teamC, 'cloth'), [0, 0.07, 0.235], [-0.06, 0, 0]);
  const clothBack = part(pelvis, 'pCloth', charMat(mulC(pantsCol, 0.8), 'cloth'), [0, 0.07, -0.225], [-0.06, Math.PI, 0], [1.15, 1.05, 1]);

  // ---------- torso + open leather vest ----------
  part(spine, 'pTorso', torsoBare ? skinMat : charMat(vestCol, 'cloth'), undefined, undefined, undefined, true);
  if (isPeon) part(spine, 'pVest', charMat(vestCol, 'cloth'));
  let cape: THREE.Mesh | undefined;
  if (isSuper) cape = part(spine, 'pCloth', charMat(vestCol, 'cloth'), [0, 0.53, -0.27], [-0.16, Math.PI, 0], [2.7, 2.6, 1.4], true);

  // ---------- arms ----------
  for (let si = 0; si < 2; si++) {
    const side = si === 0 ? -1 : 1;
    const SH = si === 0 ? lShoulder : rShoulder;
    const EL = si === 0 ? lElbow : rElbow;
    const WR = si === 0 ? lWrist : rWrist;
    const armMat = torsoBare ? skinMat : faction === 'human' ? charMat(vestCol, 'cloth') : skinMat;
    part(SH, 'pUpperArm', armMat, undefined, undefined, [side, 1, 1]);
    part(EL, 'pForearm', skinMat, undefined, undefined, [side, 1, 1]);
    if (!isGhoul) part(EL, 'pBracer', charMat(wrapCol, 'cloth'), undefined, undefined, [side, 1, 1]);
    part(WR, 'pFist', skinMat, undefined, undefined, [side, 1, 1]);
    if (si === 0) part(SH, 'pBand', charMat(teamC, 'cloth'), [0, -0.07, 0.005]);
  }

  // ---------- head: underbite jaw, brow ridge, broad nose, tusks, big ears ----------
  part(head, 'pHead', skinMat, undefined, undefined, undefined, true);
  const eyeC: Vec3 = isPeon ? [1.0, 0.82, 0.22] : look.glow;
  const eyeMat = charMat(eyeC, 'misc', mulC(eyeC, 0.55));
  const pupilMat = charMat(isPeon ? [0.55, 0.06, 0.04] : [0.05, 0.05, 0.05], 'misc');
  const es = isPeon ? 1.0 : faction === 'belf' ? 1.25 : faction === 'human' ? 0.5 : 0.8;
  const eTilt = faction === 'belf' ? 0.35 : isPeon ? -0.08 : 0;
  for (let si = 0; si < 2; si++) {
    const side = si === 0 ? -1 : 1;
    part(head, 'sSphere', eyeMat, [side * 0.085, 0.245, 0.268], [0, 0, side * 0.2], [0.072, 0.05, 0.055]);
    part(head, 'sSphere', pupilMat, [side * 0.085, 0.245, 0.293], undefined, [0.026, 0.034, 0.02]);
    part(head, 'pEar', skinMat, [side * 0.03, 0, 0], [0, 0, side * eTilt], [side * es, es, es]);
  }
  part(head, 'pBrow', charMat(skinDark, 'skin'));
  part(head, 'sSphere', charMat(mulC(skin, 0.93), 'skin'), [0, 0.2, 0.3], [0.35, 0, 0], [0.12, 0.08, 0.09]);
  const nostrilMat = charMat([0.12, 0.1, 0.08], 'misc');
  part(head, 'sSphere', nostrilMat, [-0.028, 0.183, 0.338], undefined, [0.022, 0.016, 0.02]);
  part(head, 'sSphere', nostrilMat, [0.028, 0.183, 0.338], undefined, [0.022, 0.016, 0.02]);
  part(head, 'pMouth', charMat([0.2, 0.09, 0.07], 'misc'));
  if (isPeon || isGhoul) {
    const tk = isSuper ? 1.5 : 1.0;
    const tuskMat = charMat([0.97, 0.93, 0.82], 'misc');
    part(head, 'pTusk', tuskMat, [-0.088, 0.125, 0.315], undefined, [-tk, tk, tk]);
    part(head, 'pTusk', tuskMat, [0.088, 0.125, 0.315], undefined, [tk, tk, tk]);
  }
  if (faction === 'human') part(head, 'sDome', charMat([0.38, 0.24, 0.12], 'cloth'), [0, 0.3, -0.03], [-0.15, 0, 0], [0.44, 0.36, 0.46]);
  if (faction === 'belf') part(head, 'sDome', charMat([0.96, 0.8, 0.42], 'cloth'), [0, 0.29, -0.04], [-0.2, 0, 0], [0.45, 0.4, 0.48]);

  // Gear anchors
  const helmetAnchor = joint(head);
  const shieldAnchor = joint(lElbow);
  const wingsAnchor = joint(spine);

  if (isSuper) {
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.055, 8, 24),
      new THREE.MeshStandardMaterial({ color: cfg.palette.glow, emissive: cfg.palette.glow, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.5 })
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
  hpBg.position.set(0, 2.08, 0);
  root.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x52c41a, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.08, 0.01);
  root.add(hpBarFill);

  const rig: AnimatedRig = {
    root,
    body: pelvis,
    head,
    leftArm: lShoulder,
    rightArm: rShoulder,
    leftLeg: lHip,
    rightLeg: rHip,
    weaponAnchor: weapon,
    shieldAnchor,
    helmetAnchor,
    wingsAnchor,
    hpBarFill,
    selectRing,
    faction,
    isSuper,
    joints: { rootFall, pelvis, spine, head, lShoulder, lElbow, lWrist, rShoulder, rElbow, rWrist, lHip, lKnee, lAnkle, rHip, rKnee, rAnkle, weapon },
    clothFront,
    clothBack,
    cape,
  };
  // Settle into the idle pose immediately so freshly spawned units never pop
  updateRigAnimation(rig, 0, 0, 'idle', 0);
  return rig;
}

/**
 * Equips/updates the smooth 3D Weapon (pickaxe Lv0 / crescent war-axe Lv1-5), horned Helmet,
 * domed Shield and feathered Wings on a rig.
 */
export function applyPimpGearToRig(rig: AnimatedRig, upgrades: UpgradeState): void {
  const glow = LOOK[rig.faction].glow;
  rig.weaponAnchor.clear();
  rig.helmetAnchor.clear();
  rig.shieldAnchor.clear();
  rig.wingsAnchor.clear();
  rig.leftWing = undefined;
  rig.rightWing = undefined;
  const gold = charMat([0.95, 0.79, 0.3], 'metal');

  // ---------- War helmet (Lv 1..5) ----------
  const hLv = upgrades.helmet + (rig.isSuper ? 1 : 0);
  if (hLv > 0) {
    const helmCols: Vec3[] = [[0.58, 0.4, 0.24], [0.66, 0.72, 0.78], [0.9, 0.7, 0.32], [0.38, 0.68, 0.94], [0.94, 0.38, 0.22]];
    const hc = helmCols[Math.min(hLv - 1, 4)];
    const he = hLv >= 5 ? mulC(glow, 0.38) : BLACK;
    part(rig.helmetAnchor, 'sDome', charMat(hc, 'metal', he), [0, 0.3, -0.01], [-0.06, 0, 0], [0.49, 0.44, 0.51]);
    part(rig.helmetAnchor, 'pRim', gold, [0, 0.305, -0.01], [-0.06, 0, 0]);
    if (hLv >= 2) {
      const hornMat = charMat(hLv >= 4 ? [0.96, 0.8, 0.32] : [0.94, 0.9, 0.82], 'misc');
      const hs = 0.52 + hLv * 0.08;
      part(rig.helmetAnchor, 'pHorn', hornMat, [-0.2, 0.37, -0.01], undefined, [-hs, hs, hs]);
      part(rig.helmetAnchor, 'pHorn', hornMat, [0.2, 0.37, -0.01], undefined, [hs, hs, hs]);
    }
    if (hLv >= 4) part(rig.helmetAnchor, 'pAxe', charMat(glow, 'metal', mulC(glow, 0.5)), [0, 0.52, -0.05], [-Math.PI / 2, 0, 0], [0.38, 0.42, 0.42]);
  }

  // ---------- Shield on the left forearm (Lv 1..5) ----------
  const sLv = upgrades.shield + (rig.isSuper ? 1 : 0);
  if (sLv > 0) {
    const shCols: Vec3[] = [[0.62, 0.4, 0.2], [0.58, 0.64, 0.72], [0.9, 0.7, 0.26], [0.26, 0.58, 0.94], [0.86, 0.26, 0.18]];
    const sc = shCols[Math.min(sLv - 1, 4)];
    const se = sLv >= 5 ? mulC(glow, 0.38) : BLACK;
    const sr = 0.62 + sLv * 0.08;
    part(rig.shieldAnchor, 'pShield', charMat(sc, 'metal', se), [-0.12, -0.14, 0.02], [0, -Math.PI / 2, 0], [sr, sr, sr]);
    part(rig.shieldAnchor, 'sDome', gold, [-0.12 - 0.11 * sr, -0.14, 0.02], [0, 0, Math.PI / 2], [0.16 * sr, 0.12 * sr, 0.16 * sr]);
  }

  // ---------- Pickaxe (Lv 0) or crescent war-axe (Lv 1..5) in the right fist ----------
  const wLv = upgrades.weapon + (rig.isSuper ? 2 : 0);
  const haftS = 1 + wLv * 0.07;
  part(rig.weaponAnchor, 'pHaft', charMat([0.66, 0.47, 0.28], 'wood'), undefined, undefined, [1, haftS, 1]);
  if (wLv === 0) {
    part(rig.weaponAnchor, 'pPick', charMat([0.7, 0.74, 0.8], 'metal'), [0, -0.8 * haftS, 0]);
  } else {
    const bCols: Vec3[] = [[0.78, 0.83, 0.9], [0.88, 0.93, 0.98], [0.96, 0.8, 0.32], [0.36, 0.9, 0.92], [1.0, 0.44, 0.18]];
    const wc = bCols[Math.min(wLv - 1, 4)];
    const we = wLv >= 4 ? mulC(wc, 0.42) : BLACK;
    const bladeMat = charMat(wc, 'metal', we);
    const bs = 0.46 + wLv * 0.07;
    part(rig.weaponAnchor, 'pAxe', bladeMat, [0, -0.7 * haftS, 0], undefined, [bs, bs, bs]);
    if (wLv >= 3) part(rig.weaponAnchor, 'pAxe', bladeMat, [0, -0.7 * haftS, 0], [0, Math.PI, 0], [bs * 0.8, bs * 0.8, bs * 0.8]);
  }

  // ---------- Feathered wings on the back (Lv 1..5) ----------
  const wiLv = upgrades.wings + (rig.isSuper ? 1 : 0);
  if (wiLv > 0) {
    const wiCols: Vec3[] = [[0.88, 0.85, 0.8], [0.68, 0.86, 0.94], [0.96, 0.8, 0.3], [0.39, 0.92, 0.76], [1.0, 0.48, 0.24]];
    const wic = wiCols[Math.min(wiLv - 1, 4)];
    const wie = wiLv >= 4 ? mulC(wic, 0.4) : BLACK;
    const wMat = charMat(wic, 'misc', wie);
    const ws = 0.55 + wiLv * 0.08;
    rig.leftWing = part(rig.wingsAnchor, 'pWing', wMat, [-0.13, 0.42, -0.22], [0, -0.55, -0.22], [-ws, ws, ws]);
    rig.rightWing = part(rig.wingsAnchor, 'pWing', wMat, [0.13, 0.42, -0.22], [0, 0.55, 0.22], [ws, ws, ws]);
  }
}

// ---------------------------------------------------------------------------
// Pose tracks
// ---------------------------------------------------------------------------
const POSE_KEYS = [
  'bob', 'px', 'lift', 'fall', 'pelP', 'pelY', 'pelR', 'spP', 'spY', 'spR', 'hdP', 'hdY',
  'lSP', 'lSR', 'lE', 'lW', 'rSP', 'rSY', 'rSR', 'rE', 'rW', 'lHP', 'lHR', 'lK', 'lF', 'rHP', 'rHR', 'rK', 'rF', 'cloth',
] as const;
type PoseKey = (typeof POSE_KEYS)[number];
export type Pose = Record<PoseKey, number>;
type Ease = (k: number) => number;
type PoseTrack = [number, Pose, Ease?][];

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeInOut: Ease = (k) => k * k * (3 - 2 * k);
const easeIn: Ease = (k) => k * k * k;
const easeOut: Ease = (k) => 1 - (1 - k) * (1 - k) * (1 - k);

function basePose(extra?: Partial<Pose>): Pose {
  const p = {} as Pose;
  for (const k of POSE_KEYS) p[k] = 0;
  if (extra) Object.assign(p, extra);
  return p;
}
function mixPose(a: Pose, b: Pose, k: number): Pose {
  const p = {} as Pose;
  for (const key of POSE_KEYS) {
    const va = a[key] || 0;
    const vb = b[key] || 0;
    p[key] = va + (vb - va) * k;
  }
  return p;
}
function samplePoseTrack(track: PoseTrack, t: number): Pose {
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i];
    const b = track[i + 1];
    if (t <= b[0]) {
      const k = clamp01((t - a[0]) / Math.max(1e-4, b[0] - a[0]));
      return mixPose(a[1], b[1], (b[2] || easeInOut)(k));
    }
  }
  return track[track.length - 1][1];
}

/** Smooth spline through all keys (one continuous motion, no stop at each key). */
function samplePoseSpline(track: PoseTrack, t: number): Pose {
  const n = track.length;
  t = clamp01(t);
  let i = 0;
  while (i < n - 2 && t > track[i + 1][0]) i++;
  const t0 = track[i][0];
  const t1 = track[i + 1][0];
  const h = Math.max(1e-4, t1 - t0);
  const k = clamp01((t - t0) / h);
  const k2 = k * k;
  const k3 = k2 * k;
  const h00 = 2 * k3 - 3 * k2 + 1;
  const h10 = k3 - 2 * k2 + k;
  const h01 = -2 * k3 + 3 * k2;
  const h11 = k3 - k2;
  const tan = (j: number, key: PoseKey): number => {
    if (j === 0 || j === n - 1) return 0;
    const a = track[j - 1];
    const b = track[j + 1];
    return ((b[1][key] || 0) - (a[1][key] || 0)) / Math.max(1e-4, b[0] - a[0]);
  };
  const p = {} as Pose;
  for (const key of POSE_KEYS) {
    const pa = track[i][1][key] || 0;
    const pb = track[i + 1][1][key] || 0;
    p[key] = h00 * pa + h10 * h * tan(i, key) + h01 * pb + h11 * h * tan(i + 1, key);
  }
  return p;
}

function poseIdle(t: number, H: number): Pose {
  const b = Math.sin(t * 1.9);
  const sway = Math.sin(t * 0.62);
  const gs = Math.sin(t * 0.37);
  const glance = Math.pow(Math.max(0, gs), 3) * 0.5 - Math.pow(Math.max(0, -Math.sin(t * 0.37 + 1.3)), 4) * 0.3;
  return basePose({
    bob: 0.006 * b, px: 0.025 * sway, pelR: 0.035 * sway,
    spP: H + 0.025 * b, spY: 0.05 * sway, spR: -0.05 * sway,
    hdP: -H * 0.8 - 0.03 * b, hdY: glance,
    lSP: 0.06 + 0.03 * b, lSR: -0.2 - 0.025 * b, lE: -0.32 - 0.05 * b,
    rSP: -0.28 + 0.02 * b, rSR: 0.22, rE: -1.35, rW: -1.9,
    lHP: -0.06 - 0.05 * sway, lHR: -0.07, lK: 0.16 + 0.12 * Math.max(0, sway),
    rHP: -0.06 + 0.05 * sway, rHR: 0.07, rK: 0.16 + 0.12 * Math.max(0, -sway),
    cloth: 0.03 * b,
  });
}

function poseWalk(w: number, H: number, anim: string): Pose {
  const s = Math.sin(w);
  const c = Math.cos(w);
  const c2 = Math.cos(2 * w);
  const amp = anim === 'lope' ? 0.68 : anim === 'glide' ? 0.42 : anim === 'march' ? 0.5 : 0.56;
  const sw = anim === 'swagger' ? 1.8 : 1.0;
  const cl = Math.max(0, c);
  const cr = Math.max(0, -c);
  const kAmp = amp / 0.56;
  return basePose({
    lHP: -amp * s, rHP: amp * s, lHR: -0.05, rHR: 0.05,
    lK: 0.1 + 1.05 * cl * Math.sqrt(cl) * kAmp,
    rK: 0.1 + 1.05 * cr * Math.sqrt(cr) * kAmp,
    lF: -0.22 * cl + 0.2 * Math.max(0, -s) * (1 - cl),
    rF: -0.22 * cr + 0.2 * Math.max(0, s) * (1 - cr),
    pelY: 0.16 * s, pelR: 0.045 * c * sw, pelP: 0.04,
    spP: H + 0.06 + 0.03 * c2, spY: -0.3 * s, spR: -0.035 * c * sw,
    hdP: -(H + 0.06) * 0.85 - 0.02 * c2, hdY: 0.22 * s,
    lSP: 0.48 * s, lSR: -0.16, lE: -0.32 - 0.6 * Math.max(0, -s),
    rSP: -0.3 - 0.12 * s, rSR: 0.22, rE: -1.35 + 0.08 * s, rW: -1.9,
    bob: 0.012 * c2,
    cloth: 0.1 * Math.sin(2 * w - 1.1),
  });
}

const POSE_TRACKS = new Map<string, PoseTrack>();
function getTrack(kind: 'attack' | 'death', H: number): PoseTrack {
  const key = kind + H;
  const cached = POSE_TRACKS.get(key);
  if (cached) return cached;
  let tr: PoseTrack;
  if (kind === 'attack') {
    const ready = basePose({ spP: H + 0.10, hdP: -(H + 0.10) * 0.8, lSP: -0.30, lSR: -0.25, lE: -0.85, rSP: -0.75, rSR: 0.25, rE: -1.0, rW: -1.25, lHP: -0.22, lHR: -0.08, lK: 0.32, rHP: 0.10, rHR: 0.08, rK: 0.30 });
    // Anticipation: crouch, coil the torso, pickaxe raised up and out over the right shoulder
    const wind = basePose({ pelY: 0.30, pelP: -0.04, spP: H - 0.18, spY: 0.65, spR: 0.10, hdP: -(H - 0.18) * 0.5 + 0.05, hdY: -0.35, lSP: -0.85, lSR: -0.45, lE: -0.70, rSP: -2.7, rSY: -0.45, rSR: 0.75, rE: -1.5, rW: 1.0, lHP: -0.38, lHR: -0.10, lK: 0.38, rHP: 0.20, rHR: 0.12, rK: 0.45, cloth: -0.10 });
    // Mid-swing: torso unwinds, pickaxe travels out to the side (curved arc instead of a straight chop)
    const side = basePose({ pelY: 0.05, pelP: 0.03, spP: H + 0.20, spY: 0.15, spR: 0.02, hdP: -(H + 0.20) * 0.7, hdY: -0.05, lSP: -0.20, lSR: -0.50, lE: -0.60, rSP: -1.9, rSY: 0.0, rSR: 0.95, rE: -0.55, rW: -0.10, lHP: -0.50, lHR: -0.10, lK: 0.55, rHP: 0.24, rHR: 0.10, rK: 0.52, cloth: 0.05 });
    // Impact: pickaxe comes across the front of the body, torso twisted to the left
    const strike = basePose({ pelY: -0.30, pelP: 0.12, spP: H + 0.62, spY: -0.50, spR: -0.08, hdP: -(H + 0.62) * 0.72, hdY: 0.15, lSP: 0.45, lSR: -0.45, lE: -0.55, rSP: -1.0, rSY: 0.45, rSR: -0.05, rE: -0.12, rW: -0.30, lHP: -0.62, lHR: -0.10, lK: 0.72, rHP: 0.28, rHR: 0.10, rK: 0.62, cloth: 0.12, bob: -0.02 });
    // Follow-through overshoot, then settle back
    const over = mixPose(strike, strike, 0); Object.assign(over, { spP: H + 0.70, spY: -0.58, rSP: -0.88, rSY: 0.55, rE: -0.05, rW: -0.42, lK: 0.80, rK: 0.70, cloth: 0.06, bob: -0.035 });
    tr = [[0, ready], [0.36, wind, easeInOut], [0.46, side, easeIn], [0.53, strike, ((k: number) => k)], [0.61, over, easeOut], [1.0, ready, easeInOut]];
  } else {
    const d0 = poseIdle(0, H);
    // Hit: stagger backwards, arms only recoil slightly
    const d1 = basePose({ spP: H - 0.22, hdP: 0.25, lSP: -0.30, lSR: -0.30, lE: -0.55, rSP: -0.40, rSR: 0.30, rE: -0.9, rW: -0.9, lHP: -0.3, lK: 0.4, rHP: -0.15, rK: 0.35, fall: 0.15, cloth: -0.15 });
    // Knees buckle, arms start to rise forward
    const d2 = basePose({ spP: H - 0.26, hdP: 0.42, hdY: 0.15, lSP: -1.05, lSR: -0.55, lE: -0.6, rSP: -1.15, rSR: 0.6, rE: -0.65, rW: -0.7, lHP: -1.05, lK: 1.25, rHP: -0.75, rK: 1.05, fall: 0.55, lift: 0.04, cloth: -0.2 });
    // Tipping over backwards, arms swing up high
    const d2b = basePose({ spP: H - 0.30, hdP: 0.40, hdY: 0.30, lSP: -1.9, lSR: -0.7, lE: -0.45, rSP: -1.8, rSR: 0.85, rE: -0.45, rW: -0.5, lHP: -0.8, lK: 0.9, rHP: -0.85, rK: 1.0, fall: 1.05, lift: 0.08, cloth: -0.28 });
    // Lying on the back, arms flopped above the head
    const d3 = basePose({ spP: -0.20, hdP: 0.30, hdY: 0.45, lSP: -2.5, lSR: -0.8, lE: -0.3, rSP: -2.2, rSR: 1.0, rE: -0.25, rW: -0.4, lHP: -0.45, lK: 0.55, rHP: -0.85, rK: 0.95, fall: 1.42, lift: 0.10, cloth: -0.3 });
    tr = [[0, d0], [0.22, d1], [0.50, d2], [0.76, d2b], [1.0, d3]];
  }
  POSE_TRACKS.set(key, tr);
  return tr;
}

const DEATH_DURATION = 1.0;

/**
 * Eased skeletal animation: evaluates the idle / walk / attack / death pose for this frame,
 * blends it smoothly from the previous pose, and writes it into the joint hierarchy.
 */
export function updateRigAnimation(
  rig: AnimatedRig,
  time: number,
  phaseOffset: number,
  state: 'idle' | 'walk' | 'attack' | 'dead',
  attackProgress: number
): void {
  const H = HUNCH[rig.faction] ?? 0.2;
  const anim = FACTIONS[rig.faction].animStyle;
  const ph = time + phaseOffset;

  let target: Pose;
  if (state === 'dead') {
    if (rig.deathStart === undefined) rig.deathStart = time;
    target = samplePoseSpline(getTrack('death', H), clamp01((time - rig.deathStart) / DEATH_DURATION));
  } else {
    rig.deathStart = undefined;
    if (state === 'walk') {
      const freq = anim === 'lope' ? 11.0 : anim === 'glide' ? 8.0 : 9.6;
      target = poseWalk(ph * freq, H, anim);
    } else if (state === 'attack') {
      target = samplePoseTrack(getTrack('attack', H), clamp01(attackProgress));
    } else {
      target = poseIdle(ph, H);
    }
  }

  // Smoothly blend between states (walk -> attack -> idle) instead of popping
  let P = target;
  if (rig.pose && rig.poseT !== undefined && state !== 'dead') {
    const dt = Math.max(0, Math.min(0.1, time - rig.poseT));
    P = mixPose(rig.pose, target, 1 - Math.exp(-dt * 22));
  }
  rig.pose = P;
  rig.poseT = time;

  const j = rig.joints;
  const legLen = (hp: number, hr: number, k: number) => (L1 * Math.cos(P.pelP + hp) + L2 * Math.cos(P.pelP + hp + k)) * Math.cos(hr) + AH - HIP_Y;
  const pelvisY = Math.max(legLen(P.lHP, P.lHR, P.lK), legLen(P.rHP, P.rHR, P.rK)) + P.bob;

  j.rootFall.position.set(0, P.lift, 0);
  j.rootFall.rotation.set(-P.fall, 0, 0);
  j.pelvis.position.set(P.px, pelvisY, 0);
  j.pelvis.rotation.set(P.pelP, P.pelY, P.pelR);
  j.spine.rotation.set(P.spP, P.spY, P.spR);
  j.head.rotation.set(P.hdP, P.hdY, 0);
  j.lShoulder.rotation.set(P.lSP, 0, P.lSR);
  j.lElbow.rotation.set(P.lE, 0, 0);
  j.lWrist.rotation.set(P.lW, 0, 0);
  j.rShoulder.rotation.set(P.rSP, P.rSY, P.rSR);
  j.rElbow.rotation.set(P.rE, 0, 0);
  j.rWrist.rotation.set(P.rW, 0, 0);
  j.lHip.rotation.set(P.lHP, 0, P.lHR);
  j.lKnee.rotation.set(P.lK, 0, 0);
  j.lAnkle.rotation.set(-(P.pelP + P.lHP + P.lK) + P.lF, 0, 0);
  j.rHip.rotation.set(P.rHP, 0, P.rHR);
  j.rKnee.rotation.set(P.rK, 0, 0);
  j.rAnkle.rotation.set(-(P.pelP + P.rHP + P.rK) + P.rF, 0, 0);

  // Cloth flaps pushed by the thighs, cape swaying behind the Super Peon
  const frontPush = Math.min(0, Math.min(P.lHP, P.rHP)) * 0.85 - 0.06 + P.cloth;
  const backPush = Math.max(0, Math.max(P.lHP, P.rHP)) * 0.85 + 0.06 - P.cloth * 0.7;
  rig.clothFront.rotation.set(frontPush, 0, 0);
  rig.clothBack.rotation.set(-backPush, Math.PI, 0);
  if (rig.cape) {
    const capeSw = Math.max(0, Math.max(P.lHP, P.rHP)) * 0.3 + 0.16 + P.cloth * 0.5;
    rig.cape.rotation.set(-capeSw, Math.PI, 0);
  }

  // Feathered wing flaps
  if (rig.leftWing && rig.rightWing) {
    const walking = state === 'walk';
    const flap = Math.sin(ph * (walking ? 9.6 : 3.2)) * (walking ? 0.38 : 0.12);
    rig.leftWing.rotation.set(0, -(0.55 - flap), -0.22 - flap * 0.4);
    rig.rightWing.rotation.set(0, 0.55 - flap, 0.22 + flap * 0.4);
  }
}
