/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-1 — Reusable Arena Button Primitive
 *
 * Theme: Forged Iron, Aged Brass & Dark Cathedral Timber.
 * Native button semantics, keyboard focus-visible ring, disabled/loading guard,
 * and optional GPU-composited M1 metallic hover gleam.
 */

import React from 'react';
import { Loader2 } from 'lucide-react';

export type ArenaButtonVariant = 'primary' | 'secondary' | 'utility' | 'destructive';
export type ArenaButtonSize = 'sm' | 'md' | 'lg';

export interface ArenaButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ArenaButtonVariant;
  size?: ArenaButtonSize;
  selected?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  gleam?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASS: Record<ArenaButtonVariant, string> = {
  primary: 'bw-btn-primary font-black uppercase tracking-[0.1em]',
  secondary: 'bw-btn-secondary font-bold uppercase tracking-[0.08em]',
  utility: 'bw-btn-utility font-semibold',
  destructive: 'bw-btn-destructive font-bold uppercase tracking-[0.06em]',
};

const SIZE_CLASS: Record<ArenaButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2.5 text-xs sm:text-sm gap-2',
  lg: 'px-5 py-3 text-sm sm:text-base gap-2.5',
};

export const ArenaButton: React.FC<ArenaButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  selected = false,
  loading = false,
  fullWidth = false,
  gleam,
  leftIcon,
  rightIcon,
  disabled = false,
  type = 'button',
  className = '',
  children,
  onClick,
  ...rest
}) => {
  const isDisabled = disabled || loading;
  const shouldGleam = (gleam ?? (variant === 'primary' || variant === 'secondary')) && !isDisabled;

  const selectedStyle: React.CSSProperties | undefined = selected
    ? {
        borderColor: 'var(--bw-border-brass-strong)',
        boxShadow: '0 0 0 1px var(--bw-border-brass-strong), var(--bw-shadow-plate)',
      }
    : undefined;

  return (
    <button
      {...rest}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-pressed={selected ? true : rest['aria-pressed']}
      onClick={isDisabled ? undefined : onClick}
      style={{ ...selectedStyle, ...rest.style }}
      className={[
        'bw-btn inline-flex items-center justify-center select-none',
        VARIANT_CLASS[variant],
        SIZE_CLASS[size],
        fullWidth ? 'w-full' : '',
        shouldGleam ? 'arena-menu-hover-gleam' : '',
        isDisabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex items-center">{leftIcon}</span>
      )}
      <span className="truncate">{children}</span>
      {!loading && rightIcon && (
        <span className="shrink-0 inline-flex items-center">{rightIcon}</span>
      )}
    </button>
  );
};
