import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  MissionConfig,
  MissionResult,
  ShipConfig,
  UpgradeLevels,
  WorldConfig,
} from '../types/game';
import { computeEffectiveStats } from '../utils/storage';
import { sound } from '../utils/sound';
import { ensurePlayerShipLoaded, getExtractedShipCanvas } from '../utils/shipSprite';

interface GameCanvasProps {
  mission: MissionConfig;
  world: WorldConfig;
  ship: ShipConfig;
  upgrades: UpgradeLevels;
  highScore: number;
  soundEnabled: boolean;
  autoFireInitial: boolean;
  onToggleSound: () => void;
  onToggleAutoFire: (next: boolean) => void;
  onFinishMission: (result: MissionResult) => void;
  onAbortMission: () => void;
  onGoPhaseOne?: () => void;
  onResetToPhaseOne?: () => void;
}

interface Star {
  x: number;
  y: number;
  speed: number;
  size: number;
  alpha: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  fromPlayer: boolean;
  color: string;
  radius: number;
  isMissile?: boolean;
  targetId?: number;
  life: number;
}

interface Enemy {
  id: number;
  kind: 'drone' | 'interceptor' | 'cruiser' | 'phaser' | 'hazard';
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  fireCooldown: number;
  phaseTime: number;
  blinkCooldown: number;
  scoreValue: number;
  energyValue: number;
  hitFlash: number;
}

interface Boss {
  name: string;
  x: number;
  y: number;
  targetX: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  fireCooldown: number;
  specialCooldown: number;
  laserChargeTimer: number;
  laserBeamTimer: number;
  hitFlash: number;
  phase2: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'energy' | 'repair' | 'missile';
  value: number;
  pulse: number;
}

interface HudSnapshot {
  hp: number;
  maxHp: number;
  score: number;
  energyCollected: number;
  wave: number;
  totalWaves: number;
  missiles: number;
  maxMissiles: number;
  shieldActive: boolean;
  shieldTimer: number;
  shieldCooldown: number;
  shieldMaxCooldown: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bannerText: string | null;
  enemiesDestroyed: number;
  facing: 1 | -1;
}

const VIRTUAL_W = 1280;
const VIRTUAL_H = 720;

export const GameCanvas: React.FC<GameCanvasProps> = ({
  mission,
  world,
  ship,
  upgrades,
  highScore,
  soundEnabled,
  autoFireInitial,
  onToggleSound,
  onToggleAutoFire,
  onFinishMission,
  onAbortMission,
  onGoPhaseOne,
  onResetToPhaseOne,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [confirmResetModal, setConfirmResetModal] = useState(false);
  const pausedRef = useRef(false);
  const [autoFire, setAutoFire] = useState(autoFireInitial);
  const autoFireRef = useRef(autoFireInitial);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissPortraitTip, setDismissPortraitTip] = useState(false);

  const stats = useMemo(() => computeEffectiveStats(ship, upgrades), [ship, upgrades]);
  const onFinishMissionRef = useRef(onFinishMission);
  useEffect(() => {
    onFinishMissionRef.current = onFinishMission;
  }, [onFinishMission]);

  const [hud, setHud] = useState<HudSnapshot>({
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    score: 0,
    energyCollected: 0,
    wave: 1,
    totalWaves: mission.waves,
    missiles: stats.maxMissiles,
    maxMissiles: stats.maxMissiles,
    shieldActive: false,
    shieldTimer: 0,
    shieldCooldown: 0,
    shieldMaxCooldown: stats.shieldCooldownSec,
    bossName: null,
    bossHp: 0,
    bossMaxHp: 1,
    bannerText: `Onda 1 / ${mission.waves}`,
    enemiesDestroyed: 0,
    facing: 1,
  });

  // Input state refs for zero-latency 60 FPS loop
  const keysRef = useRef<Record<string, boolean>>({});
  const joystickRef = useRef<{ active: boolean; pointerId: number | null; ox: number; oy: number; dx: number; dy: number }>({
    active: false,
    pointerId: null,
    ox: 0,
    oy: 0,
    dx: 0,
    dy: 0,
  });
  const [joystickVisual, setJoystickVisual] = useState<{ active: boolean; dx: number; dy: number }>({
    active: false,
    dx: 0,
    dy: 0,
  });

  const fireHeldRef = useRef(false);
  const missileTriggerRef = useRef(false);
  const shieldTriggerRef = useRef(false);
  const flipTriggerRef = useRef(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    pausedRef.current = paused;
    if (!paused) {
      setConfirmResetModal(false);
    }
  }, [paused]);

  useEffect(() => {
    autoFireRef.current = autoFire;
  }, [autoFire]);

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortraitMobile(window.innerWidth < 768 && window.innerHeight > window.innerWidth);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  useEffect(() => {
    bgImageRef.current = null;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = world.imagePath;
    img.onload = () => {
      bgImageRef.current = img;
    };
  }, [world.imagePath]);

  useEffect(() => {
    const clearInputs = () => {
      keysRef.current = {};
      fireHeldRef.current = false;
      joystickRef.current = { active: false, pointerId: null, ox: 0, oy: 0, dx: 0, dy: 0 };
      setJoystickVisual({ active: false, dx: 0, dy: 0 });
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      keysRef.current[code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (code === 'KeyE' || code === 'KeyM') {
        missileTriggerRef.current = true;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyQ') {
        shieldTriggerRef.current = true;
      }
      if ((code === 'KeyF' || code === 'KeyR') && !e.repeat) {
        flipTriggerRef.current = true;
      }
      if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
        setPaused((prev) => !prev);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const handleBlur = () => {
      clearInputs();
      if (!finishedRef.current) setPaused(true);
    };
    const handleVisibility = () => {
      if (document.hidden) {
        clearInputs();
        if (!finishedRef.current) setPaused(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ensurePlayerShipLoaded();
    finishedRef.current = false;
    let enemyIdCounter = 1;
    let animId = 0;
    let finishTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let lastTime = performance.now();
    let elapsedTotal = 0;
    let hudSyncAccum = 0;
    let bgScrollX = 0;

    // Player state
    const player = {
      x: 150,
      y: VIRTUAL_H / 2,
      vx: 0,
      vy: 0,
      tilt: 0,
      facing: 1 as 1 | -1,
      visualFacing: 1,
      prevMoveDir: 0 as -1 | 0 | 1,
      radius: 22,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      fireTimer: 0,
      missiles: stats.maxMissiles,
      missileRecharge: 0,
      shieldActiveTimer: 0,
      shieldCooldownTimer: 0,
      invulnTimer: 0,
      hitFlash: 0,
    };

    let score = 0;
    let energyCollected = 0;
    let enemiesDestroyed = 0;
    let damageTaken = 0;
    let screenShake = 0;

    // Waves & boss state
    let currentWave = 1;
    let enemiesToSpawnInWave = mission.enemyCountPerWave;
    let spawnTimer = 0.7;
    let waveBreakTimer = 0;
    let boss: Boss | null = null;
    let bossSpawned = false;
    let bannerText: string | null = `Onda 1 / ${mission.waves}`;
    let bannerTimer = 2.2;

    const stars: Star[] = Array.from({ length: 110 }, (_, idx) => {
      const layer = idx % 3;
      return {
        x: Math.random() * VIRTUAL_W,
        y: Math.random() * VIRTUAL_H,
        speed: layer === 0 ? 38 : layer === 1 ? 85 : 155,
        size: layer === 0 ? 1.1 : layer === 1 ? 1.8 : 2.5,
        alpha: layer === 0 ? 0.35 : layer === 1 ? 0.65 : 0.9,
      };
    });

    const ambientMotes = Array.from({ length: 28 }, () => ({
      x: Math.random() * VIRTUAL_W,
      y: Math.random() * VIRTUAL_H,
      speed: 120 + Math.random() * 190,
      driftY: world.id === 'red_planet' ? -45 - Math.random() * 40 : world.id === 'glacial_region' ? 35 + Math.random() * 35 : (Math.random() - 0.5) * 28,
      size: 1.5 + Math.random() * 2.5,
      alpha: 0.25 + Math.random() * 0.35,
    }));

    const bullets: Bullet[] = [];
    const enemies: Enemy[] = [];
    const particles: Particle[] = [];
    const pickups: Pickup[] = [];

    const spawnExplosion = (x: number, y: number, color: string, count: number, speedScale = 1) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = (45 + Math.random() * 210) * speedScale;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          life: 0.35 + Math.random() * 0.4,
          maxLife: 0.75,
          size: 2 + Math.random() * 4.5,
          color,
        });
      }
    };

    const spawnEnemy = () => {
      const roll = Math.random();
      let kind: Enemy['kind'] = 'drone';
      if (roll > 0.86) kind = 'hazard';
      else if (roll > 0.66) kind = 'cruiser';
      else if (roll > 0.42 && (world.id === 'cosmic_portal' || world.id === 'area_51')) kind = 'phaser';
      else if (roll > 0.35) kind = 'interceptor';

      const hpMult = mission.enemyHpMultiplier;
      const baseHpMap: Record<Enemy['kind'], number> = {
        drone: 28,
        interceptor: 38,
        cruiser: 85,
        phaser: 52,
        hazard: 55,
      };
      const radiusMap: Record<Enemy['kind'], number> = {
        drone: 18,
        interceptor: 20,
        cruiser: 30,
        phaser: 21,
        hazard: 24,
      };
      const speedMap: Record<Enemy['kind'], number> = {
        drone: 175,
        interceptor: 235,
        cruiser: 115,
        phaser: 155,
        hazard: 195,
      };

      const maxHp = Math.round(baseHpMap[kind] * hpMult);
      enemies.push({
        id: enemyIdCounter++,
        kind,
        x: VIRTUAL_W + 45,
        y: 75 + Math.random() * (VIRTUAL_H - 150),
        vx: -speedMap[kind],
        vy: (Math.random() - 0.5) * 40,
        hp: maxHp,
        maxHp,
        radius: radiusMap[kind],
        fireCooldown: 0.8 + Math.random() * 1.1,
        phaseTime: Math.random() * Math.PI * 2,
        blinkCooldown: 2.2 + Math.random() * 1.5,
        scoreValue: kind === 'cruiser' ? 180 : kind === 'phaser' ? 140 : 95,
        energyValue: kind === 'cruiser' ? 24 : kind === 'hazard' ? 18 : 12,
        hitFlash: 0,
      });
    };

    const spawnBoss = () => {
      bossSpawned = true;
      const maxHp = mission.bossHp ?? 1100;
      boss = {
        name: mission.bossName ?? 'Comandante Hostil',
        x: VIRTUAL_W + 140,
        y: VIRTUAL_H / 2,
        targetX: VIRTUAL_W - 190,
        vy: 115,
        hp: maxHp,
        maxHp,
        radius: 68,
        fireCooldown: 1.1,
        specialCooldown: 3.4,
        laserChargeTimer: 0,
        laserBeamTimer: 0,
        hitFlash: 0,
        phase2: false,
      };
      bannerText = `ALERTA DE CHEFE: ${boss.name}`;
      bannerTimer = 3.2;
      sound.playBossWarning();
    };

    const firePlayerWeapons = () => {
      const dmg = stats.laserDamage;
      const lvl = upgrades.cannon;
      const c = ship.primaryColor;
      const dir = player.facing;

      if (ship.laserPattern === 'twin') {
        bullets.push(
          { x: player.x + 26 * dir, y: player.y - 10, vx: 860 * dir, vy: 0, damage: dmg, fromPlayer: true, color: c, radius: 4, life: 1.8 },
          { x: player.x + 26 * dir, y: player.y + 10, vx: 860 * dir, vy: 0, damage: dmg, fromPlayer: true, color: c, radius: 4, life: 1.8 }
        );
        if (lvl >= 4) {
          bullets.push(
            { x: player.x + 20 * dir, y: player.y - 16, vx: 820 * dir, vy: -95, damage: Math.round(dmg * 0.7), fromPlayer: true, color: '#67E8F9', radius: 3.5, life: 1.5 },
            { x: player.x + 20 * dir, y: player.y + 16, vx: 820 * dir, vy: 95, damage: Math.round(dmg * 0.7), fromPlayer: true, color: '#67E8F9', radius: 3.5, life: 1.5 }
          );
        }
      } else if (ship.laserPattern === 'spread3') {
        bullets.push(
          { x: player.x + 28 * dir, y: player.y, vx: 900 * dir, vy: 0, damage: dmg, fromPlayer: true, color: c, radius: 4, life: 1.8 },
          { x: player.x + 24 * dir, y: player.y - 9, vx: 860 * dir, vy: -120, damage: Math.round(dmg * 0.85), fromPlayer: true, color: c, radius: 3.5, life: 1.7 },
          { x: player.x + 24 * dir, y: player.y + 9, vx: 860 * dir, vy: 120, damage: Math.round(dmg * 0.85), fromPlayer: true, color: c, radius: 3.5, life: 1.7 }
        );
        if (lvl >= 5) {
          bullets.push(
            { x: player.x + 22 * dir, y: player.y - 14, vx: 830 * dir, vy: -220, damage: Math.round(dmg * 0.7), fromPlayer: true, color: '#93C5FD', radius: 3, life: 1.5 },
            { x: player.x + 22 * dir, y: player.y + 14, vx: 830 * dir, vy: 220, damage: Math.round(dmg * 0.7), fromPlayer: true, color: '#93C5FD', radius: 3, life: 1.5 }
          );
        }
      } else if (ship.laserPattern === 'heavy_twin') {
        bullets.push(
          { x: player.x + 28 * dir, y: player.y - 13, vx: 810 * dir, vy: 0, damage: dmg, fromPlayer: true, color: '#F87171', radius: 6, life: 1.9 },
          { x: player.x + 28 * dir, y: player.y + 13, vx: 810 * dir, vy: 0, damage: dmg, fromPlayer: true, color: '#F87171', radius: 6, life: 1.9 }
        );
        if (lvl >= 3) {
          bullets.push({
            x: player.x + 32 * dir,
            y: player.y,
            vx: 850 * dir,
            vy: 0,
            damage: Math.round(dmg * 0.75),
            fromPlayer: true,
            color: '#FBBF24',
            radius: 4.5,
            life: 1.8,
          });
        }
      } else {
        // prism4
        const offsets = [-16, -6, 6, 16];
        offsets.forEach((off, idx) => {
          bullets.push({
            x: player.x + 28 * dir,
            y: player.y + off,
            vx: 920 * dir,
            vy: (idx - 1.5) * 28,
            damage: Math.round(dmg * 0.82),
            fromPlayer: true,
            color: idx === 1 || idx === 2 ? '#67E8F9' : '#60A5FA',
            radius: 4.2,
            life: 1.8,
          });
        });
      }
      sound.playLaser();
    };

    const launchHomingMissile = () => {
      if (player.missiles <= 0) return;
      const dir = player.facing;
      const salvoCount = ship.id === 'furia' || ship.id === 'aegis' ? Math.min(2, player.missiles) : 1;
      for (let i = 0; i < salvoCount; i++) {
        player.missiles -= 1;
        bullets.push({
          x: player.x + 18 * dir,
          y: player.y + (i === 0 ? -14 : 14),
          vx: 420 * dir,
          vy: i === 0 ? -120 : 120,
          damage: stats.missileDamage,
          fromPlayer: true,
          color: '#FBBF24',
          radius: 7,
          isMissile: true,
          life: 3.8,
        });
      }
      sound.playMissile();
    };

    const damagePlayer = (amount: number) => {
      if (player.invulnTimer > 0 || player.shieldActiveTimer > 0 || finishedRef.current) {
        if (player.shieldActiveTimer > 0) {
          spawnExplosion(player.x + 16, player.y, '#22D3EE', 5, 0.5);
        }
        return;
      }
      player.hp = Math.max(0, player.hp - amount);
      damageTaken += amount;
      player.invulnTimer = 0.55;
      player.hitFlash = 0.2;
      screenShake = 9;
      sound.playExplosion(false);
      spawnExplosion(player.x, player.y, '#EF4444', 12, 0.8);

      if (player.hp <= 0) {
        finishGame(false);
      }
    };

    const finishGame = (victory: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      if (victory) {
        sound.playVictory();
        for (let k = bullets.length - 1; k >= 0; k--) {
          if (!bullets[k].fromPlayer) bullets.splice(k, 1);
        }
      } else {
        sound.playDefeat();
      }

      const finalScore = score + (victory ? mission.scoreBonus + Math.round(player.hp * 2.5) : 0);
      const damageRatio = Math.min(1, damageTaken / Math.max(1, player.maxHp));
      let starsEarned = 0;
      if (victory) {
        starsEarned = damageRatio < 0.25 ? 3 : damageRatio < 0.65 ? 2 : 1;
      }
      const rewardEarned = victory
        ? mission.rewardEnergy + energyCollected
        : Math.max(25, Math.round(energyCollected * 0.8));

      const result: MissionResult = {
        mission,
        world,
        ship,
        victory,
        score: finalScore,
        isNewRecord: finalScore > highScore,
        enemiesDestroyed,
        energyCollected,
        rewardEarned,
        starsEarned,
        damageTakenPercent: Math.round(damageRatio * 100),
        durationSeconds: Math.round(elapsedTotal),
      };
      finishTimeoutId = setTimeout(() => onFinishMissionRef.current(result), 550);
    };

    const drawBackground = (dt: number) => {
      ctx.fillStyle = '#040814';
      ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

      if (bgImageRef.current) {
        bgScrollX = (bgScrollX + dt * 28) % VIRTUAL_W;
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.drawImage(bgImageRef.current, -bgScrollX, 0, VIRTUAL_W, VIRTUAL_H);
        ctx.drawImage(bgImageRef.current, VIRTUAL_W - bgScrollX, 0, VIRTUAL_W, VIRTUAL_H);
        ctx.restore();
      }

      // World atmospheric tint gradient
      const grad = ctx.createLinearGradient(0, 0, VIRTUAL_W, VIRTUAL_H);
      grad.addColorStop(0, 'rgba(4, 8, 20, 0.72)');
      grad.addColorStop(0.5, world.nebulaTint);
      grad.addColorStop(1, 'rgba(4, 8, 20, 0.82)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

      // Parallax stars
      stars.forEach((s) => {
        if (dt > 0) {
          s.x -= s.speed * dt;
          if (s.x < -4) {
            s.x = VIRTUAL_W + 4;
            s.y = Math.random() * VIRTUAL_H;
          }
        }
        ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
        ctx.fillRect(s.x, s.y, s.size * 1.4, s.size);
      });

      // World-specific atmospheric weather / cosmic particles
      ambientMotes.forEach((m) => {
        if (dt > 0) {
          m.x -= m.speed * dt;
          m.y += m.driftY * dt;
          if (m.x < -16) m.x = VIRTUAL_W + 12;
          if (m.y < -16) m.y = VIRTUAL_H + 12;
          if (m.y > VIRTUAL_H + 16) m.y = -12;
        }
        ctx.globalAlpha = m.alpha;
        ctx.fillStyle = world.accentColor;
        if (world.id === 'desert_area' || world.id === 'neon_city') {
          ctx.fillRect(m.x, m.y, m.size * 5, 1.4);
        } else {
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.globalAlpha = 1;
    };

    const drawPlayer = () => {
      ctx.save();
      ctx.translate(player.x, player.y);
      const scaleX = Math.abs(player.visualFacing) < 0.08 ? (player.visualFacing >= 0 ? 0.08 : -0.08) : player.visualFacing;
      ctx.scale(scaleX, 1);
      ctx.rotate(player.tilt * 0.18);

      if (player.invulnTimer > 0 && Math.floor(elapsedTotal * 18) % 2 === 0 && player.shieldActiveTimer <= 0) {
        ctx.globalAlpha = 0.45;
      }

      const customShipCanvas = getExtractedShipCanvas();
      if (customShipCanvas) {
        const drawW = 112;
        const drawH = 65;
        ctx.drawImage(customShipCanvas, -drawW / 2 - 4, -drawH / 2, drawW, drawH);

        if (player.hitFlash > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, 36, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(252, 165, 165, 0.75)';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      } else {
        // Thruster flame
        const flameLen = 18 + Math.random() * 14;
        const flameGrad = ctx.createLinearGradient(-22, 0, -22 - flameLen, 0);
        flameGrad.addColorStop(0, '#FFFFFF');
        flameGrad.addColorStop(0.35, ship.primaryColor);
        flameGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(-20, -7);
        ctx.lineTo(-22 - flameLen, 0);
        ctx.lineTo(-20, 7);
        ctx.closePath();
        ctx.fill();

        // Ship hull geometry
        ctx.fillStyle = player.hitFlash > 0 ? '#FCA5A5' : ship.secondaryColor;
        ctx.strokeStyle = ship.primaryColor;
        ctx.lineWidth = 2;

        ctx.beginPath();
        if (ship.id === 'furia') {
          ctx.moveTo(28, 0);
          ctx.lineTo(12, -16);
          ctx.lineTo(-14, -22);
          ctx.lineTo(-24, -10);
          ctx.lineTo(-24, 10);
          ctx.lineTo(-14, 22);
          ctx.lineTo(12, 16);
        } else if (ship.id === 'spectre') {
          ctx.moveTo(32, 0);
          ctx.lineTo(4, -10);
          ctx.lineTo(-16, -24);
          ctx.lineTo(-24, -6);
          ctx.lineTo(-18, 0);
          ctx.lineTo(-24, 6);
          ctx.lineTo(-16, 24);
          ctx.lineTo(4, 10);
        } else if (ship.id === 'aegis') {
          ctx.moveTo(32, 0);
          ctx.lineTo(14, -15);
          ctx.lineTo(-10, -26);
          ctx.lineTo(-24, -14);
          ctx.lineTo(-18, 0);
          ctx.lineTo(-24, 14);
          ctx.lineTo(-10, 26);
          ctx.lineTo(14, 15);
        } else {
          ctx.moveTo(30, 0);
          ctx.lineTo(6, -12);
          ctx.lineTo(-16, -22);
          ctx.lineTo(-22, -8);
          ctx.lineTo(-22, 8);
          ctx.lineTo(-16, 22);
          ctx.lineTo(6, 12);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Canopy
        ctx.fillStyle = '#082F49';
        ctx.beginPath();
        ctx.ellipse(6, 0, 10, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#67E8F9';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Active protective energy shield bubble
      if (player.shieldActiveTimer > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, customShipCanvas ? 42 : 36, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
        ctx.fill();
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 4]);
        ctx.lineDashOffset = -elapsedTotal * 40;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    };

    const drawEnemy = (e: Enemy) => {
      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.kind === 'hazard') {
        ctx.rotate(e.phaseTime * 1.4);
        const hazardFill =
          world.id === 'red_planet'
            ? '#7F1D1D'
            : world.id === 'desert_area'
            ? '#78350F'
            : world.id === 'glacial_region'
            ? '#164E63'
            : world.id === 'area_51'
            ? '#064E3B'
            : '#1E3A8A';
        ctx.fillStyle = e.hitFlash > 0 ? '#FCA5A5' : hazardFill;
        ctx.strokeStyle = world.accentColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const sides = world.id === 'area_51' ? 6 : world.id === 'glacial_region' ? 8 : 7;
        for (let i = 0; i < sides; i++) {
          const ang = (i / sides) * Math.PI * 2;
          const r = e.radius * (i % 2 === 0 ? 1 : 0.72);
          if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
          else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        return;
      }

      const mainColor =
        e.hitFlash > 0
          ? '#FFFFFF'
          : e.kind === 'cruiser'
          ? '#DC2626'
          : e.kind === 'phaser'
          ? '#3B82F6'
          : e.kind === 'interceptor'
          ? '#F97316'
          : '#38BDF8';

      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 2.2;

      ctx.beginPath();
      if (e.kind === 'cruiser') {
        ctx.moveTo(-30, 0);
        ctx.lineTo(-10, -24);
        ctx.lineTo(24, -18);
        ctx.lineTo(30, 0);
        ctx.lineTo(24, 18);
        ctx.lineTo(-10, 24);
      } else if (e.kind === 'phaser') {
        ctx.moveTo(-22, 0);
        ctx.lineTo(0, -20);
        ctx.lineTo(22, -8);
        ctx.lineTo(12, 0);
        ctx.lineTo(22, 8);
        ctx.lineTo(0, 20);
      } else {
        ctx.moveTo(-20, 0);
        ctx.lineTo(8, -16);
        ctx.lineTo(20, -6);
        ctx.lineTo(14, 0);
        ctx.lineTo(20, 6);
        ctx.lineTo(8, 16);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Core glow
      ctx.fillStyle = mainColor;
      ctx.beginPath();
      ctx.arc(-2, 0, e.kind === 'cruiser' ? 7 : 4, 0, Math.PI * 2);
      ctx.fill();

      // Mini HP bar for damaged enemies
      if (e.hp < e.maxHp) {
        const w = e.radius * 1.7;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(-w / 2, -e.radius - 11, w, 4);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(-w / 2, -e.radius - 11, w * (e.hp / e.maxHp), 4);
      }

      ctx.restore();
    };

    const drawBoss = (b: Boss) => {
      ctx.save();
      ctx.translate(b.x, b.y);

      // Sweeping beam telegraph / active laser
      if (b.laserChargeTimer > 0) {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(-55, 0);
        ctx.lineTo(-VIRTUAL_W, 0);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (b.laserBeamTimer > 0) {
        const beamGrad = ctx.createLinearGradient(0, -22, 0, 22);
        beamGrad.addColorStop(0, 'rgba(239, 68, 68, 0)');
        beamGrad.addColorStop(0.5, 'rgba(248, 113, 113, 0.95)');
        beamGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(-VIRTUAL_W, -20, VIRTUAL_W - 40, 40);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-VIRTUAL_W, -5, VIRTUAL_W - 40, 10);
      }

      // Main dreadnought chassis
      ctx.fillStyle = b.hitFlash > 0 ? '#FCA5A5' : '#0F172A';
      ctx.strokeStyle = b.phase2 ? '#EF4444' : world.accentColor;
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.moveTo(-72, 0);
      ctx.lineTo(-34, -54);
      ctx.lineTo(38, -64);
      ctx.lineTo(68, -28);
      ctx.lineTo(54, 0);
      ctx.lineTo(68, 28);
      ctx.lineTo(38, 64);
      ctx.lineTo(-34, 54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner armor ribs & glowing core
      ctx.fillStyle = b.phase2 ? '#EF4444' : '#22D3EE';
      ctx.beginPath();
      ctx.arc(-14, 0, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-14, 0, 28 + Math.sin(elapsedTotal * 6) * 3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    };

    const renderScene = (dt: number) => {
      ctx.save();
      if (screenShake > 0 && dt > 0) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
      }

      drawBackground(dt);

      // Draw pickups + magnet tether lines
      pickups.forEach((p) => {
        const dist = Math.hypot(player.x - p.x, player.y - p.y);
        if (dist < stats.magnetRadius) {
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(player.x, player.y);
          ctx.stroke();
        }
        const r = 7 + Math.sin(p.pulse) * 1.5;
        ctx.fillStyle = p.kind === 'energy' ? '#22D3EE' : p.kind === 'repair' ? '#10B981' : '#F59E0B';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });

      // Draw bullets
      bullets.forEach((b) => {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.atan2(b.vy, b.vx));
        if (b.isMissile) {
          ctx.fillStyle = '#FBBF24';
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(-6, -4);
          ctx.lineTo(-4, 0);
          ctx.lineTo(-6, 4);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = b.color;
          ctx.fillRect(-b.radius * 2.2, -b.radius * 0.45, b.radius * 4.4, b.radius * 0.9);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(-b.radius, -b.radius * 0.2, b.radius * 2, b.radius * 0.4);
        }
        ctx.restore();
      });

      enemies.forEach(drawEnemy);
      if (boss) drawBoss(boss);
      drawPlayer();

      // Draw particles
      particles.forEach((pt) => {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.restore();
    };

    const tick = (now: number) => {
      animId = requestAnimationFrame(tick);
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (pausedRef.current || finishedRef.current) {
        renderScene(0);
        return;
      }

      elapsedTotal += dt;
      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) bannerText = null;
      }
      if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 28);
      if (player.invulnTimer > 0) player.invulnTimer -= dt;
      if (player.hitFlash > 0) player.hitFlash -= dt;

      // Shield timers
      if (player.shieldActiveTimer > 0) {
        player.shieldActiveTimer = Math.max(0, player.shieldActiveTimer - dt);
      }
      if (player.shieldCooldownTimer > 0) {
        player.shieldCooldownTimer = Math.max(0, player.shieldCooldownTimer - dt);
      }
      if (shieldTriggerRef.current) {
        shieldTriggerRef.current = false;
        if (player.shieldCooldownTimer <= 0 && player.shieldActiveTimer <= 0) {
          player.shieldActiveTimer = stats.shieldDurationSec;
          player.shieldCooldownTimer = stats.shieldCooldownSec;
          sound.playShield();
        }
      }

      // Passive missile recharge
      if (player.missiles < stats.maxMissiles) {
        player.missileRecharge += dt;
        if (player.missileRecharge >= 5.5) {
          player.missiles += 1;
          player.missileRecharge = 0;
        }
      }

      // Movement input (Keyboard + Virtual Joystick)
      let moveX = 0;
      let moveY = 0;
      const k = keysRef.current;
      if (k['KeyA'] || k['ArrowLeft']) moveX -= 1;
      if (k['KeyD'] || k['ArrowRight']) moveX += 1;
      if (k['KeyW'] || k['ArrowUp']) moveY -= 1;
      if (k['KeyS'] || k['ArrowDown']) moveY += 1;

      if (joystickRef.current.active) {
        moveX += joystickRef.current.dx;
        moveY += joystickRef.current.dy;
      }

      const mag = Math.hypot(moveX, moveY);
      if (mag > 1) {
        moveX /= mag;
        moveY /= mag;
      }

      const moveDir: -1 | 0 | 1 = moveX < -0.25 ? -1 : moveX > 0.25 ? 1 : 0;
      if (moveDir !== 0 && moveDir !== player.prevMoveDir && player.facing !== moveDir) {
        player.facing = moveDir;
        hudSyncAccum = 1;
        spawnExplosion(player.x, player.y, '#38BDF8', 5, 0.4);
      }
      player.prevMoveDir = moveDir;

      if (flipTriggerRef.current) {
        flipTriggerRef.current = false;
        player.facing = player.facing === 1 ? -1 : 1;
        hudSyncAccum = 1;
        spawnExplosion(player.x, player.y, '#38BDF8', 5, 0.4);
        sound.playClick();
      }

      player.visualFacing += (player.facing - player.visualFacing) * Math.min(1, dt * 18);
      player.x = Math.max(38, Math.min(VIRTUAL_W - 44, player.x + moveX * stats.speed * dt));
      player.y = Math.max(46, Math.min(VIRTUAL_H - 46, player.y + moveY * stats.speed * dt));
      player.tilt += (moveY - player.tilt) * Math.min(1, dt * 12);

      // Firing
      player.fireTimer -= dt * 1000;
      const wantsFire = autoFireRef.current || fireHeldRef.current || k['Space'];
      if (wantsFire && player.fireTimer <= 0) {
        firePlayerWeapons();
        player.fireTimer = stats.fireIntervalMs;
      }

      if (missileTriggerRef.current) {
        missileTriggerRef.current = false;
        launchHomingMissile();
      }

      // Wave & Boss orchestration
      if (!bossSpawned) {
        if (enemiesToSpawnInWave > 0) {
          spawnTimer -= dt;
          if (spawnTimer <= 0) {
            spawnEnemy();
            enemiesToSpawnInWave -= 1;
            spawnTimer = Math.max(0.42, 1.05 - currentWave * 0.1);
          }
        } else if (enemies.length === 0) {
          if (currentWave < mission.waves) {
            waveBreakTimer += dt;
            if (waveBreakTimer >= 1.5) {
              currentWave += 1;
              waveBreakTimer = 0;
              enemiesToSpawnInWave = mission.enemyCountPerWave + currentWave;
              bannerText = `Onda ${currentWave} / ${mission.waves}`;
              bannerTimer = 2.0;
            }
          } else if (mission.type === 'boss') {
            spawnBoss();
          } else {
            finishGame(true);
          }
        }
      }

      // Update enemies
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.phaseTime += dt * 3;
        if (e.hitFlash > 0) e.hitFlash -= dt;

        if (e.kind === 'drone') {
          e.x += e.vx * dt;
          e.y += Math.sin(e.phaseTime) * 110 * dt;
        } else if (e.kind === 'interceptor') {
          e.x += e.vx * dt;
          const dy = player.y - e.y;
          e.y += Math.sign(dy) * Math.min(Math.abs(dy), 135 * dt);
        } else if (e.kind === 'phaser') {
          e.x += e.vx * dt;
          e.blinkCooldown -= dt;
          if (e.blinkCooldown <= 0 && e.x > 260) {
            spawnExplosion(e.x, e.y, '#60A5FA', 8, 0.5);
            e.y = Math.max(70, Math.min(VIRTUAL_H - 70, e.y + (Math.random() > 0.5 ? 140 : -140)));
            e.blinkCooldown = 2.6;
            spawnExplosion(e.x, e.y, '#22D3EE', 8, 0.5);
          }
        } else {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
        }

        e.y = Math.max(40, Math.min(VIRTUAL_H - 40, e.y));

        // Enemy shooting
        if (e.kind !== 'hazard' && e.x < VIRTUAL_W - 30 && e.x > player.x + 40) {
          e.fireCooldown -= dt * mission.enemyFireRateMultiplier;
          if (e.fireCooldown <= 0) {
            const angle = Math.atan2(player.y - e.y, player.x - e.x);
            if (e.kind === 'cruiser') {
              [-0.22, 0, 0.22].forEach((offset) => {
                bullets.push({
                  x: e.x - 20,
                  y: e.y,
                  vx: Math.cos(angle + offset) * 340,
                  vy: Math.sin(angle + offset) * 340,
                  damage: 16,
                  fromPlayer: false,
                  color: '#EF4444',
                  radius: 5,
                  life: 4.5,
                });
              });
              e.fireCooldown = 2.2;
            } else {
              bullets.push({
                x: e.x - 16,
                y: e.y,
                vx: Math.cos(angle) * 380,
                vy: Math.sin(angle) * 380,
                damage: 12,
                fromPlayer: false,
                color: '#F87171',
                radius: 4.5,
                life: 4.2,
              });
              e.fireCooldown = e.kind === 'interceptor' ? 1.45 : 1.95;
            }
          }
        }

        // Player-enemy collision
        if (e.hp > 0 && Math.hypot(e.x - player.x, e.y - player.y) < e.radius + player.radius - 4) {
          if (player.shieldActiveTimer > 0) {
            e.hp -= 60;
          } else {
            damagePlayer(22);
            e.hp -= 45;
          }
        }

        if (e.x < -70) {
          enemies.splice(i, 1);
        }
      }

      // Update Boss
      if (boss) {
        if (boss.hitFlash > 0) boss.hitFlash -= dt;
        if (boss.x > boss.targetX) {
          boss.x -= 130 * dt;
        } else {
          const spdMult = boss.phase2 ? 1.55 : 1.0;
          boss.y += boss.vy * spdMult * dt;
          if (boss.y < 105) {
            boss.y = 105;
            boss.vy = Math.abs(boss.vy);
          } else if (boss.y > VIRTUAL_H - 105) {
            boss.y = VIRTUAL_H - 105;
            boss.vy = -Math.abs(boss.vy);
          }
        }

        if (!boss.phase2 && boss.hp <= boss.maxHp * 0.5) {
          boss.phase2 = true;
          bannerText = `${boss.name}: SOBRECARGA!`;
          bannerTimer = 2.0;
          spawnExplosion(boss.x, boss.y, '#EF4444', 28, 1.1);
          sound.playBossWarning();
        }

        // Boss standard burst
        boss.fireCooldown -= dt;
        if (boss.fireCooldown <= 0 && boss.laserBeamTimer <= 0) {
          const angle = Math.atan2(player.y - boss.y, player.x - boss.x);
          const spread = boss.phase2 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.24, 0, 0.24];
          spread.forEach((off) => {
            bullets.push({
              x: boss!.x - 52,
              y: boss!.y,
              vx: Math.cos(angle + off) * 390,
              vy: Math.sin(angle + off) * 390,
              damage: 16,
              fromPlayer: false,
              color: '#EF4444',
              radius: 6,
              life: 4.5,
            });
          });
          sound.playBossShot(boss.phase2);
          boss.fireCooldown = boss.phase2 ? 0.95 : 1.35;
        }

        // Boss sweeping laser special
        boss.specialCooldown -= dt;
        if (boss.specialCooldown <= 0 && boss.laserChargeTimer <= 0 && boss.laserBeamTimer <= 0) {
          boss.laserChargeTimer = 0.85;
          boss.specialCooldown = boss.phase2 ? 4.2 : 5.8;
          sound.playBossCharge();
        }
        if (boss.laserChargeTimer > 0) {
          boss.laserChargeTimer -= dt;
          if (boss.laserChargeTimer <= 0) {
            boss.laserBeamTimer = 1.15;
            sound.playBossLaser();
          }
        }
        if (boss.laserBeamTimer > 0) {
          boss.laserBeamTimer -= dt;
          if (player.x < boss.x && Math.abs(player.y - boss.y) < 28) {
            damagePlayer(20);
          }
        }

        // Boss collision with player
        if (Math.hypot(boss.x - player.x, boss.y - player.y) < boss.radius + player.radius) {
          damagePlayer(26);
        }

        if (boss.hp <= 0) {
          enemiesDestroyed += 1;
          score += 1200;
          screenShake = 18;
          sound.playExplosion(true);
          spawnExplosion(boss.x, boss.y, '#EF4444', 42, 1.5);
          spawnExplosion(boss.x, boss.y, '#22D3EE', 36, 1.3);
          for (let kOrb = 0; kOrb < 10; kOrb++) {
            pickups.push({
              x: boss.x + (Math.random() - 0.5) * 60,
              y: boss.y + (Math.random() - 0.5) * 60,
              vx: -90 + (Math.random() - 0.5) * 80,
              vy: (Math.random() - 0.5) * 90,
              kind: 'energy',
              value: 20,
              pulse: 0,
            });
          }
          boss = null;
          finishGame(true);
        }
      }

      // Update bullets & missiles
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.life -= dt;

        // Homing missile tracking
        if (b.isMissile && b.fromPlayer) {
          let tx: number | null = null;
          let ty: number | null = null;
          let bestDist = Infinity;

          enemies.forEach((e) => {
            const d = Math.hypot(e.x - b.x, e.y - b.y);
            if (d < bestDist) {
              bestDist = d;
              tx = e.x;
              ty = e.y;
            }
          });
          if (boss) {
            const dBoss = Math.hypot(boss.x - b.x, boss.y - b.y);
            if (dBoss < bestDist) {
              tx = boss.x;
              ty = boss.y;
            }
          }
          if (tx !== null && ty !== null) {
            const desired = Math.atan2(ty - b.y, tx - b.x);
            const cur = Math.atan2(b.vy, b.vx);
            let diff = desired - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const nextAngle = cur + Math.sign(diff) * Math.min(Math.abs(diff), 6.2 * dt);
            const speed = 560;
            b.vx = Math.cos(nextAngle) * speed;
            b.vy = Math.sin(nextAngle) * speed;
          }
          if (Math.random() < 0.65) {
            particles.push({
              x: b.x - 6,
              y: b.y,
              vx: -40,
              vy: (Math.random() - 0.5) * 20,
              life: 0.22,
              maxLife: 0.22,
              size: 3,
              color: '#FBBF24',
            });
          }
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;

        let consumed = false;
        if (b.fromPlayer) {
          for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (e.hp <= 0) continue;
            if (Math.hypot(b.x - e.x, b.y - e.y) < e.radius + b.radius) {
              e.hp -= b.damage;
              e.hitFlash = 0.08;
              score += 10;
              spawnExplosion(b.x, b.y, b.color, b.isMissile ? 14 : 4, b.isMissile ? 0.8 : 0.35);
              if (b.isMissile) {
                sound.playExplosion(false);
                // Splash damage to nearby enemies
                enemies.forEach((other) => {
                  if (other.id !== e.id && other.hp > 0 && Math.hypot(other.x - b.x, other.y - b.y) < 85) {
                    other.hp -= Math.round(b.damage * 0.5);
                    other.hitFlash = 0.08;
                  }
                });
              } else {
                sound.playHitExplosion(e.kind === 'hazard');
              }
              consumed = true;
              break;
            }
          }
          if (!consumed && boss && boss.hp > 0 && Math.hypot(b.x - boss.x, b.y - boss.y) < boss.radius + b.radius) {
            boss.hp -= b.damage;
            boss.hitFlash = 0.06;
            score += 15;
            spawnExplosion(b.x, b.y, b.color, b.isMissile ? 12 : 4, 0.5);
            if (b.isMissile) sound.playExplosion(false);
            else sound.playHitExplosion(true);
            consumed = true;
          }
        } else {
          if (Math.hypot(b.x - player.x, b.y - player.y) < player.radius + b.radius - 3) {
            damagePlayer(b.damage);
            consumed = true;
          }
        }

        if (consumed || b.life <= 0 || b.x < -50 || b.x > VIRTUAL_W + 60 || b.y < -50 || b.y > VIRTUAL_H + 50) {
          bullets.splice(i, 1);
        }
      }

      // Resolve enemy defeats cleanly on the exact frame damage/splash occurs
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (e.hp <= 0) {
          enemiesDestroyed += 1;
          score += e.scoreValue;
          sound.playExplosion(e.kind === 'cruiser' || e.kind === 'hazard');
          spawnExplosion(
            e.x,
            e.y,
            e.kind === 'hazard' ? world.accentColor : e.kind === 'cruiser' ? '#F87171' : '#38BDF8',
            e.kind === 'cruiser' || e.kind === 'hazard' ? 22 : 14
          );
          pickups.push({
            x: e.x,
            y: e.y,
            vx: -70,
            vy: (Math.random() - 0.5) * 40,
            kind: 'energy',
            value: e.energyValue,
            pulse: 0,
          });
          if (Math.random() < 0.14) {
            pickups.push({
              x: e.x + 12,
              y: e.y - 10,
              vx: -60,
              vy: 0,
              kind: Math.random() < 0.6 ? 'repair' : 'missile',
              value: 22,
              pulse: 0,
            });
          }
          enemies.splice(i, 1);
        }
      }

      // Check boss defeat after bullet impacts too
      if (boss && boss.hp <= 0) {
        enemiesDestroyed += 1;
        score += 1200;
        screenShake = 18;
        sound.playExplosion(true);
        spawnExplosion(boss.x, boss.y, '#EF4444', 42, 1.5);
        spawnExplosion(boss.x, boss.y, '#22D3EE', 36, 1.3);
        for (let kOrb = 0; kOrb < 10; kOrb++) {
          pickups.push({
            x: boss.x + (Math.random() - 0.5) * 60,
            y: boss.y + (Math.random() - 0.5) * 60,
            vx: -90 + (Math.random() - 0.5) * 80,
            vy: (Math.random() - 0.5) * 90,
            kind: 'energy',
            value: 20,
            pulse: 0,
          });
        }
        boss = null;
        finishGame(true);
      }

      // Update pickups & magnetism
      for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i];
        p.pulse += dt * 5;
        const dist = Math.hypot(player.x - p.x, player.y - p.y);
        if (dist < stats.magnetRadius) {
          const pullAngle = Math.atan2(player.y - p.y, player.x - p.x);
          const pullSpeed = 480 * (1 - dist / (stats.magnetRadius * 1.15)) + 160;
          p.vx = Math.cos(pullAngle) * pullSpeed;
          p.vy = Math.sin(pullAngle) * pullSpeed;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (dist < player.radius + 16) {
          sound.playPickup();
          if (p.kind === 'energy') {
            energyCollected += p.value;
            score += p.value * 3;
          } else if (p.kind === 'repair') {
            player.hp = Math.min(player.maxHp, player.hp + p.value);
          } else if (p.kind === 'missile') {
            player.missiles = Math.min(stats.maxMissiles, player.missiles + 2);
          }
          pickups.splice(i, 1);
          continue;
        }
        if (p.x < -40) pickups.splice(i, 1);
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      // Render frame
      renderScene(dt);

      // Throttled HUD sync (~15 Hz) so React stays ultra-light
      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.065) {
        hudSyncAccum = 0;
        setHud({
          hp: Math.round(player.hp),
          maxHp: player.maxHp,
          score,
          energyCollected,
          wave: currentWave,
          totalWaves: mission.waves,
          missiles: player.missiles,
          maxMissiles: stats.maxMissiles,
          shieldActive: player.shieldActiveTimer > 0,
          shieldTimer: +player.shieldActiveTimer.toFixed(1),
          shieldCooldown: +player.shieldCooldownTimer.toFixed(1),
          shieldMaxCooldown: stats.shieldCooldownSec,
          bossName: boss ? boss.name : null,
          bossHp: boss ? Math.max(0, Math.round(boss.hp)) : 0,
          bossMaxHp: boss ? boss.maxHp : 1,
          bannerText,
          enemiesDestroyed,
          facing: player.facing,
        });
      }
    };

    animId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animId);
      if (finishTimeoutId !== null) clearTimeout(finishTimeoutId);
    };
  }, [mission, world, ship, stats, upgrades.cannon, highScore]);

  // Multi-touch virtual joystick handlers
  const handleJoystickStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const oy = rect.top + rect.height / 2;
    joystickRef.current = { active: true, pointerId: e.pointerId, ox, oy, dx: 0, dy: 0 };
    updateJoystickDelta(e.clientX, e.clientY);
  };

  const updateJoystickDelta = (clientX: number, clientY: number) => {
    const j = joystickRef.current;
    const maxDist = 44;
    const rawX = clientX - j.ox;
    const rawY = clientY - j.oy;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(dist, maxDist);
    const angle = Math.atan2(rawY, rawX);
    const dx = dist > 4 ? (Math.cos(angle) * clamped) / maxDist : 0;
    const dy = dist > 4 ? (Math.sin(angle) * clamped) / maxDist : 0;
    j.dx = dx;
    j.dy = dy;
    setJoystickVisual({ active: true, dx, dy });
  };

  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joystickRef.current.active || joystickRef.current.pointerId !== e.pointerId) return;
    updateJoystickDelta(e.clientX, e.clientY);
  };

  const handleJoystickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joystickRef.current.pointerId !== e.pointerId) return;
    joystickRef.current = { active: false, pointerId: null, ox: 0, oy: 0, dx: 0, dy: 0 };
    setJoystickVisual({ active: false, dx: 0, dy: 0 });
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));

  return (
    <div className="relative w-full h-[100dvh] bg-[#040814] overflow-hidden select-none flex items-center justify-center">
      {/* Main 16:9 Combat Arena */}
      <canvas
        ref={canvasRef}
        width={VIRTUAL_W}
        height={VIRTUAL_H}
        className="w-full h-full object-contain"
      />

      {/* Top Unobtrusive Tactical HUD */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 p-2.5 sm:p-4 flex items-start justify-between gap-2 sm:gap-4">
        {/* Left: Hull & Shield Status */}
        <div className="pointer-events-auto holo-panel rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 flex flex-col gap-1.5 min-w-[164px] sm:min-w-[235px]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 truncate">{ship.name}</span>
            <span className="font-mono-nums text-cyan-300">
              {hud.hp}/{hud.maxHp} HP
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-700/80">
            <div
              className={`h-full transition-all duration-150 ${
                hpPct > 50 ? 'bg-cyan-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-red-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {hud.shieldActive
                ? `Escudo Ativo (${hud.shieldTimer}s)`
                : hud.shieldCooldown > 0
                ? `Recarga Escudo: ${hud.shieldCooldown}s`
                : 'Escudo Pronto'}
            </span>
            <span className="font-mono-nums text-amber-300">Mísseis: {hud.missiles}/{hud.maxMissiles}</span>
          </div>
        </div>

        {/* Center: Boss HP Bar or Mission Wave */}
        <div className="hidden md:flex flex-col items-center gap-1.5">
          {hud.bossName ? (
            <div className="holo-panel rounded-xl px-4 py-2 min-w-[320px] border-red-500/40">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-display text-red-400 font-bold tracking-wide">{hud.bossName}</span>
                <span className="font-mono-nums text-slate-200">{hud.bossHp}/{hud.bossMaxHp}</span>
              </div>
              <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-red-500/30">
                <div
                  className="h-full bg-red-500 transition-all duration-100"
                  style={{ width: `${Math.max(0, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100)}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="holo-panel rounded-xl px-4 py-1.5 text-xs text-slate-300 flex items-center gap-3">
              <span className="font-semibold text-white">{mission.title}</span>
              <span className="text-slate-500">·</span>
              <span className="font-mono-nums text-cyan-300">Onda {hud.wave}/{hud.totalWaves}</span>
            </div>
          )}
        </div>

        {/* Right: Score, Energy & Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="holo-panel rounded-xl px-3.5 py-2 flex items-center gap-4 text-xs">
            <div className="flex flex-col items-end">
              <span className="text-slate-400 text-[10px]">Pontuação</span>
              <span className="font-mono-nums text-sm font-bold text-white">{hud.score.toLocaleString('pt-BR')}</span>
            </div>
            <div className="h-6 w-px bg-slate-700/70" />
            <div className="flex flex-col items-end">
              <span className="text-slate-400 text-[10px]">Energia</span>
              <span className="font-mono-nums text-sm font-bold text-cyan-300">+{hud.energyCollected}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !autoFire;
              setAutoFire(next);
              onToggleAutoFire(next);
            }}
            title="Alternar Disparo Automático"
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              autoFire
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-slate-900/80 border-slate-700 text-slate-300'
            }`}
          >
            {autoFire ? 'Auto: ON' : 'Auto: OFF'}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl holo-panel text-slate-200 hover:border-cyan-400/60 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-300" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label="Pausar jogo"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl holo-panel text-slate-200 hover:border-cyan-400/60 cursor-pointer"
          >
            {paused ? <Play className="w-4 h-4 text-cyan-300" /> : <Pause className="w-4 h-4 text-white" />}
          </button>
        </div>
      </div>

      {/* Mobile Boss Bar */}
      {hud.bossName && (
        <div className="md:hidden pointer-events-none absolute top-20 left-4 right-4 z-20 holo-panel rounded-xl px-3 py-1.5 border-red-500/40">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-display text-red-400 font-bold">{hud.bossName}</span>
            <span className="font-mono-nums text-slate-200">{hud.bossHp}/{hud.bossMaxHp}</span>
          </div>
          <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-red-500"
              style={{ width: `${Math.max(0, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Wave / Boss Announcement Banner */}
      {hud.bannerText && !paused && (
        <div className="pointer-events-none absolute top-32 md:top-24 left-1/2 -translate-x-1/2 z-20 holo-panel rounded-xl px-5 py-2 border-cyan-400/40">
          <p className="font-display text-xs sm:text-base font-bold text-white tracking-wider whitespace-nowrap">
            {hud.bannerText}
          </p>
        </div>
      )}

      {/* Touch & Quick Action Controls (Bottom Left Joystick + Bottom Right Combat Buttons) */}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-20 flex items-end justify-between">
        {/* Left Virtual Joystick */}
        <div
          onPointerDown={handleJoystickStart}
          onPointerMove={handleJoystickMove}
          onPointerUp={handleJoystickEnd}
          onPointerCancel={handleJoystickEnd}
          className="pointer-events-auto relative w-24 h-24 sm:w-32 sm:h-32 rounded-full border border-cyan-400/30 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center touch-none"
          aria-label="Controle direcional"
        >
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border border-cyan-300/25 pointer-events-none" />
          <div
            className="absolute w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-cyan-400/35 border-2 border-cyan-300 shadow-lg pointer-events-none transition-transform duration-75"
            style={{
              transform: `translate(${joystickVisual.dx * 32}px, ${joystickVisual.dy * 32}px)`,
            }}
          />
        </div>

        {/* Desktop control hint */}
        <div className="hidden lg:flex items-center gap-3.5 holo-panel rounded-xl px-4 py-2 text-xs text-slate-300">
          <span>A / D ou ← / →: Mover e Virar</span>
          <span className="text-slate-600">·</span>
          <span>F / R: Inverter</span>
          <span className="text-slate-600">·</span>
          <span>Espaço: Laser</span>
          <span className="text-slate-600">·</span>
          <span>E / M: Míssil</span>
          <span className="text-slate-600">·</span>
          <span>Shift / Q: Escudo</span>
        </div>

        {/* Right Combat Action Cluster */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-3 touch-none">
          {/* Flip Facing Button (Frente / Trás) */}
          <button
            type="button"
            onPointerDown={() => {
              flipTriggerRef.current = true;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                flipTriggerRef.current = true;
              }
            }}
            title="Virar nave para frente ou para trás (F / R)"
            className={`min-h-[48px] min-w-[48px] sm:min-h-[56px] sm:min-w-[56px] px-2.5 sm:px-3 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer touch-none ${
              hud.facing === -1
                ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
                : 'bg-slate-900/80 border-cyan-500/40 text-slate-100 hover:bg-slate-800'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
              {hud.facing === 1 ? 'Frente →' : '← Trás'}
            </span>
          </button>

          {/* Shield Button */}
          <button
            type="button"
            onPointerDown={() => {
              shieldTriggerRef.current = true;
            }}
            disabled={hud.shieldCooldown > 0 || hud.shieldActive}
            className={`min-h-[48px] min-w-[48px] sm:min-h-[56px] sm:min-w-[56px] px-2.5 sm:px-3.5 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer touch-none ${
              hud.shieldActive
                ? 'bg-cyan-500/30 border-cyan-300 text-cyan-100'
                : hud.shieldCooldown > 0
                ? 'bg-slate-900/75 border-slate-700 text-slate-500 cursor-not-allowed'
                : 'bg-blue-600/35 border-cyan-400/60 text-white hover:bg-blue-600/50'
            }`}
          >
            <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-[10px] sm:text-[11px] font-mono-nums font-semibold whitespace-nowrap">
              {hud.shieldActive ? `${hud.shieldTimer}s` : hud.shieldCooldown > 0 ? `${hud.shieldCooldown}s` : 'Escudo'}
            </span>
          </button>

          {/* Homing Missile Button */}
          <button
            type="button"
            onPointerDown={() => {
              missileTriggerRef.current = true;
            }}
            disabled={hud.missiles <= 0}
            className={`min-h-[48px] min-w-[48px] sm:min-h-[56px] sm:min-w-[56px] px-2.5 sm:px-3.5 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer touch-none ${
              hud.missiles > 0
                ? 'bg-red-600/35 border-red-400/65 text-white hover:bg-red-600/55'
                : 'bg-slate-900/75 border-slate-700 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Crosshair className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-[10px] sm:text-[11px] font-mono-nums font-semibold whitespace-nowrap">
              Míssil ({hud.missiles})
            </span>
          </button>

          {/* Manual Laser Button (useful when Auto-Fire is OFF) */}
          {!autoFire && (
            <button
              type="button"
              onPointerDown={() => {
                fireHeldRef.current = true;
              }}
              onPointerUp={() => {
                fireHeldRef.current = false;
              }}
              onPointerCancel={() => {
                fireHeldRef.current = false;
              }}
              onPointerLeave={() => {
                fireHeldRef.current = false;
              }}
              className="min-h-[52px] min-w-[52px] sm:min-h-[60px] sm:min-w-[60px] px-3 sm:px-4 rounded-2xl bg-cyan-500/30 border border-cyan-300 text-white flex flex-col items-center justify-center gap-0.5 active:scale-95 cursor-pointer touch-none"
            >
              <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">Laser</span>
            </button>
          )}
        </div>
      </div>

      {/* Portrait Mobile Orientation Recommendation */}
      {isPortraitMobile && !dismissPortraitTip && (
        <div className="absolute top-28 left-4 right-4 z-30 holo-panel rounded-xl p-3 flex items-center justify-between gap-3 border-amber-400/40">
          <div className="flex items-center gap-2.5 text-xs text-slate-200">
            <RotateCcw className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Para melhor experiência no celular, gire a tela para a orientação horizontal.</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissPortraitTip(true)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Continuar
          </button>
        </div>
      )}

      {/* Pause Modal */}
      {paused && (
        <div className="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="holo-panel rounded-2xl p-6 w-full max-w-sm flex flex-col gap-4 text-center">
            <h2 className="font-display text-2xl font-bold text-white">Missão Pausada</h2>
            <p className="text-sm text-slate-300">
              {world.name} · {mission.title}
            </p>
            <div className="flex flex-col gap-2.5 mt-2">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                Retomar Combate
              </button>
              {onGoPhaseOne && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setPaused(false);
                    onGoPhaseOne();
                  }}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/40 text-cyan-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Voltar para a 1ª Fase
                </button>
              )}
              {onResetToPhaseOne &&
                (!confirmResetModal ? (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setConfirmResetModal(true);
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-red-950/60 border border-red-500/35 text-red-300 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Resetar Jogo (1ª Fase)
                  </button>
                ) : (
                  <div className="rounded-xl bg-red-950/50 border border-red-500/45 p-3 flex flex-col gap-2">
                    <span className="text-xs text-red-200">
                      Zerar todo o progresso e começar da 1ª fase?
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setConfirmResetModal(false);
                          setPaused(false);
                          onResetToPhaseOne();
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-xs cursor-pointer"
                      >
                        Confirmar Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetModal(false)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ))}
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onAbortMission();
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-medium text-sm transition-colors cursor-pointer"
              >
                Voltar ao Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
