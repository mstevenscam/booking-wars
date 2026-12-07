/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Interactive Prop Manager
 *
 * Coordinates the 12 cosmetic Easter egg props across the 3 themes:
 * - Soundstage: Spotlight, On-Air Sign, Clapperboard, Camera Dolly.
 * - Rental Centre: Call Bell, Barcode Scanner, Cable Reel, Ticket Dispenser.
 * - Holiday Centre: Snowglobe, Fairy Lights, Nutcracker, Ribbon Gift Box.
 */

import React from 'react';
import { BattlefieldTheme } from '../../../types';
import { SoundstageProps } from './SoundstageProps';
import { RentalProps } from './RentalProps';
import { HolidayProps } from './HolidayProps';

interface InteractivePropManagerProps {
  theme?: BattlefieldTheme;
}

export const InteractivePropManager: React.FC<InteractivePropManagerProps> = ({
  theme = 'FILM_STUDIO',
}) => {
  switch (theme) {
    case 'RENTAL_CENTRE':
      return <RentalProps />;

    case 'CHRISTMAS_FANTASY':
      return <HolidayProps />;

    case 'FILM_STUDIO':
    default:
      return <SoundstageProps />;
  }
};
