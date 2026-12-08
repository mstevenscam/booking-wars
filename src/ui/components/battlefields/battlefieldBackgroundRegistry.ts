/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Theme-Keyed 2D Battlefield Background Registry (Stages 2 & 3)
 *
 * Maps redesigned BattlefieldTheme keys to static illustrated campus environment assets
 * under public/assets/board/ resolved via resolvePublicAssetUrl() for GitHub Pages subpath safety.
 *
 * Callers passing `undefined` (such as legacy mock test fixtures) gracefully preserve
 * the fallback legacy CSS presentation.
 */

import { BattlefieldTheme } from '../../types';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';

export interface Battlefield2DBackgroundConfig {
  theme: BattlefieldTheme;
  imagePath: string;
  scrimClass: string;
  matTreatmentClass: string;
  suppressLegacyRunner: boolean;
  suppressLegacyStickyNotes: boolean;
}

export interface ResolvedBattlefield2DBackground extends Battlefield2DBackgroundConfig {
  resolvedImageUrl: string;
}

const BATTLEFIELD_2D_BACKGROUND_REGISTRY: Record<BattlefieldTheme, Battlefield2DBackgroundConfig> = {
  RENTAL_CENTRE: {
    theme: 'RENTAL_CENTRE',
    imagePath: '/assets/board/rental-centre-2d.webp',
    scrimClass: 'battlefield-2d-scrim-rental',
    matTreatmentClass: 'battlefield-mat-rental-matte',
    suppressLegacyRunner: true,
    suppressLegacyStickyNotes: true,
  },
  FILM_STUDIO: {
    theme: 'FILM_STUDIO',
    imagePath: '/assets/board/film-studio-2d.webp',
    scrimClass: 'battlefield-2d-scrim-studio',
    matTreatmentClass: 'battlefield-mat-studio-matte',
    suppressLegacyRunner: true,
    suppressLegacyStickyNotes: true,
  },
  CHRISTMAS_FANTASY: {
    theme: 'CHRISTMAS_FANTASY',
    imagePath: '/assets/board/christmas-campus-2d.webp',
    scrimClass: 'battlefield-2d-scrim-holiday',
    matTreatmentClass: 'battlefield-mat-holiday-matte',
    suppressLegacyRunner: true,
    suppressLegacyStickyNotes: true,
  },
};

export function getBattlefield2DBackground(
  theme?: BattlefieldTheme,
  baseUrlOverride?: string
): ResolvedBattlefield2DBackground | null {
  if (!theme) return null;
  const config = BATTLEFIELD_2D_BACKGROUND_REGISTRY[theme];
  if (!config) return null;
  return {
    ...config,
    resolvedImageUrl: resolvePublicAssetUrl(config.imagePath, baseUrlOverride),
  };
}
