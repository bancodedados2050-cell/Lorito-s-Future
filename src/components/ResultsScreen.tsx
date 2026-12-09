import React, { useState } from 'react';
import { Award, CreditCard, RotateCcw, Star, Trash2, Wrench, ArrowRight } from 'lucide-react';
import { MISSIONS, WORLDS } from '../data/gameData';
import { MissionResult, PlayerSaveData, WorldConfig } from '../types/game';
import { sound } from '../utils/sound';
import { isWorldAccessible } from '../utils/storage';
import { ShipArtwork } from './ShipArtwork';

interface ResultsScreenProps {
  result: MissionResult;
  save: PlayerSaveData;
  paidUnlockedWorlds: string[];
  onReplay: () => void;
  onNextMission: (missionId: string) => void;
  onRequestPayWorld: (world: WorldConfig) => void;
  onGoHangar: () => void;
  onGoMenu: () => void;
  onGoPhaseOne?: () => void;
  onResetToPhaseOne?: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  result,
  save,
  paidUnlockedWorlds,
  onReplay,
  onNextMission,
  onRequestPayWorld,
  onGoHangar,
  onGoMenu,
  onGoPhaseOne,
  onResetToPhaseOne,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const { mission, world, ship, victory, score, isNewRecord, enemiesDestroyed, rewardEarned, starsEarned } = result;
  const currentIdx = MISSIONS.findIndex((m) => m.id === mission.id);
  const nextMission = currentIdx >= 0 && currentIdx + 1 < MISSIONS.length ? MISSIONS[currentIdx + 1] : null;
  const nextWorld = nextMission ? WORLDS.find((w) => w.id === nextMission.worldId) ?? null : null;
  const nextWorldLockedPaid = Boolean(
    nextWorld && nextWorld.accessMode === 'paid' && !isWorldAccessible(nextWorld.id, save, paidUnlockedWorlds)
  );

  return (
    <div className="min-h-screen bg-[#040814] space-grid-bg flex items-center justify-center p-4 sm:p-8 overflow-y-auto">
      <div className="holo-panel rounded-2xl w-full max-w-2xl p-6 sm:p-8 flex flex-col gap-6 my-auto">
        {/* Header Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-700/60 pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{world.name}</span>
              <span aria-hidden="true">·</span>
              <span>{mission.title}</span>
            </div>
            <h1
              className={`font-display text-3xl sm:text-4xl font-extrabold mt-1 ${
                victory ? 'text-cyan-300' : 'text-red-400'
              }`}
            >
              {victory ? 'Missão Concluída' : 'Nave Abatida'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`w-7 h-7 ${
                  n <= starsEarned ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Ship + Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
          <div className="sm:col-span-4 flex flex-col items-center justify-center rounded-xl bg-slate-900/70 border border-slate-800 p-4">
            <ShipArtwork shipId={ship.id} className="w-32 h-20" />
            <span className="text-sm font-semibold text-white mt-2">{ship.name}</span>
            <span className="text-xs text-slate-400">{ship.classLabel}</span>
          </div>

          <div className="sm:col-span-8 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>Pontuação Final</span>
                {isNewRecord && (
                  <span className="text-amber-300 font-semibold flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" /> Novo Recorde
                  </span>
                )}
              </div>
              <div className="font-mono-nums text-2xl font-bold text-white mt-1">
                {score.toLocaleString('pt-BR')}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="text-xs text-slate-400">Energia Obtida</div>
              <div className="font-mono-nums text-2xl font-bold text-cyan-300 mt-1">
                +{rewardEarned.toLocaleString('pt-BR')}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="text-xs text-slate-400">Alvos Destruídos</div>
              <div className="font-mono-nums text-xl font-bold text-white mt-1">
                {enemiesDestroyed}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="text-xs text-slate-400">Tempo de Voo</div>
              <div className="font-mono-nums text-xl font-bold text-white mt-1">
                {result.durationSeconds}s
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {victory && nextMission ? (
            nextWorldLockedPaid && nextWorld ? (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onRequestPayWorld(nextWorld);
                }}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                Desbloquear Fase {nextWorld.phaseOrder} via Pix
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onNextMission(nextMission.id);
                }}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Próxima Missão
                <ArrowRight className="w-4 h-4" />
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onReplay();
              }}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Jogar Novamente
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onGoHangar();
            }}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-blue-600/30 hover:bg-blue-600/45 border border-cyan-500/35 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Wrench className="w-4 h-4 text-cyan-300" />
            Melhorar no Hangar
          </button>

          {victory && nextMission && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onReplay();
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Repetir Missão
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onGoMenu();
            }}
            className={`min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm flex items-center justify-center transition-colors cursor-pointer ${
              !(victory && nextMission) ? 'sm:col-span-2' : ''
            }`}
          >
            Menu Principal
          </button>
        </div>

        {(onGoPhaseOne || onResetToPhaseOne) && (
          <div className="border-t border-slate-800/80 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            {onGoPhaseOne && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onGoPhaseOne();
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-cyan-200 font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Voltar para a 1ª Fase
              </button>
            )}

            {onResetToPhaseOne &&
              (!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl text-slate-400 hover:text-red-300 flex items-center gap-1.5 transition-colors cursor-pointer ml-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Resetar Jogo (1ª Fase)
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <span className="text-red-300">Zerar progresso e começar da 1ª fase?</span>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setConfirmReset(false);
                      onResetToPhaseOne();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};
