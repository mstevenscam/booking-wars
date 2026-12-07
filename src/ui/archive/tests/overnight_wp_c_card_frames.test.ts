/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Work Package C Verification Suite — "Fantasy meets Humber" Layered Card Frames
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { CardView } from '../../components/CardView';
import { GameViewCard } from '../../types';

function makeCard(over: Partial<GameViewCard> = {}): GameViewCard {
  return {
    id: 'frame-test-1',
    templateId: 'bw-s1-006',
    name: 'Cage Barcode Runner',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'ADMIN',
    shiftCost: 2,
    attack: 2,
    health: 2,
    maxHealth: 2,
    efficiency: 2,
    stamina: 2,
    maxStamina: 2,
    keywords: [],
    abilityName: 'Express Checkout',
    abilityDesc: 'On Deploy: Draw 1 card.',
    flavor: 'Beep, stamp, next in line.',
    avatarGradient: 'from-rose-600 to-rose-900',
    iconName: 'Clipboard',
    isWorkStudy: true,
    subtype: 'WORK_STUDY',
    ...over,
  };
}

describe('Work Package C — Industrial Fantasy Layered Card Frame System', () => {
  test('C1/C3. Renders layered frame hardware across all 4 card types and all 4 size modes', () => {
    const types = ['CHARACTER', 'EQUIPMENT', 'INCIDENT', 'POLICY'] as const;
    const sizes = ['compact', 'board', 'standard', 'large'] as const;

    for (const cardType of types) {
      for (const size of sizes) {
        const html = ReactDOMServer.renderToStaticMarkup(
          React.createElement(CardView, { card: makeCard({ cardType }), size })
        );
        assert.ok(html.includes('bw-inner-trim-channel'), `${cardType}/${size} missing inner trim channel`);
        assert.ok(html.includes('bw-corner-bolster'), `${cardType}/${size} missing corner bolsters`);
        assert.ok(html.includes('bw-nameplate-plaque'), `${cardType}/${size} missing nameplate plaque`);
        assert.ok(html.includes('bw-work-order-plaque'), `${cardType}/${size} missing work-order plaque`);
        assert.ok(html.includes('ccg-artwork-window'), `${cardType}/${size} missing artwork window`);
      }
    }
  });

  test('C2. Separates Supervisor crown, Faculty/Work Study classification, and compact UNIQUE seal', () => {
    const supHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardView, {
        card: makeCard({
          templateId: 'bw-s1-001',
          name: 'Avery Chen',
          rarity: 'UNASSIGNED',
          isSupervisor: true,
          isWorkStudy: false,
          subtype: 'SUPERVISOR',
        }),
      })
    );
    assert.ok(supHtml.includes('bw-supervisor-crown'));
    assert.ok(supHtml.includes('Supervisor'));
    assert.strictEqual(supHtml.includes('bw-unique-seal'), false);

    const facultyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardView, {
        card: makeCard({
          templateId: 'bw-s1-009',
          name: 'Prof Helena Thorne',
          rarity: 'RARE',
          isUnique: true,
          isSupervisor: false,
          isWorkStudy: false,
          subtype: 'FACULTY',
        }),
      })
    );
    assert.ok(facultyHtml.includes('Faculty'));
    assert.ok(facultyHtml.includes('bw-unique-seal'));
    assert.ok(facultyHtml.includes('UNIQUE'));
    assert.strictEqual(facultyHtml.includes('bw-supervisor-crown'), false);
  });

  test('C3. Preserves imported artwork URLs and pan/zoom positioning inside new frame bezel', () => {
    const framedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardView, {
        card: makeCard({
          id: 'imp-framed',
          templateId: 'imp-framed',
          imageUrl: 'blob:http://localhost:3000/imported-scan-999',
          artworkPositioning: { panX: 12, panY: -8, zoom: 1.4 },
        }),
      })
    );
    assert.ok(framedHtml.includes('blob:http://localhost:3000/imported-scan-999'));
    assert.ok(framedHtml.includes('translate(12%, -8%) scale(1.4)'));
  });
});
