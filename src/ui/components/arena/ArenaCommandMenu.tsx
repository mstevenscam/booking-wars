/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase M4 — Left-Side Arena Command Menu Component
 *
 * Clean, uncluttered command station built strictly on DS-1 primitives
 * (ArenaPanel, ArenaButton). Demo Mode has been relocated to Settings (M4-A)
 * and the Single-Player CCG status panel has been removed (M4-E).
 */

import React from 'react';
import {
  Swords,
  Play,
  Layers,
  BookOpen,
  HelpCircle,
  Settings,
  BookMarked,
} from 'lucide-react';
import { ArenaButton } from '../ui/ArenaButton';
import { ArenaPanel } from '../ui/ArenaPanel';

export interface ArenaCommandMenuProps {
  /** Dominant PLAY action (opens New Game configuration). */
  onPlay: () => void;
  onOpenDeckBuilder: () => void;
  onOpenCollection: () => void;
  onOpenHowToPlay: () => void;
  onOpenSettings: () => void;
  /** Opens the Story Mode campaign screen. */
  onOpenStoryMode?: () => void;
  /** Contextual active-match resume callback (rendered ONLY when isMatchActive is true). */
  onResumeMatch?: () => void;
  /** Optional quick-start callback when no match is active. */
  onQuickStartMatch?: () => void;
  /** Controlled active-match state from parent (never hardcoded active). */
  isMatchActive?: boolean;
  /** Whether the player has completed the How to Play guided tutorial. */
  hasCompletedHowToPlay?: boolean;
  /** Optional transparent logo URL rendered directly above the menu stack as one unified centred composition. */
  logoUrl?: string;
  className?: string;
}

export const ArenaCommandMenu: React.FC<ArenaCommandMenuProps> = ({
  onPlay,
  onOpenDeckBuilder,
  onOpenCollection,
  onOpenHowToPlay,
  onOpenSettings,
  onOpenStoryMode,
  onResumeMatch,
  onQuickStartMatch,
  isMatchActive = false,
  hasCompletedHowToPlay = false,
  logoUrl,
  className = '',
}) => {
  const showResume = Boolean(isMatchActive && onResumeMatch);
  const showQuickStart = Boolean(!isMatchActive && onQuickStartMatch);
  const showFirstLaunchHowToPlay = !hasCompletedHowToPlay;

  return (
    <aside
      aria-label="Booking Wars Command Menu"
      data-testid="arena-centered-composition"
      className={[
        'w-full max-w-[540px] flex flex-col items-center justify-center gap-3 xl:gap-4',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Unified Centred Transparent BOOKING WARS Logo (above menu controls & lighting) */}
      {logoUrl && (
        <div
          data-testid="arena-central-logo-layer"
          className="w-full flex items-center justify-center pointer-events-none select-none"
        >
          <img
            src={logoUrl}
            alt="Booking Centre Wars — The Battle for the Booking Centre"
            decoding="async"
            draggable={false}
            data-testid="arena-central-logo-img"
            className="w-[330px] sm:w-[375px] lg:w-[410px] xl:w-[470px] 2xl:w-[540px] max-w-[85vw] h-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.82)]"
          />
        </div>
      )}

      <ArenaPanel
        variant="glass"
        padding="md"
        className="w-full max-w-[310px] xl:max-w-[340px]"
      >
        <div
          data-testid="arena-command-menu-stack"
          className="flex flex-col gap-2"
        >
          {/* First-Launch Guidance: HOW TO PLAY positioned directly above PLAY with prominent bronze/gold glow */}
          {showFirstLaunchHowToPlay && (
            <ArenaButton
              variant="secondary"
              size="lg"
              fullWidth
              onClick={onOpenHowToPlay}
              leftIcon={<HelpCircle className="w-4 h-4 text-amber-200" aria-hidden="true" />}
              data-testid="arena-cmd-how-to-play"
              data-first-launch-glow="true"
              className="bw-howtoplay-firstlaunch-glow"
            >
              HOW TO PLAY
            </ArenaButton>
          )}

          {/* Dominant Primary Action: PLAY */}
          <ArenaButton
            variant="primary"
            size="lg"
            fullWidth
            onClick={onPlay}
            leftIcon={<Swords className="w-4 h-4" aria-hidden="true" />}
            title="Deploy Active Roster to Battlefield"
            aria-label="PLAY — Start a New Game"
            data-testid="arena-cmd-play"
          >
            PLAY
          </ArenaButton>

          {/* Contextual Resume / Quick Start Utility Controls */}
          {showResume && (
            <ArenaButton
              variant="utility"
              size="sm"
              fullWidth
              selected
              onClick={onResumeMatch}
              leftIcon={<Play className="w-3.5 h-3.5" aria-hidden="true" />}
              data-testid="arena-cmd-resume"
            >
              Resume Battlefield Shift
            </ArenaButton>
          )}

          {showQuickStart && (
            <ArenaButton
              variant="utility"
              size="sm"
              fullWidth
              onClick={onQuickStartMatch}
              leftIcon={<Play className="w-3.5 h-3.5" aria-hidden="true" />}
              data-testid="arena-cmd-quickstart"
            >
              Start Match with Active Roster
            </ArenaButton>
          )}

          {/* Story Mode — narrative campaign entry */}
          {onOpenStoryMode && (
            <ArenaButton
              variant="secondary"
              size="md"
              fullWidth
              onClick={onOpenStoryMode}
              leftIcon={<BookMarked className="w-4 h-4" aria-hidden="true" />}
              data-testid="arena-cmd-story-mode"
            >
              STORY MODE
            </ArenaButton>
          )}

          <div
            className="border-t"
            style={{ borderColor: 'var(--bw-divider-subtle)' }}
            aria-hidden="true"
          />

          {/* Secondary Navigation Stack (Exact Required Order) */}
          <nav aria-label="Main menu navigation" className="flex flex-col gap-2">
            <ArenaButton
              variant="secondary"
              size="md"
              fullWidth
              onClick={onOpenDeckBuilder}
              leftIcon={<Layers className="w-4 h-4" aria-hidden="true" />}
              data-testid="arena-cmd-deck-builder"
            >
              DECK BUILDER
            </ArenaButton>

            <ArenaButton
              variant="secondary"
              size="md"
              fullWidth
              onClick={onOpenCollection}
              leftIcon={<BookOpen className="w-4 h-4" aria-hidden="true" />}
              data-testid="arena-cmd-collection"
            >
              COLLECTION
            </ArenaButton>

            {!showFirstLaunchHowToPlay && (
              <ArenaButton
                variant="secondary"
                size="md"
                fullWidth
                onClick={onOpenHowToPlay}
                leftIcon={<HelpCircle className="w-4 h-4" aria-hidden="true" />}
                data-testid="arena-cmd-how-to-play"
                data-first-launch-glow="false"
              >
                HOW TO PLAY
              </ArenaButton>
            )}

            <ArenaButton
              variant="secondary"
              size="md"
              fullWidth
              onClick={onOpenSettings}
              leftIcon={<Settings className="w-4 h-4" aria-hidden="true" />}
              data-testid="arena-cmd-settings"
            >
              SETTINGS
            </ArenaButton>
          </nav>
        </div>
      </ArenaPanel>
    </aside>
  );
};
