/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3: Abilities, Distinct Spell Families, Equipment & 3D Parity Tests
 *
 * Verifies:
 * 1. Mirror-match AI vs Player ability cue owner attribution + summary/category extraction.
 * 2. Bounce / Return-to-Hand vs real Defeat separation in detectBattlefieldStateDiff.
 * 3. Distinct spell-family classification across all 7 Official Set 1 Incidents + 4 Policies.
 * 4. Authoritative equipment attachment/detachment diffing & distinct equipment styles.
 * 5. Simultaneous stacked ability cues (zero silent drops), slot reactions & equip callouts.
 * 6. Reduced-motion CSS coverage for all Phase 3 animation classes.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import { createInitialGameState } from '../../../engine/index';
import { createStandardComplianceRoster, convertEngineToVisualState } from '../matchBridge';
import { cardBridge } from '../cardBridge';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import {
  classifySpellVisualFamily,
  classifyEquipmentVisualStyle,
  detectBattlefieldStateDiff,
} from '../../animation/combatPresentation';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import type { AbilityTriggerCueView, GameViewCard } from '../../types';

describe('Phase 3 — Abilities, Distinct Spell Families & Equipment VFX', () => {
  test('1. Mirror-match ability attribution credits AI (OPPONENT) during AI turn with summary & category', () => {
    const deck = createStandardComplianceRoster(cardBridge);
    const state = createInitialGameState({
      matchId: 'phase3-mirror-attr',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 77,
      shuffleDecks: false,
    });

    const p1Char = [...state.players.p1.hand, ...state.players.p1.deck].find(
      (c) => c.cardType === 'CHARACTER' && c.abilities && c.abilities.length > 0
    );
    const p2Char = [...state.players.p2.hand, ...state.players.p2.deck].find(
      (c) => c.cardType === 'CHARACTER' && c.cardDefId === p1Char?.cardDefId
    );
    assert.ok(p1Char && p2Char, 'Expected matching characters for mirror match');

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: p1Char, canAttack: true, enteredTurn: 0 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: p2Char, canAttack: true, enteredTurn: 0 });
    state.activePlayerId = 'p2';

    const abName = p1Char.abilities![0].name;
    state.historyLog.push(`Ability [${abName}] buffed ${p2Char.cardDefId} (+1/+1).`);

    const vis = convertEngineToVisualState(state);
    const triggers = vis.recentAbilityTriggers ?? [];
    const lastCue = triggers[triggers.length - 1];
    assert.ok(lastCue, 'Expected ability trigger cue');
    assert.equal(lastCue.abilityName, abName);
    assert.equal(lastCue.ownerSide, 'OPPONENT', 'Mirror-match AI trigger must attribute to OPPONENT, not PLAYER');
    assert.equal(lastCue.summaryText, '+1/+1');
    assert.equal(lastCue.category, 'BUFF');
  });

  test('2. detectBattlefieldStateDiff distinguishes bounce/return-to-hand from real defeat', () => {
    const deck = createStandardComplianceRoster(cardBridge);
    const state = createInitialGameState({
      matchId: 'phase3-bounce-vs-defeat',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 88,
      shuffleDecks: false,
    });

    const bouncedUnit = state.players.p2.deck.find((c) => c.cardType === 'CHARACTER')!;
    const defeatedUnit = state.players.p2.deck.find(
      (c) => c.cardType === 'CHARACTER' && c.instanceId !== bouncedUnit.instanceId
    )!;
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: bouncedUnit, canAttack: true, enteredTurn: 0 });
    state.players.p2.battlefield.push({ slotId: 'slot_1', card: defeatedUnit, canAttack: true, enteredTurn: 0 });

    const prevVis = convertEngineToVisualState(state);

    // Bounce slot_0 back to p2 hand, and destroy slot_1 to breakroom
    state.players.p2.battlefield = [];
    bouncedUnit.currentZone = 'HAND';
    state.players.p2.hand.push(bouncedUnit);
    defeatedUnit.currentZone = 'BREAKROOM';
    state.players.p2.breakroom.push(defeatedUnit);

    const nextVis = convertEngineToVisualState(state);
    const diff = detectBattlefieldStateDiff(prevVis, nextVis);

    assert.equal(diff.bouncedSlotKeys.has('opp-0'), true, 'Bounced unit must be recorded in bouncedSlotKeys');
    assert.equal(diff.defeatedMinions['opp-0'], undefined, 'Bounced unit must NOT be treated as defeated');
    assert.ok(diff.defeatedMinions['opp-1'], 'Destroyed unit must be recorded in defeatedMinions');
    assert.equal(diff.bouncedSlotKeys.has('opp-1'), false);
  });

  test('3. All Official Set 1 Incidents (7) and Policies (4) map to distinct, appropriate spell families', () => {
    const expectedFamilies: Record<string, string> = {
      'bw-s1-016': 'BUFF',           // Triple-Shot Espresso
      'bw-s1-017': 'BUFF',           // Peer Coaching Session
      'bw-s1-018': 'GEAR_DISRUPT',   // Equipment Recall Notice
      'bw-s1-019': 'QUEUE_DISRUPT',  // Schedule Bottleneck
      'bw-s1-020': 'DEBUFF_CONTROL', // Pin Lockout
      'bw-s1-021': 'SHIFT_SURGE',    // Emergency Shift Extension
      'bw-s1-022': 'DESTROY',        // Emergency Power Surge
      'bw-s1-023': 'POLICY_SEAL',    // Priority Queue Override
      'bw-s1-024': 'POLICY_SEAL',    // Equipment Sign-Out Mandate
      'bw-s1-025': 'POLICY_SEAL',    // Mandatory Coffee Break
      'bw-s1-026': 'POLICY_SEAL',    // Weekend Overtime Mandate
    };

    const distinctFamilies = new Set<string>();
    for (const [id, expected] of Object.entries(expectedFamilies)) {
      const def =
        OFFICIAL_SET_1_CARDS.find((c: any) => c.id === id || c.templateId === id || c.playableId === id) ||
        cardBridge.getOfficialSet1PlayableDefinition(id);
      assert.ok(def, `Missing Official Set 1 card ${id}`);
      const profile = classifySpellVisualFamily({
        id,
        templateId: id,
        name: (def as any).name,
        cardType: (def as any).cardType,
        rarity: (def as any).rarity || 'COMMON',
        department: (def as any).department || 'ADMIN',
        shiftCost: (def as any).shiftCost ?? (def as any).baseCost ?? 1,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        keywords: [],
        abilityId: (def as any).abilityId || (def as any).abilities?.[0]?.abilityId,
        abilityEffectType: (def as any).abilities?.[0]?.effectType,
        abilityName: (def as any).abilityName || (def as any).abilities?.[0]?.name,
        abilityDesc: (def as any).abilityDesc || (def as any).abilities?.[0]?.customDescription,
        avatarGradient: '',
        iconName: 'FileText',
        flavor: '',
      });
      assert.equal(profile.family, expected, `Card ${(def as any).name} (${id}) expected ${expected}, got ${profile.family}`);
      distinctFamilies.add(profile.family);
    }

    assert.ok(distinctFamilies.size >= 7, `Expected >= 7 distinct spell families, got ${distinctFamilies.size}`);
  });

  test('4. Equipment attachment & detachment diffing detects hand/queue attachments and distinct gear styles', () => {
    const deck = createStandardComplianceRoster(cardBridge);
    const state = createInitialGameState({
      matchId: 'phase3-equip-diff',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 99,
      shuffleDecks: false,
    });

    const host = state.players.p1.deck.find((c) => c.cardType === 'CHARACTER')!;
    const eq = state.players.p1.deck.find((c) => c.cardType === 'EQUIPMENT')!;
    assert.ok(host && eq, 'Expected character & equipment in deck');

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 0 });
    const prevVis = convertEngineToVisualState(state);

    // Simulate equipment attachment (covers hand, AI, and Booking Queue arrival uniformly)
    host.attachments = [eq];
    const attachedVis = convertEngineToVisualState(state);
    const attachDiff = detectBattlefieldStateDiff(prevVis, attachedVis);

    assert.ok(attachDiff.newlyEquipped['player-0'], 'Expected newlyEquipped entry for player-0');
    assert.ok(attachDiff.newlyEquipped['player-0'].equipmentName.length > 0);

    // Simulate equipment destruction / detachment
    host.attachments = [];
    const detachedVis = convertEngineToVisualState(state);
    const detachDiff = detectBattlefieldStateDiff(attachedVis, detachedVis);
    assert.ok(detachDiff.newlyDetached['player-0'], 'Expected newlyDetached entry for player-0');

    // Verify distinct equipment visual styles across Official Set 1 Equipment
    assert.equal(classifyEquipmentVisualStyle({ name: 'Laminated Pass Holder' }).style, 'SHIELD');
    assert.equal(classifyEquipmentVisualStyle({ name: 'Sandbagged C-Stand Harness', grantedKeywords: ['Front Desk Guard'] }).style, 'GUARD');
    assert.equal(classifyEquipmentVisualStyle({ name: 'Master Override Keycard', grantedKeywords: ['Infiltration'] }).style, 'OFFENSE');
    assert.equal(classifyEquipmentVisualStyle({ name: 'Expedited Dolly Rig' }).style, 'UTILITY');
  });

  test('5. BoardMinionTile renders stacked simultaneous ability cues, slot reactions, and equipment callouts', () => {
    const sampleCard: GameViewCard = {
      id: 'phase3-minion',
      templateId: 'bw-s1-001',
      name: 'Test Specialist',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 2,
      efficiency: 3,
      stamina: 3,
      maxStamina: 3,
      keywords: [],
      avatarGradient: 'from-amber-600 to-amber-900',
      iconName: 'Wrench',
      flavor: 'Test',
    };

    const cues: AbilityTriggerCueView[] = [
      {
        id: 'cue-1',
        abilityName: 'Rabbit in a Hat',
        eventText: 'Ability [Rabbit in a Hat] buffed (+1/+0)',
        ownerSide: 'PLAYER',
        slotIndex: 0,
        turn: 2,
        summaryText: '+1 ATK',
        category: 'BUFF',
      },
      {
        id: 'cue-2',
        abilityName: 'Express Checkout',
        eventText: 'Player P1 drew 1 card via [Express Checkout]',
        ownerSide: 'PLAYER',
        slotIndex: 0,
        turn: 2,
        summaryText: 'Draw 1',
        category: 'DRAW',
      },
    ];

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: sampleCard,
        isPlayerMinion: true,
        abilityTriggerCues: cues,
        slotReaction: 'SILENCE',
        equipCallout: {
          equipmentName: 'Sandbagged C-Stand Harness',
          statText: '+1/+2 · FRONT DESK GUARD',
          style: 'GUARD',
        },
      })
    );

    // Both simultaneous cues rendered (neither dropped!)
    assert.ok(html.includes('Rabbit in a Hat'));
    assert.ok(html.includes('+1 ATK'));
    assert.ok(html.includes('Express Checkout'));
    assert.ok(html.includes('Draw 1'));
    assert.ok(html.includes('data-ability-category="BUFF"'));
    assert.ok(html.includes('data-ability-category="DRAW"'));

    // Slot reaction & equipment callout rendered
    assert.ok(html.includes('data-testid="minion-slot-reaction"'));
    assert.ok(html.includes('SILENCED'));
    assert.ok(html.includes('data-testid="minion-equip-callout"'));
    assert.ok(html.includes('Sandbagged C-Stand Harness'));
  });

  test('6. Reduced-motion CSS covers all Phase 3 spell, reaction, equipment, and queue animations', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    const reducedBlockIdx = css.indexOf('@media (prefers-reduced-motion: reduce)');
    assert.ok(reducedBlockIdx >= 0);
    const reducedSection = css.slice(reducedBlockIdx, reducedBlockIdx + 4200);

    for (const selector of [
      '.anim-spell-destroy',
      '.anim-spell-buff',
      '.anim-spell-debuff',
      '.anim-spell-gear',
      '.anim-spell-queue',
      '.anim-spell-shift',
      '.anim-target-buff',
      '.anim-target-silence',
      '.anim-equip-callout',
      '.anim-queue-disrupt',
    ]) {
      assert.ok(reducedSection.includes(selector), `Expected ${selector} in prefers-reduced-motion`);
    }
  });
});
