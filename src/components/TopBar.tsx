import React from 'react';
import { APP_EMBLEM_IMAGE } from '../data/gameData';
import { GameScreen } from '../types/game';
import { sound } from '../utils/sound';

interface TopBarProps {
  currentScreen: GameScreen;
  onNavigate: (screen: GameScreen) => void;
  onQuickPlay: () => void;
}

const NAV_ITEMS: { screen: GameScreen; label: string }[] = [
  { screen: 'WORLDS', label: 'Mundos' },
  { screen: 'MISSIONS', label: 'Missões' },
  { screen: 'SHIPS', label: 'Naves' },
  { screen: 'HANGAR', label: 'Hangar' },
];

export const TopBar: React.FC<TopBarProps> = ({ currentScreen, onNavigate, onQuickPlay }) => {
  return (
    <header className="w-full border-b border-cyan-500/20 bg-[#040814]/90 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Logo */}
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onNavigate('MENU');
          }}
          aria-label="Lorito's Future - Ir para o menu principal"
          className="shrink-0 flex items-center hover:opacity-90 transition-opacity cursor-pointer"
        >
          <img
            src={APP_EMBLEM_IMAGE}
            alt="Lorito's Future"
            className="h-10 sm:h-12 w-auto object-contain drop-shadow-[0_0_10px_rgba(34,211,238,0.4)]"
          />
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const active = currentScreen === item.screen;
            return (
              <button
                key={item.screen}
                type="button"
                onClick={() => {
                  sound.playClick();
                  onNavigate(item.screen);
                }}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-cyan-300 border-cyan-400'
                    : 'text-slate-300 border-transparent hover:text-white hover:border-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onQuickPlay();
            }}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Iniciar Missão
          </button>
        </div>
      </div>

      {/* Mobile Compact Navigation Row */}
      <nav className="flex md:hidden items-center justify-around border-t border-slate-800/80 px-2 py-1.5 bg-[#050B1A]">
        {NAV_ITEMS.map((item) => {
          const active = currentScreen === item.screen;
          return (
            <button
              key={item.screen}
              type="button"
              onClick={() => {
                sound.playClick();
                onNavigate(item.screen);
              }}
              className={`min-h-[40px] px-3 text-xs font-semibold whitespace-nowrap shrink-0 rounded-lg transition-colors cursor-pointer ${
                active ? 'text-cyan-300 bg-cyan-500/15' : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
