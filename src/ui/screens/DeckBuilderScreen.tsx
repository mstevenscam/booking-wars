/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Development Phase V1 — Screen 4: Deck Builder (Stage 3C Integrated)
 * 
 * Production-grade collectible card deck builder:
 * - Unified catalog: 15 official built-in cards + valid imported physical cards from cardBridge.
 * - Dedicated saved deck persistence: versioned storage via savedDeckService ('booking_wars_saved_decks_v1').
 * - Multi-deck management: create, rename, save, switch, and delete named decks.
 * - Rule enforcement: 30-card tournament limit, 2-copy maximum per card, 1 Supervisor maximum per deck.
 * - Missing card preservation: retains IDs and quantities of missing physical archive assets;
 *   visually flags incomplete decks and provides safe repair paths.
 * - Artwork lifecycle: lease acquisition on load and full lease release on unmount.
 * - Fallback resilience: instant synchronous display of built-in cards; graceful handling of storage errors.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Minus,
  Trash2,
  Save,
  Search,
  Layers,
  BarChart2,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Swords,
  Lock,
  X,
} from 'lucide-react';
import { GameViewCard, Department, CardType } from '../types';
import { CardView, getDepartmentColor, getDepartmentDisplayName, getCardTypeDisplayName } from '../components/CardView';
import { CardInspectorModal } from '../components/CardInspectorModal';
import { cardBridge, CardBridge, BridgeDiagnostics } from '../archive/cardBridge';
import { resolveCardArtwork } from '../archive/cardArtworkRegistry';
import { BUILT_IN_CARD_IDS } from '../archive/cardCompatibilityValidator';
import { isSecretCardId } from '../secretCards';
import { secretCardUnlockService } from '../secretCardUnlockService';
import { CARD_SORT_OPTIONS, CardSortOption, sortGameViewCards } from '../archive/cardSorting';
import { ensureExistingPlaceholderLoreMigrated } from '../archive/defaultLorePhrases';
import {
  isSupervisorCard,
  getCardCopyIdentity,
  violatesOptionASourceRule,
} from '../archive/cardAccessors';
import {
  savedDeckService,
  SavedDeckService,
  SavedDeck,
  SaveDeckResult,
  STARTER_DECK_ID
} from '../archive/savedDeckService';
import { buildRandomLegalPlayerDeck } from '../archive/aiDeckBuilder';
import {
  StoryProgressService,
  resolveGlobalCardAvailability,
  storyProgressService,
} from '../story';
import { ArenaPageShell } from '../components/ui/ArenaPageShell';
import { ArenaPanel } from '../components/ui/ArenaPanel';
import { ArenaInput } from '../components/ui/ArenaInput';
import { ArenaSelect } from '../components/ui/ArenaSelect';
import { ArenaFilterGroup } from '../components/ui/ArenaFilterGroup';
import { ArenaButton } from '../components/ui/ArenaButton';
import { ArenaStatusBadge } from '../components/ui/ArenaStatusBadge';
import { ArenaToast } from '../components/ui/ArenaToast';

export interface DeckCurveAndTypeStats {
  costCurve: Record<'1' | '2' | '3' | '4' | '5+', number>;
  maxCurveValue: number;
  typeCounts: Record<'CHARACTER' | 'EQUIPMENT' | 'INCIDENT' | 'POLICY', number>;
  supervisorCount: number;
  totalCards: number;
  averageShift: string;
}

export function computeDeckCurveStats(
  deck: Record<string, number>,
  catalog: ReadonlyArray<GameViewCard>
): DeckCurveAndTypeStats {
  const costCurve: Record<'1' | '2' | '3' | '4' | '5+', number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5+': 0,
  };
  const typeCounts: Record<'CHARACTER' | 'EQUIPMENT' | 'INCIDENT' | 'POLICY', number> = {
    CHARACTER: 0,
    EQUIPMENT: 0,
    INCIDENT: 0,
    POLICY: 0,
  };
  let supervisorCount = 0;
  let totalCards = 0;
  let totalCost = 0;

  for (const [cardKey, rawCount] of Object.entries(deck)) {
    const count = Math.max(0, Math.floor(Number(rawCount) || 0));
    if (count <= 0) continue;
    const card = catalog.find((c) => c.templateId === cardKey || c.id === cardKey);
    if (!card) continue;

    totalCards += count;
    const cost = Math.max(0, Number(card.shiftCost) || 0);
    totalCost += cost * count;

    const bucket: '1' | '2' | '3' | '4' | '5+' =
      cost >= 5 ? '5+' : cost <= 1 ? '1' : (String(cost) as '2' | '3' | '4');
    costCurve[bucket] += count;

    if (card.cardType in typeCounts) {
      typeCounts[card.cardType] += count;
    }
    if (isSupervisorCard(card)) {
      supervisorCount += count;
    }
  }

  return {
    costCurve,
    maxCurveValue: Math.max(1, ...Object.values(costCurve)),
    typeCounts,
    supervisorCount,
    totalCards,
    averageShift: totalCards > 0 ? (totalCost / totalCards).toFixed(1) : '0.0',
  };
}

export interface ExecuteDeployParams {
  resolution: {
    missingEntries: Array<{ cardId: string; quantity: number }>;
    supervisorCount: number;
    isComplete?: boolean;
    errors?: string[];
  };
  totalDeckCards: number;
  saveDeck: () => SaveDeckResult;
  onLaunchMatch?: (deck: SavedDeck) => void;
  showToast: (msg: string) => void;
}

export interface ExecuteDeployResult {
  deployed: boolean;
  reason?: 'MISSING_ENTRIES' | 'INVALID_CARD_COUNT' | 'EXCESS_SUPERVISORS' | 'SAVE_FAILED' | 'READY_WITHOUT_LAUNCH';
  savedDeck?: SavedDeck;
}

/**
 * Pure production deployment decision helper used by DeckBuilderScreen.
 * Guarantees that onLaunchMatch is only called after a successful saveDeck result.
 */
export function executeDeckDeployment({
  resolution,
  totalDeckCards,
  saveDeck,
  onLaunchMatch,
  showToast,
}: ExecuteDeployParams): ExecuteDeployResult {
  if (resolution.missingEntries.length > 0) {
    showToast(`Cannot deploy roster: ${resolution.missingEntries.length} physical card reference(s) missing from archive.`);
    return { deployed: false, reason: 'MISSING_ENTRIES' };
  }
  if (totalDeckCards !== 30) {
    showToast(`Cannot deploy roster: Roster must contain exactly 30 cards (currently ${totalDeckCards}).`);
    return { deployed: false, reason: 'INVALID_CARD_COUNT' };
  }
  if (resolution.supervisorCount > 1) {
    showToast('Cannot deploy roster: Maximum 1 Supervisor allowed.');
    return { deployed: false, reason: 'EXCESS_SUPERVISORS' };
  }
  if (resolution.isComplete === false || (resolution.errors && resolution.errors.length > 0)) {
    showToast(`Cannot deploy roster: ${resolution.errors?.[0] || 'Deck violates tournament rules.'}`);
    return { deployed: false, reason: 'INVALID_CARD_COUNT' };
  }

  // Save changes first - authoritative persistence check
  const saveResult = saveDeck();
  if (!saveResult.success) {
    // Abort deployment immediately if persistent storage save fails
    return { deployed: false, reason: 'SAVE_FAILED' };
  }

  const deckToDeploy: SavedDeck = {
    id: saveResult.id,
    name: saveResult.name,
    cards: saveResult.cards,
    createdAt: saveResult.createdAt,
    updatedAt: saveResult.updatedAt,
  };

  if (onLaunchMatch) {
    onLaunchMatch(deckToDeploy);
    return { deployed: true, savedDeck: deckToDeploy };
  } else {
    showToast('Roster is ready for battlefield deployment!');
    return { deployed: true, reason: 'READY_WITHOUT_LAUNCH', savedDeck: deckToDeploy };
  }
}

export type CardSourceFilter = 'ALL' | 'OFFICIAL' | 'IMPORTED';

export interface DeckBuilderFilters {
  dept: Department | 'ALL';
  cardType: CardType | 'ALL';
  source: CardSourceFilter;
  searchQuery: string;
}

/**
 * Pure filtering function for deck builder card catalog.
 */
export function filterDeckCatalog(
  cards: GameViewCard[],
  filters: DeckBuilderFilters
): GameViewCard[] {
  return cards.filter((card) => {
    const isBuiltIn =
      BUILT_IN_CARD_IDS.has(card.templateId) ||
      BUILT_IN_CARD_IDS.has(card.id) ||
      isSecretCardId(card.templateId) ||
      isSecretCardId(card.id);
    if (filters.source === 'OFFICIAL' && !isBuiltIn) return false;
    if (filters.source === 'IMPORTED' && isBuiltIn) return false;
    if (filters.dept !== 'ALL' && card.department !== filters.dept) return false;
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
 * Controller class managing Deck Builder catalog loading, lease tracking,
 * and lifecycle disposal.
 */
export class DeckBuilderController {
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

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    for (const archiveId of this.leasedArchiveIds) {
      this.bridge.releaseArtwork(archiveId, 'FRONT');
    }
    this.leasedArchiveIds = [];
  }
}

/**
 * Pure helper function to detect whether the active deck roster has unsaved modifications
 * (card additions, removals, quantity changes, or deck name changes).
 */
export const RANDOM_ROSTER_OPTION_ID = '__GENERATE_RANDOM_LEGAL_DECK__';

export function isDisallowedGenericRandomName(name: string): boolean {
  const normalized = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return (
    normalized.length === 0 ||
    normalized === 'random deck' ||
    normalized === 'random legal deck' ||
    normalized === 'random roster'
  );
}

export function generateUniqueCustomRosterName(
  generatedDeck: SavedDeck,
  catalog: GameViewCard[],
  existingDecks: SavedDeck[]
): string {
  const supervisorEntry = generatedDeck.cards.find((entry) => {
    const card = catalog.find((c) => c.templateId === entry.cardId || c.id === entry.cardId);
    return card ? isSupervisorCard(card) : false;
  });
  const supervisorCard = supervisorEntry
    ? catalog.find((c) => c.templateId === supervisorEntry.cardId || c.id === supervisorEntry.cardId)
    : undefined;

  let baseTitle = 'Custom Shift';
  if (supervisorCard?.name) {
    const cleaned = supervisorCard.name
      .split(',')[0]
      .replace(/\bFRONT\b/gi, '')
      .trim();
    if (cleaned.length >= 2 && !isDisallowedGenericRandomName(cleaned)) {
      baseTitle = cleaned;
    }
  }

  const existingNames = new Set(existingDecks.map((d) => d.name.trim().toLowerCase()));
  const firstCandidate = `${baseTitle} Roster`;
  if (!existingNames.has(firstCandidate.toLowerCase())) {
    return firstCandidate;
  }

  let suffix = 2;
  while (existingNames.has(`${baseTitle} Roster #${suffix}`.toLowerCase())) {
    suffix += 1;
  }
  return `${baseTitle} Roster #${suffix}`;
}

export function isDeckDirty(
  currentDeck: { [cardId: string]: number },
  currentName: string,
  savedDeck: SavedDeck | undefined
): boolean {
  if (!savedDeck) {
    const totalCards = Object.values(currentDeck).reduce((sum, q) => sum + q, 0);
    return totalCards > 0 || currentName.trim().length > 0;
  }

  if (currentName.trim() !== savedDeck.name.trim()) {
    return true;
  }

  const currentEntries = Object.entries(currentDeck).filter(([, qty]) => qty > 0);
  const savedEntries = savedDeck.cards.filter((c) => c.quantity > 0);

  if (currentEntries.length !== savedEntries.length) {
    return true;
  }

  const savedMap = new Map<string, number>();
  for (const entry of savedEntries) {
    savedMap.set(entry.cardId, entry.quantity);
  }

  for (const [cardId, qty] of currentEntries) {
    if (savedMap.get(cardId) !== qty) {
      return true;
    }
  }

  return false;
}

export interface StoryDeckBuilderContext {
  campaignId: string;
  campaignTitle: string;
  lockAllUnownedCards?: boolean;
  unlockedCardIds: string[];
  unlockHints?: Record<string, { label: string }>;
  initialDeck: SavedDeck;
  onSaveStoryDeck: (deck: {
    name: string;
    cards: Array<{ cardId: string; quantity: number }>;
  }) => {
    success: boolean;
    isPersistent?: boolean;
    error?: string;
  };
}

export interface DeckBuilderScreenProps {
  bridge?: CardBridge;
  deckService?: SavedDeckService;
  progressService?: StoryProgressService;
  onLaunchMatch?: (deck: SavedDeck) => void;
  storyReturnLabel?: string;
  onReturnToStoryBriefing?: () => void;
  storyCampaignContext?: StoryDeckBuilderContext;
}

export const DeckBuilderScreen: React.FC<DeckBuilderScreenProps> = ({
  bridge = cardBridge,
  deckService = savedDeckService,
  progressService = storyProgressService,
  onLaunchMatch,
  storyReturnLabel,
  onReturnToStoryBriefing,
  storyCampaignContext,
}) => {
  // 1. Catalog & Controller State
  const [controller] = useState(() => new DeckBuilderController(bridge));
  const [catalog, setCatalog] = useState<GameViewCard[]>(() =>
    storyCampaignContext?.lockAllUnownedCards && typeof bridge.getStaticPlayableCatalogSync === 'function'
      ? bridge.getStaticPlayableCatalogSync()
      : controller.getInitialCards()
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [, setStoryProgressTick] = useState(0);

  useEffect(() => {
    return progressService.subscribe(() => {
      setStoryProgressTick((n) => n + 1);
    });
  }, [progressService]);

  useEffect(() => {
    return secretCardUnlockService.subscribe(() => {
      controller.load().then((res) => {
        if (storyCampaignContext?.lockAllUnownedCards && typeof bridge.getStaticPlayableCatalogSync === 'function') {
          setCatalog([
            ...bridge.getStaticPlayableCatalogSync(),
            ...bridge.getUnlockedSecretCards(),
          ]);
        } else {
          setCatalog(res.cards);
        }
      });
    });
  }, [controller, bridge, storyCampaignContext?.lockAllUnownedCards]);

  // 2. Saved Decks & Active Deck State
  const [savedDecks, setSavedDecks] = useState<SavedDeck[]>(() => deckService.getAllDecks());
  const [activeDeckId, setActiveDeckId] = useState<string>(() => {
    return deckService.getActiveDeckId() || (deckService.getAllDecks()[0]?.id ?? 'starter_deck_av_crew');
  });

  const isStoragePersistent = deckService.isPersistent();
  const [pendingSwitchDeckId, setPendingSwitchDeckId] = useState<string | null>(null);
  const [showSwitchWarning, setShowSwitchWarning] = useState<boolean>(false);
  const [showStarterResetModal, setShowStarterResetModal] = useState<boolean>(false);

  const globalAvailability = resolveGlobalCardAvailability({ progressService });
  const livePublishedIds =
    typeof (bridge as Partial<CardBridge>).getLivePublishedCardIdSet === 'function'
      ? (bridge as CardBridge).getLivePublishedCardIdSet()
      : cardBridge.getLivePublishedCardIdSet();
  const isStoryContext = Boolean(storyCampaignContext);
  const lockAllUnownedForStory = Boolean(storyCampaignContext?.lockAllUnownedCards);
  const storyUnlockedSet = new Set(storyCampaignContext?.unlockedCardIds ?? []);
  const isCardKeyLockedForDeck = (key: string): boolean => {
    if (!key) return false;
    if (isSecretCardId(key)) {
      return !secretCardUnlockService.isUnlocked(key);
    }
    if (livePublishedIds.has(key)) {
      return false;
    }
    if (!storyCampaignContext) {
      return !globalAvailability.isCardUnlocked(key);
    }
    if (lockAllUnownedForStory) {
      return !storyUnlockedSet.has(key);
    }
    const isImported = !BUILT_IN_CARD_IDS.has(key);
    if (isImported) return false;
    return !storyUnlockedSet.has(key);
  };
  const isCardLockedForStory = (card: GameViewCard): boolean => {
    const key = card.templateId || card.id;
    if (isSecretCardId(key)) {
      return !secretCardUnlockService.isUnlocked(key);
    }
    if (livePublishedIds.has(key)) {
      return false;
    }
    if (!storyCampaignContext) {
      return !globalAvailability.isCardUnlocked(key);
    }
    if (lockAllUnownedForStory) {
      return !storyUnlockedSet.has(key);
    }
    const isImported = !BUILT_IN_CARD_IDS.has(card.templateId) && !BUILT_IN_CARD_IDS.has(card.id);
    if (isImported) return false;
    return !storyUnlockedSet.has(key);
  };
  const getLockHintForCard = (cardKey: string): string => {
    if (storyCampaignContext) {
      return storyCampaignContext.unlockHints?.[cardKey]?.label || 'Unlock in Story Mode';
    }
    return globalAvailability.unlockHints[cardKey]?.label || 'Unlock in Story Mode';
  };

  const activeSavedDeck = storyCampaignContext
    ? storyCampaignContext.initialDeck
    : (savedDecks.find((d) => d.id === activeDeckId) || savedDecks[0]);
  const [deckName, setDeckName] = useState<string>(activeSavedDeck?.name ?? 'Shift Roster');

  // Active deck card counts: map of cardId -> quantity
  const [deck, setDeck] = useState<{ [cardId: string]: number }>(() => {
    const initialMap: { [cardId: string]: number } = {};
    if (activeSavedDeck?.cards) {
      for (const entry of activeSavedDeck.cards) {
        initialMap[entry.cardId] = entry.quantity;
      }
    }
    return initialMap;
  });

  // 3. Filters & UI State
  const [selectedDept, setSelectedDept] = useState<Department | 'ALL'>('ALL');
  const [selectedType, setSelectedType] = useState<CardType | 'ALL'>('ALL');
  const [selectedSource, setSelectedSource] = useState<CardSourceFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<CardSortOption>('DEFAULT');
  const [inspectedCardState, setInspectedCardState] = useState<{
    card: GameViewCard;
    isLocked: boolean;
    lockedHint?: string;
  } | null>(null);
  const setInspectedCard = (card: GameViewCard | null) => {
    if (!card) {
      setInspectedCardState(null);
      return;
    }
    const key = card.templateId || card.id;
    const locked = isCardLockedForStory(card);
    setInspectedCardState({
      card,
      isLocked: locked,
      lockedHint: locked ? getLockHintForCard(key) : undefined,
    });
  };
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if ((!showSwitchWarning && !showStarterResetModal) || inspectedCardState) return;
    if (typeof window === 'undefined') return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (showStarterResetModal) {
          setShowStarterResetModal(false);
        } else if (showSwitchWarning) {
          setShowSwitchWarning(false);
          setPendingSwitchDeckId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSwitchWarning, showStarterResetModal, inspectedCardState]);

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3000);
  };

  // 4. Catalog Loading & Lease Lifecycle
  useEffect(() => {
    let active = true;

    ensureExistingPlaceholderLoreMigrated()
      .then(() => controller.load())
      .then((res) => {
        if (!active) return;
        setCatalog(res.cards);
        setLoadError(res.error);
      });

    return () => {
      active = false;
      controller.dispose();
    };
  }, [controller]);

  // 5. Deck Switching & Persistence Actions
  const performDeckSwitch = (targetId: string) => {
    const target = savedDecks.find((d) => d.id === targetId);
    if (!target) return;
    setActiveDeckId(target.id);
    setDeckName(target.name);
    const newMap: { [cardId: string]: number } = {};
    for (const entry of target.cards) {
      newMap[entry.cardId] = entry.quantity;
    }
    setDeck(newMap);
    deckService.setActiveDeckId(target.id);
  };

  const performNewDeck = () => {
    const newId = `deck_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newName = `New Shift Roster #${savedDecks.length + 1}`;
    const newDeck = deckService.saveDeck({
      id: newId,
      name: newName,
      cards: [],
    });
    if (!newDeck.success) {
      showToast(`Failed to create roster: ${newDeck.error || 'Storage write failed.'}`);
      return;
    }
    const refreshed = deckService.getAllDecks();
    setSavedDecks(refreshed);
    setActiveDeckId(newDeck.id);
    setDeckName(newDeck.name);
    setDeck({});
    showToast(`Created new roster: "${newName}"`);
  };

  const performGenerateRandomDeck = () => {
    const generated = buildRandomLegalPlayerDeck(catalog);
    const newId = `deck_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const customName = generateUniqueCustomRosterName(generated, catalog, savedDecks);
    const nextMap: { [cardId: string]: number } = {};
    for (const entry of generated.cards) {
      if (entry.quantity > 0) {
        nextMap[entry.cardId] = entry.quantity;
      }
    }
    setActiveDeckId(newId);
    setDeckName(customName);
    setDeck(nextMap);
    showToast(`Generated "${customName}" (30 legal cards). Edit or rename it, then click Save.`);
  };

  const handleSelectDeck = (newDeckId: string) => {
    if (newDeckId === activeDeckId) return;
    if (newDeckId === RANDOM_ROSTER_OPTION_ID) {
      if (isDeckDirty(deck, deckName, activeSavedDeck)) {
        setPendingSwitchDeckId(RANDOM_ROSTER_OPTION_ID);
        setShowSwitchWarning(true);
        return;
      }
      performGenerateRandomDeck();
      return;
    }
    if (isDeckDirty(deck, deckName, activeSavedDeck)) {
      setPendingSwitchDeckId(newDeckId);
      setShowSwitchWarning(true);
      return;
    }
    performDeckSwitch(newDeckId);
  };

  const handleNewDeck = () => {
    if (isDeckDirty(deck, deckName, activeSavedDeck)) {
      setPendingSwitchDeckId('__NEW__');
      setShowSwitchWarning(true);
      return;
    }
    performNewDeck();
  };

  const handleConfirmDiscardSwitch = () => {
    setShowSwitchWarning(false);
    if (pendingSwitchDeckId === '__NEW__') {
      performNewDeck();
    } else if (pendingSwitchDeckId === RANDOM_ROSTER_OPTION_ID) {
      performGenerateRandomDeck();
    } else if (pendingSwitchDeckId) {
      performDeckSwitch(pendingSwitchDeckId);
    }
    setPendingSwitchDeckId(null);
  };

  const handleCancelSwitch = () => {
    setShowSwitchWarning(false);
    setPendingSwitchDeckId(null);
  };

  const handleSaveDeck = (): SaveDeckResult => {
    if (storyCampaignContext) {
      const entries = Object.entries(deck)
        .filter(([, q]) => q > 0)
        .map(([cardId, quantity]) => ({ cardId, quantity }));
      const lockedEntries = entries.filter((entry) => {
        if (isSecretCardId(entry.cardId)) {
          return !secretCardUnlockService.isUnlocked(entry.cardId);
        }
        const card = catalog.find((c) => c.templateId === entry.cardId || c.id === entry.cardId);
        if (card) return isCardLockedForStory(card);
        return lockAllUnownedForStory
          ? !storyUnlockedSet.has(entry.cardId)
          : BUILT_IN_CARD_IDS.has(entry.cardId) && !storyUnlockedSet.has(entry.cardId);
      });
      if (entries.length === 0 || !resolution.isComplete || resolution.errors.length > 0 || lockedEntries.length > 0) {
        const validationErrors = [
          ...(entries.length === 0 ? ['Story roster cannot be empty.'] : []),
          ...(lockedEntries.length > 0
            ? [`Locked campaign card(s): ${lockedEntries.map((e) => e.cardId).join(', ')}`]
            : []),
          ...resolution.errors,
        ];
        const msg = validationErrors[0] || 'Story roster must meet 30-card tournament rules.';
        showToast(`Cannot save Story roster: ${msg}`);
        return {
          id: storyCampaignContext.initialDeck.id,
          name: deckName,
          cards: entries,
          createdAt: storyCampaignContext.initialDeck.createdAt,
          updatedAt: new Date().toISOString(),
          success: false,
          isPersistent: true,
          error: msg,
          validationErrors,
        };
      }
      const storyRes = storyCampaignContext.onSaveStoryDeck({
        name: deckName,
        cards: entries,
      });
      if (!storyRes.success) {
        showToast(`Save failed: ${storyRes.error || 'Story progress write failed.'}`);
      } else {
        showToast(`Story roster "${deckName}" saved to Story progress!`);
      }
      return {
        id: storyCampaignContext.initialDeck.id,
        name: deckName,
        cards: entries,
        createdAt: storyCampaignContext.initialDeck.createdAt,
        updatedAt: new Date().toISOString(),
        success: storyRes.success,
        isPersistent: storyRes.isPersistent ?? true,
        error: storyRes.error,
      };
    }

    const trimmedName = deckName.trim();
    if (isDisallowedGenericRandomName(trimmedName)) {
      const msg = 'Please enter a custom roster name (not "Random Deck") before saving.';
      showToast(msg);
      return {
        id: activeDeckId,
        name: trimmedName,
        cards: Object.entries(deck)
          .filter(([, q]) => q > 0)
          .map(([cardId, quantity]) => ({ cardId, quantity })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        success: false,
        isPersistent: isStoragePersistent,
        error: msg,
      };
    }

    const lockedEntriesInDeck = Object.entries(deck)
      .filter(([cardId, q]) => q > 0 && isCardKeyLockedForDeck(cardId))
      .map(([cardId]) => cardId);
    if (lockedEntriesInDeck.length > 0) {
      const msg = `Remove ${lockedEntriesInDeck.length} locked card(s) or unlock them in Story Mode before saving.`;
      showToast(msg);
      return {
        id: activeDeckId,
        name: trimmedName,
        cards: Object.entries(deck)
          .filter(([, q]) => q > 0)
          .map(([cardId, quantity]) => ({ cardId, quantity })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        success: false,
        isPersistent: isStoragePersistent,
        error: msg,
        validationErrors: [msg],
      };
    }

    const saved = deckService.saveDeck({
      id: activeDeckId,
      name: trimmedName,
      cards: deck,
      catalog,
    });
    if (!saved.success) {
      showToast(`Save failed: ${saved.error || 'Storage write failed.'}`);
      return saved;
    }
    deckService.setActiveDeckId(saved.id);
    setSavedDecks(deckService.getAllDecks());
    setDeckName(saved.name);
    if (saved.isPersistent) {
      showToast(`Roster "${saved.name}" saved successfully!`);
    } else {
      showToast(`Roster "${saved.name}" saved to session memory (non-persistent).`);
    }
    return saved;
  };

  const applySavedDeckToDraft = (updated: SavedDeck) => {
    setSavedDecks(deckService.getAllDecks());
    setDeckName(updated.name);
    const nextMap: { [cardId: string]: number } = {};
    for (const entry of updated.cards) {
      nextMap[entry.cardId] = entry.quantity;
    }
    setDeck(nextMap);
  };

  const handleConfirmStarterReset = () => {
    const res = deckService.resetStarterDeckToCurrent(activeDeckId);
    if (!res.success) {
      showToast(`Starter reset failed: ${res.error || 'Storage write failed.'}`);
      setShowStarterResetModal(false);
      return;
    }
    applySavedDeckToDraft(res);
    setShowStarterResetModal(false);
    showToast('Reset "AV Shift Roster (Default)" to the current 30-card Official Set 1 starter deck.');
  };

  const handleDeleteDeck = () => {
    if (savedDecks.length <= 1) {
      showToast('Cannot delete the last remaining roster.');
      return;
    }
    const currentName = deckName;
    const success = deckService.deleteDeck(activeDeckId);
    if (success) {
      const refreshed = deckService.getAllDecks();
      setSavedDecks(refreshed);
      const nextDeck = refreshed[0];
      if (nextDeck) {
        setActiveDeckId(nextDeck.id);
        setDeckName(nextDeck.name);
        const newMap: { [cardId: string]: number } = {};
        for (const entry of nextDeck.cards) {
          newMap[entry.cardId] = entry.quantity;
        }
        setDeck(newMap);
      }
      showToast(`Deleted roster "${currentName}".`);
    } else {
      showToast('Failed to delete roster from storage.');
    }
  };

  // 7. Total Card Calculations & Resolution
  const totalDeckCards = Object.values(deck).reduce((sum, count) => sum + count, 0);

  // Construct current deck object for resolution
  const currentSavedDeck: SavedDeck = {
    id: activeDeckId,
    name: deckName,
    cards: Object.entries(deck).map(([cardId, quantity]) => ({ cardId, quantity })),
    createdAt: activeSavedDeck?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const lockedDeckCardIds = Object.entries(deck)
    .filter(([cardId, count]) => count > 0 && isCardKeyLockedForDeck(cardId))
    .map(([cardId]) => cardId);
  const hasLockedDeckCards = lockedDeckCardIds.length > 0;
  const resolution = deckService.resolveDeck(currentSavedDeck, catalog);

  const handleDeployToBattlefield = (): ExecuteDeployResult => {
    if (hasLockedDeckCards) {
      const msg = `Cannot deploy: ${lockedDeckCardIds.length} card(s) in this roster are locked until unlocked in Story Mode.`;
      showToast(msg);
      return {
        deployed: false,
        reason: 'SAVE_FAILED',
      };
    }
    return executeDeckDeployment({
      resolution,
      totalDeckCards,
      saveDeck: handleSaveDeck,
      onLaunchMatch,
      showToast,
    });
  };

  // 8. Card Addition Logic (Enforcing 30 Cards, Source 2-Copy Limit, 1 Supervisor, Option A)
  const addCardToDeck = (card: GameViewCard) => {
    if (isCardLockedForStory(card)) {
      const hint = getLockHintForCard(card.templateId || card.id);
      showToast(
        hint
          ? `"${card.name}" is locked (Unlock: ${hint}).`
          : `"${card.name}" is not yet unlocked in Story Mode.`
      );
      return;
    }
    const cardKey = card.templateId || card.id;
    const currentCount = deck[cardKey] || 0;
    const isSupervisor = isSupervisorCard(card);
    const maxCopies = isSupervisor ? 1 : 2;
    const sourceId = getCardCopyIdentity(card);

    const sourceCountInDeck = Object.entries(deck).reduce((sum, [id, count]) => {
      if (count <= 0) return sum;
      const c = catalog.find((crd) => crd.templateId === id || crd.id === id);
      if (c && getCardCopyIdentity(c) === sourceId) {
        return sum + count;
      }
      return sum;
    }, 0);

    // Rule 1: 30-Card Tournament Cap
    if (totalDeckCards >= 30) {
      showToast('Deck has reached the 30-card tournament limit!');
      return;
    }

    // Rule 2: Max 1 Supervisor per deck & Option A cross-check
    if (isSupervisor) {
      if (currentCount >= 1) {
        showToast(`Maximum 1 copy allowed for Supervisor card "${card.name}"!`);
        return;
      }
      // Check if deck already contains a different supervisor
      const hasOtherSupervisor = Object.entries(deck).some(([id, count]) => {
        if (count <= 0 || id === cardKey) return false;
        const c = catalog.find((crd) => crd.templateId === id || crd.id === id);
        return isSupervisorCard(c);
      });

      if (hasOtherSupervisor) {
        showToast('Deck already contains a Supervisor card! Maximum 1 Supervisor allowed per deck.');
        return;
      }

      const conflictsWorkStudy = Object.entries(deck).some(([id, count]) => {
        if (count <= 0) return false;
        const c = catalog.find((crd) => crd.templateId === id || crd.id === id);
        return violatesOptionASourceRule(card, c);
      });
      if (conflictsWorkStudy) {
        showToast(`Cannot pair Supervisor "${card.name}" with a Work Study variation of the same source card.`);
        return;
      }
    } else {
      const activeSupervisor = Object.entries(deck)
        .filter(([, count]) => count > 0)
        .map(([id]) => catalog.find((crd) => crd.templateId === id || crd.id === id))
        .find((c) => isSupervisorCard(c));

      if (activeSupervisor && violatesOptionASourceRule(activeSupervisor, card)) {
        showToast(`Cannot add Work Study variation of "${card.name}" while its Supervisor variation leads your deck.`);
        return;
      }
    }

    // Rule 3: Max 2 copies for standard cards & combined source variations
    if (currentCount >= maxCopies || sourceCountInDeck >= 2) {
      showToast(`Maximum ${maxCopies} combined copies allowed for ${card.name}!`);
      return;
    }

    setDeck({
      ...deck,
      [cardKey]: currentCount + 1,
    });
  };

  // 9. Card Removal Logic
  const removeCardFromDeck = (cardKey: string) => {
    const currentCount = deck[cardKey] || 0;
    if (currentCount <= 1) {
      const updated = { ...deck };
      delete updated[cardKey];
      setDeck(updated);
    } else {
      setDeck({
        ...deck,
        [cardKey]: currentCount - 1,
      });
    }
  };

  // 10. Filtered & Sorted Catalog
  const filteredCatalog = sortGameViewCards(
    filterDeckCatalog(catalog, {
      dept: selectedDept,
      cardType: selectedType,
      source: selectedSource,
      searchQuery,
    }),
    sortBy
  );

  const importedCatalogCount = catalog.filter(
    (c) =>
      !BUILT_IN_CARD_IDS.has(c.templateId) &&
      !BUILT_IN_CARD_IDS.has(c.id) &&
      !isSecretCardId(c.templateId) &&
      !isSecretCardId(c.id)
  ).length;

  // 11. Shift Cost Curve & Card Type Breakdown
  const deckStats = computeDeckCurveStats(deck, catalog);
  const { costCurve, maxCurveValue } = deckStats;

  const sourceOptions: ReadonlyArray<{ value: CardSourceFilter; label: string }> = [
    { value: 'ALL', label: 'ALL SOURCES' },
    { value: 'OFFICIAL', label: 'OFFICIAL' },
    { value: 'IMPORTED', label: 'IMPORTED' },
  ];

  const deptOptions: ReadonlyArray<{ value: Department | 'ALL'; label: string }> = (
    ['ALL', 'TECH', 'ADMIN', 'FACILITIES', 'BOOKING', 'CHAOS'] as const
  ).map((dept) => ({
    value: dept,
    label: dept === 'ALL' ? 'ALL DEPTS' : getDepartmentDisplayName(dept),
  }));

  const typeOptions: ReadonlyArray<{ value: CardType | 'ALL'; label: string }> = (
    ['ALL', 'CHARACTER', 'INCIDENT', 'EQUIPMENT', 'POLICY'] as const
  ).map((ctype) => ({
    value: ctype,
    label: ctype === 'ALL' ? 'ALL TYPES' : getCardTypeDisplayName(ctype),
  }));

  const isUnsavedDraft = !savedDecks.some((d) => d.id === activeDeckId);
  const savedDeckSelectOptions = [
    {
      value: RANDOM_ROSTER_OPTION_ID,
      label: '★ Generate Random Legal Deck (30 cards)',
    },
    ...(isUnsavedDraft
      ? [
          {
            value: activeDeckId,
            label: `${deckName.trim() || 'Custom Shift Roster'} (Unsaved Draft · ${totalDeckCards} cards)`,
          },
        ]
      : []),
    ...savedDecks.map((d) => {
      const count = d.cards.reduce((s, c) => s + c.quantity, 0);
      return {
        value: d.id,
        label: `${d.name} (${count} cards)`,
      };
    }),
  ];

  const rosterStatusVariant = resolution.isComplete
    ? 'success'
    : resolution.missingEntries.length > 0 ||
        (totalDeckCards === 30 && (resolution.supervisorCount > 1 || resolution.errors.length > 0)) ||
        totalDeckCards > 30
      ? 'error'
      : 'warning';

  const rosterStatusLabel = resolution.isComplete
    ? 'Valid Roster'
    : resolution.missingEntries.length > 0
      ? `${resolution.missingEntries.length} Missing`
      : totalDeckCards > 30
        ? `Remove ${totalDeckCards - 30}`
        : totalDeckCards === 30 && resolution.supervisorCount > 1
          ? 'Max 1 Supervisor'
          : totalDeckCards === 30
            ? 'Rule Violation'
            : `Needs ${30 - totalDeckCards} More`;

  return (
    <ArenaPageShell
      eyebrow="Grand Booking Arena · Deck Builder"
      title="Shift Roster Builder"
      subtitle="Assemble a 30-card operational roster, balance your Shift Length Curve, and deploy to the battlefield."
      maxWidth="2xl"
      density="compact"
      className="relative min-h-full pb-24"
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          {onReturnToStoryBriefing && (
            <button
              type="button"
              data-testid="deckbuilder-return-story-btn"
              onClick={onReturnToStoryBriefing}
              className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 text-xs font-black tracking-wide transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <span>{storyReturnLabel || 'Return to Story Briefing'}</span>
            </button>
          )}
          <ArenaStatusBadge status={rosterStatusVariant} showDot>
            {totalDeckCards} / 30 Cards · {rosterStatusLabel}
          </ArenaStatusBadge>
          <ArenaStatusBadge
            status={isStoragePersistent ? 'neutral' : 'warning'}
            title={isStoragePersistent ? 'Saved to localStorage' : 'Saved to temporary session memory'}
          >
            {isStoragePersistent ? 'Persistent' : 'Session Memory'}
          </ArenaStatusBadge>
        </div>
      }
    >
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md pointer-events-none flex justify-center">
          <ArenaToast
            variant="warning"
            title={toastMessage}
            onDismiss={() => setToastMessage(null)}
            className="pointer-events-auto"
          />
        </div>
      )}

      {/* Unsaved Changes Confirmation Modal (Preserved Untouched per DS-2D Scope) */}
      {showSwitchWarning && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Unsaved Roster Modifications"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCancelSwitch();
            }
          }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">Unsaved Roster Modifications</h3>
                <p className="text-xs text-slate-400 mt-1">
                  You have unsaved changes in "{deckName}". Switching rosters will discard these edits.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={handleCancelSwitch}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscardSwitch}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors shadow cursor-pointer"
              >
                Discard & Switch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Starter Deck Reset Confirmation Modal */}
      {showStarterResetModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reset Default Starter Roster"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowStarterResetModal(false);
            }
          }}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">Reset Default Starter Roster?</h3>
                <p className="text-xs text-slate-300 mt-1">
                  This replaces only "{deckName}" with the current 30-card Official Set 1 starter configuration. All other saved decks will remain untouched.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowStarterResetModal(false)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStarterReset}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors shadow cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* LEFT PANE: Card Catalog Browser */}
        <ArenaPanel
          variant="iron"
          padding="md"
          className="flex-1 w-full flex flex-col min-h-[560px] min-w-0"
        >
          {/* Error Notice */}
          {loadError && (
            <div
              role="alert"
              className="mb-3 p-2.5 rounded-lg border text-xs flex items-center gap-2"
              style={{
                backgroundColor: 'rgba(122, 87, 31, 0.2)',
                borderColor: 'var(--bw-border-brass-strong)',
                color: 'var(--bw-brass-bright)',
              }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          )}

          {/* Search & Filters */}
          <div
            className="space-y-3 pb-4 border-b"
            style={{ borderColor: 'var(--bw-divider-subtle)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  className="bw-font-display text-base sm:text-lg font-bold uppercase tracking-[0.06em] flex items-center gap-2"
                  style={{ color: 'var(--bw-text-primary)' }}
                >
                  <Layers
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--bw-brass-bright)' }}
                    aria-hidden="true"
                  />
                  <span>Booking Centre Card Catalog</span>
                </h2>
                <p
                  className="text-xs mt-0.5 leading-relaxed"
                  style={{ color: 'var(--bw-text-secondary)' }}
                >
                  Click a card to add it to your operational roster. Use the inspect icon to view lore and abilities.
                </p>
              </div>

              {/* Search & Sort Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                <ArenaSelect
                  size="sm"
                  aria-label="Sort deck catalog"
                  data-testid="deckbuilder-sort-select"
                  value={sortBy}
                  onChange={(val) => setSortBy(val as CardSortOption)}
                  options={CARD_SORT_OPTIONS}
                  containerClassName="w-full sm:w-48"
                />
                <div className="w-full sm:w-56">
                  <ArenaInput
                    type="text"
                    size="sm"
                    aria-label="Search deck catalog"
                    placeholder="Search cards, keywords..."
                    value={searchQuery}
                    onChange={(val) => setSearchQuery(val)}
                    leadingContent={<Search className="w-3.5 h-3.5" aria-hidden="true" />}
                    trailingContent={
                      searchQuery.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear catalog search"
                          className="p-0.5 rounded transition-colors duration-150 motion-reduce:transition-none hover:text-[var(--bw-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              </div>
            </div>

            {/* Filter Groups */}
            <div className="flex flex-wrap items-start gap-2.5">
              {(importedCatalogCount > 0 || selectedSource !== 'ALL') && (
                <ArenaFilterGroup
                  ariaLabel="Filter catalog by card source"
                  value={selectedSource}
                  onChange={setSelectedSource}
                  options={sourceOptions}
                />
              )}

              <ArenaFilterGroup
                ariaLabel="Filter catalog by department"
                value={selectedDept}
                onChange={setSelectedDept}
                options={deptOptions}
              />

              <ArenaFilterGroup
                ariaLabel="Filter catalog by card type"
                value={selectedType}
                onChange={setSelectedType}
                options={typeOptions}
              />
            </div>
          </div>

          {/* Card Grid */}
          <div className="flex-1 overflow-y-auto mt-4 pr-1 min-h-[400px]">
            {filteredCatalog.length === 0 ? (
              <div
                className="text-center py-16 text-xs space-y-3"
                style={{ color: 'var(--bw-text-muted)' }}
              >
                <div className="italic">No cards match your filter criteria.</div>
                {(selectedDept !== 'ALL' || selectedType !== 'ALL' || selectedSource !== 'ALL' || searchQuery.trim() !== '' || sortBy !== 'DEFAULT') && (
                  <div className="flex justify-center">
                    <ArenaButton
                      variant="utility"
                      size="sm"
                      data-testid="deckbuilder-reset-filters-btn"
                      onClick={() => {
                        setSelectedDept('ALL');
                        setSelectedType('ALL');
                        setSelectedSource('ALL');
                        setSearchQuery('');
                        setSortBy('DEFAULT');
                      }}
                    >
                      Reset Filters
                    </ArenaButton>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-3 gap-y-4">
                {filteredCatalog.map((card) => {
                  const cardKey = card.templateId || card.id;
                  const countInDeck = deck[cardKey] || 0;
                  const sourceId = getCardCopyIdentity(card);
                  const sourceCountInDeck = Object.entries(deck).reduce((sum, [id, count]) => {
                    if (count <= 0) return sum;
                    const c = catalog.find((crd) => crd.templateId === id || crd.id === id);
                    return c && getCardCopyIdentity(c) === sourceId ? sum + count : sum;
                  }, 0);
                  const isSupervisor = isSupervisorCard(card);
                  const maxCopies = isSupervisor ? 1 : 2;
                  const isMaxed = countInDeck >= maxCopies || sourceCountInDeck >= 2;
                  const isImported =
                    !BUILT_IN_CARD_IDS.has(card.templateId) &&
                    !BUILT_IN_CARD_IDS.has(card.id) &&
                    !isSecretCardId(card.templateId) &&
                    !isSecretCardId(card.id);
                  const isStoryLocked = isCardLockedForStory(card);
                  const unlockHint = isStoryLocked ? getLockHintForCard(cardKey) : undefined;

                  return (
                    <div
                      key={card.id}
                      className="flex flex-col items-center transition-transform duration-150 motion-reduce:transition-none hover:-translate-y-1"
                    >
                      <div
                        className={`relative rounded-xl transition-shadow duration-150 ${
                          isStoryLocked
                            ? 'opacity-65 saturate-[0.3] brightness-[0.65]'
                            : countInDeck > 0
                              ? 'ring-2 ring-amber-400/60 shadow-[0_0_16px_rgba(245,158,11,0.18)]'
                              : ''
                        }`}
                        data-card-locked={isStoryLocked ? 'true' : 'false'}
                        data-testid={isStoryLocked ? `story-locked-card-${cardKey}` : undefined}
                      >
                        <CardView
                          card={card}
                          size="compact"
                          onClick={() => addCardToDeck(card)}
                          onInspect={() => setInspectedCard(card)}
                        />

                        {isStoryLocked && (
                          <div
                            title={unlockHint}
                            className="absolute inset-0 bg-slate-950/75 rounded-xl pointer-events-none flex flex-col items-center justify-center p-2 text-center gap-1"
                          >
                            <Lock className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                            <ArenaStatusBadge status="warning">LOCKED</ArenaStatusBadge>
                            <span className="text-[9px] text-amber-200/90 leading-tight line-clamp-2">
                              {unlockHint}
                            </span>
                          </div>
                        )}

                        {!isStoryLocked && isMaxed && (
                          <div className="pointer-events-none absolute top-1.5 left-1.5 z-10">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border border-amber-100/80 text-[9px] font-black uppercase tracking-wider shadow-md">
                              MAX {maxCopies}/{maxCopies}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Below-card status strip (keeps top card corners unobstructed) */}
                      <div className="mt-1.5 flex items-center justify-center gap-1.5 min-h-[20px]">
                        {isImported && (
                          <ArenaStatusBadge status="success" className="px-1.5 py-0 text-[9px]">
                            Physical
                          </ArenaStatusBadge>
                        )}
                        {countInDeck > 0 ? (
                          <ArenaStatusBadge
                            status={isMaxed ? 'active' : 'warning'}
                            className="bw-font-mono px-1.5 py-0 text-[10px]"
                          >
                            {countInDeck} / {maxCopies}
                          </ArenaStatusBadge>
                        ) : (
                          <span
                            className="bw-font-mono text-[10px]"
                            style={{ color: 'var(--bw-text-muted)' }}
                          >
                            0 / {maxCopies}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ArenaPanel>

        {/* RIGHT PANE: Current Deck Roster & Analytics (Sticky on desktop without nested outer scroll) */}
        <ArenaPanel
          variant="elevated"
          padding="md"
          data-testid="deckbuilder-saved-roster-panel"
          bodyClassName="flex flex-col flex-1 min-h-0 justify-between overflow-hidden"
          className="w-full lg:w-96 flex flex-col justify-between shrink-0 lg:sticky lg:top-3 lg:self-start lg:h-[calc(100vh-4.75rem)] lg:min-h-[480px] lg:overflow-hidden"
        >
          <div className="flex flex-col flex-1 min-h-0">
            {/* Deck Selector & Management Bar */}
            <div
              className="space-y-2 pb-2.5 border-b shrink-0"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              {/* Storage Mode Notice */}
              {!isStoragePersistent && (
                <div
                  className="p-2 rounded-lg border text-[11px] flex items-center gap-1.5"
                  style={{
                    backgroundColor: 'rgba(122, 87, 31, 0.2)',
                    borderColor: 'var(--bw-border-brass)',
                    color: 'var(--bw-brass-bright)',
                  }}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Temporary Session Mode:</strong> Changes are stored in memory and will not survive a page refresh or browser restart.
                  </span>
                </div>
              )}

              {isStoryContext ? (
                <div
                  data-testid="story-deck-builder-banner"
                  className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-950/25 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      Story Campaign Roster
                    </span>
                    <ArenaStatusBadge status="active" className="text-[9px] px-1.5 py-0">
                      Story Progress Only
                    </ArenaStatusBadge>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    {lockAllUnownedForStory
                      ? 'Only cards unlocked in this Story campaign (starting roster + encounter rewards) are eligible. Global saved rosters remain untouched.'
                      : 'All imported cards + unlocked Official Set 1 cards are eligible. Global saved rosters remain untouched.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[10px] font-bold uppercase tracking-[0.1em]"
                      style={{ color: 'var(--bw-text-muted)' }}
                    >
                      Saved Rosters
                    </span>
                    <ArenaStatusBadge
                      status={isStoragePersistent ? 'neutral' : 'warning'}
                      className="text-[9px] px-1.5 py-0"
                      title={isStoragePersistent ? 'Saved to localStorage' : 'Saved to temporary session memory'}
                    >
                      {isStoragePersistent ? 'Persistent' : 'Session Memory'}
                    </ArenaStatusBadge>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <ArenaSelect
                        size="sm"
                        aria-label="Select saved roster"
                        value={activeDeckId}
                        onChange={(nextId) => handleSelectDeck(nextId)}
                        options={savedDeckSelectOptions}
                      />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <ArenaButton
                        variant="utility"
                        size="sm"
                        onClick={handleNewDeck}
                        title="Create new deck"
                        aria-label="Create new deck"
                        className="px-2"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </ArenaButton>
                      <ArenaButton
                        variant="destructive"
                        size="sm"
                        onClick={handleDeleteDeck}
                        disabled={savedDecks.length <= 1}
                    title="Delete current deck"
                    aria-label="Delete current deck"
                    className="px-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </ArenaButton>
                </div>
              </div>
                </>
              )}

              {/* Editable Deck Name Input */}
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <ArenaInput
                    type="text"
                    size="sm"
                    aria-label="Roster name"
                    value={deckName}
                    onChange={(nextName) => setDeckName(nextName)}
                    placeholder="Roster name..."
                  />
                </div>
                <ArenaButton
                  variant="primary"
                  size="sm"
                  onClick={handleSaveDeck}
                  title="Save changes to current deck"
                  leftIcon={<Save className="w-3 h-3" aria-hidden="true" />}
                  className="shrink-0"
                >
                  Save
                </ArenaButton>
              </div>
            </div>

            {/* Shift Roster Header & Status Indicator */}
            <div
              className="flex items-center justify-between py-2 border-b shrink-0"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="bw-font-mono text-xs font-bold"
                  style={{
                    color:
                      totalDeckCards === 30
                        ? 'var(--bw-emerald-bright)'
                        : 'var(--bw-brass-bright)',
                  }}
                >
                  {totalDeckCards} / 30 Cards
                </span>
                <ArenaStatusBadge
                  status={rosterStatusVariant}
                  icon={
                    resolution.isComplete ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : resolution.missingEntries.length > 0 ? (
                      <AlertCircle className="w-3 h-3" />
                    ) : undefined
                  }
                >
                  {rosterStatusLabel}
                </ArenaStatusBadge>
              </div>

              <ArenaButton
                variant="utility"
                size="sm"
                onClick={() => setDeck({})}
                title="Clear all cards from roster"
                aria-label="Clear all cards from roster"
                className="px-2"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </ArenaButton>
            </div>

            {/* Missing Cards Warning Banner */}
            {resolution.missingEntries.length > 0 && (
              <div
                role="alert"
                className="my-2.5 p-2.5 rounded-lg border text-[11px] space-y-2"
                style={{
                  backgroundColor: 'var(--bw-crimson-deep)',
                  borderColor: 'var(--bw-border-crimson)',
                  color: 'var(--bw-crimson-bright)',
                }}
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {resolution.missingEntries.length} physical card reference(s) missing from archive. Repair before match deployment.
                  </span>
                </div>
                {activeDeckId === STARTER_DECK_ID && (
                  <div>
                    <ArenaButton
                      variant="utility"
                      size="sm"
                      onClick={() => setShowStarterResetModal(true)}
                    >
                      Reset to Current Starter
                    </ArenaButton>
                  </div>
                )}
              </div>
            )}

            {/* Shift Length Curve Histogram */}
            <div
              className="my-2 p-2.5 rounded-lg border shrink-0"
              style={{
                backgroundColor: 'var(--bw-surface-obsidian)',
                borderColor: 'var(--bw-border-iron)',
              }}
            >
              <div
                className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.08em] mb-1.5"
                style={{ color: 'var(--bw-text-muted)' }}
              >
                <span className="flex items-center gap-1.5">
                  <BarChart2
                    className="w-3.5 h-3.5"
                    style={{ color: 'var(--bw-brass-bright)' }}
                    aria-hidden="true"
                  />
                  <span>Shift Length Curve</span>
                </span>
                <span className="bw-font-mono" style={{ color: 'var(--bw-text-secondary)' }}>
                  Avg: {deckStats.averageShift}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2 pt-0.5">
                {Object.entries(costCurve).map(([cost, count]) => {
                  const heightPercent = Math.max(10, (count / maxCurveValue) * 100);
                  return (
                    <div key={cost} className="flex-1 flex flex-col items-center gap-0.5">
                      <span
                        className="bw-font-mono text-[10px] font-bold"
                        style={{ color: 'var(--bw-text-primary)' }}
                      >
                        {count}
                      </span>
                      <div
                        className="w-full rounded-t overflow-hidden h-8 flex items-end"
                        style={{ backgroundColor: 'var(--bw-surface-iron-900)' }}
                      >
                        <div
                          className="w-full rounded-t transition-[height] duration-200 motion-reduce:transition-none"
                          style={{
                            height: `${heightPercent}%`,
                            backgroundImage:
                              'linear-gradient(180deg, var(--bw-brass-bright) 0%, var(--bw-brass-mid) 100%)',
                          }}
                        />
                      </div>
                      <span
                        className="bw-font-mono text-[10px]"
                        style={{ color: 'var(--bw-text-muted)' }}
                      >
                        {cost === '1' ? '≤1' : cost}
                      </span>
                    </div>
                  );
                })}
              </div>
              {/* Compact Roster Type Mix Strip */}
              <div
                data-testid="deckbuilder-type-breakdown"
                className="mt-2 pt-1.5 border-t flex flex-wrap items-center justify-between gap-1.5 text-[10px] bw-font-mono"
                style={{ borderColor: 'var(--bw-divider-subtle)', color: 'var(--bw-text-secondary)' }}
              >
                <span>Char {deckStats.typeCounts.CHARACTER}</span>
                <span>Equip {deckStats.typeCounts.EQUIPMENT}</span>
                <span>Inc {deckStats.typeCounts.INCIDENT}</span>
                <span>Pol {deckStats.typeCounts.POLICY}</span>
                <span
                  style={{
                    color:
                      deckStats.supervisorCount === 1
                        ? 'var(--bw-emerald-bright)'
                        : deckStats.supervisorCount > 1
                          ? 'var(--bw-crimson-bright)'
                          : 'var(--bw-brass-bright)',
                  }}
                >
                  Sup {deckStats.supervisorCount}/1
                </span>
              </div>
            </div>

            {/* Active Deck Card List */}
            {hasLockedDeckCards && (
              <div
                role="alert"
                data-testid="deckbuilder-locked-cards-warning"
                className="p-2.5 rounded-lg border border-amber-500/45 bg-amber-950/30 text-[11px] text-amber-200 leading-snug flex items-start gap-2"
              >
                <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {lockedDeckCardIds.length} card(s) in this saved roster are still locked in Story Mode. Saved entries are preserved untouched, but locked cards must be unlocked or swapped before saving/deploying.
                </span>
              </div>
            )}
            <div
              data-testid="deckbuilder-active-roster-list"
              className="max-h-72 lg:max-h-none lg:flex-1 min-h-[140px] overflow-y-auto overscroll-contain space-y-1.5 pr-1"
            >
              {Object.keys(deck).length === 0 ? (
                <div
                  className="text-center py-8 text-xs italic"
                  style={{ color: 'var(--bw-text-muted)' }}
                >
                  Your roster is empty. Click cards in the catalog to add them!
                </div>
              ) : (
                Object.entries(deck).map(([cardKey, count]) => {
                  const card = catalog.find((c) => c.templateId === cardKey || c.id === cardKey);

                  // Handle missing card references
                  if (!card) {
                    return (
                      <div
                        key={cardKey}
                        className="flex items-center justify-between p-2 rounded-lg border"
                        style={{
                          backgroundColor: 'var(--bw-crimson-deep)',
                          borderColor: 'var(--bw-border-crimson)',
                        }}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <AlertCircle
                            className="w-4 h-4 shrink-0"
                            style={{ color: 'var(--bw-crimson-bright)' }}
                            aria-hidden="true"
                          />
                          <div className="truncate">
                            <div
                              className="text-xs font-bold truncate"
                              style={{ color: 'var(--bw-text-primary)' }}
                            >
                              Missing Archive Asset
                            </div>
                            <span
                              className="bw-font-mono text-[9px]"
                              style={{ color: 'var(--bw-crimson-bright)' }}
                            >
                              {cardKey}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 ml-2">
                          <span
                            className="bw-font-mono text-xs font-black px-1"
                            style={{ color: 'var(--bw-crimson-bright)' }}
                          >
                            {count}x
                          </span>
                          <button
                            type="button"
                            onClick={() => removeCardFromDeck(cardKey)}
                            style={{
                              backgroundColor: 'rgba(185, 28, 28, 0.35)',
                              color: 'var(--bw-text-primary)',
                            }}
                            className="p-1 rounded transition-colors duration-150 motion-reduce:transition-none hover:bg-rose-800/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring-danger)] cursor-pointer"
                            title="Remove missing card from roster"
                            aria-label={`Remove missing card ${cardKey} from roster`}
                          >
                            <Minus className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  const deptColor = getDepartmentColor(card.department);
                  const thumbUrl = resolveCardArtwork(card.templateId || card.id, card.imageUrl);
                  const isEntryLocked = isCardKeyLockedForDeck(cardKey);

                  return (
                    <div
                      key={cardKey}
                      style={{
                        backgroundColor: 'var(--bw-surface-obsidian)',
                        borderColor: isEntryLocked ? 'var(--bw-border-crimson)' : 'var(--bw-border-iron)',
                      }}
                      className="flex items-center justify-between p-1.5 rounded-lg border transition-colors duration-150 motion-reduce:transition-none hover:border-[var(--bw-border-brass)]"
                    >
                      <button
                        type="button"
                        className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] rounded"
                        onClick={() => setInspectedCard(card)}
                        title={`Inspect ${card.name}`}
                      >
                        {/* Dedicated Legible Shift Cost Badge */}
                        <div
                          data-testid="deck-roster-card-cost"
                          className="bw-font-mono w-6 h-6 rounded-md font-black text-xs flex items-center justify-center shrink-0 shadow-sm border border-amber-300/40"
                          style={{
                            backgroundColor: 'var(--bw-brass-mid)',
                            color: 'var(--bw-text-on-gold)',
                          }}
                          title={`Shift Cost: ${card.shiftCost}`}
                        >
                          {card.shiftCost}
                        </div>
                        {/* Clean Unobstructed Card Artwork Thumbnail */}
                        <div
                          data-testid="deck-roster-card-thumb"
                          className="w-9 h-12 rounded-md overflow-hidden border border-amber-500/40 bg-slate-900 shrink-0 flex items-center justify-center shadow-sm"
                        >
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={card.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="bw-font-display text-[10px] font-black text-amber-300/80 uppercase">
                              {card.name.slice(0, 2)}
                            </span>
                          )}
                        </div>
                        <div className="truncate">
                          <div
                            className="text-xs font-bold truncate"
                            style={{ color: 'var(--bw-text-primary)' }}
                          >
                            {isEntryLocked ? 'Locked Story Card' : card.name}
                          </div>
                          <div className="flex items-center gap-1 mt-0.5">
                            <span
                              className={`text-[8px] uppercase font-semibold px-1 rounded border inline-block ${deptColor}`}
                            >
                              {getDepartmentDisplayName(card.department)}
                            </span>
                            {isEntryLocked && (
                              <span
                                data-testid={`deck-roster-locked-badge-${cardKey}`}
                                className="text-[8px] uppercase font-black px-1 rounded border border-amber-500/45 bg-amber-950/50 text-amber-300"
                              >
                                LOCKED
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      {/* Quantity Adjustment Buttons */}
                      <div className="flex items-center gap-1.5 ml-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => removeCardFromDeck(cardKey)}
                          aria-label={`Remove one copy of ${card.name}`}
                          style={{
                            backgroundColor: 'var(--bw-surface-iron-800)',
                            color: 'var(--bw-text-secondary)',
                          }}
                          className="p-1 rounded transition-colors duration-150 motion-reduce:transition-none hover:text-[var(--bw-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <span
                          className="bw-font-mono text-xs font-black w-4 text-center"
                          style={{ color: 'var(--bw-brass-bright)' }}
                        >
                          {count}
                        </span>
                        <button
                          type="button"
                          onClick={() => addCardToDeck(card)}
                          aria-label={`Add one copy of ${card.name}`}
                          style={{
                            backgroundColor: 'var(--bw-surface-iron-800)',
                            color: 'var(--bw-text-secondary)',
                          }}
                          className="p-1 rounded transition-colors duration-150 motion-reduce:transition-none hover:text-[var(--bw-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Save & Validation Footer */}
          <div
            className="mt-2.5 pt-2.5 border-t space-y-2 shrink-0"
            style={{ borderColor: 'var(--bw-divider-subtle)' }}
          >
            <ArenaButton
              variant="secondary"
              size="md"
              fullWidth
              onClick={handleSaveDeck}
              leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
            >
              SAVE ROSTER CONFIGURATION
            </ArenaButton>
            {isStoryContext || onReturnToStoryBriefing ? (
              <ArenaButton
                variant="primary"
                size="md"
                fullWidth
                data-testid="deckbuilder-save-return-story-btn"
                onClick={() => {
                  const res = handleSaveDeck();
                  if (res.success && onReturnToStoryBriefing) {
                    onReturnToStoryBriefing();
                  }
                }}
                disabled={!resolution.isComplete || hasLockedDeckCards}
                leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
              >
                {isStoryContext ? 'SAVE & RETURN TO BRIEFING' : 'SAVE & RETURN TO STORY'}
              </ArenaButton>
            ) : (
              <ArenaButton
                variant="primary"
                size="md"
                fullWidth
                onClick={handleDeployToBattlefield}
                disabled={!resolution.isComplete || hasLockedDeckCards}
                leftIcon={<Swords className="w-4 h-4" aria-hidden="true" />}
              >
                DEPLOY ROSTER TO BATTLEFIELD
              </ArenaButton>
            )}
          </div>
        </ArenaPanel>
      </div>

      {/* Card Inspector Modal */}
      <CardInspectorModal
        card={inspectedCardState?.card ?? null}
        isLocked={inspectedCardState?.isLocked}
        lockedHint={inspectedCardState?.lockedHint}
        onClose={() => setInspectedCard(null)}
        onUpdateCard={(updatedCard) => {
          setCatalog((prev) =>
            prev.map((c) =>
              c.id === updatedCard.id || c.templateId === updatedCard.templateId ? updatedCard : c
            )
          );
          setInspectedCardState((prev) => (prev ? { ...prev, card: updatedCard } : null));
        }}
      />
    </ArenaPageShell>
  );
};
