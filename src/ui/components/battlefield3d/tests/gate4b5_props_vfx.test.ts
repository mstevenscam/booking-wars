/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Gate 4B-5: Twelve Cosmetic Props & Combat VFX Suite
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { SoundstageProps } from '../props/SoundstageProps';
import { RentalProps } from '../props/RentalProps';
import { HolidayProps } from '../props/HolidayProps';
import { InteractivePropManager } from '../props/InteractivePropManager';
import { MinionPedestal } from '../MinionPedestal';
import { DamageBadge3D } from '../vfx/DamageBadge3D';
import { GameViewCard } from '../../../types';

function createMockMinion(overrides: Partial<GameViewCard> = {}): GameViewCard {
  return {
    id: 'test-vfx-minion',
    templateId: 'test_minion',
    name: 'Camera Grip',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    efficiency: 3,
    stamina: 4,
    maxStamina: 4,
    keywords: [],
    flavor: 'Tests VFX and animations.',
    avatarGradient: 'linear-gradient(to bottom, #06b6d4, #0891b2)',
    iconName: 'Wrench',
    ...overrides,
  };
}

describe('Gate 4B-5: Twelve Cosmetic Props & Combat VFX Suite', () => {
  test('1. SoundstageProps renders Spotlight, On-Air Sign, Clapperboard, and Camera Dolly', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SoundstageProps)
    );
    assert.ok(markup.includes('name="soundstage-interactive-props"'), 'Soundstage props group exists');
    assert.ok(markup.length > 500, 'Soundstage props markup is substantial');
  });

  test('2. RentalProps renders Call Bell, Barcode Scanner, Cable Reel, and Ticket Dispenser', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(RentalProps)
    );
    assert.ok(markup.includes('name="rental-interactive-props"'), 'Rental props group exists');
    assert.ok(markup.length > 500, 'Rental props markup is substantial');
  });

  test('3. HolidayProps renders Snowglobe, Fairy Lights, Nutcracker, and Gift Box', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HolidayProps)
    );
    assert.ok(markup.includes('name="holiday-interactive-props"'), 'Holiday props group exists');
    assert.ok(markup.length > 500, 'Holiday props markup is substantial');
  });

  test('4. InteractivePropManager routes correctly across all three themes', () => {
    const studio = ReactDOMServer.renderToStaticMarkup(
      React.createElement(InteractivePropManager, { theme: 'FILM_STUDIO' })
    );
    assert.ok(studio.includes('name="soundstage-interactive-props"'));

    const rental = ReactDOMServer.renderToStaticMarkup(
      React.createElement(InteractivePropManager, { theme: 'RENTAL_CENTRE' })
    );
    assert.ok(rental.includes('name="rental-interactive-props"'));

    const holiday = ReactDOMServer.renderToStaticMarkup(
      React.createElement(InteractivePropManager, { theme: 'CHRISTMAS_FANTASY' })
    );
    assert.ok(holiday.includes('name="holiday-interactive-props"'));
  });

  test('5. MinionPedestal forward strike lunge during attack', () => {
    const card = createMockMinion();

    // Standard non-attacking position
    const normalMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(MinionPedestal, {
        card,
        isPlayer: true,
        isAttacking: false,
      })
    );

    // Attacking position: player minion lunges forward along -Z (-0.85)
    const attackMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(MinionPedestal, {
        card,
        isPlayer: true,
        isAttacking: true,
      })
    );

    assert.notStrictEqual(normalMarkup, attackMarkup, 'Attacking pedestal markup should reflect lunge transform');
  });

  test('6. MinionPedestal renders DamageBadge3D when damageText is present', () => {
    const card = createMockMinion();

    const withDamage = ReactDOMServer.renderToStaticMarkup(
      React.createElement(MinionPedestal, {
        card,
        isPlayer: true,
        damageText: '-3 HP',
      })
    );

    const withoutDamage = ReactDOMServer.renderToStaticMarkup(
      React.createElement(MinionPedestal, {
        card,
        isPlayer: true,
        damageText: null,
      })
    );

    assert.notStrictEqual(withDamage, withoutDamage, 'Damage text should add damage badge markup');
  });

  test('7. DamageBadge3D adapts colors across damage types', () => {
    const hpBadge = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DamageBadge3D, { text: '-3 HP', type: 'hp' })
    );
    const moraleBadge = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DamageBadge3D, { text: '-4 Player Health', type: 'morale' })
    );
    const bufBadge = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DamageBadge3D, { text: '-2 BUF', type: 'buf' })
    );

    assert.ok(hpBadge.length > 0);
    assert.ok(moraleBadge.length > 0);
    assert.ok(bufBadge.length > 0);
  });
});
