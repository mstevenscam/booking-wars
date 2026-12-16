import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Volume2, VolumeX } from 'lucide-react';
import {
  IN_MATCH_QUICK_EMOTES,
  MATCH_EMOTE_COOLDOWN_MS,
  type MatchQuickEmoteEvent,
} from '../../../../worker/src/protocol';

export interface MatchEmoteBarProps {
  onSendEmote: (emoteIndex: number) => void;
  subscribeMatchEmote: (listener: (emote: MatchQuickEmoteEvent) => void) => () => void;
  localPlayerId?: 'p1' | 'p2';
  inline?: boolean;
  className?: string;
}

export const MatchEmoteBar: React.FC<MatchEmoteBarProps> = ({
  onSendEmote,
  subscribeMatchEmote,
  localPlayerId,
  inline = false,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activeToast, setActiveToast] = useState<MatchQuickEmoteEvent | null>(null);

  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const localPlayerIdRef = useRef(localPlayerId);
  localPlayerIdRef.current = localPlayerId;
  const subscribeMatchEmoteRef = useRef(subscribeMatchEmote);
  subscribeMatchEmoteRef.current = subscribeMatchEmote;
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Subscribe to incoming/outgoing match emotes once per mount so parent ticks never cancel the toast timer
  useEffect(() => {
    const unsub = subscribeMatchEmoteRef.current((emote) => {
      const isOpponent =
        localPlayerIdRef.current !== undefined && emote.fromPlayerId !== localPlayerIdRef.current;
      if (isMutedRef.current && isOpponent) {
        return;
      }
      setActiveToast(emote);
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = setTimeout(() => {
        setActiveToast(null);
        toastTimerRef.current = null;
      }, 3_500);
    });

    return () => {
      unsub();
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  // Update cooldown countdown smoothly while cooling down
  const cooldownRemainingMs = Math.max(0, cooldownUntil - nowMs);
  const isCoolingDown = cooldownRemainingMs > 0;
  const cooldownSeconds = Math.ceil(cooldownRemainingMs / 1000);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= cooldownUntil) {
        clearInterval(id);
      }
    }, 250);
    return () => clearInterval(id);
  }, [cooldownUntil]);

  // Close popover on outside pointerdown or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (ev: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (
        next &&
        activeToast &&
        localPlayerIdRef.current !== undefined &&
        activeToast.fromPlayerId !== localPlayerIdRef.current
      ) {
        setActiveToast(null);
      }
      return next;
    });
  };

  const handlePickEmote = (index: number) => {
    const now = Date.now();
    if (now < cooldownUntil) return;
    onSendEmote(index);
    setNowMs(now);
    setCooldownUntil(now + MATCH_EMOTE_COOLDOWN_MS);
    setIsOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className={`${
        inline ? 'relative' : 'fixed top-[98px] sm:top-[106px] right-3 z-40'
      } flex flex-col items-end gap-1.5 ${className}`}
    >
      {/* Compact Brass Pill */}
      <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-950/92 border border-[#b98b3a]/60 shadow-lg backdrop-blur-md text-[11px]">
        <button
          type="button"
          data-testid="mp-emote-toggle-btn"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-amber-200 hover:text-amber-100 hover:bg-amber-500/15 font-bold transition-colors cursor-pointer"
          title="Quick Emotes"
        >
          <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
          <span>{isCoolingDown ? `Emote (${cooldownSeconds}s)` : 'Emote'}</span>
        </button>

        <span className="h-3.5 w-px bg-amber-500/30" aria-hidden="true" />

        <button
          type="button"
          data-testid="mp-emote-mute-btn"
          aria-pressed={isMuted}
          onClick={handleToggleMute}
          title={isMuted ? 'Unmute opponent emotes' : 'Mute opponent emotes'}
          aria-label={isMuted ? 'Unmute opponent emotes' : 'Mute opponent emotes'}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-bold transition-colors cursor-pointer ${
            isMuted
              ? 'bg-rose-950/70 text-rose-300 border border-rose-500/40'
              : 'text-slate-300 hover:text-amber-200 hover:bg-slate-800/80'
          }`}
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline text-[10px] uppercase tracking-wider">
            {isMuted ? 'Muted' : 'Mute'}
          </span>
        </button>
      </div>

      {/* Emote Picker Popover */}
      {isOpen && (
        <div
          role="menu"
          className="w-48 rounded-xl border border-[#b98b3a]/65 bg-slate-950/95 shadow-2xl backdrop-blur-md p-1.5 space-y-1"
        >
          <div className="px-2 py-1 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-300/80 border-b border-slate-800">
            <span>Quick Emotes</span>
            {isCoolingDown && (
              <span className="font-mono text-amber-400">{cooldownSeconds}s</span>
            )}
          </div>
          {IN_MATCH_QUICK_EMOTES.map((label, idx) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              data-testid={`mp-emote-option-${idx}`}
              disabled={isCoolingDown}
              onClick={() => handlePickEmote(idx)}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-100 hover:bg-amber-500/20 hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Emote Toast (3.5s) */}
      {activeToast && (
        <div
          data-testid="mp-emote-toast"
          role="status"
          className="pointer-events-none max-w-[240px] rounded-xl border border-amber-400/65 bg-slate-950/95 px-3 py-2 shadow-xl backdrop-blur-md text-xs"
        >
          <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 truncate">
            {activeToast.fromName}
          </div>
          <div className="text-slate-100 font-semibold leading-snug mt-0.5">
            &ldquo;{activeToast.text}&rdquo;
          </div>
        </div>
      )}
    </div>
  );
};
