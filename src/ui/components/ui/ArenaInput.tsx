/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2A — Reusable Arena Input Primitive
 *
 * Dark-iron recessed text/search input with aged-brass focus styling,
 * accessible labeling, optional leading/trailing adornments, and
 * disabled/invalid state support.
 */

import React, { useId } from 'react';

export type ArenaInputSize = 'sm' | 'md' | 'lg';

export interface ArenaInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'size'> {
  value: string;
  onChange: (value: string, event: React.ChangeEvent<HTMLInputElement>) => void;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | boolean;
  size?: ArenaInputSize;
  leadingContent?: React.ReactNode;
  trailingContent?: React.ReactNode;
  containerClassName?: string;
}

const SIZE_CLASS: Record<ArenaInputSize, string> = {
  sm: 'h-8 text-xs',
  md: 'h-10 text-sm',
  lg: 'h-11 text-sm sm:text-base',
};

const INPUT_PADDING_CLASS: Record<ArenaInputSize, string> = {
  sm: 'px-2.5',
  md: 'px-3',
  lg: 'px-3.5',
};

export function dispatchArenaInputChange(
  event: React.ChangeEvent<HTMLInputElement>,
  disabled: boolean,
  onChange: (value: string, event: React.ChangeEvent<HTMLInputElement>) => void
): boolean {
  if (disabled) return false;
  onChange(event.target.value, event);
  return true;
}

export const ArenaInput = React.forwardRef<HTMLInputElement, ArenaInputProps>(
  (
    {
      value,
      onChange,
      label,
      hint,
      error,
      size = 'md',
      leadingContent,
      trailingContent,
      disabled = false,
      type = 'text',
      id,
      className = '',
      containerClassName = '',
      style,
      'aria-describedby': ariaDescribedBy,
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;

    const isInvalid = Boolean(error);
    const errorMessage = typeof error === 'string' && error.length > 0 ? error : undefined;

    const describedByParts = [
      ariaDescribedBy,
      errorMessage ? errorId : undefined,
      hint ? hintId : undefined,
    ].filter(Boolean);
    const computedDescribedBy = describedByParts.length > 0 ? describedByParts.join(' ') : undefined;

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      dispatchArenaInputChange(event, disabled, onChange);
    };

    return (
      <div className={['flex flex-col gap-1.5 w-full min-w-0', containerClassName].filter(Boolean).join(' ')}>
        {label && (
          <label
            htmlFor={inputId}
            className="text-xs font-bold uppercase tracking-[0.08em]"
            style={{ color: isInvalid ? 'var(--bw-crimson-bright)' : 'var(--bw-text-secondary)' }}
          >
            {label}
          </label>
        )}

        <div
          data-invalid={isInvalid ? 'true' : undefined}
          data-disabled={disabled ? 'true' : undefined}
          style={{
            backgroundColor: 'var(--bw-surface-obsidian)',
            borderColor: isInvalid ? 'var(--bw-border-crimson)' : 'var(--bw-border-iron)',
            borderRadius: 'var(--bw-radius-button)',
            boxShadow: 'inset 0 2px 5px rgba(0, 0, 0, 0.65)',
          }}
          className={[
            'flex items-center w-full border transition-colors duration-150 motion-reduce:transition-none',
            SIZE_CLASS[size],
            isInvalid
              ? 'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--bw-focus-ring-danger)] focus-within:border-[var(--bw-crimson-bright)]'
              : 'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--bw-focus-ring)] focus-within:border-[var(--bw-border-brass-strong)]',
            disabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-[var(--bw-border-brass)]',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {leadingContent && (
            <span
              className="pl-3 pr-1 inline-flex items-center shrink-0"
              style={{ color: 'var(--bw-text-muted)' }}
            >
              {leadingContent}
            </span>
          )}

          <input
            {...rest}
            ref={ref}
            id={inputId}
            type={type}
            value={value}
            disabled={disabled}
            aria-invalid={isInvalid || undefined}
            aria-describedby={computedDescribedBy}
            onChange={handleChange}
            style={{
              color: 'var(--bw-text-primary)',
              fontFamily: 'var(--bw-font-ui)',
              ...style,
            }}
            className={[
              'w-full h-full min-w-0 bg-transparent border-0 focus:outline-none placeholder:text-[var(--bw-text-muted)]',
              leadingContent ? 'pl-1.5' : INPUT_PADDING_CLASS[size],
              trailingContent ? 'pr-1.5' : INPUT_PADDING_CLASS[size],
              disabled ? 'cursor-not-allowed' : '',
              className,
            ]
              .filter(Boolean)
              .join(' ')}
          />

          {trailingContent && (
            <span
              className="pl-1 pr-2.5 inline-flex items-center shrink-0"
              style={{ color: 'var(--bw-text-muted)' }}
            >
              {trailingContent}
            </span>
          )}
        </div>

        {errorMessage && (
          <p
            id={errorId}
            role="alert"
            className="text-xs leading-snug"
            style={{ color: 'var(--bw-crimson-bright)' }}
          >
            {errorMessage}
          </p>
        )}

        {hint && (
          <p
            id={hintId}
            className="text-xs leading-snug"
            style={{ color: 'var(--bw-text-muted)' }}
          >
            {hint}
          </p>
        )}
      </div>
    );
  }
);

ArenaInput.displayName = 'ArenaInput';
