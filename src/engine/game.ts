import * as THREE from 'three';
import { FACTIONS, UPGRADE_CATALOG } from '../assets/manifest';
import {
  applyPimpGearToRig,
  createBuildingMesh,
  createUnitRig,
  updateRigAnimation,
  type AnimatedRig,
} from '../assets/proceduralModels';
import type { FactionId, NostalgiaMap, UpgradeState } from '../w3x/types';
import { RTSCameraController } from './camera';
import { TerrainSystem } from './terrain';

export type AppMode = 'play' | 'builder';
export type BuilderTool = 'raise' | 'lower' | 'flatten' | 'paint' | 'tree';
export type QualityLevel = 'low' | 'medium' | 'high';

interface UnitEntity {
  id: number;
  team: number;
  faction: FactionId;
  isSuper: boolean;
  rig: AnimatedRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  atk: number;
  armor: number;
  speed: number;
  range: number;
  attackCooldown: number;
  attackTimer: number;
  attackAnim: number;
  stunTimer: number;
  poisonTimer: number;
  poisonDps: number;
  state: 'idle' | 'walk' | 'attack' | 'dead';
  deathTimer: number;
  phase: number;
}

interface BuildingEntity {
  id: number;
  team: number;
  kind: 'garage' | 'pimpery' | 'tower' | 'mine';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  hpFill: THREE.Mesh;
  fireCooldown: number;
  alive: boolean;
}

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  target: UnitEntity;
  damage: number;
  team: number;
  speed: number;
}

interface SparkFX {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vy: number;
}

export interface TeamState {
  team: number;
  isPlayer: boolean;
  faction: FactionId;
  color: number;
  gold: number;
  kills: number;
  upgrades: UpgradeState;
  rallyPoint: THREE.Vector3;
  basePos: THREE.Vector3;
  spawnTimer: number;
  superCooldown: number;
  aiThinkTimer: number;
  alive: boolean;
}

export interface HudSnapshot {
  mode: AppMode;
  playerTeam: TeamState;
  unitCount: number;
  maxUnits: number;
  enemiesRemaining: number;
  elapsedSec: number;
  winnerTeam: number | null;
  lastEvent: string;
  mapName: string;
  w3xStats: string;
}

const TEAM_COLORS = [0x2f9e44, 0xe03131, 0x1971c2, 0xf08c00];

function defaultUpgrades(): UpgradeState {
  return {
    weapon: 0,
    helmet: 0,
    shield: 0,
    wings: 0,
    life: 0,
    spawn: 0,
    foodCap: 0,
    mineTier: 1,
    crit: 0,
    poison: 0,
    dodge: 0,
    stun: 0,
    pulverize: 0,
    spiked: 0,
  };
}

export class NostalgiaEngine {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public cameraCtrl!: RTSCameraController;
  public terrain!: TerrainSystem;

  public mode: AppMode = 'play';
  public builderTool: BuilderTool = 'raise';
  public builderTileIndex = 2;
  public quality: QualityLevel = 'medium';

  private container: HTMLElement;
  private map!: NostalgiaMap;
  private teams: TeamState[] = [];
  private units: UnitEntity[] = [];
  private buildings: BuildingEntity[] = [];
  private projectiles: Projectile[] = [];
  private fxList: SparkFX[] = [];
  private unitsGroup = new THREE.Group();
  private buildingsGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private rallyBeacon!: THREE.Mesh;
  private dirLight!: THREE.DirectionalLight;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private nextId = 1;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private winnerTeam: number | null = null;
  private lastEvent = 'Choose your race to enter the arena.';
  private playerFaction: FactionId = 'peon';
  private started = false;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private hudThrottle = 0;
  private isPointerDown = false;
  private pointerDownPos = { x: 0, y: 0 };

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Auto-detect mobile / low-power GPU for broad compatibility (Android/iOS/old laptops)
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    this.quality = isMobile ? 'low' : 'medium';

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'default',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.75));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = !isMobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b262c);
    this.scene.fog = new THREE.FogExp2(0x1b262c, 0.0042);

    this.camera = new THREE.PerspectiveCamera(46, container.clientWidth / container.clientHeight, 0.5, 420);

    // Warm Warcraft-inspired daylight lighting
    const hemi = new THREE.HemisphereLight(0xdceeff, 0x4b5c3e, 0.85);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xfff1d6, 1.35);
    this.dirLight.position.set(60, 95, 55);
    this.dirLight.castShadow = !isMobile;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 260;
    const d = 90;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    this.scene.add(this.unitsGroup, this.buildingsGroup, this.fxGroup);

    // Rally beacon mesh
    this.rallyBeacon = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.55, 24),
      new THREE.MeshBasicMaterial({ color: 0x69db7c, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.rallyBeacon.rotation.x = -Math.PI / 2;
    this.rallyBeacon.visible = false;
    this.scene.add(this.rallyBeacon);

    this.bindInteraction();
    window.addEventListener('resize', () => this.handleResize());
    this.animate();
  }

  public loadMap(map: NostalgiaMap, restartMatch = true) {
    this.map = map;
    if (this.terrain) {
      this.scene.remove(this.terrain.group);
    }
    this.terrain = new TerrainSystem(map);
    this.scene.add(this.terrain.group);

    const bounds = this.terrain.getWorldBounds();
    if (!this.cameraCtrl) {
      this.cameraCtrl = new RTSCameraController(this.camera, this.renderer.domElement, bounds);
    } else {
      this.cameraCtrl.setBounds(bounds);
    }
    this.cameraCtrl.focusOn(bounds.centerX, bounds.centerZ, 52);

    if (restartMatch && this.started) {
      this.startMatch(this.playerFaction);
    } else {
      this.pushHud();
    }
  }

  public startMatch(faction: FactionId) {
    this.playerFaction = faction;
    this.started = true;
    this.mode = 'play';
    this.winnerTeam = null;
    this.elapsed = 0;

    // Clear entities
    this.units = [];
    this.buildings = [];
    this.projectiles = [];
    this.fxList = [];
    this.unitsGroup.clear();
    this.buildingsGroup.clear();
    this.fxGroup.clear();

    const bounds = this.terrain.getWorldBounds();
    const center = new THREE.Vector3(bounds.centerX, this.terrain.getHeightAtWorld(bounds.centerX, bounds.centerZ), bounds.centerZ);

    // Pick 4 well-spaced start locations from the real Pimp My Peon map (or fallback corners)
    const preferredSlots = [0, 3, 8, 11];
    const basePositions: THREE.Vector3[] = [];
    for (const s of preferredSlots) {
      const loc = this.map.startLocations.find((l) => l.slot === s);
      if (loc) {
        basePositions.push(this.terrain.wc3ToWorld(loc.x, loc.y));
      }
    }
    while (basePositions.length < 4) {
      const idx = basePositions.length;
      const sx = idx % 2 === 0 ? bounds.maxX * 0.22 : bounds.maxX * 0.78;
      const sz = idx < 2 ? bounds.minZ * 0.78 : bounds.minZ * 0.22;
      basePositions.push(new THREE.Vector3(sx, this.terrain.getHeightAtWorld(sx, sz), sz));
    }

    const allFactions: FactionId[] = ['peon', 'human', 'belf', 'ghoul'];
    const orderedFactions = [faction, ...allFactions.filter((f) => f !== faction)];

    this.teams = orderedFactions.map((fac, idx) => ({
      team: idx,
      isPlayer: idx === 0,
      faction: fac,
      color: TEAM_COLORS[idx],
      gold: idx === 0 ? 120 : 100,
      kills: 0,
      upgrades: defaultUpgrades(),
      rallyPoint: center.clone(),
      basePos: basePositions[idx].clone(),
      spawnTimer: 1.5,
      superCooldown: 0,
      aiThinkTimer: 5 + idx * 2,
      alive: true,
    }));

    // Build each team's base: Garage, Pimpery, Gold Mine, 2 Defense Towers
    for (const t of this.teams) {
      const bp = t.basePos;
      const dirToCenter = center.clone().sub(bp).setY(0).normalize();
      const perp = new THREE.Vector3(-dirToCenter.z, 0, dirToCenter.x);

      this.spawnBuilding(t, 'garage', bp.x, bp.z, 1800);
      this.spawnBuilding(t, 'pimpery', bp.x + perp.x * 5.2, bp.z + perp.z * 5.2, 1200);
      this.spawnBuilding(t, 'mine', bp.x - perp.x * 5.2, bp.z - perp.z * 5.2, 1400);

      // 2 forward towers facing arena center
      const t1 = bp.clone().addScaledVector(dirToCenter, 6.2).addScaledVector(perp, 3.2);
      const t2 = bp.clone().addScaledVector(dirToCenter, 6.2).addScaledVector(perp, -3.2);
      this.spawnBuilding(t, 'tower', t1.x, t1.z, 650);
      this.spawnBuilding(t, 'tower', t2.x, t2.z, 650);

      // Initial starter squad
      for (let i = 0; i < 3; i++) {
        this.spawnUnit(t, false);
      }
    }

    this.rallyBeacon.position.set(center.x, center.y + 0.12, center.z);
    this.rallyBeacon.visible = true;

    // Focus camera on player base
    const pBase = this.teams[0].basePos;
    this.cameraCtrl.focusOn(pBase.x, pBase.z, 36);
    this.lastEvent = `Deployed ${FACTIONS[faction].name}! Upgrade gear in the Pimpery and rally your squad.`;
    this.pushHud();
  }

  public setQuality(q: QualityLevel) {
    this.quality = q;
    const dpr = q === 'low' ? 1 : q === 'medium' ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = q !== 'low';
    this.dirLight.castShadow = q !== 'low';
    this.handleResize();
  }

  public setMode(mode: AppMode) {
    this.mode = mode;
    this.lastEvent = mode === 'builder' ? 'Map Builder active: click/drag terrain to sculpt or paint.' : 'Play Mode active.';
    this.pushHud();
  }

  public focusPlayerBase() {
    if (!this.teams[0]) return;
    this.cameraCtrl.focusOn(this.teams[0].basePos.x, this.teams[0].basePos.z, 36);
  }

  public setQuickRally(target: 'center' | 'defend' | 'attack') {
    const p = this.teams[0];
    if (!p) return;
    const bounds = this.terrain.getWorldBounds();
    if (target === 'center') {
      this.setRallyPoint(bounds.centerX, bounds.centerZ);
      this.lastEvent = 'Army rallying to Arena Center.';
    } else if (target === 'defend') {
      this.setRallyPoint(p.basePos.x, p.basePos.z);
      this.lastEvent = 'Army falling back to defend base.';
    } else {
      const enemy = this.teams.find((t) => !t.isPlayer && t.alive);
      if (enemy) {
        this.setRallyPoint(enemy.basePos.x, enemy.basePos.z);
        this.lastEvent = `All-in assault on ${FACTIONS[enemy.faction].name}!`;
      }
    }
    this.pushHud();
  }

  public setRallyPoint(wx: number, wz: number) {
    const p = this.teams[0];
    if (!p) return;
    const wy = this.terrain.getHeightAtWorld(wx, wz);
    p.rallyPoint.set(wx, wy, wz);
    this.rallyBeacon.position.set(wx, wy + 0.14, wz);
    this.rallyBeacon.visible = true;
    this.spawnSpark(wx, wy + 0.6, wz, 0x69db7c, 1.4);
  }

  public buyUpgrade(key: keyof UpgradeState, teamIdx = 0): boolean {
    const team = this.teams[teamIdx];
    if (!team || !team.alive) return false;
    const item = UPGRADE_CATALOG.find((u) => u.key === key);
    if (!item) return false;
    const cur = team.upgrades[key];
    if (cur >= item.maxLevel) return false;
    const cost = item.baseCost + (key === 'mineTier' ? cur - 1 : cur) * item.costStep;
    if (team.gold < cost) return false;

    team.gold -= cost;
    team.upgrades[key] = cur + 1;

    // Immediately upgrade all live units on this team (visual 3D gear + stats!)
    for (const u of this.units) {
      if (u.team === teamIdx && u.state !== 'dead') {
        this.syncUnitStatsAndGear(u, team);
        if (team.isPlayer) {
          this.spawnSpark(u.pos.x, u.pos.y + 1.4, u.pos.z, 0xffd43b, 0.9);
        }
      }
    }

    // If Gold Mine upgraded, rebuild its 3D model with richer gold veins!
    if (key === 'mineTier') {
      const mine = this.buildings.find((b) => b.team === teamIdx && b.kind === 'mine' && b.alive);
      if (mine) {
        this.buildingsGroup.remove(mine.mesh);
        const newMesh = createBuildingMesh('mine', team.faction, team.color, team.upgrades.mineTier);
        newMesh.position.copy(mine.pos);
        mine.mesh = newMesh;
        this.buildingsGroup.add(newMesh);
        this.spawnSpark(mine.pos.x, mine.pos.y + 1.8, mine.pos.z, 0xffd43b, 1.8);
      }
    }

    if (team.isPlayer) {
      this.lastEvent = `Upgraded ${item.name} to Lv ${team.upgrades[key]}!`;
      this.pushHud();
    }
    return true;
  }

  public summonSuperUnit(): boolean {
    const p = this.teams[0];
    if (!p || !p.alive || p.superCooldown > 0 || p.gold < 180) return false;
    p.gold -= 180;
    p.superCooldown = 35;
    this.spawnUnit(p, true);
    this.lastEvent = `Summoned ${FACTIONS[p.faction].superName}!`;
    this.pushHud();
    return true;
  }

  public exportMapJson(): string {
    return JSON.stringify(this.map);
  }

  private spawnBuilding(team: TeamState, kind: 'garage' | 'pimpery' | 'tower' | 'mine', x: number, z: number, maxHp: number) {
    const y = this.terrain.getHeightAtWorld(x, z);
    const mesh = createBuildingMesh(kind, team.faction, team.color, kind === 'mine' ? team.upgrades.mineTier : 1);
    mesh.position.set(x, y, z);

    // Building HP bar
    const barY = kind === 'tower' ? 4.9 : 3.6;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x111318, side: THREE.DoubleSide })
    );
    bg.position.set(0, barY, 0);
    mesh.add(bg);
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.16),
      new THREE.MeshBasicMaterial({ color: team.isPlayer ? 0x52c41a : 0xff6b6b, side: THREE.DoubleSide })
    );
    hpFill.position.set(0, barY, 0.02);
    mesh.add(hpFill);

    this.buildingsGroup.add(mesh);
    this.buildings.push({
      id: this.nextId++,
      team: team.team,
      kind,
      mesh,
      pos: new THREE.Vector3(x, y, z),
      hp: maxHp,
      maxHp,
      hpFill,
      fireCooldown: 0,
      alive: true,
    });
  }

  private getMaxFood(team: TeamState): number {
    return 10 + team.upgrades.foodCap * 6;
  }

  private countTeamUnits(teamIdx: number): number {
    let n = 0;
    for (const u of this.units) if (u.team === teamIdx && u.state !== 'dead') n++;
    return n;
  }

  private spawnUnit(team: TeamState, isSuper: boolean) {
    const angle = Math.random() * Math.PI * 2;
    const r = 2.6 + Math.random() * 1.4;
    const x = team.basePos.x + Math.cos(angle) * r;
    const z = team.basePos.z + Math.sin(angle) * r;
    const y = this.terrain.getHeightAtWorld(x, z);

    const rig = createUnitRig(team.faction, team.color, isSuper);
    rig.root.position.set(x, y, z);
    rig.selectRing.visible = team.isPlayer;
    this.unitsGroup.add(rig.root);

    const unit: UnitEntity = {
      id: this.nextId++,
      team: team.team,
      faction: team.faction,
      isSuper,
      rig,
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(),
      hp: 65,
      maxHp: 65,
      atk: 10,
      armor: 0,
      speed: 5.2,
      range: isSuper ? 2.6 : 1.9,
      attackCooldown: isSuper ? 0.72 : 0.95,
      attackTimer: 0,
      attackAnim: 0,
      stunTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      state: 'idle',
      deathTimer: 0,
      phase: Math.random() * Math.PI * 2,
    };

    this.syncUnitStatsAndGear(unit, team, true);
    this.units.push(unit);
  }

  private syncUnitStatsAndGear(u: UnitEntity, team: TeamState, fullHeal = false) {
    const up = team.upgrades;
    const mult = u.isSuper ? 3.5 : 1;
    const newMaxHp = Math.round((65 + up.life * 40 + up.helmet * 25) * mult);
    const delta = newMaxHp - u.maxHp;
    u.maxHp = newMaxHp;
    u.hp = fullHeal ? newMaxHp : Math.min(newMaxHp, u.hp + Math.max(0, delta));
    u.atk = Math.round((10 + up.weapon * 6) * (u.isSuper ? 2.6 : 1));
    u.armor = up.helmet * 2 + up.shield * 3 + (u.isSuper ? 6 : 0);
    u.speed = (5.2 + up.wings * 0.9) * (u.isSuper ? 1.25 : 1);
    applyPimpGearToRig(u.rig, up);
  }

  private spawnSpark(x: number, y: number, z: number, color: number, scale = 1) {
    if (this.fxList.length > 60) return;
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28 * scale, 0),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
    );
    mesh.position.set(x, y, z);
    this.fxGroup.add(mesh);
    this.fxList.push({ mesh, life: 0.45, maxLife: 0.45, vy: 2.2 });
  }

  private stepSimulation(dt: number) {
    if (!this.started || this.mode !== 'play' || this.winnerTeam !== null) return;
    this.elapsed += dt;

    // 1. Team economy, wave spawning & AI decisions
    for (const t of this.teams) {
      if (!t.alive) continue;
      const garage = this.buildings.find((b) => b.team === t.team && b.kind === 'garage' && b.alive);
      if (!garage) {
        t.alive = false;
        this.lastEvent = `${FACTIONS[t.faction].name} defeated!`;
        continue;
      }

      const mine = this.buildings.find((b) => b.team === t.team && b.kind === 'mine' && b.alive);
      const incomePerSec = mine ? 4 + t.upgrades.mineTier * 3.5 : 2;
      t.gold += incomePerSec * dt;

      if (t.superCooldown > 0) t.superCooldown = Math.max(0, t.superCooldown - dt);

      t.spawnTimer -= dt;
      if (t.spawnTimer <= 0) {
        t.spawnTimer = 5.5;
        const cap = this.getMaxFood(t);
        const cur = this.countTeamUnits(t.team);
        const toSpawn = Math.min(1 + t.upgrades.spawn, cap - cur);
        for (let i = 0; i < toSpawn; i++) {
          this.spawnUnit(t, false);
        }
      }

      // Simple smart AI for rival teams
      if (!t.isPlayer) {
        t.aiThinkTimer -= dt;
        if (t.aiThinkTimer <= 0) {
          t.aiThinkTimer = 3.2 + Math.random() * 2.5;
          const picks: (keyof UpgradeState)[] = ['weapon', 'helmet', 'shield', 'wings', 'life', 'spawn', 'mineTier', 'crit', 'dodge', 'foodCap'];
          const choice = picks[Math.floor(Math.random() * picks.length)];
          this.buyUpgrade(choice, t.team);

          // Rally AI army either to center or to attack another living base
          if (this.elapsed > 45 && Math.random() < 0.45) {
            const targetTeam = this.teams.find((o) => o.team !== t.team && o.alive);
            if (targetTeam) t.rallyPoint.copy(targetTeam.basePos);
          }
        }
      }
    }

    // Check victory / defeat
    const aliveTeams = this.teams.filter((t) => t.alive);
    if (!this.teams[0].alive) {
      this.winnerTeam = aliveTeams[0]?.team ?? 1;
      this.lastEvent = 'Your Pimp Garage fell! Click Play Again to rematch.';
      this.pushHud();
      return;
    } else if (aliveTeams.length === 1 && aliveTeams[0].isPlayer) {
      this.winnerTeam = 0;
      this.lastEvent = 'VICTORY! All rival Garages conquered!';
      this.pushHud();
      return;
    }

    // 2. Buildings (crystal rotation + tower defense firing)
    for (const b of this.buildings) {
      if (!b.alive) continue;
      const crystal = b.mesh.getObjectByName('floatingCrystal') ?? b.mesh.getObjectByName('towerOrb');
      if (crystal) {
        crystal.rotation.y += dt * 1.8;
        crystal.position.y += Math.sin(this.elapsed * 3 + b.id) * 0.004;
      }
      b.hpFill.scale.x = Math.max(0.001, b.hp / b.maxHp);
      b.hpFill.lookAt(this.camera.position);

      if (b.kind === 'tower') {
        b.fireCooldown -= dt;
        if (b.fireCooldown <= 0) {
          const target = this.findNearestEnemyUnit(b.pos, b.team, 14);
          if (target) {
            b.fireCooldown = 1.15;
            const projMesh = new THREE.Mesh(
              new THREE.SphereGeometry(0.24, 6, 6),
              new THREE.MeshBasicMaterial({ color: FACTIONS[this.teams[b.team].faction].palette.glow })
            );
            const startPos = b.pos.clone().add(new THREE.Vector3(0, 4.1, 0));
            projMesh.position.copy(startPos);
            this.fxGroup.add(projMesh);
            this.projectiles.push({ mesh: projMesh, pos: startPos, target, damage: 24, team: b.team, speed: 22 });
          }
        }
      }
    }

    // 3. Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.target.state === 'dead') {
        this.fxGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }
      const aim = p.target.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
      const diff = aim.sub(p.pos);
      const dist = diff.length();
      if (dist < 0.7) {
        this.applyDamage(p.target, p.damage, p.team, null);
        this.spawnSpark(p.pos.x, p.pos.y, p.pos.z, 0x5ce1e6, 0.8);
        this.fxGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      } else {
        p.pos.addScaledVector(diff.normalize(), p.speed * dt);
        p.mesh.position.copy(p.pos);
      }
    }

    // 4. Units movement, combat & animation
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.state === 'dead') {
        u.deathTimer -= dt;
        updateRigAnimation(u.rig, this.elapsed, u.phase, 'dead', 0);
        if (u.deathTimer <= 0) {
          this.unitsGroup.remove(u.rig.root);
          this.units.splice(i, 1);
        }
        continue;
      }

      // Poison DoT
      if (u.poisonTimer > 0) {
        u.poisonTimer -= dt;
        u.hp -= u.poisonDps * dt;
        if (u.hp <= 0) {
          this.killUnit(u, -1);
          continue;
        }
      }

      if (u.stunTimer > 0) {
        u.stunTimer -= dt;
        updateRigAnimation(u.rig, this.elapsed, u.phase, 'idle', 0);
        continue;
      }

      if (u.attackTimer > 0) u.attackTimer -= dt;

      // Acquire nearest enemy unit or building
      const enemyUnit = this.findNearestEnemyUnit(u.pos, u.team, 13);
      const enemyBldg = !enemyUnit ? this.findNearestEnemyBuilding(u.pos, u.team, 18) : null;
      const team = this.teams[u.team];

      let targetPos = team.rallyPoint;
      let inRange = false;

      if (enemyUnit) {
        targetPos = enemyUnit.pos;
        if (u.pos.distanceTo(enemyUnit.pos) <= u.range) {
          inRange = true;
          u.rig.root.lookAt(enemyUnit.pos.x, u.pos.y, enemyUnit.pos.z);
          if (u.attackTimer <= 0) {
            u.attackTimer = u.attackCooldown;
            u.attackAnim = 1.0;
            this.performMeleeHit(u, enemyUnit);
          }
        }
      } else if (enemyBldg) {
        targetPos = enemyBldg.pos;
        if (u.pos.distanceTo(enemyBldg.pos) <= u.range + 1.8) {
          inRange = true;
          u.rig.root.lookAt(enemyBldg.pos.x, u.pos.y, enemyBldg.pos.z);
          if (u.attackTimer <= 0) {
            u.attackTimer = u.attackCooldown;
            u.attackAnim = 1.0;
            enemyBldg.hp -= u.atk;
            this.spawnSpark(enemyBldg.pos.x, enemyBldg.pos.y + 1.4, enemyBldg.pos.z, 0xff922b, 0.7);
            if (enemyBldg.hp <= 0) {
              enemyBldg.alive = false;
              this.buildingsGroup.remove(enemyBldg.mesh);
              team.gold += enemyBldg.kind === 'garage' ? 150 : 60;
              this.spawnSpark(enemyBldg.pos.x, enemyBldg.pos.y + 2, enemyBldg.pos.z, 0xff6b2b, 2.5);
            }
          }
        }
      }

      if (u.attackAnim > 0) {
        u.attackAnim = Math.max(0, u.attackAnim - dt * 2.2);
      }

      if (!inRange) {
        const toTarget = new THREE.Vector3(targetPos.x - u.pos.x, 0, targetPos.z - u.pos.z);
        const dist = toTarget.length();
        if (dist > 1.5) {
          toTarget.normalize();
          // Light separation force so units fan out cleanly instead of stacking
          const sep = new THREE.Vector3();
          for (let j = 0; j < this.units.length; j++) {
            const other = this.units[j];
            if (other === u || other.state === 'dead') continue;
            const dx = u.pos.x - other.pos.x;
            const dz = u.pos.z - other.pos.z;
            const d2 = dx * dx + dz * dz;
            if (d2 > 0.001 && d2 < 1.35) {
              sep.x += dx / d2;
              sep.z += dz / d2;
            }
          }
          toTarget.addScaledVector(sep, 0.32).normalize();
          const slowMult = u.poisonTimer > 0 ? 0.75 : 1;
          u.pos.x += toTarget.x * u.speed * slowMult * dt;
          u.pos.z += toTarget.z * u.speed * slowMult * dt;
          u.pos.y = this.terrain.getHeightAtWorld(u.pos.x, u.pos.z);
          u.rig.root.position.copy(u.pos);
          u.rig.root.rotation.y = Math.atan2(toTarget.x, toTarget.z);
          u.state = 'walk';
        } else {
          u.state = 'idle';
        }
      } else {
        u.state = u.attackAnim > 0 ? 'attack' : 'idle';
      }

      updateRigAnimation(u.rig, this.elapsed, u.phase, u.state, 1 - u.attackAnim);
      u.rig.hpBarFill.scale.x = Math.max(0.001, u.hp / u.maxHp);
      u.rig.hpBarFill.lookAt(this.camera.position);
    }

    // 5. Spark FX
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const f = this.fxList[i];
      f.life -= dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.rotation.y += dt * 6;
      const ratio = Math.max(0, f.life / f.maxLife);
      f.mesh.scale.setScalar(ratio);
      if (f.life <= 0) {
        this.fxGroup.remove(f.mesh);
        this.fxList.splice(i, 1);
      }
    }
  }

  private performMeleeHit(attacker: UnitEntity, target: UnitEntity) {
    const atkTeam = this.teams[attacker.team];
    const defTeam = this.teams[target.team];

    // Dodge passive
    if (defTeam.upgrades.dodge > 0 && Math.random() < defTeam.upgrades.dodge * 0.1) {
      this.spawnSpark(target.pos.x, target.pos.y + 1.5, target.pos.z, 0x40a9ff, 0.75);
      return;
    }

    let dmg = attacker.atk;
    // Critical Hit passive
    if (atkTeam.upgrades.crit > 0 && Math.random() < atkTeam.upgrades.crit * 0.12) {
      dmg *= 2.2;
      this.spawnSpark(target.pos.x, target.pos.y + 1.6, target.pos.z, 0xff4d4f, 1.3);
    }

    // Poison Weapons passive
    if (atkTeam.upgrades.poison > 0) {
      target.poisonTimer = 3.0;
      target.poisonDps = atkTeam.upgrades.poison * 4;
      this.spawnSpark(target.pos.x, target.pos.y + 1.1, target.pos.z, 0x52c41a, 0.7);
    }

    // Stun Hit passive
    if (atkTeam.upgrades.stun > 0 && Math.random() < atkTeam.upgrades.stun * 0.1) {
      target.stunTimer = 1.1;
      this.spawnSpark(target.pos.x, target.pos.y + 1.8, target.pos.z, 0x36cfc9, 1.1);
    }

    // Pulverize AoE cleave passive
    if (atkTeam.upgrades.pulverize > 0 && Math.random() < 0.35) {
      const cleaveDmg = dmg * (0.25 + atkTeam.upgrades.pulverize * 0.12);
      for (const other of this.units) {
        if (other !== target && other.team !== attacker.team && other.state !== 'dead' && other.pos.distanceTo(target.pos) < 3.2) {
          this.applyDamage(other, cleaveDmg, attacker.team, attacker);
        }
      }
      this.spawnSpark(target.pos.x, target.pos.y + 0.5, target.pos.z, 0xff7a45, 1.5);
    }

    // Spiked Armor reflect
    if (defTeam.upgrades.spiked > 0) {
      attacker.hp -= dmg * (defTeam.upgrades.spiked * 0.08);
      if (attacker.hp <= 0) this.killUnit(attacker, target.team);
    }

    this.applyDamage(target, dmg, attacker.team, attacker);
  }

  private applyDamage(target: UnitEntity, rawDamage: number, attackerTeam: number, _attacker: UnitEntity | null) {
    if (target.state === 'dead') return;
    const reduction = 1 - (target.armor * 0.045) / (1 + target.armor * 0.045);
    target.hp -= Math.max(2, rawDamage * reduction);
    if (target.hp <= 0) {
      this.killUnit(target, attackerTeam);
    }
  }

  private killUnit(unit: UnitEntity, killerTeam: number) {
    if (unit.state === 'dead') return;
    unit.state = 'dead';
    unit.deathTimer = 1.1;
    unit.rig.selectRing.visible = false;
    if (killerTeam >= 0 && this.teams[killerTeam]) {
      this.teams[killerTeam].gold += unit.isSuper ? 85 : 14;
      this.teams[killerTeam].kills += 1;
    }
  }

  private findNearestEnemyUnit(pos: THREE.Vector3, myTeam: number, maxRange: number): UnitEntity | null {
    let best: UnitEntity | null = null;
    let bestDist = maxRange;
    for (const u of this.units) {
      if (u.team === myTeam || u.state === 'dead') continue;
      const d = u.pos.distanceTo(pos);
      if (d < bestDist) {
        bestDist = d;
        best = u;
      }
    }
    return best;
  }

  private findNearestEnemyBuilding(pos: THREE.Vector3, myTeam: number, maxRange: number): BuildingEntity | null {
    let best: BuildingEntity | null = null;
    let bestDist = maxRange;
    for (const b of this.buildings) {
      if (b.team === myTeam || !b.alive) continue;
      const d = b.pos.distanceTo(pos);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return best;
  }

  private pickTerrainPoint(clientX: number, clientY: number): THREE.Vector3 | null {
    if (!this.terrain) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.terrain.mesh);
    return hits.length > 0 ? hits[0].point : null;
  }

  private bindInteraction() {
    const dom = this.renderer.domElement;
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    dom.addEventListener('pointerdown', (e) => {
      if (e.button === 1) return;
      this.isPointerDown = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };

      if (this.mode === 'builder' && e.button === 0) {
        const pt = this.pickTerrainPoint(e.clientX, e.clientY);
        if (pt) this.applyBuilderAction(pt);
      }
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.isPointerDown || this.mode !== 'builder') return;
      if (this.builderTool === 'tree') return;
      const pt = this.pickTerrainPoint(e.clientX, e.clientY);
      if (pt) this.applyBuilderAction(pt);
    });

    dom.addEventListener('pointerup', (e) => {
      if (!this.isPointerDown) return;
      this.isPointerDown = false;

      if (this.mode === 'play' && this.started) {
        const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        if (moved < 10) {
          const pt = this.pickTerrainPoint(e.clientX, e.clientY);
          if (pt) {
            this.setRallyPoint(pt.x, pt.z);
          }
        }
      }
    });
  }

  private applyBuilderAction(pt: THREE.Vector3) {
    if (this.builderTool === 'tree') {
      this.terrain.addDoodadAtWorld(pt.x, pt.z);
    } else {
      this.terrain.applyBrush(pt.x, pt.z, this.builderTool, 3, this.builderTileIndex);
    }
  }

  private pushHud() {
    if (!this.map) return;
    const p = this.teams[0] ?? {
      team: 0,
      isPlayer: true,
      faction: this.playerFaction,
      color: TEAM_COLORS[0],
      gold: 0,
      kills: 0,
      upgrades: defaultUpgrades(),
      rallyPoint: new THREE.Vector3(),
      basePos: new THREE.Vector3(),
      spawnTimer: 0,
      superCooldown: 0,
      aiThinkTimer: 0,
      alive: true,
    };

    const enemiesRemaining = this.teams.filter((t) => !t.isPlayer && t.alive).length;
    const w3xStats = `${this.map.meta.width}x${this.map.meta.height} W3E • ${this.map.startLocations.length} spawns • ${this.map.doodads.length} doodads`;

    this.onHudUpdate({
      mode: this.mode,
      playerTeam: p,
      unitCount: this.countTeamUnits(0),
      maxUnits: this.getMaxFood(p),
      enemiesRemaining,
      elapsedSec: Math.floor(this.elapsed),
      winnerTeam: this.winnerTeam,
      lastEvent: this.lastEvent,
      mapName: this.map.meta.name,
      w3xStats,
    });
  }

  private handleResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private animate = () => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.cameraCtrl) this.cameraCtrl.update(dt);
    this.stepSimulation(dt);
    if (this.rallyBeacon.visible) {
      this.rallyBeacon.rotation.z += dt * 1.4;
    }
    this.renderer.render(this.scene, this.camera);

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.2) {
      this.hudThrottle = 0;
      this.pushHud();
    }
  };
}
