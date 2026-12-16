/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Development Phase V1 — Top Navigation Bar
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  Swords, 
  Menu, 
  Layers, 
  BookOpen, 
  Archive,
  Settings, 
  Terminal, 
  RefreshCw,
  BookMarked,
  Globe,
  UserCheck,
  LogIn,
  LogOut,
  Crown,
} from 'lucide-react';
import { VisualScreenType } from '../types';
import type { AccountSnapshot } from '../multiplayer/accountClient';

interface TopNavigationProps {
  activeScreen: VisualScreenType;
  onSelectScreen: (screen: VisualScreenType) => void;
  onResetDemo: () => void;
  turnNumber?: number;
  matchId?: string;
  isStoryMatchActive?: boolean;
  isOnlineMatchActive?: boolean;
  isMatchResumable?: boolean;
  accountSnapshot?: AccountSnapshot;
  onOpenAuthModal?: () => void;
  onSignOut?: () => void;
}

const TopNavAccountBadge: React.FC<{
  accountSnapshot?: AccountSnapshot;
  onOpenAuthModal?: () => void;
  onSignOut?: () => void;
}> = ({ accountSnapshot, onOpenAuthModal, onSignOut }) => {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (ev: PointerEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(ev.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [accountMenuOpen]);

  const isSignedIn =
    accountSnapshot?.status === 'SIGNED_IN' && Boolean(accountSnapshot.profile);
  const profile = accountSnapshot?.profile;
  const topBadge = accountSnapshot?.topBadge;

  return (
    <div ref={accountMenuRef} className="relative shrink-0 pl-1 border-l border-slate-800/90">
      {isSignedIn && profile ? (
        <>
          <button
            type="button"
            data-testid="nav-account-btn"
            onClick={() => setAccountMenuOpen((v) => !v)}
            aria-expanded={accountMenuOpen}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-amber-500/35 text-[11px] xl:text-xs font-bold text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
            title={`${profile.displayTag} · Rating ${profile.rating}`}
          >
            <UserCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="max-w-[160px] xl:max-w-[210px] truncate">{profile.displayTag}</span>
            {topBadge && (
              <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[9px] font-black text-amber-200">
                <Crown className="w-2.5 h-2.5 text-amber-300" />
                <span>{topBadge}</span>
              </span>
            )}
          </button>

          {accountMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-amber-500/45 bg-slate-950/98 shadow-2xl p-2.5 space-y-2 z-50">
              <div className="px-1.5 pb-2 border-b border-slate-800 space-y-0.5">
                <div className="text-xs font-black text-amber-100 truncate">
                  {profile.displayTag}
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  Rating <strong className="text-amber-300">{profile.rating}</strong> ·{' '}
                  {profile.wins}W-{profile.losses}L
                </div>
              </div>
              {onSignOut && (
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-bold text-rose-200 hover:bg-rose-950/60 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <button
          type="button"
          data-testid="nav-account-btn"
          onClick={onOpenAuthModal}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[11px] xl:text-xs font-bold text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogIn className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>{accountSnapshot?.status === 'LOADING' ? 'Checking...' : 'Sign In'}</span>
        </button>
      )}
    </div>
  );
};

export const TopNavigation: React.FC<TopNavigationProps> = ({
  activeScreen,
  onSelectScreen,
  onResetDemo,
  turnNumber = 4,
  matchId = 'bw-match-772',
  isStoryMatchActive = false,
  isOnlineMatchActive = false,
  isMatchResumable = false,
  accountSnapshot,
  onOpenAuthModal,
  onSignOut,
}) => {
  const allNavItems: { screen: VisualScreenType; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }[] = [
    { screen: 'BATTLEFIELD', label: 'Battlefield', shortLabel: 'Battlefield', icon: Swords },
    { screen: 'MAIN_MENU', label: 'Main Menu', shortLabel: 'Menu', icon: Menu },
    { screen: 'STORY_MODE', label: 'Story Mode', shortLabel: 'Story', icon: BookMarked },
    { screen: 'MULTIPLAYER_LOBBY', label: 'Multiplayer', shortLabel: 'Online', icon: Globe },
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

  const isDemoMatchId =
    matchId === 'demo-battlefield' ||
    matchId === 'bw-match-772' ||
    Boolean(matchId?.startsWith('bw-demo'));

  return (
    <header
      className={`sticky top-0 z-40 w-full border-b backdrop-blur-md px-2 sm:px-3 xl:px-4 2xl:px-6 py-1.5 sm:py-2 flex items-center justify-between gap-2 transition-colors ${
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
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-[#d9ad5b] via-[#b98b3a] to-[#7c561d] flex items-center justify-center shadow-md border border-amber-300/45 group-hover:scale-105 transition-transform shrink-0">
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 text-[#140e07]"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 2.5L4.5 5.6v5.7c0 4.85 3.18 9.24 7.5 10.45 4.32-1.21 7.5-5.6 7.5-10.45V5.6L12 2.5z"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M9 8.2h4.2c1.1 0 1.8.65 1.8 1.55 0 .68-.4 1.2-1.08 1.42.85.22 1.38.82 1.38 1.66 0 1.04-.8 1.77-2.02 1.77H9V8.2zm1.75 2.45h2.15c.45 0 .75-.25.75-.65s-.3-.62-.75-.62h-2.15v1.27zm0 2.75h2.3c.5 0 .85-.28.85-.72s-.35-.72-.85-.72h-2.3v1.44z"
                fill="currentColor"
              />
            </svg>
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
              {isOnlineMatchActive ? (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px] font-black border border-sky-500/40">
                  [ONLINE MATCH]
                </span>
              ) : isDemoMatchId ? (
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

      {/* Screen Selector Tabs & Account Badge */}
      <div className="flex items-center gap-1 xl:gap-1.5 min-w-0">
        <nav className="flex items-center gap-0.5 xl:gap-1 min-w-0 overflow-x-auto max-w-full">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeScreen === item.screen;

            return (
              <button
                key={item.screen}
                type="button"
                onClick={() => onSelectScreen(item.screen)}
                className={`flex items-center gap-1 xl:gap-1.5 px-1.5 xl:px-2 2xl:px-3 py-1.5 rounded-lg text-[11px] xl:text-xs font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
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
        </nav>

        {/* Quick Reset Match / Demo State Button (hidden during active unfinished Story or Online matches; kept outside scrolling nav so always visible at 1280x720) */}
        {activeScreen === 'BATTLEFIELD' && !isStoryMatchActive && !isOnlineMatchActive && (
          <button
            type="button"
            data-testid="topnav-reset-demo-btn"
            onClick={onResetDemo}
            className="flex items-center gap-1 px-2 2xl:px-2.5 py-1.5 rounded-lg text-[11px] xl:text-xs font-bold text-slate-400 hover:text-amber-300 bg-slate-900 hover:bg-slate-800 border border-amber-500/30 transition-colors shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            title={isDemoMatchId ? 'Reset battlefield demonstration to fresh state' : 'Reset current match to fresh state'}
          >
            <RefreshCw className="w-3 h-3 shrink-0" />
            <span className="hidden lg:inline 2xl:hidden">Reset</span>
            <span className="hidden 2xl:inline">{isDemoMatchId ? 'Reset Demo' : 'Reset Match'}</span>
          </button>
        )}

        {(accountSnapshot !== undefined || onOpenAuthModal !== undefined) && (
          <TopNavAccountBadge
            accountSnapshot={accountSnapshot}
            onOpenAuthModal={onOpenAuthModal}
            onSignOut={onSignOut}
          />
        )}
      </div>
    </header>
  );
};
