/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-1 — Reusable Arena Modal Foundation
 *
 * Accessible dialog primitive with Escape-key dismissal, backdrop click handling,
 * focus entry & restoration, and reduced-motion-safe entrance transitions.
 */

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export type ArenaModalSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ArenaModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  footer?: React.ReactNode;
  size?: ArenaModalSize;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  showCloseButton?: boolean;
  closeLabel?: string;
  children?: React.ReactNode;
  className?: string;
}

const SIZE_CLASS: Record<ArenaModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-4xl',
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface FocusableElementLike {
  focus: () => void;
  isConnected?: boolean;
  disabled?: boolean;
  hidden?: boolean | string;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => unknown;
}

export interface ModalSurfaceLike extends FocusableElementLike {
  querySelectorAll: (selector: string) => Iterable<FocusableElementLike> | ArrayLike<FocusableElementLike>;
  contains: (node: Node | null) => boolean;
}

export interface ModalDocumentLike {
  activeElement: unknown;
}

export interface ModalWindowLike {
  addEventListener: (type: 'keydown', listener: (event: KeyboardEvent) => void) => void;
  removeEventListener: (type: 'keydown', listener: (event: KeyboardEvent) => void) => void;
  getComputedStyle?: (el: Element) => { display: string; visibility: string };
}

function isElementVisibleAndFocusable(el: FocusableElementLike, win?: ModalWindowLike): boolean {
  if (el.disabled) return false;
  if (el.hidden) return false;
  if (el.getAttribute?.('aria-hidden') === 'true') return false;
  if (el.getAttribute?.('disabled') !== null && el.getAttribute?.('disabled') !== undefined) {
    return false;
  }
  if (el.closest && el.closest('[hidden], [aria-hidden="true"]')) {
    return false;
  }
  if (win?.getComputedStyle && typeof Element !== 'undefined' && el instanceof Element) {
    const computed = win.getComputedStyle(el);
    if (computed.display === 'none' || computed.visibility === 'hidden') {
      return false;
    }
  }
  return true;
}

export function getFocusableModalElements(
  surface: ModalSurfaceLike,
  win?: ModalWindowLike
): FocusableElementLike[] {
  const candidates = Array.from(surface.querySelectorAll(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => isElementVisibleAndFocusable(el, win));
}

export interface ArenaModalFocusManagerOptions {
  surface: ModalSurfaceLike;
  closeOnEscape: boolean;
  onCloseRef: { current: () => void };
  doc?: ModalDocumentLike;
  win?: ModalWindowLike;
}

/**
 * Production focus-trap and Escape lifecycle controller attached by ArenaModal
 * while open. Keeps keyboard Tab/Shift+Tab contained inside the dialog,
 * invokes the latest onCloseRef callback on Escape, and restores trigger focus
 * on cleanup.
 */
export function attachArenaModalFocusManager({
  surface,
  closeOnEscape,
  onCloseRef,
  doc = typeof document !== 'undefined' ? document : undefined,
  win = typeof window !== 'undefined' ? window : undefined,
}: ArenaModalFocusManagerOptions): () => void {
  const active = doc?.activeElement;
  const previousFocus: FocusableElementLike | null =
    active && typeof (active as FocusableElementLike).focus === 'function'
      ? (active as FocusableElementLike)
      : null;

  surface.focus();

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      if (closeOnEscape) {
        event.stopPropagation();
        onCloseRef.current();
      }
      return;
    }

    if (event.key !== 'Tab') return;

    const focusables = getFocusableModalElements(surface, win);
    if (focusables.length === 0) {
      event.preventDefault();
      surface.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const currentActive = doc?.activeElement;
    const isInsideDialog = currentActive === surface || surface.contains((currentActive as Node | null) ?? null);

    if (!isInsideDialog) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }

    if (event.shiftKey) {
      if (currentActive === first || currentActive === surface) {
        event.preventDefault();
        last.focus();
      }
      return;
    }

    if (currentActive === last) {
      event.preventDefault();
      first.focus();
    }
  };

  win?.addEventListener('keydown', handleKeyDown);

  return () => {
    win?.removeEventListener('keydown', handleKeyDown);
    if (previousFocus && previousFocus.isConnected !== false) {
      previousFocus.focus();
    }
  };
}

export const ArenaModal: React.FC<ArenaModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  icon,
  footer,
  size = 'lg',
  closeOnBackdropClick = true,
  closeOnEscape = true,
  showCloseButton = true,
  closeLabel = 'Close dialog',
  children,
  className = '',
}) => {
  const titleId = useId();
  const descriptionId = useId();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || !surfaceRef.current) return;
    return attachArenaModalFocusManager({
      surface: surfaceRef.current,
      closeOnEscape,
      onCloseRef,
    });
  }, [isOpen, closeOnEscape]);

  if (!isOpen) return null;

  return (
    <div
      className="bw-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      {/* Backdrop dismissal layer */}
      <div
        className="absolute inset-0"
        aria-hidden="true"
        onClick={closeOnBackdropClick ? onClose : undefined}
      />

      {/* Dialog surface */}
      <div
        ref={surfaceRef}
        tabIndex={-1}
        style={{
          borderRadius: 'var(--bw-radius-panel)',
          backgroundImage:
            'linear-gradient(180deg, var(--bw-surface-timber-900) 0%, var(--bw-surface-iron-900) 26%, var(--bw-surface-iron-950) 100%)',
          border: '1.5px solid var(--bw-border-brass-strong)',
          boxShadow: 'var(--bw-shadow-modal)',
          color: 'var(--bw-text-primary)',
        }}
        className={[
          'bw-modal-surface relative z-10 w-full max-h-[90vh] flex flex-col overflow-hidden focus:outline-none',
          SIZE_CLASS[size],
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {/* Header */}
        <header
          className="relative bw-modal-header-catchlight flex items-start justify-between gap-3 px-5 py-4 border-b shrink-0"
          style={{ borderColor: 'var(--bw-divider-subtle)' }}
        >
          <div className="flex items-start gap-3 min-w-0">
            {icon && (
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: 'rgba(185, 139, 58, 0.16)',
                  borderColor: 'var(--bw-border-brass)',
                  color: 'var(--bw-brass-bright)',
                }}
                aria-hidden="true"
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="bw-font-display text-base sm:text-lg font-bold tracking-[0.06em] uppercase"
                style={{ color: 'var(--bw-text-primary)' }}
              >
                {title}
              </h2>
              {description && (
                <p
                  id={descriptionId}
                  className="text-xs mt-1 leading-relaxed"
                  style={{ color: 'var(--bw-text-secondary)' }}
                >
                  {description}
                </p>
              )}
            </div>
          </div>

          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="bw-btn bw-btn-utility w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </header>

        {/* Scrollable Content Body */}
        <div className="px-5 py-4 overflow-y-auto flex-1">{children}</div>

        {/* Optional Footer Actions */}
        {footer && (
          <footer
            className="px-5 py-3.5 border-t flex items-center justify-end gap-3 shrink-0"
            style={{
              borderColor: 'var(--bw-divider-subtle)',
              backgroundColor: 'rgba(8, 10, 15, 0.55)',
            }}
          >
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
};
