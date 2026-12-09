import React from 'react';
import { Download, Play, Shield, Smartphone, User as UserIcon, Volume2, VolumeX } from 'lucide-react';
import { User } from 'firebase/auth';
import { HERO_BACKDROP_IMAGE, APP_EMBLEM_IMAGE, MISSIONS, WORLDS } from '../data/gameData';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PlayerSaveData } from '../types/game';
import { sound } from '../utils/sound';

interface TitleScreenProps {
  save: PlayerSaveData;
  firebaseUser: User | null;
  onEnterCommand: () => void;
  onQuickPlay: () => void;
  onOpenInstall: () => void;
  onOpenAccount: () => void;
  onOpenAdminRoute: () => void;
  onToggleSound: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  firebaseUser,
  onEnterCommand,
  onQuickPlay,
  onOpenInstall,
  onOpenAccount,
  onOpenAdminRoute,
  onToggleSound,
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
    <div className="relative min-h-screen w-full overflow-hidden bg-[#040814] flex flex-col justify-between">
      {/* Background Space Vista */}
      <div className="absolute inset-0">
        <img
          src={HERO_BACKDROP_IMAGE}
          alt="Frota espacial futurista em órbita cósmica"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#040814] via-[#040814]/70 to-[#040814]/50" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#040814]/90 via-[#040814]/55 to-transparent" />
      </div>

      {/* Top Utility Row */}
      <div className="relative z-10 max-w-7xl w-full mx-auto px-6 pt-5 flex items-center justify-between gap-4">
        <img
          src={APP_EMBLEM_IMAGE}
          alt="Lorito's Future"
          className="h-11 sm:h-14 w-auto object-contain drop-shadow-[0_0_14px_rgba(34,211,238,0.45)]"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenAccount();
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl holo-panel text-slate-200 hover:text-white hover:border-cyan-400/50 text-xs sm:text-sm font-medium flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <UserIcon className="w-4 h-4 text-cyan-300" />
            {firebaseUser ? 'Minha Conta' : 'Entrar / Pedidos'}
          </button>
          {!isInstalled && (
            <button
              type="button"
              onClick={handleInstallMobile}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                isInstallable
                  ? 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 hover:bg-cyan-500/30'
                  : 'holo-panel text-slate-200 hover:text-white hover:border-cyan-400/50'
              }`}
            >
              {isInstallable ? (
                <Download className="w-4 h-4 text-cyan-300" />
              ) : (
                <Smartphone className="w-4 h-4 text-cyan-300" />
              )}
              Instalar no Celular
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={save.soundEnabled ? 'Desativar som' : 'Ativar som'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl holo-panel text-slate-200 hover:border-cyan-400/50 cursor-pointer"
          >
            {save.soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-300" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
        </div>
      </div>

      {/* Main Focal Hero */}
      <main className="relative z-10 max-w-7xl w-full mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="flex items-center gap-3 text-xs sm:text-sm text-cyan-300 font-medium">
            <span>Combate Espacial Tático</span>
            <span aria-hidden="true">·</span>
            <span>{WORLDS.length} Cenários</span>
            <span aria-hidden="true">·</span>
            <span>Chefes de Setor</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white leading-tight [text-wrap:balance]">
            Lorito&apos;s Future
          </h1>

          <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
            Pilote caças interceptadores através de nebulosas azuis, órbitas vulcânicas, fendas dimensionais, metrópoles espaciais, geleiras subzero, dunas desérticas e a secreta Área 51.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onQuickPlay();
              }}
              className="min-h-[52px] px-7 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-base flex items-center gap-2.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              Jogar Agora
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onEnterCommand();
              }}
              className="min-h-[52px] px-6 py-3 rounded-xl holo-panel hover:border-cyan-400/60 text-white font-semibold text-base transition-colors whitespace-nowrap cursor-pointer"
            >
              Menu Principal
            </button>

            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallMobile}
                className="min-h-[52px] px-5 py-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/45 text-cyan-200 font-semibold text-sm sm:text-base flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-cyan-300" />
                Instalar no Celular
              </button>
            )}
          </div>
        </div>

        {/* Right Crest & Pilot Summary */}
        <div className="lg:col-span-5 flex justify-center lg:justify-end">
          <div className="holo-panel rounded-2xl p-6 w-full max-w-md flex flex-col gap-5">
            <div className="w-full max-w-[300px] mx-auto py-2 flex items-center justify-center">
              <img
                src={APP_EMBLEM_IMAGE}
                alt="Logotipo Lorito's Future"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]"
              />
            </div>

            <div className="grid grid-cols-3 gap-4 pt-2 border-t border-slate-700/60 text-center">
              <div>
                <div className="text-xs text-slate-400">Recorde</div>
                <div className="font-mono-nums text-lg font-bold text-white mt-0.5">
                  {save.highScore.toLocaleString('pt-BR')}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Energia</div>
                <div className="font-mono-nums text-lg font-bold text-cyan-300 mt-0.5">
                  {save.energyCoins.toLocaleString('pt-BR')}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Missões</div>
                <div className="font-mono-nums text-lg font-bold text-white mt-0.5">
                  {completedCount}/{MISSIONS.length}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 pb-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <span>Progresso salvo localmente no dispositivo</span>
        <div className="flex items-center gap-4">
          <span>Controles otimizados para teclado e tela sensível ao toque</span>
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
      </footer>
    </div>
  );
};
