/**
 * BOOKING WARS — Animated Online Lobby Backdrop & Official BOOKING WARS ONLINE Logo Lockup
 *
 * Pure 2D CSS/SVG atmospheric backdrop (no WebGL/canvas loops), automatically pausing
 * ambient motion when the tab is hidden or when prefers-reduced-motion is enabled.
 */

import React, { useEffect, useRef, useState } from 'react';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';
import { ARENA_LOGO_URL, attachArenaVisibilityListener } from '../arena/BookingArenaBackdrop';

export const ONLINE_BACKDROP_IMAGE_URL = '/assets/story/ux2/env_booking_centre.jpg';

const ONLINE_DUST_MOTES = [
  { left: '12%', top: '72%', size: 3, duration: '14s', delay: '0s' },
  { left: '22%', top: '62%', size: 2.5, duration: '17s', delay: '-4s' },
  { left: '34%', top: '78%', size: 3.5, duration: '15s', delay: '-7s' },
  { left: '46%', top: '66%', size: 2.5, duration: '13s', delay: '-2s' },
  { left: '58%', top: '75%', size: 3, duration: '18s', delay: '-9s' },
  { left: '68%', top: '60%', size: 2.5, duration: '12.5s', delay: '-5s' },
  { left: '77%', top: '80%', size: 3.5, duration: '16s', delay: '-11s' },
  { left: '86%', top: '68%', size: 2.5, duration: '14.5s', delay: '-3s' },
  { left: '19%', top: '38%', size: 2, duration: '19s', delay: '-6s' },
  { left: '74%', top: '36%', size: 3, duration: '15.5s', delay: '-1.5s' },
] as const;

export interface OnlineArenaBackdropProps {
  enableAmbientMotion?: boolean;
  className?: string;
}

export const OnlineArenaBackdrop: React.FC<OnlineArenaBackdropProps> = ({
  enableAmbientMotion = true,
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
        stageRef.current.style.setProperty('--online-parallax-x', '0px');
        stageRef.current.style.setProperty('--online-parallax-y', '0px');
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
      stageRef.current.style.setProperty('--online-parallax-x', `${(-nx * 4).toFixed(2)}px`);
      stageRef.current.style.setProperty('--online-parallax-y', `${(-ny * 2.5).toFixed(2)}px`);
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
      aria-hidden="true"
      data-testid="mp-online-backdrop"
      data-motion-paused={!motionActive || undefined}
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none bg-[#070a0f] ${className}`}
    >
      {/* Subtle Parallax + Gentle Drift Layer */}
      <div
        ref={stageRef}
        className="absolute inset-[-3%] transition-transform duration-300 ease-out"
        style={{
          transform:
            'translate3d(var(--online-parallax-x, 0px), var(--online-parallax-y, 0px), 0)',
        }}
      >
        <img
          src={resolvePublicAssetUrl(ONLINE_BACKDROP_IMAGE_URL)}
          alt=""
          decoding="async"
          draggable={false}
          className="bw-online-bg-drift w-full h-full object-cover opacity-55"
          style={playStateStyle}
        />
      </div>

      {/* Warm Slate & Walnut Vignette Scrim for Uncluttered Readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 28%, rgba(20, 17, 13, 0.38) 0%, rgba(10, 13, 21, 0.78) 58%, rgba(6, 8, 13, 0.94) 100%)',
        }}
      />

      {/* Soft Feathered Cathedral Sunbeams */}
      <div
        className="bw-online-beam-sway absolute -top-1/4 left-[8%] w-[46%] h-[150%]"
        style={{
          ...playStateStyle,
          background:
            'linear-gradient(125deg, transparent 22%, rgba(245, 185, 78, 0.11) 48%, rgba(253, 224, 140, 0.05) 60%, transparent 78%)',
          filter: 'blur(26px)',
          transformOrigin: 'top center',
        }}
      />
      <div
        className="bw-online-beam-sway absolute -top-1/4 right-[6%] w-[38%] h-[145%]"
        style={{
          ...playStateStyle,
          animationDelay: '-7s',
          background:
            'linear-gradient(138deg, transparent 25%, rgba(217, 148, 52, 0.08) 52%, transparent 78%)',
          filter: 'blur(30px)',
          transformOrigin: 'top center',
        }}
      />

      {/* Gentle Golden Floating Dust Motes */}
      {ONLINE_DUST_MOTES.map((mote, i) => (
        <span
          key={i}
          className="bw-online-mote-rise absolute rounded-full bg-amber-200/65"
          style={{
            ...playStateStyle,
            left: mote.left,
            top: mote.top,
            width: `${mote.size}px`,
            height: `${mote.size}px`,
            animationDuration: mote.duration,
            animationDelay: mote.delay,
            boxShadow: '0 0 8px rgba(251, 191, 36, 0.55)',
          }}
        />
      ))}
    </div>
  );
};

export interface BookingWarsOnlineLogoProps {
  size?: 'sm' | 'lg';
  className?: string;
}

export const BookingWarsOnlineLogo: React.FC<BookingWarsOnlineLogoProps> = ({
  size = 'lg',
  className = '',
}) => {
  const isLarge = size === 'lg';
  return (
    <div
      data-testid="mp-online-logo"
      className={`inline-flex items-center ${isLarge ? 'flex-col gap-1.5' : 'flex-row gap-2.5'} select-none ${className}`}
    >
      <img
        src={resolvePublicAssetUrl(ARENA_LOGO_URL)}
        alt="Booking Wars Online"
        decoding="async"
        draggable={false}
        className={
          isLarge
            ? 'w-[250px] sm:w-[320px] max-w-[78vw] h-auto object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.85)]'
            : 'w-[132px] sm:w-[162px] h-auto object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]'
        }
      />
      <span
        data-testid="mp-online-logo-badge"
        className={`inline-flex items-center gap-1.5 rounded-full border border-amber-300/65 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 text-slate-950 font-black tracking-[0.26em] uppercase shadow-[0_6px_18px_rgba(245,158,11,0.38)] ${
          isLarge
            ? 'px-4 py-1 text-[11px] sm:text-xs -mt-1'
            : 'px-2.5 py-0.5 text-[9px] sm:text-[10px]'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 animate-pulse" aria-hidden="true" />
        <span>ONLINE</span>
      </span>
    </div>
  );
};
