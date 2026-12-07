/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 1: Attack Choreography, AI Pacing & Authoritative Delta Regression Tests
 *
 * Exercises real engine combat transitions (`createInitialGameState` -> `executeAction`
 * -> `convertEngineToVisualState`) through `combatTiming.ts` and `combatPresentation.ts`,
 * plus component-level class separation and reduced-motion coverage.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import { createInitialGameState, executeAction } from '../../../engine/index';
import { createStandardComplianceRoster, convertEngineToVisualState } from '../matchBridge';
import { cardBridge } from '../cardBridge';
import { getCombatTimingProfile } from '../../animation/combatTiming';
import {
  computeAttackOutcomeDelta,
  detectBattlefieldStateDiff,
} from '../../animation/combatPresentation';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import type { GameViewCard } from '../../types';

function createLiveMatch() {
  const deck = createStandardComplianceRoster(cardBridge);
  const state = createInitialGameState({
    matchId: 'phase1-test-match',
    p1Deck: deck,
    p2Deck: deck,
    prngSeed: 101,
    shuffleDecks: false,
  });
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.players.p1.currentShift = 10;
  state.players.p2.currentShift = 10;
  return state;
}

function pullCharacter(player: any, predicate?: (c: any) => boolean) {
  const pool = [...player.hand, ...player.deck];
  const card = pool.find((c: any) => c.cardType === 'CHARACTER' && (!predicate || predicate(c)));
  assert.ok(card, 'Expected matching character card in deck/hand');
  const hIdx = player.hand.indexOf(card);
  if (hIdx >= 0) player.hand.splice(hIdx, 1);
  const dIdx = player.deck.indexOf(card);
  if (dIdx >= 0) player.deck.splice(dIdx, 1);
  card.currentZone = 'BATTLEFIELD';
  card.isExhausted = false;
  card.summoningSickness = false;
  return card;
}

describe('Phase 1 — Attack Choreography, AI Pacing & Authoritative Deltas', () => {
  test('1. CombatTimingProfile scales deterministically across normal, fast, instant, and reduced-motion', () => {
    const normal = getCombatTimingProfile('normal', false);
    const fast = getCombatTimingProfile('fast', false);
    const instant = getCombatTimingProfile('instant', false);
    const reduced = getCombatTimingProfile('normal', true);

    // Monotonic speed scaling
    assert.ok(normal.aiAttackTotalLockMs > fast.aiAttackTotalLockMs);
    assert.ok(fast.aiAttackTotalLockMs > instant.aiAttackTotalLockMs);
    assert.ok(normal.aiInterActionDelayMs > fast.aiInterActionDelayMs);
    assert.ok(fast.aiInterActionDelayMs > instant.aiInterActionDelayMs);

    // Stage math & non-overlap invariants across all profiles
    for (const profile of [normal, fast, instant, reduced]) {
      assert.equal(
        profile.aiAttackImpactAtMs,
        profile.aiAttackPrepMs + profile.aiAttackTelegraphMs + profile.aiAttackStrikeToImpactMs
      );
      assert.equal(
        profile.aiAttackTotalLockMs,
        profile.aiAttackImpactAtMs + profile.aiAttackRecoveryMs
      );
      assert.equal(
        profile.playerAttackImpactAtMs,
        profile.playerAttackPrepMs + profile.playerAttackStrikeToImpactMs
      );
      assert.ok(
        profile.aiSpellHoldMs >= profile.aiSpellBannerMs,
        `AI spell hold (${profile.aiSpellHoldMs}) must be >= banner (${profile.aiSpellBannerMs}) in ${profile.speed}`
      );
      assert.ok(
        profile.damagePopupTtlMs >= 800,
        `Outcome popups must remain readable (>= 800ms) in ${profile.speed} (reduced=${profile.reducedMotion})`
      );
    }

    // Reduced-motion & instant disable board shudder
    assert.equal(reduced.boardShudderMs, 0);
    assert.equal(instant.boardShudderMs, 0);
    assert.ok(normal.boardShudderMs > 0);
  });

  test('2. Authoritative delta reflects Heavy Rigging (-1) mitigation and Divine Lanyard (SHIELDED) on attacker & defender', () => {
    const state = createLiveMatch();
    const attacker = pullCharacter(state.players.p1);
    const defender = pullCharacter(state.players.p2);

    // Configure attacker with 3 ATK, 4 HP, and Divine Lanyard (first-damage shield)
    attacker.abilities = [];
    attacker.isFrontDeskGuard = false;
    attacker.efficiency = 3;
    attacker.stamina = 4;
    attacker.maxStamina = 4;
    attacker.hasFirstDamageShield = true;

    // Configure defender with 2 ATK, 5 HP, and Sandbag Mastery / Heavy Rigging (-1 incoming damage -> takes 2 instead of 3)
    defender.abilities = [{ abilityId: 'ABILITY_HEAVY_RIGGING', name: 'Heavy Rigging', trigger: 'PASSIVE' as any, effectType: 'BUFF_STAT' as any, value: 1, targetFilter: 'SELF' as any }];
    defender.isFrontDeskGuard = false;
    defender.efficiency = 2;
    defender.stamina = 5;
    defender.maxStamina = 5;
    defender.activeKeywords = ['Sandbag Mastery'];

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 0 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: defender, canAttack: true, enteredTurn: 0 });

    const prevVis = convertEngineToVisualState(state);
    const res = executeAction(state, {
      type: 'DECLARE_ATTACK',
      playerId: 'p1',
      attackerInstanceId: attacker.instanceId,
      target: { type: 'CHARACTER', characterInstanceId: defender.instanceId },
    });
    assert.equal(res.success, true);
    const nextVis = convertEngineToVisualState(state);

    const delta = computeAttackOutcomeDelta(prevVis, nextVis, {
      attackerSide: 'PLAYER',
      attackerSlotIndex: 0,
      targetSlot: 0,
      counterStaggerMs: 180,
      bufferToHpStaggerMs: 160,
    });

    // Defender should take 2 HP (3 - 1 Heavy Rigging), NOT raw 3 HP
    const defPopup = delta.popups.find((p) => p.targetKey === 'opp-0');
    assert.ok(defPopup, 'Expected defender popup');
    assert.equal(defPopup.text, '-2 HP');

    // Attacker had Divine Lanyard -> counter-damage must show SHIELDED, not -2 HP
    const atkPopup = delta.popups.find((p) => p.targetKey === 'player-0');
    assert.ok(atkPopup, 'Expected attacker counter-damage popup');
    assert.equal(atkPopup.text, 'SHIELDED');
    assert.equal(delta.attackerShieldBlocked, true);
  });

  test('3. Authoritative delta reflects defender Divine Lanyard SHIELDED and staminaBuffer partial absorption', () => {
    const state = createLiveMatch();
    const attacker = pullCharacter(state.players.p1);
    const defender = pullCharacter(state.players.p2);

    attacker.abilities = [];
    attacker.isFrontDeskGuard = false;
    attacker.efficiency = 4;
    attacker.stamina = 4;
    attacker.maxStamina = 4;

    defender.abilities = [];
    defender.isFrontDeskGuard = false;
    defender.efficiency = 1;
    defender.stamina = 5;
    defender.maxStamina = 5;
    defender.hasFirstDamageShield = true;

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 0 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: defender, canAttack: true, enteredTurn: 0 });

    const prevVis = convertEngineToVisualState(state);
    const res = executeAction(state, {
      type: 'DECLARE_ATTACK',
      playerId: 'p1',
      attackerInstanceId: attacker.instanceId,
      target: { type: 'CHARACTER', characterInstanceId: defender.instanceId },
    });
    assert.equal(res.success, true);
    const nextVis = convertEngineToVisualState(state);

    const shieldDelta = computeAttackOutcomeDelta(prevVis, nextVis, {
      attackerSide: 'PLAYER',
      attackerSlotIndex: 0,
      targetSlot: 0,
      counterStaggerMs: 180,
      bufferToHpStaggerMs: 160,
    });

    const shieldPopup = shieldDelta.popups.find((p) => p.targetKey === 'opp-0');
    assert.ok(shieldPopup, 'Expected defender shield popup');
    assert.equal(shieldPopup.text, 'SHIELDED');
    assert.equal(shieldDelta.defenderShieldBlocked, true);
    assert.equal(shieldDelta.defenderImpactType, 'BUFFER');

    // Also verify staggered BUF -> HP popup sequence when a state transition depletes staminaBuffer + HP
    const prevBufVis = structuredClone(prevVis);
    const nextBufVis = structuredClone(prevVis);
    prevBufVis.opponent.battlefield[0].character!.hasFirstDamageShield = false;
    prevBufVis.opponent.battlefield[0].character!.staminaBuffer = 2;
    prevBufVis.opponent.battlefield[0].character!.stamina = 5;
    nextBufVis.opponent.battlefield[0].character!.hasFirstDamageShield = false;
    nextBufVis.opponent.battlefield[0].character!.staminaBuffer = 0;
    nextBufVis.opponent.battlefield[0].character!.stamina = 3;

    const bufDelta = computeAttackOutcomeDelta(prevBufVis, nextBufVis, {
      attackerSide: 'PLAYER',
      attackerSlotIndex: 0,
      targetSlot: 0,
      counterStaggerMs: 180,
      bufferToHpStaggerMs: 160,
    });

    const defPopups = bufDelta.popups.filter((p) => p.targetKey === 'opp-0');
    assert.equal(defPopups.length, 2);
    assert.equal(defPopups[0].text, '-2 BUF');
    assert.equal(defPopups[0].delayOffsetMs, 0);
    assert.equal(defPopups[1].text, '-2 HP');
    assert.equal(defPopups[1].delayOffsetMs, 160);
    assert.equal(bufDelta.defenderImpactType, 'BUFFER');
  });

  test('4. Outer-slot defeat detection catches slotIndex >= 5 even when battlefield array shrinks', () => {
    const state = createLiveMatch();
    // Populate 6 opponent units (slots 0..5) without Front Desk Guard so outer slot 5 is targetable
    for (let i = 0; i < 6; i++) {
      const c = pullCharacter(state.players.p2);
      c.abilities = [];
      c.isFrontDeskGuard = false;
      c.activeKeywords = [];
      c.stamina = 2;
      c.maxStamina = 2;
      c.efficiency = 1;
      state.players.p2.battlefield.push({ slotId: `slot_${i}`, card: c, canAttack: true, enteredTurn: 0 });
    }
    const attacker = pullCharacter(state.players.p1);
    attacker.abilities = [];
    attacker.efficiency = 5;
    attacker.stamina = 5;
    attacker.maxStamina = 5;
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 0 });

    const outerDefender = state.players.p2.battlefield[5].card;
    const prevVis = convertEngineToVisualState(state);
    assert.ok(prevVis.opponent.battlefield.length >= 6, 'Opponent battlefield should expand to >= 6 slots');

    const res = executeAction(state, {
      type: 'DECLARE_ATTACK',
      playerId: 'p1',
      attackerInstanceId: attacker.instanceId,
      target: { type: 'CHARACTER', characterInstanceId: outerDefender.instanceId },
    });
    assert.equal(res.success, true);
    const nextVis = convertEngineToVisualState(state);

    const diff = detectBattlefieldStateDiff(prevVis, nextVis);
    assert.ok(
      diff.defeatedMinions['opp-5'],
      'Outer-slot defeat at opp-5 must be detected even if battlefield shrinks'
    );
    assert.equal(diff.defeatedMinions['opp-5'].card.id, outerDefender.instanceId);
  });

  test('5. Direct Supervisor attack emits exact Player Health delta', () => {
    const state = createLiveMatch();
    const attacker = pullCharacter(state.players.p1);
    attacker.efficiency = 3;
    attacker.stamina = 3;
    attacker.maxStamina = 3;
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 0 });

    const prevVis = convertEngineToVisualState(state);
    const res = executeAction(state, {
      type: 'DECLARE_ATTACK',
      playerId: 'p1',
      attackerInstanceId: attacker.instanceId,
      target: { type: 'MORALE', targetPlayerId: 'p2' },
    });
    assert.equal(res.success, true);
    const nextVis = convertEngineToVisualState(state);

    const delta = computeAttackOutcomeDelta(prevVis, nextVis, {
      attackerSide: 'PLAYER',
      attackerSlotIndex: 0,
      targetSlot: 'SUPERVISOR',
      counterStaggerMs: 180,
      bufferToHpStaggerMs: 160,
    });

    assert.equal(delta.defenderImpactType, 'MORALE');
    assert.equal(delta.popups.length, 1);
    assert.equal(delta.popups[0].targetKey, 'opp-supervisor');
    assert.equal(delta.popups[0].text, '-3 Player Health');
  });

  test('6. BoardMinionTile never applies anticipation and strike classes simultaneously, and renders telegraph reticle', () => {
    const sampleCard: GameViewCard = {
      id: 'test-card-1',
      templateId: 'bw-s1-001',
      name: 'Test Technician',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 2,
      efficiency: 3,
      stamina: 3,
      maxStamina: 3,
      influence: 1,
      keywords: [],
      avatarGradient: 'from-amber-600 to-amber-900',
      iconName: 'Wrench',
      flavor: 'Test',
    };

    // During PREP/TELEGRAPH (no strike class): anticipation applies
    const prepHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: sampleCard,
        isPlayerMinion: false,
        isPreparingAttack: true,
        animationClass: '',
      })
    );
    assert.ok(prepHtml.includes('anim-attack-anticipate-opp'));
    assert.ok(!prepHtml.includes('anim-attack-strike-opp'));

    // During STRIKE (strike class active): anticipation MUST NOT collide with strike
    const strikeHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: sampleCard,
        isPlayerMinion: false,
        isPreparingAttack: true,
        animationClass: 'anim-attack-strike-opp',
      })
    );
    assert.ok(strikeHtml.includes('anim-attack-strike-opp'));
    assert.ok(!strikeHtml.includes('anim-attack-anticipate-opp'));

    // Telegraph target reticle renders cleanly
    const targetHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: sampleCard,
        isPlayerMinion: true,
        isAttackTelegraphTarget: true,
      })
    );
    assert.ok(targetHtml.includes('data-testid="attack-telegraph-target-ring"'));
    assert.ok(targetHtml.includes('INCOMING'));
  });

  test('7. Reduced-motion CSS covers telegraph reticle and previously missed battlefield animations', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    const reducedBlockIdx = css.indexOf('@media (prefers-reduced-motion: reduce)');
    assert.ok(reducedBlockIdx >= 0, 'Expected prefers-reduced-motion media query');
    const reducedSection = css.slice(reducedBlockIdx, reducedBlockIdx + 3500);

    for (const selector of [
      '.anim-telegraph-target',
      '.minion-ready-glow',
      '.conveyor-belt-strip',
      '.guard-shield-glow',
      '.anim-impact-flash',
    ]) {
      assert.ok(reducedSection.includes(selector), `Expected ${selector} in prefers-reduced-motion block`);
    }
  });
});
