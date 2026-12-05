import './styles.css';
import { FACTIONS, TILE_COLORS, UPGRADE_CATALOG } from './assets/manifest';
import { NostalgiaEngine, type BuilderTool, type HudSnapshot, type QualityLevel } from './engine/game';
import { loadW3XFromBuffer } from './w3x/parsers';
import type { FactionId, NostalgiaMap } from './w3x/types';

const viewport = document.getElementById('viewport')!;
const mapBadge = document.getElementById('map-badge')!;
const statGold = document.getElementById('stat-gold')!;
const statArmy = document.getElementById('stat-army')!;
const statKills = document.getElementById('stat-kills')!;
const statRivals = document.getElementById('stat-rivals')!;
const eventToast = document.getElementById('event-toast')!;

const playDock = document.getElementById('play-dock')!;
const builderDock = document.getElementById('builder-dock')!;
const upgradeGrid = document.getElementById('upgrade-grid')!;
const builderStats = document.getElementById('builder-stats')!;
const tileSwatches = document.getElementById('tile-swatches')!;

const raceModal = document.getElementById('race-modal')!;
const raceGrid = document.getElementById('race-grid')!;
const endModal = document.getElementById('end-modal')!;
const endTitle = document.getElementById('end-title')!;
const endSubtitle = document.getElementById('end-subtitle')!;

const btnModePlay = document.getElementById('btn-mode-play')!;
const btnModeBuilder = document.getElementById('btn-mode-builder')!;
const btnHome = document.getElementById('btn-home')!;
const btnQuality = document.getElementById('btn-quality')!;
const orderSuper = document.getElementById('order-super') as HTMLButtonElement;

let activeTab: 'gear' | 'macro' | 'passive' = 'gear';
let latestHud: HudSnapshot | null = null;

const engine = new NostalgiaEngine(viewport, (snap) => {
  latestHud = snap;
  renderHud(snap);
});

// Populate Race Selector cards
(Object.keys(FACTIONS) as FactionId[]).forEach((fid) => {
  const f = FACTIONS[fid];
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'race-card';
  const hex = `#${f.palette.primary.toString(16).padStart(6, '0')}`;
  card.innerHTML = `
    <span class="race-swatch" style="background:${hex}"></span>
    <span class="race-name">${f.name}</span>
    <span class="race-meta">Worker: ${f.workerName}<br/>Hero: ${f.superName}<br/>Anim: ${f.animStyle}</span>
  `;
  card.addEventListener('click', () => {
    raceModal.classList.add('hidden');
    engine.startMatch(fid);
  });
  raceGrid.appendChild(card);
});

// Render Upgrade Cards for active tab
function renderUpgrades(snap: HudSnapshot) {
  const items = UPGRADE_CATALOG.filter((u) => u.category === activeTab);
  const up = snap.playerTeam.upgrades;
  const gold = Math.floor(snap.playerTeam.gold);

  upgradeGrid.innerHTML = '';
  for (const item of items) {
    const lv = up[item.key];
    const maxed = lv >= item.maxLevel;
    const cost = item.baseCost + (item.key === 'mineTier' ? lv - 1 : lv) * item.costStep;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'upg-card';
    btn.disabled = maxed || gold < cost;
    btn.innerHTML = `
      <div class="upg-top">
        <span class="upg-name">${item.name}</span>
        <span class="upg-lvl">Lv ${lv}/${item.maxLevel}</span>
      </div>
      <div class="upg-desc">${item.description}</div>
      <div class="upg-cost">${maxed ? 'MAXED' : `${cost} Gold`}</div>
    `;
    btn.addEventListener('click', () => {
      engine.buyUpgrade(item.key, 0);
    });
    upgradeGrid.appendChild(btn);
  }
}

function renderHud(snap: HudSnapshot) {
  mapBadge.textContent = snap.mapName;
  statGold.textContent = String(Math.floor(snap.playerTeam.gold));
  statArmy.textContent = `${snap.unitCount} / ${snap.maxUnits}`;
  statKills.textContent = String(snap.playerTeam.kills);
  statRivals.textContent = String(snap.enemiesRemaining);
  eventToast.textContent = snap.lastEvent;
  builderStats.textContent = snap.w3xStats;

  const isPlay = snap.mode === 'play';
  playDock.classList.toggle('hidden', !isPlay);
  builderDock.classList.toggle('hidden', isPlay);
  btnModePlay.classList.toggle('active', isPlay);
  btnModeBuilder.classList.toggle('active', !isPlay);

  const cd = Math.ceil(snap.playerTeam.superCooldown);
  orderSuper.disabled = cd > 0 || snap.playerTeam.gold < 180;
  orderSuper.textContent = cd > 0 ? `Super (${cd}s)` : 'Super (180g)';

  if (isPlay) {
    renderUpgrades(snap);
  }

  if (snap.winnerTeam !== null) {
    endModal.classList.remove('hidden');
    endTitle.textContent = snap.winnerTeam === 0 ? 'Arena Conquered!' : 'Garage Destroyed';
    endSubtitle.textContent = `Kills: ${snap.playerTeam.kills} • Time: ${Math.floor(snap.elapsedSec / 60)}m ${snap.elapsedSec % 60}s`;
  } else {
    endModal.classList.add('hidden');
  }
}

// Upgrade Tabs
document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeTab = (btn.dataset.tab as 'gear' | 'macro' | 'passive') || 'gear';
    if (latestHud) renderUpgrades(latestHud);
  });
});

// Quick Army Orders
document.getElementById('order-center')!.addEventListener('click', () => engine.setQuickRally('center'));
document.getElementById('order-defend')!.addEventListener('click', () => engine.setQuickRally('defend'));
document.getElementById('order-attack')!.addEventListener('click', () => engine.setQuickRally('attack'));
orderSuper.addEventListener('click', () => engine.summonSuperUnit());

// Top Controls
btnModePlay.addEventListener('click', () => engine.setMode('play'));
btnModeBuilder.addEventListener('click', () => engine.setMode('builder'));
btnHome.addEventListener('click', () => engine.focusPlayerBase());

const qualities: QualityLevel[] = ['low', 'medium', 'high'];
btnQuality.addEventListener('click', () => {
  const next = qualities[(qualities.indexOf(engine.quality) + 1) % qualities.length];
  engine.setQuality(next);
  btnQuality.textContent = `Q: ${next[0].toUpperCase()}${next.slice(1, 3)}`;
});

// Builder Tools
document.querySelectorAll<HTMLButtonElement>('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    engine.builderTool = (btn.dataset.tool as BuilderTool) || 'raise';
  });
});

// Tile Swatches for Map Builder
function buildTileSwatches(groundTiles: string[]) {
  tileSwatches.innerHTML = '';
  groundTiles.forEach((code, idx) => {
    const rgb = TILE_COLORS[code] ?? [90, 130, 70];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch-btn ${idx === engine.builderTileIndex ? 'active' : ''}`;
    btn.style.background = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    btn.title = code;
    btn.addEventListener('click', () => {
      engine.builderTileIndex = idx;
      engine.builderTool = 'paint';
      document.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.tool-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tool') === 'paint'));
    });
    tileSwatches.appendChild(btn);
  });
}

// Client-side .w3x importer
const inputW3X = document.getElementById('input-w3x') as HTMLInputElement;
inputW3X.addEventListener('change', async () => {
  const file = inputW3X.files?.[0];
  if (!file) return;
  try {
    const buf = await file.arrayBuffer();
    const map = loadW3XFromBuffer(buf);
    engine.loadMap(map, true);
    buildTileSwatches(map.meta.groundTiles);
    eventToast.textContent = `Imported ${file.name} (${map.meta.width}x${map.meta.height})`;
  } catch (err) {
    eventToast.textContent = `W3X import error: ${(err as Error).message}`;
  }
});

// Export Map JSON
document.getElementById('btn-export-json')!.addEventListener('click', () => {
  const blob = new Blob([engine.exportMapJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nostalgia-map.json';
  a.click();
  URL.revokeObjectURL(url);
});

// Rematch
document.getElementById('btn-rematch')!.addEventListener('click', () => {
  endModal.classList.add('hidden');
  raceModal.classList.remove('hidden');
});

// Boot: load Pimp My Peon map JSON extracted from the .w3x
async function boot() {
  const res = await fetch('./maps/pimp-my-peon.json');
  const map: NostalgiaMap = await res.json();
  engine.loadMap(map, false);
  buildTileSwatches(map.meta.groundTiles);
  btnQuality.textContent = `Q: ${engine.quality[0].toUpperCase()}${engine.quality.slice(1, 3)}`;
}

boot();
