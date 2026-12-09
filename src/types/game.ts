export type GameScreen =
  | 'TITLE'
  | 'MENU'
  | 'WORLDS'
  | 'MISSIONS'
  | 'SHIPS'
  | 'HANGAR'
  | 'PLAYING'
  | 'RESULTS';

export type WorldId =
  | 'blue_world'
  | 'red_planet'
  | 'cosmic_portal'
  | 'neon_city'
  | 'glacial_region'
  | 'desert_area'
  | 'area_51';

export type ShipId = 'valkyrie' | 'spectre' | 'furia' | 'aegis';

export type UpgradeKey = 'cannon' | 'shield' | 'propulsion' | 'magnetism';

export interface UpgradeLevels {
  cannon: number;
  shield: number;
  propulsion: number;
  magnetism: number;
}

export interface ShipConfig {
  id: ShipId;
  name: string;
  classLabel: string;
  description: string;
  cost: number;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  laserPattern: 'twin' | 'spread3' | 'heavy_twin' | 'prism4';
  baseHp: number;
  baseSpeed: number;
  baseDamage: number;
  baseShieldCapacity: number;
  missileCount: number;
}

export interface WorldConfig {
  id: WorldId;
  name: string;
  sectorName: string;
  description: string;
  imagePath: string;
  accentColor: string;
  nebulaTint: string;
  hazardType:
    | 'ice_asteroids'
    | 'magma_meteors'
    | 'rift_anomalies'
    | 'orbital_drones'
    | 'glacial_shards'
    | 'sand_storms'
    | 'classified_turrets';
  unlockCost: number;
  difficultyLabel: string;
  phaseOrder: number;
  accessMode: 'progression' | 'paid';
  priceBrl: number;
}

export interface MissionConfig {
  id: string;
  worldId: WorldId;
  order: number;
  title: string;
  objectiveText: string;
  type: 'patrol' | 'assault' | 'boss';
  waves: number;
  enemyCountPerWave: number;
  enemyHpMultiplier: number;
  enemyFireRateMultiplier: number;
  bossName?: string;
  bossHp?: number;
  rewardEnergy: number;
  scoreBonus: number;
}

export interface CompletedMissionRecord {
  missionId: string;
  bestScore: number;
  stars: number;
  completedAt: string;
  shipUsed: ShipId;
}

export interface PlayerSaveData {
  energyCoins: number;
  highScore: number;
  totalScore: number;
  totalKills: number;
  selectedShipId: ShipId;
  selectedWorldId: WorldId;
  unlockedShips: ShipId[];
  unlockedWorlds: WorldId[];
  upgrades: UpgradeLevels;
  completedMissions: Record<string, CompletedMissionRecord>;
  soundEnabled: boolean;
  autoFire: boolean;
}

export interface MissionResult {
  mission: MissionConfig;
  world: WorldConfig;
  ship: ShipConfig;
  victory: boolean;
  score: number;
  isNewRecord: boolean;
  enemiesDestroyed: number;
  energyCollected: number;
  rewardEarned: number;
  starsEarned: number;
  damageTakenPercent: number;
  durationSeconds: number;
}
