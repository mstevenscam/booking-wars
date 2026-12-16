/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Commercial-Grade CCG Opening Menu & Mission Launch Control
 *
 * Features:
 * - Sandstone CCG chassis aesthetic with golden volumetric lighting and warm brass accents.
 * - 3D embossed logo and official CCG heraldry.
 * - Live Match Status & "Resume Shift" portal when a match is in progress.
 * - Compact Interactive New Match Modal supporting:
 *   1. Roster Selection (Card Deck Selection) dropdown + Build a New Deck action.
 *   2. AI Difficulty Tier dropdown (Level — Name — concise description).
 *   3. Battlefield Arena miniature picture-icon selector with playful descriptions.
 * - Full navigation hub to Deck Builder, Collection, Archive, Settings, and Engine Docs.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Check,
  ChevronDown,
  PlusCircle,
  Sparkles,
  Swords,
} from 'lucide-react';
import { VisualScreenType, AIDifficulty, BattlefieldSelection, GameViewCard } from '../types';
import { savedDeckService, SavedDeck, createDefaultStarterDeck } from '../archive/savedDeckService';
import { buildRandomLegalPlayerDeck } from '../archive/aiDeckBuilder';
import { cardBridge } from '../archive/cardBridge';
import { SECRET_CARD_ID } from '../secretCards';
import { emitSecretCardReveal, secretCardUnlockService } from '../secretCardUnlockService';
import { settingsService } from '../settingsService';
import { BookingArenaBackdrop, ARENA_LOGO_URL } from '../components/arena/BookingArenaBackdrop';
import { getBattlefield2DBackground } from '../components/battlefields/battlefieldBackgroundRegistry';
import { resolvePublicAssetUrl } from '../utils/publicAssetUrl';
import { ArenaCommandMenu } from '../components/arena/ArenaCommandMenu';
import { HowToPlayModal } from '../components/arena/HowToPlayModal';
const GuidedTutorialOverlay = React.lazy(() =>
  import('../components/arena/GuidedTutorialOverlay').then((m) => ({ default: m.GuidedTutorialOverlay }))
);
import { ArenaModal } from '../components/ui/ArenaModal';
import { ArenaButton } from '../components/ui/ArenaButton';
import {
  AUTHORITATIVE_STORY_CAMPAIGN_ID,
  StoryProgressService,
  buildStoryCustomDeck,
  buildUnlockedQuickPlayCatalog,
  campaignRegistry,
  resolveGlobalCardAvailability,
  storyProgressService,
  validateDeckAgainstGlobalAvailability,
} from '../story';

interface MainMenuScreenProps {
  onNavigate: (screen: VisualScreenType) => void;
  playerMorale: number;
  opponentMorale: number;
  turnNumber: number;
  onLaunchMatch?: (deckOrId?: SavedDeck | string, difficulty?: AIDifficulty, battlefield?: BattlefieldSelection) => void;
  onStartFreshMatch?: (deckOrId?: SavedDeck | string, difficulty?: AIDifficulty, battlefield?: BattlefieldSelection) => void;
  onLoadDemoBattlefield?: () => void;
  isLiveMatchActive?: boolean;
  currentDifficulty?: AIDifficulty;
  currentBattlefield?: BattlefieldSelection;
  onOpenStoryMode?: () => void;
  onOpenMultiplayer?: () => void;
  initialLaunchModalOpen?: boolean;
  progressService?: StoryProgressService;
}

const OFFICIAL_STARTER_OPTION_ID = '__OFFICIAL_STARTER__';
const RANDOM_LEGAL_DECK_OPTION_ID = '__RANDOM_LEGAL_DECK__';
const STORY_CAMPAIGN_DECK_OPTION_ID = '__STORY_CAMPAIGN_ROSTER__';

const DIFFICULTY_OPTIONS: readonly {
  id: AIDifficulty;
  level: number;
  name: string;
  desc: string;
}[] = [
  {
    id: 'FIRST_YEAR',
    level: 1,
    name: 'First Year',
    desc: 'Greedy and forgiving. Overlooks lethal plays and takes risky trades.',
  },
  {
    id: 'WORK_STUDY',
    level: 2,
    name: 'Work Study',
    desc: 'Friendly pace. Spots simple lethal strikes and avoids reckless attacks.',
  },
  {
    id: 'TECHNOLOGIST',
    level: 3,
    name: 'Technologist',
    desc: 'Balanced baseline. Evaluates trades, clears Guards, and uses the Queue.',
  },
  {
    id: 'COORDINATOR',
    level: 4,
    name: 'Coordinator',
    desc: 'Defensive tactician. Protects Player Health with Guards and clean sequencing.',
  },
  {
    id: 'DEPARTMENT_HEAD',
    level: 5,
    name: 'Dept Head',
    desc: 'Tempo specialist. Maximizes Queue discounts, policies, and high-value removal.',
  },
  {
    id: 'THESIS_DEFENCE',
    level: 6,
    name: 'Thesis Defence',
    desc: 'Master strategist. Full lookahead, optimal trades, and ruthless counterplays.',
  },
];

const BATTLEFIELD_OPTIONS: readonly {
  id: BattlefieldSelection;
  name: string;
  desc: string;
  accentRing: string;
}[] = [
  {
    id: 'RANDOM',
    name: 'Random',
    desc: 'Spin the shift wheel! Hope you packed for both snow and spotlights.',
    accentRing: 'border-purple-400/80 bg-purple-950/35 shadow-[0_0_16px_rgba(192,132,252,0.28)]',
  },
  {
    id: 'FILM_STUDIO',
    name: 'Film Studio',
    desc: 'Quiet on set! Try not to trip over the 4K rig or the director’s coffee.',
    accentRing: 'border-amber-400/85 bg-amber-950/35 shadow-[0_0_16px_rgba(251,191,36,0.3)]',
  },
  {
    id: 'RENTAL_CENTRE',
    name: 'Rental Centre',
    desc: 'Beep goes the scanner. Locker #104 is three days overdue.',
    accentRing: 'border-cyan-400/80 bg-cyan-950/35 shadow-[0_0_16px_rgba(34,211,238,0.28)]',
  },
  {
    id: 'CHRISTMAS_FANTASY',
    name: 'Christmas Fantasy',
    desc: 'Fairy lights, gift wrap, and a suspiciously competitive snowman on shift.',
    accentRing: 'border-emerald-400/80 bg-emerald-950/35 shadow-[0_0_16px_rgba(52,211,153,0.28)]',
  },
];

function BattlefieldPictureIcon({ id }: { id: BattlefieldSelection }) {
  if (id === 'FILM_STUDIO' || id === 'RENTAL_CENTRE' || id === 'CHRISTMAS_FANTASY') {
    const bg = getBattlefield2DBackground(id);
    if (bg) {
      const badgeText =
        id === 'FILM_STUDIO'
          ? 'STUDIO A'
          : id === 'RENTAL_CENTRE'
            ? 'GEAR BAY'
            : 'DECEMBER';
      const badgeClass =
        id === 'FILM_STUDIO'
          ? 'text-amber-200 border-amber-400/50'
          : id === 'RENTAL_CENTRE'
            ? 'text-cyan-200 border-cyan-400/50'
            : 'text-emerald-200 border-emerald-400/50';
      return (
        <div className="relative w-full h-14 rounded-lg overflow-hidden border border-white/15 bg-slate-950 shadow-inner">
          <img
            src={bg.resolvedImageUrl}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent"
          />
          <span
            className={`absolute bottom-1 right-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 border text-[8px] bw-font-mono font-bold tracking-wider ${badgeClass}`}
          >
            {badgeText}
          </span>
        </div>
      );
    }
  }

  switch (id) {
    case 'RANDOM':
      return (
        <svg viewBox="0 0 120 68" className="w-full h-14 rounded-lg overflow-hidden" aria-hidden="true">
          <defs>
            <linearGradient id="bf-rand-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3b1d6a" />
              <stop offset="55%" stopColor="#1e1538" />
              <stop offset="100%" stopColor="#120d24" />
            </linearGradient>
          </defs>
          <rect width="120" height="68" fill="url(#bf-rand-bg)" />
          <circle cx="60" cy="34" r="24" fill="#a855f7" fillOpacity="0.18" />
          <rect x="42" y="16" width="36" height="36" rx="8" fill="#2a1b4e" stroke="#e9d5ff" strokeWidth="1.6" />
          <text x="60" y="42" textAnchor="middle" fill="#fde047" fontSize="24" fontWeight="900" fontFamily="monospace">?</text>
          <path d="M22 18 L24 23 L29 25 L24 27 L22 32 L20 27 L15 25 L20 23 Z" fill="#fde047" opacity="0.9" />
          <path d="M97 38 L98.8 42 L103 43.5 L98.8 45 L97 49 L95.2 45 L91 43.5 L95.2 42 Z" fill="#c084fc" opacity="0.95" />
          <circle cx="94" cy="18" r="2.2" fill="#f5d0fe" opacity="0.85" />
          <circle cx="28" cy="52" r="2" fill="#fde047" opacity="0.7" />
        </svg>
      );
    case 'FILM_STUDIO':
      return (
        <svg viewBox="0 0 120 68" className="w-full h-14 rounded-lg overflow-hidden" aria-hidden="true">
          <defs>
            <linearGradient id="bf-film-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#45270b" />
              <stop offset="60%" stopColor="#23170d" />
              <stop offset="100%" stopColor="#120c08" />
            </linearGradient>
            <linearGradient id="bf-beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="120" height="68" fill="url(#bf-film-bg)" />
          <polygon points="18,8 52,68 4,68" fill="url(#bf-beam)" />
          <polygon points="102,8 116,68 68,68" fill="url(#bf-beam)" />
          {/* Clapperboard */}
          <rect x="34" y="28" width="38" height="28" rx="3" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.4" />
          <rect x="34" y="21" width="38" height="8" rx="2" fill="#f8fafc" stroke="#fbbf24" strokeWidth="1.2" transform="rotate(-8 34 25)" />
          <path d="M40 21 L45 28 M50 20 L55 27 M60 19 L65 26" stroke="#0f172a" strokeWidth="2.4" />
          <line x1="40" y1="38" x2="66" y2="38" stroke="#94a3b8" strokeWidth="1.3" />
          <line x1="40" y1="45" x2="58" y2="45" stroke="#94a3b8" strokeWidth="1.3" />
          {/* Mini 4K Camera */}
          <rect x="78" y="34" width="22" height="16" rx="3" fill="#334155" stroke="#fcd34d" strokeWidth="1.2" />
          <circle cx="84" cy="30" r="4.5" fill="#475569" stroke="#fcd34d" strokeWidth="1" />
          <circle cx="94" cy="30" r="4.5" fill="#475569" stroke="#fcd34d" strokeWidth="1" />
          <polygon points="100,38 109,34 109,50 100,46" fill="#fbbf24" opacity="0.85" />
        </svg>
      );
    case 'RENTAL_CENTRE':
      return (
        <svg viewBox="0 0 120 68" className="w-full h-14 rounded-lg overflow-hidden" aria-hidden="true">
          <defs>
            <linearGradient id="bf-rent-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0c3a4c" />
              <stop offset="60%" stopColor="#0f1f2c" />
              <stop offset="100%" stopColor="#0a111a" />
            </linearGradient>
          </defs>
          <rect width="120" height="68" fill="url(#bf-rent-bg)" />
          {/* Locker #104 */}
          <rect x="14" y="14" width="32" height="42" rx="4" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.4" />
          <line x1="20" y1="22" x2="40" y2="22" stroke="#64748b" strokeWidth="1.5" />
          <line x1="20" y1="26" x2="40" y2="26" stroke="#64748b" strokeWidth="1.5" />
          <rect x="20" y="33" width="20" height="11" rx="2" fill="#0f172a" stroke="#22d3ee" strokeWidth="1" />
          <text x="30" y="41.5" textAnchor="middle" fill="#67e8f9" fontSize="8" fontWeight="800" fontFamily="monospace">104</text>
          {/* Pelican Flight Case & Barcode Scanner Laser */}
          <rect x="56" y="32" width="46" height="24" rx="4" fill="#334155" stroke="#67e8f9" strokeWidth="1.4" />
          <rect x="70" y="27" width="18" height="5" rx="2" fill="none" stroke="#94a3b8" strokeWidth="1.8" />
          <line x1="65" y1="36" x2="65" y2="52" stroke="#0f172a" strokeWidth="2" />
          <line x1="93" y1="36" x2="93" y2="52" stroke="#0f172a" strokeWidth="2" />
          {/* Red laser scan line */}
          <line x1="52" y1="22" x2="106" y2="22" stroke="#fb7185" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
          <line x1="52" y1="22" x2="106" y2="22" stroke="#fda4af" strokeWidth="5" strokeLinecap="round" opacity="0.25" />
        </svg>
      );
    case 'CHRISTMAS_FANTASY':
      return (
        <svg viewBox="0 0 120 68" className="w-full h-14 rounded-lg overflow-hidden" aria-hidden="true">
          <defs>
            <linearGradient id="bf-xmas-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0e4532" />
              <stop offset="60%" stopColor="#0f2922" />
              <stop offset="100%" stopColor="#091713" />
            </linearGradient>
          </defs>
          <rect width="120" height="68" fill="url(#bf-xmas-bg)" />
          {/* Snow ground */}
          <ellipse cx="60" cy="64" rx="64" ry="12" fill="#e2e8f0" opacity="0.88" />
          {/* Pine Tree */}
          <polygon points="34,14 20,38 48,38" fill="#10b981" />
          <polygon points="34,25 16,52 52,52" fill="#059669" />
          <circle cx="34" cy="12" r="3" fill="#fde047" />
          <circle cx="28" cy="34" r="1.8" fill="#fb7185" />
          <circle cx="39" cy="40" r="1.8" fill="#fde047" />
          <circle cx="25" cy="46" r="1.8" fill="#38bdf8" />
          {/* Cheerful Snowman */}
          <circle cx="80" cy="47" r="9.5" fill="#f8fafc" />
          <circle cx="80" cy="33" r="6.5" fill="#f8fafc" />
          <rect x="74" y="23" width="12" height="4" rx="1" fill="#1e293b" />
          <rect x="76" y="18" width="8" height="6" rx="1" fill="#1e293b" />
          <circle cx="78" cy="32" r="1" fill="#0f172a" />
          <circle cx="82" cy="32" r="1" fill="#0f172a" />
          <polygon points="80,33.5 87,35 80,36" fill="#f97316" />
          <rect x="74" y="38.5" width="12" height="2.6" rx="1" fill="#ef4444" />
          {/* Gift Box */}
          <rect x="53" y="44" width="14" height="12" rx="2" fill="#e11d48" stroke="#fda4af" strokeWidth="0.9" />
          <line x1="60" y1="44" x2="60" y2="56" stroke="#fde047" strokeWidth="2" />
          <line x1="53" y1="50" x2="67" y2="50" stroke="#fde047" strokeWidth="2" />
          {/* Snowflakes */}
          <circle cx="16" cy="16" r="1.5" fill="#ffffff" opacity="0.8" />
          <circle cx="58" cy="18" r="1.8" fill="#ffffff" opacity="0.85" />
          <circle cx="102" cy="20" r="1.5" fill="#ffffff" opacity="0.8" />
          <circle cx="106" cy="38" r="1.2" fill="#ffffff" opacity="0.7" />
        </svg>
      );
  }
}

export const MainMenuScreen: React.FC<MainMenuScreenProps> = ({
  onNavigate,
  playerMorale,
  opponentMorale,
  turnNumber,
  onLaunchMatch,
  onStartFreshMatch,
  onLoadDemoBattlefield,
  isLiveMatchActive = false,
  currentDifficulty = 'TECHNOLOGIST',
  currentBattlefield = 'RANDOM',
  onOpenStoryMode,
  onOpenMultiplayer,
  initialLaunchModalOpen = false,
  progressService = storyProgressService,
}) => {
  const isMatchOver = playerMorale <= 0 || opponentMorale <= 0;
  const isMatchActive = isLiveMatchActive && !isMatchOver;
  const handleLaunch = onStartFreshMatch || onLaunchMatch;

  const [isLaunchModalOpen, setIsLaunchModalOpen] = useState<boolean>(initialLaunchModalOpen);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState<boolean>(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState<boolean>(false);
  const [hasCompletedHowToPlay, setHasCompletedHowToPlay] = useState<boolean>(() =>
    Boolean(settingsService.getSettings().hasCompletedHowToPlay)
  );
  const [isBrokenHmiUnlocked, setIsBrokenHmiUnlocked] = useState<boolean>(() =>
    secretCardUnlockService.isUnlocked(SECRET_CARD_ID.BROKEN_HMI)
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<AIDifficulty>(currentDifficulty || 'TECHNOLOGIST');
  const [selectedBattlefield, setSelectedBattlefield] = useState<BattlefieldSelection>(currentBattlefield || 'RANDOM');
  const [decks, setDecks] = useState<SavedDeck[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string>(OFFICIAL_STARTER_OPTION_ID);
  const [isDeckMenuOpen, setIsDeckMenuOpen] = useState<boolean>(false);
  const deckDropdownRef = useRef<HTMLDivElement | null>(null);
  const [catalogCards, setCatalogCards] = useState<GameViewCard[]>(() => [
    ...cardBridge.getStaticPlayableCatalogSync(),
    ...cardBridge.getUnlockedSecretCards(),
  ]);
  const [, setStoryProgressTick] = useState(0);

  useEffect(() => {
    return settingsService.subscribe((next) => {
      setHasCompletedHowToPlay(Boolean(next.hasCompletedHowToPlay));
    });
  }, []);

  useEffect(() => {
    return progressService.subscribe(() => {
      setStoryProgressTick((n) => n + 1);
    });
  }, [progressService]);

  useEffect(() => {
    return secretCardUnlockService.subscribe(() => {
      setIsBrokenHmiUnlocked(secretCardUnlockService.isUnlocked(SECRET_CARD_ID.BROKEN_HMI));
      setCatalogCards([
        ...cardBridge.getStaticPlayableCatalogSync(),
        ...cardBridge.getUnlockedSecretCards(),
      ]);
      setStoryProgressTick((n) => n + 1);
    });
  }, []);

  const storyCampaign = campaignRegistry.getById(AUTHORITATIVE_STORY_CAMPAIGN_ID);
  const storyProgress = progressService.getCampaignProgress(AUTHORITATIVE_STORY_CAMPAIGN_ID);
  const availability = resolveGlobalCardAvailability({
    campaignId: AUTHORITATIVE_STORY_CAMPAIGN_ID,
    progressService,
    progressOverride: storyProgress,
    catalog: catalogCards,
  });
  const storyRosterDeck =
    storyCampaign && storyProgress
      ? buildStoryCustomDeck(storyCampaign, storyProgress)
      : null;
  const storyRosterUnlockedCheck = storyRosterDeck
    ? validateDeckAgainstGlobalAvailability(storyRosterDeck.cards, availability)
    : null;
  const unlockedQuickPlayCatalog = buildUnlockedQuickPlayCatalog(catalogCards, availability);

  useEffect(() => {
    if (!isLaunchModalOpen) {
      setIsDeckMenuOpen(false);
    }
  }, [isLaunchModalOpen]);

  useEffect(() => {
    if (!isDeckMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (deckDropdownRef.current && !deckDropdownRef.current.contains(e.target as Node)) {
        setIsDeckMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsDeckMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isDeckMenuOpen]);

  useEffect(() => {
    let active = true;
    const allDecks = savedDeckService.getAllDecks();
    setDecks(allDecks);

    const applyInitialSelection = (catalog: GameViewCard[]) => {
      if (!active) return;
      const activeDeck = savedDeckService.getActiveDeck();
      const avail = resolveGlobalCardAvailability({
        campaignId: AUTHORITATIVE_STORY_CAMPAIGN_ID,
        progressService,
        catalog,
      });
      const firstValidDeck = [activeDeck, ...allDecks].find(
        (d): d is SavedDeck =>
          Boolean(d) &&
          savedDeckService.resolveDeck(d!, catalog).isComplete &&
          validateDeckAgainstGlobalAvailability(d!.cards, avail).valid
      );
      if (firstValidDeck) {
        setSelectedDeckId(firstValidDeck.id);
      } else if (
        storyRosterDeck &&
        savedDeckService.resolveDeck(storyRosterDeck, catalog).isComplete &&
        validateDeckAgainstGlobalAvailability(storyRosterDeck.cards, avail).valid
      ) {
        setSelectedDeckId(STORY_CAMPAIGN_DECK_OPTION_ID);
      } else {
        setSelectedDeckId(OFFICIAL_STARTER_OPTION_ID);
      }
    };

    const staticCatalog = [
      ...cardBridge.getStaticPlayableCatalogSync(),
      ...cardBridge.getUnlockedSecretCards(),
    ];
    setCatalogCards(staticCatalog);
    applyInitialSelection(staticCatalog);

    if (isLaunchModalOpen) {
      cardBridge
        .getCollectionCards({ loadArtwork: false })
        .then((collection) => {
          if (!active || !Array.isArray(collection) || collection.length === 0) return;
          setCatalogCards(collection);
          applyInitialSelection(collection);
        })
        .catch(() => {
          // Keep synchronous built-in catalog fallback on archive unavailability
        });
    }

    return () => {
      active = false;
    };
  }, [isLaunchModalOpen]);

  const handleConfirmLaunch = () => {
    setIsLaunchModalOpen(false);
    if (handleLaunch) {
      const launchTarget: SavedDeck | string | undefined =
        selectedDeckId === RANDOM_LEGAL_DECK_OPTION_ID
          ? buildRandomLegalPlayerDeck(unlockedQuickPlayCatalog)
          : selectedDeckId === STORY_CAMPAIGN_DECK_OPTION_ID && storyRosterDeck
            ? storyRosterDeck
            : selectedDeckId === OFFICIAL_STARTER_OPTION_ID
              ? createDefaultStarterDeck()
              : (selectedDeckId || undefined);
      handleLaunch(launchTarget, selectedDifficulty, selectedBattlefield);
    } else {
      onNavigate('BATTLEFIELD');
    }
  };

  const handleBuildNewDeck = () => {
    setIsLaunchModalOpen(false);
    onNavigate('DECK_BUILDER');
  };

  const activeDeckId = savedDeckService.getActiveDeckId();
  const selectedDeckObj = decks.find((d) => d.id === selectedDeckId) ?? null;
  const selectedDeckResolution = selectedDeckObj
    ? savedDeckService.resolveDeck(selectedDeckObj, catalogCards)
    : null;
  const selectedDiffObj =
    DIFFICULTY_OPTIONS.find((d) => d.id === selectedDifficulty) ?? DIFFICULTY_OPTIONS[2];
  const selectedBattlefieldObj =
    BATTLEFIELD_OPTIONS.find((b) => b.id === selectedBattlefield) ?? BATTLEFIELD_OPTIONS[0];

  const handleHmiLightClick = () => {
    if (secretCardUnlockService.isUnlocked(SECRET_CARD_ID.BROKEN_HMI)) {
      return;
    }
    const res = secretCardUnlockService.unlockSecretCard(SECRET_CARD_ID.BROKEN_HMI);
    if (res.newlyUnlocked) {
      emitSecretCardReveal(SECRET_CARD_ID.BROKEN_HMI);
    }
  };

  return (
    <div
      data-title-heraldry="BOOKING WARS · OFFICIAL DIGITAL COLLECTIBLE CARD GAME"
      data-match-mode={isMatchActive ? 'MATCH IN PROGRESS' : 'SINGLE-PLAYER CCG'}
      data-match-telemetry={`Shift Turn ${turnNumber} · Player 1 Health: ${playerMorale}/30 · Player 2 Health: ${opponentMorale}/30`}
      data-resume-action="Resume Battlefield Shift"
      data-demo-action={onLoadDemoBattlefield ? 'Load Demonstration Battlefield (Demo Mode)' : undefined}
      className="relative w-full flex-1 min-h-0 bg-[#070a0f] select-none overflow-y-auto overflow-x-hidden"
    >
      {/* Grand Booking Arena 2D Layered Backdrop (aspect-locked 1376:768 + diagonal feathered lighting) */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <BookingArenaBackdrop
          showLogo={false}
          isHmiLightFlickering={!isBrokenHmiUnlocked}
          onClickHmiLight={isBrokenHmiUnlocked ? undefined : handleHmiLightClick}
        />
      </div>

      {/* Unified Centred Logo + Arena Command Station (above lighting) */}
      <div className="relative z-10 w-full min-h-full flex flex-col items-center justify-center px-4 py-3 pointer-events-none">
        <div className="pointer-events-auto w-fit max-w-full flex justify-center">
          <ArenaCommandMenu
          logoUrl={resolvePublicAssetUrl(ARENA_LOGO_URL)}
          onPlay={() => setIsLaunchModalOpen(true)}
          onOpenStoryMode={onOpenStoryMode ?? (() => onNavigate('STORY_MODE'))}
          onOpenMultiplayer={onOpenMultiplayer ?? (() => onNavigate('MULTIPLAYER_LOBBY'))}
          onOpenDeckBuilder={() => onNavigate('DECK_BUILDER')}
          onOpenCollection={() => onNavigate('COLLECTION')}
          onOpenHowToPlay={() => setIsTutorialOpen(true)}
          onOpenSettings={() => onNavigate('SETTINGS')}
          onResumeMatch={() => onNavigate('BATTLEFIELD')}
          onQuickStartMatch={() => {
            if (handleLaunch) {
              const activeSaved = savedDeckService.getActiveDeck();
              const activeUnlocked = activeSaved
                ? validateDeckAgainstGlobalAvailability(activeSaved.cards, availability).valid
                : false;
              if (!activeUnlocked && storyRosterDeck && storyRosterUnlockedCheck?.valid) {
                handleLaunch(storyRosterDeck);
              } else {
                handleLaunch();
              }
            } else {
              onNavigate('BATTLEFIELD');
            }
          }}
          isMatchActive={isMatchActive}
          hasCompletedHowToPlay={hasCompletedHowToPlay}
        />
        </div>
      </div>

      {/* Player-Facing Quick Rules Modal (DS-1 ArenaModal with focus trap) */}
      <HowToPlayModal
        isOpen={isHowToPlayOpen}
        onClose={() => setIsHowToPlayOpen(false)}
        onStartTutorial={() => {
          setIsHowToPlayOpen(false);
          setIsTutorialOpen(true);
        }}
      />

      {/* Isolated 8-Step Interactive Guided Tutorial (lazy-loaded on demand) */}
      {isTutorialOpen && (
        <React.Suspense fallback={null}>
          <GuidedTutorialOverlay
            isOpen={isTutorialOpen}
            onClose={() => setIsTutorialOpen(false)}
            onComplete={() => {
              settingsService.updateSettings({ hasCompletedHowToPlay: true });
              setHasCompletedHowToPlay(true);
            }}
          />
        </React.Suspense>
      )}

      {/* ========================================================================= */}
      {/* INTERACTIVE NEW GAME LAUNCH MODAL (Compact Dropdowns + Picture Arenas)    */}
      {/* ========================================================================= */}
      <ArenaModal
        isOpen={isLaunchModalOpen}
        onClose={() => setIsLaunchModalOpen(false)}
        size="lg"
        title="Start a New Game"
        description="Pick your deck, choose an opponent level, and select your battlefield."
        icon={<Swords className="w-4 h-4" />}
        closeLabel="Close New Game Configuration"
        footer={
          <>
            <ArenaButton
              variant="utility"
              size="md"
              onClick={() => setIsLaunchModalOpen(false)}
            >
              Cancel
            </ArenaButton>
            <ArenaButton
              variant="primary"
              size="md"
              onClick={handleConfirmLaunch}
              leftIcon={<Swords className="w-4 h-4" aria-hidden="true" />}
              data-testid="new-game-confirm-launch"
            >
              Start New Game
            </ArenaButton>
          </>
        }
      >
        <div className="space-y-5">
          {/* SECTION 1: ROSTER SELECTION (CARD DECK SELECTION) DROPDOWN + BUILD NEW DECK */}
          <div>
            <label
              id="new-game-deck-label"
              className="text-xs font-black text-amber-300 uppercase tracking-wider block mb-2"
            >
              1. Roster Selection <span className="text-slate-300 normal-case font-semibold">(Card Deck Selection)</span>
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div ref={deckDropdownRef} className="relative flex-1 min-w-0">
                {(() => {
                  const isRandomSelected = selectedDeckId === RANDOM_LEGAL_DECK_OPTION_ID;
                  const isStoryRosterSelected =
                    selectedDeckId === STORY_CAMPAIGN_DECK_OPTION_ID && Boolean(storyRosterDeck);
                  const starterCheck = validateDeckAgainstGlobalAvailability(
                    createDefaultStarterDeck().cards,
                    availability
                  );
                  const selectedLabel = isRandomSelected
                    ? unlockedQuickPlayCatalog.length >= 16
                      ? 'Random Legal Deck (Unlocked Pool — 30 cards)'
                      : 'Random Legal Deck (Unlock cards in Story Mode)'
                    : isStoryRosterSelected && storyRosterDeck
                      ? `${storyRosterDeck.name} [STORY ROSTER] (${
                          storyRosterUnlockedCheck?.valid ? '30 cards' : 'Locked cards'
                        })`
                      : selectedDeckId === OFFICIAL_STARTER_OPTION_ID || !selectedDeckObj
                        ? `Official Starter Deck — Set 1 (${
                            starterCheck.valid
                              ? '30 cards'
                              : `${starterCheck.lockedCardIds.length} Locked`
                          })`
                        : `${selectedDeckObj.name}${activeDeckId === selectedDeckObj.id ? ' [ACTIVE]' : ''} (${
                            !validateDeckAgainstGlobalAvailability(selectedDeckObj.cards, availability).valid
                              ? `${validateDeckAgainstGlobalAvailability(selectedDeckObj.cards, availability).lockedCardIds.length} Locked`
                              : selectedDeckResolution?.isComplete
                                ? `${selectedDeckResolution.totalCards} cards`
                                : 'Incomplete'
                          })`;
                  return (
                    <>
                      <button
                        type="button"
                        id="new-game-deck-select"
                        data-testid="new-game-deck-select"
                        aria-labelledby="new-game-deck-label"
                        aria-haspopup="listbox"
                        aria-expanded={isDeckMenuOpen}
                        onClick={() => setIsDeckMenuOpen((prev) => !prev)}
                        className={`w-full rounded-xl border px-3.5 py-2.5 pr-9 text-left text-xs sm:text-sm font-semibold cursor-pointer transition-colors flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-yellow-400/40 ${
                          isRandomSelected
                            ? 'bg-yellow-500/15 border-yellow-400/80 text-yellow-300 hover:bg-yellow-500/20'
                            : 'bg-slate-900/95 border-amber-500/40 hover:border-amber-400/70 text-white'
                        }`}
                      >
                        {isRandomSelected && (
                          <Sparkles className="w-4 h-4 text-yellow-300 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{selectedLabel}</span>
                        <ChevronDown
                          className={`w-4 h-4 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 transition-transform ${
                            isRandomSelected ? 'text-yellow-300' : 'text-amber-300'
                          } ${isDeckMenuOpen ? 'rotate-180' : ''}`}
                          aria-hidden="true"
                        />
                      </button>

                      <div
                        role="listbox"
                        aria-labelledby="new-game-deck-label"
                        data-testid="new-game-deck-listbox"
                        hidden={!isDeckMenuOpen}
                        className={
                          isDeckMenuOpen
                            ? 'absolute left-0 right-0 mt-1.5 z-50 rounded-xl bg-slate-950 border border-amber-500/45 shadow-2xl overflow-hidden'
                            : 'hidden'
                        }
                      >
                        {/* Locked / Pinned Top Option — Yellow Standout */}
                        <div className="sticky top-0 z-10 border-b border-yellow-400/35 bg-yellow-950/90">
                          <button
                            type="button"
                            role="option"
                            aria-selected={isRandomSelected}
                            data-testid="new-game-deck-option-random"
                            onClick={() => {
                              setSelectedDeckId(RANDOM_LEGAL_DECK_OPTION_ID);
                              setIsDeckMenuOpen(false);
                            }}
                            className={`w-full px-3.5 py-2.5 text-left text-xs sm:text-sm font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isRandomSelected
                                ? 'bg-yellow-400/25 text-yellow-200'
                                : 'text-yellow-300 hover:bg-yellow-400/20'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Sparkles className="w-4 h-4 text-yellow-300 shrink-0" aria-hidden="true" />
                              <span className="truncate">Random Legal Deck (Auto-Balanced — 30 cards)</span>
                            </span>
                            {isRandomSelected && <Check className="w-4 h-4 text-yellow-300 shrink-0" aria-hidden="true" />}
                          </button>
                        </div>

                        {/* Scrollable Saved Decks & Starter Deck */}
                        <div className="max-h-52 overflow-y-auto divide-y divide-slate-800/70">
                          {storyRosterDeck && (
                            <button
                              type="button"
                              role="option"
                              aria-selected={isStoryRosterSelected}
                              data-testid="new-game-deck-option-story"
                              onClick={() => {
                                setSelectedDeckId(STORY_CAMPAIGN_DECK_OPTION_ID);
                                setIsDeckMenuOpen(false);
                              }}
                              className={`w-full px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                isStoryRosterSelected
                                  ? 'bg-emerald-500/20 text-emerald-100'
                                  : 'text-emerald-200 hover:bg-slate-800/90'
                              }`}
                            >
                              <span className="truncate">
                                {storyRosterDeck.name} [STORY ROSTER] (30 cards)
                              </span>
                              {isStoryRosterSelected && (
                                <Check className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                              )}
                            </button>
                          )}
                          {decks.map((d) => {
                            const res = savedDeckService.resolveDeck(d, catalogCards);
                            const lockCheck = validateDeckAgainstGlobalAvailability(d.cards, availability);
                            const isSelected = selectedDeckId === d.id;
                            const activeTag = activeDeckId === d.id ? ' [ACTIVE]' : '';
                            const statusTag = !lockCheck.valid
                              ? `${lockCheck.lockedCardIds.length} Locked`
                              : res.isComplete
                                ? `${res.totalCards} cards`
                                : 'Incomplete';
                            return (
                              <button
                                key={d.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                data-testid={`new-game-deck-option-${d.id}`}
                                onClick={() => {
                                  setSelectedDeckId(d.id);
                                  setIsDeckMenuOpen(false);
                                }}
                                className={`w-full px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-amber-500/20 text-amber-100'
                                    : 'text-slate-200 hover:bg-slate-800/90'
                                }`}
                              >
                                <span className="truncate">
                                  {d.name}{activeTag} ({statusTag})
                                </span>
                                {isSelected && <Check className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            role="option"
                            aria-selected={selectedDeckId === OFFICIAL_STARTER_OPTION_ID}
                            data-testid="new-game-deck-option-starter"
                            onClick={() => {
                              setSelectedDeckId(OFFICIAL_STARTER_OPTION_ID);
                              setIsDeckMenuOpen(false);
                            }}
                            className={`w-full px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              selectedDeckId === OFFICIAL_STARTER_OPTION_ID
                                ? 'bg-amber-500/20 text-amber-100'
                                : 'text-slate-200 hover:bg-slate-800/90'
                            }`}
                          >
                            <span className="truncate">
                              Official Starter Deck — Set 1 ({starterCheck.valid ? '30 cards' : `${starterCheck.lockedCardIds.length} Locked`})
                            </span>
                            {selectedDeckId === OFFICIAL_STARTER_OPTION_ID && (
                              <Check className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>

              <ArenaButton
                variant="secondary"
                size="md"
                onClick={handleBuildNewDeck}
                leftIcon={<PlusCircle className="w-4 h-4" aria-hidden="true" />}
                className="shrink-0"
                data-testid="new-game-build-deck-btn"
              >
                Build a New Deck
              </ArenaButton>
            </div>
            {selectedDeckId === RANDOM_LEGAL_DECK_OPTION_ID && (
              <p
                data-testid="new-game-random-deck-note"
                className="mt-1.5 text-[11px] text-emerald-300/90"
              >
                Builds a fresh, well-balanced, tournament-legal 30-card deck from your collection for this match (does not overwrite saved decks).
              </p>
            )}
            {selectedDeckResolution && !selectedDeckResolution.isComplete && (
              <p className="mt-1.5 text-[11px] text-amber-300/90">
                Note: {selectedDeckResolution.errors[0] || selectedDeckResolution.warnings[0] || 'This deck is incomplete.'}
              </p>
            )}
          </div>

          {/* SECTION 2: DIFFICULTY TIER DROPDOWN (LEVEL — NAME — CONCISE DESCRIPTION) */}
          <div>
            <label
              htmlFor="new-game-difficulty-select"
              className="text-xs font-black text-amber-300 uppercase tracking-wider block mb-2"
            >
              2. Difficulty Tier
            </label>
            <div className="relative">
              <select
                id="new-game-difficulty-select"
                data-testid="new-game-difficulty-select"
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value as AIDifficulty)}
                style={{
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  MozAppearance: 'none',
                  backgroundImage: 'none',
                }}
                className="w-full appearance-none rounded-xl bg-slate-900/95 border border-amber-500/40 hover:border-amber-400/70 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/30 px-3.5 py-2.5 pr-9 text-xs sm:text-sm font-semibold text-white cursor-pointer transition-colors"
              >
                {DIFFICULTY_OPTIONS.map((diff) => (
                  <option key={diff.id} value={diff.id}>
                    Level {diff.level} — {diff.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-amber-300 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
            <p
              data-testid="new-game-difficulty-desc"
              className="mt-2 px-3 py-2 rounded-lg bg-slate-900/70 border border-slate-800 text-xs text-slate-200 leading-relaxed"
            >
              <span className="font-bold text-amber-300">
                Level {selectedDiffObj.level} — {selectedDiffObj.name}:
              </span>{' '}
              {selectedDiffObj.desc}
            </p>
          </div>

          {/* SECTION 3: BATTLEFIELD SELECTION (MINIATURE PICTURE ICONS + CUTE DESCRIPTION) */}
          <div>
            <label className="text-xs font-black text-amber-300 uppercase tracking-wider block mb-2">
              3. Battlefield Selection
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {BATTLEFIELD_OPTIONS.map((bf) => {
                const isSelected = selectedBattlefield === bf.id;
                return (
                  <button
                    type="button"
                    key={bf.id}
                    aria-pressed={isSelected}
                    title={bf.desc}
                    data-testid={`new-game-battlefield-${bf.id}`}
                    onClick={() => setSelectedBattlefield(bf.id)}
                    className={`relative p-2 rounded-xl border transition-all cursor-pointer flex flex-col items-center text-center gap-1.5 ${
                      isSelected
                        ? `${bf.accentRing} border-2`
                        : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <BattlefieldPictureIcon id={bf.id} />
                    <span className="text-[11px] font-bold text-white leading-tight">
                      {bf.name}
                    </span>
                    {isSelected && (
                      <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                        <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p
              data-testid="new-game-battlefield-desc"
              className="mt-2 px-3 py-2 rounded-lg bg-slate-900/70 border border-slate-800 text-xs text-slate-200 leading-relaxed"
            >
              <span className="font-bold text-amber-300">{selectedBattlefieldObj.name}:</span>{' '}
              {selectedBattlefieldObj.desc}
            </p>
          </div>
        </div>
      </ArenaModal>
    </div>
  );
};
