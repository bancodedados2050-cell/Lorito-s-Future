import { MISSIONS, SHIPS, WORLDS } from '../data/gameData';
import { PlayerSaveData, ShipConfig, UpgradeLevels } from '../types/game';

const STORAGE_KEY = 'loritos_future_save_v1';

export const DEFAULT_SAVE_DATA: PlayerSaveData = {
  energyCoins: 260,
  highScore: 0,
  totalScore: 0,
  totalKills: 0,
  selectedShipId: 'valkyrie',
  selectedWorldId: 'blue_world',
  unlockedShips: ['valkyrie'],
  unlockedWorlds: ['blue_world'],
  upgrades: {
    cannon: 1,
    shield: 1,
    propulsion: 1,
    magnetism: 1,
  },
  completedMissions: {},
  soundEnabled: true,
  autoFire: true,
};

export function loadSaveData(): PlayerSaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAVE_DATA;
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    const progressionWorlds = WORLDS.filter((w) => w.accessMode === 'progression');
    const progressionWorldIds = new Set(progressionWorlds.map((w) => w.id));
    const loadedWorlds = Array.isArray(parsed.unlockedWorlds)
      ? parsed.unlockedWorlds.filter((id) => progressionWorldIds.has(id))
      : [];
    if (!loadedWorlds.includes('blue_world')) {
      loadedWorlds.unshift('blue_world');
    }

    const completedMap = parsed.completedMissions ?? {};
    for (let i = 1; i < progressionWorlds.length; i++) {
      const prevWorld = progressionWorlds[i - 1];
      const curWorld = progressionWorlds[i];
      const prevBoss = MISSIONS.find((m) => m.worldId === prevWorld.id && m.type === 'boss');
      if (prevBoss && completedMap[prevBoss.id] && !loadedWorlds.includes(curWorld.id)) {
        loadedWorlds.push(curWorld.id);
      }
    }

    return {
      ...DEFAULT_SAVE_DATA,
      ...parsed,
      upgrades: {
        ...DEFAULT_SAVE_DATA.upgrades,
        ...(parsed.upgrades ?? {}),
      },
      completedMissions: parsed.completedMissions ?? {},
      unlockedShips:
        Array.isArray(parsed.unlockedShips) && parsed.unlockedShips.length > 0
          ? parsed.unlockedShips
          : ['valkyrie'],
      unlockedWorlds: loadedWorlds,
    };
  } catch {
    return DEFAULT_SAVE_DATA;
  }
}

export function persistSaveData(data: PlayerSaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function resetSaveData(): PlayerSaveData {
  persistSaveData(DEFAULT_SAVE_DATA);
  return DEFAULT_SAVE_DATA;
}

export interface EffectiveShipStats {
  maxHp: number;
  speed: number;
  laserDamage: number;
  fireIntervalMs: number;
  missileDamage: number;
  maxMissiles: number;
  shieldDurationSec: number;
  shieldCooldownSec: number;
  magnetRadius: number;
}

export function computeEffectiveStats(ship: ShipConfig, upgrades: UpgradeLevels): EffectiveShipStats {
  const cannonLvl = upgrades.cannon;
  const shieldLvl = upgrades.shield;
  const propLvl = upgrades.propulsion;
  const magLvl = upgrades.magnetism;

  return {
    maxHp: Math.round(ship.baseHp * (1 + (shieldLvl - 1) * 0.2)),
    speed: Math.round(ship.baseSpeed * (1 + (propLvl - 1) * 0.1)),
    laserDamage: Math.round(ship.baseDamage * (1 + (cannonLvl - 1) * 0.2)),
    fireIntervalMs: Math.max(95, Math.round(185 - (cannonLvl - 1) * 16)),
    missileDamage: Math.round(58 + ship.baseDamage * 1.6 + (cannonLvl - 1) * 18),
    maxMissiles: ship.missileCount + Math.floor((cannonLvl - 1) / 2),
    shieldDurationSec: +(3.2 * (ship.baseShieldCapacity / 100) + (shieldLvl - 1) * 0.55).toFixed(1),
    shieldCooldownSec: Math.max(5.5, +(11.5 - (shieldLvl - 1) * 0.9).toFixed(1)),
    magnetRadius: 85 + (magLvl - 1) * 48,
  };
}

export function isWorldAccessible(
  worldId: string,
  save: PlayerSaveData,
  paidUnlockedWorlds: string[] = []
): boolean {
  const world = WORLDS.find((w) => w.id === worldId);
  if (!world) return false;
  if (world.accessMode === 'paid') {
    return paidUnlockedWorlds.includes(world.id);
  }
  return save.unlockedWorlds.includes(world.id);
}

export function isMissionUnlocked(
  missionId: string,
  save: PlayerSaveData,
  paidUnlockedWorlds: string[] = []
): boolean {
  const mission = MISSIONS.find((m) => m.id === missionId);
  if (!mission) return false;
  if (!isWorldAccessible(mission.worldId, save, paidUnlockedWorlds)) return false;
  if (mission.order === 1) return true;
  const prevMission = MISSIONS.find(
    (m) => m.worldId === mission.worldId && m.order === mission.order - 1
  );
  if (!prevMission) return true;
  return Boolean(save.completedMissions[prevMission.id]);
}

export function getNextWorldId(worldId: string) {
  const idx = WORLDS.findIndex((w) => w.id === worldId);
  if (idx === -1 || idx + 1 >= WORLDS.length) return null;
  return WORLDS[idx + 1].id;
}

