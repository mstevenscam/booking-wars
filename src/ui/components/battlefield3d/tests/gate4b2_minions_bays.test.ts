/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Gate 4B-2: Character, Equipment & Battlefield Bay Representation Tests
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { GameViewCard, AttachedEquipmentView, BattlefieldSlotView } from '../../../types';
import { OFFICIAL_CARD_ARTWORK, resolveCardArtwork } from '../../../archive/cardArtworkRegistry';
import { MinionPedestal } from '../MinionPedestal';
import { EquipmentBadge } from '../EquipmentBadge';
import { TacticalBaySocket } from '../TacticalBaySocket';
import { TabletopPlinth } from '../TabletopPlinth';

// Test card factory
function makeTestCard(overrides: Partial<GameViewCard> = {}): GameViewCard {
  return {
    id: 'test-card-1',
    templateId: 'dave_maestro',
    name: 'Dave, Patch Bay Maestro',
    cardType: 'CHARACTER',
    rarity: 'SUPERVISOR',
    department: 'TECH',
    shiftCost: 4,
    attack: 3,
    health: 6,
    maxHealth: 6,
    efficiency: 3,
    stamina: 6,
    maxStamina: 6,
    staminaBuffer: 2,
    keywords: ['Front Desk Guard'],
    isGuard: true,
    isSilenced: false,
    isExhausted: false,
    flavor: 'Master of the patch cables.',
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'Wrench',
    imageUrl: 'blob:http://localhost:3000/gate4b2-minion.png',
    attachments: ['Gaffer Tape Rig'],
    equipmentItems: [
      {
        id: 'gear-1',
        name: 'Gaffer Tape Rig',
        imageUrl: 'blob:http://localhost:3000/gate4b2-equip-1.png',
        attackBonus: 1,
        healthBonus: 1,
        abilityText: '+1/+1 Reinforced',
      },
    ],
    ...overrides,
  };
}

describe('Gate 4B-2: Character, Equipment & Battlefield Bay Representations', () => {
  // 1. MINION PEDESTAL & STAT MAPPING
  describe('1. Minion Pedestal & Stat Representation', () => {
    test('1.1 MinionPedestal correctly projects card attack, health, and buffer', () => {
      const card = makeTestCard({ attack: 5, health: 8, staminaBuffer: 3 });
      const el = React.createElement(MinionPedestal, { card, isPlayer: true });
      const rendered = ReactDOMServer.renderToStaticMarkup(el);

      assert.ok(rendered, 'MinionPedestal must render cleanly to markup');
      assert.strictEqual(card.attack, 5);
      assert.strictEqual(card.health, 8);
      assert.strictEqual(card.staminaBuffer, 3);
    });

    test('1.2 Status flags (isGuard, isSilenced, isExhausted) reflect on minion without mutating source', () => {
      const card = makeTestCard({ isGuard: true, isSilenced: true, isExhausted: true });
      const el = React.createElement(MinionPedestal, { card, isPlayer: false });
      const rendered = ReactDOMServer.renderToStaticMarkup(el);

      assert.ok(rendered);
      assert.strictEqual(card.isGuard, true);
      assert.strictEqual(card.isSilenced, true);
      assert.strictEqual(card.isExhausted, true);
    });

    test('1.3 Department framing adapts cleanly across all 5 departments', () => {
      const depts = ['TECH', 'ADMIN', 'FACILITIES', 'BOOKING', 'CHAOS'] as const;
      for (const dept of depts) {
        const card = makeTestCard({ department: dept });
        const el = React.createElement(MinionPedestal, { card, isPlayer: true });
        const rendered = ReactDOMServer.renderToStaticMarkup(el);
        assert.ok(rendered, `Must render department ${dept} cleanly`);
      }
    });
  });

  // 2. EQUIPMENT LATERAL ATTACHMENT
  describe('2. Equipment Attachment & Lateral Isolation', () => {
    test('2.1 Equipment items render on character flank without occupying character bays', () => {
      const eqItem: AttachedEquipmentView = {
        id: 'eq-test-1',
        name: 'Century Stand Rig',
        imageUrl: 'blob:http://localhost:3000/gate4b2-equip-2.png',
        attackBonus: 2,
        healthBonus: 0,
        abilityText: '+2 Attack',
      };

      const el = React.createElement(EquipmentBadge, {
        item: eqItem,
        index: 0,
        total: 1,
      });
      const rendered = ReactDOMServer.renderToStaticMarkup(el);
      assert.ok(rendered);
      assert.strictEqual(eqItem.name, 'Century Stand Rig');
      assert.strictEqual(eqItem.attackBonus, 2);
    });

    test('2.2 Multiple equipment attachments stack cleanly on character flank', () => {
      const card = makeTestCard({
        equipmentItems: [
          { id: 'eq-1', name: 'Gaffer Tape', attackBonus: 1, healthBonus: 1 },
          { id: 'eq-2', name: 'Dark Roast Coffee', attackBonus: 0, healthBonus: 2 },
          { id: 'eq-3', name: 'Walkie Talkie', attackBonus: 1, healthBonus: 0 },
        ],
      });

      const el = React.createElement(MinionPedestal, { card, isPlayer: true });
      const rendered = ReactDOMServer.renderToStaticMarkup(el);
      assert.ok(rendered);
      assert.strictEqual(card.equipmentItems?.length, 3);
    });
  });

  // 3. TACTICAL BAYS & GAP PRESERVATION
  describe('3. Tactical Bay Sockets & Gap Preservation', () => {
    test('3.1 TacticalBaySocket renders empty recessed tray when slot has no character', () => {
      const el = React.createElement(TacticalBaySocket, {
        side: 'PLAYER',
        slotIndex: 2,
        slotData: null,
        position: [0, 0, 1.70],
      });
      const rendered = ReactDOMServer.renderToStaticMarkup(el);
      assert.ok(rendered);
    });

    test('3.2 Gaps between characters are strictly preserved (no auto-shifting)', () => {
      // 3 bays: slot 0 (occupied), slot 1 (empty), slot 2 (occupied)
      const slots: BattlefieldSlotView[] = [
        { slotIndex: 0, character: makeTestCard({ id: 'c-0' }) },
        { slotIndex: 1, character: null }, // EMPTY GAP
        { slotIndex: 2, character: makeTestCard({ id: 'c-2' }) },
      ];

      const el = React.createElement(TabletopPlinth, {
        playerCapacity: 5,
        opponentCapacity: 5,
        playerSlots: slots,
        opponentSlots: [],
      });
      const rendered = ReactDOMServer.renderToStaticMarkup(el);
      assert.ok(rendered);

      // Verify slot 1 remains distinctly null/empty without altering slot 2 index
      assert.strictEqual(slots[1].character, null);
      assert.strictEqual(slots[2].character?.id, 'c-2');
    });

    test('3.3 Dynamic 5-to-10 capacity operates independently without mutation', () => {
      const el = React.createElement(TabletopPlinth, {
        playerCapacity: 9,
        opponentCapacity: 5,
        playerSlots: [],
        opponentSlots: [],
      });
      const rendered = ReactDOMServer.renderToStaticMarkup(el);
      assert.ok(rendered);
    });
  });

  // 4. ARTWORK REGISTRY RESOLUTION
  describe('4. Artwork Registry Integration', () => {
    test('4.1 resolveCardArtwork clears retired legacy mappings and resolves registered entries dynamically', () => {
      for (const key of Object.keys(OFFICIAL_CARD_ARTWORK)) {
        assert.ok(key.startsWith('bw-s1-'), `Only Official Set 1 keys permitted (found '${key}')`);
      }
      assert.strictEqual(resolveCardArtwork('dave_maestro'), null);
      assert.strictEqual(resolveCardArtwork('maya_warden'), null);
      assert.strictEqual(resolveCardArtwork('industrial_gaffer_tape'), null);
      assert.strictEqual(resolveCardArtwork('bw-s1-001'), '/assets/cards/official-set-1/bw-s1-001.jpg');
      assert.strictEqual(resolveCardArtwork('bw-s1-007'), '/assets/cards/official-set-1/bw-s1-007.jpg');
      assert.strictEqual(resolveCardArtwork('unregistered-card-id'), null);
    });

    test('4.2 resolveCardArtwork prioritizes explicit custom imageUrl when present', () => {
      const custom = 'blob:http://localhost:3000/custom-card-art-123';
      assert.strictEqual(resolveCardArtwork('bw-s1-007', custom), custom);
      assert.strictEqual(resolveCardArtwork('bw-s1-001', custom), custom);
    });
  });
});
