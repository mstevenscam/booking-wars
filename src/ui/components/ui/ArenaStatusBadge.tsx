/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-1 — Reusable Arena Status Badge Primitive
 *
 * Compact, high-contrast semantic status indicator aligned with the
 * Forged Iron, Aged Brass, Cobalt, and Crimson palette.
 */

import React from 'react';

export type ArenaStatusVariant =
  | 'active'
  | 'inactive'
  | 'success'
  | 'warning'
  | 'error'
  | 'neutral'
  | 'cobalt'
  | 'crimson';

export interface ArenaStatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  status?: ArenaStatusVariant;
  icon?: React.ReactNode;
  showDot?: boolean;
}

const STATUS_STYLE: Record<ArenaStatusVariant, React.CSSProperties> = {
  active: {
    backgroundColor: 'rgba(185, 139, 58, 0.2)',
    borderColor: 'var(--bw-border-brass-strong)',
    color: 'var(--bw-brass-bright)',
  },
  inactive: {
    backgroundColor: 'rgba(26, 32, 45, 0.72)',
    borderColor: 'var(--bw-border-iron)',
    color: 'var(--bw-text-muted)',
  },
  success: {
    backgroundColor: 'var(--bw-emerald-deep)',
    borderColor: 'rgba(110, 231, 183, 0.45)',
    color: 'var(--bw-emerald-bright)',
  },
  warning: {
    backgroundColor: 'rgba(122, 87, 31, 0.32)',
    borderColor: 'var(--bw-border-brass)',
    color: 'var(--bw-brass-bright)',
  },
  error: {
    backgroundColor: 'var(--bw-crimson-deep)',
    borderColor: 'var(--bw-border-crimson)',
    color: 'var(--bw-crimson-bright)',
  },
  neutral: {
    backgroundColor: 'rgba(18, 22, 32, 0.85)',
    borderColor: 'var(--bw-border-iron)',
    color: 'var(--bw-text-secondary)',
  },
  cobalt: {
    backgroundColor: 'var(--bw-cobalt-deep)',
    borderColor: 'rgba(96, 165, 250, 0.5)',
    color: 'var(--bw-cobalt-bright)',
  },
  crimson: {
    backgroundColor: 'var(--bw-crimson-deep)',
    borderColor: 'rgba(248, 113, 113, 0.5)',
    color: 'var(--bw-crimson-bright)',
  },
};

export const ArenaStatusBadge: React.FC<ArenaStatusBadgeProps> = ({
  status = 'neutral',
  icon,
  showDot = false,
  className = '',
  style,
  children,
  ...rest
}) => {
  return (
    <span
      {...rest}
      role={rest.role ?? 'status'}
      data-status={status}
      style={{
        borderRadius: 'var(--bw-radius-badge)',
        ...STATUS_STYLE[status],
        ...style,
      }}
      className={[
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 border text-[10px] font-black uppercase tracking-[0.08em] whitespace-nowrap',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {showDot && (
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: 'currentColor' }}
          aria-hidden="true"
        />
      )}
      {icon && (
        <span className="inline-flex items-center shrink-0" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
};
