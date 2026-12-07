/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3F: Premium Collectible Card Presentation & Visual Identity Test Suite
 * 
 * Verifies all Stage 3F requirements:
 * 1. Card Rendering by Type:
 *    - Character: Character frame, name, department, Shift crystal, Efficiency and Stamina medallions.
 *    - Equipment: Industrial blueprint frame (bg-blueprint-grid), Gear Attachment badge.
 *    - Incident: Caution hazard frame (bg-caution-hatch), Disruptive Incident badge.
 *    - Policy: Institutional directive parchment (bg-institutional-parchment), Policy Directive badge.
 *    - Non-character cards do not display misleading 0/0 combat medallions.
 * 2. Display of Names, Stats, and Keywords:
 *    - Correct name, shift cost, efficiency, stamina, influence, and keywords.
 *    - Guard badge and Buffer badge cleanly positioned.
 * 3. Physical Scanned Artwork & Fallbacks:
 *    - Original scanned card image renders uncropped via img tag when imageUrl is provided.
 *    - Missing artwork renders high-polish vector schematic fallback with department gradient.
 * 4. Rarity Treatments & Holographic Shimmer:
 *    - COMMON, UNCOMMON, RARE, SUPERVISOR rarity bezels and gem sockets.
 *    - RARE and SUPERVISOR cards render holographic foil shimmer layer (card-holo-shimmer).
 * 5. Responsive Sizing & Presentation Across Screens:
 *    - Supported sizes: compact, standard, large, board.
 *    - Consistent card presentation across HandFan, BoardMinionTile, and CardInspectorModal.
 * 6. Preservation of Card IDs & Playable Definitions:
 *    - Stable cardDefId, playable definitions, and 15 built-in cards preserved.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { CardView, getDepartmentColor, getDepartmentDisplayName } from '../../components/CardView';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { HandFan } from '../../components/HandFan';
import { GameViewCard } from '../../types';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();

function createSampleCard(overrides: Partial<GameViewCard>): GameViewCard {
  return {
    id: overrides.id || 'card_sample_1',
    templateId: overrides.templateId || 'tpl_sample_1',
    name: overrides.name || 'Sample Technician',
    cardType: overrides.cardType || 'CHARACTER',
    rarity: overrides.rarity || 'COMMON',
    department: overrides.department || 'TECH',
    shiftCost: overrides.shiftCost !== undefined ? overrides.shiftCost : 2,
    efficiency: overrides.efficiency !== undefined ? overrides.efficiency : 2,
    stamina: overrides.stamina !== undefined ? overrides.stamina : 3,
    maxStamina: overrides.maxStamina !== undefined ? overrides.maxStamina : 3,
    influence: overrides.influence !== undefined ? overrides.influence : 1,
    keywords: overrides.keywords ? [...overrides.keywords] : [],
    flavor: overrides.flavor || 'Always double checks the XLR connections.',
    avatarGradient: overrides.avatarGradient || 'from-amber-600 via-amber-700 to-amber-900',
    iconName: overrides.iconName || 'Wrench',
    imageUrl: overrides.imageUrl,
    abilityName: overrides.abilityName,
    abilityDesc: overrides.abilityDesc,
    isGuard: overrides.isGuard,
    staminaBuffer: overrides.staminaBuffer,
    isExhausted: overrides.isExhausted,
  };
}

describe('Stage 3F — Premium Collectible Card Presentation & Visual Identity', () => {

  // ============================================================================
  // 1. CARD RENDERING BY TYPE
  // ============================================================================

  describe('1. Card Rendering by Type', () => {
    test('Character card renders character frame, name, shift cost, and attack/stamina medallions', () => {
      const charCard = createSampleCard({
        name: 'Dave Maestro',
        cardType: 'CHARACTER',
        rarity: 'SUPERVISOR',
        shiftCost: 4,
        efficiency: 3,
        stamina: 5,
        maxStamina: 5,
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: charCard })
      );

      assert.ok(markup.includes('Dave Maestro'));
      assert.ok(markup.includes('card-frame-character'));
      assert.ok(markup.includes('stat-medallion-attack'));
      assert.ok(markup.includes('stat-medallion-stamina'));
      assert.ok(markup.includes('mana-crystal-facet'));
    });

    test('Equipment card renders blueprint grid silhouette and gear badge without 0/0 combat medallions', () => {
      const equipCard = createSampleCard({
        name: 'Reinforced C-Stand',
        cardType: 'EQUIPMENT',
        rarity: 'UNCOMMON',
        department: 'TECH',
        shiftCost: 2,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: equipCard })
      );

      assert.ok(markup.includes('Reinforced C-Stand'));
      assert.ok(markup.includes('card-frame-equipment'));
      assert.ok(markup.includes('bg-blueprint-grid'));
      assert.ok(markup.includes('GEAR ATTACHMENT'));

      // Non-character cards must NOT render 0/0 combat attack/stamina medallions
      assert.equal(markup.includes('stat-medallion-attack'), false);
      assert.equal(markup.includes('stat-medallion-stamina'), false);
    });

    test('Incident card renders hazard warning frame and disruptive incident badge', () => {
      const incidentCard = createSampleCard({
        name: 'Projector Bulb Catastrophe',
        cardType: 'INCIDENT',
        rarity: 'COMMON',
        department: 'CHAOS',
        shiftCost: 1,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: incidentCard })
      );

      assert.ok(markup.includes('Projector Bulb Catastrophe'));
      assert.ok(markup.includes('card-frame-incident'));
      assert.ok(markup.includes('bg-caution-hatch'));
      assert.ok(markup.includes('DISRUPTIVE INCIDENT'));

      assert.equal(markup.includes('stat-medallion-attack'), false);
      assert.equal(markup.includes('stat-medallion-stamina'), false);
    });

    test('Policy card renders institutional directive parchment frame and policy mandate badge', () => {
      const policyCard = createSampleCard({
        name: 'Emergency Budget Override',
        cardType: 'POLICY',
        rarity: 'RARE',
        department: 'ADMIN',
        shiftCost: 3,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: policyCard })
      );

      assert.ok(markup.includes('Emergency Budget Override'));
      assert.ok(markup.includes('card-frame-policy'));
      assert.ok(markup.includes('bg-institutional-parchment'));
      assert.ok(markup.includes('ADMINISTRATIVE DIRECTIVE'));

      assert.equal(markup.includes('stat-medallion-attack'), false);
      assert.equal(markup.includes('stat-medallion-stamina'), false);
    });
  });

  // ============================================================================
  // 2. STATS, KEYWORDS, AND BADGES
  // ============================================================================

  describe('2. Display of Stats, Keywords, and Badges', () => {
    test('renders Front Desk Guard shield and Option A stamina buffer badge cleanly', () => {
      const guardCard = createSampleCard({
        name: 'Chief Security Warden',
        cardType: 'CHARACTER',
        rarity: 'RARE',
        isGuard: true,
        staminaBuffer: 3,
        keywords: ['GUARD'],
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: guardCard })
      );

      assert.ok(markup.includes('GUARD'));
      assert.ok(markup.includes('+3 BUF'));
      assert.ok(markup.includes('guard-shield-glow'));
    });

    test('renders ability title and rule description prominently in high-contrast text box', () => {
      const abilityCard = createSampleCard({
        name: 'Sarah Cable',
        abilityName: 'Cable Tangle',
        abilityDesc: 'Target opposing character cannot attack for 1 turn.',
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: abilityCard })
      );

      assert.ok(markup.includes('Cable Tangle'));
      assert.ok(markup.includes('Target opposing character cannot attack for 1 turn.'));
      assert.ok(markup.includes('card-text-shield'));
    });
  });

  // ============================================================================
  // 3. PHYSICAL SCANNED ARTWORK & VECTOR FALLBACKS
  // ============================================================================

  describe('3. Scanned Artwork & Fallbacks', () => {
    test('renders original physical card scan cleanly when imageUrl is provided', () => {
      const scannedCard = createSampleCard({
        name: 'Paige Vintage Card',
        imageUrl: 'blob:http://localhost:3000/mock-scan-uuid',
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: scannedCard })
      );

      assert.ok(markup.includes('<img'));
      assert.ok(markup.includes('src="blob:http://localhost:3000/mock-scan-uuid"'));
      assert.ok(markup.includes('alt="Paige Vintage Card"'));
    });

    test('renders deliberate vector schematic fallback when imageUrl is missing', () => {
      const unillustratedCard = createSampleCard({
        name: 'Audio Specialist',
        imageUrl: undefined,
        iconName: 'Mic',
        avatarGradient: 'from-amber-600 to-amber-900',
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: unillustratedCard })
      );

      // Must not render an img tag
      assert.equal(markup.includes('<img'), false);
      // Renders fallback gradient and drop-shadow iconography
      assert.ok(markup.includes('from-amber-600 to-amber-900'));
    });
  });

  // ============================================================================
  // 4. RARITY TREATMENTS & HOLOGRAPHIC FOIL SHIMMER
  // ============================================================================

  describe('4. Rarity Treatments & Holographic Foil Shimmer', () => {
    test('COMMON and UNCOMMON render clean metallic bezels without excessive shimmer', () => {
      const commonCard = createSampleCard({ rarity: 'COMMON' });
      const commonMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: commonCard })
      );
      assert.ok(commonMarkup.includes('card-rarity-common'));
      assert.ok(commonMarkup.includes('rarity-gem-common'));
      assert.equal(commonMarkup.includes('card-holo-shimmer'), false);

      const uncommonCard = createSampleCard({ rarity: 'UNCOMMON' });
      const uncommonMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: uncommonCard })
      );
      assert.ok(uncommonMarkup.includes('card-rarity-uncommon'));
      assert.ok(uncommonMarkup.includes('rarity-gem-uncommon'));
      assert.equal(uncommonMarkup.includes('card-holo-shimmer'), false);
    });

    test('RARE and SUPERVISOR cards render premium holographic shimmer layer', () => {
      const rareCard = createSampleCard({ rarity: 'RARE' });
      const rareMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: rareCard })
      );
      assert.ok(rareMarkup.includes('card-rarity-rare'));
      assert.ok(rareMarkup.includes('rarity-gem-rare'));
      assert.ok(rareMarkup.includes('card-holo-shimmer'));

      const supervisorCard = createSampleCard({ rarity: 'SUPERVISOR' });
      const supervisorMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: supervisorCard })
      );
      assert.ok(supervisorMarkup.includes('card-rarity-supervisor'));
      assert.ok(supervisorMarkup.includes('rarity-gem-supervisor'));
      assert.ok(supervisorMarkup.includes('card-holo-shimmer'));
    });
  });

  // ============================================================================
  // 5. RESPONSIVE SIZING & PRESENTATION ACROSS SCREENS
  // ============================================================================

  describe('5. Responsive Sizing & Screen Integration', () => {
    test('CardView renders distinct dimensions for compact, standard, and large sizes', () => {
      const card = createSampleCard({ name: 'Dimension Test' });

      const compactMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card, size: 'compact' })
      );
      assert.ok(compactMarkup.includes('w-28') || compactMarkup.includes('h-40'));

      const standardMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card, size: 'standard' })
      );
      assert.ok(standardMarkup.includes('w-42') || standardMarkup.includes('h-60'));

      const largeMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card, size: 'large' })
      );
      assert.ok(largeMarkup.includes('w-68') || largeMarkup.includes('h-96'));
    });

    test('HandFan renders compact cards with smooth radial transforms', () => {
      const hand = [
        createSampleCard({ id: 'h1', name: 'Card One', shiftCost: 1 }),
        createSampleCard({ id: 'h2', name: 'Card Two', shiftCost: 2 }),
      ];

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(HandFan, {
          hand,
          shiftAvailable: 3,
          selectedCardId: null,
          onSelectCard: () => {},
          onInspectCard: () => {},
        })
      );

      assert.ok(markup.includes('Card One'));
      assert.ok(markup.includes('Card Two'));
      assert.ok(markup.includes('rotate('));
    });

    test('BoardMinionTile renders premium oval minion frame with rarity border and badges', () => {
      const minion = createSampleCard({
        name: 'Dave Maestro',
        rarity: 'SUPERVISOR',
        efficiency: 3,
        stamina: 5,
        maxStamina: 5,
        isGuard: true,
        staminaBuffer: 2,
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: minion })
      );

      assert.ok(markup.includes('Dave Maestro'));
      assert.ok(markup.includes('card-rarity-supervisor'));
      assert.ok(markup.includes('card-holo-shimmer'));
      assert.ok(markup.includes('GUARD'));
      assert.ok(markup.includes('+2 BUF'));
    });

    test('CardInspectorModal renders high-resolution large card with complete technical breakdown', () => {
      const card = createSampleCard({
        name: 'Emergency Override',
        cardType: 'POLICY',
        shiftCost: 3,
        abilityName: 'Protocol Override',
        abilityDesc: 'Force immediate ticket dispatch.',
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, {
          card,
          onClose: () => {},
        })
      );

      assert.ok(markup.includes('Emergency Override'));
      assert.ok(markup.includes('Protocol Override'));
      assert.ok(markup.includes('Force immediate ticket dispatch.'));
      assert.ok(markup.includes('w-68') || markup.includes('h-96')); // Large CardView rendered
    });
  });

  // ============================================================================
  // 6. PRESERVATION OF CARD LIBRARY & DEFINITIONS
  // ============================================================================

  describe('6. Preservation of Official Card Library', () => {
    test('preserves official cards in CARD_LIBRARY with intact IDs and stats', () => {
      assert.equal(CARD_LIBRARY.length, 22);

      const dave = CARD_LIBRARY.find(c => c.templateId === 'dave_maestro');
      assert.ok(dave);
      assert.equal(dave.rarity, 'SUPERVISOR');
      assert.equal(dave.efficiency, 4);
      assert.equal(dave.maxStamina, 5);

      const sarah = CARD_LIBRARY.find(c => c.templateId === 'sarah_cable');
      assert.ok(sarah);
      assert.equal(sarah.shiftCost, 2);

      const maya = CARD_LIBRARY.find(c => c.templateId === 'maya_warden');
      assert.ok(maya);
      assert.equal(maya.rarity, 'SUPERVISOR');
    });

    test('department color and display name helpers return valid Tailwind classes and labels', () => {
      assert.ok(getDepartmentColor('TECH').includes('amber'));
      assert.ok(getDepartmentColor('ADMIN').includes('rose'));
      assert.ok(getDepartmentColor('FACILITIES').includes('emerald'));
      assert.ok(getDepartmentColor('BOOKING').includes('cyan'));
      assert.ok(getDepartmentColor('CHAOS').includes('purple'));

      assert.equal(getDepartmentDisplayName('TECH'), 'Student');
      assert.equal(getDepartmentDisplayName('ADMIN'), 'Tech');
      assert.equal(getDepartmentDisplayName('FACILITIES'), 'Anti Workstudy');
      assert.equal(getDepartmentDisplayName('BOOKING'), 'CHAOS');
      assert.equal(getDepartmentDisplayName('CHAOS'), '1/1');
    });
  });
});
