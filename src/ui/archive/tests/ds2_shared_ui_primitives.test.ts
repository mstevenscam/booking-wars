/**
 * Phase DS-2A Behavioral & Contract Verification Tests
 * Validates ArenaPageShell, ArenaInput, ArenaSelect, ArenaFilterGroup,
 * ArenaTabs, ArenaToggle, and ArenaToast — including ARIA semantics,
 * controlled state rendering, disabled/invalid guards, keyboard behavior,
 * dismiss callbacks, and DS-1/DS-2 design-system rules.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { ArenaPageShell } from '../../components/ui/ArenaPageShell';
import { ArenaInput, dispatchArenaInputChange } from '../../components/ui/ArenaInput';
import { ArenaSelect, dispatchArenaSelectChange } from '../../components/ui/ArenaSelect';
import {
  ArenaFilterGroup,
  ArenaTabs,
  resolveNextArenaTab,
  selectArenaFilterOption,
} from '../../components/ui/ArenaFilterGroup';
import {
  ArenaToggle,
  handleArenaToggleKeyDown,
} from '../../components/ui/ArenaToggle';
import { ArenaToast } from '../../components/ui/ArenaToast';

/**
 * Recursively collects React elements matching a predicate from a rendered element tree.
 */
function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean
): Array<React.ReactElement<Record<string, unknown>>> {
  const results: Array<React.ReactElement<Record<string, unknown>>> = [];
  const visit = (current: React.ReactNode) => {
    if (!current || typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(visit);
      return;
    }
    if (React.isValidElement(current)) {
      const el = current as React.ReactElement<Record<string, unknown>>;
      if (predicate(el)) {
        results.push(el);
      }
      if (el.props && 'children' in el.props) {
        visit(el.props.children as React.ReactNode);
      }
    }
  };
  visit(node);
  return results;
}

/* ============================================================================
   DS2-A1 — ArenaPageShell
   ============================================================================ */

test('ArenaPageShell renders title, subtitle, eyebrow, optional headerActions, children, and responsive layout structure', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      ArenaPageShell,
      {
        title: 'Deck Builder',
        subtitle: 'Assemble a 30-card shift roster for the Booking Centre.',
        eyebrow: 'Grand Booking Arena',
        maxWidth: '2xl',
        density: 'compact',
        headerActions: React.createElement('span', { 'data-testid': 'stats-slot' }, '30 / 30 Cards'),
      },
      React.createElement('main', null, 'Roster Workbench Body')
    )
  );

  assert.ok(html.includes('<h1'), 'Must render a display <h1> title');
  assert.ok(html.includes('bw-font-display'), 'Title must use DS-1 serif display font class');
  assert.ok(html.includes('Deck Builder'));
  assert.ok(html.includes('Assemble a 30-card shift roster for the Booking Centre.'));
  assert.ok(html.includes('Grand Booking Arena'));
  assert.ok(html.includes('30 / 30 Cards'));
  assert.ok(html.includes('Roster Workbench Body'));
  assert.ok(html.includes('max-w-7xl'), 'maxWidth="2xl" must apply responsive max-w-7xl container');
  assert.ok(html.includes('sm:flex-row'), 'Header must adapt responsively from column to row');
  assert.ok(html.includes('data-density="compact"'));
  assert.ok(!html.includes('overflow-hidden'), 'Must preserve normal document scrolling without overflow-hidden trap');
  assert.ok(!html.includes('<img'), 'Must not introduce full-bleed background artwork');

  // Without optional subtitle/actions
  const minimalHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaPageShell, { title: 'Settings', maxWidth: 'md' }, 'Settings Body')
  );
  assert.ok(minimalHtml.includes('Settings'));
  assert.ok(minimalHtml.includes('max-w-3xl'));
  assert.ok(minimalHtml.includes('Settings Body'));
});

/* ============================================================================
   DS2-A2 — ArenaInput
   ============================================================================ */

test('ArenaInput renders controlled value, accessible label, leading/trailing slots, focus styling, and disabled/invalid states', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaInput, {
      id: 'roster-search',
      label: 'Search Cards',
      value: 'Supervisor',
      onChange: () => {},
      placeholder: 'Filter by name or department...',
      hint: 'Matches title, department, and card text.',
      leadingContent: React.createElement('span', { 'data-slot': 'lead' }, 'S'),
      trailingContent: React.createElement('span', { 'data-slot': 'trail' }, 'X'),
    })
  );

  assert.ok(html.includes('<label for="roster-search"'), 'Label must link to input via htmlFor');
  assert.ok(html.includes('Search Cards'));
  assert.ok(html.includes('id="roster-search"'));
  assert.ok(html.includes('value="Supervisor"'));
  assert.ok(html.includes('placeholder="Filter by name or department..."'));
  assert.ok(html.includes('aria-describedby="roster-search-hint"'));
  assert.ok(html.includes('data-slot="lead"'));
  assert.ok(html.includes('data-slot="trail"'));
  assert.ok(html.includes('focus-within:outline-[var(--bw-focus-ring)]'), 'Must include visible brass focus ring');

  // Invalid state
  const invalidHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaInput, {
      id: 'deck-name',
      label: 'Deck Name',
      value: '',
      onChange: () => {},
      error: 'Deck name is required.',
    })
  );
  assert.ok(invalidHtml.includes('aria-invalid="true"'));
  assert.ok(invalidHtml.includes('data-invalid="true"'));
  assert.ok(invalidHtml.includes('role="alert"'));
  assert.ok(invalidHtml.includes('Deck name is required.'));
  assert.ok(invalidHtml.includes('aria-describedby="deck-name-error"'));

  // Disabled state
  const disabledHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaInput, {
      'aria-label': 'Locked Input',
      value: 'Read Only',
      onChange: () => {},
      disabled: true,
    })
  );
  assert.ok(disabledHtml.includes('disabled=""'));
  assert.ok(disabledHtml.includes('data-disabled="true"'));
  assert.ok(disabledHtml.includes('aria-label="Locked Input"'));

  // Execute production change callback & disabled guard
  const received: string[] = [];
  const syntheticEvent = { target: { value: 'Camera Op' } } as React.ChangeEvent<HTMLInputElement>;
  assert.equal(
    dispatchArenaInputChange(syntheticEvent, false, (val) => received.push(val)),
    true
  );
  assert.equal(
    dispatchArenaInputChange(syntheticEvent, true, (val) => received.push(val)),
    false
  );
  assert.deepEqual(received, ['Camera Op']);
});

/* ============================================================================
   DS2-A3 — ArenaSelect
   ============================================================================ */

test('ArenaSelect renders native select, controlled value, options including disabled options, accessible label, and selected vs unselected states', () => {
  const options = [
    { value: 'YEAR_DESC', label: 'Year (Newest)' },
    { value: 'NAME', label: 'Name (A–Z)' },
    { value: 'ARCHIVED', label: 'Archived Only', disabled: true },
  ];

  const selectedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaSelect, {
      id: 'archive-sort',
      label: 'Sort Records',
      value: 'NAME',
      onChange: () => {},
      options,
    })
  );

  assert.ok(selectedHtml.includes('<select'), 'Must render a native <select> element');
  assert.ok(selectedHtml.includes('<label for="archive-sort"'));
  assert.ok(selectedHtml.includes('data-has-selection="true"'));
  assert.match(
    selectedHtml,
    /<option[^>]*value="NAME"[^>]*selected=""|<option[^>]*selected=""[^>]*value="NAME"/,
    'Selected option NAME must carry the native selected attribute'
  );
  assert.match(
    selectedHtml,
    /<option[^>]*value="ARCHIVED"[^>]*disabled=""|<option[^>]*disabled=""[^>]*value="ARCHIVED"/,
    'Disabled option ARCHIVED must carry the native disabled attribute'
  );
  assert.ok(selectedHtml.includes('focus-visible:outline-[var(--bw-focus-ring)]'));

  // Unselected / placeholder state
  const unselectedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaSelect, {
      'aria-label': 'Saved Roster',
      value: '',
      placeholder: 'Select a saved roster...',
      onChange: () => {},
      options,
      error: 'Choose a roster first.',
    })
  );
  assert.ok(unselectedHtml.includes('data-has-selection="false"'));
  assert.ok(unselectedHtml.includes('Select a saved roster...'));
  assert.ok(unselectedHtml.includes('aria-invalid="true"'));
  assert.ok(unselectedHtml.includes('Choose a roster first.'));

  // Execute production change callback & disabled guard
  const received: string[] = [];
  const syntheticSelectEvent = { target: { value: 'YEAR_DESC' } } as React.ChangeEvent<HTMLSelectElement>;
  assert.equal(
    dispatchArenaSelectChange(syntheticSelectEvent, false, (val) => received.push(val)),
    true
  );
  assert.equal(
    dispatchArenaSelectChange(syntheticSelectEvent, true, (val) => received.push(val)),
    false
  );
  assert.deepEqual(received, ['YEAR_DESC']);
});

/* ============================================================================
   DS2-A4 — ArenaFilterGroup & ArenaTabs
   ============================================================================ */

test('ArenaFilterGroup renders active brass state, inactive iron state, disabled option, wrapping container, and accessible group semantics', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaFilterGroup, {
      label: 'Department',
      value: 'AUDIO',
      onChange: () => {},
      options: [
        { value: 'ALL', label: 'All', count: 42 },
        { value: 'AUDIO', label: 'Audio', count: 14 },
        { value: 'LOCKED', label: 'Locked', disabled: true },
      ],
    })
  );

  assert.ok(html.includes('role="group"'));
  assert.ok(html.includes('flex-wrap'), 'Must wrap on narrower screens without horizontal overflow');
  assert.ok(html.includes('max-w-full'));
  assert.ok(html.includes('aria-pressed="true"'));
  assert.ok(html.includes('data-active="true"'));
  assert.ok(html.includes('aria-pressed="false"'));
  assert.ok(html.includes('disabled=""'));
  assert.ok(html.includes('Department'));
  assert.ok(html.includes('42'));

  // Execute production selection callback & disabled option guard
  const selectedValues: string[] = [];
  assert.equal(
    selectArenaFilterOption({ value: 'AUDIO' }, (val) => selectedValues.push(val)),
    true
  );
  assert.equal(
    selectArenaFilterOption({ value: 'LOCKED', disabled: true }, (val) => selectedValues.push(val)),
    false
  );
  assert.deepEqual(selectedValues, ['AUDIO']);
});

test('ArenaTabs renders accessible tablist/tab semantics and executes click, disabled guard, and keyboard navigation', () => {
  const tabs = [
    { value: 'ALL_SCANS' as const, label: 'All Scans', count: 12, controls: 'panel-scans' },
    { value: 'PLAYABLE_CARDS' as const, label: 'Playable Cards', count: 8, controls: 'panel-playable' },
    { value: 'LOCKED_TAB' as const, label: 'Locked', disabled: true },
    { value: 'PSD_TEMPLATES' as const, label: 'PSD Templates', count: 3, controls: 'panel-psd' },
  ];

  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaTabs, {
      ariaLabel: 'Archive views',
      activeTab: 'PLAYABLE_CARDS',
      onChange: () => {},
      tabs,
    })
  );

  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('aria-label="Archive views"'));
  assert.ok(html.includes('role="tab"'));
  assert.ok(html.includes('aria-selected="true"'));
  assert.ok(html.includes('tabindex="0"'));
  assert.ok(html.includes('aria-selected="false"'));
  assert.ok(html.includes('tabindex="-1"'));
  assert.ok(html.includes('aria-controls="panel-playable"'));
  assert.ok(html.includes('var(--bw-brass-bright)'));

  // Execute real interactive event handlers on rendered ArenaTabs element tree
  const selectedLog: string[] = [];
  const tree = ArenaTabs({
    ariaLabel: 'Archive views',
    activeTab: 'PLAYABLE_CARDS',
    onChange: (val) => selectedLog.push(val),
    tabs,
  });

  const tabButtons = findElements(tree, (el) => el.type === 'button' && el.props.role === 'tab');
  assert.equal(tabButtons.length, 4);

  // Clicking enabled tab fires onChange
  (tabButtons[0].props.onClick as () => void)();
  assert.deepEqual(selectedLog, ['ALL_SCANS']);

  // Clicking disabled tab must NOT fire onChange
  (tabButtons[2].props.onClick as () => void)();
  assert.deepEqual(selectedLog, ['ALL_SCANS']);

  // ArrowRight from PLAYABLE_CARDS skips disabled LOCKED_TAB and lands on PSD_TEMPLATES
  let prevented = false;
  (tabButtons[1].props.onKeyDown as (e: { key: string; preventDefault: () => void }) => void)({
    key: 'ArrowRight',
    preventDefault: () => {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.deepEqual(selectedLog, ['ALL_SCANS', 'PSD_TEMPLATES']);

  // Verify pure keyboard resolver across ArrowLeft, Home, End, and wrap-around
  assert.equal(resolveNextArenaTab(tabs, 'ALL_SCANS', 'ArrowLeft'), 'PSD_TEMPLATES');
  assert.equal(resolveNextArenaTab(tabs, 'PSD_TEMPLATES', 'ArrowRight'), 'ALL_SCANS');
  assert.equal(resolveNextArenaTab(tabs, 'PSD_TEMPLATES', 'Home'), 'ALL_SCANS');
  assert.equal(resolveNextArenaTab(tabs, 'ALL_SCANS', 'End'), 'PSD_TEMPLATES');
  assert.equal(resolveNextArenaTab(tabs, 'ALL_SCANS', 'Escape'), null);
});

/* ============================================================================
   DS2-A5 — ArenaToggle
   ============================================================================ */

test('ArenaToggle renders switch semantics, accurate aria-checked, brass active styling without neon green, and executes keyboard activation', () => {
  const checkedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaToggle, {
      id: 'handoff-curtain',
      checked: true,
      onChange: () => {},
      label: 'Pass-and-Play Handoff Curtain',
      description: 'Obscures hands between turns on shared tablets.',
    })
  );

  assert.ok(checkedHtml.includes('role="switch"'));
  assert.ok(checkedHtml.includes('aria-checked="true"'));
  assert.ok(checkedHtml.includes('aria-labelledby="handoff-curtain-label"'));
  assert.ok(checkedHtml.includes('aria-describedby="handoff-curtain-description"'));
  assert.ok(checkedHtml.includes('Pass-and-Play Handoff Curtain'));
  assert.ok(checkedHtml.includes('Obscures hands between turns on shared tablets.'));
  assert.ok(checkedHtml.includes('var(--bw-brass-bright)'), 'Active toggle must use restrained brass');
  assert.ok(checkedHtml.includes('focus-visible:outline-[var(--bw-focus-ring)]'));
  assert.ok(!checkedHtml.includes('emerald-500') && !checkedHtml.includes('green-500'), 'Must avoid neon-green styling');

  const uncheckedDisabledHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaToggle, {
      checked: false,
      disabled: true,
      onChange: () => {},
      label: 'Locked Setting',
    })
  );
  assert.ok(uncheckedDisabledHtml.includes('aria-checked="false"'));
  assert.ok(uncheckedDisabledHtml.includes('disabled=""'));

  // Execute production keyboard activation handler
  const calls: boolean[] = [];
  let preventedCount = 0;
  const makeEvent = (key: string) => ({
    key,
    preventDefault: () => {
      preventedCount += 1;
    },
  });

  assert.equal(
    handleArenaToggleKeyDown(makeEvent(' '), false, false, (next) => calls.push(next)),
    true
  );
  assert.equal(
    handleArenaToggleKeyDown(makeEvent('Enter'), true, false, (next) => calls.push(next)),
    true
  );
  // Ignored keys and disabled state
  assert.equal(
    handleArenaToggleKeyDown(makeEvent('Tab'), false, false, (next) => calls.push(next)),
    false
  );
  assert.equal(
    handleArenaToggleKeyDown(makeEvent(' '), false, true, (next) => calls.push(next)),
    false
  );

  assert.deepEqual(calls, [true, false]);
  assert.equal(preventedCount, 2);
});

/* ============================================================================
   DS2-A6 — ArenaToast
   ============================================================================ */

test('ArenaToast renders all variants with live-region semantics, optional message, and interactive dismiss action', () => {
  const successHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaToast, {
      variant: 'success',
      title: 'Roster Saved',
      message: 'Active shift roster persisted locally.',
    })
  );
  assert.ok(successHtml.includes('role="status"'));
  assert.ok(successHtml.includes('aria-live="polite"'));
  assert.ok(successHtml.includes('aria-atomic="true"'));
  assert.ok(successHtml.includes('data-variant="success"'));
  assert.ok(successHtml.includes('Roster Saved'));
  assert.ok(successHtml.includes('Active shift roster persisted locally.'));
  assert.ok(!successHtml.includes('Dismiss notification'), 'Must not render dismiss button when onDismiss is omitted');
  assert.ok(!successHtml.includes('fixed '), 'Positioning must be controlled by parent layout');

  const errorHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaToast, {
      variant: 'error',
      title: 'Validation Failed',
      onDismiss: () => {},
    })
  );
  assert.ok(errorHtml.includes('role="alert"'));
  assert.ok(errorHtml.includes('aria-live="assertive"'));
  assert.ok(errorHtml.includes('data-variant="error"'));
  assert.ok(errorHtml.includes('aria-label="Dismiss notification"'));

  for (const variant of ['warning', 'neutral'] as const) {
    const variantHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ArenaToast, { variant, title: `Notice ${variant}` })
    );
    assert.ok(variantHtml.includes(`data-variant="${variant}"`));
    assert.ok(variantHtml.includes('role="status"'));
  }

  // Execute live dismiss button click handler
  let dismissed = 0;
  const toastTree = ArenaToast({
    variant: 'warning',
    title: 'Unsaved Changes',
    onDismiss: () => {
      dismissed += 1;
    },
    dismissLabel: 'Close notice',
  });
  const dismissButtons = findElements(
    toastTree as React.ReactNode,
    (el) => el.type === 'button' && el.props['aria-label'] === 'Close notice'
  );
  assert.equal(dismissButtons.length, 1);
  (dismissButtons[0].props.onClick as () => void)();
  assert.equal(dismissed, 1);
});

/* ============================================================================
   DS-2A SHARED DESIGN-SYSTEM COMPLIANCE CONTRACT
   ============================================================================ */

test('All six DS-2A component files forbid transition-all and respect prefers-reduced-motion', () => {
  const uiDir = path.resolve(process.cwd(), 'src/ui/components/ui');
  const files = [
    'ArenaPageShell.tsx',
    'ArenaInput.tsx',
    'ArenaSelect.tsx',
    'ArenaFilterGroup.tsx',
    'ArenaToggle.tsx',
    'ArenaToast.tsx',
  ];

  for (const file of files) {
    const source = fs.readFileSync(path.join(uiDir, file), 'utf8');
    assert.ok(!source.includes('transition-all'), `${file} must never use transition-all`);
    assert.ok(source.includes('--bw-'), `${file} must reuse DS-1 --bw-* design tokens`);
    if (file !== 'ArenaPageShell.tsx') {
      assert.ok(
        source.includes('motion-reduce:transition-none'),
        `${file} must respect prefers-reduced-motion`
      );
    }
  }
});
