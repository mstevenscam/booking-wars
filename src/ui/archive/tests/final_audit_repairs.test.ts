/**
 * BOOKING WARS — Final Gameplay Acceptance Audit: Phase 6 focused repairs regression suite.
 * 1. Legacy imported Work Study characters (no isWorkStudy/subtype) validate as Work Study and are Helping Hand targets.
 * 2. Imported DOODLE FRONT pending decision exposes the human-readable card name.
 * 3. .battlefield-table-tilted no longer breaks 2D Chromium hit-testing.
 */
import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator.js';
import { LiveGameController } from '../matchBridge.js';
import type { PlayableCardDefinition } from '../types.js';
import { createInitialGameState, instantiateCard } from '../../../engine/index.js';
import type { CardDefinition, GameState } from '../../../engine/index.js';

function playable(over: Partial<PlayableCardDefinition> & { playableCardId: string; displayName: string }): PlayableCardDefinition {
  return {
    archiveId: null,
    variationName: 'Standard Roster',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    attack: 2,
    health: 3,
    maxHealth: 3,
    efficiency: 2,
    stamina: 3,
    maxStamina: 3,
    keywords: [],
    abilityName: null,
    abilityDesc: null,
    flavor: '',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...over,
  } as PlayableCardDefinition;
}

function buildState(defs: CardDefinition[]): GameState {
  const filler: CardDefinition[] = Array.from({ length: 15 }, (_, i) => ({
    id: `filler_${i}`, name: `Filler ${i}`, cardType: 'CHARACTER', baseCost: 1, attack: 2, health: 4,
    efficiency: 2, stamina: 4, isWorkStudy: true, subtype: 'WORK_STUDY', abilities: [],
  } as CardDefinition));
  const deck = filler.flatMap(d => [d, d]);
  const state = createInitialGameState({ matchId: 'final-audit-repairs', p1Deck: deck, p2Deck: deck });
  const registry: Record<string, CardDefinition> = { ...(state.cardRegistry || {}) };
  for (const d of [...filler, ...defs]) registry[d.id] = d;
  state.cardRegistry = registry;
  state.status = 'ACTIVE';
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.players.p1.currentShift = 10;
  state.players.p1.baseShiftCapacity = 10;
  state.players.p2.currentShift = 10;
  state.players.p1.hand = [];
  state.players.p1.battlefield = [];
  return state;
}

function makeController(state: GameState): LiveGameController {
  const storage = new ArchiveStorage();
  const c = new LiveGameController(cardBridge, storage, new CardArtworkManager(storage));
  (c as any).engineState = state;
  (c as any).syncVisualState();
  return c;
}

describe('Final Audit Repairs', () => {
  test('1. Legacy imported Work Study characters validate and receive ANIME LIGHT METER buff', () => {
    const validator = new CardCompatibilityValidator();
    const diana = playable({ playableCardId: 'play-diana-legacy', displayName: 'DIANA' });
    assert.equal((diana as any).isWorkStudy, undefined);
    assert.equal((diana as any).subtype, undefined);
    const report = validator.validate(diana);
    assert.equal(report.isPlayable, true, report.errors.join('; '));
    assert.equal(report.engineCardDefinition?.isWorkStudy, true);
    assert.equal(report.engineCardDefinition?.subtype, 'WORK_STUDY');

    const dianaDef = cardBridge.convertPlayableToEngineCardDefinition(diana);
    const meter = playable({
      playableCardId: 'play-anime-light-meter',
      displayName: 'ANIME LIGHT METER',
      cardType: 'EQUIPMENT' as any,
      abilityId: 'ABILITY_HELPING_HAND',
      abilityName: 'Helping Hand',
      abilityDesc: 'Give a friendly Work Study +2/+2.',
      attack: 0, health: 0, maxHealth: 0, efficiency: 0, stamina: 0, maxStamina: 0,
    });
    const meterReport = validator.validate(meter);
    const meterDef = cardBridge.convertPlayableToEngineCardDefinition(meter);
    assert.ok(meterReport.isPlayable);

    // Strict rejections remain.
    for (const [name, over] of [
      ['ws-false', { isWorkStudy: false }],
      ['faculty', { subtype: 'FACULTY' }],
      ['supervisor', { rarity: 'SUPERVISOR' }],
    ] as const) {
      const r = validator.validate(playable({ playableCardId: `play-${name}`, displayName: name === 'faculty' ? 'Prof. X' : name === 'supervisor' ? 'Supervisor Y' : 'Z', ...(over as any) }));
      assert.notEqual(r.engineCardDefinition?.isWorkStudy, true, `${name} must not be Work Study`);
    }
    const eq = validator.validate(playable({ playableCardId: 'play-eq', displayName: 'GEAR', cardType: 'EQUIPMENT' as any, isWorkStudy: true } as any));
    assert.equal(eq.isPlayable, false, 'EQUIPMENT classified Work Study is rejected');

    const state = buildState([dianaDef, meterDef]);
    const diaInst = instantiateCard(dianaDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: diaInst, canAttack: true, enteredTurn: 1 } as any);
    const meterInst = instantiateCard(meterDef, 'p1', 'HAND');
    state.players.p1.hand.push(meterInst);
    const controller = makeController(state);
    const beforeAtk = diaInst.attack, beforeHp = diaInst.health;

    const played = controller.playCard(meterInst.instanceId, 0, diaInst.instanceId);
    if (state.pendingDecision) {
      assert.equal(controller.resolvePendingDecision(diaInst.instanceId), true);
    } else {
      assert.equal(played, true);
    }
    assert.equal(state.pendingDecision, null);
    assert.equal(diaInst.attack, (beforeAtk as number) + 2);
    assert.equal(diaInst.health, (beforeHp as number) + 2);
  });

  test('2. Imported DOODLE FRONT pending decision shows human-readable name and resolves', () => {
    const doodleP = playable({
      playableCardId: 'play-1794936285427-ydpie',
      displayName: 'DOODLE FRONT',
      cardType: 'INCIDENT' as any,
      shiftCost: 3,
      abilityId: 'ABILITY_COFFEE_BREAK',
      abilityName: 'Red bull',
      abilityDesc: 'Recover Health.',
    });
    const allyP = playable({ playableCardId: 'play-ally', displayName: 'ALLY' });
    const doodleDef = cardBridge.convertPlayableToEngineCardDefinition(doodleP);
    const allyDef = cardBridge.convertPlayableToEngineCardDefinition(allyP);
    const state = buildState([doodleDef, allyDef]);
    const ally = instantiateCard(allyDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: ally, canAttack: true, enteredTurn: 1 } as any);
    const doodle = instantiateCard(doodleDef, 'p1', 'HAND');
    state.players.p1.hand.push(doodle);
    const controller = makeController(state);

    assert.equal(controller.playCard(doodle.instanceId, 0), true);
    const pd = controller.getState().pendingDecision as any;
    assert.ok(pd, 'pendingDecision populated');
    assert.equal(pd.sourceCardName, 'DOODLE FRONT');
    assert.ok(!String(pd.title).includes('play-1794936285427-ydpie'));
    assert.ok(pd.eligibleSlots && pd.eligibleSlots.length >= 1, 'eligible friendly slots present');

    assert.equal(controller.resolvePendingDecision(ally.instanceId), true);
    assert.equal(state.pendingDecision, null);
    assert.equal(controller.getState().pendingDecision, null);
    assert.ok(state.players.p1.breakroom.some(c => c.instanceId === doodle.instanceId), 'DOODLE FRONT in Breakroom');
  });

  test('3. .battlefield-table-tilted preserves class without 3D transform that broke hit-testing', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    const m = css.match(/\.battlefield-table-tilted\s*\{([^}]*)\}/);
    assert.ok(m, '.battlefield-table-tilted class definition preserved');
    assert.ok(!/preserve-3d/.test(m![1]));
    assert.ok(!/rotateX\(10deg\)/.test(m![1]));
    assert.ok(/\.battlefield-3d-perspective\s*\{/.test(css));
  });
});
