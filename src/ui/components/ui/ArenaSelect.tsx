/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2A — Reusable Arena Select Primitive
 *
 * Accessible native <select> styled with dark-iron surfaces, aged-brass focus
 * indicators, disabled/invalid states, and clear selected vs unselected states.
 */

import React, { useId } from 'react';
import { ChevronDown } from 'lucide-react';

export type ArenaSelectSize = 'sm' | 'md' | 'lg';

export interface ArenaSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ArenaSelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange' | 'size'> {
  value: string;
  onChange: (value: string, event: React.ChangeEvent<HTMLSelectElement>) => void;
  options: ReadonlyArray<ArenaSelectOption>;
  placeholder?: string;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | boolean;
  size?: ArenaSelectSize;
  containerClassName?: string;
}

const SIZE_CLASS: Record<ArenaSelectSize, string> = {
  sm: 'h-8 pl-2.5 pr-8 text-xs',
  md: 'h-10 pl-3 pr-9 text-sm',
  lg: 'h-11 pl-3.5 pr-10 text-sm sm:text-base',
};

export function dispatchArenaSelectChange(
  event: React.ChangeEvent<HTMLSelectElement>,
  disabled: boolean,
  onChange: (value: string, event: React.ChangeEvent<HTMLSelectElement>) => void
): boolean {
  if (disabled) return false;
  onChange(event.target.value, event);
  return true;
}

export const ArenaSelect = React.forwardRef<HTMLSelectElement, ArenaSelectProps>(
  (
    {
      value,
      onChange,
      options,
      placeholder,
      label,
      hint,
      error,
      size = 'md',
      disabled = false,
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
    const selectId = id ?? generatedId;
    const hintId = `${selectId}-hint`;
    const errorId = `${selectId}-error`;

    const isInvalid = Boolean(error);
    const errorMessage = typeof error === 'string' && error.length > 0 ? error : undefined;
    const hasSelection = value !== '' && options.some((opt) => opt.value === value);

    const describedByParts = [
      ariaDescribedBy,
      errorMessage ? errorId : undefined,
      hint ? hintId : undefined,
    ].filter(Boolean);
    const computedDescribedBy = describedByParts.length > 0 ? describedByParts.join(' ') : undefined;

    const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
      dispatchArenaSelectChange(event, disabled, onChange);
    };

    return (
      <div className={['flex flex-col gap-1.5 w-full min-w-0', containerClassName].filter(Boolean).join(' ')}>
        {label && (
          <label
            htmlFor={selectId}
            className="text-xs font-bold uppercase tracking-[0.08em]"
            style={{ color: isInvalid ? 'var(--bw-crimson-bright)' : 'var(--bw-text-secondary)' }}
          >
            {label}
          </label>
        )}

        <div className="relative w-full min-w-0">
          <select
            {...rest}
            ref={ref}
            id={selectId}
            value={value}
            disabled={disabled}
            data-has-selection={hasSelection ? 'true' : 'false'}
            aria-invalid={isInvalid || undefined}
            aria-describedby={computedDescribedBy}
            onChange={handleChange}
            style={{
              backgroundColor: 'var(--bw-surface-iron-950)',
              backgroundImage: 'none',
              appearance: 'none',
              WebkitAppearance: 'none',
              MozAppearance: 'none',
              borderColor: isInvalid
                ? 'var(--bw-border-crimson)'
                : hasSelection
                  ? 'var(--bw-border-brass)'
                  : 'var(--bw-border-iron)',
              borderRadius: 'var(--bw-radius-button)',
              color: hasSelection ? 'var(--bw-text-primary)' : 'var(--bw-text-muted)',
              fontFamily: 'var(--bw-font-ui)',
              boxShadow: 'inset 0 1px 3px rgba(0, 0, 0, 0.55)',
              ...style,
            }}
            className={[
              'w-full appearance-none pr-8 border transition-colors duration-150 motion-reduce:transition-none',
              SIZE_CLASS[size],
              isInvalid
                ? 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring-danger)] focus-visible:border-[var(--bw-crimson-bright)]'
                : 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] focus-visible:border-[var(--bw-border-brass-strong)]',
              disabled
                ? 'opacity-50 cursor-not-allowed'
                : 'cursor-pointer hover:border-[var(--bw-border-brass-strong)]',
              className,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {placeholder !== undefined && (
              <option value="" disabled style={{ backgroundColor: '#0e121a', color: '#8b95a7' }}>
                {placeholder}
              </option>
            )}
            {options.map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                style={{
                  backgroundColor: '#0e121a',
                  color: option.disabled ? '#8b95a7' : '#f1e9d8',
                }}
              >
                {option.label}
              </option>
            ))}
          </select>

          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center"
            style={{ color: hasSelection ? 'var(--bw-brass-bright)' : 'var(--bw-text-muted)' }}
          >
            <ChevronDown className="w-4 h-4" />
          </span>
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

ArenaSelect.displayName = 'ArenaSelect';
