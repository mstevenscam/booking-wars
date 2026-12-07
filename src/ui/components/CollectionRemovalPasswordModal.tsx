/**
 * Single-Operation Password-Protected Confirmation Modal for Collection Card Removal.
 *
 * Security & Persistence Guarantees:
 * - Reuses verifyArchiveAccessCode from ArchivePasswordGate.tsx (single source of truth).
 * - Never writes the password or authorization state to localStorage, sessionStorage, or IndexedDB.
 * - Authorizes ONLY the single targeted card removal operation; never unlocks the session.
 * - Never exposes the expected password in visible UI, logs, or error messages.
 * - Removing a playable card from Collections preserves the original historical scan in the Card Archive.
 */

import React, { useState, useEffect, useRef } from 'react';
import { Lock, ShieldAlert, Trash2, X } from 'lucide-react';
import { GameViewCard } from '../types';
import { verifyArchiveAccessCode } from './ArchivePasswordGate';

export interface CollectionRemovalPasswordModalProps {
  card: GameViewCard | null;
  isSubmitting?: boolean;
  onCancel: () => void;
  onAuthorizeRemoval: (card: GameViewCard, accessCode: string) => Promise<void> | void;
}

export const CollectionRemovalPasswordModal: React.FC<CollectionRemovalPasswordModalProps> = ({
  card,
  isSubmitting = false,
  onCancel,
  onAuthorizeRemoval,
}) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Reset password and error whenever target card changes or modal closes
  useEffect(() => {
    setInput('');
    setError(null);
    if (card) {
      // Focus password input on next tick for immediate keyboard entry
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [card]);

  // Escape key cancels and closes cleanly without modifying the collection
  useEffect(() => {
    if (!card) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        e.preventDefault();
        e.stopPropagation();
        setInput('');
        setError(null);
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [card, isSubmitting, onCancel]);

  if (!card) return null;

  const handleClose = () => {
    if (isSubmitting) return;
    setInput('');
    setError(null);
    onCancel();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const candidate = input;
    if (!verifyArchiveAccessCode(candidate)) {
      setError('Incorrect access code. Card removal was not authorized.');
      setInput('');
      inputRef.current?.focus();
      return;
    }

    setError(null);
    setInput('');
    await onAuthorizeRemoval(card, candidate);
  };

  return (
    <div
      data-testid="collection-removal-password-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collection-removal-modal-title"
      aria-describedby="collection-removal-modal-desc"
    >
      {/* Backdrop dismiss */}
      <div className="absolute inset-0" onClick={handleClose} />

      <div className="relative z-10 w-full max-w-md rounded-2xl bg-[#1e1813] border border-amber-700/40 shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-amber-900/35">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-rose-950/60 border border-rose-500/40 flex items-center justify-center shrink-0 shadow-inner">
              <Lock className="w-5 h-5 text-amber-400" aria-hidden="true" />
            </div>
            <div>
              <span className="inline-block text-[10px] font-mono uppercase tracking-[0.2em] text-amber-400/90 font-bold">
                Protected Collection Action
              </span>
              <h2
                id="collection-removal-modal-title"
                className="text-lg font-black text-amber-50 tracking-tight leading-snug"
              >
                Remove Card from Collection
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label="Cancel card removal"
            className="p-1.5 rounded-lg text-amber-200/70 hover:text-amber-100 hover:bg-amber-950/50 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          <p
            id="collection-removal-modal-desc"
            className="text-xs text-amber-100/80 leading-relaxed"
          >
            Enter the Archive access code to remove{' '}
            <strong className="text-amber-100 font-bold">&ldquo;{card.name}&rdquo;</strong>{' '}
            from your playable Card Collection. The original historical scan in the Card Archive will remain completely preserved.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="collection-removal-password-input"
                className="block text-[11px] font-bold uppercase tracking-wider text-amber-200/85 mb-1.5"
              >
                Access Code
              </label>
              <input
                ref={inputRef}
                id="collection-removal-password-input"
                data-testid="collection-removal-password-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={input}
                disabled={isSubmitting}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter password to confirm removal"
                className="w-full px-4 py-3 rounded-xl bg-[#14100c] border border-amber-700/40 text-amber-50 placeholder-amber-200/30 font-mono text-sm tracking-widest focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 transition-colors disabled:opacity-60"
              />
            </div>

            {error && (
              <div
                data-testid="collection-removal-password-error"
                role="alert"
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-rose-950/60 border border-rose-600/40 text-rose-200 text-xs"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                data-testid="collection-removal-cancel-button"
                onClick={handleClose}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-100/90 font-bold text-xs border border-stone-600/70 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="collection-removal-confirm-button"
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white font-bold text-xs border border-rose-500/50 transition-colors shadow-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSubmitting ? 'Removing...' : 'Authorize & Remove'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
