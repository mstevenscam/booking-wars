/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Permanent Imported Card Content Pack (Stage B)
 *
 * Built-in static catalog of all verified imported physical cards, archive records,
 * and front/back artwork assets. Requires zero IndexedDB or localStorage state.
 */

import type { PlayableCardDefinition } from './archive/types';
import { resolvePublicAssetUrl } from './utils/publicAssetUrl';
import {
  PERMANENT_IMPORTED_PACK_METADATA,
  PERMANENT_IMPORTED_ARTWORK_MAP,
  PERMANENT_IMPORTED_ARCHIVE_RECORDS,
  PERMANENT_IMPORTED_CARDS,
  type PermanentImportedArtworkEntry,
  type PermanentImportedPackMetadata,
} from './data/permanentImportedPackData';

export {
  PERMANENT_IMPORTED_PACK_METADATA,
  PERMANENT_IMPORTED_ARTWORK_MAP,
  PERMANENT_IMPORTED_ARCHIVE_RECORDS,
  PERMANENT_IMPORTED_CARDS,
  type PermanentImportedArtworkEntry,
  type PermanentImportedPackMetadata,
};

export const PERMANENT_IMPORTED_CARD_IDS: ReadonlySet<string> = new Set(
  PERMANENT_IMPORTED_CARDS.map((c) => c.playableCardId)
);

export const PERMANENT_IMPORTED_ARCHIVE_IDS: ReadonlySet<string> = new Set(
  PERMANENT_IMPORTED_ARCHIVE_RECORDS.map((r) => r.archiveId)
);

const PERMANENT_CARD_MAP: Map<string, PlayableCardDefinition> = new Map(
  PERMANENT_IMPORTED_CARDS.map((c) => [c.playableCardId, c])
);

export function getPermanentImportedCardById(playableCardId: string): PlayableCardDefinition | null {
  if (!playableCardId) return null;
  return PERMANENT_CARD_MAP.get(playableCardId) ?? null;
}

export function resolvePermanentImportedArtwork(
  archiveId: string,
  side: 'FRONT' | 'BACK' = 'FRONT'
): string | null {
  if (!archiveId || typeof archiveId !== 'string') return null;
  const entry = PERMANENT_IMPORTED_ARTWORK_MAP[archiveId];
  if (!entry) return null;

  const rawPath = side === 'BACK' ? entry.back : entry.front;
  if (!rawPath) return null;
  return resolvePublicAssetUrl(rawPath);
}

export function resolvePermanentImportedArtworkByCardId(
  playableCardId: string,
  side: 'FRONT' | 'BACK' = 'FRONT'
): string | null {
  const card = getPermanentImportedCardById(playableCardId);
  if (!card || !card.archiveId) return null;
  return resolvePermanentImportedArtwork(card.archiveId, side);
}
