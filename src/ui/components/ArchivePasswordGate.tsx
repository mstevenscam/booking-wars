/**
 * In-Memory Session Password Gate for the Physical Card Archive & Import Centre.
 *
 * Security & Persistence Guarantees:
 * - Never writes the password or unlocked state to localStorage, sessionStorage, or IndexedDB.
 * - Never mounts protected Archive children until the exact password is verified.
 * - Never exposes the expected password in visible UI, logs, or error messages.
 * - Refreshing the page resets in-memory state and relocks the Archive.
 */

import React, { useState } from 'react';
import { Lock, ShieldAlert, Unlock } from 'lucide-react';

const ARCHIVE_ACCESS_CODE = '8044';
const SECRET_DISCOVERY_CODE = '69';
const MASTER_UNLOCK_ALL_CODE = '6473895140';

/**
 * Shared single-source-of-truth validation for the Archive & Collection management access code.
 * Never persists state or exposes the expected code.
 */
export function verifyArchiveAccessCode(code: string): boolean {
  return typeof code === 'string' && code.trim() === ARCHIVE_ACCESS_CODE;
}

export function isSecretArchivePassword(code: string): boolean {
  return typeof code === 'string' && code.trim() === SECRET_DISCOVERY_CODE;
}

export function isMasterUnlockAllPassword(code: string): boolean {
  return typeof code === 'string' && code.trim() === MASTER_UNLOCK_ALL_CODE;
}

export interface ArchivePasswordGateProps {
  isUnlocked: boolean;
  onUnlock: (verifiedCode?: string) => void;
  onSecretCodeMatch?: () => boolean;
  onMasterUnlockAllCodeMatch?: () => boolean;
  children: React.ReactNode;
}

export const ArchivePasswordGate: React.FC<ArchivePasswordGateProps> = ({
  isUnlocked,
  onUnlock,
  onSecretCodeMatch,
  onMasterUnlockAllCodeMatch,
  children,
}) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (isUnlocked) {
    return <>{children}</>;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyArchiveAccessCode(input)) {
      const verifiedCode = input.trim();
      setError(null);
      setInput('');
      onUnlock(verifiedCode);
      return;
    }
    if (isSecretArchivePassword(input) && onSecretCodeMatch?.()) {
      setError(null);
      setInput('');
      return;
    }
    if (isMasterUnlockAllPassword(input) && onMasterUnlockAllCodeMatch?.()) {
      setError(null);
      setInput('');
      return;
    }
    setError('Incorrect access code. Archive remains locked.');
    setInput('');
  };

  return (
    <div
      data-testid="archive-password-gate"
      className="min-h-[calc(100vh-4rem)] w-full flex items-center justify-center p-4 bg-[#14110e]"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-[#1e1813] border border-amber-700/40 shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-950/80 border border-amber-600/40 flex items-center justify-center text-amber-400 shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#fdf7ec] tracking-tight">
              Card Archive Locked
            </h2>
            <p className="text-xs text-stone-400">
              Enter the access code to unlock the Physical Card Archive &amp; Import Centre for this session.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="archive-password-input"
            className="block text-xs font-semibold uppercase tracking-wider text-stone-300"
          >
            Access Code
          </label>
          <input
            id="archive-password-input"
            data-testid="archive-password-input"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Enter access code"
            className="w-full px-3 py-2.5 rounded-xl bg-[#120e0b] border border-stone-700 focus:border-amber-500 focus:outline-none text-sm text-[#fdf7ec] tracking-widest"
          />
        </div>

        {error && (
          <div
            role="alert"
            data-testid="archive-password-error"
            className="flex items-center gap-2 text-xs text-rose-300 bg-rose-950/60 border border-rose-700/50 rounded-lg px-3 py-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          data-testid="archive-password-submit"
          className="w-full py-2.5 px-4 rounded-xl bg-amber-700 hover:bg-amber-600 text-amber-50 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Unlock className="w-4 h-4" />
          <span>Unlock Archive</span>
        </button>
      </form>
    </div>
  );
};
