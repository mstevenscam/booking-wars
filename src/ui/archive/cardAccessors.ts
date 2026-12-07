/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Centralized Canonical Accessors & Key Resolvers
 * 
 * Rules:
 * 1. Single source of truth: frontAsset and backAsset are canonical.
 * 2. Legacy shadow fields (originalFileName, originalFileChecksum, etc.) are derived
 *    consistently via normalizeArchiveRecord before persisting to IndexedDB.
 * 3. Centralized resolver for binary and thumbnail storage keys.
 */

import { CardRarity } from '../types';
import { HistoricalCardArchive, ArchiveAssetProvenance, CardAssetSide, PlayableCardDefinition } from './types';

/**
 * Normalizes a rarity token to the approved canonical model:
 * 'COMMON' | 'UNCOMMON' | 'RARE' | 'UNASSIGNED'.
 * Legacy classification/designation tokens ('SUPERVISOR', 'UNIQUE', '') resolve to 'UNASSIGNED'
 * without inferring Supervisor or UNIQUE status from rarity.
 */
export function normalizeCardRarity(rarity: string | undefined | null): string {
  if (typeof rarity !== 'string') return 'UNASSIGNED';
  const trimmed = rarity.trim();
  if (!trimmed) return 'UNASSIGNED';
  const upper = trimmed.toUpperCase();
  if (upper === 'COMMON' || upper === 'UNCOMMON' || upper === 'RARE' || upper === 'UNASSIGNED') {
    return upper;
  }
  if (upper === 'SUPERVISOR' || upper === 'UNIQUE') {
    return 'UNASSIGNED';
  }
  return trimmed;
}

/**
 * Approved UNIQUE designation check: strictly reads the separate boolean flag.
 * Rarity ('RARE' or legacy 'UNIQUE') must NEVER automatically set isUnique.
 */
export function isUniqueCard(card: { isUnique?: boolean | null } | undefined | null): boolean {
  return Boolean(card?.isUnique === true);
}

/**
 * @deprecated Rarity values must never determine UNIQUE status. Use isUniqueCard(card).
 */
export function isUniqueRarity(_rarity: string | undefined | null): boolean {
  return false;
}

export function getRarityDisplayName(rarity: string | undefined | null): string {
  const normalized = normalizeCardRarity(rarity);
  if (!normalized || normalized === 'UNASSIGNED') return 'Unassigned';
  return normalized;
}

/**
 * Classification-only Supervisor check. Rarity must NEVER determine Supervisor status.
 */
export function isSupervisorCard(card: {
  rarity?: string | null;
  subtype?: string | null;
  isSupervisor?: boolean | null;
} | undefined | null): boolean {
  if (!card) return false;
  if (card.isSupervisor === true) return true;
  if (typeof card.subtype === 'string' && card.subtype.trim().toUpperCase() === 'SUPERVISOR') {
    return true;
  }
  return false;
}

/**
 * Resolves the canonical source-level copy identity for a card.
 * Imported cards sharing the same archive scan (`archiveId` / `sourceCardId`) share a copy cap.
 * Built-in Official cards have no archiveId and fall back cleanly to templateId / id.
 */
export function getCardCopyIdentity(card: {
  archiveId?: string | null;
  sourceCardId?: string | null;
  templateId?: string | null;
  id?: string | null;
  playableCardId?: string | null;
} | undefined | null): string {
  if (!card) return '';
  const archiveId = typeof card.archiveId === 'string' ? card.archiveId.trim() : '';
  if (archiveId) return archiveId;
  const sourceId = typeof card.sourceCardId === 'string' ? card.sourceCardId.trim() : '';
  if (sourceId) return sourceId;
  const templateId = typeof card.templateId === 'string' ? card.templateId.trim() : '';
  if (templateId) return templateId;
  const playableId = typeof card.playableCardId === 'string' ? card.playableCardId.trim() : '';
  if (playableId) return playableId;
  return typeof card.id === 'string' ? card.id.trim() : '';
}

/**
 * Authoritative Work Study classification check (no guessing from `!isSupervisor`).
 */
export function isWorkStudyClassification(card: {
  cardType?: string | null;
  isWorkStudy?: boolean | null;
  subtype?: string | null;
  isSupervisor?: boolean | null;
  rarity?: string | null;
} | undefined | null): boolean {
  if (!card || card.cardType !== 'CHARACTER' || isSupervisorCard(card)) return false;
  if (card.isWorkStudy === true) return true;
  return typeof card.subtype === 'string' && card.subtype.trim().toUpperCase() === 'WORK_STUDY';
}

/**
 * Narrow Option A check:
 * For a shared source identity S, reject only when supQty(S) > 0 && wsQty(S) > 0.
 * Supervisor + Equipment/Incident/Policy/Faculty from the same source remain permitted
 * subject to the combined 2-copy source cap.
 */
export function violatesOptionASourceRule(
  supervisorCard: {
    archiveId?: string | null;
    sourceCardId?: string | null;
    templateId?: string | null;
    id?: string | null;
    playableCardId?: string | null;
  } | undefined | null,
  candidateCard: {
    archiveId?: string | null;
    sourceCardId?: string | null;
    templateId?: string | null;
    id?: string | null;
    playableCardId?: string | null;
    cardType?: string | null;
    isWorkStudy?: boolean | null;
    subtype?: string | null;
    isSupervisor?: boolean | null;
    rarity?: string | null;
  } | undefined | null
): boolean {
  if (!supervisorCard || !candidateCard) return false;
  const supSource = getCardCopyIdentity(supervisorCard);
  const candSource = getCardCopyIdentity(candidateCard);
  if (!supSource || !candSource || supSource !== candSource) return false;
  return isWorkStudyClassification(candidateCard);
}

/**
 * Returns the primary asset for display / legacy fallback.
 * Front asset takes precedence; falls back to back asset if front is missing.
 */
export function getPrimaryAsset(record: HistoricalCardArchive): ArchiveAssetProvenance | null {
  return record.frontAsset || record.backAsset || null;
}

/**
 * Returns the effective side classification of the primary asset.
 */
export function getCardArchiveSideStatus(record: HistoricalCardArchive): 'PAIRED' | 'FRONT_ONLY' | 'BACK_ONLY' | 'SIDE_UNKNOWN' {
  const hasFront = Boolean(record.frontAsset);
  const hasBack = Boolean(record.backAsset);

  if (hasFront && hasBack) return 'PAIRED';
  if (hasFront) {
    if (record.frontAsset?.side === 'FRONT') return 'FRONT_ONLY';
    if (record.frontAsset?.side === 'BACK') return 'BACK_ONLY';
    return 'SIDE_UNKNOWN';
  }
  if (hasBack) {
    if (record.backAsset?.side === 'BACK') return 'BACK_ONLY';
    if (record.backAsset?.side === 'FRONT') return 'FRONT_ONLY';
    return 'SIDE_UNKNOWN';
  }
  return 'SIDE_UNKNOWN';
}

/**
 * Centralized Storage Key Resolver.
 * Maps a card's asset to its exact key in archive_binaries or derived_thumbnails.
 * 
 * Rules:
 * - Front / Legacy asset: returns record.archiveId (or asset.binaryStorageKey if explicitly defined).
 * - Back asset: returns asset.binaryStorageKey || asset.assetId.
 */
export function resolveAssetBinaryKey(
  record: HistoricalCardArchive,
  side: 'FRONT' | 'BACK'
): string | null {
  const asset = side === 'FRONT' ? record.frontAsset : record.backAsset;
  if (!asset) return null;

  if (asset.binaryStorageKey) {
    return asset.binaryStorageKey;
  }

  // Fallback convention
  return side === 'FRONT' ? record.archiveId : asset.assetId;
}

/**
 * Synchronizes legacy shadow fields with canonical frontAsset / backAsset provenance.
 * Guarantees legacy components reading record.originalFileName, record.originalFileChecksum,
 * etc., always see accurate, updated values without independent drift.
 */
export function normalizeArchiveRecord(record: HistoricalCardArchive): HistoricalCardArchive {
  const primary = getPrimaryAsset(record);
  if (!primary) {
    return {
      ...record,
      schemaVersion: record.schemaVersion || 2,
    };
  }

  return {
    ...record,
    schemaVersion: 2,
    originalFileName: primary.fileName,
    originalFileType: primary.fileType,
    originalFileSize: primary.fileSize,
    originalFileChecksum: primary.fileChecksum,
    sourceProvider: primary.sourceProvider,
    sourceFolderPath: primary.sourceFolderPath,
    sourceDriveFileId: primary.sourceDriveFileId,
    importedAt: primary.importedAt,
  };
}

/**
 * Generates a collision-resistant UUID v4 for assets.
 */
export function generateAssetId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `asset-${crypto.randomUUID()}`;
  }
  return `asset-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 10)}`;
}

/**
 * Resolves character combat Attack (canonical primary, falling back to legacy efficiency).
 */
export function getCardAttack(card: { attack?: number; efficiency?: number }): number {
  return card.attack !== undefined ? card.attack : (card.efficiency || 0);
}

/**
 * Resolves character Health (canonical primary, falling back to legacy stamina).
 */
export function getCardHealth(card: { health?: number; stamina?: number }): number {
  return card.health !== undefined ? card.health : (card.stamina || 0);
}

/**
 * Resolves character maximum Health.
 */
export function getCardMaxHealth(card: { maxHealth?: number; maxStamina?: number; health?: number; stamina?: number }): number {
  if (card.maxHealth !== undefined) return card.maxHealth;
  if (card.maxStamina !== undefined) return card.maxStamina;
  return getCardHealth(card);
}

/**
 * Resolves Player Health (canonical primary, falling back to legacy morale).
 */
export function getPlayerHealth(player: { playerHealth?: number; morale?: number }): number {
  return player.playerHealth !== undefined ? player.playerHealth : (player.morale ?? 30);
}

/**
 * Synchronizes legacy shadow fields with canonical fields for PlayableCardDefinition.
 * Ensures backward compatibility with existing IndexedDB records and saved decks.
 */
export function normalizePlayableDefinition(card: PlayableCardDefinition): PlayableCardDefinition {
  const attack = getCardAttack(card);
  const health = getCardHealth(card);
  const maxHealth = getCardMaxHealth(card);
  const legacyCard = card as PlayableCardDefinition & {
    isSupervisor?: boolean;
    isWorkStudy?: boolean;
    subtype?: string;
  };
  const rawRarityToken = typeof card.rarity === 'string' ? card.rarity.trim().toUpperCase() : '';
  const isLegacyImportedSupervisor =
    card.source !== 'OFFICIAL' &&
    legacyCard.isSupervisor === undefined &&
    !legacyCard.subtype &&
    rawRarityToken === 'SUPERVISOR';
  const normalizedRarity = normalizeCardRarity(card.rarity);
  return {
    ...card,
    rarity: (normalizedRarity || card.rarity) as CardRarity,
    ...(isLegacyImportedSupervisor
      ? {
          isSupervisor: true,
          isWorkStudy: false,
          subtype: 'SUPERVISOR',
        }
      : {}),
    attack,
    health,
    maxHealth,
    efficiency: attack,
    stamina: health,
    maxStamina: maxHealth,
  };
}

