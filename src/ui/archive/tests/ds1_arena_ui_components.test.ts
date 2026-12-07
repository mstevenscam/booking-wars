/**
 * Phase DS-1 Behavioral & Contract Verification Tests
 * Validates ArenaButton, ArenaPanel, ArenaModal, ArenaStatusBadge,
 * --bw-* design tokens, local serif fallback, M1 CSS preservation,
 * and zero transition-all violations.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { ArenaButton } from '../../components/ui/ArenaButton';
import { ArenaPanel } from '../../components/ui/ArenaPanel';
import {
  ArenaModal,
  attachArenaModalFocusManager,
  FocusableElementLike,
  ModalDocumentLike,
  ModalSurfaceLike,
  ModalWindowLike,
} from '../../components/ui/ArenaModal';
import { ArenaStatusBadge } from '../../components/ui/ArenaStatusBadge';

const CSS_PATH = path.resolve(process.cwd(), 'src/index.css');

test('DS-1 CSS tokens define local serif fallback, preserve M1 foundation, and forbid transition-all in DS-1 block', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');

  // Required --bw-* semantic tokens
  assert.ok(css.includes('--bw-surface-obsidian:'), 'Missing --bw-surface-obsidian');
  assert.ok(css.includes('--bw-surface-timber-900:'), 'Missing --bw-surface-timber-900');
  assert.ok(css.includes('--bw-brass-mid:'), 'Missing --bw-brass-mid');
  assert.ok(css.includes('--bw-surface-glass:'), 'Missing --bw-surface-glass');
  assert.ok(css.includes('--bw-cobalt-deep:'), 'Missing --bw-cobalt-deep');
  assert.ok(css.includes('--bw-crimson-deep:'), 'Missing --bw-crimson-deep');
  assert.ok(css.includes('--bw-focus-ring:'), 'Missing --bw-focus-ring');
  assert.ok(
    css.includes("--bw-font-display: 'Cinzel', 'Palatino Linotype', 'Book Antiqua', Georgia, serif;"),
    'Missing approved local serif fallback stack'
  );

  // Zero external font imports
  assert.ok(!css.includes('fonts.googleapis.com'), 'Must not import Google Fonts');
  assert.ok(!css.includes('@font-face'), 'Must not bundle @font-face in DS-1');

  // M1 CSS foundation preserved
  for (const m1Class of [
    '.arena-menu-backdrop-fallback',
    '.arena-menu-parallax-layer',
    '.arena-menu-spotlight-drift',
    '.arena-menu-banner-sway',
    '.arena-menu-dust-mote',
    '.arena-menu-hover-gleam',
  ]) {
    assert.ok(css.includes(m1Class), `M1 class ${m1Class} must remain intact`);
  }

  // DS-1 block must not use transition-all and must include reduced-motion override
  const ds1Start = css.indexOf('PHASE DS-1: GRAND BOOKING ARENA');
  assert.ok(ds1Start > 0, 'Missing DS-1 CSS section');
  const ds1Block = css.slice(ds1Start);
  assert.ok(!ds1Block.includes('transition-all'), 'DS-1 CSS must not introduce transition-all');
  assert.ok(ds1Block.includes('@media (prefers-reduced-motion: reduce)'), 'DS-1 must include reduced-motion rules');
});

test('ArenaButton renders all variants, native button semantics, disabled/loading guards, and selected state', () => {
  const primaryHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaButton, { variant: 'primary', size: 'lg' }, 'PLAY')
  );
  assert.ok(primaryHtml.includes('<button'));
  assert.ok(primaryHtml.includes('type="button"'));
  assert.ok(primaryHtml.includes('bw-btn-primary'));
  assert.ok(primaryHtml.includes('arena-menu-hover-gleam'));
  assert.ok(primaryHtml.includes('PLAY'));

  const disabledHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaButton, { variant: 'destructive', disabled: true }, 'Delete')
  );
  assert.ok(disabledHtml.includes('disabled=""'));
  assert.ok(disabledHtml.includes('bw-btn-destructive'));
  assert.ok(!disabledHtml.includes('arena-menu-hover-gleam'));

  const loadingHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaButton, { variant: 'secondary', loading: true, selected: true }, 'Deploying')
  );
  assert.ok(loadingHtml.includes('disabled=""'));
  assert.ok(loadingHtml.includes('aria-busy="true"'));
  assert.ok(loadingHtml.includes('aria-pressed="true"'));
});

test('ArenaPanel renders semantic title, description, footer, glass variant, and selected attribute', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      ArenaPanel,
      {
        variant: 'glass',
        title: 'Booking Command',
        description: 'Prepare your shift roster.',
        selected: true,
        footer: React.createElement('span', null, 'Footer Slot'),
      },
      'Panel Body'
    )
  );
  assert.ok(html.includes('<section'));
  assert.ok(html.includes('backdrop-blur-md'));
  assert.ok(html.includes('data-selected="true"'));
  assert.ok(html.includes('Booking Command'));
  assert.ok(html.includes('Prepare your shift roster.'));
  assert.ok(html.includes('Panel Body'));
  assert.ok(html.includes('Footer Slot'));
});

test('ArenaModal renders null when closed and accessible dialog markup when open', () => {
  const closedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      ArenaModal,
      { isOpen: false, onClose: () => {}, title: 'How To Play' },
      'Hidden Body'
    )
  );
  assert.equal(closedHtml, '');

  const openHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      ArenaModal,
      {
        isOpen: true,
        onClose: () => {},
        title: 'How To Play',
        description: 'Quick shift rules.',
        footer: React.createElement(ArenaButton, { variant: 'primary' }, 'Got It'),
      },
      'Modal Rules Content'
    )
  );
  assert.ok(openHtml.includes('role="dialog"'));
  assert.ok(openHtml.includes('aria-modal="true"'));
  assert.ok(openHtml.includes('aria-labelledby='));
  assert.ok(openHtml.includes('aria-describedby='));
  assert.ok(openHtml.includes('aria-label="Close dialog"'));
  assert.ok(openHtml.includes('How To Play'));
  assert.ok(openHtml.includes('Quick shift rules.'));
  assert.ok(openHtml.includes('Modal Rules Content'));
  assert.ok(openHtml.includes('Got It'));
});

test('ArenaStatusBadge renders semantic status variants with accessible role', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaStatusBadge, { status: 'active', showDot: true }, 'MATCH IN PROGRESS')
  );
  assert.ok(html.includes('role="status"'));
  assert.ok(html.includes('data-status="active"'));
  assert.ok(html.includes('MATCH IN PROGRESS'));

  const errorHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaStatusBadge, { status: 'error' }, 'INVALID ROSTER')
  );
  assert.ok(errorHtml.includes('data-status="error"'));
  assert.ok(errorHtml.includes('INVALID ROSTER'));
});

/* ============================================================================
   DS-1 ACCESSIBILITY CORRECTION — ARENAMODAL FOCUS TRAP BEHAVIORAL SUITE
   Executes the production attachArenaModalFocusManager controller against an
   isolated interactive DOM harness (zero external DOM dependencies).
   ============================================================================ */

interface SimulatedElement extends FocusableElementLike {
  id: string;
  focusCount: number;
  attrs: Record<string, string | null>;
  hiddenAncestor?: boolean;
}

function createModalDomHarness(descendantSpecs: Array<{
  id: string;
  disabled?: boolean;
  hidden?: boolean;
  ariaHidden?: boolean;
  hiddenAncestor?: boolean;
}>) {
  const doc: ModalDocumentLike = { activeElement: null };
  const keydownListeners = new Set<(event: KeyboardEvent) => void>();

  const makeEl = (spec: {
    id: string;
    disabled?: boolean;
    hidden?: boolean;
    ariaHidden?: boolean;
    hiddenAncestor?: boolean;
  }): SimulatedElement => {
    const attrs: Record<string, string | null> = {
      'aria-hidden': spec.ariaHidden ? 'true' : null,
      disabled: spec.disabled ? '' : null,
    };
    const el: SimulatedElement = {
      id: spec.id,
      focusCount: 0,
      isConnected: true,
      disabled: Boolean(spec.disabled),
      hidden: Boolean(spec.hidden),
      attrs,
      hiddenAncestor: Boolean(spec.hiddenAncestor),
      getAttribute: (name: string) => (name in attrs ? attrs[name] : null),
      closest: () => (spec.hiddenAncestor ? {} : null),
      focus() {
        el.focusCount += 1;
        doc.activeElement = el;
      },
    };
    return el;
  };

  const triggerBtn = makeEl({ id: 'trigger-btn' });
  const backgroundBtn = makeEl({ id: 'background-btn' });
  const descendants = descendantSpecs.map(makeEl);

  const surface: ModalSurfaceLike & { id: string; focusCount: number } = {
    id: 'modal-surface',
    focusCount: 0,
    isConnected: true,
    focus() {
      surface.focusCount += 1;
      doc.activeElement = surface;
    },
    querySelectorAll() {
      return descendants;
    },
    contains(node: unknown) {
      return descendants.includes(node as SimulatedElement);
    },
  };

  const win: ModalWindowLike = {
    addEventListener: (_type, listener) => keydownListeners.add(listener),
    removeEventListener: (_type, listener) => keydownListeners.delete(listener),
  };

  const dispatchKey = (key: string, shiftKey = false) => {
    let defaultPrevented = false;
    let propagationStopped = false;
    const event = {
      key,
      shiftKey,
      preventDefault: () => {
        defaultPrevented = true;
      },
      stopPropagation: () => {
        propagationStopped = true;
      },
    } as unknown as KeyboardEvent;

    for (const listener of Array.from(keydownListeners)) {
      listener(event);
    }
    return { defaultPrevented, propagationStopped };
  };

  return { doc, win, surface, triggerBtn, backgroundBtn, descendants, keydownListeners, dispatchKey };
}

test('ArenaModal focus trap: initial focus on open, Tab wraps last->first, Shift+Tab wraps first->last, interior Tab preserved', () => {
  const { doc, win, surface, triggerBtn, descendants, dispatchKey } = createModalDomHarness([
    { id: 'close-btn' },
    { id: 'disabled-btn', disabled: true },
    { id: 'hidden-btn', hidden: true },
    { id: 'aria-hidden-btn', ariaHidden: true },
    { id: 'hidden-ancestor-btn', hiddenAncestor: true },
    { id: 'middle-btn' },
    { id: 'confirm-btn' },
  ]);

  const [closeBtn, , , , , middleBtn, confirmBtn] = descendants;
  triggerBtn.focus();
  assert.equal(doc.activeElement, triggerBtn);

  const onCloseRef = { current: () => {} };
  const cleanup = attachArenaModalFocusManager({ surface, closeOnEscape: true, onCloseRef, doc, win });

  // 7. Initial focus on dialog container when opened
  assert.equal(doc.activeElement, surface);
  assert.equal(surface.focusCount, 1);

  // Interior Tab on middle element should NOT be prevented (normal native traversal)
  middleBtn.focus();
  const interiorTab = dispatchKey('Tab', false);
  assert.equal(interiorTab.defaultPrevented, false);

  // 1. Tab from last focusable element wraps to first (ignoring disabled/hidden elements)
  confirmBtn.focus();
  const wrapForward = dispatchKey('Tab', false);
  assert.equal(wrapForward.defaultPrevented, true);
  assert.equal(doc.activeElement, closeBtn);

  // 2. Shift+Tab from first focusable element wraps to last
  const wrapBackward = dispatchKey('Tab', true);
  assert.equal(wrapBackward.defaultPrevented, true);
  assert.equal(doc.activeElement, confirmBtn);

  // Interior Shift+Tab on middle element should NOT be prevented
  middleBtn.focus();
  const interiorShiftTab = dispatchKey('Tab', true);
  assert.equal(interiorShiftTab.defaultPrevented, false);

  // Shift+Tab from dialog surface itself wraps to last focusable element
  surface.focus();
  const surfaceShiftTab = dispatchKey('Tab', true);
  assert.equal(surfaceShiftTab.defaultPrevented, true);
  assert.equal(doc.activeElement, confirmBtn);

  cleanup();
});

test('ArenaModal focus trap: redirects outside focus back into dialog on Tab and Shift+Tab', () => {
  const { doc, win, surface, backgroundBtn, descendants, dispatchKey } = createModalDomHarness([
    { id: 'first-btn' },
    { id: 'last-btn' },
  ]);
  const [firstBtn, lastBtn] = descendants;

  const cleanup = attachArenaModalFocusManager({
    surface,
    closeOnEscape: true,
    onCloseRef: { current: () => {} },
    doc,
    win,
  });

  // 3. Focus somehow moved outside dialog -> Tab redirects to first focusable
  backgroundBtn.focus();
  assert.equal(doc.activeElement, backgroundBtn);
  const resForward = dispatchKey('Tab', false);
  assert.equal(resForward.defaultPrevented, true);
  assert.equal(doc.activeElement, firstBtn);

  // Focus outside dialog -> Shift+Tab redirects to last focusable
  backgroundBtn.focus();
  const resBackward = dispatchKey('Tab', true);
  assert.equal(resBackward.defaultPrevented, true);
  assert.equal(doc.activeElement, lastBtn);

  cleanup();
});

test('ArenaModal focus trap: zero-focusable-element containment keeps focus on dialog surface', () => {
  const { doc, win, surface, dispatchKey } = createModalDomHarness([
    { id: 'only-disabled', disabled: true },
    { id: 'only-hidden', hidden: true },
  ]);

  const cleanup = attachArenaModalFocusManager({
    surface,
    closeOnEscape: true,
    onCloseRef: { current: () => {} },
    doc,
    win,
  });

  // 4. Zero focusable descendants: Tab and Shift+Tab prevent default and keep focus on surface
  assert.equal(doc.activeElement, surface);
  const fwd = dispatchKey('Tab', false);
  assert.equal(fwd.defaultPrevented, true);
  assert.equal(doc.activeElement, surface);

  const bwd = dispatchKey('Tab', true);
  assert.equal(bwd.defaultPrevented, true);
  assert.equal(doc.activeElement, surface);

  cleanup();
});

test('ArenaModal focus trap: Escape closes when enabled, ignores when disabled, restores focus, cleans up listeners, and respects stable onCloseRef', () => {
  const { doc, win, surface, triggerBtn, descendants, keydownListeners, dispatchKey } =
    createModalDomHarness([{ id: 'btn-a' }, { id: 'btn-b' }]);

  // 6. Escape does NOT close when closeOnEscape is false
  let disabledEscapeCalls = 0;
  const cleanupDisabled = attachArenaModalFocusManager({
    surface,
    closeOnEscape: false,
    onCloseRef: { current: () => { disabledEscapeCalls += 1; } },
    doc,
    win,
  });
  const escDisabled = dispatchKey('Escape');
  assert.equal(disabledEscapeCalls, 0);
  assert.equal(escDisabled.propagationStopped, false);
  cleanupDisabled();
  assert.equal(keydownListeners.size, 0);

  // 5, 8, 9, 10: Escape closes when enabled, latest onCloseRef fires without re-focusing, cleanup removes listeners & restores focus
  triggerBtn.focus();
  let firstCallbackCalls = 0;
  let secondCallbackCalls = 0;
  const onCloseRef = { current: () => { firstCallbackCalls += 1; } };

  const cleanup = attachArenaModalFocusManager({
    surface,
    closeOnEscape: true,
    onCloseRef,
    doc,
    win,
  });
  assert.equal(keydownListeners.size, 1);

  // Move focus to interior button and swap callback identity (simulating parent re-render)
  descendants[0].focus();
  onCloseRef.current = () => { secondCallbackCalls += 1; };
  assert.equal(doc.activeElement, descendants[0], 'Updating onCloseRef must not reset focus');

  const escEnabled = dispatchKey('Escape');
  assert.equal(escEnabled.propagationStopped, true);
  assert.equal(firstCallbackCalls, 0);
  assert.equal(secondCallbackCalls, 1);

  // 8 & 9. Cleanup restores focus to triggerBtn and detaches keydown listener
  cleanup();
  assert.equal(doc.activeElement, triggerBtn);
  assert.equal(keydownListeners.size, 0);

  // Subsequent key events after close/unmount have zero effect
  const afterCloseEsc = dispatchKey('Escape');
  assert.equal(afterCloseEsc.propagationStopped, false);
  assert.equal(secondCallbackCalls, 1);

  // Verify ArenaModal effect depends only on [isOpen, closeOnEscape] (excluding onClose)
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/ui/ArenaModal.tsx'),
    'utf8'
  );
  assert.ok(modalSrc.includes('}, [isOpen, closeOnEscape]);'), 'Focus lifecycle effect must not depend on onClose');
});
