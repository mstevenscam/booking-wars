/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2A — Reusable Arena Filter Group & Arena Tabs Primitives
 *
 * ArenaFilterGroup: Wrapping segmented filter bar (aged brass active, dark iron inactive).
 * ArenaTabs: Brass-underlined accessible tab navigation with keyboard arrow/Home/End support.
 */

import React, { useId } from 'react';

export interface ArenaFilterOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  count?: number;
  disabled?: boolean;
  ariaLabel?: string;
}

export interface ArenaFilterGroupProps<T extends string = string> {
  options: ReadonlyArray<ArenaFilterOption<T>>;
  value: T;
  onChange: (value: T) => void;
  label?: React.ReactNode;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const FILTER_SIZE_CLASS: Record<'sm' | 'md', string> = {
  sm: 'px-2.5 py-1 text-xs',
  md: 'px-3.5 py-1.5 text-xs sm:text-sm',
};

export function selectArenaFilterOption<T extends string>(
  option: Pick<ArenaFilterOption<T>, 'value' | 'disabled'>,
  onChange: (value: T) => void
): boolean {
  if (option.disabled) return false;
  onChange(option.value);
  return true;
}

export function ArenaFilterGroup<T extends string = string>({
  options,
  value,
  onChange,
  label,
  ariaLabel,
  size = 'sm',
  className = '',
}: ArenaFilterGroupProps<T>): React.ReactElement {
  const labelId = useId();

  return (
    <div className={['flex flex-col gap-1.5 min-w-0 max-w-full', className].filter(Boolean).join(' ')}>
      {label && (
        <span
          id={labelId}
          className="text-[11px] font-bold uppercase tracking-[0.08em]"
          style={{ color: 'var(--bw-text-muted)' }}
        >
          {label}
        </span>
      )}

      <div
        role="group"
        aria-label={ariaLabel}
        aria-labelledby={!ariaLabel && label ? labelId : undefined}
        style={{
          backgroundColor: 'var(--bw-surface-obsidian)',
          borderColor: 'var(--bw-border-iron)',
          borderRadius: 'var(--bw-radius-button)',
        }}
        className="flex flex-wrap items-center gap-1 p-1 border max-w-full min-w-0"
      >
        {options.map((option) => {
          const isSelected = option.value === value;
          const isDisabled = Boolean(option.disabled);

          return (
            <button
              key={option.value}
              type="button"
              disabled={isDisabled}
              aria-pressed={isSelected}
              aria-label={option.ariaLabel}
              data-active={isSelected ? 'true' : 'false'}
              onClick={() => {
                selectArenaFilterOption(option, onChange);
              }}
              style={{
                borderRadius: 'var(--bw-radius-badge)',
                backgroundColor: isSelected
                  ? 'rgba(185, 139, 58, 0.24)'
                  : 'var(--bw-surface-iron-950)',
                borderColor: isSelected
                  ? 'var(--bw-border-brass-strong)'
                  : 'transparent',
                color: isSelected
                  ? 'var(--bw-brass-bright)'
                  : 'var(--bw-text-secondary)',
                boxShadow: isSelected ? 'inset 0 1px 0 rgba(255, 244, 214, 0.16)' : undefined,
              }}
              className={[
                'inline-flex items-center gap-1.5 border font-semibold transition-colors duration-150 motion-reduce:transition-none select-none',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)]',
                FILTER_SIZE_CLASS[size],
                isDisabled
                  ? 'opacity-45 cursor-not-allowed'
                  : isSelected
                    ? 'cursor-pointer'
                    : 'cursor-pointer hover:text-[var(--bw-text-primary)] hover:border-[var(--bw-border-iron)]',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span>{option.label}</span>
              {option.count !== undefined && (
                <span
                  className="bw-font-mono text-[10px] opacity-80"
                  style={{ color: isSelected ? 'var(--bw-brass-bright)' : 'var(--bw-text-muted)' }}
                >
                  {option.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   ARENA TABS — Brass-Underlined Accessible Tab Navigation
   ============================================================================ */

export interface ArenaTabOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  count?: number;
  icon?: React.ReactNode;
  disabled?: boolean;
  controls?: string;
}

export interface ArenaTabsProps<T extends string = string> {
  tabs: ReadonlyArray<ArenaTabOption<T>>;
  activeTab: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Pure keyboard navigation resolver for ArenaTabs (ArrowRight, ArrowLeft, Home, End).
 * Skips disabled tabs and wraps cleanly around the enabled tab list.
 */
export function resolveNextArenaTab<T extends string>(
  tabs: ReadonlyArray<Pick<ArenaTabOption<T>, 'value' | 'disabled'>>,
  currentValue: T,
  key: string
): T | null {
  const enabledTabs = tabs.filter((tab) => !tab.disabled);
  if (enabledTabs.length === 0) return null;

  if (key === 'Home') {
    return enabledTabs[0].value;
  }
  if (key === 'End') {
    return enabledTabs[enabledTabs.length - 1].value;
  }

  const currentIdx = enabledTabs.findIndex((tab) => tab.value === currentValue);
  if (key === 'ArrowRight') {
    const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % enabledTabs.length;
    return enabledTabs[nextIdx].value;
  }
  if (key === 'ArrowLeft') {
    const prevIdx =
      currentIdx < 0
        ? enabledTabs.length - 1
        : (currentIdx - 1 + enabledTabs.length) % enabledTabs.length;
    return enabledTabs[prevIdx].value;
  }

  return null;
}

export function ArenaTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
  className = '',
}: ArenaTabsProps<T>): React.ReactElement {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentValue: T) => {
    const nextValue = resolveNextArenaTab(tabs, currentValue, event.key);
    if (nextValue === null) return;
    event.preventDefault();
    if (nextValue !== activeTab) {
      onChange(nextValue);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      style={{ borderColor: 'var(--bw-divider-subtle)' }}
      className={['flex flex-wrap items-end gap-1 border-b max-w-full min-w-0', className]
        .filter(Boolean)
        .join(' ')}
    >
      {tabs.map((tab) => {
        const isActive = tab.value === activeTab;
        const isDisabled = Boolean(tab.disabled);

        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            disabled={isDisabled}
            aria-selected={isActive}
            aria-controls={tab.controls}
            tabIndex={isActive ? 0 : -1}
            data-active={isActive ? 'true' : 'false'}
            onClick={() => {
              if (isDisabled) return;
              onChange(tab.value);
            }}
            onKeyDown={(event) => handleKeyDown(event, tab.value)}
            style={{
              borderBottomColor: isActive ? 'var(--bw-brass-bright)' : 'transparent',
              color: isActive ? 'var(--bw-brass-bright)' : 'var(--bw-text-secondary)',
              backgroundColor: isActive ? 'rgba(185, 139, 58, 0.1)' : 'transparent',
            }}
            className={[
              'inline-flex items-center gap-2 px-3.5 py-2.5 -mb-px border-b-2 text-xs sm:text-sm font-bold uppercase tracking-[0.06em] rounded-t-md',
              'transition-colors duration-150 motion-reduce:transition-none select-none',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)]',
              isDisabled
                ? 'opacity-40 cursor-not-allowed'
                : isActive
                  ? 'cursor-pointer'
                  : 'cursor-pointer hover:text-[var(--bw-text-primary)] hover:bg-white/[0.03]',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {tab.icon && (
              <span className="inline-flex items-center shrink-0" aria-hidden="true">
                {tab.icon}
              </span>
            )}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className="bw-font-mono text-[11px] px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: isActive
                    ? 'rgba(185, 139, 58, 0.22)'
                    : 'rgba(26, 32, 45, 0.75)',
                  color: isActive ? 'var(--bw-brass-bright)' : 'var(--bw-text-muted)',
                }}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
