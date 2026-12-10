/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2B — Settings & Preferences (Grand Booking Arena Visual Integration)
 *
 * Uses DS-1 (ArenaPanel, ArenaButton, ArenaStatusBadge) and DS-2A
 * (ArenaPageShell, ArenaToggle, ArenaFilterGroup, ArenaToast) primitives
 * while preserving every existing setting, default, callback, and
 * settingsService persistence behavior.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Tv,
  ShieldCheck,
  RotateCcw,
  Sliders,
  FileText,
  Undo2,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { settingsService, BookingWarsSettings } from '../settingsService';
import { COMBAT_SPEED_META, getCombatSpeedMeta } from '../animation/combatTiming';
import { audioManager } from '../audio/audioManager';
import {
  CardBackLoreUndoSnapshot,
  applyCardBackLoreUpdates,
  loadCardBackLoreUndoSnapshot,
  undoCardBackLoreUpdates,
} from '../archive/cardBackLorePatch';
import { ArenaPageShell } from '../components/ui/ArenaPageShell';
import { ArenaPanel } from '../components/ui/ArenaPanel';
import { ArenaToggle } from '../components/ui/ArenaToggle';
import { ArenaFilterGroup } from '../components/ui/ArenaFilterGroup';
import { ArenaButton } from '../components/ui/ArenaButton';
import { ArenaStatusBadge } from '../components/ui/ArenaStatusBadge';
import { ArenaToast } from '../components/ui/ArenaToast';

interface SettingsScreenProps {
  onResetDemo: () => void;
  onLoadDemoBattlefield?: () => void;
  onReplayOpeningTitle?: () => void;
  initialAdvancedOpen?: boolean;
}

const COMBAT_SPEED_OPTIONS = COMBAT_SPEED_META.map((item) => ({
  value: item.value,
  label: item.label,
}));

const FOIL_SHIMMER_OPTIONS = [
  { value: 'subtle', label: 'Subtle' },
  { value: 'vibrant', label: 'Vibrant' },
  { value: 'off', label: 'Off' },
] as const;

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onResetDemo,
  onLoadDemoBattlefield,
  onReplayOpeningTitle,
  initialAdvancedOpen = false,
}) => {
  const [settings, setSettings] = useState<BookingWarsSettings>(settingsService.getSettings());
  const [isAdvancedOpen, setIsAdvancedOpen] = useState<boolean>(initialAdvancedOpen);
  const [showSavedFeedback, setShowSavedFeedback] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(() => audioManager.isAutoplayBlocked());
  const [loreUndoSnapshot, setLoreUndoSnapshot] = useState<CardBackLoreUndoSnapshot | null>(() =>
    loadCardBackLoreUndoSnapshot()
  );
  const [loreBusy, setLoreBusy] = useState(false);
  const [loreStatusMsg, setLoreStatusMsg] = useState<string | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubSettings = settingsService.subscribe((newSettings) => {
      setSettings(newSettings);
    });
    const unsubAudio = audioManager.subscribe(() => {
      setAutoplayBlocked(audioManager.isAutoplayBlocked());
    });
    return () => {
      unsubSettings();
      unsubAudio();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const triggerSavedFeedback = (durationMs = 2000) => {
    if (feedbackTimerRef.current !== null) {
      clearTimeout(feedbackTimerRef.current);
    }
    setShowSavedFeedback(true);
    feedbackTimerRef.current = setTimeout(() => {
      setShowSavedFeedback(false);
      feedbackTimerRef.current = null;
    }, durationMs);
  };

  const updateSetting = <K extends keyof BookingWarsSettings>(
    key: K,
    value: BookingWarsSettings[K]
  ) => {
    settingsService.updateSettings({ [key]: value });
    triggerSavedFeedback(2000);
  };

  const handleApplyCardBackLore = async () => {
    if (loreBusy) return;
    setLoreBusy(true);
    try {
      const res = await applyCardBackLoreUpdates();
      setLoreUndoSnapshot(res.snapshot);
      if (res.updatedCount > 0) {
        setLoreStatusMsg(
          `Updated Booking Centre Archive Lore on ${res.updatedCount} cards. You can revert anytime with Undo Lore Changes.`
        );
      } else {
        setLoreStatusMsg('No matching imported cards found in local storage.');
      }
      triggerSavedFeedback(2400);
    } catch (err) {
      setLoreStatusMsg(
        `Failed to apply card-back lore: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setLoreBusy(false);
    }
  };

  const handleUndoCardBackLore = async () => {
    if (loreBusy) return;
    setLoreBusy(true);
    try {
      const res = await undoCardBackLoreUpdates();
      setLoreUndoSnapshot(loadCardBackLoreUndoSnapshot());
      if (res.hadSnapshot) {
        setLoreStatusMsg(`Restored original Archive Lore on ${res.restoredCount} cards.`);
        triggerSavedFeedback(2400);
      } else {
        setLoreStatusMsg('No saved lore changes to undo.');
      }
    } catch (err) {
      setLoreStatusMsg(
        `Failed to undo card-back lore: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setLoreBusy(false);
    }
  };

  const sfxEnabled = settings.sfxEnabled;
  const ambientAudio = settings.ambientAudio;
  const masterMuted = settings.masterMuted;
  const musicVolume = settings.musicVolume;
  const sfxVolume = settings.sfxVolume;
  const screenShake = settings.screenShake;
  const combatSpeed = settings.combatSpeed;
  const handoffCurtain = settings.handoffCurtain;
  const foilShimmer = settings.foilShimmer;
  const isPersistent = settingsService.isStoragePersistent();
  const activeSpeedMeta = getCombatSpeedMeta(combatSpeed);

  const handleSave = () => {
    triggerSavedFeedback(2500);
  };

  return (
    <ArenaPageShell
      eyebrow="Grand Booking Arena"
      title="Booking Centre Settings"
      subtitle="Configure visual aesthetics, tactical pacing, and pass-and-play curtain controls."
      maxWidth="md"
      density="comfortable"
      className="relative min-h-[calc(100vh-53px)] pb-12"
      headerActions={
        <ArenaStatusBadge status={isPersistent ? 'active' : 'neutral'} showDot>
          {isPersistent ? 'Client Storage Active' : 'Session Memory'}
        </ArenaStatusBadge>
      }
    >
      {/* Toast Save Alert (anchored bottom-right so it never overlaps the Settings header) */}
      {showSavedFeedback && (
        <div className="fixed bottom-5 right-5 z-50 px-4 max-w-md pointer-events-none flex justify-end">
          <ArenaToast
            variant="success"
            title="Preferences saved to client storage!"
            onDismiss={() => setShowSavedFeedback(false)}
            className="pointer-events-auto"
          />
        </div>
      )}

      <div className="space-y-5">
        {/* SECTION 1: Audio & Atmosphere */}
        <ArenaPanel
          variant="iron"
          padding="lg"
          title={
            <span className="inline-flex items-center gap-2">
              <Volume2
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--bw-brass-bright)' }}
                aria-hidden="true"
              />
              <span>Audio &amp; Atmosphere</span>
            </span>
          }
          description="Control tactile sound effects and sub-basement Booking Centre ambience."
        >
          <div className="space-y-4">
            <ArenaToggle
              id="setting-sfx-enabled"
              checked={sfxEnabled}
              onChange={(next) => updateSetting('sfxEnabled', next)}
              label="Tactile Sound Effects"
              description="Card deployments, Booking Queue conveyor ticks, and combat impact noises."
            />

            <div
              className="pt-4 border-t"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <ArenaToggle
                id="setting-ambient-audio"
                checked={ambientAudio}
                onChange={(next) => updateSetting('ambientAudio', next)}
                label="Sub-Basement Ambient Hum"
                description="Fluorescent light ballast buzz and distant rolling flight-case rumble."
              />
            </div>

            <div
              className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div className="min-w-0">
                <label
                  htmlFor="setting-master-mute"
                  className="text-sm font-semibold leading-snug block"
                  style={{ color: 'var(--bw-text-primary)' }}
                >
                  Master Audio Output
                </label>
                <p
                  className="text-xs mt-0.5 leading-relaxed"
                  style={{ color: 'var(--bw-text-secondary)' }}
                >
                  Silence both background music tracks and sound effects cleanly.
                </p>
              </div>
              <ArenaButton
                id="setting-master-mute"
                data-testid="setting-master-mute"
                variant={masterMuted ? 'secondary' : 'primary'}
                size="sm"
                aria-pressed={masterMuted}
                onClick={() => updateSetting('masterMuted', !masterMuted)}
                leftIcon={
                  masterMuted ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )
                }
                className="shrink-0"
              >
                {masterMuted ? 'Muted (Click to Unmute)' : 'Audio Active (Mute All)'}
              </ArenaButton>
            </div>

            <div
              className="pt-4 border-t space-y-3"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label
                  htmlFor="setting-music-volume"
                  className="text-sm font-semibold leading-snug"
                  style={{ color: 'var(--bw-text-primary)' }}
                >
                  Background Music Volume ({Math.round(musicVolume * 100)}%)
                </label>
                <input
                  id="setting-music-volume"
                  data-testid="setting-music-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={masterMuted}
                  aria-label="Background Music Volume"
                  value={Math.round(musicVolume * 100)}
                  onChange={(e) => updateSetting('musicVolume', Number(e.target.value) / 100)}
                  className="w-full sm:w-48 accent-amber-400 cursor-pointer disabled:opacity-45"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label
                  htmlFor="setting-sfx-volume"
                  className="text-sm font-semibold leading-snug"
                  style={{ color: 'var(--bw-text-primary)' }}
                >
                  Sound Effects Volume ({Math.round(sfxVolume * 100)}%)
                </label>
                <input
                  id="setting-sfx-volume"
                  data-testid="setting-sfx-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={masterMuted || !sfxEnabled}
                  aria-label="Sound Effects Volume"
                  value={Math.round(sfxVolume * 100)}
                  onChange={(e) => updateSetting('sfxVolume', Number(e.target.value) / 100)}
                  className="w-full sm:w-48 accent-amber-400 cursor-pointer disabled:opacity-45"
                />
              </div>

              {autoplayBlocked && !masterMuted && (
                <p
                  data-testid="audio-autoplay-notice"
                  className="text-xs px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-950/30"
                  style={{ color: 'var(--bw-text-secondary)' }}
                >
                  Browser audio playback is paused until your next click or key press.
                </p>
              )}
            </div>
          </div>
        </ArenaPanel>

        {/* SECTION 2: Visual Pacing & Tactile Feedback */}
        <ArenaPanel
          variant="iron"
          padding="lg"
          title={
            <span className="inline-flex items-center gap-2">
              <Tv
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--bw-brass-bright)' }}
                aria-hidden="true"
              />
              <span>Visual Pacing &amp; Tactile Feedback</span>
            </span>
          }
          description="Tune combat animation cadence, impact motion, and metallic card foil intensity."
        >
          <div className="space-y-4">
            <ArenaToggle
              id="setting-screen-shake"
              checked={screenShake}
              onChange={(next) => updateSetting('screenShake', next)}
              label="Impact Screen Shake"
              description="Dynamic haptic vibration on lethal strikes and Catastrophe incidents."
            />

            <div
              className="pt-4 border-t flex flex-col gap-3"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div
                    className="text-sm font-semibold leading-snug"
                    style={{ color: 'var(--bw-text-primary)' }}
                  >
                    Tactical Combat Resolution Speed
                  </div>
                  <p
                    className="text-xs mt-0.5 leading-relaxed"
                    style={{ color: 'var(--bw-text-secondary)' }}
                  >
                    Controls 2D and 3D animation pacing for attacks, abilities, equipment, and queue actions.
                  </p>
                </div>
                <ArenaFilterGroup
                  ariaLabel="Tactical Combat Resolution Speed"
                  value={combatSpeed}
                  onChange={(speed) => updateSetting('combatSpeed', speed)}
                  options={COMBAT_SPEED_OPTIONS}
                  className="shrink-0"
                />
              </div>
              <p
                data-testid="combat-speed-summary"
                className="text-xs font-mono px-3 py-1.5 rounded-lg border border-amber-500/25 bg-slate-950/50"
                style={{ color: 'var(--bw-text-secondary)' }}
              >
                <span className="font-semibold text-amber-200">
                  Active pacing: {activeSpeedMeta.label} ({activeSpeedMeta.multiplierLabel})
                </span>{' '}
                — {activeSpeedMeta.description}
              </p>
            </div>

            <div
              className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div className="min-w-0">
                <div
                  className="text-sm font-semibold leading-snug"
                  style={{ color: 'var(--bw-text-primary)' }}
                >
                  Card Holographic Foil Rendering
                </div>
                <p
                  className="text-xs mt-0.5 leading-relaxed"
                  style={{ color: 'var(--bw-text-secondary)' }}
                >
                  Tactile metallic sheen intensity on Supervisor and Unique cards.
                </p>
              </div>
              <ArenaFilterGroup
                ariaLabel="Card Holographic Foil Rendering"
                value={foilShimmer}
                onChange={(mode) => updateSetting('foilShimmer', mode)}
                options={FOIL_SHIMMER_OPTIONS}
                className="shrink-0"
              />
            </div>

            {onReplayOpeningTitle && (
              <div
                className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ borderColor: 'var(--bw-divider-subtle)' }}
              >
                <div className="min-w-0">
                  <div
                    className="text-sm font-semibold leading-snug"
                    style={{ color: 'var(--bw-text-primary)' }}
                  >
                    Opening Title Sequence
                  </div>
                  <p
                    className="text-xs mt-0.5 leading-relaxed"
                    style={{ color: 'var(--bw-text-secondary)' }}
                  >
                    Replay the BOOKING WARS animated title reveal before entering the Main Menu.
                  </p>
                </div>
                <ArenaButton
                  variant="secondary"
                  size="sm"
                  data-testid="settings-replay-opening-btn"
                  leftIcon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                  onClick={onReplayOpeningTitle}
                  className="shrink-0"
                >
                  Replay Opening Title
                </ArenaButton>
              </div>
            )}
          </div>
        </ArenaPanel>

        {/* SECTION 3: Pass-and-Play / Tablet Mode */}
        <ArenaPanel
          variant="iron"
          padding="lg"
          title={
            <span className="inline-flex items-center gap-2">
              <ShieldCheck
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--bw-cobalt-bright)' }}
                aria-hidden="true"
              />
              <span>Pass-and-Play / Tablet Mode</span>
            </span>
          }
          description="Privacy controls for shared-device and hotseat tabletop play."
        >
          <ArenaToggle
            id="setting-handoff-curtain"
            checked={handoffCurtain}
            onChange={(next) => updateSetting('handoffCurtain', next)}
            label="Turn Handoff Privacy Curtain"
            description="Saves privacy-curtain preference for upcoming local hotseat pass-and-play matches (not used in single-player vs AI)."
          />
        </ArenaPanel>

        {/* SECTION 4: Advanced / Development (collapsed behind dropdown by default) */}
        <ArenaPanel variant="iron" padding="lg">
          <button
            type="button"
            id="settings-advanced-toggle"
            data-testid="settings-advanced-toggle"
            aria-expanded={isAdvancedOpen}
            aria-controls="settings-advanced-panel"
            onClick={() => setIsAdvancedOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 bw-font-display text-sm sm:text-base font-bold tracking-[0.06em] uppercase" style={{ color: 'var(--bw-text-primary)' }}>
                <Sliders
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--bw-text-muted)' }}
                  aria-hidden="true"
                />
                <span>Advanced / Development</span>
              </div>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--bw-text-secondary)' }}>
                Diagnostic scenarios and demonstration battlefield controls.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 px-2.5 py-1 rounded-md border border-slate-700/80 bg-slate-900/70 text-slate-300">
              <span>{isAdvancedOpen ? 'Hide' : 'Show'}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${isAdvancedOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </span>
          </button>

          <div
            id="settings-advanced-panel"
            data-testid="settings-advanced-panel"
            hidden={!isAdvancedOpen}
            className={isAdvancedOpen ? 'pt-4 mt-4 border-t space-y-4' : 'hidden'}
            style={{ borderColor: 'var(--bw-divider-subtle)' }}
          >
            {onLoadDemoBattlefield && (
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b"
                style={{ borderColor: 'var(--bw-divider-subtle)' }}
              >
                <div className="min-w-0">
                  <h3
                    className="text-sm font-semibold leading-snug"
                    style={{ color: 'var(--bw-text-primary)' }}
                  >
                    Demonstration Battlefield (Demo Mode)
                  </h3>
                  <p
                    className="text-xs mt-0.5 leading-relaxed"
                    style={{ color: 'var(--bw-text-secondary)' }}
                  >
                    Loads the preconfigured Turn 4 demonstration battlefield scenario for testing and diagnostics.
                  </p>
                </div>
                <ArenaButton
                  variant="utility"
                  size="sm"
                  onClick={onLoadDemoBattlefield}
                  data-testid="settings-load-demo-battlefield"
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                  className="shrink-0"
                >
                  Load Demonstration Battlefield
                </ArenaButton>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <h3
                  className="text-sm font-semibold leading-snug"
                  style={{ color: 'var(--bw-text-primary)' }}
                >
                  Reset Match Demonstration
                </h3>
                <p
                  className="text-xs mt-0.5 leading-relaxed"
                  style={{ color: 'var(--bw-text-secondary)' }}
                >
                  Restores all battlefield slots, hands, Shift points, and Booking Queue to the initial demo state.
                </p>
              </div>
              <ArenaButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  onResetDemo();
                  handleSave();
                }}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                className="shrink-0"
              >
                Restore Fresh Demo State
              </ArenaButton>
            </div>

            <div
              className="pt-4 border-t space-y-2.5"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3
                    className="text-sm font-semibold leading-snug"
                    style={{ color: 'var(--bw-text-primary)' }}
                  >
                    Archive Card-Back Lore Sync
                  </h3>
                  <p
                    className="text-xs mt-0.5 leading-relaxed"
                    style={{ color: 'var(--bw-text-secondary)' }}
                  >
                    Populates the Booking Centre Archive Lore on 45 imported cards from their scanned card backs. Only updates lore text—stats, abilities, scans, and saved decks are untouched—and all changes can be undone in one click.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <ArenaButton
                    variant="utility"
                    size="sm"
                    disabled={loreBusy}
                    onClick={handleApplyCardBackLore}
                    data-testid="settings-apply-card-back-lore"
                    leftIcon={<FileText className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    {loreBusy ? 'Working…' : 'Apply Card-Back Lore'}
                  </ArenaButton>
                  {loreUndoSnapshot && (
                    <ArenaButton
                      variant="secondary"
                      size="sm"
                      disabled={loreBusy}
                      onClick={handleUndoCardBackLore}
                      data-testid="settings-undo-card-back-lore"
                      leftIcon={<Undo2 className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Undo Lore Changes ({loreUndoSnapshot.entries.length})
                    </ArenaButton>
                  )}
                </div>
              </div>
              {loreStatusMsg && (
                <p
                  data-testid="settings-card-back-lore-status"
                  className="text-xs font-mono px-3 py-1.5 rounded-lg border border-amber-500/25 bg-slate-950/50 text-amber-200"
                >
                  {loreStatusMsg}
                </p>
              )}
            </div>
          </div>
        </ArenaPanel>

        {/* Footer info */}
        <footer
          className="text-center text-xs pt-2 leading-relaxed"
          style={{ color: 'var(--bw-text-muted)' }}
        >
          BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
          <br />
          Engine: Phase 2C-A Deterministic Ruleset · Local Browser Persistence
        </footer>
      </div>
    </ArenaPageShell>
  );
};
