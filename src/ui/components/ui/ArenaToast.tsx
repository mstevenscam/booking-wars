/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2A — Reusable Arena Toast Primitive
 *
 * Consistent brass-and-iron notification presentation supporting success,
 * error, warning, and neutral variants with accessible live-region semantics
 * and optional dismiss action. Positioning is controlled by the parent layout.
 */

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ArenaToastVariant = 'success' | 'error' | 'warning' | 'neutral';

export interface ArenaToastProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  variant?: ArenaToastVariant;
  title: React.ReactNode;
  message?: React.ReactNode;
  icon?: React.ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
}

interface ToastVariantConfig {
  borderColor: string;
  accentColor: string;
  iconBg: string;
  defaultIcon: React.ReactNode;
}

const VARIANT_CONFIG: Record<ArenaToastVariant, ToastVariantConfig> = {
  success: {
    borderColor: 'rgba(110, 231, 183, 0.45)',
    accentColor: 'var(--bw-emerald-bright)',
    iconBg: 'var(--bw-emerald-deep)',
    defaultIcon: <CheckCircle2 className="w-4 h-4" aria-hidden="true" />,
  },
  error: {
    borderColor: 'var(--bw-border-crimson)',
    accentColor: 'var(--bw-crimson-bright)',
    iconBg: 'var(--bw-crimson-deep)',
    defaultIcon: <AlertCircle className="w-4 h-4" aria-hidden="true" />,
  },
  warning: {
    borderColor: 'var(--bw-border-brass-strong)',
    accentColor: 'var(--bw-brass-bright)',
    iconBg: 'rgba(122, 87, 31, 0.36)',
    defaultIcon: <AlertTriangle className="w-4 h-4" aria-hidden="true" />,
  },
  neutral: {
    borderColor: 'var(--bw-border-brass)',
    accentColor: 'var(--bw-cobalt-bright)',
    iconBg: 'var(--bw-cobalt-deep)',
    defaultIcon: <Info className="w-4 h-4" aria-hidden="true" />,
  },
};

export const ArenaToast: React.FC<ArenaToastProps> = ({
  variant = 'neutral',
  title,
  message,
  icon,
  onDismiss,
  dismissLabel = 'Dismiss notification',
  className = '',
  style,
  role,
  ...rest
}) => {
  const config = VARIANT_CONFIG[variant];
  const computedRole = role ?? (variant === 'error' ? 'alert' : 'status');
  const computedLive = rest['aria-live'] ?? (variant === 'error' ? 'assertive' : 'polite');

  return (
    <div
      {...rest}
      role={computedRole}
      aria-live={computedLive}
      aria-atomic="true"
      data-variant={variant}
      style={{
        backgroundColor: 'var(--bw-surface-glass-strong)',
        borderColor: config.borderColor,
        borderRadius: 'var(--bw-radius-panel)',
        boxShadow: 'var(--bw-shadow-panel)',
        color: 'var(--bw-text-primary)',
        fontFamily: 'var(--bw-font-ui)',
        ...style,
      }}
      className={[
        'flex items-start gap-3 px-4 py-3 border backdrop-blur-md max-w-md w-full',
        'transition-opacity duration-150 motion-reduce:transition-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5"
        style={{
          backgroundColor: config.iconBg,
          color: config.accentColor,
        }}
        aria-hidden="true"
      >
        {icon ?? config.defaultIcon}
      </span>

      <div className="min-w-0 flex-1">
        <p
          className="text-xs sm:text-sm font-bold tracking-[0.02em] leading-snug"
          style={{ color: 'var(--bw-text-primary)' }}
        >
          {title}
        </p>
        {message && (
          <p
            className="text-xs mt-0.5 leading-relaxed"
            style={{ color: 'var(--bw-text-secondary)' }}
          >
            {message}
          </p>
        )}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          style={{ color: 'var(--bw-text-muted)' }}
          className={[
            'shrink-0 p-1 rounded-md cursor-pointer',
            'transition-colors duration-150 motion-reduce:transition-none',
            'hover:text-[var(--bw-text-primary)] hover:bg-white/[0.06]',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)]',
          ].join(' ')}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
