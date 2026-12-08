/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Development Phase V1 — Top Navigation Bar
 */

import React from 'react';
import { 
  Swords, 
  Menu, 
  Layers, 
  BookOpen, 
  Archive,
  Settings, 
  Terminal, 
  RefreshCw,
  Sparkles,
  BookMarked,
} from 'lucide-react';
import { VisualScreenType } from '../types';

interface TopNavigationProps {
  activeScreen: VisualScreenType;
  onSelectScreen: (screen: VisualScreenType) => void;
  onResetDemo: () => void;
  turnNumber?: number;
  matchId?: string;
  isStoryMatchActive?: boolean;
  isMatchResumable?: boolean;
}

export const TopNavigation: React.FC<TopNavigationProps> = ({
  activeScreen,
  onSelectScreen,
  onResetDemo,
  turnNumber = 4,
  matchId = 'bw-match-772',
  isStoryMatchActive = false,
  isMatchResumable = false,
}) => {
  const allNavItems: { screen: VisualScreenType; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }[] = [
    { screen: 'BATTLEFIELD', label: 'Battlefield', shortLabel: 'Battlefield', icon: Swords },
    { screen: 'MAIN_MENU', label: 'Main Menu', shortLabel: 'Menu', icon: Menu },
    { screen: 'STORY_MODE', label: 'Story Mode', shortLabel: 'Story', icon: BookMarked },
    { screen: 'DECK_BUILDER', label: 'Deck Builder', shortLabel: 'Decks', icon: Layers },
    { screen: 'COLLECTION', label: 'Card Collection', shortLabel: 'Collection', icon: BookOpen },
    { screen: 'ARCHIVE', label: 'Card Archive', shortLabel: 'Archive', icon: Archive },
    { screen: 'SETTINGS', label: 'Settings', shortLabel: 'Settings', icon: Settings },
    { screen: 'COMMAND_CENTER', label: 'Rules & Architecture', shortLabel: 'Rules', icon: Terminal },
  ];

  const navItems = allNavItems.filter((item) => {
    if (item.screen === 'COMMAND_CENTER') return false;
    if (item.screen === 'BATTLEFIELD') {
      return isMatchResumable || activeScreen === 'BATTLEFIELD';
    }
    return true;
  });

  const isArenaMenu = activeScreen === 'MAIN_MENU';

  return (
    <header
      className={`sticky top-0 z-40 w-full border-b backdrop-blur-md px-2 sm:px-3 xl:px-6 py-1.5 sm:py-2 flex items-center justify-between gap-2 transition-colors ${
        isArenaMenu
          ? 'bg-[#090c13]/80 border-[#b98b3a]/35'
          : 'bg-slate-950/95 border-[#b98b3a]/25'
      }`}
    >
      {/* Brand Title */}
      <div className="flex items-center gap-2 xl:gap-3 shrink-0">
        <button
          type="button"
          onClick={() => onSelectScreen('MAIN_MENU')}
          aria-label="Return to Booking Wars Main Menu"
          className="flex items-center gap-1.5 sm:gap-2 cursor-pointer group shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 text-left"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center shadow-md border border-amber-400/30 group-hover:scale-105 transition-transform shrink-0">
            <Sparkles className="w-4 h-4 text-slate-950" />
          </div>
          <div>
            <div className="font-black text-xs sm:text-sm tracking-wider text-slate-100 hidden md:flex items-center gap-1.5 whitespace-nowrap">
              <span>BOOKING WARS</span>
            </div>
            <div className="text-[10px] text-slate-400 truncate hidden 2xl:block">
              The Battle for the Booking Centre
            </div>
          </div>
        </button>

        {activeScreen === 'BATTLEFIELD' && (
          <>
            {/* Compact Turn Pill below 2xl */}
            <div className="hidden md:flex 2xl:hidden items-center gap-1.5 pl-2 border-l border-slate-800 text-[11px] shrink-0">
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono font-bold border border-amber-500/30 whitespace-nowrap">
                Turn {turnNumber}
              </span>
            </div>

            {/* Full Match Telemetry at 2xl+ */}
            <div className="hidden 2xl:flex items-center gap-2 pl-3 border-l border-slate-800 text-xs shrink-0">
              {matchId === 'demo-battlefield' || matchId === 'bw-match-772' ? (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-black border border-amber-500/40">
                  [DEMO MODE]
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-black border border-emerald-500/40">
                  [LIVE MATCH]
                </span>
              )}
              <span className="text-slate-400">Match: <code className="text-amber-400 font-mono text-[11px]">{matchId}</code></span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-300 font-bold">Turn {turnNumber}</span>
            </div>
          </>
        )}
      </div>

      {/* Screen Selector Tabs */}
      <nav className="flex items-center gap-0.5 xl:gap-1 min-w-0 overflow-x-auto max-w-full">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeScreen === item.screen;

          return (
            <button
              key={item.screen}
              type="button"
              onClick={() => onSelectScreen(item.screen)}
              className={`flex items-center gap-1 xl:gap-1.5 px-1.5 xl:px-2.5 2xl:px-3 py-1.5 rounded-lg text-[11px] xl:text-xs font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                isActive
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/45 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/90 border border-transparent'
              }`}
              title={item.label}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline 2xl:hidden">{item.shortLabel}</span>
              <span className="hidden 2xl:inline">{item.label}</span>
            </button>
          );
        })}

        {/* Quick Reset Match / Demo State Button (hidden during active unfinished Story matches) */}
        {activeScreen === 'BATTLEFIELD' && !isStoryMatchActive && (() => {
          const isDemo = matchId === 'demo-battlefield' || matchId === 'bw-match-772';
          return (
            <button
              type="button"
              data-testid="topnav-reset-demo-btn"
              onClick={onResetDemo}
              className="ml-0.5 xl:ml-1.5 flex items-center gap-1 px-1.5 xl:px-2.5 py-1.5 rounded-lg text-[11px] xl:text-xs font-bold text-slate-400 hover:text-amber-300 bg-slate-900 hover:bg-slate-800 border border-amber-500/30 transition-colors shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
              title={isDemo ? 'Reset battlefield demonstration to fresh state' : 'Reset current match to fresh state'}
            >
              <RefreshCw className="w-3 h-3 shrink-0" />
              <span className="hidden lg:inline 2xl:hidden">Reset</span>
              <span className="hidden 2xl:inline">{isDemo ? 'Reset Demo' : 'Reset Match'}</span>
            </button>
          );
        })()}
      </nav>
    </header>
  );
};
