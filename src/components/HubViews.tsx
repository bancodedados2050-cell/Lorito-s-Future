import React, { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  CreditCard,
  Crosshair,
  Download,
  Globe,
  Lock,
  Magnet,
  Play,
  Rocket,
  RotateCcw,
  Shield,
  Smartphone,
  Star,
  Trash2,
  User as UserIcon,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  MISSIONS,
  SHIPS,
  UPGRADE_DEFINITIONS,
  WORLDS,
  getUpgradeCost,
} from '../data/gameData';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  GameScreen,
  MissionConfig,
  PlayerSaveData,
  ShipId,
  UpgradeKey,
  WorldConfig,
  WorldId,
} from '../types/game';
import { sound } from '../utils/sound';
import { computeEffectiveStats, isMissionUnlocked, isWorldAccessible } from '../utils/storage';
import { ShipArtwork } from './ShipArtwork';

interface CommandStripProps {
  save: PlayerSaveData;
  firebaseUser: User | null;
  onToggleSound: () => void;
  onOpenInstall: () => void;
  onOpenAccount: () => void;
}

export const CommandStrip: React.FC<CommandStripProps> = ({
  save,
  firebaseUser,
  onToggleSound,
  onOpenInstall,
  onOpenAccount,
}) => {
  const completedCount = Object.keys(save.completedMissions).length;
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const handleInstallMobile = async () => {
    sound.playClick();
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    onOpenInstall();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
      <div className="holo-panel rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-slate-400 mr-2">Energia:</span>
            <span className="font-mono-nums font-bold text-cyan-300">
              {save.energyCoins.toLocaleString('pt-BR')}
            </span>
          </div>
          <div>
            <span className="text-slate-400 mr-2">Recorde:</span>
            <span className="font-mono-nums font-bold text-white">
              {save.highScore.toLocaleString('pt-BR')}
            </span>
          </div>
          <div>
            <span className="text-slate-400 mr-2">Missões:</span>
            <span className="font-mono-nums font-bold text-white">
              {completedCount}/{MISSIONS.length}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenAccount();
            }}
            className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <UserIcon className="w-3.5 h-3.5 text-cyan-300" />
            {firebaseUser ? 'Minha Conta' : 'Entrar / Pedidos'}
          </button>
          {!isInstalled && (
            <button
              type="button"
              onClick={handleInstallMobile}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                isInstallable
                  ? 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {isInstallable ? (
                <Download className="w-3.5 h-3.5 text-cyan-300" />
              ) : (
                <Smartphone className="w-3.5 h-3.5 text-cyan-300" />
              )}
              Instalar no Celular
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSound}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {save.soundEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" /> Som Ativo
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 text-slate-400" /> Mudo
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

interface MainMenuViewProps {
  save: PlayerSaveData;
  paidUnlockedWorlds: string[];
  onNavigate: (screen: GameScreen) => void;
  onLaunchMission: (mission: MissionConfig) => void;
  onRequestPayWorld: (world: WorldConfig) => void;
  onOpenAdminRoute: () => void;
  onGoPhaseOne: () => void;
  onResetProgress: (launchPhaseOne?: boolean) => void;
}

export const MainMenuView: React.FC<MainMenuViewProps> = ({
  save,
  paidUnlockedWorlds,
  onNavigate,
  onLaunchMission,
  onRequestPayWorld,
  onOpenAdminRoute,
  onGoPhaseOne,
  onResetProgress,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const activeShip = SHIPS.find((s) => s.id === save.selectedShipId) ?? SHIPS[0];
  const activeWorld = WORLDS.find((w) => w.id === save.selectedWorldId) ?? WORLDS[0];
  const activeWorldAccessible = isWorldAccessible(activeWorld.id, save, paidUnlockedWorlds);
  const stats = computeEffectiveStats(activeShip, save.upgrades);

  // Pick next playable uncompleted mission in active world, or first mission
  const worldMissions = MISSIONS.filter((m) => m.worldId === activeWorld.id);
  const recommendedMission =
    worldMissions.find(
      (m) => isMissionUnlocked(m.id, save, paidUnlockedWorlds) && !save.completedMissions[m.id]
    ) ?? worldMissions[0];
  const accessibleWorldsCount = WORLDS.filter((w) =>
    isWorldAccessible(w.id, save, paidUnlockedWorlds)
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-8">
      {/* Primary Active Deployment Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Active World & Next Mission */}
        <div className="lg:col-span-7 holo-panel rounded-2xl overflow-hidden flex flex-col justify-between relative min-h-[300px]">
          <img
            src={activeWorld.imagePath}
            alt={activeWorld.name}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#040814] via-[#040814]/75 to-[#040814]/45" />

          <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-between h-full gap-6">
            <div>
              <div className="text-xs text-cyan-300 font-medium">
                Fase {activeWorld.phaseOrder} · {activeWorld.name} · {activeWorld.sectorName} · Dificuldade{' '}
                {activeWorld.difficultyLabel}
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-white mt-2 [text-wrap:balance]">
                {recommendedMission.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 mt-2 max-w-xl leading-relaxed">
                {recommendedMission.objectiveText}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {activeWorldAccessible ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onLaunchMission(recommendedMission);
                  }}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Iniciar Missão Agora
                </button>
              ) : activeWorld.accessMode === 'paid' ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onRequestPayWorld(activeWorld);
                  }}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  PAGAR COM PIX · R$ {activeWorld.priceBrl.toFixed(2).replace('.', ',')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onNavigate('WORLDS');
                  }}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 font-bold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  Conclua o Chefe Anterior
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onNavigate('MISSIONS');
                }}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                Ver Todas as Missões
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onGoPhaseOne();
                }}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-cyan-500/40 text-cyan-200 font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Voltar à 1ª Fase
              </button>
            </div>
          </div>
        </div>

        {/* Right: Active Starship Readiness */}
        <div className="lg:col-span-5 holo-panel rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-slate-400">Nave Selecionada</div>
              <h2 className="font-display text-xl font-bold text-white mt-0.5">{activeShip.name}</h2>
              <div className="text-xs text-cyan-300 mt-0.5">{activeShip.classLabel}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onNavigate('SHIPS');
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
            >
              Trocar Nave
            </button>
          </div>

          <div className="py-2 flex items-center justify-center rounded-xl bg-slate-950/60 border border-slate-800/80">
            <ShipArtwork shipId={activeShip.id} className="w-44 h-28" />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-900/70 p-3">
              <span className="text-slate-400">Blindagem</span>
              <div className="font-mono-nums text-base font-bold text-white mt-0.5">{stats.maxHp} HP</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-3">
              <span className="text-slate-400">Poder de Laser</span>
              <div className="font-mono-nums text-base font-bold text-cyan-300 mt-0.5">{stats.laserDamage} DMG</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-3">
              <span className="text-slate-400">Velocidade</span>
              <div className="font-mono-nums text-base font-bold text-white mt-0.5">{stats.speed} u/s</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-3">
              <span className="text-slate-400">Mísseis</span>
              <div className="font-mono-nums text-base font-bold text-amber-300 mt-0.5">{stats.maxMissiles} un</div>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Command Modules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onNavigate('WORLDS');
          }}
          className="holo-panel holo-panel-hover rounded-2xl p-5 text-left flex flex-col gap-3 cursor-pointer"
        >
          <Globe className="w-6 h-6 text-cyan-300" />
          <div>
            <h3 className="font-display text-base font-bold text-white">Seleção de Mundos</h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Mundo Azul, Planeta Vermelho, Portal Cósmico, Cidade Neon, Região Gelada, Área Desértica e Área 51.
            </p>
          </div>
          <span className="text-xs font-semibold text-cyan-300 mt-auto">
            {accessibleWorldsCount}/{WORLDS.length} setores liberados
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onNavigate('MISSIONS');
          }}
          className="holo-panel holo-panel-hover rounded-2xl p-5 text-left flex flex-col gap-3 cursor-pointer"
        >
          <Compass className="w-6 h-6 text-blue-400" />
          <div>
            <h3 className="font-display text-base font-bold text-white">Missões & Registro</h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Inicie patrulhas, ataques à frota e batalhas contra chefes de fase.
            </p>
          </div>
          <span className="text-xs font-semibold text-blue-300 mt-auto">
            {Object.keys(save.completedMissions).length}/{MISSIONS.length} concluídas
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onNavigate('SHIPS');
          }}
          className="holo-panel holo-panel-hover rounded-2xl p-5 text-left flex flex-col gap-3 cursor-pointer"
        >
          <Rocket className="w-6 h-6 text-red-400" />
          <div>
            <h3 className="font-display text-base font-bold text-white">Seleção de Naves</h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Desbloqueie novas aeronaves com padrões de disparo exclusivos.
            </p>
          </div>
          <span className="text-xs font-semibold text-red-300 mt-auto">
            {save.unlockedShips.length}/{SHIPS.length} naves no hangar
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onNavigate('HANGAR');
          }}
          className="holo-panel holo-panel-hover rounded-2xl p-5 text-left flex flex-col gap-3 cursor-pointer"
        >
          <Wrench className="w-6 h-6 text-cyan-300" />
          <div>
            <h3 className="font-display text-base font-bold text-white">Hangar de Melhorias</h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Evolua canhão, escudo, propulsão e campo magnético de energia.
            </p>
          </div>
          <span className="text-xs font-semibold text-cyan-300 mt-auto">
            Nv. {save.upgrades.cannon + save.upgrades.shield + save.upgrades.propulsion + save.upgrades.magnetism}/24 total
          </span>
        </button>
      </div>

      {/* Save Management & Restricted Admin Route Row */}
      <div className="flex items-center justify-between flex-wrap gap-4 border-t border-slate-800/80 pt-4 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Total de abates registrados: <strong className="font-mono-nums text-slate-200">{save.totalKills}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenAdminRoute();
            }}
            className="text-slate-400 hover:text-cyan-300 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5" />
            Área Administrativa
          </button>
        </div>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="text-slate-400 hover:text-red-400 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Resetar Jogo e Começar da 1ª Fase
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-red-300">Apagar progresso e recomeçar do zero?</span>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onResetProgress(true);
                setConfirmReset(false);
              }}
              className="px-3 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
            >
              Resetar e Ir para 1ª Fase
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onResetProgress(false);
                setConfirmReset(false);
              }}
              className="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-100 font-medium cursor-pointer"
            >
              Só Zerar Save
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-1 rounded bg-slate-800 text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface WorldsViewProps {
  save: PlayerSaveData;
  paidUnlockedWorlds: string[];
  onSelectWorld: (worldId: WorldId) => void;
  onRequestPayWorld: (world: WorldConfig) => void;
  onGoMissions: () => void;
  onGoPhaseOne: () => void;
  onResetToPhaseOne: () => void;
}

export const WorldsView: React.FC<WorldsViewProps> = ({
  save,
  paidUnlockedWorlds,
  onSelectWorld,
  onRequestPayWorld,
  onGoMissions,
  onGoPhaseOne,
  onResetToPhaseOne,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Universo do Jogo
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            Fases 1 a 5 (até a 15ª missão) são gratuitas e liberadas ao vencer cada setor; a partir da Fase 6 (16ª missão) o acesso é liberado via pagamento Pix validado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onGoPhaseOne();
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/40 text-cyan-200 text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Voltar à 1ª Fase
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-red-950/60 border border-red-500/35 text-red-300 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Resetar Jogo
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setConfirmReset(false);
                  onResetToPhaseOne();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
              >
                Confirmar Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {WORLDS.map((w) => {
          const unlocked = isWorldAccessible(w.id, save, paidUnlockedWorlds);
          const selected = save.selectedWorldId === w.id;
          const worldMissions = MISSIONS.filter((m) => m.worldId === w.id);
          const completedInWorld = worldMissions.filter((m) => Boolean(save.completedMissions[m.id])).length;

          return (
            <div
              key={w.id}
              className={`holo-panel rounded-2xl overflow-hidden flex flex-col justify-between ${
                selected ? 'border-cyan-400/70' : ''
              }`}
            >
              <div className="relative h-48 bg-slate-900">
                <img
                  src={w.imagePath}
                  alt={w.name}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover ${unlocked ? 'opacity-90' : 'opacity-40 grayscale'}`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050B1A] via-[#050B1A]/35 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
                  <div>
                    <div className="text-xs text-cyan-300 font-medium">
                      Fase {w.phaseOrder} · {w.sectorName} · Dificuldade {w.difficultyLabel}
                    </div>
                    <h2 className="font-display text-xl font-bold text-white mt-0.5">{w.name}</h2>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-nums text-xs text-slate-200">
                      {completedInWorld}/{worldMissions.length} missões
                    </div>
                    <div className="text-[11px] font-semibold mt-0.5 text-emerald-300">
                      {w.accessMode === 'paid'
                        ? unlocked
                          ? 'Acesso Pago Ativo'
                          : `R$ ${w.priceBrl.toFixed(2).replace('.', ',')}`
                        : unlocked
                        ? 'Liberada'
                        : 'Progressão'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-5 flex flex-col gap-4 flex-1 justify-between">
                <p className="text-sm text-slate-300 leading-relaxed">{w.description}</p>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                  {unlocked ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onSelectWorld(w.id);
                        }}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-200'
                            : 'bg-slate-800 hover:bg-slate-700 text-white'
                        }`}
                      >
                        {selected ? 'Setor Ativo' : 'Selecionar Setor'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onSelectWorld(w.id);
                          onGoMissions();
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-bold transition-colors cursor-pointer"
                      >
                        Ver Missões
                      </button>
                    </>
                  ) : w.accessMode === 'progression' ? (
                    <>
                      <span className="text-xs text-slate-400">
                        Conclua o chefe da Fase {Math.max(1, w.phaseOrder - 1)} para liberar
                      </span>
                      <div className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap bg-slate-900 border border-slate-800 text-slate-500">
                        <Lock className="w-3.5 h-3.5" />
                        Fase {w.phaseOrder} Bloqueada
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-xs text-slate-300">
                        Fase paga · R$ <strong className="font-mono-nums text-white">{w.priceBrl.toFixed(2).replace('.', ',')}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onRequestPayWorld(w);
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-colors bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        PAGAR COM PIX
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MissionsViewProps {
  save: PlayerSaveData;
  paidUnlockedWorlds: string[];
  onSelectWorld: (worldId: WorldId) => void;
  onLaunchMission: (mission: MissionConfig) => void;
  onRequestPayWorld: (world: WorldConfig) => void;
  onGoPhaseOne: () => void;
  onResetToPhaseOne: () => void;
}

export const MissionsView: React.FC<MissionsViewProps> = ({
  save,
  paidUnlockedWorlds,
  onSelectWorld,
  onLaunchMission,
  onRequestPayWorld,
  onGoPhaseOne,
  onResetToPhaseOne,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [filterWorld, setFilterWorld] = useState<WorldId>(save.selectedWorldId);
  useEffect(() => {
    setFilterWorld(save.selectedWorldId);
  }, [save.selectedWorldId]);
  const world = WORLDS.find((w) => w.id === filterWorld) ?? WORLDS[0];
  const worldAccessible = isWorldAccessible(world.id, save, paidUnlockedWorlds);
  const list = MISSIONS.filter((m) => m.worldId === filterWorld);
  const completedRecords = Object.values(save.completedMissions);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Sistema de Missões
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            Escolha um setor espacial e lance sua nave em combate real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onGoPhaseOne();
            }}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/40 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Voltar à 1ª Fase
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-red-950/60 border border-red-500/35 text-red-300 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Resetar Jogo
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setConfirmReset(false);
                  onResetToPhaseOne();
                }}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
              >
                Confirmar Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* World Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-900/90 border border-slate-800 rounded-xl">
          {WORLDS.map((w) => {
            const active = filterWorld === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  sound.playClick();
                  setFilterWorld(w.id);
                  if (isWorldAccessible(w.id, save, paidUnlockedWorlds)) {
                    onSelectWorld(w.id);
                  }
                }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {w.name}
              </button>
            );
          })}
      </div>

      {!worldAccessible && world.accessMode === 'paid' && (
        <div className="holo-panel rounded-2xl p-5 border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-emerald-300">
              Fase {world.phaseOrder} · Acesso Pago Exclusivo
            </div>
            <p className="text-sm text-slate-200 mt-1">
              Desbloqueie todas as missões de <strong>{world.name}</strong> por{' '}
              <strong className="font-mono-nums text-white">
                R$ {world.priceBrl.toFixed(2).replace('.', ',')}
              </strong>{' '}
              com validação de comprovante Pix.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onRequestPayWorld(world);
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            PAGAR COM PIX
          </button>
        </div>
      )}

      {/* Missions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {list.map((m) => {
          const unlocked = isMissionUnlocked(m.id, save, paidUnlockedWorlds);
          const record = save.completedMissions[m.id];

          return (
            <div
              key={m.id}
              className={`holo-panel rounded-2xl p-6 flex flex-col justify-between gap-5 ${
                m.type === 'boss' ? 'border-red-500/35' : ''
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-cyan-300 font-medium">
                    {world.name} · Missão {m.order}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-4 h-4 ${
                          record && n <= record.stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <h2 className="font-display text-lg font-bold text-white">{m.title}</h2>
                <p className="text-sm text-slate-300 leading-relaxed">{m.objectiveText}</p>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-800/80">
                  <div>
                    <span className="text-slate-400">Ondas:</span>{' '}
                    <span className="font-mono-nums text-white font-semibold">{m.waves}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Recompensa:</span>{' '}
                    <span className="font-mono-nums text-cyan-300 font-semibold">+{m.rewardEnergy}</span>
                  </div>
                  {m.bossName && (
                    <div className="col-span-2 text-red-300 font-medium mt-1">
                      Chefe: {m.bossName}
                    </div>
                  )}
                </div>
              </div>

              {unlocked ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onLaunchMission(m);
                  }}
                  className={`min-h-[44px] w-full py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    m.type === 'boss'
                      ? 'bg-red-600 hover:bg-red-500 text-white'
                      : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  {record ? 'Jogar Novamente' : 'Iniciar Missão'}
                </button>
              ) : !worldAccessible && world.accessMode === 'paid' ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onRequestPayWorld(world);
                  }}
                  className="min-h-[44px] w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  PAGAR COM PIX · R$ {world.priceBrl.toFixed(2).replace('.', ',')}
                </button>
              ) : (
                <div className="min-h-[44px] w-full py-2.5 px-4 rounded-xl bg-slate-900/90 border border-slate-800 text-slate-500 text-xs font-semibold flex items-center justify-center gap-2">
                  <Lock className="w-3.5 h-3.5" />
                  {worldAccessible
                    ? 'Conclua a missão anterior'
                    : `Conclua o chefe da Fase ${Math.max(1, world.phaseOrder - 1)}`}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Completed Missions Log */}
      <section className="holo-panel rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            Registro de Missões Concluídas
          </h2>
          <span className="font-mono-nums text-xs text-slate-400">
            {completedRecords.length} de {MISSIONS.length} concluídas
          </span>
        </div>

        {completedRecords.length === 0 ? (
          <p className="text-sm text-slate-400 py-4">
            Nenhuma missão concluída ainda. Inicie a Patrulha de Safira para registrar sua primeira vitória.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Missão</th>
                  <th className="py-2.5 pr-4 font-medium">Setor</th>
                  <th className="py-2.5 pr-4 font-medium">Nave</th>
                  <th className="py-2.5 pr-4 font-medium">Recorde</th>
                  <th className="py-2.5 font-medium">Avaliação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {completedRecords.map((rec) => {
                  const m = MISSIONS.find((x) => x.id === rec.missionId);
                  const w = WORLDS.find((x) => x.id === m?.worldId);
                  const s = SHIPS.find((x) => x.id === rec.shipUsed);
                  return (
                    <tr key={rec.missionId} className="text-slate-200">
                      <td className="py-3 pr-4 font-semibold text-white">{m?.title ?? rec.missionId}</td>
                      <td className="py-3 pr-4 text-slate-300">{w?.name ?? '-'}</td>
                      <td className="py-3 pr-4 text-slate-300">{s?.name ?? rec.shipUsed}</td>
                      <td className="py-3 pr-4 font-mono-nums text-cyan-300 font-semibold">
                        {rec.bestScore.toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              className={`w-3.5 h-3.5 ${
                                n <= rec.stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

interface ShipsViewProps {
  save: PlayerSaveData;
  onSelectShip: (shipId: ShipId) => void;
  onUnlockShip: (shipId: ShipId, cost: number) => void;
}

export const ShipsView: React.FC<ShipsViewProps> = ({
  save,
  onSelectShip,
  onUnlockShip,
}) => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          Frota Estelar
        </h1>
        <p className="text-sm text-slate-300 mt-1">
          Desbloqueie novas naves espaciais com padrões de disparo e capacidades táticas exclusivas.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {SHIPS.map((ship) => {
          const unlocked = save.unlockedShips.includes(ship.id);
          const selected = save.selectedShipId === ship.id;
          const canAfford = save.energyCoins >= ship.cost;
          const effective = computeEffectiveStats(ship, save.upgrades);

          return (
            <div
              key={ship.id}
              className={`holo-panel rounded-2xl p-6 flex flex-col justify-between gap-5 ${
                selected ? 'border-cyan-400/75' : ''
              }`}
            >
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="w-full sm:w-44 h-28 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-center shrink-0">
                  <ShipArtwork shipId={ship.id} className="w-36 h-24" />
                </div>
                <div className="flex-1">
                  <div className="text-xs text-cyan-300 font-medium">{ship.classLabel}</div>
                  <h2 className="font-display text-xl font-bold text-white mt-0.5">{ship.name}</h2>
                  <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                    {ship.description}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-900/75 p-2.5">
                  <div className="text-slate-400">Casco</div>
                  <div className="font-mono-nums font-bold text-white mt-0.5">{effective.maxHp}</div>
                </div>
                <div className="rounded-lg bg-slate-900/75 p-2.5">
                  <div className="text-slate-400">Dano</div>
                  <div className="font-mono-nums font-bold text-cyan-300 mt-0.5">{effective.laserDamage}</div>
                </div>
                <div className="rounded-lg bg-slate-900/75 p-2.5">
                  <div className="text-slate-400">Veloc.</div>
                  <div className="font-mono-nums font-bold text-white mt-0.5">{effective.speed}</div>
                </div>
                <div className="rounded-lg bg-slate-900/75 p-2.5">
                  <div className="text-slate-400">Mísseis</div>
                  <div className="font-mono-nums font-bold text-amber-300 mt-0.5">{effective.maxMissiles}</div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                {unlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onSelectShip(ship.id);
                    }}
                    className={`min-h-[44px] w-full py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-200'
                        : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                    }`}
                  >
                    {selected ? (
                      <>
                        <Check className="w-4 h-4" /> Nave Equipada
                      </>
                    ) : (
                      'Equipar Nave'
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => {
                      sound.playPickup();
                      onUnlockShip(ship.id, ship.cost);
                    }}
                    className={`min-h-[44px] w-full py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                      canAfford
                        ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    Desbloquear por {ship.cost.toLocaleString('pt-BR')} Energia
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface HangarViewProps {
  save: PlayerSaveData;
  onUpgrade: (key: UpgradeKey, cost: number) => void;
}

export const HangarView: React.FC<HangarViewProps> = ({ save, onUpgrade }) => {
  const activeShip = SHIPS.find((s) => s.id === save.selectedShipId) ?? SHIPS[0];
  const stats = computeEffectiveStats(activeShip, save.upgrades);

  const iconMap: Record<UpgradeKey, React.ReactNode> = {
    cannon: <Crosshair className="w-6 h-6 text-red-400" />,
    shield: <Shield className="w-6 h-6 text-cyan-300" />,
    propulsion: <Zap className="w-6 h-6 text-blue-400" />,
    magnetism: <Magnet className="w-6 h-6 text-amber-300" />,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Hangar de Personalização
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            As melhorias do hangar fortalecem todas as suas naves em combate.
          </p>
        </div>

        <div className="holo-panel rounded-xl px-4 py-2.5 flex items-center gap-4 text-xs">
          <ShipArtwork shipId={activeShip.id} className="w-16 h-10" />
          <div>
            <div className="text-slate-400">Nave Ativa: <strong className="text-white">{activeShip.name}</strong></div>
            <div className="font-mono-nums text-cyan-300 mt-0.5">
              HP {stats.maxHp} · Dano {stats.laserDamage} · Vel. {stats.speed} · Escudo {stats.shieldDurationSec}s · Coleta {stats.magnetRadius}px
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {UPGRADE_DEFINITIONS.map((def) => {
          const level = save.upgrades[def.key];
          const isMax = level >= def.maxLevel;
          const cost = getUpgradeCost(def, level);
          const canAfford = !isMax && save.energyCoins >= cost;

          return (
            <div key={def.key} className="holo-panel rounded-2xl p-6 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-700/80 flex items-center justify-center shrink-0">
                    {iconMap[def.key]}
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">{def.title}</h2>
                    <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">{def.subtitle}</p>
                  </div>
                </div>
                <span className="font-mono-nums text-sm font-bold text-cyan-300 whitespace-nowrap">
                  Nv. {level}/{def.maxLevel}
                </span>
              </div>

              {/* Level Progress Segments */}
              <div className="grid grid-cols-6 gap-2">
                {Array.from({ length: def.maxLevel }, (_, idx) => (
                  <div
                    key={idx}
                    className={`h-2 rounded-full ${
                      idx < level ? 'bg-cyan-400' : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
                <span className="text-xs text-slate-300 font-medium">{def.effectPerLevel}</span>
                <button
                  type="button"
                  disabled={isMax || !canAfford}
                  onClick={() => {
                    sound.playPickup();
                    onUpgrade(def.key, cost);
                  }}
                  className={`min-h-[44px] px-5 py-2 rounded-xl font-bold text-sm whitespace-nowrap transition-colors ${
                    isMax
                      ? 'bg-slate-800 text-emerald-300 cursor-default'
                      : canAfford
                      ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {isMax ? 'Nível Máximo' : `Melhorar (${cost} Energia)`}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
