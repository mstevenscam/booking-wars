/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Regression Suite: Terminology & Card Classification Update (Pre-Stage 4C-2)
 *
 * Verifies that:
 * 1. Card types map to Work Study, Webco, Equipment, Policy.
 * 2. Departments map to Student, Tech, Anti Workstudy, CHAOS, 1/1.
 * 3. Shift Length appears consistently in player-facing UI without mutating engine mechanics.
 * 4. Stored card definitions, saved decks, and built-in cards retain pristine backward compatibility.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { getDepartmentDisplayName, getCardTypeDisplayName, CardView } from '../../components/CardView';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { CreatePlayableCardModal } from '../CreatePlayableCardModal';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { THEMES } from '../../../engine/theme';
import { GameViewCard } from '../../types';

describe('Terminology & Card Classification Verification Suite', () => {
  // 1. DEPARTMENT MAPPINGS
  describe('1. Department Display Name Mappings', () => {
    test('TECH maps to Student', () => {
      assert.strictEqual(getDepartmentDisplayName('TECH'), 'Student');
    });

    test('ADMIN maps to Tech', () => {
      assert.strictEqual(getDepartmentDisplayName('ADMIN'), 'Tech');
    });

    test('FACILITIES maps to Anti Workstudy', () => {
      assert.strictEqual(getDepartmentDisplayName('FACILITIES'), 'Anti Workstudy');
    });

    test('BOOKING maps to CHAOS', () => {
      assert.strictEqual(getDepartmentDisplayName('BOOKING'), 'CHAOS');
    });

    test('CHAOS maps to literal 1/1', () => {
      assert.strictEqual(getDepartmentDisplayName('CHAOS'), '1/1');
    });
  });

  // 2. CARD TYPE MAPPINGS
  describe('2. Card Type Display Name Mappings', () => {
    test('CHARACTER maps to Work Study', () => {
      assert.strictEqual(getCardTypeDisplayName('CHARACTER'), 'Work Study');
      assert.strictEqual(getCardTypeDisplayName('CHARACTER', true), 'Work Study');
    });

    test('INCIDENT maps to Webco or Webco (spell)', () => {
      assert.strictEqual(getCardTypeDisplayName('INCIDENT'), 'Webco');
      assert.strictEqual(getCardTypeDisplayName('INCIDENT', true), 'Webco (spell)');
    });

    test('EQUIPMENT maps to Equipment', () => {
      assert.strictEqual(getCardTypeDisplayName('EQUIPMENT'), 'Equipment');
      assert.strictEqual(getCardTypeDisplayName('EQUIPMENT', true), 'Equipment');
    });

    test('POLICY maps to Policy', () => {
      assert.strictEqual(getCardTypeDisplayName('POLICY'), 'Policy');
      assert.strictEqual(getCardTypeDisplayName('POLICY', true), 'Policy');
    });
  });

  // 3. THEME TOKENS
  describe('3. Engine Theme Dictionary Tokens', () => {
    test('humber_centre theme dictionary tokens contain updated terminology', () => {
      const tokens = THEMES.humber_centre.tokens;
      assert.strictEqual(tokens.shift_cost, 'Shift Length');
      assert.strictEqual(tokens.character, 'Work Study');
      assert.strictEqual(tokens.incident, 'Webco (spell)');
    });
  });

  // 4. COMPONENT RENDERING & PRESENTATION
  describe('4. Component Rendering Verification', () => {
    const testDave: GameViewCard = {
      id: 'test-dave',
      templateId: 'dave_maestro',
      name: 'Dave, Patch Bay Maestro',
      cardType: 'CHARACTER',
      rarity: 'SUPERVISOR',
      department: 'TECH',
      shiftCost: 4,
      efficiency: 4,
      stamina: 5,
      maxStamina: 5,
      keywords: ['Front Desk Guard'],
      abilityName: 'Gaffer Tape Patch',
      abilityDesc: 'Restore 3 Stamina.',
      flavor: 'Sample flavor',
      avatarGradient: 'from-amber-600 to-amber-900',
      iconName: 'Wrench',
    };

    const testBulb: GameViewCard = {
      id: 'test-bulb',
      templateId: 'bulb_catastrophe',
      name: 'Studio Bulb Catastrophe',
      cardType: 'INCIDENT',
      rarity: 'UNCOMMON',
      department: 'CHAOS',
      shiftCost: 3,
      efficiency: 0,
      stamina: 0,
      maxStamina: 0,
      keywords: [],
      abilityName: 'Shrapnel Burst',
      abilityDesc: 'Deal 2 damage to all units.',
      flavor: 'Sample flavor',
      avatarGradient: 'from-purple-600 to-purple-900',
      iconName: 'Flame',
    };

    test('CardView renders Shift Length in crystal tooltip, Student for TECH, and Work Study for CHARACTER', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: testDave })
      );

      assert.ok(markup.includes('Shift Length: 4'), 'CardView crystal must have Shift Length tooltip');
      assert.ok(markup.includes('Student'), 'TECH department must display Student');
      assert.ok(markup.includes('Work Study'), 'CHARACTER cardType must display Work Study');
    });

    test('CardView renders 1/1 for CHAOS and Webco for INCIDENT', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: testBulb })
      );

      assert.ok(markup.includes('Shift Length: 3'), 'CardView crystal must have Shift Length tooltip');
      assert.ok(markup.includes('1/1'), 'CHAOS department must display 1/1');
      assert.ok(markup.includes('Webco'), 'INCIDENT cardType must display Webco');
    });

    test('CardInspectorModal renders Shift Length and Webco (spell)', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, { card: testBulb, onClose: () => {} })
      );

      assert.ok(markup.includes('Shift Length'), 'Inspector must render Shift Length label');
      assert.ok(markup.includes('Webco (spell)'), 'Inspector must render Webco (spell) for incident');
      assert.ok(markup.includes('1/1'), 'Inspector must render 1/1 department');
    });

    test('CreatePlayableCardModal provides options with approved card types, departments, and Shift Length', () => {
      const mockRecord: any = {
        id: 'rec-1',
        originalFileName: 'card.png',
        classification: 'CARD_SCAN_FRONT',
        detectedYear: 2022,
        frontBinaryId: 'bin-1',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CreatePlayableCardModal, {
          isOpen: true,
          archiveRecord: mockRecord,
          onClose: () => {},
          onCardCreated: () => {},
        })
      );

      assert.ok(markup.includes('Work Study'), 'Modal must offer Work Study option');
      assert.ok(markup.includes('Webco (spell)'), 'Modal must offer Webco (spell) option');
      assert.ok(markup.includes('Student'), 'Modal must offer Student department');
      assert.ok(markup.includes('Anti Workstudy'), 'Modal must offer Anti Workstudy department');
      assert.ok(markup.includes('1/1'), 'Modal must offer 1/1 department');
      assert.ok(markup.includes('Shift Length'), 'Modal must label input as Shift Length');
    });
  });

  // 5. DATA PRESERVATION & CARD LIBRARY INVARIANTS
  describe('5. Data Preservation & Backward Compatibility', () => {
    test('CARD_LIBRARY retains all built-in cards without mutation to original costs or stats', () => {
      assert.strictEqual(CARD_LIBRARY.length, 22);
      const dave = CARD_LIBRARY.find((c) => c.templateId === 'dave_maestro');
      assert.ok(dave);
      assert.strictEqual(dave.shiftCost, 4);
      assert.strictEqual(dave.efficiency, 4);
      assert.strictEqual(dave.stamina, 5);
      assert.strictEqual(dave.department, 'TECH');
      assert.strictEqual(dave.cardType, 'CHARACTER');

      const maya = CARD_LIBRARY.find((c) => c.templateId === 'maya_warden');
      assert.ok(maya);
      assert.strictEqual(maya.department, 'ADMIN');
      assert.strictEqual(maya.cardType, 'CHARACTER');

      const bulb = CARD_LIBRARY.find((c) => c.templateId === 'bulb_catastrophe');
      assert.ok(bulb);
      assert.strictEqual(bulb.department, 'CHAOS');
      assert.strictEqual(bulb.cardType, 'INCIDENT');
    });
  });
});
