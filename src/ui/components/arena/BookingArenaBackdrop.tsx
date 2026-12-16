/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase M4 — Grand Booking Arena Backdrop Component
 *
 * Rendering order:
 *   1. Original approved arena background (byte-for-byte unaltered, 1376:768)
 *   2. Soft ~30deg feathered diagonal cathedral window lighting & subtle dust motes
 *   3. Dedicated central transparent BOOKING WARS logo layer (above lighting)
 *   4. Left-side command menu (mounted above backdrop by MainMenuScreen)
 *
 * Pure 2D CSS/SVG only — zero Three.js, zero WebGL, zero canvas loops.
 */

import React, { useEffect, useRef, useState } from 'react';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';

export const ARENA_BACKGROUND_URL = '/assets/menu/backgrounds/arena_background.jpg';
export const ARENA_LOGO_URL = '/assets/menu/layers/booking_wars_logo.png';
export const ARENA_SCENE_WIDTH = 1376;
export const ARENA_SCENE_HEIGHT = 768;

export interface VisibilityDocumentLike {
  hidden: boolean;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

/**
 * Attaches a Page Visibility API listener to suspend ambient motion and
 * pointer parallax whenever the browser tab is hidden.
 */
export function attachArenaVisibilityListener(
  doc: VisibilityDocumentLike | undefined,
  onHiddenChange: (isHidden: boolean) => void
): () => void {
  if (!doc) return () => {};
  const handleVisibility = () => {
    onHiddenChange(Boolean(doc.hidden));
  };
  handleVisibility();
  doc.addEventListener('visibilitychange', handleVisibility);
  return () => {
    doc.removeEventListener('visibilitychange', handleVisibility);
  };
}

export interface BookingArenaBackdropProps {
  /** Enable restrained diagonal atmospheric lighting, dust motes, and subtle parallax. */
  enableAmbientMotion?: boolean;
  /** Render the central BOOKING WARS logo layer above background lighting. */
  showLogo?: boolean;
  /** Optional override for background image URL (defaults to canonical approved asset). */
  backgroundUrl?: string;
  /** Optional override for transparent central logo asset URL. */
  logoUrl?: string;
  /** Optional handler invoked when clicking the flickering studio HMI light fixture. */
  onClickHmiLight?: () => void;
  /** Whether the studio HMI light fixture should actively flicker (stops once Broken HMI is unlocked). */
  isHmiLightFlickering?: boolean;
  className?: string;
}

const DUST_MOTES = [
  { left: '61%', top: '36%', size: 3, duration: '12s', delay: '0s' },
  { left: '67%', top: '46%', size: 2.5, duration: '15s', delay: '-3s' },
  { left: '73%', top: '40%', size: 3.5, duration: '14s', delay: '-6s' },
  { left: '57%', top: '54%', size: 2.5, duration: '13s', delay: '-2s' },
  { left: '79%', top: '51%', size: 3, duration: '16s', delay: '-8s' },
  { left: '64%', top: '63%', size: 2, duration: '11.5s', delay: '-4.5s' },
  { left: '71%', top: '58%', size: 3, duration: '14.5s', delay: '-1.5s' },
  { left: '84%', top: '44%', size: 2.5, duration: '17s', delay: '-9s' },
] as const;

export const BookingArenaBackdrop: React.FC<BookingArenaBackdropProps> = ({
  enableAmbientMotion = true,
  showLogo = true,
  backgroundUrl = ARENA_BACKGROUND_URL,
  logoUrl = ARENA_LOGO_URL,
  onClickHmiLight,
  isHmiLightFlickering = true,
  className = '',
}) => {
  const [isTabHidden, setIsTabHidden] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    return attachArenaVisibilityListener(document, setIsTabHidden);
  }, []);

  useEffect(() => {
    if (!enableAmbientMotion || isTabHidden || typeof window === 'undefined') {
      if (stageRef.current) {
        stageRef.current.style.setProperty('--arena-parallax-x', '0px');
        stageRef.current.style.setProperty('--arena-parallax-y', '0px');
      }
      return;
    }

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const handlePointerMove = (event: PointerEvent) => {
      if (!stageRef.current || window.innerWidth === 0 || window.innerHeight === 0) return;
      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
      stageRef.current.style.setProperty('--arena-parallax-x', `${(-nx * 5).toFixed(2)}px`);
      stageRef.current.style.setProperty('--arena-parallax-y', `${(-ny * 3).toFixed(2)}px`);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [enableAmbientMotion, isTabHidden]);

  const motionActive = enableAmbientMotion && !isTabHidden;
  const playStateStyle: React.CSSProperties = {
    animationPlayState: motionActive ? 'running' : 'paused',
  };

  return (
    <div
      data-testid="booking-arena-backdrop"
      data-motion-paused={!motionActive || undefined}
      aria-hidden={onClickHmiLight ? undefined : 'true'}
      style={{ containerType: 'size' }}
      className={[
        'arena-menu-backdrop-fallback relative w-full h-full overflow-hidden select-none pointer-events-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Aspect-locked 1376:768 scene stage */}
      <div
        ref={stageRef}
        data-testid="arena-scene-stage"
        data-aspect-ratio={`${ARENA_SCENE_WIDTH}:${ARENA_SCENE_HEIGHT}`}
        className="arena-menu-parallax-layer absolute top-1/2 left-1/2"
        style={{
          width: `max(100cqw, calc(100cqh * ${ARENA_SCENE_WIDTH} / ${ARENA_SCENE_HEIGHT}))`,
          height: `max(100cqh, calc(100cqw * ${ARENA_SCENE_HEIGHT} / ${ARENA_SCENE_WIDTH}))`,
          aspectRatio: `${ARENA_SCENE_WIDTH} / ${ARENA_SCENE_HEIGHT}`,
          transform:
            'translate3d(calc(-50% + var(--arena-parallax-x, 0px)), calc(-50% + var(--arena-parallax-y, 0px)), 0) scale(1.015)',
        }}
      >
        {/* LAYER 1: Approved Gothic Booking Arena Background (byte-for-byte unaltered) */}
        <img
          src={resolvePublicAssetUrl(backgroundUrl)}
          alt=""
          decoding="async"
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* LAYER 2: Broad, heavily feathered ~30deg diagonal cathedral window lighting */}
        <div
          data-testid="arena-diagonal-lighting"
          className="absolute inset-0 overflow-hidden"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 68% 78% at 74% 44%, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.55) 45%, rgba(0, 0, 0, 0) 84%)',
            maskImage:
              'radial-gradient(ellipse 68% 78% at 74% 44%, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.55) 45%, rgba(0, 0, 0, 0) 84%)',
          }}
        >
          <div
            className="absolute pointer-events-none"
            style={{
              left: '48%',
              top: '-22%',
              width: '56%',
              height: '150%',
              transform: 'rotate(30deg)',
              transformOrigin: '60% 10%',
            }}
          >
            <div
              className="arena-menu-spotlight-drift w-full h-full"
              style={{
                transformOrigin: '60% 10%',
                background:
                  'radial-gradient(ellipse 46% 62% at 52% 48%, rgba(252, 214, 128, 0.16) 0%, rgba(245, 184, 72, 0.08) 38%, rgba(245, 184, 72, 0.02) 66%, rgba(245, 184, 72, 0) 100%)',
                ...playStateStyle,
              }}
            />
          </div>
          <div
            className="absolute pointer-events-none"
            style={{
              left: '56%',
              top: '-18%',
              width: '48%',
              height: '140%',
              transform: 'rotate(30deg)',
              transformOrigin: '65% 15%',
            }}
          >
            <div
              className="arena-menu-spotlight-drift-alt w-full h-full"
              style={{
                transformOrigin: '65% 15%',
                background:
                  'radial-gradient(ellipse 38% 58% at 50% 45%, rgba(255, 228, 160, 0.12) 0%, rgba(245, 190, 88, 0.05) 42%, rgba(245, 190, 88, 0) 80%)',
                ...playStateStyle,
              }}
            />
          </div>
        </div>

        {/* Gentle rival cobalt & crimson banner atmospheric glints */}
        <div
          className="arena-menu-banner-sway absolute"
          style={{
            left: '39.5%',
            top: '40%',
            width: '10.5%',
            height: '20%',
            background:
              'radial-gradient(ellipse at 50% 40%, rgba(59, 130, 246, 0.12) 0%, rgba(59, 130, 246, 0) 72%)',
            ...playStateStyle,
          }}
        />
        <div
          className="arena-menu-banner-sway-alt absolute"
          style={{
            left: '53.5%',
            top: '40%',
            width: '10.5%',
            height: '20%',
            background:
              'radial-gradient(ellipse at 50% 40%, rgba(220, 38, 38, 0.12) 0%, rgba(220, 38, 38, 0) 72%)',
            ...playStateStyle,
          }}
        />

        {/* Floating golden dust motes in cathedral window light */}
        {DUST_MOTES.map((mote, index) => (
          <span
            key={index}
            aria-hidden="true"
            className="arena-menu-dust-mote absolute rounded-full pointer-events-none"
            style={{
              left: mote.left,
              top: mote.top,
              width: `${mote.size}px`,
              height: `${mote.size}px`,
              backgroundColor: 'rgba(253, 230, 138, 0.72)',
              boxShadow: '0 0 6px rgba(245, 196, 81, 0.45)',
              ['--arena-dust-duration' as string]: mote.duration,
              ['--arena-dust-delay' as string]: mote.delay,
              ...playStateStyle,
            }}
          />
        ))}

        {/* Studio Fresnel HMI Light — localized malfunctioning ballast flicker on left pillar fixture (stops once found) */}
        {isHmiLightFlickering && (
          <div
            aria-hidden="true"
            data-testid="home-hmi-flicker-layer"
            className="bw-hmi-flicker-glow absolute pointer-events-none"
            style={{
              left: '28.5%',
              top: '52.2%',
              width: '9.2%',
              height: '13.5%',
              ...playStateStyle,
            }}
          >
            {/* Soft localized daylight-balanced HMI beam spill */}
            <span
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  'radial-gradient(ellipse 52% 54% at 41% 45%, rgba(214, 240, 255, 0.42) 0%, rgba(165, 218, 252, 0.18) 38%, rgba(147, 197, 253, 0.04) 68%, rgba(147, 197, 253, 0) 100%)',
              }}
            />
            {/* Focused Fresnel lens core aligned to the lamp face (32.27%, 58.20%) */}
            <span
              className="absolute rounded-full"
              style={{
                left: '33%',
                top: '34%',
                width: '17%',
                height: '21%',
                background:
                  'radial-gradient(circle at 48% 48%, rgba(255, 255, 255, 0.96) 0%, rgba(224, 244, 255, 0.84) 44%, rgba(186, 230, 253, 0.22) 78%, rgba(186, 230, 253, 0) 100%)',
                boxShadow: '0 0 12px rgba(214, 240, 255, 0.85), 0 0 24px rgba(147, 197, 253, 0.45)',
              }}
            />
          </div>
        )}

        {/* Tight clickable hitbox aligned solely over the studio Fresnel HMI fixture head */}
        {isHmiLightFlickering && onClickHmiLight && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="home-flickering-hmi-light"
            aria-label="Studio light fixture"
            onClick={onClickHmiLight}
            className="bw-hmi-hitbox absolute z-20 rounded-full cursor-pointer pointer-events-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200/70"
            style={{
              left: '30.5%',
              top: '55.0%',
              width: '3.8%',
              height: '6.5%',
            }}
          />
        )}

        {/* LAYER 3: Central BOOKING WARS Logo Layer (above all background lighting) */}
        <div
          data-testid="arena-central-logo-layer"
          className="absolute z-10 pointer-events-none select-none flex items-center justify-center"
          style={{
            left: '50%',
            top: '4.5%',
            width: '35%',
            transform: 'translateX(-50%)',
          }}
        >
          {showLogo && logoUrl && (
            <img
              src={resolvePublicAssetUrl(logoUrl)}
              alt="Booking Centre Wars — The Battle for the Booking Centre"
              decoding="async"
              draggable={false}
              data-testid="arena-central-logo-img"
              className="w-full h-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.78)]"
            />
          )}
        </div>
      </div>

      {/* Subtle balanced radial vignette preserving central logo, menu readability & right nave */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 72% at 50% 54%, rgba(7, 9, 14, 0.28) 0%, rgba(7, 9, 14, 0.14) 55%, rgba(7, 9, 14, 0.62) 100%)',
        }}
      />
      {/* Subtle top-edge vignette for translucent TopNavigation contrast */}
      <div
        className="absolute inset-x-0 top-0 h-20"
        style={{
          background: 'linear-gradient(180deg, rgba(7, 9, 14, 0.55) 0%, rgba(7, 9, 14, 0) 100%)',
        }}
      />
    </div>
  );
};
