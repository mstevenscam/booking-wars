/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Environment Diorama (Theme Switcher & Atmospheric Coordinator)
 *
 * Routes between the 3 official themed environments:
 * - FILM_STUDIO: Acoustic foam walls, lighting truss, roadie cases.
 * - RENTAL_CENTRE: Booking cage, industrial pallet shelves, Pelican cases.
 * - CHRISTMAS_FANTASY: Pine garlands, fairy lights, stone hearth, frosted snow window.
 */

import React from 'react';
import { BattlefieldTheme } from '../../../types';
import { SoundstageEnvironment } from './SoundstageEnvironment';
import { RentalCentreEnvironment } from './RentalCentreEnvironment';
import { HolidayCentreEnvironment } from './HolidayCentreEnvironment';

interface EnvironmentDioramaProps {
  theme?: BattlefieldTheme;
}

export const EnvironmentDiorama: React.FC<EnvironmentDioramaProps> = ({
  theme = 'FILM_STUDIO',
}) => {
  switch (theme) {
    case 'RENTAL_CENTRE':
      return <RentalCentreEnvironment />;

    case 'CHRISTMAS_FANTASY':
      return <HolidayCentreEnvironment />;

    case 'FILM_STUDIO':
    default:
      return <SoundstageEnvironment />;
  }
};
