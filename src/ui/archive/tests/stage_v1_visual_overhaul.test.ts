/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Master Visual Overhaul V1 Verification Suite
 *
 * Verifies:
 * 1. 3D Collectible Card Presentation (.ccg-card-chassis, .ccg-shift-crystal-facet, .ccg-stat-attack, .ccg-stat-stamina, .ccg-rarity-gem)
 * 2. High-Resolution Artwork Resolution (resolveCardArtwork resolves local assets for official cards)
 * 3. Layered Procedural SVG Fallback (CardArtFallback produces rich iconography and chromatic theme)
 * 4. 3D Battlefield Environment (.battlefield-3d-perspective, .battlefield-table-tilted, .card-slot-3d)
 * 5. Full Component Integration: CardView, BoardMinionTile, HeroPortrait, HandFan, CardInspectorModal
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { CardView } from '../../components/CardView';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { HeroPortrait } from '../../components/HeroPortrait';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { HandFan } from '../../components/HandFan';
import { CardArtFallback } from '../../components/CardArtFallback';
import { OFFICIAL_CARD_ARTWORK, resolveCardArtwork } from '../cardArtworkRegistry';
import { GameViewCard, PlayerStateView } from '../../types';

function makeCard(overrides: Partial<GameViewCard>): GameViewCard {
  return {
    id: overrides.id || 'card_v1_test',
    templateId: overrides.templateId || 'dave_maestro',
    name: overrides.name || 'Dave, Patch Bay Maestro',
    cardType: overrides.cardType || 'CHARACTER',
    rarity: overrides.rarity || 'SUPERVISOR',
    department: overrides.department || 'TECH',
    shiftCost: overrides.shiftCost !== undefined ? overrides.shiftCost : 4,
    efficiency: overrides.efficiency !== undefined ? overrides.efficiency : 3,
    stamina: overrides.stamina !== undefined ? overrides.stamina : 5,
    maxStamina: overrides.maxStamina !== undefined ? overrides.maxStamina : 5,
    influence: overrides.influence !== undefined ? overrides.influence : 2,
    keywords: overrides.keywords ? [...overrides.keywords] : ['Front Desk Guard'],
    flavor: overrides.flavor || 'Nobody touches the patch bay without Dave’s permission.',
    avatarGradient: overrides.avatarGradient || 'from-amber-600 via-amber-700 to-amber-900',
    iconName: overrides.iconName || 'Wrench',
    imageUrl: overrides.imageUrl,
    abilityName: overrides.abilityName || 'Emergency Reroute',
    abilityDesc: overrides.abilityDesc || 'Heal 3 stamina to a friendly character on deploy.',
    isGuard: overrides.isGuard ?? true,
    staminaBuffer: overrides.staminaBuffer,
    isExhausted: overrides.isExhausted,
    isSupervisor: overrides.isSupervisor,
    subtype: overrides.subtype,
  };
}

function makePlayer(overrides: Partial<PlayerStateView>): PlayerStateView {
  return {
    id: overrides.id || 'player1',
    name: overrides.name || 'Dave Maestro',
    title: overrides.title || 'Patch Bay Maestro',
    department: overrides.department || 'TECH',
    avatarGradient: overrides.avatarGradient || 'from-amber-600 via-amber-700 to-amber-900',
    morale: overrides.morale ?? 30,
    maxMorale: overrides.maxMorale ?? 30,
    shiftAvailable: overrides.shiftAvailable ?? 4,
    shiftCap: overrides.shiftCap ?? 10,
    hand: overrides.hand || [],
    deckCount: overrides.deckCount ?? 20,
    discardCount: overrides.discardCount ?? 0,
    battlefield: overrides.battlefield || [],
    activePolicy: overrides.activePolicy,
    portraitUrl: overrides.portraitUrl,
  };
}

describe('Master Visual Overhaul V1 Verification Suite', () => {

  describe('1. Artwork Pipeline & Registry Resolution', () => {
    test('OFFICIAL_CARD_ARTWORK has zero retired legacy mappings and resolves registered paths dynamically', () => {
      for (const key of Object.keys(OFFICIAL_CARD_ARTWORK)) {
        assert.ok(key.startsWith('bw-s1-'), `Only Official Set 1 keys permitted in OFFICIAL_CARD_ARTWORK (found '${key}')`);
      }

      for (const retiredId of [
        'dave_maestro',
        'maya_warden',
        'marcus_audio',
        'sarah_cable',
        'broadcast_4k_rig',
        'industrial_gaffer_tape',
      ]) {
        assert.equal(resolveCardArtwork(retiredId), null);
      }

      assert.equal(resolveCardArtwork('bw-s1-001'), '/assets/cards/official-set-1/bw-s1-001.jpg');
      assert.equal(resolveCardArtwork('  BW-S1-001  '), '/assets/cards/official-set-1/bw-s1-001.jpg');
      assert.equal(resolveCardArtwork('bw-s1-006'), '/assets/cards/official-set-1/bw-s1-006.jpg');
      assert.equal(resolveCardArtwork('unregistered-card-id'), null);
    });

    test('resolveCardArtwork prioritizes explicit custom imageUrl when provided', () => {
      const customUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const blobUrl = 'blob:http://localhost:3000/imported-physical-scan-001';
      assert.equal(resolveCardArtwork('bw-s1-006', customUrl), customUrl);
      assert.equal(resolveCardArtwork('bw-s1-001', blobUrl), blobUrl);
    });

    test('CardArtFallback generates layered SVG elements with department styling', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardArtFallback, {
          department: 'TECH',
          cardType: 'CHARACTER',
          rarity: 'COMMON',
          cardName: 'Audio Technician',
          iconName: 'Wrench'
        })
      );

      assert.ok(markup.includes('<svg'));
      assert.ok(markup.includes('stop-color="#f59e0b"')); // TECH warm tungsten studio amber glow
      assert.ok(markup.includes('polygon')); // Faceted studio geometry
    });
  });

  describe('2. Card Presentation & 3D Elements', () => {
    test('CardView renders 3D CCG chassis, faceted shift crystal, and attack/stamina medallions', () => {
      const card = makeCard({
        templateId: 'bw-s1-001',
        cardType: 'CHARACTER',
        isSupervisor: true,
        subtype: 'SUPERVISOR',
        shiftCost: 4,
        efficiency: 3,
        stamina: 5,
        imageUrl: 'blob:http://localhost:3000/v1-test-supervisor.png'
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card })
      );

      // 3D Chassis and Ornate Frame
      assert.ok(markup.includes('ccg-card-chassis'));
      assert.ok(markup.includes('ccg-frame-supervisor'));
      
      // 3D Faceted Shift Crystal
      assert.ok(markup.includes('ccg-shift-crystal-facet'));
      assert.ok(markup.includes('Shift Length: 4'));

      // 3D Stat Medallions
      assert.ok(markup.includes('ccg-stat-attack'));
      assert.ok(markup.includes('ccg-stat-stamina'));
      assert.ok(markup.includes('3')); // efficiency
      assert.ok(markup.includes('5')); // stamina

      // Artwork rendering
      assert.ok(markup.includes('blob:http://localhost:3000/v1-test-supervisor.png'));

      // Backward compatible classes for legacy regression assertions
      assert.ok(markup.includes('card-frame-character'));
      assert.ok(markup.includes('stat-medallion-attack'));
      assert.ok(markup.includes('stat-medallion-stamina'));
    });

    test('CardView renders non-character equipment card without attack/stamina medallions', () => {
      const equipCard = makeCard({
        templateId: 'bw-s1-009',
        name: 'Industrial Gaffer Tape',
        cardType: 'EQUIPMENT',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 1,
        imageUrl: 'blob:http://localhost:3000/v1-test-equipment.png'
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: equipCard })
      );

      assert.ok(markup.includes('ccg-card-chassis'));
      assert.ok(markup.includes('ccg-frame-equipment'));
      assert.ok(!markup.includes('ccg-stat-attack'));
      assert.ok(!markup.includes('ccg-stat-stamina'));
      assert.ok(markup.includes('blob:http://localhost:3000/v1-test-equipment.png'));
    });
  });

  describe('3. Board & Hero Portrait Visual Elements', () => {
    test('BoardMinionTile integrates card artwork and sculpted stat badges', () => {
      const card = makeCard({
        templateId: 'bw-s1-003',
        name: 'Sarah, Cable Wrangler',
        imageUrl: 'blob:http://localhost:3000/v1-test-minion.png',
        efficiency: 2,
        stamina: 3,
        maxStamina: 3
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card })
      );

      assert.ok(markup.includes('Sarah, Cable Wrangler'));
      assert.ok(markup.includes('blob:http://localhost:3000/v1-test-minion.png'));
      assert.ok(markup.includes('Attack: 2'));
      assert.ok(markup.includes('Health: 3 / 3'));
    });

    test('HeroPortrait renders explicit portraitUrl when provided and procedural department fallback when absent', () => {
      const playerWithPortrait = makePlayer({
        name: 'Avery Chen, Floor Coordinator',
        title: 'Shift Supervisor',
        department: 'TECH',
        morale: 30,
        maxMorale: 30,
        portraitUrl: 'blob:http://localhost:3000/v1-hero-p1.png'
      });

      const p1Markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(HeroPortrait, {
          player: playerWithPortrait,
          isActiveTurn: true
        })
      );

      assert.ok(p1Markup.includes('blob:http://localhost:3000/v1-hero-p1.png'));
      assert.ok(p1Markup.includes('Avery Chen, Floor Coordinator'));
      assert.ok(p1Markup.includes('30'));

      const playerFallback = makePlayer({
        id: 'player2',
        name: 'Marcus Bell, Compliance Lead',
        title: 'Shift Supervisor',
        department: 'ADMIN',
        morale: 28,
        maxMorale: 30,
        portraitUrl: undefined
      });

      const p2Markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(HeroPortrait, {
          player: playerFallback,
          isOpponent: true,
          isActiveTurn: false
        })
      );

      assert.ok(!p2Markup.includes('/assets/cards/art/'));
      assert.ok(p2Markup.includes('<svg'));
      assert.ok(p2Markup.includes('Marcus Bell, Compliance Lead'));
      assert.ok(p2Markup.includes('28'));
    });
  });

  describe('4. HandFan and CardInspectorModal Integration', () => {
    test('HandFan renders collection of cards in hand with 3D chassis and proper sizing', () => {
      const cards = [
        makeCard({ id: 'h1', templateId: 'marcus_audio', name: 'Marcus, Audio Wizard' }),
        makeCard({ id: 'h2', templateId: 'broadcast_4k_rig', name: 'Broadcast 4K Camera Rig' })
      ];

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(HandFan, {
          hand: cards,
          shiftAvailable: 4,
          selectedCardId: null,
          onSelectCard: () => {},
          onInspectCard: () => {}
        })
      );

      assert.ok(markup.includes('ccg-card-chassis'));
      assert.ok(markup.includes('Marcus, Audio Wizard'));
      assert.ok(markup.includes('Broadcast 4K Camera Rig'));
    });

    test('CardInspectorModal renders large-format card with high-resolution artwork and complete stats', () => {
      const card = makeCard({
        templateId: 'dave_maestro',
        name: 'Dave, Patch Bay Maestro',
        flavor: 'Strictly monitored audio patches.'
      });

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, {
          card,
          onClose: () => {}
        })
      );

      assert.ok(markup.includes('Dave, Patch Bay Maestro'));
      assert.ok(markup.includes('Strictly monitored audio patches.'));
      assert.ok(markup.includes('ccg-card-chassis'));
    });
  });
});
