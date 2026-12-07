/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Global Game Animation Speed Settings (Extra Slow / Slow / Normal / Fast / Off) Tests
 *
 * Verifies:
 * 1. Five ordered speed options in COMBAT_SPEED_META & SettingsScreen UI.
 * 2. Persistence, backward compatibility ('normal', 'fast', 'instant', 'off' alias), and corrupt fallback.
 * 3. Strictly monotonic timing profiles (extra_slow > slow > normal > fast > instant) + reducedMotion override.
 * 4. Mid-match speed switching propagation into BattlefieldScreen (--bw-anim-scale, data-combat-speed) & 3D timing props.
 * 5. Zero gameplay logic mutation across speeds + 2D CSS & timer-hardening invariants.
 */

import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import {
  settingsService,
  DEFAULT_SETTINGS,
  normalizeCombatSpeed,
  type CombatSpeed,
} from '../../settingsService';
import {
  COMBAT_SPEED_META,
  getCombatSpeedMeta,
  getCombatTimingProfile,
  scaleAnimationDurationMs,
} from '../../animation/combatTiming';
import { SettingsScreen } from '../../screens/SettingsScreen';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { createInitialDemoState, MockGameController } from '../../mock_controller';
import { createInitialGameState, executeAction, advanceToNextPhase } from '../../../engine/index';
import { createStandardComplianceRoster, convertEngineToVisualState } from '../matchBridge';
import { cardBridge } from '../cardBridge';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    dump: () => store,
  };
}

describe('Global Game Animation Speed Settings (5-Tier Speed & Sequencing)', () => {
  const originalLocalStorage = (globalThis as any).localStorage;
  let initialSnapshot = settingsService.getSettings();

  beforeEach(() => {
    initialSnapshot = settingsService.getSettings();
  });

  afterEach(() => {
    (globalThis as any).localStorage = originalLocalStorage;
    settingsService.updateSettings(initialSnapshot);
  });

  test('1. Five ordered options render cleanly in SettingsScreen with active summary', () => {
    assert.deepEqual(
      COMBAT_SPEED_META.map((m) => ({ value: m.value, label: m.label })),
      [
        { value: 'extra_slow', label: 'Extra Slow' },
        { value: 'slow', label: 'Slow' },
        { value: 'normal', label: 'Normal' },
        { value: 'fast', label: 'Fast' },
        { value: 'instant', label: 'Off' },
      ]
    );

    settingsService.updateSettings({ combatSpeed: 'slow' });
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SettingsScreen, { onResetDemo: () => {} })
    ).replace(/<!-- -->/g, '');

    const posExtraSlow = html.indexOf('Extra Slow');
    const posSlow = html.indexOf('>Slow<');
    const posNormal = html.indexOf('>Normal<');
    const posFast = html.indexOf('>Fast<');
    const posOff = html.indexOf('>Off<');

    assert.ok(posExtraSlow >= 0 && posSlow > posExtraSlow, 'Extra Slow precedes Slow');
    assert.ok(posNormal > posSlow && posFast > posNormal && posOff > posFast, 'All 5 labels render in exact order');
    assert.ok(html.includes('data-testid="combat-speed-summary"'));
    assert.ok(html.includes('Active pacing: Slow (0.5×)'));
  });

  test('2. normalizeCombatSpeed & settingsService preserve legacy values and handle invalid storage safely', () => {
    assert.equal(normalizeCombatSpeed('extra_slow'), 'extra_slow');
    assert.equal(normalizeCombatSpeed('EXTRA-SLOW'), 'extra_slow');
    assert.equal(normalizeCombatSpeed('slow'), 'slow');
    assert.equal(normalizeCombatSpeed('normal'), 'normal');
    assert.equal(normalizeCombatSpeed('fast'), 'fast');
    assert.equal(normalizeCombatSpeed('instant'), 'instant');
    assert.equal(normalizeCombatSpeed('off'), 'instant');
    assert.equal(normalizeCombatSpeed('bogus_speed', 'normal'), 'normal');
    assert.equal(normalizeCombatSpeed(12345, DEFAULT_SETTINGS.combatSpeed), DEFAULT_SETTINGS.combatSpeed);

    const mem = createMemoryStorage();
    (globalThis as any).localStorage = mem;

    const allSpeeds: CombatSpeed[] = ['extra_slow', 'slow', 'normal', 'fast', 'instant'];
    for (const speed of allSpeeds) {
      const updated = settingsService.updateSettings({ combatSpeed: speed });
      assert.equal(updated.combatSpeed, speed);
      const raw = mem.getItem('booking_wars_client_settings_v1');
      assert.ok(raw, 'Updated settings must persist into localStorage');
      const parsed = JSON.parse(raw!);
      assert.equal(parsed.combatSpeed, speed);
    }

    // Invalid update preserves previous valid combatSpeed
    settingsService.updateSettings({ combatSpeed: 'slow' });
    const recovered = settingsService.updateSettings({ combatSpeed: 'not_valid' as any });
    assert.equal(recovered.combatSpeed, 'slow');

    // Legacy 'off' alias normalizes cleanly
    const offNormalized = settingsService.updateSettings({ combatSpeed: 'off' as any });
    assert.equal(offNormalized.combatSpeed, 'instant');
    assert.equal(getCombatSpeedMeta('instant').label, 'Off');
  });

  test('3. Timing profiles satisfy monotonic pacing invariants and accurate Slow / Extra Slow multipliers', () => {
    const extraSlow = getCombatTimingProfile('extra_slow', false);
    const slow = getCombatTimingProfile('slow', false);
    const normal = getCombatTimingProfile('normal', false);
    const fast = getCombatTimingProfile('fast', false);
    const instant = getCombatTimingProfile('instant', false);
    const reduced = getCombatTimingProfile('extra_slow', true);

    assert.equal(extraSlow.scale, 4.0);
    assert.equal(extraSlow.speedMultiplier, 0.25);
    assert.equal(slow.scale, 2.0);
    assert.equal(slow.speedMultiplier, 0.5);
    assert.equal(normal.scale, 1.0);
    assert.equal(normal.speedMultiplier, 1.0);
    assert.equal(fast.scale, 0.65);
    assert.equal(fast.speedMultiplier, 2.0);
    assert.equal(instant.scale, 0.2);
    assert.equal(instant.speedMultiplier, 0);
    assert.equal(instant.isInstant, true);
    assert.equal(reduced.isInstant, true);
    assert.equal(reduced.speedMultiplier, 0);
    assert.equal(reduced.boardShudderMs, 0);

    // Slow = 2.0x Normal; Extra Slow = 4.0x Normal across key action durations
    assert.equal(slow.playerAttackLungeDurationMs, normal.playerAttackLungeDurationMs * 2);
    assert.equal(extraSlow.playerAttackLungeDurationMs, normal.playerAttackLungeDurationMs * 4);
    assert.equal(slow.aiAttackTotalLockMs, normal.aiAttackTotalLockMs * 2);
    assert.equal(extraSlow.aiAttackTotalLockMs, normal.aiAttackTotalLockMs * 4);
    assert.equal(slow.defeatExitMs, normal.defeatExitMs * 2);
    assert.equal(extraSlow.defeatExitMs, normal.defeatExitMs * 4);
    assert.equal(slow.policyEnactMs, normal.policyEnactMs * 2);
    assert.equal(extraSlow.policyEnactMs, normal.policyEnactMs * 4);
    assert.equal(slow.queueDisruptMs, normal.queueDisruptMs * 2);
    assert.equal(extraSlow.queueDisruptMs, normal.queueDisruptMs * 4);
    assert.ok(extraSlow.aiRetryDelayMs <= 400, 'Error-retry delay must stay bounded');

    const keysToCompare: Array<keyof typeof normal> = [
      'aiAttackPrepMs',
      'aiAttackTelegraphMs',
      'aiAttackStrikeToImpactMs',
      'aiAttackLungeDurationMs',
      'aiAttackTotalLockMs',
      'playerAttackStrikeToImpactMs',
      'playerAttackLungeDurationMs',
      'playerAttackTotalLockMs',
      'impactBurstMs',
      'damageRecoilMs',
      'defeatExitMs',
      'moraleReactionMs',
      'damagePopupTtlMs',
      'aiInterActionDelayMs',
      'aiSummonHoldMs',
      'aiEquipHoldMs',
      'aiSpellHoldMs',
      'abilityCueTtlMs',
      'summonRevealMs',
      'equipPulseMs',
      'directStrikeBoltMs',
      'policyEnactMs',
      'policyRepealMs',
      'slotReactionTtlMs',
      'equipCalloutTtlMs',
      'queueDisruptMs',
    ];

    for (const key of keysToCompare) {
      const es = Number(extraSlow[key]);
      const sl = Number(slow[key]);
      const nm = Number(normal[key]);
      const fsVal = Number(fast[key]);
      const ins = Number(instant[key]);
      assert.ok(
        es > sl && sl > nm && nm > fsVal && fsVal > ins,
        `Expected extra_slow (${es}) > slow (${sl}) > normal (${nm}) > fast (${fsVal}) > instant (${ins}) for ${String(key)}`
      );
    }

    assert.equal(scaleAnimationDurationMs(500, slow), 1000);
    assert.equal(scaleAnimationDurationMs(500, extraSlow), 2000);
    assert.equal(scaleAnimationDurationMs(500, instant), 0);
  });

  test('4. BattlefieldScreen propagates speed changes mid-match to root attributes & CSS scale', () => {
    const demoState = createInitialDemoState();
    const seenNotifications: CombatSpeed[] = [];
    const unsubscribe = settingsService.subscribe((next) => {
      seenNotifications.push(next.combatSpeed);
    });

    try {
      const speeds: Array<{ speed: CombatSpeed; expectedScale: string }> = [
        { speed: 'extra_slow', expectedScale: '4' },
        { speed: 'slow', expectedScale: '2' },
        { speed: 'normal', expectedScale: '1' },
        { speed: 'fast', expectedScale: '0.65' },
        { speed: 'instant', expectedScale: '0.2' },
      ];

      for (const { speed, expectedScale } of speeds) {
        settingsService.updateSettings({ combatSpeed: speed });
        const html = ReactDOMServer.renderToStaticMarkup(
          React.createElement(BattlefieldScreen, {
            state: demoState,
            onAdvancePhase: () => {},
            onPlayCard: () => false,
            onExecuteAttack: () => false,
            onExpediteTicket: () => {},
            onResetDemo: () => {},
            initialViewMode: '2D',
          })
        );
        assert.ok(
          html.includes(`data-combat-speed="${speed}"`),
          `Expected data-combat-speed="${speed}" in BattlefieldScreen markup`
        );
        assert.ok(
          html.includes(`--bw-anim-scale:${expectedScale}`),
          `Expected --bw-anim-scale:${expectedScale} for ${speed}`
        );
      }

      assert.ok(seenNotifications.includes('extra_slow'));
      assert.ok(seenNotifications.includes('slow'));
    } finally {
      unsubscribe();
    }
  });

  test('5. Zero gameplay mutation across speeds and sequencing/CSS scaling safeguards remain intact', () => {
    // Run identical deterministic engine match actions under Extra Slow and Off settings -> must yield identical game state
    const runDeterministicSequence = (speed: CombatSpeed) => {
      settingsService.updateSettings({ combatSpeed: speed });
      const deck = createStandardComplianceRoster(cardBridge);
      const engine = createInitialGameState({
        matchId: 'anim-speed-determinism',
        p1Deck: deck,
        p2Deck: deck,
        prngSeed: 2026,
        shuffleDecks: true,
      });

      while (engine.currentPhase !== 'OPERATIONAL_ACTION') {
        advanceToNextPhase(engine);
      }
      engine.players.p1.currentShift = 10;

      let firstChar = engine.players.p1.hand.find((c) => c.cardType === 'CHARACTER');
      if (!firstChar) {
        firstChar = engine.players.p1.deck.find((c) => c.cardType === 'CHARACTER');
        assert.ok(firstChar, 'Expected a CHARACTER in player deck');
        engine.players.p1.deck.splice(engine.players.p1.deck.indexOf(firstChar), 1);
        firstChar.currentZone = 'HAND';
        engine.players.p1.hand.push(firstChar);
      }
      const playRes = executeAction(engine, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: firstChar.instanceId,
        targetSlotIndex: 0,
      });
      assert.equal(playRes.success, true, 'Deploy must succeed deterministically');
      advanceToNextPhase(engine);
      return {
        turn: engine.currentTurn,
        phase: engine.currentPhase,
        p1Shift: engine.players.p1.currentShift,
        p1Board: engine.players.p1.battlefield.map((s) => `${s.slotId}:${s.card.cardDefId}:${s.card.stamina}`),
        p1Morale: engine.players.p1.morale,
        p2Morale: engine.players.p2.morale,
      };
    };

    const extraSlowResult = runDeterministicSequence('extra_slow');
    const instantResult = runDeterministicSequence('instant');
    assert.deepEqual(extraSlowResult, instantResult, 'Animation speed must never alter engine state or gameplay outcomes');

    // MockGameController turn progression completes cleanly without timing dependencies
    const ctrl = new MockGameController(createInitialDemoState());
    for (let i = 0; i < 6; i++) {
      ctrl.advancePhase();
    }
    assert.ok(ctrl.getState().turnNumber >= 2);
    assert.ok(convertEngineToVisualState(
      createInitialGameState({
        matchId: 'vis-check',
        p1Deck: createStandardComplianceRoster(cardBridge),
        p2Deck: createStandardComplianceRoster(cardBridge),
        prngSeed: 1,
        shuffleDecks: false,
      })
    ));

    // Verify 2D CSS scales gameplay animations with var(--bw-anim-scale) and defines [data-combat-speed="instant"]
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf-8');
    const expectedCssVars = [
      '.anim-damage-recoil',
      '.anim-defeat-exit',
      '.anim-clash-burst',
      '.anim-minion-summon-reveal',
      '.anim-policy-enact',
      '.anim-policy-repeal',
      '.anim-equip-callout',
      '.anim-queue-disrupt',
      '[data-combat-speed="instant"]',
    ];
    for (const token of expectedCssVars) {
      assert.ok(css.includes(token), `Missing CSS token ${token}`);
    }
    assert.ok(
      (css.match(/var\(--bw-anim-scale,\s*1\)/g) || []).length >= 20,
      'Expected gameplay animation classes to multiply duration by var(--bw-anim-scale, 1)'
    );

    // Verify BattlefieldScreen sequencing guards & 3D speed propagation wiring
    const bfPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
    const bfSrc = fs.readFileSync(bfPath, 'utf-8');
    assert.ok(bfSrc.includes('aiHoldSeqRef'), 'AI hold timer must use sequence guard against stale unlocks');
    assert.ok(bfSrc.includes('cancelAIHoldTimer'), 'Turn handover/reset must cancel stale AI hold timers');
    assert.ok(bfSrc.includes('damagedSlotTimersRef'), 'Damaged slots must use per-slot timers');
    assert.ok(bfSrc.includes('slotReactionTimersRef'), 'Slot reactions must use per-slot timers');
    assert.ok(bfSrc.includes('equipCalloutTimersRef'), 'Equip callouts must use per-slot timers');
    assert.ok(bfSrc.includes('combatTiming={timing}'), 'Battlefield3DCanvas must receive combatTiming');
  });
});
