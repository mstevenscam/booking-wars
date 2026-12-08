/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Cinematic First-Launch Opening Title Sequence
 *
 * Logo reveal only — uses strictly CSS transitions/keyframes, precision SVG
 * antique-brass framing, subtle bronze dust particles, and the authoritative
 * BOOKING WARS logo asset (/assets/menu/layers/booking_wars_logo.png).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ARENA_LOGO_URL } from './BookingArenaBackdrop';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';
import { audioManager } from '../../audio/audioManager';

export const OPENING_INTRO_DURATION_MS = 6300;
export const OPENING_INTRO_FADE_START_MS = 5700;
export const OPENING_INTRO_IMPACT_AUDIO_MS = 2800;
export const OPENING_INTRO_REDUCED_DURATION_MS = 2200;
export const OPENING_INTRO_REDUCED_FADE_START_MS = 1800;
export const OPENING_INTRO_SUBTITLE = 'THE BATTLE FOR THE BOOKING CENTRE';

export interface CinematicOpeningIntroProps {
  onComplete: () => void;
  logoUrl?: string;
  reducedMotionOverride?: boolean;
  onTriggerImpactAudio?: () => void;
}

const BRONZE_DUST_PARTICLES = [
  { left: '16%', top: '34%', size: 2.5, delay: '120ms', dur: '5100ms', dx: '12px' },
  { left: '22%', top: '62%', size: 3, delay: '340ms', dur: '5400ms', dx: '-10px' },
  { left: '27%', top: '44%', size: 2, delay: '680ms', dur: '4800ms', dx: '16px' },
  { left: '31%', top: '71%', size: 2.5, delay: '220ms', dur: '5200ms', dx: '-14px' },
  { left: '36%', top: '28%', size: 3, delay: '850ms', dur: '4900ms', dx: '8px' },
  { left: '41%', top: '57%', size: 2, delay: '480ms', dur: '5300ms', dx: '14px' },
  { left: '45%', top: '39%', size: 2.5, delay: '920ms', dur: '4600ms', dx: '-9px' },
  { left: '49%', top: '66%', size: 3, delay: '180ms', dur: '5500ms', dx: '10px' },
  { left: '53%', top: '31%', size: 2, delay: '560ms', dur: '5000ms', dx: '-12px' },
  { left: '58%', top: '54%', size: 3, delay: '1100ms', dur: '4700ms', dx: '15px' },
  { left: '63%', top: '42%', size: 2.5, delay: '390ms', dur: '5100ms', dx: '-11px' },
  { left: '68%', top: '67%', size: 2, delay: '740ms', dur: '5300ms', dx: '11px' },
  { left: '72%', top: '35%', size: 3, delay: '290ms', dur: '5200ms', dx: '-15px' },
  { left: '77%', top: '59%', size: 2.5, delay: '980ms', dur: '4800ms', dx: '9px' },
  { left: '82%', top: '46%', size: 2, delay: '510ms', dur: '5400ms', dx: '-10px' },
  { left: '38%', top: '76%', size: 2, delay: '1240ms', dur: '4500ms', dx: '13px' },
  { left: '60%', top: '25%', size: 2.5, delay: '620ms', dur: '5000ms', dx: '-8px' },
  { left: '85%', top: '68%', size: 2, delay: '820ms', dur: '4900ms', dx: '-12px' },
] as const;

function detectPrefersReducedMotion(override?: boolean): boolean {
  if (typeof override === 'boolean') return override;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const CinematicOpeningIntro: React.FC<CinematicOpeningIntroProps> = ({
  onComplete,
  logoUrl,
  reducedMotionOverride,
  onTriggerImpactAudio,
}) => {
  const [isReducedMotion] = useState<boolean>(() => detectPrefersReducedMotion(reducedMotionOverride));
  const [isExiting, setIsExiting] = useState<boolean>(false);
  const completedRef = useRef<boolean>(false);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const resolvedLogoUrl = useMemo(
    () => logoUrl ?? resolvePublicAssetUrl(ARENA_LOGO_URL),
    [logoUrl]
  );

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) {
      clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const finishImmediately = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearScheduledTimers();
    onCompleteRef.current();
  }, [clearScheduledTimers]);

  useEffect(() => {
    const fadeStartMs = isReducedMotion
      ? OPENING_INTRO_REDUCED_FADE_START_MS
      : OPENING_INTRO_FADE_START_MS;
    const totalDurationMs = isReducedMotion
      ? OPENING_INTRO_REDUCED_DURATION_MS
      : OPENING_INTRO_DURATION_MS;

    if (!isReducedMotion) {
      const impactTimer = setTimeout(() => {
        if (completedRef.current) return;
        if (onTriggerImpactAudio) {
          onTriggerImpactAudio();
        } else {
          try {
            audioManager.playOpeningTitleImpact();
          } catch {
            // Audio playback is optional; silently ignore restrictions/errors
          }
        }
      }, OPENING_INTRO_IMPACT_AUDIO_MS);
      timersRef.current.push(impactTimer);
    }

    const fadeTimer = setTimeout(() => {
      if (!completedRef.current) {
        setIsExiting(true);
      }
    }, fadeStartMs);

    const endTimer = setTimeout(() => {
      finishImmediately();
    }, totalDurationMs);

    timersRef.current.push(fadeTimer, endTimer);

    return () => {
      clearScheduledTimers();
    };
  }, [clearScheduledTimers, finishImmediately, isReducedMotion, onTriggerImpactAudio]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let armed = false;
    const armTimer = setTimeout(() => {
      armed = true;
    }, 80);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!armed) return;
      if (
        event.key === 'Escape' ||
        event.key === ' ' ||
        event.key === 'Spacebar' ||
        event.key === 'Enter'
      ) {
        event.preventDefault();
        event.stopPropagation();
        finishImmediately();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      clearTimeout(armTimer);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [finishImmediately]);

  const handleSkipClick = (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    finishImmediately();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Booking Wars opening title sequence"
      data-testid="cinematic-opening-intro"
      data-reduced-motion={isReducedMotion ? 'true' : 'false'}
      data-intro-phase={isExiting ? 'exiting' : 'playing'}
      onClick={handleSkipClick}
      className={[
        'bw-intro-overlay fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none px-4 sm:px-8',
        isReducedMotion ? 'bw-intro-reduced' : '',
        isExiting ? 'bw-intro-exiting pointer-events-none' : 'cursor-pointer',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Atmospheric warm antique-bronze bloom (no architectural or character scenery) */}
      <div
        aria-hidden="true"
        className="bw-intro-atmo-bloom pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 52% 42% at 50% 47%, rgba(196, 146, 68, 0.20) 0%, rgba(128, 88, 36, 0.08) 46%, rgba(0, 0, 0, 0) 76%)',
        }}
      />

      {/* Restrained floating bronze & antique-gold dust particles */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {BRONZE_DUST_PARTICLES.map((particle, idx) => (
          <span
            key={idx}
            className="bw-intro-particle absolute rounded-full"
            style={
              {
                left: particle.left,
                top: particle.top,
                width: `${particle.size}px`,
                height: `${particle.size}px`,
                background:
                  idx % 3 === 0
                    ? 'radial-gradient(circle, rgba(254, 240, 178, 0.92) 0%, rgba(212, 175, 55, 0) 72%)'
                    : 'radial-gradient(circle, rgba(224, 178, 92, 0.78) 0%, rgba(168, 120, 48, 0) 74%)',
                '--bw-p-delay': particle.delay,
                '--bw-p-dur': particle.dur,
                '--bw-dx': particle.dx,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Precision SVG metallic convergence lines & hairline brass geometry */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 680"
        preserveAspectRatio="xMidYMid meet"
        className="pointer-events-none absolute inset-0 w-full h-full max-w-[1440px] max-h-[88vh] m-auto"
      >
        <defs>
          <linearGradient id="bw-intro-brass-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(168, 124, 54, 0)" />
            <stop offset="28%" stopColor="rgba(212, 175, 86, 0.65)" />
            <stop offset="50%" stopColor="rgba(253, 232, 168, 0.92)" />
            <stop offset="72%" stopColor="rgba(212, 175, 86, 0.65)" />
            <stop offset="100%" stopColor="rgba(168, 124, 54, 0)" />
          </linearGradient>
        </defs>

        {/* Left & Right horizontal metallic rails converging toward the emblem center */}
        <path
          d="M 80 330 L 470 330"
          fill="none"
          stroke="url(#bw-intro-brass-line)"
          strokeWidth="1.25"
          className="bw-intro-line"
          style={{ '--bw-dash': '400' } as React.CSSProperties}
        />
        <path
          d="M 1120 330 L 730 330"
          fill="none"
          stroke="url(#bw-intro-brass-line)"
          strokeWidth="1.25"
          className="bw-intro-line"
          style={{ '--bw-dash': '400' } as React.CSSProperties}
        />

        {/* Upper & Lower vertical axis convergence hairlines */}
        <path
          d="M 600 92 L 600 226"
          fill="none"
          stroke="rgba(218, 178, 94, 0.55)"
          strokeWidth="1"
          className="bw-intro-line"
          style={{ '--bw-dash': '140' } as React.CSSProperties}
        />
        <path
          d="M 600 584 L 600 442"
          fill="none"
          stroke="rgba(218, 178, 94, 0.48)"
          strokeWidth="1"
          className="bw-intro-line"
          style={{ '--bw-dash': '150' } as React.CSSProperties}
        />

        {/* Subtle diamond compass accents bracketing the center */}
        <path
          d="M 275 330 L 395 250 L 505 225"
          fill="none"
          stroke="rgba(196, 152, 72, 0.36)"
          strokeWidth="1"
          className="bw-intro-line"
          style={{ '--bw-dash': '280' } as React.CSSProperties}
        />
        <path
          d="M 925 330 L 805 250 L 695 225"
          fill="none"
          stroke="rgba(196, 152, 72, 0.36)"
          strokeWidth="1"
          className="bw-intro-line"
          style={{ '--bw-dash': '280' } as React.CSSProperties}
        />
        <path
          d="M 275 330 L 395 410 L 505 435"
          fill="none"
          stroke="rgba(196, 152, 72, 0.32)"
          strokeWidth="1"
          className="bw-intro-line"
          style={{ '--bw-dash': '280' } as React.CSSProperties}
        />
        <path
          d="M 925 330 L 805 410 L 695 435"
          fill="none"
          stroke="rgba(196, 152, 72, 0.32)"
          strokeWidth="1"
          className="bw-intro-line"
          style={{ '--bw-dash': '280' } as React.CSSProperties}
        />

        {/* Delicate corner hairline ticks */}
        <path
          d="M 118 118 L 166 118 M 118 118 L 118 166"
          fill="none"
          stroke="rgba(212, 175, 86, 0.42)"
          strokeWidth="1.2"
          className="bw-intro-line"
          style={{ '--bw-dash': '100' } as React.CSSProperties}
        />
        <path
          d="M 1082 118 L 1034 118 M 1082 118 L 1082 166"
          fill="none"
          stroke="rgba(212, 175, 86, 0.42)"
          strokeWidth="1.2"
          className="bw-intro-line"
          style={{ '--bw-dash': '100' } as React.CSSProperties}
        />
        <path
          d="M 118 562 L 166 562 M 118 562 L 118 514"
          fill="none"
          stroke="rgba(212, 175, 86, 0.42)"
          strokeWidth="1.2"
          className="bw-intro-line"
          style={{ '--bw-dash': '100' } as React.CSSProperties}
        />
        <path
          d="M 1082 562 L 1034 562 M 1082 562 L 1082 514"
          fill="none"
          stroke="rgba(212, 175, 86, 0.42)"
          strokeWidth="1.2"
          className="bw-intro-line"
          style={{ '--bw-dash': '100' } as React.CSSProperties}
        />
      </svg>

      {/* Centerpiece: Authoritative BOOKING WARS Logo + Restrained Convergence Glow + Subtitle */}
      <div className="relative z-10 flex flex-col items-center justify-center max-w-full pointer-events-none">
        <div className="relative flex items-center justify-center">
          {/* Controlled warm brass core flare */}
          <div
            aria-hidden="true"
            className="bw-intro-core-flare pointer-events-none absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255, 224, 146, 0.34) 0%, rgba(212, 162, 72, 0.14) 42%, rgba(0, 0, 0, 0) 74%)',
            }}
          />

          {/* Expanding antique-brass shock-ring synced with logo emergence */}
          <div
            aria-hidden="true"
            className="bw-intro-impact-ring pointer-events-none absolute w-[260px] h-[260px] sm:w-[340px] sm:h-[340px] rounded-full border border-amber-300/45"
          />

          {/* Authoritative existing logo image + masked metallic light sweep */}
          <div className="bw-intro-logo-stage relative">
            <img
              src={resolvedLogoUrl}
              alt="Booking Centre Wars — The Battle for the Booking Centre"
              loading="eager"
              decoding="sync"
              draggable={false}
              data-testid="opening-intro-logo"
              className="relative z-10 w-[330px] sm:w-[460px] md:w-[540px] lg:w-[620px] max-w-[84vw] h-auto object-contain"
            />
            <div
              aria-hidden="true"
              className="bw-intro-logo-mask-layer pointer-events-none absolute inset-0 z-20 overflow-hidden"
              style={
                {
                  '--bw-intro-logo-mask': `url("${resolvedLogoUrl}")`,
                } as React.CSSProperties
              }
            >
              <div className="bw-intro-logo-sweep-band absolute inset-y-0 left-0 w-[44%]" />
            </div>
          </div>
        </div>

        {/* Subtitle Reveal Beneath Existing Logo */}
        <div className="mt-4 sm:mt-5 flex items-center justify-center gap-3 sm:gap-4 max-w-[92vw]">
          <span
            aria-hidden="true"
            className="bw-intro-subtitle-rule hidden sm:block h-px w-12 md:w-20 origin-right bg-gradient-to-l from-[#d4af37]/80 to-transparent"
          />
          <p
            data-testid="opening-intro-subtitle"
            className="bw-intro-subtitle bw-font-display text-center text-xs sm:text-sm md:text-base font-bold uppercase text-[#ead8ad] tracking-[0.24em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
          >
            {OPENING_INTRO_SUBTITLE}
          </p>
          <span
            aria-hidden="true"
            className="bw-intro-subtitle-rule hidden sm:block h-px w-12 md:w-20 origin-left bg-gradient-to-r from-[#d4af37]/80 to-transparent"
          />
        </div>
      </div>

      {/* Unobtrusive, accessible Skip control */}
      <div className="fixed bottom-5 right-5 sm:bottom-7 sm:right-8 z-30">
        <button
          type="button"
          data-testid="opening-intro-skip-btn"
          aria-label="Skip opening title sequence"
          onClick={handleSkipClick}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-[#b98b3a]/40 bg-[#0b0d12]/75 px-3.5 py-1.5 text-xs font-semibold tracking-wider uppercase text-[#e6cf98] hover:text-[#fff3d1] hover:border-[#e7c86e]/75 hover:bg-[#141720]/90 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          <span>Skip</span>
          <span className="hidden sm:inline text-[10px] font-mono text-[#a89468]">
            ESC · SPACE
          </span>
        </button>
      </div>
    </div>
  );
};
