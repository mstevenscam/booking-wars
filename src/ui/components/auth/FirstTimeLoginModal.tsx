import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { CloudSaveEnvelope } from '../../../../worker/src/protocol';
import { accountClient } from '../../multiplayer/accountClient';
import {
  collectLocalSaveSnapshot,
  summarizeSaveSnapshot,
} from '../../multiplayer/cloudSaveService';
import { ArenaButton } from '../ui/ArenaButton';
import { ArenaModal } from '../ui/ArenaModal';

export interface FirstTimeLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess?: (appliedCloudSave: boolean) => void;
  initialMode?: 'register' | 'login';
}

type AuthFormMode = 'register' | 'login' | 'recover';
type ModalStep = 'form' | 'recovery' | 'conflict';

interface TagAvailabilityState {
  status: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
  message: string;
}

function sanitizePinInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

function formatSaveTimestamp(ts: number | undefined | null): string {
  if (!ts || !Number.isFinite(ts)) return 'Unknown';
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recorded';
  }
}

export const FirstTimeLoginModal: React.FC<FirstTimeLoginModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  initialMode = 'register',
}) => {
  const [mode, setMode] = useState<AuthFormMode>(initialMode);
  const [step, setStep] = useState<ModalStep>('form');
  const [displayTag, setDisplayTag] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [tagAvailability, setTagAvailability] = useState<TagAvailabilityState>({
    status: 'idle',
    message: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [copyFallbackHint, setCopyFallbackHint] = useState<string | null>(null);

  const [conflictEnvelopes, setConflictEnvelopes] = useState<{
    local: CloudSaveEnvelope;
    cloud: CloudSaveEnvelope;
  } | null>(null);
  const [pendingRecoveryConflict, setPendingRecoveryConflict] = useState<{
    local: CloudSaveEnvelope;
    cloud: CloudSaveEnvelope;
  } | null>(null);
  const [pendingRecoveryAppliedCloud, setPendingRecoveryAppliedCloud] = useState(false);
  const [isResolvingConflict, setIsResolvingConflict] = useState(false);

  const tagCheckSeqRef = useRef(0);
  const recoveryCodeRef = useRef<HTMLDivElement | null>(null);

  // Reset modal internal state cleanly when opened
  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setStep('form');
    setPin('');
    setConfirmPin('');
    setRecoveryInput('');
    setErrorMsg(null);
    setIssuedRecoveryCode(null);
    setCopiedRecovery(false);
    setCopyFallbackHint(null);
    setConflictEnvelopes(null);
    setPendingRecoveryConflict(null);
    setPendingRecoveryAppliedCloud(false);
    setTagAvailability({ status: 'idle', message: '' });
  }, [isOpen, initialMode]);

  // Safety guard: if conflict step is active without envelopes, recover cleanly to login form
  useEffect(() => {
    if (isOpen && step === 'conflict' && !conflictEnvelopes) {
      setStep('form');
      setMode('login');
      setErrorMsg('Save conflict details expired. Please sign in again.');
    }
  }, [isOpen, step, conflictEnvelopes]);

  // Debounced live tag availability check on Create Account tab
  useEffect(() => {
    if (!isOpen || step !== 'form' || mode !== 'register') {
      return;
    }

    const trimmed = displayTag.trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      setTagAvailability({ status: 'idle', message: '' });
      return;
    }
    if (trimmed.length < 3) {
      setTagAvailability({
        status: 'invalid',
        message: 'Operator tag must be 3–18 characters.',
      });
      return;
    }
    if (trimmed.length > 18) {
      setTagAvailability({
        status: 'invalid',
        message: 'Operator tag must be 3–18 characters.',
      });
      return;
    }
    if (!/^[A-Za-z0-9 _-]+$/.test(trimmed)) {
      setTagAvailability({
        status: 'invalid',
        message: 'Use only letters, numbers, spaces, _ or -.',
      });
      return;
    }

    const seq = ++tagCheckSeqRef.current;
    setTagAvailability({ status: 'checking', message: 'Checking tag availability...' });

    const timer = setTimeout(() => {
      void accountClient.checkTagAvailability(trimmed).then((res) => {
        if (seq !== tagCheckSeqRef.current) return;
        if (!res.valid) {
          setTagAvailability({
            status: 'invalid',
            message: res.error || 'Tag contains unsupported characters.',
          });
          return;
        }
        if (res.available) {
          setTagAvailability({
            status: 'available',
            message: 'Tag available',
          });
        } else {
          setTagAvailability({
            status: 'taken',
            message: 'Tag already taken',
          });
        }
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [displayTag, isOpen, mode, step]);

  const localSummary = useMemo(
    () => (conflictEnvelopes ? summarizeSaveSnapshot(conflictEnvelopes.local) : null),
    [conflictEnvelopes]
  );
  const cloudSummary = useMemo(
    () => (conflictEnvelopes ? summarizeSaveSnapshot(conflictEnvelopes.cloud) : null),
    [conflictEnvelopes]
  );

  const switchMode = (nextMode: AuthFormMode) => {
    if (isSubmitting) return;
    setMode(nextMode);
    setErrorMsg(null);
    setPin('');
    setConfirmPin('');
    if (nextMode !== 'register') {
      setTagAvailability({ status: 'idle', message: '' });
    }
  };

  const handleContinueOffline = () => {
    if (isSubmitting) return;
    accountClient.dismissOffline();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const trimmedTag = displayTag.trim().replace(/\s+/g, ' ');
    if (trimmedTag.length < 3 || trimmedTag.length > 18 || !/^[A-Za-z0-9 _-]+$/.test(trimmedTag)) {
      if (mode === 'register' && tagAvailability.status === 'invalid') {
        return;
      }
      setErrorMsg('Enter an operator tag (3–18 chars: letters, numbers, spaces, _ or -).');
      return;
    }
    if (mode === 'register' && tagAvailability.status === 'taken') {
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setErrorMsg('Enter a 4-digit numeric PIN.');
      return;
    }

    if (mode === 'register') {
      if (pin !== confirmPin) {
        setErrorMsg('PIN confirmation does not match.');
        return;
      }
      setIsSubmitting(true);
      try {
        const initialSave = collectLocalSaveSnapshot();
        const res = await accountClient.register(trimmedTag, pin, initialSave);
        if (!res.ok) {
          setErrorMsg(res.error || 'Could not create operator account.');
          return;
        }
        setIssuedRecoveryCode(res.recoveryCode);
        setCopiedRecovery(false);
        setStep('recovery');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'login') {
      setIsSubmitting(true);
      try {
        const localSnap = collectLocalSaveSnapshot();
        const res = await accountClient.login(trimmedTag, pin, localSnap);
        if (!res.ok) {
          const retryNote =
            typeof res.retryAfterSec === 'number' && res.retryAfterSec > 0
              ? ` Try again in ${res.retryAfterSec}s.`
              : '';
          setErrorMsg(`${res.error || 'Invalid operator tag or PIN.'}${retryNote}`);
          return;
        }

        if (res.conflictDecision === 'PROMPT_USER' && res.cloudSave) {
          setConflictEnvelopes({ local: localSnap, cloud: res.cloudSave });
          setStep('conflict');
          return;
        }

        onAuthSuccess?.(res.conflictDecision === 'AUTO_APPLY_CLOUD');
        onClose();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Forgot PIN recovery flow
    const trimmedRecovery = recoveryInput.trim().toUpperCase();
    if (!trimmedRecovery) {
      setErrorMsg('Enter your one-time recovery code (BW-XXXX-XXXX).');
      return;
    }
    if (pin !== confirmPin) {
      setErrorMsg('New PIN confirmation does not match.');
      return;
    }
    setIsSubmitting(true);
    try {
      const localSnap = collectLocalSaveSnapshot();
      const res = await accountClient.recoverPin(trimmedTag, trimmedRecovery, pin, localSnap);
      if (!res.ok) {
        setErrorMsg(res.error || 'Recovery failed. Check your tag and recovery code.');
        return;
      }
      setIssuedRecoveryCode(res.recoveryCode);
      setCopiedRecovery(false);
      if (res.conflictDecision === 'PROMPT_USER' && res.cloudSave) {
        setPendingRecoveryConflict({ local: localSnap, cloud: res.cloudSave });
        setPendingRecoveryAppliedCloud(false);
      } else {
        setPendingRecoveryConflict(null);
        setPendingRecoveryAppliedCloud(res.conflictDecision === 'AUTO_APPLY_CLOUD');
      }
      setStep('recovery');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyRecoveryCode = async () => {
    if (!issuedRecoveryCode) return;
    setCopyFallbackHint(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(issuedRecoveryCode);
        setCopiedRecovery(true);
        setTimeout(() => setCopiedRecovery(false), 2000);
        return;
      }
      throw new Error('Clipboard API unavailable');
    } catch {
      if (
        recoveryCodeRef.current &&
        typeof window !== 'undefined' &&
        typeof document !== 'undefined' &&
        typeof window.getSelection === 'function'
      ) {
        try {
          const range = document.createRange();
          range.selectNodeContents(recoveryCodeRef.current);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        } catch {
          // Ignore selection API failure cleanly
        }
      }
      setCopyFallbackHint('Code highlighted — press Ctrl+C / Cmd+C to copy.');
    }
  };

  const handleResolveConflict = async (choice: 'USE_CLOUD' | 'UPLOAD_LOCAL') => {
    if (isResolvingConflict) return;
    setErrorMsg(null);
    setIsResolvingConflict(true);
    try {
      const res = await accountClient.resolveConflict(choice);
      if (!res.ok) {
        if (accountClient.getSnapshot().pendingConflict === null) {
          setConflictEnvelopes(null);
          setPin('');
          setMode('login');
          setStep('form');
          setErrorMsg(res.error || 'Session expired (401). Please sign in again.');
          return;
        }
        setErrorMsg(res.error || 'Failed to sync save selection.');
        return;
      }
      onAuthSuccess?.(choice === 'USE_CLOUD');
      onClose();
    } finally {
      setIsResolvingConflict(false);
    }
  };

  const handleCancelSignOutFromConflict = () => {
    if (isResolvingConflict) return;
    void accountClient.logout();
    setConflictEnvelopes(null);
    setErrorMsg(null);
    setStep('form');
    setMode('login');
    onClose();
  };

  const modalTitle =
    step === 'recovery'
      ? 'Save Your Recovery Code'
      : step === 'conflict'
        ? 'Choose Progress Save'
        : mode === 'recover'
          ? 'Reset Operator PIN'
          : 'Booking Centre Check-In';

  const modalDescription =
    step === 'recovery'
      ? 'Store this one-time code somewhere safe. It is the only way to reset your 4-digit PIN.'
      : step === 'conflict'
        ? 'This browser and your cloud ledger both hold saved progress. Pick which record to keep.'
        : 'Claim your Operator Tag to back up decks & Story progress and appear on the leaderboard.';

  const isSubmitBlockedByTag =
    mode === 'register' &&
    (tagAvailability.status === 'taken' || tagAvailability.status === 'invalid');

  return (
    <ArenaModal
      isOpen={isOpen}
      onClose={() => {
        if (isSubmitting || isResolvingConflict || step === 'recovery' || step === 'conflict') {
          return;
        }
        onClose();
      }}
      size="sm"
      title={modalTitle}
      description={modalDescription}
      icon={<KeyRound className="w-4 h-4" />}
      closeOnBackdropClick={step === 'form' && !isSubmitting}
      closeOnEscape={step === 'form' && !isSubmitting}
      showCloseButton={step === 'form' && !isSubmitting}
    >
      <div data-testid="auth-modal" className="space-y-4">
        {step === 'form' && (
          <>
            {/* Mode Tabs */}
            {mode !== 'recover' ? (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/90 border border-amber-500/25">
                <button
                  type="button"
                  data-testid="auth-tab-register"
                  disabled={isSubmitting}
                  onClick={() => switchMode('register')}
                  className={`py-2 px-3 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    mode === 'register'
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50 shadow-inner'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  data-testid="auth-tab-login"
                  disabled={isSubmitting}
                  onClick={() => switchMode('login')}
                  className={`py-2 px-3 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    mode === 'login'
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50 shadow-inner'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Sign In
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-950/30 border border-amber-500/30">
                <span className="text-xs font-bold text-amber-200">PIN Recovery</span>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => switchMode('login')}
                  className="text-xs font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Back to Sign In
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Operator Tag */}
              <div>
                <label
                  htmlFor="auth-tag-input"
                  className="block text-[11px] font-black uppercase tracking-wider text-amber-200/90 mb-1"
                >
                  Operator Tag
                </label>
                <input
                  id="auth-tag-input"
                  data-testid="auth-tag-input"
                  type="text"
                  maxLength={18}
                  autoComplete="username"
                  value={displayTag}
                  onChange={(e) => {
                    setDisplayTag(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="e.g. CageTechVic"
                  className="w-full rounded-xl bg-slate-950/90 border border-amber-500/35 px-3.5 py-2.5 text-sm font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
                />
                {mode === 'register' && tagAvailability.status !== 'idle' && (
                  <div
                    data-testid="auth-tag-status"
                    className={`mt-1.5 text-[11px] font-semibold flex items-center gap-1.5 ${
                      tagAvailability.status === 'available'
                        ? 'text-emerald-300'
                        : tagAvailability.status === 'checking'
                          ? 'text-amber-200/80'
                          : 'text-rose-300'
                    }`}
                  >
                    {tagAvailability.status === 'checking' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : tagAvailability.status === 'available' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <AlertCircle className="w-3 h-3" />
                    )}
                    <span>{tagAvailability.message}</span>
                  </div>
                )}
              </div>

              {/* Recovery Code Input (Forgot PIN mode) */}
              {mode === 'recover' && (
                <div>
                  <label
                    htmlFor="auth-recovery-input"
                    className="block text-[11px] font-black uppercase tracking-wider text-amber-200/90 mb-1"
                  >
                    Recovery Code
                  </label>
                  <input
                    id="auth-recovery-input"
                    type="text"
                    maxLength={16}
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())}
                    placeholder="BW-XXXX-XXXX"
                    className="w-full rounded-xl bg-slate-950/90 border border-amber-500/35 px-3.5 py-2.5 text-sm font-mono font-bold tracking-wider text-amber-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}

              {/* 4-Digit PIN */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="auth-pin-input"
                    className="text-[11px] font-black uppercase tracking-wider text-amber-200/90"
                  >
                    {mode === 'recover' ? 'New 4-Digit PIN' : '4-Digit PIN'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-amber-200 cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showPin ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                <input
                  id="auth-pin-input"
                  data-testid="auth-pin-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  autoComplete="off"
                  value={pin}
                  onChange={(e) => {
                    setPin(sanitizePinInput(e.target.value));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="••••"
                  className="w-full rounded-xl bg-slate-950/90 border border-amber-500/35 px-3.5 py-2.5 text-base font-mono font-bold tracking-[0.4em] text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
                />
              </div>

              {/* Confirm PIN (Register & Recovery) */}
              {(mode === 'register' || mode === 'recover') && (
                <div>
                  <label
                    htmlFor="auth-pin-confirm-input"
                    className="block text-[11px] font-black uppercase tracking-wider text-amber-200/90 mb-1"
                  >
                    Confirm 4-Digit PIN
                  </label>
                  <input
                    id="auth-pin-confirm-input"
                    data-testid="auth-pin-confirm-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    autoComplete="off"
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(sanitizePinInput(e.target.value));
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="••••"
                    className="w-full rounded-xl bg-slate-950/90 border border-amber-500/35 px-3.5 py-2.5 text-base font-mono font-bold tracking-[0.4em] text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
                  />
                </div>
              )}

              {/* Error Message */}
              {errorMsg && (
                <div
                  role="alert"
                  data-testid="auth-error-msg"
                  className="rounded-xl bg-rose-950/60 border border-rose-500/50 px-3 py-2 text-xs text-rose-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Submit Button */}
              <ArenaButton
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                disabled={isSubmitBlockedByTag}
                loading={isSubmitting}
                data-testid="auth-submit-btn"
                leftIcon={
                  mode === 'register' ? (
                    <UserPlus className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )
                }
              >
                {mode === 'register'
                  ? 'Create Operator Account'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Reset PIN'}
              </ArenaButton>

              <div className="flex items-center justify-between pt-1 text-xs gap-2">
                {mode !== 'recover' ? (
                  <button
                    type="button"
                    data-testid="auth-forgot-pin-btn"
                    disabled={isSubmitting}
                    onClick={() => switchMode('recover')}
                    className="text-amber-300/90 hover:text-amber-200 font-semibold underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Forgot PIN?
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">PINs use 4 digits only.</span>
                )}

                <button
                  type="button"
                  data-testid="auth-continue-offline-btn"
                  disabled={isSubmitting}
                  onClick={handleContinueOffline}
                  className="text-slate-400 hover:text-slate-200 font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Continue Offline
                </button>
              </div>
            </form>
          </>
        )}

        {step === 'recovery' && issuedRecoveryCode && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-400/50 bg-slate-950/90 p-4 text-center space-y-2">
              <div className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/80">
                One-Time Recovery Code
              </div>
              <div
                ref={recoveryCodeRef}
                data-testid="auth-recovery-code"
                className="text-xl font-mono font-black tracking-widest text-amber-200 select-all"
              >
                {issuedRecoveryCode}
              </div>
              <div className="pt-1 space-y-1.5">
                <button
                  type="button"
                  onClick={handleCopyRecoveryCode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-500/35 text-xs font-bold text-amber-200 cursor-pointer"
                >
                  {copiedRecovery ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
                {copyFallbackHint && (
                  <p className="text-[11px] text-amber-200/90 font-medium">{copyFallbackHint}</p>
                )}
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              This code is displayed only once. Keep it in a note if you ever need to reset your PIN.
            </p>

            <ArenaButton
              type="button"
              variant="primary"
              size="md"
              fullWidth
              data-testid="auth-recovery-done-btn"
              onClick={() => {
                if (pendingRecoveryConflict) {
                  setConflictEnvelopes(pendingRecoveryConflict);
                  setPendingRecoveryConflict(null);
                  setStep('conflict');
                  return;
                }
                onAuthSuccess?.(pendingRecoveryAppliedCloud);
                onClose();
              }}
            >
              Continue
            </ArenaButton>
          </div>
        )}

        {step === 'conflict' && conflictEnvelopes && localSummary && cloudSummary && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Local Browser Save */}
              <div className="rounded-xl border border-slate-700 bg-slate-950/85 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-200">
                  <HardDrive className="w-3.5 h-3.5 text-amber-300" />
                  <span>This Browser</span>
                </div>
                <dl className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <dt className="text-slate-400">Story Cleared</dt>
                    <dd className="font-mono font-bold text-slate-100">
                      {localSummary.storyEncountersCompleted}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-400">Saved Decks</dt>
                    <dd className="font-mono font-bold text-slate-100">{localSummary.deckCount}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-400">Secret Cards</dt>
                    <dd className="font-mono font-bold text-slate-100">
                      {localSummary.secretCardCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-400">Record Status</dt>
                    <dd className="font-mono font-bold text-slate-200">
                      {localSummary.hasProgress ? 'Active Save' : 'Starter'}
                    </dd>
                  </div>
                </dl>
                <div className="text-[10px] text-slate-400 pt-1">
                  Updated {formatSaveTimestamp(conflictEnvelopes.local.updatedAt)}
                </div>
              </div>

              {/* Cloud Save */}
              <div className="rounded-xl border border-amber-500/45 bg-amber-950/20 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-200">
                  <Cloud className="w-3.5 h-3.5 text-amber-400" />
                  <span>Cloud Ledger</span>
                </div>
                <dl className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <dt className="text-slate-400">Story Cleared</dt>
                    <dd className="font-mono font-bold text-amber-100">
                      {cloudSummary.storyEncountersCompleted}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-400">Saved Decks</dt>
                    <dd className="font-mono font-bold text-amber-100">{cloudSummary.deckCount}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-400">Secret Cards</dt>
                    <dd className="font-mono font-bold text-amber-100">
                      {cloudSummary.secretCardCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-400">Record Status</dt>
                    <dd className="font-mono font-bold text-amber-200">
                      {cloudSummary.hasProgress ? 'Active Save' : 'Starter'}
                    </dd>
                  </div>
                </dl>
                <div className="text-[10px] text-amber-300/75 pt-1">
                  Updated {formatSaveTimestamp(conflictEnvelopes.cloud.updatedAt)}
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                data-testid="auth-error-msg"
                className="rounded-xl bg-rose-950/60 border border-rose-500/50 px-3 py-2 text-xs text-rose-200"
              >
                {errorMsg}
              </div>
            )}

            <div className="space-y-2">
              <ArenaButton
                type="button"
                variant="primary"
                size="md"
                fullWidth
                loading={isResolvingConflict}
                onClick={() => handleResolveConflict('USE_CLOUD')}
              >
                Load Cloud Save
              </ArenaButton>
              <ArenaButton
                type="button"
                variant="secondary"
                size="md"
                fullWidth
                loading={isResolvingConflict}
                onClick={() => handleResolveConflict('UPLOAD_LOCAL')}
              >
                Keep &amp; Upload This Browser&rsquo;s Save
              </ArenaButton>
              <ArenaButton
                type="button"
                variant="utility"
                size="sm"
                fullWidth
                disabled={isResolvingConflict}
                data-testid="auth-conflict-signout-btn"
                onClick={handleCancelSignOutFromConflict}
              >
                Cancel / Sign Out
              </ArenaButton>
            </div>
          </div>
        )}
      </div>
    </ArenaModal>
  );
};
