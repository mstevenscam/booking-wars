/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Interactive Guided Tutorial Overlay — Spoken Narration & Real Battlefield Host
 *
 * Hosts the genuine production <BattlefieldScreen /> (supporting both 2D Board
 * and WebGL 3D Arena) driven strictly by isolated React TutorialSandboxState,
 * paired with action-paced pre-recorded studio audio narration and full caption controls.
 *
 * Zero mutations to liveGameController, savedDeckService, storyProgressService,
 * archiveStorage, settingsService, localStorage, or IndexedDB.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  CheckCircle2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { settingsService, BookingWarsSettings } from '../../settingsService';
import { detectPrefersReducedMotion, getCombatTimingProfile } from '../../animation/combatTiming';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { ArenaPanel } from '../ui/ArenaPanel';
import { ArenaButton } from '../ui/ArenaButton';
import { ArenaStatusBadge } from '../ui/ArenaStatusBadge';
import {
  TUTORIAL_STEPS,
  TutorialSandboxState,
  applyTutorialAbilityDemo,
  applyTutorialAdvancePhase,
  applyTutorialDeployCard,
  applyTutorialInspectHandCard,
  applyTutorialQueueTick,
  applyTutorialReserveCard,
  applyTutorialSampleClash,
  buildTutorialVisualGameState,
  createInitialTutorialSandboxState,
  resolveActiveTutorialCue,
} from '../../tutorial/tutorialData';
import {
  NarrationSnapshot,
  TutorialNarrationController,
} from '../../tutorial/tutorialNarration';

export interface GuidedTutorialOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete?: () => void;
  initialStepIndex?: number;
}

export const GuidedTutorialOverlay: React.FC<GuidedTutorialOverlayProps> = ({
  isOpen,
  onClose,
  onComplete,
  initialStepIndex = 0,
}) => {
  const [stepIndex, setStepIndex] = useState<number>(() =>
    Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, initialStepIndex))
  );
  const [sandbox, setSandbox] = useState<TutorialSandboxState>(() => createInitialTutorialSandboxState());
  const [stepActionDone, setStepActionDone] = useState<Record<string, boolean>>({});
  const [narrationPhase, setNarrationPhase] = useState<'intro' | 'complete'>('intro');
  const [settings, setSettings] = useState<BookingWarsSettings>(() => settingsService.getSettings());
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => detectPrefersReducedMotion());

  const narrationRef = useRef<TutorialNarrationController | null>(null);
  if (!narrationRef.current) {
    narrationRef.current = new TutorialNarrationController();
  }
  const skipAutoPlayRef = useRef<boolean>(false);
  const skippedTutorialRef = useRef<boolean>(false);
  const completionNotifiedRef = useRef<boolean>(false);
  const [narrationSnap, setNarrationSnap] = useState<NarrationSnapshot>(() =>
    narrationRef.current!.getSnapshot()
  );

  useEffect(() => {
    const unsub = settingsService.subscribe(setSettings);
    return unsub;
  }, []);

  useEffect(() => {
    if (!narrationRef.current) return;
    return narrationRef.current.subscribe(setNarrationSnap);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    return undefined;
  }, []);

  // Reset sandbox cleanly whenever opened
  useEffect(() => {
    if (!isOpen) {
      skipAutoPlayRef.current = false;
      skippedTutorialRef.current = false;
      completionNotifiedRef.current = false;
      setNarrationPhase('intro');
      narrationRef.current?.stop();
      return;
    }
    skipAutoPlayRef.current = false;
    skippedTutorialRef.current = false;
    completionNotifiedRef.current = false;
    setStepIndex(Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, initialStepIndex)));
    setSandbox(createInitialTutorialSandboxState());
    setStepActionDone({});
    setNarrationPhase('intro');
  }, [isOpen, initialStepIndex]);

  // Play step intro automatically whenever the active step changes while open (unless Skip was clicked)
  useEffect(() => {
    if (!isOpen) return;
    const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
    const shouldAutoPlay = !skipAutoPlayRef.current;
    skipAutoPlayRef.current = false;
    setNarrationPhase('intro');
    narrationRef.current?.playClip(step.narrationIntroAudio, step.narrationIntro, {
      waitForActionAfter: step.requiresAction,
      autoplay: shouldAutoPlay,
    });
  }, [isOpen, stepIndex]);

  // Immediate speech cleanup on unmount
  useEffect(() => {
    return () => {
      narrationRef.current?.stop();
    };
  }, []);

  const handleCloseTutorial = () => {
    narrationRef.current?.stop();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseTutorial();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const timing = useMemo(
    () => getCombatTimingProfile(settings.combatSpeed, prefersReducedMotion),
    [settings.combatSpeed, prefersReducedMotion]
  );

  const currentStep = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === TUTORIAL_STEPS.length - 1;

  const visualState = useMemo(
    () => buildTutorialVisualGameState(sandbox, currentStep.id),
    [sandbox, currentStep.id]
  );

  if (!isOpen) {
    return null;
  }

  const completeStepAction = (stepId: string) => {
    const alreadyDone = Boolean(stepActionDone[stepId]);
    setStepActionDone((prev) => ({ ...prev, [stepId]: true }));
    if (!alreadyDone) {
      const targetStep = TUTORIAL_STEPS.find((s) => s.id === stepId);
      if (targetStep?.narrationComplete) {
        // Stop intro if still playing and deliver concise post-action confirmation clip
        setNarrationPhase('complete');
        narrationRef.current?.playClip(
          targetStep.narrationCompleteAudio,
          targetStep.narrationComplete,
          { waitForActionAfter: false }
        );
      }
    }
  };

  const markTutorialCompleted = () => {
    if (skippedTutorialRef.current || completionNotifiedRef.current) return;
    completionNotifiedRef.current = true;
    onComplete?.();
  };

  const handleRestart = () => {
    skipAutoPlayRef.current = false;
    skippedTutorialRef.current = false;
    completionNotifiedRef.current = false;
    setSandbox(createInitialTutorialSandboxState());
    setStepActionDone({});
    setNarrationPhase('intro');
    setStepIndex(0);
    const firstStep = TUTORIAL_STEPS[0];
    narrationRef.current?.playClip(firstStep.narrationIntroAudio, firstStep.narrationIntro, {
      waitForActionAfter: firstStep.requiresAction,
    });
  };

  const handleSkip = () => {
    skipAutoPlayRef.current = true;
    skippedTutorialRef.current = true;
    narrationRef.current?.stop();
    setStepIndex(TUTORIAL_STEPS.length - 1);
  };

  const handleBack = () => {
    if (stepIndex <= 0) return;
    setStepIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNext = () => {
    if (stepIndex >= TUTORIAL_STEPS.length - 1) return;
    const nextIndex = Math.min(TUTORIAL_STEPS.length - 1, stepIndex + 1);
    setStepIndex(nextIndex);
    if (nextIndex === TUTORIAL_STEPS.length - 1) {
      markTutorialCompleted();
    }
  };

  // Production BattlefieldScreen isolated sandbox callbacks
  const handleTutorialPlayCard = (cardId: string, targetSlot: number): boolean => {
    const card = sandbox.handCards.find((c) => c.id === cardId);
    if (!card) return false;

    if (card.id === 'tut-hand-runner') {
      setSandbox((prev) => applyTutorialDeployCard(prev, targetSlot));
      completeStepAction('playing-card');
      return true;
    }

    if (card.id === 'tut-hand-flightcase') {
      setSandbox((prev) => applyTutorialAbilityDemo(prev, 'on-damage'));
      completeStepAction('card-abilities');
      return true;
    }

    return false;
  };

  const handleTutorialQueueCard = (cardId: string): boolean => {
    if (sandbox.reservedJulian && sandbox.queueTickets.length >= 3) {
      return false;
    }
    const exists = sandbox.handCards.some((c) => c.id === cardId);
    if (!exists) return false;
    setSandbox((prev) => applyTutorialReserveCard(prev));
    completeStepAction('booking-queue');
    return true;
  };

  const handleTutorialExecuteAttack = (
    attackerSlot: number,
    targetSlot: number | 'SUPERVISOR'
  ): boolean => {
    if (targetSlot === 'SUPERVISOR' && sandbox.enemyGuard.isGuard && (sandbox.enemyGuard.health ?? 1) > 0) {
      return false;
    }
    if (attackerSlot === 1 && targetSlot === 1 && !sandbox.combatResolved) {
      setSandbox((prev) => applyTutorialSampleClash(prev));
      completeStepAction('combat');
      return true;
    }
    return false;
  };

  const handleTutorialAdvancePhase = () => {
    setSandbox((prev) => applyTutorialAdvancePhase(prev));
    if (currentStep.id === 'booking-queue') {
      setSandbox((prev) => applyTutorialQueueTick(prev));
      completeStepAction('booking-queue');
    } else if (currentStep.id === 'shift-and-health') {
      completeStepAction('shift-and-health');
    }
  };

  const narrationBadgeLabel = (() => {
    if (!narrationSnap.isSupported) return 'Voice unavailable — captions active';
    if (!narrationSnap.enabled) return 'Narration off';
    if (narrationSnap.muted) return 'Muted';
    if (narrationSnap.status === 'speaking') return 'Narrator speaking…';
    if (narrationSnap.status === 'paused') return 'Narration paused';
    if (narrationSnap.status === 'waiting_for_action') return 'Waiting for your action';
    return 'Ready';
  })();

  const isCurrentActionDone = Boolean(stepActionDone[currentStep.id]);
  const activeCue = resolveActiveTutorialCue(
    currentStep,
    narrationPhase,
    narrationSnap.status,
    narrationSnap.currentTime,
    isCurrentActionDone
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Booking Wars Guided Tutorial"
      data-testid="guided-tutorial-overlay"
      data-tutorial-cue={activeCue.target}
      data-combat-speed={timing.speed}
      style={{
        ['--bw-anim-scale' as string]: String(timing.scale),
      }}
      className="fixed inset-0 z-50 flex flex-col bg-[#05070c] text-slate-100 overflow-y-auto overflow-x-hidden"
    >
      {/* 1. Compact Top Tutorial & Narration Control Bar */}
      <header className="shrink-0 w-full border-b border-amber-500/30 bg-[#0a0e17] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <ArenaStatusBadge status="active" showDot>
            Practice Sandbox
          </ArenaStatusBadge>
          <span
            data-testid="tutorial-narration-status"
            className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-300"
          >
            {narrationBadgeLabel}
          </span>
        </div>

        {/* Narration Controls + Step Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="tutorial-narration-enabled"
            aria-pressed={narrationSnap.enabled}
            onClick={() => narrationRef.current?.setEnabled(!narrationSnap.enabled)}
            className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer ${
              narrationSnap.enabled
                ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
            title="Enable or disable spoken tutorial narration"
          >
            {narrationSnap.enabled ? (
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden md:inline">{narrationSnap.enabled ? 'Narration On' : 'Narration Off'}</span>
          </button>

          <button
            type="button"
            data-testid="tutorial-narration-play-pause"
            onClick={() => narrationRef.current?.togglePlayPause()}
            disabled={!narrationSnap.enabled || narrationSnap.muted || !narrationSnap.isSupported}
            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 border border-slate-700 text-[11px] font-mono font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
            title={narrationSnap.status === 'speaking' ? 'Pause narration' : 'Play / resume narration'}
          >
            {narrationSnap.status === 'speaking' ? (
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{narrationSnap.status === 'speaking' ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            data-testid="tutorial-narration-replay"
            onClick={() => narrationRef.current?.replay(currentStep.requiresAction && !isCurrentActionDone)}
            disabled={!narrationSnap.enabled || !narrationSnap.isSupported}
            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 border border-slate-700 text-[11px] font-mono font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
            title="Replay current instruction"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Replay Voice</span>
          </button>

          <button
            type="button"
            data-testid="tutorial-narration-mute"
            aria-pressed={narrationSnap.muted}
            onClick={() => narrationRef.current?.setMuted(!narrationSnap.muted)}
            className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer ${
              narrationSnap.muted
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                : 'bg-slate-900 border-slate-700 text-slate-200'
            }`}
            title={narrationSnap.muted ? 'Unmute voice' : 'Mute voice'}
          >
            {narrationSnap.muted ? (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden md:inline">{narrationSnap.muted ? 'Muted' : 'Audio'}</span>
          </button>

          <button
            type="button"
            data-testid="tutorial-narration-captions"
            aria-pressed={narrationSnap.captionsEnabled}
            onClick={() => narrationRef.current?.setCaptionsEnabled(!narrationSnap.captionsEnabled)}
            className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer ${
              narrationSnap.captionsEnabled
                ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
            title="Toggle narration captions"
          >
            <Captions className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Captions</span>
          </button>

          <span className="hidden lg:inline h-4 w-px bg-slate-800 mx-0.5" aria-hidden="true" />

          <ArenaButton
            variant="utility"
            size="sm"
            onClick={handleRestart}
            leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
            data-testid="tutorial-btn-restart"
          >
            Restart Tutorial
          </ArenaButton>

          {!isLastStep && (
            <ArenaButton
              variant="utility"
              size="sm"
              onClick={handleSkip}
              leftIcon={<SkipForward className="w-3.5 h-3.5" aria-hidden="true" />}
              data-testid="tutorial-btn-skip"
            >
              Skip Tutorial
            </ArenaButton>
          )}

          <ArenaButton
            variant="destructive"
            size="sm"
            onClick={handleCloseTutorial}
            leftIcon={<X className="w-3.5 h-3.5" aria-hidden="true" />}
            data-testid="tutorial-btn-exit"
          >
            Exit Tutorial
          </ArenaButton>
        </div>
      </header>

      {/* 2. Compact Docked Instruction & Caption Bar (Never obscures hand, queue, or battlefield) */}
      <section
        data-testid="tutorial-guide-card"
        className="shrink-0 w-full border-b border-amber-500/25 bg-[#0e131e] px-3 sm:px-5 py-2.5"
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                data-testid="tutorial-step-title"
                className="bw-font-display text-sm sm:text-base font-bold text-amber-200"
              >
                {currentStep.title}
              </h2>
              {activeCue.target !== 'none' && activeCue.label && (
                <span
                  data-testid="tutorial-active-highlight-pill"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-[10px] font-mono font-bold text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.35)]"
                >
                  <Sparkles className="w-3 h-3 text-amber-300" aria-hidden="true" />
                  Spotlight: {activeCue.label}
                </span>
              )}
              {isCurrentActionDone && (
                <span
                  data-testid="tutorial-step-action-done"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-mono font-bold text-emerald-200"
                >
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  Step Complete
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span
                data-testid="tutorial-action-hint"
                className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-100 font-medium"
              >
                {currentStep.actionHint}
              </span>

              {narrationSnap.captionsEnabled && (narrationSnap.currentText || currentStep.narrationIntro) && (
                <span
                  data-testid="tutorial-caption-bar"
                  className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 italic"
                >
                  Narrator: &ldquo;{narrationSnap.currentText || currentStep.narrationIntro}&rdquo;
                </span>
              )}
            </div>
          </div>

          {/* Step Quick-Practice Buttons + Back / Next Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {currentStep.id === 'understanding-cards' && (
              <ArenaButton
                variant="utility"
                size="sm"
                data-testid="tutorial-action-inspect"
                onClick={() => {
                  setSandbox((prev) => applyTutorialInspectHandCard(prev, 'tut-hand-runner'));
                  completeStepAction('understanding-cards');
                }}
              >
                Inspect Cage Barcode Runner
              </ArenaButton>
            )}

            {currentStep.id === 'playing-card' && (
              <div data-tutorial-target="practice-action" className="rounded-xl">
                <ArenaButton
                  variant="utility"
                  size="sm"
                  disabled={sandbox.deployedFromHand}
                  data-testid="tutorial-action-deploy"
                  onClick={() => {
                    setSandbox((prev) => applyTutorialDeployCard(prev, 0));
                    completeStepAction('playing-card');
                  }}
                >
                  {sandbox.deployedFromHand ? 'Deployed to Bay 1' : 'Practice Deploy (2 Shift)'}
                </ArenaButton>
              </div>
            )}

            {currentStep.id === 'booking-queue' && (
              <>
                <ArenaButton
                  variant="utility"
                  size="sm"
                  disabled={sandbox.reservedJulian}
                  data-testid="tutorial-action-reserve"
                  onClick={() => {
                    setSandbox((prev) => applyTutorialReserveCard(prev));
                    completeStepAction('booking-queue');
                  }}
                >
                  {sandbox.reservedJulian ? 'Julian Reserved' : 'Reserve Prof Julian Vance (-1 Shift)'}
                </ArenaButton>
                <ArenaButton
                  variant="utility"
                  size="sm"
                  disabled={sandbox.queueTickets.length === 0}
                  data-testid="tutorial-action-tick-queue"
                  onClick={() => {
                    setSandbox((prev) => applyTutorialQueueTick(prev));
                    completeStepAction('booking-queue');
                  }}
                >
                  Tick Shift Start (-1 Turn)
                </ArenaButton>
              </>
            )}

            {currentStep.id === 'combat' && (
              <ArenaButton
                variant="utility"
                size="sm"
                disabled={sandbox.combatResolved}
                data-testid="tutorial-action-clash"
                onClick={() => {
                  setSandbox((prev) => applyTutorialSampleClash(prev));
                  completeStepAction('combat');
                }}
              >
                {sandbox.combatResolved ? 'Sample Clash Complete' : 'Sample Attack vs Guard'}
              </ArenaButton>
            )}

            {currentStep.id === 'card-abilities' && (
              <div
                data-tutorial-target="ability-triggers"
                className="flex flex-wrap items-center gap-1.5 rounded-xl"
              >
                {(['on-deploy', 'on-damage', 'on-clock-out'] as const).map((demoId) => (
                  <button
                    key={demoId}
                    type="button"
                    data-testid={`tutorial-action-ability-${demoId}`}
                    onClick={() => {
                      setSandbox((prev) => applyTutorialAbilityDemo(prev, demoId));
                      completeStepAction('card-abilities');
                    }}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer ${
                      sandbox.selectedAbilityDemoId === demoId
                        ? 'bg-emerald-950/70 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>
                      {demoId === 'on-deploy'
                        ? 'On Deploy'
                        : demoId === 'on-damage'
                          ? 'On Damage Taken'
                          : 'On Clock-Out'}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {currentStep.id === 'shift-and-health' && (
              <ArenaButton
                variant="utility"
                size="sm"
                data-testid="tutorial-action-next-phase"
                onClick={() => {
                  setSandbox((prev) => applyTutorialAdvancePhase(prev));
                  completeStepAction('shift-and-health');
                }}
              >
                Advance Sample Phase
              </ArenaButton>
            )}

            <ArenaButton
              variant="secondary"
              size="sm"
              onClick={handleBack}
              disabled={isFirstStep}
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
              data-testid="tutorial-btn-back"
            >
              Back
            </ArenaButton>

            {!isLastStep ? (
              <ArenaButton
                variant="primary"
                size="sm"
                onClick={handleNext}
                rightIcon={<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
                data-testid="tutorial-btn-next"
              >
                {stepIndex === TUTORIAL_STEPS.length - 2 ? 'Finish Tutorial' : 'Next'}
              </ArenaButton>
            ) : (
              <ArenaButton
                variant="primary"
                size="sm"
                onClick={() => {
                  markTutorialCompleted();
                  handleCloseTutorial();
                }}
                rightIcon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                data-testid="tutorial-btn-finish"
              >
                Return to Game
              </ArenaButton>
            )}
          </div>
        </div>
      </section>

      {/* 3. Actual Production Battlefield Renderer (2D Board + 3D Arena toggle) */}
      <div
        data-testid="tutorial-practice-arena"
        data-tutorial-focus={currentStep.focusArea}
        className="flex-1 min-h-0 relative flex flex-col overflow-hidden"
      >
        <BattlefieldScreen
          state={visualState}
          initialViewMode="2D"
          onAdvancePhase={handleTutorialAdvancePhase}
          onPlayCard={handleTutorialPlayCard}
          onExecuteAttack={handleTutorialExecuteAttack}
          onExpediteTicket={() => {
            setSandbox((prev) => applyTutorialQueueTick(prev));
            completeStepAction('booking-queue');
          }}
          onResetDemo={handleRestart}
          onQueueCard={handleTutorialQueueCard}
          onObserveHandSelect={(card) => {
            setSandbox((prev) => applyTutorialInspectHandCard(prev, card.id));
            if (currentStep.id === 'understanding-cards') {
              completeStepAction('understanding-cards');
            }
          }}
          onObserveCardInspect={(card) => {
            setSandbox((prev) => applyTutorialInspectHandCard(prev, card.id));
            if (currentStep.id === 'understanding-cards') {
              completeStepAction('understanding-cards');
            } else if (currentStep.id === 'card-abilities' && card.abilityName) {
              setSandbox((prev) =>
                applyTutorialAbilityDemo(
                  prev,
                  card.templateId === 'bw-s1-009'
                    ? 'on-clock-out'
                    : card.templateId === 'bw-s1-015'
                      ? 'on-damage'
                      : 'on-deploy'
                )
              );
              completeStepAction('card-abilities');
            }
          }}
        />

        {/* Step 8 Completion Card Overlaid Cleanly Over Production Battlefield */}
        {isLastStep && (
          <div
            data-testid="tutorial-completion-screen"
            className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          >
            <ArenaPanel
              variant="timber"
              padding="lg"
              className="max-w-lg w-full border-amber-400/70 shadow-2xl text-center space-y-4"
            >
              <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/20 border-2 border-amber-400/70 flex items-center justify-center">
                <Trophy className="w-7 h-7 text-amber-300" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-widest text-emerald-300 font-bold">
                  Onboarding Complete
                </div>
                <h3 className="bw-font-display text-2xl sm:text-3xl font-black text-amber-100">
                  You&apos;re Ready to Play!
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Open Play for a Skirmish match, Story Mode for campaign encounters, or replay this tutorial anytime from How to Play.
                </p>
              </div>
              {currentStep.bullets && (
                <ul className="text-left text-xs text-slate-200 space-y-1.5 bg-slate-950/60 rounded-xl p-3 border border-amber-500/25 list-disc list-inside">
                  {currentStep.bullets.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <ArenaButton
                  variant="secondary"
                  size="md"
                  onClick={handleRestart}
                  leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
                  data-testid="tutorial-completion-restart"
                >
                  Restart Tutorial
                </ArenaButton>
                <ArenaButton
                  variant="primary"
                  size="md"
                  onClick={() => {
                    markTutorialCompleted();
                    handleCloseTutorial();
                  }}
                  rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  data-testid="tutorial-completion-close"
                >
                  Return to Game
                </ArenaButton>
              </div>
            </ArenaPanel>
          </div>
        )}
      </div>
    </div>
  );
};
