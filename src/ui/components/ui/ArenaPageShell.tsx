/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2A — Reusable Arena Page Shell Primitive
 *
 * Provides a consistent obsidian and forged-iron page foundation with
 * restrained atmospheric depth, serif display header hierarchy, optional
 * right-aligned actions/statistics slot, and normal document scrolling.
 */

import React from 'react';

export type ArenaPageShellMaxWidth = 'md' | 'lg' | 'xl' | '2xl' | 'full';
export type ArenaPageShellDensity = 'compact' | 'comfortable' | 'spacious';

export interface ArenaPageShellProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  headerActions?: React.ReactNode;
  maxWidth?: ArenaPageShellMaxWidth;
  density?: ArenaPageShellDensity;
  headerClassName?: string;
  contentClassName?: string;
  children?: React.ReactNode;
}

const MAX_WIDTH_CLASS: Record<ArenaPageShellMaxWidth, string> = {
  md: 'max-w-3xl',
  lg: 'max-w-5xl',
  xl: 'max-w-6xl',
  '2xl': 'max-w-7xl',
  full: 'max-w-none',
};

const DENSITY_PADDING_CLASS: Record<ArenaPageShellDensity, string> = {
  compact: 'px-3 sm:px-5 lg:px-6 py-4 sm:py-5',
  comfortable: 'px-4 sm:px-6 lg:px-8 py-5 sm:py-7',
  spacious: 'px-4 sm:px-8 lg:px-10 py-6 sm:py-9',
};

const DENSITY_GAP_CLASS: Record<ArenaPageShellDensity, string> = {
  compact: 'space-y-4',
  comfortable: 'space-y-5 sm:space-y-6',
  spacious: 'space-y-6 sm:space-y-8',
};

export const ArenaPageShell: React.FC<ArenaPageShellProps> = ({
  title,
  subtitle,
  eyebrow,
  headerActions,
  maxWidth = 'xl',
  density = 'comfortable',
  className = '',
  headerClassName = '',
  contentClassName = '',
  style,
  children,
  ...rest
}) => {
  return (
    <div
      {...rest}
      data-density={density}
      data-max-width={maxWidth}
      style={{
        backgroundColor: 'var(--bw-surface-obsidian)',
        backgroundImage: [
          'radial-gradient(ellipse 80% 42% at 50% 0%, rgba(185, 139, 58, 0.09) 0%, rgba(185, 139, 58, 0.02) 48%, transparent 78%)',
          'linear-gradient(180deg, var(--bw-surface-iron-950) 0%, var(--bw-surface-obsidian) 32%, #05070b 100%)',
        ].join(', '),
        color: 'var(--bw-text-primary)',
        fontFamily: 'var(--bw-font-ui)',
        ...style,
      }}
      className={['min-h-full w-full', className].filter(Boolean).join(' ')}
    >
      {/* Subtle brass top rim hairline */}
      <div
        aria-hidden="true"
        className="h-px w-full"
        style={{
          backgroundImage:
            'linear-gradient(90deg, transparent 0%, var(--bw-border-brass) 25%, var(--bw-border-brass-strong) 50%, var(--bw-border-brass) 75%, transparent 100%)',
        }}
      />

      <div
        className={[
          'mx-auto w-full',
          MAX_WIDTH_CLASS[maxWidth],
          DENSITY_PADDING_CLASS[density],
          DENSITY_GAP_CLASS[density],
        ].join(' ')}
      >
        <header
          className={[
            'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-4 sm:pb-5 border-b',
            headerClassName,
          ]
            .filter(Boolean)
            .join(' ')}
          style={{ borderColor: 'var(--bw-divider-subtle)' }}
        >
          <div className="min-w-0 space-y-1">
            {eyebrow && (
              <p
                className="text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ color: 'var(--bw-brass-bright)' }}
              >
                {eyebrow}
              </p>
            )}
            <h1
              className="bw-font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-[0.06em] uppercase leading-tight"
              style={{ color: 'var(--bw-text-primary)' }}
            >
              {title}
            </h1>
            {subtitle && (
              <p
                className="text-xs sm:text-sm leading-relaxed max-w-2xl"
                style={{ color: 'var(--bw-text-secondary)' }}
              >
                {subtitle}
              </p>
            )}
          </div>

          {headerActions && (
            <div className="shrink-0 flex flex-wrap items-center gap-2.5">{headerActions}</div>
          )}
        </header>

        <div className={['min-w-0', contentClassName].filter(Boolean).join(' ')}>{children}</div>
      </div>
    </div>
  );
};
