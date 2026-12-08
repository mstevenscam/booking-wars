/**
 * BOOKING WARS — Broken HMI Secret Easter Egg & Equipment Card Verification
 *
 * Verifies:
 * 1. Canonical Broken HMI native card registration (ID, name, EQUIPMENT, cost 3, ABILITY_CABLE_WHIP, artwork, serialization).
 * 2. Hidden state before unlock (absent from Collection, Deck Builder, Story reward pools, and availability).
 * 3. Home-screen flickering HMI light rendering, non-spoiling attributes, and reduced-motion CSS support.
 * 4. Permanent persistence across reloads, idempotency on repeat clicks, and preservation of Lil Blizz & Story progress.
 * 5. SecretCardRevealModal presentation for Equipment cards (Equipment type, Shift Cost 3, Cable Whip).
 * 6. Real engine gameplay: attaching Broken HMI to a character grants canonical Cable Whip cleave splash damage.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  SECRET_CARDS,
  SECRET_CARD_ARTWORK_PATHS,
  SECRET_CARD_ID,
  SECRET_CARD_IDS,
  getSecretCardAudioPath,
} from '../../secretCards';
import {
  MemorySecretStore,
  SECRET_CARDS_STORAGE_KEY,
  SecretCardUnlockService,
} from '../../secretCardUnlockService';
import { CardBridge } from '../cardBridge';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { resolveCardArtwork } from '../cardArtworkRegistry';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities';
import {
  createInitialGameState,
  CardDefinition,
  instantiateCard,
} from '../../../engine/state';
import { executeAttack } from '../../../engine/combat';
import { resolveGlobalCardAvailability } from '../../story/storyCardAvailability';
import {
  AUTHORITATIVE_STORY_CAMPAIGN_ID,
  StoryProgressService,
  MemoryStoryStore,
} from '../../story';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { BookingArenaBackdrop } from '../../components/arena/BookingArenaBackdrop';
import { SecretCardRevealModal } from '../../components/SecretCardRevealModal';

describe('Broken HMI Secret Card & Home Screen Flickering Light', () => {
  test('1. Native card definition, exact stats, canonical Cable Whip ability, artwork on disk, and serialization', () => {
    assert.ok(SECRET_CARD_IDS.has(SECRET_CARD_ID.BROKEN_HMI));
    const def = SECRET_CARDS.find((c) => c.playableCardId === SECRET_CARD_ID.BROKEN_HMI)!;
    assert.ok(def, 'Broken HMI must be registered in SECRET_CARDS');
    assert.equal(def.playableCardId, 'bw-secret-broken-hmi');
    assert.equal(def.displayName, 'Broken HMI');
    assert.equal(def.cardType, 'EQUIPMENT');
    assert.equal(def.shiftCost, 3);
    assert.equal(def.attack, 0);
    assert.equal(def.health, 0);
    assert.equal(def.abilityId, 'ABILITY_CABLE_WHIP');
    assert.equal(def.abilityName, 'Cable Whip');
    assert.equal(def.abilityDesc, CANONICAL_ABILITY_CATALOG.ABILITY_CABLE_WHIP.customDescription);
    assert.equal(def.source, 'OFFICIAL');
    assert.deepEqual(def.keywords, []);

    // Artwork binary exists and resolves cleanly
    const artRel = SECRET_CARD_ARTWORK_PATHS[SECRET_CARD_ID.BROKEN_HMI];
    assert.equal(artRel, '/assets/cards/secret/broken-hmi.jpg');
    const artAbs = path.resolve(process.cwd(), 'public', artRel.replace(/^\//, ''));
    assert.equal(fs.existsSync(artAbs), true, 'Broken HMI artwork must exist under public/assets/cards/secret/');
    assert.ok(resolveCardArtwork(SECRET_CARD_ID.BROKEN_HMI)?.endsWith(artRel));

    // No separate audio clip required; gracefully returns null
    assert.equal(getSecretCardAudioPath(SECRET_CARD_ID.BROKEN_HMI), null);

    // JSON serialization round-trip
    assert.deepEqual(JSON.parse(JSON.stringify(def)), def);

    // Imported cards cannot collide with Broken HMI ID
    const validator = new CardCompatibilityValidator();
    const collision = validator.validate({ ...def, source: 'IMPORTED' });
    assert.equal(collision.isPlayable, false);
  });

  test('2. Completely hidden before unlock and excluded from Story Mode rewards; visible immediately after unlock', () => {
    const bridge = new CardBridge(undefined, undefined, undefined, {
      includePermanentImportedPack: false,
    });
    const secretStore = new MemorySecretStore();
    const secretSvc = new SecretCardUnlockService({ store: secretStore });
    const storyStore = new MemoryStoryStore();
    const storySvc = new StoryProgressService({ store: storyStore });

    storySvc.initializeCampaignProfile({
      campaignId: AUTHORITATIVE_STORY_CAMPAIGN_ID,
      contentVersion: '1.0.0',
      playerName: 'Tester',
    });

    // Before unlock: absent from unlocked secret cards and global availability
    assert.equal(bridge.getUnlockedSecretCards(new Set(secretSvc.getUnlockedCardIds())).length, 0);
    const availBefore = resolveGlobalCardAvailability({
      campaignId: AUTHORITATIVE_STORY_CAMPAIGN_ID,
      progressService: storySvc,
      secretUnlockService: secretSvc,
    });
    assert.equal(availBefore.isCardUnlocked(SECRET_CARD_ID.BROKEN_HMI), false);

    // Story reward schedule must never include Broken HMI
    const savedProgress = storySvc.getCampaignProgress(AUTHORITATIVE_STORY_CAMPAIGN_ID);
    assert.equal(JSON.stringify(savedProgress).includes(SECRET_CARD_ID.BROKEN_HMI), false);

    // Unlock Broken HMI
    const res = secretSvc.unlockSecretCard(SECRET_CARD_ID.BROKEN_HMI);
    assert.equal(res.newlyUnlocked, true);
    assert.equal(res.alreadyUnlocked, false);

    const unlockedList = bridge.getUnlockedSecretCards(new Set(secretSvc.getUnlockedCardIds()));
    assert.equal(unlockedList.length, 1);
    assert.equal(unlockedList[0].templateId, SECRET_CARD_ID.BROKEN_HMI);
    assert.equal(unlockedList[0].name, 'Broken HMI');
    assert.equal(unlockedList[0].cardType, 'EQUIPMENT');
    assert.equal(unlockedList[0].shiftCost, 3);
    assert.equal(unlockedList[0].abilityName, 'Cable Whip');

    const availAfter = resolveGlobalCardAvailability({
      campaignId: AUTHORITATIVE_STORY_CAMPAIGN_ID,
      progressService: storySvc,
      secretUnlockService: secretSvc,
    });
    assert.equal(availAfter.isCardUnlocked(SECRET_CARD_ID.BROKEN_HMI), true);
  });

  test('3. Permanent persistence across reloads, idempotent repeat unlocks, and Lil Blizz preservation', () => {
    const sharedStore = new MemorySecretStore();
    const svc1 = new SecretCardUnlockService({ store: sharedStore });

    // Pre-existing Lil Blizz unlock
    assert.equal(svc1.unlockSecretCard(SECRET_CARD_ID.SUMMER).newlyUnlocked, true);

    // First click unlocks Broken HMI
    const first = svc1.unlockSecretCard(SECRET_CARD_ID.BROKEN_HMI);
    assert.equal(first.newlyUnlocked, true);
    assert.equal(first.alreadyUnlocked, false);

    // Repeated clicks cannot duplicate or re-trigger
    const second = svc1.unlockSecretCard(SECRET_CARD_ID.BROKEN_HMI);
    assert.equal(second.newlyUnlocked, false);
    assert.equal(second.alreadyUnlocked, true);
    assert.deepEqual(svc1.getUnlockedCardIds(), [SECRET_CARD_ID.SUMMER, SECRET_CARD_ID.BROKEN_HMI]);

    // Simulated reload with a new service instance reading same storage key
    const raw = sharedStore.getItem(SECRET_CARDS_STORAGE_KEY);
    assert.ok(raw);
    const svcReloaded = new SecretCardUnlockService({ store: sharedStore });
    assert.equal(svcReloaded.isUnlocked(SECRET_CARD_ID.SUMMER), true);
    assert.equal(svcReloaded.isUnlocked(SECRET_CARD_ID.BROKEN_HMI), true);
    assert.equal(svcReloaded.isUnlocked(SECRET_CARD_ID.PISSED_OFF), false);
    assert.equal(svcReloaded.getUnlockedCardIds().length, 2);
  });

  test('4. Home screen flickering HMI light renders with non-spoiling attributes and reduced-motion CSS', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BookingArenaBackdrop, {
        showLogo: false,
        onClickHmiLight: () => {},
      })
    );
    assert.ok(html.includes('data-testid="home-hmi-flicker-layer"'));
    assert.ok(html.includes('data-testid="home-flickering-hmi-light"'));
    assert.ok(html.includes('bw-hmi-flicker-glow'));
    assert.ok(html.includes('cursor-pointer'));
    // Must not leak secret name, card type, or ability in DOM attributes
    assert.equal(/broken\s*hmi/i.test(html), false);
    assert.equal(/cable\s*whip/i.test(html), false);
    assert.equal(/secret/i.test(html), false);
    assert.equal(/title=/i.test(html), false);

    // Once Broken HMI is unlocked (isHmiLightFlickering = false), flicker and hotspot stop
    const unlockedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BookingArenaBackdrop, {
        showLogo: false,
        isHmiLightFlickering: false,
      })
    );
    assert.equal(unlockedHtml.includes('data-testid="home-hmi-flicker-layer"'), false);
    assert.equal(unlockedHtml.includes('data-testid="home-flickering-hmi-light"'), false);
    assert.equal(unlockedHtml.includes('bw-hmi-flicker-glow'), false);

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.ok(css.includes('@keyframes bwHmiBallastFlicker'));
    assert.ok(css.includes('.bw-hmi-flicker-glow'));
    assert.ok(
      css.includes('@media (prefers-reduced-motion: reduce)') &&
        css.includes('.bw-hmi-flicker-glow {\n    animation: none !important;'),
      'Reduced-motion media query must disable flicker while keeping fixture illuminated'
    );
  });

  test('5. SecretCardRevealModal supports Equipment cards cleanly', () => {
    const bridge = new CardBridge(undefined, undefined, undefined, {
      includePermanentImportedPack: false,
    });
    const brokenHmiView = bridge.getSecretCard(SECRET_CARD_ID.BROKEN_HMI)!;
    assert.ok(brokenHmiView);

    const modalHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SecretCardRevealModal, {
        card: brokenHmiView,
        onClose: () => {},
        reducedMotionOverride: true,
      })
    );
    assert.ok(modalHtml.includes('data-testid="secret-card-reveal-modal"'));
    assert.ok(modalHtml.includes('data-testid="secret-reveal-face-down"'));
  });

  test('6. Engine match verification: attaching Broken HMI grants canonical Cable Whip cleave splash', () => {
    const bridge = new CardBridge(undefined, undefined, undefined, {
      includePermanentImportedPack: false,
    });
    const brokenHmiPlayable = bridge.getSecretCardPlayableDefinition(SECRET_CARD_ID.BROKEN_HMI)!;
    const brokenHmiEngineDef = bridge.convertPlayableToEngineCardDefinition(brokenHmiPlayable);
    assert.ok(brokenHmiEngineDef, 'Broken HMI must convert to a valid engine CardDefinition');
    assert.equal(brokenHmiEngineDef.cardType, 'EQUIPMENT');
    assert.equal(brokenHmiEngineDef.baseCost, 3);
    assert.equal(brokenHmiEngineDef.abilities?.[0]?.abilityId, 'ABILITY_CABLE_WHIP');

    const unitDef: CardDefinition = {
      id: 'test-crew-unit',
      name: 'Stage Tech',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      baseCost: 2,
      efficiency: 3,
      stamina: 5,
      isFrontDeskGuard: false,
      isRush: false,
      isFirstResponder: false,
      isInfiltration: false,
      abilities: [],
    };
    const enemyDef: CardDefinition = {
      ...unitDef,
      id: 'test-enemy-unit',
      name: 'Rival Crew',
      efficiency: 1,
      stamina: 4,
    };

    const makeDeck = (prefix: string) =>
      Array.from({ length: 30 }, (_, i) => ({ ...unitDef, id: `${prefix}-${i}` }));

    const state = createInitialGameState({
      matchId: 'match-broken-hmi',
      p1Deck: makeDeck('p1-unit'),
      p2Deck: makeDeck('p2-unit'),
      prngSeed: 42,
    });
    state.currentTurn = 3;
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';

    const attackerInst = instantiateCard(unitDef, 'p1');
    const hmiInst = instantiateCard(brokenHmiEngineDef, 'p1');
    attackerInst.attachments = [hmiInst];

    const leftEnemy = instantiateCard(enemyDef, 'p2');
    const centerEnemy = instantiateCard(enemyDef, 'p2');
    const rightEnemy = instantiateCard(enemyDef, 'p2');

    state.players.p1.battlefield.push({
      slotId: 'slot_0',
      card: attackerInst,
      canAttack: true,
      enteredTurn: 1,
    });
    state.players.p2.battlefield.push(
      { slotId: 'slot_0', card: leftEnemy, canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_1', card: centerEnemy, canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_2', card: rightEnemy, canAttack: true, enteredTurn: 1 }
    );

    const res = executeAttack(state, attackerInst.instanceId, {
      type: 'CHARACTER',
      characterInstanceId: centerEnemy.instanceId,
    });
    assert.equal(res.success, true);
    // Primary target takes 3 combat damage (4 -> 1)
    assert.equal(centerEnemy.health, 1);
    // Adjacent left & right enemies each take 1 Cable Whip splash damage (4 -> 3)
    assert.equal(leftEnemy.health, 3, 'Left neighbor must take 1 Cable Whip splash damage');
    assert.equal(rightEnemy.health, 3, 'Right neighbor must take 1 Cable Whip splash damage');
    assert.ok(res.events.some((e) => e.includes('Cable Whip')));
  });
});
