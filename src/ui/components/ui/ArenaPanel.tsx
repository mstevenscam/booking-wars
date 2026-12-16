/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-1 — Reusable Arena Panel Primitive
 *
 * Dark iron, cathedral timber, and translucent glass surface container
 * supporting optional title, description, header/footer slots, and emphasis states.
 */

import React from 'react';

export type ArenaPanelVariant = 'iron' | 'glass' | 'timber' | 'elevated';
export type ArenaPanelPadding = 'none' | 'sm' | 'md' | 'lg';

export interface ArenaPanelProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  as?: 'section' | 'div' | 'aside' | 'article';
  variant?: ArenaPanelVariant;
  padding?: ArenaPanelPadding;
  title?: React.ReactNode;
  description?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  selected?: boolean;
  emphasized?: boolean;
  bodyClassName?: string;
}

const PADDING_CLASS: Record<ArenaPanelPadding, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

const VARIANT_STYLES: Record<ArenaPanelVariant, React.CSSProperties> = {
  iron: {
    backgroundImage:
      'linear-gradient(180deg, var(--bw-surface-iron-900) 0%, var(--bw-surface-iron-950) 100%)',
    borderColor: 'var(--bw-border-iron)',
    boxShadow: 'var(--bw-shadow-panel)',
  },
  glass: {
    backgroundColor: 'var(--bw-surface-glass)',
    borderColor: 'var(--bw-border-brass)',
    boxShadow: 'var(--bw-shadow-panel)',
  },
  timber: {
    backgroundImage:
      'linear-gradient(180deg, var(--bw-surface-timber-800) 0%, var(--bw-surface-timber-900) 45%, var(--bw-surface-iron-950) 100%)',
    borderColor: 'var(--bw-border-brass)',
    boxShadow: 'var(--bw-shadow-panel)',
  },
  elevated: {
    backgroundImage:
      'linear-gradient(180deg, var(--bw-surface-iron-800) 0%, var(--bw-surface-iron-950) 100%)',
    borderColor: 'var(--bw-border-brass-strong)',
    boxShadow: 'var(--bw-shadow-modal)',
  },
};

export const ArenaPanel: React.FC<ArenaPanelProps> = ({
  as = 'section',
  variant = 'iron',
  padding = 'md',
  title,
  description,
  headerActions,
  footer,
  selected = false,
  emphasized = false,
  bodyClassName = '',
  className = '',
  style,
  children,
  ...rest
}) => {
  const Tag = as;
  const hasHeader = Boolean(title || description || headerActions);

  const emphasisStyle: React.CSSProperties =
    selected || emphasized
      ? {
          borderColor: 'var(--bw-border-brass-strong)',
          boxShadow: '0 0 0 1px var(--bw-border-brass), var(--bw-shadow-panel)',
        }
      : {};

  return (
    <Tag
      {...rest}
      data-selected={selected || undefined}
      style={{
        borderRadius: 'var(--bw-radius-panel)',
        color: 'var(--bw-text-primary)',
        ...VARIANT_STYLES[variant],
        ...emphasisStyle,
        ...style,
      }}
      className={[
        'relative border',
        variant === 'glass' ? 'backdrop-blur-md' : '',
        variant === 'elevated' || variant === 'timber' ? 'bw-panel-catchlight' : '',
        PADDING_CLASS[padding],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {hasHeader && (
        <header
          className="flex items-start justify-between gap-3 pb-3 mb-3 border-b"
          style={{ borderColor: 'var(--bw-divider-subtle)' }}
        >
          <div className="min-w-0">
            {title && (
              <h2
                className="bw-font-display text-sm sm:text-base font-bold tracking-[0.06em] uppercase"
                style={{ color: 'var(--bw-text-primary)' }}
              >
                {title}
              </h2>
            )}
            {description && (
              <p
                className="text-xs mt-1 leading-relaxed"
                style={{ color: 'var(--bw-text-secondary)' }}
              >
                {description}
              </p>
            )}
          </div>
          {headerActions && <div className="shrink-0">{headerActions}</div>}
        </header>
      )}

      <div className={bodyClassName || undefined}>{children}</div>

      {footer && (
        <footer
          className="pt-3 mt-4 border-t flex items-center justify-end gap-2.5"
          style={{ borderColor: 'var(--bw-divider-subtle)' }}
        >
          {footer}
        </footer>
      )}
    </Tag>
  );
};
