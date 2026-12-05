export interface MapMeta {
  name: string;
  sourceFormat: 'w3x' | 'json';
  tileset: string;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  tileSize: number;
  groundTiles: string[];
  cliffTiles: string[];
}

export interface TerrainGrid {
  heights: number[];
  tiles: number[];
  layers: number[];
  water: number[];
}

export interface StartLocation {
  slot: number;
  x: number;
  y: number;
}

export interface DoodadPlacement {
  id: string;
  x: number;
  y: number;
  scale: number;
  angle: number;
}

export interface W3ObjectMod {
  id: string;
  value: string | number;
}

export interface W3ObjectEntry {
  baseId: string;
  id: string;
  mods: Record<string, string | number>;
}

export interface NostalgiaMap {
  meta: MapMeta;
  terrain: TerrainGrid;
  startLocations: StartLocation[];
  doodads: DoodadPlacement[];
  units?: W3ObjectEntry[];
  upgrades?: W3ObjectEntry[];
  items?: W3ObjectEntry[];
  jassSummary?: {
    lineCount: number;
    hasTriggers: boolean;
    sampleFunctions: string[];
  };
}

export type FactionId = 'peon' | 'human' | 'belf' | 'ghoul';

export interface FactionConfig {
  id: FactionId;
  name: string;
  workerName: string;
  superName: string;
  garageName: string;
  pimperyName: string;
  towerName: string;
  rawcodes: {
    worker: string;
    superUnit: string;
    garage: string;
    pimpery: string;
    tower: string;
  };
  palette: {
    skin: number;
    primary: number;
    secondary: number;
    accent: number;
    glow: number;
  };
  animStyle: 'swagger' | 'march' | 'glide' | 'lope';
}

export interface UpgradeState {
  weapon: number;
  helmet: number;
  shield: number;
  wings: number;
  life: number;
  spawn: number;
  foodCap: number;
  mineTier: number;
  crit: number;
  poison: number;
  dodge: number;
  stun: number;
  pulverize: number;
  spiked: number;
}
