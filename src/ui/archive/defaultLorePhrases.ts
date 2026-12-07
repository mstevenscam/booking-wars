/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Default "Upcoming Lore" Phrase Pool & Legacy Placeholder Migration
 *
 * Supplies randomized in-universe placeholder lore phrases when a playable card
 * is created without custom lore or a card back, and migrates any existing
 * imported cards that still carry empty or legacy placeholder strings.
 */

import { archiveStorage } from './storage';
import type { PlayableCardStorageLike } from './cardBackLorePatch';

export const DEFAULT_UPCOMING_LORE_PHRASES: readonly string[] = [
  'First shift just clocked in — their Booking Centre legend is still being written. Official lore coming soon.',
  'Their journey has only just begun, and their story is still being written. Official lore coming soon.',
  'Personnel file opened — tales from the front desk are still unfolding. Full archive lore coming soon.',
  'A new chapter begins — story still in progress. Lore coming soon.',
];

function stripOuterQuotes(value: string): string {
  return value.replace(/^[\s"'“”]+|[\s"'“”]+$/g, '').trim();
}

/**
 * Returns true when a card's flavor field is blank or still contains one of
 * the legacy auto-generated placeholder strings rather than custom or upcoming lore.
 */
export function isLegacyPlaceholderLore(flavor?: string | null): boolean {
  if (!flavor || !flavor.trim()) {
    return true;
  }

  const normalized = stripOuterQuotes(flavor);
  if (!normalized) {
    return true;
  }

  if (/^originally scanned from physical card archives?\b/i.test(normalized)) {
    return true;
  }

  if (/^a historical card preserved in the humber booking centre archive\.?$/i.test(normalized)) {
    return true;
  }

  return false;
}

/**
 * Selects one of the 4 upcoming-lore phrases uniformly at random.
 */
export function pickRandomUpcomingLore(rng: () => number = Math.random): string {
  const sample = Number(rng());
  const normalized = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
  const idx = Math.floor(normalized * DEFAULT_UPCOMING_LORE_PHRASES.length);
  return DEFAULT_UPCOMING_LORE_PHRASES[idx] ?? DEFAULT_UPCOMING_LORE_PHRASES[0];
}

/**
 * Migrates all stored playable cards whose `flavor` is empty or legacy placeholder
 * text to a randomly assigned upcoming-lore phrase. Cards with real lore or already
 * using one of the 4 upcoming-lore phrases are left untouched.
 */
export async function assignUpcomingLoreToExistingPlaceholderCards(
  storage: PlayableCardStorageLike = archiveStorage,
  options?: { rng?: () => number }
): Promise<{ updatedCount: number; skippedCount: number }> {
  const rng = options?.rng ?? Math.random;
  const cards = await storage.getAllPlayableCards();
  let updatedCount = 0;
  let skippedCount = 0;
  const now = new Date().toISOString();

  for (const card of cards) {
    if (!isLegacyPlaceholderLore(card.flavor)) {
      skippedCount += 1;
      continue;
    }

    await storage.savePlayableCard({
      ...card,
      flavor: pickRandomUpcomingLore(rng),
      updatedAt: now,
    });
    updatedCount += 1;
  }

  return { updatedCount, skippedCount };
}

let browserMigrationPromise: Promise<{ updatedCount: number; skippedCount: number }> | null = null;

/**
 * Runs the idempotent placeholder-lore migration once per browser session.
 * No-ops cleanly outside browser environments so unit tests remain isolated.
 */
export async function ensureExistingPlaceholderLoreMigrated(): Promise<{
  updatedCount: number;
  skippedCount: number;
}> {
  if (typeof window === 'undefined') {
    return { updatedCount: 0, skippedCount: 0 };
  }

  if (!browserMigrationPromise) {
    browserMigrationPromise = (async () => {
      try {
        await archiveStorage.init();
        return await assignUpcomingLoreToExistingPlaceholderCards(archiveStorage);
      } catch (err) {
        browserMigrationPromise = null;
        console.warn('Placeholder lore migration failed:', err);
        return { updatedCount: 0, skippedCount: 0 };
      }
    })();
  }

  return browserMigrationPromise;
}
