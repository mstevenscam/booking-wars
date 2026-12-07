/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2A — Reusable Arena Toggle Primitive
 *
 * Accessible switch control (role="switch", aria-checked) with dark-iron track,
 * restrained aged-brass active state, visible focus ring, and keyboard activation.
 * Persistence remains the responsibility of the parent screen.
 */

import React, { useId } from 'react';

export interface ArenaToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
}

export function handleArenaToggleKeyDown(
  event: Pick<React.KeyboardEvent<HTMLButtonElement>, 'key' | 'preventDefault'>,
  checked: boolean,
  disabled: boolean,
  onChange: (checked: boolean) => void
): boolean {
  if (disabled) return false;
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    onChange(!checked);
    return true;
  }
  return false;
}

export const ArenaToggle: React.FC<ArenaToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
  ariaLabel,
  className = '',
}) => {
  const generatedId = useId();
  const switchId = id ?? generatedId;
  const labelId = `${switchId}-label`;
  const descriptionId = `${switchId}-description`;

  const handleToggle = () => {
    if (disabled) return;
    onChange(!checked);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    handleArenaToggleKeyDown(event, checked, disabled, onChange);
  };

  return (
    <div
      data-checked={checked ? 'true' : 'false'}
      data-disabled={disabled ? 'true' : undefined}
      className={[
        'flex items-center justify-between gap-4',
        disabled ? 'opacity-50' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="min-w-0 flex-1">
        <label
          id={labelId}
          htmlFor={switchId}
          className={[
            'block text-sm font-semibold leading-snug',
            disabled ? 'cursor-not-allowed' : 'cursor-pointer',
          ].join(' ')}
          style={{ color: 'var(--bw-text-primary)' }}
        >
          {label}
        </label>
        {description && (
          <p
            id={descriptionId}
            className="text-xs mt-0.5 leading-relaxed"
            style={{ color: 'var(--bw-text-secondary)' }}
          >
            {description}
          </p>
        )}
      </div>

      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : labelId}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        style={{
          backgroundColor: checked
            ? 'rgba(185, 139, 58, 0.38)'
            : 'var(--bw-surface-iron-950)',
          borderColor: checked
            ? 'var(--bw-border-brass-strong)'
            : 'var(--bw-border-iron)',
          boxShadow: checked
            ? 'inset 0 1px 2px rgba(0, 0, 0, 0.45), 0 0 10px rgba(185, 139, 58, 0.18)'
            : 'inset 0 2px 4px rgba(0, 0, 0, 0.65)',
        }}
        className={[
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5',
          'transition-colors duration-150 motion-reduce:transition-none',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)]',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        ].join(' ')}
      >
        <span
          aria-hidden="true"
          style={{
            backgroundColor: checked ? 'var(--bw-brass-bright)' : 'var(--bw-text-muted)',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.65)',
          }}
          className={[
            'pointer-events-none inline-block h-4 w-4 rounded-full',
            'transition-transform duration-150 motion-reduce:transition-none',
            checked ? 'translate-x-5' : 'translate-x-0',
          ].join(' ')}
        />
      </button>
    </div>
  );
};
