/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield Themes & Main Menu Launch Verification Test Suite
 *
 * Verifies:
 * 1. MainMenuScreen CCG presentation, active match status, and New Game launch modal.
 * 2. Three Distinct Battlefields & 12 Interactive Corner Props:
 *    - Film Studio: Clapperboard, 4K Camera Rig, Fresnel Spotlight, Director's Monitor Wall.
 *    - Media Equipment Rental Centre: Barcode Scanner, Locker #104, Rolling Soundcraft Cart, Pelican Case.
 *    - Christmas Fantasy: Enchanted Christmas Pine, Magical Snow Globe, Holiday Gift Box, Frosty Sentinel.
 * 3. BattlefieldCornerProp routing according to state.battlefieldTheme.
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { MainMenuScreen } from '../../screens/MainMenuScreen.js';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen.js';
import {
  ClapperboardProp,
  CameraRigProp,
  FresnelSpotlightProp,
  DirectorMonitorProp,
} from '../../components/battlefields/FilmStudioBattlefield.js';
import {
  BarcodeScannerProp,
  EquipmentLockerProp,
  SoundcraftCartProp,
  PelicanCaseProp,
} from '../../components/battlefields/RentalCentreBattlefield.js';
import {
  ChristmasPineProp,
  SnowGlobeProp,
  HolidayGiftBoxProp,
  FrostySnowmanProp,
} from '../../components/battlefields/ChristmasFantasyBattlefield.js';
import { BattlefieldCornerProp } from '../../components/battlefields/BattlefieldThemeRenderer.js';
import { defaultMockController } from '../../mock_controller.js';

describe('Battlefield Themes & Main Menu Redesign Suite', () => {
  const baseState = defaultMockController.getState();

  describe('1. MainMenuScreen Commercial CCG Presentation & Launch Modal', () => {
    test('renders CCG heraldry, sandstone diorama background, and active match status', () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 28,
          opponentMorale: 19,
          turnNumber: 3,
          isLiveMatchActive: true,
          currentDifficulty: 'COORDINATOR',
          currentBattlefield: 'FILM_STUDIO',
          onLaunchMatch: () => {},
        })
      );

      assert.ok(html.includes('BOOKING'), 'Contains BOOKING title');
      assert.ok(html.includes('WARS'), 'Contains WARS title');
      assert.ok(html.includes('OFFICIAL DIGITAL COLLECTIBLE CARD GAME'), 'Contains CCG badge');
      assert.ok(html.includes('MATCH IN PROGRESS'), 'Displays MATCH IN PROGRESS status');
      assert.ok(html.includes('Resume Battlefield Shift'), 'Displays Resume Battlefield Shift button');
      assert.ok(html.includes('Player 1 Health:'), 'Displays Player 1 Health');
      assert.ok(html.includes('28/30'), 'Displays exact Player 1 Morale ratio');
      assert.ok(html.includes('19/30'), 'Displays exact Player 2 Morale ratio');
    });

    test('renders SINGLE-PLAYER CCG and Start Match CTA when match is inactive', () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 30,
          opponentMorale: 30,
          turnNumber: 1,
          isLiveMatchActive: false,
          onLaunchMatch: () => {},
        })
      );

      assert.ok(html.includes('SINGLE-PLAYER CCG'), 'Displays SINGLE-PLAYER CCG');
      assert.ok(html.includes('Start Match with Active Roster'), 'Displays Start Match with Active Roster button');
    });
  });

  describe('2. Film Studio Battlefield (4 Interactive Props)', () => {
    test('ClapperboardProp renders production slate and take number', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(ClapperboardProp));
      assert.ok(html.includes('CLAPPERBOARD'));
      assert.ok(html.includes('SCENE 4C'));
      assert.ok(html.includes('TAKE'));
    });

    test('CameraRigProp renders broadcast 4K body, lens barrel, and tally lamp', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(CameraRigProp));
      assert.ok(html.includes('BROADCAST 4K'));
      assert.ok(html.includes('ON AIR') || html.includes('RECORDING'));
    });

    test('FresnelSpotlightProp renders barn doors and color gel', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(FresnelSpotlightProp));
      assert.ok(html.includes('FRESNEL KEY LIGHT'));
      assert.ok(html.includes('3200K TUNGSTEN'));
    });

    test('DirectorMonitorProp renders monitor frame and multiview feed', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(DirectorMonitorProp));
      assert.ok(html.includes('DIRECTOR MONITOR'));
      assert.ok(html.includes('QUAD MULTIVIEW'));
    });
  });

  describe('3. Media Equipment Rental Centre Battlefield (4 Interactive Props)', () => {
    test('BarcodeScannerProp renders industrial scanner gun and barcode', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(BarcodeScannerProp));
      assert.ok(html.includes('BARCODE SCANNER'));
      assert.ok(html.includes('SCANS:'));
    });

    test('EquipmentLockerProp renders steel locker with brass #104 tag', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(EquipmentLockerProp));
      assert.ok(html.includes('LOCKER #104'));
      assert.ok(html.includes('104'));
    });

    test('SoundcraftCartProp renders mixing faders and LED VU meters', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(SoundcraftCartProp));
      assert.ok(html.includes('SOUNDCRAFT CART'));
      assert.ok(html.includes('VU LEVEL'));
    });

    test('PelicanCaseProp renders polymer flight case and pressure valve', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(PelicanCaseProp));
      assert.ok(html.includes('PELICAN 1510'));
      assert.ok(html.includes('PRESSURE PURGED'));
    });
  });

  describe('4. Christmas Fantasy Battlefield (4 Interactive Props)', () => {
    test('ChristmasPineProp renders evergreen pine, fairy lights, and gold star topper', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(ChristmasPineProp));
      assert.ok(html.includes('ENCHANTED PINE'));
      assert.ok(html.includes('FAIRY LIGHTS'));
    });

    test('SnowGlobeProp renders glass globe with miniature booking desk inside', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(SnowGlobeProp));
      assert.ok(html.includes('SNOW GLOBE'));
      assert.ok(html.includes('DESK DIORAMA'));
    });

    test('HolidayGiftBoxProp renders emerald parcel with golden satin ribbon', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(HolidayGiftBoxProp));
      assert.ok(html.includes('HOLIDAY GIFT'));
      assert.ok(html.includes('WRAPPED'));
    });

    test('FrostySnowmanProp renders snowman with Humber broadcast headset and red scarf', () => {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(FrostySnowmanProp));
      assert.ok(html.includes('FROSTY SENTINEL'));
      assert.ok(html.includes('BROADCAST CREW'));
    });
  });

  describe('5. BattlefieldCornerProp Dynamic Theme Routing', () => {
    test('routes to Film Studio props when theme is FILM_STUDIO', () => {
      const tl = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'FILM_STUDIO', corner: 'TOP_LEFT' }));
      const tr = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'FILM_STUDIO', corner: 'TOP_RIGHT' }));
      const bl = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'FILM_STUDIO', corner: 'BOTTOM_LEFT' }));
      const br = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'FILM_STUDIO', corner: 'BOTTOM_RIGHT' }));

      assert.ok(tl.includes('CLAPPERBOARD'));
      assert.ok(tr.includes('BROADCAST 4K'));
      assert.ok(bl.includes('FRESNEL KEY LIGHT'));
      assert.ok(br.includes('DIRECTOR MONITOR'));
    });

    test('routes to Rental Centre props when theme is RENTAL_CENTRE', () => {
      const tl = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'RENTAL_CENTRE', corner: 'TOP_LEFT' }));
      const tr = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'RENTAL_CENTRE', corner: 'TOP_RIGHT' }));
      const bl = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'RENTAL_CENTRE', corner: 'BOTTOM_LEFT' }));
      const br = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'RENTAL_CENTRE', corner: 'BOTTOM_RIGHT' }));

      assert.ok(tl.includes('BARCODE SCANNER'));
      assert.ok(tr.includes('LOCKER #104'));
      assert.ok(bl.includes('SOUNDCRAFT CART'));
      assert.ok(br.includes('PELICAN 1510'));
    });

    test('routes to Christmas Fantasy props when theme is CHRISTMAS_FANTASY', () => {
      const tl = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'CHRISTMAS_FANTASY', corner: 'TOP_LEFT' }));
      const tr = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'CHRISTMAS_FANTASY', corner: 'TOP_RIGHT' }));
      const bl = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'CHRISTMAS_FANTASY', corner: 'BOTTOM_LEFT' }));
      const br = ReactDOMServer.renderToStaticMarkup(React.createElement(BattlefieldCornerProp, { theme: 'CHRISTMAS_FANTASY', corner: 'BOTTOM_RIGHT' }));

      assert.ok(tl.includes('ENCHANTED PINE'));
      assert.ok(tr.includes('SNOW GLOBE'));
      assert.ok(bl.includes('HOLIDAY GIFT'));
      assert.ok(br.includes('FROSTY SENTINEL'));
    });

    test('BattlefieldScreen renders Christmas Fantasy corner props when theme is CHRISTMAS_FANTASY', () => {
      const christmasState = {
        ...baseState,
        battlefieldTheme: 'CHRISTMAS_FANTASY' as const,
      };

      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: christmasState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      assert.ok(html.includes('ENCHANTED PINE'), 'Contains Enchanted Pine');
      assert.ok(html.includes('SNOW GLOBE'), 'Contains Snow Globe');
      assert.ok(html.includes('HOLIDAY GIFT'), 'Contains Holiday Gift Box');
      assert.ok(html.includes('FROSTY SENTINEL'), 'Contains Frosty Sentinel Snowman');
    });
  });
});
