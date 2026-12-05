import type { FactionConfig, FactionId } from '../w3x/types';

export const FACTIONS: Record<FactionId, FactionConfig> = {
  peon: {
    id: 'peon',
    name: 'Ironjaw Peons',
    workerName: 'Peon',
    superName: 'Super Peon',
    garageName: 'Pimp Garage',
    pimperyName: 'Peon Pimpery',
    towerName: 'Spiked Watchtower',
    rawcodes: {
      worker: 'opeo',
      superUnit: 'o000',
      garage: 'otrb',
      pimpery: 'o00J',
      tower: 'owtw',
    },
    palette: {
      skin: 0x628c3a,
      primary: 0x9c3d28,
      secondary: 0x5c4330,
      accent: 0xe8a838,
      glow: 0xff6b2b,
    },
    animStyle: 'swagger',
  },
  human: {
    id: 'human',
    name: 'Crownland Peasants',
    workerName: 'Peasant',
    superName: 'Super Peasant',
    garageName: 'Peasant Garage',
    pimperyName: 'Peasant Pimpery',
    towerName: 'Bastion Tower',
    rawcodes: {
      worker: 'o002',
      superUnit: 'o006',
      garage: 'o003',
      pimpery: 'o004',
      tower: 'o005',
    },
    palette: {
      skin: 0xe6b895,
      primary: 0x2a5ea8,
      secondary: 0x6e5c4a,
      accent: 0xf2c94c,
      glow: 0x56ccf2,
    },
    animStyle: 'march',
  },
  belf: {
    id: 'belf',
    name: 'Sunspire Elves',
    workerName: 'Blood Elf',
    superName: 'Super Belf',
    garageName: 'Belf Garage',
    pimperyName: 'Belf Pimpery',
    towerName: 'Arcane Spire',
    rawcodes: {
      worker: 'o007',
      superUnit: 'o00B',
      garage: 'o008',
      pimpery: 'o00A',
      tower: 'o009',
    },
    palette: {
      skin: 0xf0c9a8,
      primary: 0xa81d34,
      secondary: 0xd9a84e,
      accent: 0x4ef29b,
      glow: 0x58ff9c,
    },
    animStyle: 'glide',
  },
  ghoul: {
    id: 'ghoul',
    name: 'Blighted Ghouls',
    workerName: 'Ghoul',
    superName: 'Super Undead',
    garageName: 'Ghoul Garage',
    pimperyName: 'Ghoul Pimpery',
    towerName: 'Gothic Obelisk',
    rawcodes: {
      worker: 'o00C',
      superUnit: 'o00G',
      garage: 'o00E',
      pimpery: 'o00D',
      tower: 'o00F',
    },
    palette: {
      skin: 0x7a8c84,
      primary: 0x3b4d5e,
      secondary: 0x262933,
      accent: 0x93f542,
      glow: 0x7eff5c,
    },
    animStyle: 'lope',
  },
};

export interface UpgradeCatalogItem {
  key:
    | 'weapon'
    | 'helmet'
    | 'shield'
    | 'wings'
    | 'life'
    | 'spawn'
    | 'foodCap'
    | 'mineTier'
    | 'crit'
    | 'poison'
    | 'dodge'
    | 'stun'
    | 'pulverize'
    | 'spiked';
  rawcode: string;
  name: string;
  category: 'gear' | 'macro' | 'passive';
  baseCost: number;
  costStep: number;
  maxLevel: number;
  description: string;
  accentColor: string;
}

export const UPGRADE_CATALOG: UpgradeCatalogItem[] = [
  {
    key: 'weapon',
    rawcode: 'R002',
    name: 'Weapon Forge',
    category: 'gear',
    baseCost: 25,
    costStep: 25,
    maxLevel: 5,
    description: '+6 ATK & upgrades 3D weapon model (Club -> Titan Blade)',
    accentColor: '#e87a38',
  },
  {
    key: 'helmet',
    rawcode: 'R003',
    name: 'War Helmet',
    category: 'gear',
    baseCost: 25,
    costStep: 25,
    maxLevel: 5,
    description: '+2 Armor, +25 HP & equips tiered 3D helm',
    accentColor: '#d9b44a',
  },
  {
    key: 'shield',
    rawcode: 'R004',
    name: 'Battle Shield',
    category: 'gear',
    baseCost: 30,
    costStep: 30,
    maxLevel: 5,
    description: '+3 Armor & equips tiered 3D off-hand shield',
    accentColor: '#5aa9e6',
  },
  {
    key: 'wings',
    rawcode: 'R007',
    name: 'Aether Wings',
    category: 'gear',
    baseCost: 40,
    costStep: 35,
    maxLevel: 5,
    description: '+18% Move Speed & animated 3D wings',
    accentColor: '#63e6be',
  },
  {
    key: 'life',
    rawcode: 'R001',
    name: 'Peon Life',
    category: 'macro',
    baseCost: 20,
    costStep: 20,
    maxLevel: 10,
    description: '+40 Max HP for all workers',
    accentColor: '#52c41a',
  },
  {
    key: 'spawn',
    rawcode: 'R008',
    name: 'Increase Spawn',
    category: 'macro',
    baseCost: 75,
    costStep: 65,
    maxLevel: 5,
    description: '+1 unit per Garage wave',
    accentColor: '#faad14',
  },
  {
    key: 'foodCap',
    rawcode: 'R00A',
    name: 'Food Cap',
    category: 'macro',
    baseCost: 35,
    costStep: 30,
    maxLevel: 8,
    description: '+6 max active army size',
    accentColor: '#f59f00',
  },
  {
    key: 'mineTier',
    rawcode: 'n003',
    name: 'Upgrade Gold Mine',
    category: 'macro',
    baseCost: 60,
    costStep: 65,
    maxLevel: 6,
    description: 'Upgrade Gold Mine tier (Typical -> Elite 6) for faster income',
    accentColor: '#ffd43b',
  },
  {
    key: 'crit',
    rawcode: 'R000',
    name: 'Critical Hit',
    category: 'passive',
    baseCost: 50,
    costStep: 45,
    maxLevel: 5,
    description: '+12% chance per rank for 2.2x strike',
    accentColor: '#ff4d4f',
  },
  {
    key: 'poison',
    rawcode: 'R005',
    name: 'Poison Weapons',
    category: 'passive',
    baseCost: 65,
    costStep: 50,
    maxLevel: 5,
    description: 'Applies stacking venom DoT & slow',
    accentColor: '#52c41a',
  },
  {
    key: 'dodge',
    rawcode: 'R006',
    name: 'Dodge',
    category: 'passive',
    baseCost: 55,
    costStep: 45,
    maxLevel: 5,
    description: '+10% evasion against incoming hits',
    accentColor: '#40a9ff',
  },
  {
    key: 'stun',
    rawcode: 'R009',
    name: 'Stun Hit',
    category: 'passive',
    baseCost: 90,
    costStep: 60,
    maxLevel: 4,
    description: 'Chance to bash & stun target for 1.1s',
    accentColor: '#36cfc9',
  },
  {
    key: 'pulverize',
    rawcode: 'R00I',
    name: 'Pulverize',
    category: 'passive',
    baseCost: 110,
    costStep: 70,
    maxLevel: 4,
    description: 'Cleave shockwave hits nearby enemies',
    accentColor: '#ff7a45',
  },
  {
    key: 'spiked',
    rawcode: 'R00J',
    name: 'Spiked Armor',
    category: 'passive',
    baseCost: 95,
    costStep: 65,
    maxLevel: 4,
    description: 'Reflects melee damage back to attackers',
    accentColor: '#73d13d',
  },
];

/**
 * Tile rawcode -> stylized hand-painted RGB color for W3E ground tiles.
 */
export const TILE_COLORS: Record<string, [number, number, number]> = {
  Ldrt: [134, 108, 72],
  Ldrg: [112, 126, 68],
  Lgrs: [84, 132, 62],
  Lgrd: [66, 110, 52],
  Bdrt: [148, 104, 72],
  Isnw: [204, 218, 226],
  Vcrp: [86, 82, 92],
  Zsan: [188, 162, 108],
  Adrt: [122, 98, 72],
  Agrs: [76, 118, 66],
  Vgrt: [98, 112, 74],
  Fgrd: [82, 104, 58],
  Fgrs: [96, 122, 64],
  Oaby: [58, 52, 62],
  Osmb: [112, 98, 92],
};
