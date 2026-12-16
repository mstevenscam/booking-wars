/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Development Phase V1 — Screen 5: Card Collection (Stage 3B Integrated)
 * 
 * Production-grade collectible card collection browser:
 * - Unified catalog: 15 official built-in cards + valid imported physical cards.
 * - Artwork lifecycle: Automatic lease acquisition on load and full lease release on unmount.
 * - Rerender safety: Search and filter updates preserve active artwork URLs without revoking.
 * - Resilient fallback: Instant synchronous display of built-in cards; graceful error banner on archive failure.
 * - Comprehensive filtering: Department, Rarity, Card Type, and Source (All / Official / Imported).
 * - Full inspection: Tactile CardView cards and deep inspector modal support.
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  Compass,
  AlertTriangle,
  Loader2,
  Lock,
  Trash2,
  X,
} from 'lucide-react';
import { GameViewCard, Department, CardRarity, CardType } from '../types';
import { CardView, getDepartmentDisplayName, getCardTypeDisplayName } from '../components/CardView';
import { CardInspectorModal } from '../components/CardInspectorModal';
import { CollectionRemovalPasswordModal } from '../components/CollectionRemovalPasswordModal';
import { verifyArchiveAccessCode } from '../components/ArchivePasswordGate';
import { cardBridge, CardBridge, BridgeDiagnostics } from '../archive/cardBridge';
import { BUILT_IN_CARD_IDS } from '../archive/cardCompatibilityValidator';
import { PERMANENT_IMPORTED_CARD_IDS } from '../permanentImportedPack';
import { SECRET_CARD_ID, isSecretCardId } from '../secretCards';
import { emitSecretCardReveal, secretCardUnlockService } from '../secretCardUnlockService';
import { CARD_SORT_OPTIONS, CardSortOption, sortGameViewCards } from '../archive/cardSorting';
import {
  StoryProgressService,
  resolveGlobalCardAvailability,
  storyProgressService,
} from '../story';
import { normalizeCardRarity, isUniqueCard, isSupervisorCard } from '../archive/cardAccessors';
import { archiveStorage, ArchiveStorage } from '../archive/storage';
import { ensureExistingPlaceholderLoreMigrated } from '../archive/defaultLorePhrases';
import { ArenaPageShell } from '../components/ui/ArenaPageShell';
import { ArenaPanel } from '../components/ui/ArenaPanel';
import { ArenaInput } from '../components/ui/ArenaInput';
import { ArenaSelect } from '../components/ui/ArenaSelect';
import { ArenaFilterGroup } from '../components/ui/ArenaFilterGroup';
import { ArenaButton } from '../components/ui/ArenaButton';
import { ArenaStatusBadge } from '../components/ui/ArenaStatusBadge';
import { ArenaToast } from '../components/ui/ArenaToast';

export type CardSourceFilter = 'ALL' | 'OFFICIAL' | 'IMPORTED';

export interface CardCollectionFilters {
  dept: Department | 'ALL';
  rarity: CardRarity | 'ALL';
  cardType: CardType | 'ALL';
  source: CardSourceFilter;
  searchQuery: string;
}

export interface CollectionStats {
  total: number;
  imported: number;
  official: number;
  supervisors: number;
  uniques: number;
  rares: number;
  uncommons: number;
  commons: number;
}

function isBuiltInOrSecretCard(card: Pick<GameViewCard, 'id' | 'templateId'>): boolean {
  return (
    BUILT_IN_CARD_IDS.has(card.templateId) ||
    BUILT_IN_CARD_IDS.has(card.id) ||
    isSecretCardId(card.templateId) ||
    isSecretCardId(card.id)
  );
}

export const DARIK_CHAOS_CARD_ID = 'play-1795454133130-wu0kd' as const;
export const DARIK_CHAOS_CLICK_TARGET = 5 as const;

export function isDarikChaosCard(
  card: Pick<GameViewCard, 'id' | 'templateId' | 'name'> | null | undefined
): boolean {
  if (!card) return false;
  const key = card.templateId || card.id;
  return (
    key === DARIK_CHAOS_CARD_ID ||
    card.id === DARIK_CHAOS_CARD_ID ||
    card.templateId === DARIK_CHAOS_CARD_ID
  );
}

export function advanceDarikClickCount(
  currentCount: number,
  clickedCard: Pick<GameViewCard, 'id' | 'templateId' | 'name'>,
  summerAlreadyUnlocked: boolean
): { nextCount: number; shouldUnlockSummer: boolean } {
  if (summerAlreadyUnlocked || !isDarikChaosCard(clickedCard)) {
    return { nextCount: 0, shouldUnlockSummer: false };
  }
  const next = currentCount + 1;
  if (next >= DARIK_CHAOS_CLICK_TARGET) {
    return { nextCount: 0, shouldUnlockSummer: true };
  }
  return { nextCount: next, shouldUnlockSummer: false };
}

/**
 * Pure filtering function for collection cards.
 */
export function filterCollectionCards(
  cards: GameViewCard[],
  filters: CardCollectionFilters
): GameViewCard[] {
  const targetRarity = filters.rarity === 'ALL' ? 'ALL' : normalizeCardRarity(filters.rarity);
  return cards.filter((card) => {
    const isBuiltIn = isBuiltInOrSecretCard(card);
    if (filters.source === 'OFFICIAL' && !isBuiltIn) return false;
    if (filters.source === 'IMPORTED' && isBuiltIn) return false;
    if (filters.dept !== 'ALL' && card.department !== filters.dept) return false;
    if (targetRarity !== 'ALL' && normalizeCardRarity(card.rarity) !== targetRarity) return false;
    if (filters.cardType !== 'ALL' && card.cardType !== filters.cardType) return false;
    if (filters.searchQuery.trim() !== '') {
      const q = filters.searchQuery.toLowerCase();
      return (
        card.name.toLowerCase().includes(q) ||
        (card.abilityDesc && card.abilityDesc.toLowerCase().includes(q)) ||
        card.flavor.toLowerCase().includes(q) ||
        card.keywords.some((k) => k.toLowerCase().includes(q))
      );
    }
    return true;
  });
}

/**
 * Pure statistics calculator for collection cards.
 */
export function calculateCollectionStats(cards: GameViewCard[]): CollectionStats {
  const total = cards.length;
  const imported = cards.filter((c) => !isBuiltInOrSecretCard(c)).length;
  const official = total - imported;
  const supervisors = cards.filter((c) => isSupervisorCard(c)).length;
  const uniques = cards.filter((c) => isUniqueCard(c)).length;
  const rares = cards.filter((c) => normalizeCardRarity(c.rarity) === 'RARE').length;
  const uncommons = cards.filter((c) => normalizeCardRarity(c.rarity) === 'UNCOMMON').length;
  const commons = cards.filter((c) => normalizeCardRarity(c.rarity) === 'COMMON').length;

  return {
    total,
    imported,
    official,
    supervisors,
    uniques,
    rares,
    uncommons,
    commons,
  };
}

/**
 * Controller class managing Card Collection data fetching, lease tracking,
 * and lifecycle disposal.
 */
export class CardCollectionController {
  private bridge: CardBridge;
  private leasedArchiveIds: string[] = [];
  private isDisposed: boolean = false;

  constructor(bridge: CardBridge = cardBridge) {
    this.bridge = bridge;
  }

  public getInitialCards(): GameViewCard[] {
    return this.bridge.getBuiltInCards();
  }

  public async load(): Promise<{
    cards: GameViewCard[];
    diagnostics: BridgeDiagnostics | null;
    error: string | null;
  }> {
    this.isDisposed = false;

    try {
      const collectionCards = await this.bridge.getCollectionCards();

      // Diagnostics is isolated so that its failure cannot abort lease tracking
      let diag: BridgeDiagnostics | null = null;
      try {
        diag = await this.bridge.getDiagnostics();
      } catch {
        diag = null;
      }

      const cardArchiveMap = new Map<string, string>();
      if (diag && diag.details) {
        diag.details.forEach((d) => {
          if (d.archiveId) {
            cardArchiveMap.set(d.cardId, d.archiveId);
          }
        });
      }

      const currentLeases: string[] = [];
      for (const card of collectionCards) {
        if (card.imageUrl) {
          const archiveId =
            cardArchiveMap.get(card.id) ||
            cardArchiveMap.get(card.templateId) ||
            this.bridge.getArchiveIdForCard(card.id) ||
            this.bridge.getArchiveIdForCard(card.templateId);
          if (archiveId) {
            currentLeases.push(archiveId);
          }
        }
      }

      if (this.isDisposed) {
        // Disposed while async fetch was in progress: clean up immediately
        for (const archiveId of currentLeases) {
          this.bridge.releaseArtwork(archiveId, 'FRONT');
        }
        return {
          cards: this.bridge.getBuiltInCards(),
          diagnostics: null,
          error: null,
        };
      }

      this.leasedArchiveIds = currentLeases;
      return {
        cards: collectionCards,
        diagnostics: diag,
        error: null,
      };
    } catch {
      return {
        cards: this.bridge.getBuiltInCards(),
        diagnostics: null,
        error: 'Unable to load cards from the physical archive. Official cards remain available.',
      };
    }
  }

  public getAcquiredLeases(): string[] {
    return [...this.leasedArchiveIds];
  }

  public releaseLeasedArtwork(archiveId: string): void {
    const idx = this.leasedArchiveIds.indexOf(archiveId);
    if (idx >= 0) {
      this.leasedArchiveIds.splice(idx, 1);
      this.bridge.releaseArtwork(archiveId, 'FRONT');
    }
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    for (const archiveId of this.leasedArchiveIds) {
      this.bridge.releaseArtwork(archiveId, 'FRONT');
    }
    this.leasedArchiveIds = [];
  }
}

export interface UseCardCollectionResult {
  cards: GameViewCard[];
  setCards: React.Dispatch<React.SetStateAction<GameViewCard[]>>;
  isLoading: boolean;
  loadError: string | null;
  diagnostics: BridgeDiagnostics | null;
  controller: CardCollectionController;
  reload: () => Promise<void>;
}

/**
 * React hook connecting CardCollectionScreen to CardBridge.
 */
export function useCardCollection(bridge: CardBridge = cardBridge): UseCardCollectionResult {
  const [controller] = useState(() => new CardCollectionController(bridge));
  const [cards, setCards] = useState<GameViewCard[]>(() => controller.getInitialCards());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<BridgeDiagnostics | null>(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      await ensureExistingPlaceholderLoreMigrated();
      const res = await controller.load();
      setCards(res.cards);
      setDiagnostics(res.diagnostics);
      setLoadError(res.error);
    } catch {
      setLoadError('Failed to refresh card collection.');
    } finally {
      setIsLoading(false);
    }
  }, [controller]);

  useEffect(() => {
    let active = true;

    ensureExistingPlaceholderLoreMigrated()
      .then(() => controller.load())
      .then((res) => {
        if (!active) return;
        setCards(res.cards);
        setDiagnostics(res.diagnostics);
        setLoadError(res.error);
        setIsLoading(false);
      });

    return () => {
      active = false;
      controller.dispose();
    };
  }, [controller]);

  return {
    cards,
    setCards,
    isLoading,
    loadError,
    diagnostics,
    controller,
    reload,
  };
}

export interface CardCollectionScreenProps {
  bridge?: CardBridge;
  progressService?: StoryProgressService;
}

const SOURCE_OPTIONS: ReadonlyArray<{ value: CardSourceFilter; label: string }> = [
  { value: 'ALL', label: 'ALL SOURCES' },
  { value: 'OFFICIAL', label: 'OFFICIAL' },
  { value: 'IMPORTED', label: 'IMPORTED' },
];

const DEPARTMENT_OPTIONS: ReadonlyArray<{ value: Department | 'ALL'; label: string }> = (
  ['ALL', 'TECH', 'ADMIN', 'FACILITIES', 'BOOKING', 'CHAOS'] as const
).map((dept) => ({
  value: dept,
  label: dept === 'ALL' ? 'ALL' : getDepartmentDisplayName(dept),
}));

const RARITY_OPTIONS: ReadonlyArray<{ value: CardRarity | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'ALL' },
  { value: 'RARE', label: 'RARE' },
  { value: 'UNCOMMON', label: 'UNCOMMON' },
  { value: 'COMMON', label: 'COMMON' },
  { value: 'UNASSIGNED', label: 'UNASSIGNED' },
];

const CARD_TYPE_OPTIONS: ReadonlyArray<{ value: CardType | 'ALL'; label: string }> = (
  ['ALL', 'CHARACTER', 'INCIDENT', 'EQUIPMENT', 'POLICY'] as const
).map((ctype) => ({
  value: ctype,
  label: ctype === 'ALL' ? 'ALL TYPES' : getCardTypeDisplayName(ctype),
}));

export interface PasswordProtectedRemovalParams {
  card: Pick<GameViewCard, 'id' | 'templateId' | 'name'>;
  accessCode: string;
  storage?: Pick<ArchiveStorage, 'deletePlayableCard'>;
  bridge?: Pick<CardBridge, 'getArchiveIdForCard'>;
  releaseLeasedArtwork?: (archiveId: string) => void;
}

export interface PasswordProtectedRemovalResult {
  authorized: boolean;
  deleted: boolean;
  releasedArchiveId: string | null;
}

/**
 * Authoritative single-operation password-protected collection removal executor.
 * - Rejects built-in official cards.
 * - Validates accessCode via the shared verifyArchiveAccessCode function.
 * - Deletes ONLY the playable card definition (never archive records or binaries).
 * - Releases the leased front artwork handle if present.
 */
export async function executePasswordProtectedCollectionRemoval({
  card,
  accessCode,
  storage = archiveStorage,
  bridge = cardBridge,
  releaseLeasedArtwork,
}: PasswordProtectedRemovalParams): Promise<PasswordProtectedRemovalResult> {
  if (
    isBuiltInOrSecretCard(card) ||
    PERMANENT_IMPORTED_CARD_IDS.has(card.templateId) ||
    PERMANENT_IMPORTED_CARD_IDS.has(card.id)
  ) {
    return { authorized: false, deleted: false, releasedArchiveId: null };
  }

  if (!verifyArchiveAccessCode(accessCode)) {
    return { authorized: false, deleted: false, releasedArchiveId: null };
  }

  await storage.deletePlayableCard(card.id);

  const archiveId =
    bridge.getArchiveIdForCard(card.id) ||
    bridge.getArchiveIdForCard(card.templateId) ||
    null;

  if (archiveId && releaseLeasedArtwork) {
    releaseLeasedArtwork(archiveId);
  }

  return {
    authorized: true,
    deleted: true,
    releasedArchiveId: archiveId,
  };
}

export const CardCollectionScreen: React.FC<CardCollectionScreenProps> = ({
  bridge = cardBridge,
  progressService = storyProgressService,
}) => {
  const { cards, setCards, isLoading, loadError, diagnostics, controller, reload } = useCardCollection(bridge);

  const [selectedDept, setSelectedDept] = useState<Department | 'ALL'>('ALL');
  const [selectedRarity, setSelectedRarity] = useState<CardRarity | 'ALL'>('ALL');
  const [selectedType, setSelectedType] = useState<CardType | 'ALL'>('ALL');
  const [selectedSource, setSelectedSource] = useState<CardSourceFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<CardSortOption>('DEFAULT');
  const [, setStoryProgressTick] = useState(0);
  const darikClickCountRef = useRef(0);
  const [inspectedState, setInspectedState] = useState<{
    card: GameViewCard;
    isLocked: boolean;
    lockedHint?: string;
  } | null>(null);
  const [pendingRemovalCard, setPendingRemovalCard] = useState<GameViewCard | null>(null);
  const [isRemovingCard, setIsRemovingCard] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return progressService.subscribe(() => {
      setStoryProgressTick((n) => n + 1);
    });
  }, [progressService]);

  useEffect(() => {
    return secretCardUnlockService.subscribe(() => {
      void reload();
    });
  }, [reload]);

  useEffect(() => {
    return () => {
      darikClickCountRef.current = 0;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  /**
   * Entry point for ALL collection card removal triggers (grid button and CardInspectorModal).
   * Always opens the single-operation password-protected confirmation modal.
   */
  const handleDeleteCard = (cardToDelete: GameViewCard) => {
    // Built-in official and permanent imported cards cannot be removed
    if (
      isBuiltInOrSecretCard(cardToDelete) ||
      PERMANENT_IMPORTED_CARD_IDS.has(cardToDelete.templateId) ||
      PERMANENT_IMPORTED_CARD_IDS.has(cardToDelete.id)
    ) {
      return;
    }
    setPendingRemovalCard(cardToDelete);
  };

  /**
   * Executes card removal ONLY after validating the single-operation access code.
   * Never unlocks the session; preserves original historical scans in the Card Archive.
   */
  const handleAuthorizedCardRemoval = async (cardToDelete: GameViewCard, accessCode: string) => {
    if (!verifyArchiveAccessCode(accessCode)) {
      return;
    }

    setIsRemovingCard(true);
    try {
      const result = await executePasswordProtectedCollectionRemoval({
        card: cardToDelete,
        accessCode,
        storage: archiveStorage,
        bridge,
        releaseLeasedArtwork: (archiveId) => controller.releaseLeasedArtwork(archiveId),
      });

      if (!result.authorized || !result.deleted) {
        return;
      }

      setCards((prev) => prev.filter((c) => c.id !== cardToDelete.id));
      if (inspectedState?.card.id === cardToDelete.id) {
        setInspectedState(null);
      }
      setPendingRemovalCard(null);
      showToast(`"${cardToDelete.name}" removed from collection. Historical archive scan preserved.`);
    } catch (err: any) {
      console.error('Failed to remove card from collection:', err);
      alert(`Failed to remove card: ${err?.message || err}`);
    } finally {
      setIsRemovingCard(false);
    }
  };

  const hasActiveFilters =
    selectedDept !== 'ALL' ||
    selectedRarity !== 'ALL' ||
    selectedType !== 'ALL' ||
    selectedSource !== 'ALL' ||
    searchQuery.trim() !== '' ||
    sortBy !== 'DEFAULT';

  const resetFilters = () => {
    setSelectedDept('ALL');
    setSelectedRarity('ALL');
    setSelectedType('ALL');
    setSelectedSource('ALL');
    setSearchQuery('');
    setSortBy('DEFAULT');
  };

  const filteredCards = sortGameViewCards(
    filterCollectionCards(cards, {
      dept: selectedDept,
      rarity: selectedRarity,
      cardType: selectedType,
      source: selectedSource,
      searchQuery,
    }),
    sortBy
  );

  const availability = resolveGlobalCardAvailability({ progressService });
  const stats = calculateCollectionStats(cards);

  return (
    <ArenaPageShell
      eyebrow="Grand Booking Arena · Card Collection"
      title={
        <span className="inline-flex items-center flex-wrap gap-2.5">
          <span>Humber Booking Centre Archive</span>
          <ArenaStatusBadge status="active">Series 1</ArenaStatusBadge>
          {stats.imported > 0 && (
            <ArenaStatusBadge status="success">+{stats.imported} Physical</ArenaStatusBadge>
          )}
          {diagnostics && diagnostics.incompleteDraftCount > 0 && (
            <ArenaStatusBadge
              status="neutral"
              title={`${diagnostics.incompleteDraftCount} incomplete draft card(s) in local archive awaiting completion`}
            >
              {diagnostics.incompleteDraftCount} Draft{diagnostics.incompleteDraftCount > 1 ? 's' : ''} Pending
            </ArenaStatusBadge>
          )}
          {isLoading && (
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-medium normal-case tracking-normal"
              style={{ color: 'var(--bw-text-secondary)', fontFamily: 'var(--bw-font-ui)' }}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--bw-brass-bright)' }} aria-hidden="true" />
              <span>Syncing archive...</span>
            </span>
          )}
        </span>
      }
      subtitle="Browse official cards, inspect tactile foils, and explore humorous lore behind every technician and piece of gear."
      maxWidth="xl"
      density="comfortable"
      className="relative min-h-full pb-24"
      headerClassName="gap-3 lg:items-end"
      headerActions={
        <ArenaPanel variant="elevated" padding="sm" className="max-w-full shrink-0">
          <div className="flex flex-wrap items-center gap-y-1.5">
            <div
              className="text-center px-2.5 border-r"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div
                className="text-[10px] uppercase font-bold tracking-[0.08em]"
                style={{ color: 'var(--bw-text-muted)' }}
              >
                Total Cards
              </div>
              <div
                className="bw-font-mono text-sm sm:text-base font-black"
                style={{ color: 'var(--bw-text-primary)' }}
              >
                {stats.total}
              </div>
            </div>

            {stats.imported > 0 && (
              <div
                className="text-center px-2.5 border-r"
                style={{ borderColor: 'var(--bw-divider-subtle)' }}
              >
                <div
                  className="text-[10px] uppercase font-bold tracking-[0.08em]"
                  style={{ color: 'var(--bw-emerald-bright)' }}
                >
                  Imported
                </div>
                <div
                  className="bw-font-mono text-sm sm:text-base font-black"
                  style={{ color: 'var(--bw-emerald-bright)' }}
                >
                  {stats.imported}
                </div>
              </div>
            )}

            <div
              className="text-center px-2.5 border-r"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div
                className="text-[10px] uppercase font-bold tracking-[0.08em]"
                style={{ color: 'var(--bw-brass-bright)' }}
              >
                Supervisors
              </div>
              <div
                className="bw-font-mono text-sm sm:text-base font-black"
                style={{ color: 'var(--bw-brass-bright)' }}
              >
                {stats.supervisors}
              </div>
            </div>

            <div
              className="text-center px-2.5 border-r"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div
                className="text-[10px] uppercase font-bold tracking-[0.08em]"
                style={{ color: 'var(--bw-brass-mid)' }}
              >
                Uniques
              </div>
              <div
                className="bw-font-mono text-sm sm:text-base font-black"
                style={{ color: 'var(--bw-text-primary)' }}
              >
                {stats.uniques}
              </div>
            </div>

            <div className="text-center px-2.5 border-r" style={{ borderColor: 'var(--bw-divider-subtle)' }}>
              <div
                className="text-[10px] uppercase font-bold tracking-[0.08em]"
                style={{ color: 'var(--bw-cobalt-bright)' }}
              >
                Uncommons
              </div>
              <div
                className="bw-font-mono text-sm sm:text-base font-black"
                style={{ color: 'var(--bw-cobalt-bright)' }}
              >
                {stats.uncommons}
              </div>
            </div>

            <div className="text-center px-2.5" data-testid="collection-unlocked-counter">
              <div
                className="text-[10px] uppercase font-bold tracking-[0.08em]"
                style={{
                  color: availability.isCollectionComplete
                    ? 'var(--bw-emerald-bright)'
                    : 'var(--bw-brass-bright)',
                }}
              >
                Unlocked
              </div>
              <div
                className="bw-font-mono text-base font-black"
                style={{
                  color: availability.isCollectionComplete
                    ? 'var(--bw-emerald-bright)'
                    : 'var(--bw-text-primary)',
                }}
              >
                {availability.unlockedEligibleCount}/{availability.totalEligibleCount}
              </div>
            </div>
          </div>
        </ArenaPanel>
      }
    >
      <div className="space-y-6">
        {availability.mode === 'NO_STORY_CAMPAIGN' && (
          <ArenaPanel
            variant="iron"
            padding="sm"
            data-testid="collection-story-lock-banner"
            style={{
              borderColor: 'var(--bw-border-brass-strong)',
              backgroundColor: 'rgba(122, 87, 31, 0.16)',
            }}
          >
            <div className="flex items-center gap-2.5 text-xs" style={{ color: 'var(--bw-brass-bright)' }}>
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Cards unlock progressively through <strong>Story Mode</strong>. Start your Story campaign to receive a randomized 30-card starter roster and unlock the rest of the archive!
              </span>
            </div>
          </ArenaPanel>
        )}
        {/* Loading Error Notice */}
        {loadError && (
          <ArenaPanel
            variant="iron"
            padding="sm"
            role="alert"
            style={{
              borderColor: 'var(--bw-border-brass-strong)',
              backgroundColor: 'rgba(122, 87, 31, 0.18)',
            }}
          >
            <div className="flex items-center gap-2.5 text-xs" style={{ color: 'var(--bw-brass-bright)' }}>
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          </ArenaPanel>
        )}

        {/* Search & Filter Command Bar */}
        <ArenaPanel variant="iron" padding="md">
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="w-full sm:max-w-sm">
                <ArenaInput
                  type="text"
                  aria-label="Search collection cards"
                  placeholder="Search archive by keyword or name..."
                  value={searchQuery}
                  onChange={(nextValue) => setSearchQuery(nextValue)}
                  leadingContent={<Search className="w-4 h-4" aria-hidden="true" />}
                  trailingContent={
                    searchQuery.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search query"
                        className="p-0.5 rounded transition-colors duration-150 motion-reduce:transition-none hover:text-[var(--bw-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    ) : undefined
                  }
                />
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
                <ArenaSelect
                  size="sm"
                  aria-label="Sort collection cards"
                  data-testid="collection-sort-select"
                  value={sortBy}
                  onChange={(val) => setSortBy(val as CardSortOption)}
                  options={CARD_SORT_OPTIONS}
                  containerClassName="w-52"
                />
                <span
                  data-testid="collection-showing-count"
                  className="bw-font-mono text-xs px-2.5 py-1 rounded-md border"
                  style={{
                    color: 'var(--bw-text-secondary)',
                    borderColor: 'var(--bw-border-iron)',
                    backgroundColor: 'var(--bw-surface-obsidian)',
                  }}
                >
                  Showing {filteredCards.length} of {cards.length}
                </span>
                {hasActiveFilters && (
                  <ArenaButton variant="utility" size="sm" onClick={resetFilters}>
                    Reset Filters
                  </ArenaButton>
                )}
              </div>
            </div>

            <div
              className="pt-3 border-t flex flex-wrap items-start gap-3"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              {(stats.imported > 0 || selectedSource !== 'ALL') && (
                <ArenaFilterGroup
                  label="Source"
                  ariaLabel="Filter by card source"
                  value={selectedSource}
                  onChange={setSelectedSource}
                  options={SOURCE_OPTIONS}
                />
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <ArenaFilterGroup
                  label="Department"
                  ariaLabel="Filter by department"
                  value={selectedDept}
                  onChange={setSelectedDept}
                  options={DEPARTMENT_OPTIONS}
                />
                <span
                  data-testid="chaos-dept-filter-hint"
                  title="1/1 is the Chaos department."
                  aria-label="1/1 is the Chaos department."
                  className="text-[10px] font-mono text-purple-300/80 px-1.5 py-0.5 rounded bg-purple-950/40 border border-purple-500/30 select-none"
                >
                  1/1 = Chaos
                </span>
              </div>

              <ArenaFilterGroup
                label="Rarity"
                ariaLabel="Filter by rarity"
                value={selectedRarity}
                onChange={setSelectedRarity}
                options={RARITY_OPTIONS}
              />

              <ArenaFilterGroup
                label="Card Type"
                ariaLabel="Filter by card type"
                value={selectedType}
                onChange={setSelectedType}
                options={CARD_TYPE_OPTIONS}
              />
            </div>
          </div>
        </ArenaPanel>

        {/* Card Binder Showcase Grid */}
        <div>
          {filteredCards.length === 0 ? (
            <ArenaPanel variant="iron" padding="lg" className="text-center py-14">
              <Compass
                className="w-8 h-8 mx-auto mb-3"
                style={{ color: 'var(--bw-brass-mid)' }}
                aria-hidden="true"
              />
              <h3
                className="bw-font-display text-base font-bold uppercase tracking-[0.06em]"
                style={{ color: 'var(--bw-text-primary)' }}
              >
                No cards match your filter criteria
              </h3>
              <p className="text-xs mt-1.5" style={{ color: 'var(--bw-text-secondary)' }}>
                Try resetting the department or search term.
              </p>
              {hasActiveFilters && (
                <div className="mt-4 flex justify-center">
                  <ArenaButton variant="secondary" size="sm" onClick={resetFilters}>
                    Reset Filters
                  </ArenaButton>
                </div>
              )}
            </ArenaPanel>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-6">
              {filteredCards.map((card) => {
                const cardKey = card.templateId || card.id;
                const isImported = !isBuiltInOrSecretCard(card);
                const isPermanentImported =
                  PERMANENT_IMPORTED_CARD_IDS.has(card.templateId) || PERMANENT_IMPORTED_CARD_IDS.has(card.id);
                const isUnlocked = availability.isCardUnlocked(cardKey);
                const lockHint = availability.unlockHints[cardKey]?.label || 'Unlock in Story Mode';
                return (
                  <div
                    key={card.id}
                    data-card-unlocked={isUnlocked ? 'true' : 'false'}
                    className="group/tile flex flex-col items-center transition-transform duration-150 motion-reduce:transition-none hover:-translate-y-1"
                  >
                    <div
                      className={`relative rounded-xl ${!isUnlocked ? 'opacity-65 saturate-[0.3] brightness-[0.65]' : ''}`}
                      data-testid={!isUnlocked ? `collection-locked-card-${cardKey}` : undefined}
                    >
                      <CardView
                        card={card}
                        size="standard"
                        onClick={() => {
                          const summerUnlocked = secretCardUnlockService.isUnlocked(SECRET_CARD_ID.SUMMER);
                          const step = advanceDarikClickCount(
                            darikClickCountRef.current,
                            card,
                            summerUnlocked
                          );
                          darikClickCountRef.current = step.nextCount;
                          if (step.shouldUnlockSummer) {
                            const res = secretCardUnlockService.unlockSecretCard(SECRET_CARD_ID.SUMMER);
                            if (res.newlyUnlocked) {
                              emitSecretCardReveal(SECRET_CARD_ID.SUMMER);
                            }
                            return;
                          }
                          setInspectedState({
                            card,
                            isLocked: !isUnlocked,
                            lockedHint: lockHint,
                          });
                        }}
                        onInspect={() =>
                          setInspectedState({
                            card,
                            isLocked: !isUnlocked,
                            lockedHint: lockHint,
                          })
                        }
                      />
                      {!isUnlocked && (
                        <div
                          title={lockHint}
                          className="absolute inset-0 bg-slate-950/75 rounded-xl pointer-events-none flex flex-col items-center justify-center p-3 text-center gap-1.5"
                        >
                          <div className="w-8 h-8 rounded-full border border-amber-400/50 bg-slate-900/90 flex items-center justify-center">
                            <Lock className="w-4 h-4 text-amber-300" aria-hidden="true" />
                          </div>
                          <ArenaStatusBadge status="warning">LOCKED</ArenaStatusBadge>
                          <span className="text-[10px] text-amber-200/90 leading-tight line-clamp-2 max-w-[140px]">
                            {lockHint}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2.5">
                      {isImported && (
                        <ArenaStatusBadge status="success" className="px-1.5 py-0 text-[9px]">
                          Physical
                        </ArenaStatusBadge>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setInspectedState({
                            card,
                            isLocked: !isUnlocked,
                            lockedHint: lockHint,
                          })
                        }
                        style={{ color: 'var(--bw-text-secondary)' }}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded transition-colors duration-150 motion-reduce:transition-none hover:text-[var(--bw-brass-bright)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] cursor-pointer"
                      >
                        {isUnlocked ? 'Inspect Lore & Stats' : 'Inspect Mystery Card'}
                      </button>
                      {isImported && !isPermanentImported && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCard(card);
                          }}
                          style={{
                            backgroundColor: 'var(--bw-crimson-deep)',
                            borderColor: 'var(--bw-border-crimson)',
                            color: 'var(--bw-crimson-bright)',
                          }}
                          className="p-1 rounded-md border transition-colors duration-150 motion-reduce:transition-none hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring-danger)] cursor-pointer"
                          title="Remove from collection (preserves archive scan)"
                          aria-label={`Remove ${card.name} from collection`}
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Card Inspector Modal */}
      <CardInspectorModal
        card={inspectedState?.card ?? null}
        isLocked={inspectedState?.isLocked}
        lockedHint={inspectedState?.lockedHint}
        bridge={bridge}
        isChildModalOpen={Boolean(pendingRemovalCard)}
        onClose={() => setInspectedState(null)}
        onDeleteCard={handleDeleteCard}
        onUpdateCard={(updatedCard) => {
          setCards((prev) =>
            prev.map((c) =>
              c.id === updatedCard.id || c.templateId === updatedCard.templateId ? updatedCard : c
            )
          );
          showToast(`Artwork framing updated for "${updatedCard.name}".`);
        }}
      />

      {/* Single-Operation Password-Protected Removal Modal */}
      <CollectionRemovalPasswordModal
        card={pendingRemovalCard}
        isSubmitting={isRemovingCard}
        onCancel={() => setPendingRemovalCard(null)}
        onAuthorizeRemoval={handleAuthorizedCardRemoval}
      />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md w-[calc(100vw-3rem)] sm:w-auto">
          <ArenaToast
            variant="success"
            title={toastMessage}
            onDismiss={() => setToastMessage(null)}
          />
        </div>
      )}
    </ArenaPageShell>
  );
};
