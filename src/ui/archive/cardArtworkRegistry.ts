/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Card Artwork Registry & Local Asset Resolver (Stage V1)
 *
 * Ensures:
 * 1. Official cards map deterministically to high-resolution local illustrations in /assets/cards/official-set-1/
 * 2. Custom imported cards preserve their IndexedDB blob URLs if present.
 * 3. Any card lacking an explicit image receives an authentic, department- and category-specific
 *    procedural fantasy illustration rather than an empty box or plain icon.
 * 4. 100% offline, zero internet or external CDN dependencies.
 */

import { CardType, Department } from '../types';

export interface CardArtworkMetadata {
  cardId: string;
  imagePath: string;
  subjectDescription: string;
  frameCategory: 'WORK_STUDY' | 'EQUIPMENT' | 'WEBCO' | 'POLICY';
}

/**
 * Registry of official card artwork assets.
 * Contains registered Official Set 1 artwork paths; unregistered Official Set 1
 * cards resolve to null (activating procedural CardArtFallback).
 */
export const OFFICIAL_CARD_ARTWORK: Record<string, string> = {
  'bw-s1-001': '/assets/cards/official-set-1/bw-s1-001.jpg',
  'bw-s1-002': '/assets/cards/official-set-1/bw-s1-002.jpg',
  'bw-s1-003': '/assets/cards/official-set-1/bw-s1-003.jpg',
  'bw-s1-004': '/assets/cards/official-set-1/bw-s1-004.jpg',
  'bw-s1-005': '/assets/cards/official-set-1/bw-s1-005.jpg',
  'bw-s1-006': '/assets/cards/official-set-1/bw-s1-006.jpg',
  'bw-s1-007': '/assets/cards/official-set-1/bw-s1-007.jpg',
  'bw-s1-008': '/assets/cards/official-set-1/bw-s1-008.jpg',
  'bw-s1-009': '/assets/cards/official-set-1/bw-s1-009.jpg',
  'bw-s1-010': '/assets/cards/official-set-1/bw-s1-010.jpg',
  'bw-s1-011': '/assets/cards/official-set-1/bw-s1-011.jpg',
  'bw-s1-012': '/assets/cards/official-set-1/bw-s1-012.jpg',
  'bw-s1-013': '/assets/cards/official-set-1/bw-s1-013.jpg',
  'bw-s1-014': '/assets/cards/official-set-1/bw-s1-014.jpg',
  'bw-s1-015': '/assets/cards/official-set-1/bw-s1-015.jpg',
  'bw-s1-016': '/assets/cards/official-set-1/bw-s1-016.jpg',
  'bw-s1-017': '/assets/cards/official-set-1/bw-s1-017.jpg',
  'bw-s1-018': '/assets/cards/official-set-1/bw-s1-018.jpg',
  'bw-s1-019': '/assets/cards/official-set-1/bw-s1-019.jpg',
  'bw-s1-020': '/assets/cards/official-set-1/bw-s1-020.jpg',
  'bw-s1-021': '/assets/cards/official-set-1/bw-s1-021.jpg',
  'bw-s1-022': '/assets/cards/official-set-1/bw-s1-022.jpg',
  'bw-s1-023': '/assets/cards/official-set-1/bw-s1-023.jpg',
  'bw-s1-024': '/assets/cards/official-set-1/bw-s1-024.jpg',
  'bw-s1-025': '/assets/cards/official-set-1/bw-s1-025.jpg',
  'bw-s1-026': '/assets/cards/official-set-1/bw-s1-026.jpg',
};

/**
 * Resolves artwork path for any card.
 * Priority:
 * 1. Existing explicit imageUrl (e.g. from IndexedDB physical card scan).
 * 2. Official registered image file in /assets/cards/official-set-1/.
 * 3. Returns null (which activates the procedural high-fidelity illustration generator).
 */
import { resolvePublicAssetUrl } from '../utils/publicAssetUrl';
import { resolvePermanentImportedArtworkByCardId } from '../permanentImportedPack';
import { getSecretCardArtworkPath } from '../secretCards';

export const LIVE_CARD_FRONT_ARTWORK = new Map<string, string>();
export const LIVE_CARD_BACK_ARTWORK = new Map<string, string>();

export function registerLiveCardArtwork(
  cardId: string,
  frontUrl: string | null,
  backUrl?: string | null
): void {
  const trimmedId = (cardId || '').trim();
  if (!trimmedId) return;

  if (frontUrl && frontUrl.trim().length > 0) {
    LIVE_CARD_FRONT_ARTWORK.set(trimmedId, frontUrl.trim());
  } else {
    LIVE_CARD_FRONT_ARTWORK.delete(trimmedId);
  }

  if (backUrl && backUrl.trim().length > 0) {
    LIVE_CARD_BACK_ARTWORK.set(trimmedId, backUrl.trim());
  } else {
    LIVE_CARD_BACK_ARTWORK.delete(trimmedId);
  }
}

export function clearLiveCardArtworkRegistry(): void {
  LIVE_CARD_FRONT_ARTWORK.clear();
  LIVE_CARD_BACK_ARTWORK.clear();
}

export function resolveLiveCardBackArtwork(cardId: string): string | null {
  const trimmedId = (cardId || '').trim();
  if (!trimmedId) return null;
  return LIVE_CARD_BACK_ARTWORK.get(trimmedId) ?? null;
}

export function resolveCardArtwork(
  cardIdOrTemplateId: string,
  existingImageUrl?: string
): string | null {
  if (existingImageUrl && existingImageUrl.trim().length > 0) {
    return resolvePublicAssetUrl(existingImageUrl);
  }
  const cleanId = (cardIdOrTemplateId || '').toLowerCase().trim();
  if (OFFICIAL_CARD_ARTWORK[cleanId]) {
    return resolvePublicAssetUrl(OFFICIAL_CARD_ARTWORK[cleanId]);
  }
  const secretArt = getSecretCardArtworkPath(cleanId);
  if (secretArt) {
    return resolvePublicAssetUrl(secretArt);
  }
  const permanentUrl = resolvePermanentImportedArtworkByCardId(cardIdOrTemplateId, 'FRONT');
  if (permanentUrl) {
    return permanentUrl;
  }
  const trimmedId = (cardIdOrTemplateId || '').trim();
  if (trimmedId) {
    return LIVE_CARD_FRONT_ARTWORK.get(trimmedId) ?? null;
  }
  return null;
}
