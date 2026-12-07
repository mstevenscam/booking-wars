/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Unified Battlefield Theme Renderer
 * 
 * Dynamically renders the 4 interactive cosmetic corner props based on the active BattlefieldTheme:
 * - FILM_STUDIO: Clapperboard, 4K Camera Rig, Fresnel Spotlight, Director's Monitor Wall
 * - RENTAL_CENTRE: Barcode Scanner, Equipment Locker #104, Rolling Soundcraft Cart, Pelican Lens Case
 * - CHRISTMAS_FANTASY: Enchanted Christmas Pine, Magical Snow Globe, Holiday Gift Box, Frosty Sentinel
 */

import React from 'react';
import { BattlefieldTheme } from '../../types';
import {
  ClapperboardProp,
  CameraRigProp,
  FresnelSpotlightProp,
  DirectorMonitorProp,
} from './FilmStudioBattlefield';
import {
  BarcodeScannerProp,
  EquipmentLockerProp,
  SoundcraftCartProp,
  PelicanCaseProp,
} from './RentalCentreBattlefield';
import {
  ChristmasPineProp,
  SnowGlobeProp,
  HolidayGiftBoxProp,
  FrostySnowmanProp,
} from './ChristmasFantasyBattlefield';
import {
  IntakeDockDiorama,
  AuditVaultDiorama,
  TechDeskDiorama,
  DispatchBayDiorama,
} from '../BattlefieldDioramas';

interface BattlefieldThemeRendererProps {
  theme?: BattlefieldTheme;
  corner: 'TOP_LEFT' | 'TOP_RIGHT' | 'BOTTOM_LEFT' | 'BOTTOM_RIGHT';
}

export const BattlefieldCornerProp: React.FC<BattlefieldThemeRendererProps> = ({
  theme,
  corner,
}) => {
  if (theme === 'FILM_STUDIO') {
    switch (corner) {
      case 'TOP_LEFT':
        return <ClapperboardProp />;
      case 'TOP_RIGHT':
        return <CameraRigProp />;
      case 'BOTTOM_LEFT':
        return <FresnelSpotlightProp />;
      case 'BOTTOM_RIGHT':
        return <DirectorMonitorProp />;
    }
  }

  if (theme === 'RENTAL_CENTRE') {
    switch (corner) {
      case 'TOP_LEFT':
        return <BarcodeScannerProp />;
      case 'TOP_RIGHT':
        return <EquipmentLockerProp />;
      case 'BOTTOM_LEFT':
        return <SoundcraftCartProp />;
      case 'BOTTOM_RIGHT':
        return <PelicanCaseProp />;
    }
  }

  if (theme === 'CHRISTMAS_FANTASY') {
    switch (corner) {
      case 'TOP_LEFT':
        return <ChristmasPineProp />;
      case 'TOP_RIGHT':
        return <SnowGlobeProp />;
      case 'BOTTOM_LEFT':
        return <HolidayGiftBoxProp />;
      case 'BOTTOM_RIGHT':
        return <FrostySnowmanProp />;
    }
  }

  // Fallback default
  switch (corner) {
    case 'TOP_LEFT':
      return <IntakeDockDiorama />;
    case 'TOP_RIGHT':
      return <AuditVaultDiorama />;
    case 'BOTTOM_LEFT':
      return <TechDeskDiorama />;
    case 'BOTTOM_RIGHT':
      return <DispatchBayDiorama />;
  }
};
