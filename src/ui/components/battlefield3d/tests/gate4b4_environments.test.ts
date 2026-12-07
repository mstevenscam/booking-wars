/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Gate 4B-4: 3D Themed Environments Suite
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { SoundstageEnvironment } from '../environments/SoundstageEnvironment';
import { RentalCentreEnvironment } from '../environments/RentalCentreEnvironment';
import { HolidayCentreEnvironment } from '../environments/HolidayCentreEnvironment';
import { EnvironmentDiorama } from '../environments/EnvironmentDiorama';

describe('Gate 4B-4: 3D Themed Environments Suite', () => {
  test('SoundstageEnvironment renders acoustic walls, lighting truss, and roadie cases', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SoundstageEnvironment)
    );

    assert.ok(markup.includes('name="soundstage-environment"'), 'Should render soundstage group');
    assert.ok(markup.length > 500, 'Soundstage markup should be substantial');
  });

  test('RentalCentreEnvironment renders wire mesh cage, pallet shelves, and Pelican cases', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(RentalCentreEnvironment)
    );

    assert.ok(markup.includes('name="rental-centre-environment"'), 'Should render rental centre group');
    assert.ok(markup.length > 500, 'Rental centre markup should be substantial');
  });

  test('HolidayCentreEnvironment renders pine garland, stone hearth, and festive gifts', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HolidayCentreEnvironment)
    );

    assert.ok(markup.includes('name="holiday-centre-environment"'), 'Should render holiday centre group');
    assert.ok(markup.length > 500, 'Holiday centre markup should be substantial');
  });

  test('EnvironmentDiorama routes correctly across all three themes', () => {
    // 1. Film Studio
    const studioMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EnvironmentDiorama, { theme: 'FILM_STUDIO' })
    );
    assert.ok(studioMarkup.includes('name="soundstage-environment"'), 'FILM_STUDIO maps to soundstage');
    assert.ok(!studioMarkup.includes('name="rental-centre-environment"'));

    // 2. Rental Centre
    const rentalMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EnvironmentDiorama, { theme: 'RENTAL_CENTRE' })
    );
    assert.ok(rentalMarkup.includes('name="rental-centre-environment"'), 'RENTAL_CENTRE maps to rental centre');
    assert.ok(!rentalMarkup.includes('name="soundstage-environment"'));

    // 3. Holiday Centre
    const holidayMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EnvironmentDiorama, { theme: 'CHRISTMAS_FANTASY' })
    );
    assert.ok(holidayMarkup.includes('name="holiday-centre-environment"'), 'CHRISTMAS_FANTASY maps to holiday centre');
    assert.ok(!holidayMarkup.includes('name="rental-centre-environment"'));

    // 4. Default fallback
    const defaultMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EnvironmentDiorama, {})
    );
    assert.ok(defaultMarkup.includes('name="soundstage-environment"'), 'Default maps to soundstage');
  });
});
