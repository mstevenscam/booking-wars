/**
 * BOOKING WARS — Global Online Lobby & Check-In Experience
 *
 * Two-stage uncluttered flow:
 * 1. Welcome Check-In Gate: Display name + deck selection required before connecting.
 * 2. Global Online Lobby: Quick Matchmaking, direct player challenges, and a local
 *    card-matching diversion while waiting.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Gamepad2,
  History,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ArenaButton } from '../components/ui/ArenaButton';
import { ArenaPanel } from '../components/ui/ArenaPanel';
import {
  BookingWarsOnlineLogo,
  OnlineArenaBackdrop,
} from '../components/multiplayer/OnlineArenaBackdrop';
import { WaitingCardFlipGame } from '../components/multiplayer/WaitingCardFlipGame';
import { WaitingSlotSpinGame } from '../components/multiplayer/WaitingSlotSpinGame';
import { LeaderboardPanel, TopFiveBadgePlaque } from '../components/multiplayer/LeaderboardPanel';
import { OperatorProfileModal } from '../components/multiplayer/OperatorProfileModal';
import { FirstTimeLoginModal } from '../components/auth/FirstTimeLoginModal';
import { cardBridge } from '../archive/cardBridge';
import { resolveCardArtwork } from '../archive/cardArtworkRegistry';
import { buildRandomLegalPlayerDeck } from '../archive/aiDeckBuilder';
import {
  createDefaultStarterDeck,
  savedDeckService,
  STARTER_DECK_ID,
  type SavedDeck,
} from '../archive/savedDeckService';
import type { VisualScreenType } from '../types';
import {
  getMultiplayerServerUrl,
  getStoredMultiplayerDeckId,
  getStoredPlayerNameOrEmpty,
  setMultiplayerServerUrlOverride,
  setStoredMultiplayerDeckId,
  setStoredPlayerName,
  validateOnlineCheckIn,
  type StoredActiveMatchSession,
} from '../multiplayer/config';
import {
  LOBBY_CHAT_MAX_CHARS,
  type MatchRecordSummary,
  type OnlinePlayerSummary,
  type SlotPrizePoolCard,
} from '../../../worker/src/protocol';
import {
  MultiplayerLobbyClient,
  playMatchFoundAlert,
  toMultiplayerDeckSubmission,
  validateDeckForMultiplayerClient,
  type LobbyClientState,
  type MatchFoundEvent,
} from '../multiplayer/multiplayerClient';
import { accountClient, type AccountSnapshot } from '../multiplayer/accountClient';
import { liveCardClient } from '../archive/liveCardClient';

interface MultiplayerLobbyScreenProps {
  onNavigate: (screen: VisualScreenType) => void;
  onEnterOnlineMatch: (params: {
    matchId: string;
    playerId: 'p1' | 'p2';
    playerToken: string;
    localPlayerName: string;
    opponentName: string;
    battlefieldTheme: 'FILM_STUDIO' | 'RENTAL_CENTRE' | 'CHRISTMAS_FANTASY';
    serverUrl: string;
  }) => void;
  resumableMatchSession: StoredActiveMatchSession | null;
  onResumeOnlineMatch: (session: StoredActiveMatchSession) => void;
  onDismissResumableMatch: () => void;
  onOpenAuthModal?: () => void;
}

const OFFICIAL_STARTER_OPTION_ID = '__MP_OFFICIAL_STARTER__';
const RANDOM_SHARED_DECK_OPTION_ID = '__MP_RANDOM_SHARED__';

function serializeDeckSignature(deck: SavedDeck): string {
  const entries = deck.cards
    .filter((c) => c.quantity > 0)
    .map((c) => `${c.cardId}:${c.quantity}`)
    .sort();
  return `${deck.name.trim()}::${entries.join('|')}`;
}

export function deduplicateLobbySavedDecks(
  starterDeck: SavedDeck,
  savedDecks: ReadonlyArray<SavedDeck>
): SavedDeck[] {
  const starterSig = serializeDeckSignature(starterDeck);
  const seenIds = new Set<string>([
    OFFICIAL_STARTER_OPTION_ID,
    RANDOM_SHARED_DECK_OPTION_ID,
  ]);
  const deduped: SavedDeck[] = [];

  for (const deck of savedDecks) {
    if (!deck || !deck.id || seenIds.has(deck.id)) continue;
    // Avoid showing a duplicate "AV Shift Roster (Default)" alongside the built-in official starter entry
    if (
      serializeDeckSignature(deck) === starterSig ||
      (deck.id === STARTER_DECK_ID && deck.name.trim() === starterDeck.name.trim())
    ) {
      continue;
    }
    seenIds.add(deck.id);
    deduped.push(deck);
  }

  return deduped;
}

export const MultiplayerLobbyScreen: React.FC<MultiplayerLobbyScreenProps> = ({
  onNavigate,
  onEnterOnlineMatch,
  resumableMatchSession,
  onResumeOnlineMatch,
  onDismissResumableMatch,
  onOpenAuthModal,
}) => {
  const lobbyClientRef = useRef<MultiplayerLobbyClient | null>(null);
  if (!lobbyClientRef.current) {
    lobbyClientRef.current = new MultiplayerLobbyClient();
  }
  const lobbyClient = lobbyClientRef.current;

  const [accountSnap, setAccountSnap] = useState<AccountSnapshot>(() =>
    accountClient.getSnapshot()
  );
  const [localAuthModalOpen, setLocalAuthModalOpen] = useState(false);

  const [hasEnteredLobby, setHasEnteredLobby] = useState<boolean>(false);
  const [serverUrl, setServerUrl] = useState<string>(() => getMultiplayerServerUrl());
  const [serverUrlInput, setServerUrlInput] = useState<string>(() => getMultiplayerServerUrl());
  const [showServerSettings, setShowServerSettings] = useState<boolean>(false);

  const [playerName, setPlayerName] = useState<string>(() => {
    const snap = accountClient.getSnapshot();
    if (snap.status === 'SIGNED_IN' && snap.profile) {
      return snap.profile.displayTag;
    }
    return getStoredPlayerNameOrEmpty();
  });
  const [savedDecks, setSavedDecks] = useState<SavedDeck[]>(() => savedDeckService.getAllDecks());
  const [selectedDeckId, setSelectedDeckId] = useState<string>(() => {
    return getStoredMultiplayerDeckId() || OFFICIAL_STARTER_OPTION_ID;
  });

  const [rightTab, setRightTab] = useState<'LOBBY' | 'LEADERBOARD' | 'RECORDS'>('LOBBY');
  const [matchRecords, setMatchRecords] = useState<MatchRecordSummary[]>([]);
  const [recordsLoading, setRecordsLoading] = useState<boolean>(false);
  const [selectedProfileTarget, setSelectedProfileTarget] = useState<{
    playerId: string;
    onlinePlayer?: OnlinePlayerSummary | null;
  } | null>(null);

  const [randomDeckSeed, setRandomDeckSeed] = useState<number>(() => Date.now());
  const randomSharedDeck = useMemo<SavedDeck | null>(() => {
    try {
      const staticCatalog = cardBridge.getStaticPlayableCatalogSync();
      const built = buildRandomLegalPlayerDeck(staticCatalog, randomDeckSeed);
      if (built && Array.isArray(built.cards) && built.cards.length > 0) {
        return {
          ...built,
          id: RANDOM_SHARED_DECK_OPTION_ID,
          name: 'Random Online Roster',
        };
      }
    } catch {
      // Ignore if catalog unavailable
    }
    return null;
  }, [randomDeckSeed]);

  const starterDeck = useMemo<SavedDeck>(() => createDefaultStarterDeck(), []);

  const deckEntries = useMemo(() => {
    const list: Array<{
      id: string;
      deck: SavedDeck;
      validation: ReturnType<typeof validateDeckForMultiplayerClient>;
      artworkUrl: string | null;
      isRandom?: boolean;
    }> = [
      {
        id: OFFICIAL_STARTER_OPTION_ID,
        deck: starterDeck,
        validation: validateDeckForMultiplayerClient(starterDeck),
        artworkUrl: resolveCardArtwork('bw-s1-001'),
      },
    ];
    if (randomSharedDeck) {
      const randVal = validateDeckForMultiplayerClient(randomSharedDeck);
      list.push({
        id: RANDOM_SHARED_DECK_OPTION_ID,
        deck: randomSharedDeck,
        validation: randVal,
        artworkUrl: randVal.supervisorCardId ? resolveCardArtwork(randVal.supervisorCardId) : null,
        isRandom: true,
      });
    }
    const uniqueSavedDecks = deduplicateLobbySavedDecks(starterDeck, savedDecks);
    for (const d of uniqueSavedDecks) {
      const val = validateDeckForMultiplayerClient(d);
      list.push({
        id: d.id,
        deck: d,
        validation: val,
        artworkUrl: val.supervisorCardId ? resolveCardArtwork(val.supervisorCardId) : null,
      });
    }
    return list;
  }, [starterDeck, randomSharedDeck, savedDecks]);

  const activeDeckEntry = useMemo(() => {
    const chosen = deckEntries.find((e) => e.id === selectedDeckId);
    if (chosen) return chosen;
    return deckEntries.find((e) => e.validation.valid) ?? deckEntries[0];
  }, [deckEntries, selectedDeckId]);

  const isSignedIn = accountSnap.status === 'SIGNED_IN' && Boolean(accountSnap.profile);
  const effectiveDisplayName =
    isSignedIn && accountSnap.profile ? accountSnap.profile.displayTag : playerName;

  const checkInStatus = useMemo(
    () =>
      validateOnlineCheckIn({
        displayName: effectiveDisplayName,
        hasValidDeck: Boolean(activeDeckEntry?.validation.valid),
      }),
    [effectiveDisplayName, activeDeckEntry]
  );

  const canEnterLobbyGate = isSignedIn && checkInStatus.canEnter;

  const [lobbyState, setLobbyState] = useState<LobbyClientState>(() => lobbyClient.getState());
  const [prizePoolCards, setPrizePoolCards] = useState<SlotPrizePoolCard[]>(() =>
    liveCardClient.getPrizePoolCards()
  );
  const [queueSeconds, setQueueSeconds] = useState<number>(0);
  const [waitingMiniGame, setWaitingMiniGame] = useState<'SLOT' | 'FLIP'>('SLOT');
  const [chatInput, setChatInput] = useState<string>('');
  const [dismissedErrorText, setDismissedErrorText] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatScrollTopRef = useRef<number>(0);
  const chatStickToBottomRef = useRef<boolean>(true);

  const playerNameRef = useRef(effectiveDisplayName);
  playerNameRef.current = effectiveDisplayName;
  const serverUrlRef = useRef(serverUrl);
  serverUrlRef.current = serverUrl;

  useEffect(() => {
    setSavedDecks(savedDeckService.getAllDecks());
  }, []);

  useEffect(() => {
    setPrizePoolCards(liveCardClient.getPrizePoolCards());
    return liveCardClient.subscribe(() => {
      setPrizePoolCards(liveCardClient.getPrizePoolCards());
    });
  }, []);

  useEffect(() => {
    return accountClient.subscribe((snap) => {
      setAccountSnap(snap);
      if (snap.status === 'SIGNED_IN' && snap.profile) {
        setPlayerName(snap.profile.displayTag);
        setStoredPlayerName(snap.profile.displayTag);
      } else if (snap.status === 'SIGNED_OUT') {
        setHasEnteredLobby(false);
      }
    });
  }, []);

  const loadMatchRecords = useCallback(async () => {
    setRecordsLoading(true);
    try {
      const records = await accountClient.fetchMatchRecords(20);
      setMatchRecords(records);
    } finally {
      setRecordsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (rightTab === 'RECORDS' && isSignedIn) {
      void loadMatchRecords();
    }
  }, [rightTab, isSignedIn, loadMatchRecords]);

  // Connect to Global Lobby only after completing Check-In
  useEffect(() => {
    if (!hasEnteredLobby) {
      lobbyClient.disconnect();
      return;
    }

    const unsubState = lobbyClient.subscribe(setLobbyState);
    const unsubMatch = lobbyClient.onMatchFound((ev: MatchFoundEvent) => {
      playMatchFoundAlert();
      onEnterOnlineMatch({
        matchId: ev.matchId,
        playerId: ev.playerId,
        playerToken: ev.playerToken,
        localPlayerName: playerNameRef.current.trim() || 'Operator',
        opponentName: ev.opponentName,
        battlefieldTheme: ev.battlefieldTheme,
        serverUrl: serverUrlRef.current,
      });
    });

    lobbyClient.connect({
      serverUrl,
      displayName: playerNameRef.current.trim(),
      deck: activeDeckEntry ? toMultiplayerDeckSubmission(activeDeckEntry.deck) : null,
    });

    return () => {
      unsubState();
      unsubMatch();
      lobbyClient.disconnect();
    };
  }, [hasEnteredLobby, serverUrl]);

  // Sync profile edits while in lobby
  useEffect(() => {
    if (!hasEnteredLobby || lobbyState.connectionStatus !== 'CONNECTED') return;
    if (!canEnterLobbyGate) return;
    const timer = setTimeout(() => {
      setStoredPlayerName(effectiveDisplayName);
      setStoredMultiplayerDeckId(activeDeckEntry.id);
      lobbyClient.updateProfile(
        effectiveDisplayName.trim(),
        activeDeckEntry ? toMultiplayerDeckSubmission(activeDeckEntry.deck) : null
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [hasEnteredLobby, effectiveDisplayName, activeDeckEntry, lobbyState.connectionStatus, canEnterLobbyGate]);

  const selfPlayer = useMemo(() => {
    if (!lobbyState.clientId) return null;
    return lobbyState.players.find((p) => p.clientId === lobbyState.clientId) ?? null;
  }, [lobbyState.players, lobbyState.clientId]);

  const isSearching = selfPlayer?.status === 'SEARCHING';

  useEffect(() => {
    if (!isSearching) {
      setQueueSeconds(0);
      return;
    }
    const interval = setInterval(() => {
      setQueueSeconds((s) => s + 1);
    }, 1_000);
    return () => clearInterval(interval);
  }, [isSearching]);

  const otherPlayers = useMemo(() => {
    return lobbyState.players.filter((p) => p.clientId !== lobbyState.clientId);
  }, [lobbyState.players, lobbyState.clientId]);

  const handleEnterLobby = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canEnterLobbyGate || !activeDeckEntry) return;
    setStoredPlayerName(effectiveDisplayName);
    setStoredMultiplayerDeckId(activeDeckEntry.id);
    setHasEnteredLobby(true);
  };

  const triggerAuthModal = () => {
    if (onOpenAuthModal) {
      onOpenAuthModal();
    } else {
      setLocalAuthModalOpen(true);
    }
  };

  const handleToggleQueue = () => {
    if (!activeDeckEntry?.validation.valid) return;
    if (isSearching) {
      lobbyClient.leaveQueue();
    } else {
      lobbyClient.joinQueue(toMultiplayerDeckSubmission(activeDeckEntry.deck));
    }
  };

  const handleApplyServerUrl = () => {
    const trimmed = serverUrlInput.trim();
    setMultiplayerServerUrlOverride(trimmed || null);
    setServerUrl(getMultiplayerServerUrl());
    setShowServerSettings(false);
  };

  const handleReconnect = () => {
    if (!hasEnteredLobby) return;
    lobbyClient.connect({
      serverUrl,
      displayName: playerName.trim(),
      deck: activeDeckEntry ? toMultiplayerDeckSubmission(activeDeckEntry.deck) : null,
    });
  };

  useEffect(() => {
    setDismissedErrorText(null);
  }, [lobbyState.lastError]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    if (chatStickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      chatScrollTopRef.current = el.scrollTop;
    }
  }, [lobbyState.feed]);

  useEffect(() => {
    if (rightTab !== 'LOBBY') return;
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = chatStickToBottomRef.current ? el.scrollHeight : chatScrollTopRef.current;
  }, [rightTab]);

  const handleSendChat = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isConnected) return;
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    lobbyClient.sendChat(trimmed);
    setChatInput('');
  };

  const isConnected = lobbyState.connectionStatus === 'CONNECTED';
  const canPlayOnline = isConnected && Boolean(activeDeckEntry?.validation.valid);

  return (
    <div className="relative flex-1 min-h-[calc(100vh-53px)] text-slate-100 flex flex-col">
      {/* Subtle Animated Atmospheric Background */}
      <OnlineArenaBackdrop />

      <div
        className={`relative z-10 flex-1 flex flex-col justify-center px-4 sm:px-6 ${
          hasEnteredLobby ? 'py-4 sm:py-5' : 'py-3 sm:py-4'
        }`}
      >
        {!hasEnteredLobby ? (
          /* ================================================================
             STAGE 1: WELCOMING CHECK-IN GATE (Display Name + Deck Required)
             ================================================================ */
          <div className="max-w-xl w-full mx-auto space-y-3.5">
            <div className="text-center space-y-1">
              <BookingWarsOnlineLogo size="lg" className="scale-[0.82] -my-2.5" />
              <p className="text-xs sm:text-sm text-amber-100/85 font-medium tracking-wide">
                Pull up a chair at the Booking Centre counter.
              </p>
            </div>

            {resumableMatchSession && (
              <ArenaPanel
                variant="glass"
                padding="sm"
                className="border-emerald-400/50 bg-emerald-950/35 backdrop-blur-md"
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 px-1">
                  <div className="text-xs text-slate-100">
                    <span className="font-bold text-emerald-300 uppercase tracking-wider mr-1.5">
                      Match in progress:
                    </span>
                    vs <span className="font-bold text-amber-200">{resumableMatchSession.opponentName}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ArenaButton
                      variant="primary"
                      size="sm"
                      onClick={() => onResumeOnlineMatch(resumableMatchSession)}
                      leftIcon={<Play className="w-3.5 h-3.5" />}
                    >
                      Rejoin
                    </ArenaButton>
                    <ArenaButton variant="utility" size="sm" onClick={onDismissResumableMatch}>
                      Dismiss
                    </ArenaButton>
                  </div>
                </div>
              </ArenaPanel>
            )}

            <ArenaPanel
              variant="glass"
              padding="sm"
              data-testid="mp-checkin-card"
              className="p-4 sm:p-5 border-amber-400/35 bg-slate-950/70 backdrop-blur-xl shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
            >
              <form onSubmit={handleEnterLobby} className="space-y-3.5">
                {/* 1. Operator Account Identity Gate */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="mp-callsign-input"
                      className="text-xs font-black uppercase tracking-wider text-amber-200 flex items-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-amber-400" />
                      <span>Operator Tag</span>
                    </label>
                    {isSignedIn && accountSnap.profile ? (
                      <div className="flex items-center gap-2">
                        {accountSnap.topBadge && (
                          <TopFiveBadgePlaque badge={accountSnap.topBadge} compact />
                        )}
                        <button
                          type="button"
                          onClick={() => void accountClient.logout()}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-amber-200 transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" />
                          <span>Switch Operator</span>
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-300/80">
                        Account required
                      </span>
                    )}
                  </div>

                  {isSignedIn && accountSnap.profile ? (
                    <div className="space-y-1.5">
                      <div className="relative">
                        <input
                          id="mp-callsign-input"
                          data-testid="mp-callsign-input"
                          type="text"
                          readOnly
                          value={accountSnap.profile.displayTag}
                          className="w-full rounded-xl bg-slate-900/90 border border-amber-500/45 px-4 py-2.5 text-sm font-bold text-amber-100 focus:outline-none cursor-default"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-emerald-300 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Rating {accountSnap.profile.rating}</span>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-amber-500/35 bg-slate-900/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-slate-300 leading-relaxed">
                        Sign in or create an Operator Tag to enter the Global Online Lobby and track
                        your rating.
                      </div>
                      <ArenaButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        data-testid="mp-open-auth-btn"
                        onClick={triggerAuthModal}
                        leftIcon={<LogIn className="w-3.5 h-3.5" />}
                        className="shrink-0"
                      >
                        Sign In / Create Account
                      </ArenaButton>
                    </div>
                  )}
                </div>

                {/* 2. Visual Deck Picker */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      <span>Choose Your Deck</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('DECK_BUILDER')}
                      className="text-[11px] font-bold text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
                    >
                      Build New Deck
                    </button>
                  </div>

                  <div
                    data-testid="mp-deck-picker"
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 sm:max-h-48 overflow-y-auto pr-1"
                  >
                    {deckEntries.map((entry) => {
                      const isSelected = activeDeckEntry?.id === entry.id;
                      const isValid = entry.validation.valid;
                      return (
                        <div key={entry.id} className="relative">
                          <button
                            type="button"
                            disabled={!isValid}
                            data-testid={`mp-deck-card-${entry.id}`}
                            aria-pressed={isSelected}
                            onClick={() => setSelectedDeckId(entry.id)}
                            className={`group w-full relative text-left rounded-xl border p-2 flex items-center gap-2 transition-all ${
                              !isValid
                                ? 'bg-slate-900/40 border-slate-800/70 opacity-50 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-amber-500/18 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.2)] cursor-pointer'
                                  : 'bg-slate-900/75 border-slate-700/80 hover:border-amber-400/60 hover:bg-slate-900 cursor-pointer'
                            }`}
                          >
                            <div className="w-9 h-11 rounded-lg overflow-hidden bg-slate-800 border border-amber-500/30 shrink-0 flex items-center justify-center">
                              {entry.artworkUrl ? (
                                <img
                                  src={entry.artworkUrl}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Layers className="w-4 h-4 text-amber-300/70" />
                              )}
                            </div>

                            <div
                              className={`min-w-0 flex-1 ${
                                entry.isRandom && isSelected ? 'pr-14' : ''
                              }`}
                            >
                              <div className="text-xs font-bold text-slate-100 truncate">
                                {entry.deck.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {isValid
                                  ? entry.validation.supervisorName || 'Online Legal'
                                  : 'Offline / Custom Cards'}
                              </div>
                            </div>

                            {isSelected && isValid && !entry.isRandom && (
                              <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            )}
                            {isSelected && isValid && entry.isRandom && (
                              <span className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 self-start">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </button>

                          {entry.isRandom && isSelected && (
                            <button
                              type="button"
                              data-testid="mp-reroll-random-deck-btn"
                              aria-label="Re-roll Random Roster"
                              title="Re-roll Random Roster"
                              onClick={() => setRandomDeckSeed(Date.now())}
                              className="absolute right-2 bottom-2 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-[10px] font-bold text-amber-200 hover:text-amber-100 transition-colors cursor-pointer"
                            >
                              <RefreshCw className="w-2.5 h-2.5" />
                              <span>Re-roll</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Enter Button */}
                <div className="space-y-2 pt-1">
                  <ArenaButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    disabled={!canEnterLobbyGate}
                    data-testid="mp-enter-lobby-btn"
                    leftIcon={<Swords className="w-4 h-4" />}
                  >
                    ENTER ONLINE LOBBY
                  </ArenaButton>
                  {!isSignedIn ? (
                    <p
                      data-testid="mp-checkin-hint"
                      className="text-center text-[11px] text-amber-200/80"
                    >
                      Sign in with your Operator Tag above to enter the online lobby.
                    </p>
                  ) : (
                    checkInStatus.reason && (
                      <p
                        data-testid="mp-checkin-hint"
                        className="text-center text-[11px] text-amber-200/80"
                      >
                        {checkInStatus.reason}
                      </p>
                    )
                  )}
                </div>
              </form>
            </ArenaPanel>
          </div>
        ) : (
          /* ================================================================
             STAGE 2: UNCLUTTERED GLOBAL LOBBY + WAITING CARD GAME
             ================================================================ */
          <div data-testid="mp-lobby-view" className="max-w-5xl w-full mx-auto space-y-4">
            {/* Compact Top Lounge Bar */}
            <ArenaPanel
              variant="glass"
              padding="sm"
              className="border-amber-500/30 bg-slate-950/65 backdrop-blur-xl px-4 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <BookingWarsOnlineLogo size="sm" />

                <div className="flex flex-wrap items-center gap-2">
                  {/* Operator Pill (Edit returns to Check-In) */}
                  <button
                    type="button"
                    data-testid="mp-edit-profile-btn"
                    onClick={() => setHasEnteredLobby(false)}
                    title="Change deck or switch operator"
                    className="px-3 py-1.5 rounded-full bg-slate-900/85 hover:bg-slate-800 border border-amber-500/35 text-xs flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span className="font-bold text-amber-100">{effectiveDisplayName.trim()}</span>
                    {accountSnap.topBadge && (
                      <TopFiveBadgePlaque badge={accountSnap.topBadge} compact />
                    )}
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-300 truncate max-w-[140px]">
                      {activeDeckEntry?.deck.name}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-amber-300">Edit</span>
                  </button>

                  {/* Calm Connection Status Pill */}
                  <div
                    data-testid="mp-connection-badge"
                    className={`px-3 py-1.5 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 ${
                      isConnected
                        ? 'bg-emerald-950/55 border-emerald-500/45 text-emerald-200'
                        : lobbyState.connectionStatus === 'CONNECTING'
                          ? 'bg-amber-950/55 border-amber-500/45 text-amber-200'
                          : 'bg-slate-900/90 border-slate-700 text-slate-300'
                    }`}
                  >
                    {isConnected ? (
                      <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                    ) : lobbyState.connectionStatus === 'CONNECTING' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                    ) : (
                      <WifiOff className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>
                      {isConnected
                        ? `Online · ${lobbyState.players.length} at Counter`
                        : lobbyState.connectionStatus === 'CONNECTING'
                          ? 'Connecting...'
                          : 'Server Resting'}
                    </span>
                  </div>

                  {!isConnected && (
                    <button
                      type="button"
                      onClick={handleReconnect}
                      aria-label="Retry connection"
                      className="px-2.5 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-[11px] font-bold text-amber-200 flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowServerSettings((v) => !v)}
                    aria-label="Server endpoint settings"
                    title="Server settings"
                    className="p-1.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-amber-200 transition-colors cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showServerSettings && (
                <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                  <input
                    type="text"
                    value={serverUrlInput}
                    onChange={(e) => setServerUrlInput(e.target.value)}
                    placeholder="wss://booking-wars-arena.booking-wars-arena.workers.dev"
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                  <ArenaButton variant="secondary" size="sm" onClick={handleApplyServerUrl}>
                    Save Endpoint
                  </ArenaButton>
                </div>
              )}
            </ArenaPanel>

            {/* Incoming Challenge Banner */}
            {lobbyState.incomingChallenges.length > 0 && (
              <div className="space-y-2">
                {lobbyState.incomingChallenges.map((chal) => (
                  <ArenaPanel
                    key={chal.challengeId}
                    variant="glass"
                    padding="md"
                    className="border-amber-400/75 bg-amber-950/45 backdrop-blur-md"
                  >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/40">
                          <Swords className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-sm font-black text-amber-100">
                            {chal.fromName} invites you to a match!
                          </div>
                          <div className="text-xs text-amber-200/80">
                            Deck: {chal.fromDeckName}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ArenaButton
                          variant="primary"
                          size="sm"
                          disabled={!activeDeckEntry?.validation.valid}
                          onClick={() =>
                            lobbyClient.respondChallenge(
                              chal.challengeId,
                              true,
                              activeDeckEntry ? toMultiplayerDeckSubmission(activeDeckEntry.deck) : undefined
                            )
                          }
                          leftIcon={<Check className="w-3.5 h-3.5" />}
                        >
                          Accept
                        </ArenaButton>
                        <ArenaButton
                          variant="secondary"
                          size="sm"
                          onClick={() => lobbyClient.respondChallenge(chal.challengeId, false)}
                          leftIcon={<X className="w-3.5 h-3.5" />}
                        >
                          Decline
                        </ArenaButton>
                      </div>
                    </div>
                  </ArenaPanel>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Column: Quick Match + Self-Explanatory Card Flip Waiting Game */}
              <div className="lg:col-span-5 min-w-0 space-y-4">
                <ArenaPanel
                  variant="glass"
                  padding="md"
                  className={`space-y-3 bg-slate-950/65 backdrop-blur-xl transition-all ${
                    isSearching
                      ? 'border-amber-400/80 shadow-[0_0_28px_rgba(245,158,11,0.22)]'
                      : 'border-amber-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>Quick Match</span>
                    </span>
                    {isSearching && (
                      <span className="text-xs font-mono font-bold text-amber-300">
                        {queueSeconds}s
                      </span>
                    )}
                  </div>

                  <ArenaButton
                    variant={isSearching ? 'secondary' : 'primary'}
                    size="lg"
                    fullWidth
                    disabled={!canPlayOnline}
                    onClick={handleToggleQueue}
                    data-testid="mp-quick-match-btn"
                    leftIcon={
                      isSearching ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Swords className="w-4 h-4" />
                      )
                    }
                  >
                    {isSearching ? 'Searching... Click to Cancel' : 'FIND QUICK MATCH'}
                  </ArenaButton>

                  {!isConnected && (
                    <p className="text-[11px] text-slate-400 text-center">
                      {lobbyState.connectionStatus === 'CONNECTING'
                        ? 'Warming up the counter connection...'
                        : 'Waiting for the Arena Server — spin a few reels or flip cards below anytime!'}
                    </p>
                  )}
                </ArenaPanel>

                {/* Waiting Mini-Games Station Frame */}
                <ArenaPanel
                  variant="glass"
                  padding="md"
                  data-testid="mp-waiting-minigame-frame"
                  className="bg-slate-950/65 backdrop-blur-xl border-amber-500/30 space-y-3 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-500/20">
                    <div className="min-w-0">
                      <div className="text-xs font-black uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                        <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Waiting Mini-Games</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        {isSearching
                          ? 'Matchmaking stays active — pass the time or spin for new cards while you wait.'
                          : 'Pass the time while you wait — or spend Shift Tokens to win new cards.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid="mp-minigame-tab-slot"
                        onClick={() => setWaitingMiniGame('SLOT')}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                          waitingMiniGame === 'SLOT'
                            ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                            : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Slot Spin
                      </button>
                      <button
                        type="button"
                        data-testid="mp-minigame-tab-flip"
                        onClick={() => setWaitingMiniGame('FLIP')}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                          waitingMiniGame === 'FLIP'
                            ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                            : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Card Flip
                      </button>
                    </div>
                  </div>
                  {waitingMiniGame === 'SLOT' ? (
                    <WaitingSlotSpinGame
                      deckCards={activeDeckEntry?.deck.cards}
                      onNewHighScore={(score, jackpots) => {
                        void accountClient.reportSlotHighScore(score, jackpots);
                      }}
                      shiftTokens={accountSnap.profile?.shiftTokens ?? 0}
                      isSignedIn={accountSnap.status === 'SIGNED_IN'}
                      prizePoolCards={prizePoolCards}
                      onPrizeSpin={(deckCardIds) => liveCardClient.executeSlotPrizeSpin(deckCardIds)}
                      onTokensUpdated={(rem) => accountClient.updateShiftTokensLocal(rem)}
                      onCardUnlocked={(_card, rem) => {
                        accountClient.updateShiftTokensLocal(rem);
                        void liveCardClient.bootstrapLiveCatalog();
                        void accountClient.refreshProfile();
                      }}
                    />
                  ) : (
                    <WaitingCardFlipGame />
                  )}
                </ArenaPanel>
              </div>

              {/* Right Column: Tabbed Lobby / Leaderboard / Records */}
              <div className="lg:col-span-7 min-w-0">
                <ArenaPanel
                  variant="glass"
                  padding="md"
                  className="bg-slate-950/65 backdrop-blur-xl border-amber-500/30 space-y-4"
                >
                  {/* Right Panel Top Tabs */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="mp-right-tab-lobby"
                        onClick={() => setRightTab('LOBBY')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer ${
                          rightTab === 'LOBBY'
                            ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Lobby ({lobbyState.players.length})</span>
                      </button>

                      <button
                        type="button"
                        data-testid="mp-right-tab-leaderboard"
                        onClick={() => setRightTab('LEADERBOARD')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer ${
                          rightTab === 'LEADERBOARD'
                            ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        <span>Leaderboard</span>
                      </button>

                      <button
                        type="button"
                        data-testid="mp-right-tab-records"
                        onClick={() => setRightTab('RECORDS')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer ${
                          rightTab === 'RECORDS'
                            ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Records</span>
                      </button>
                    </div>

                    {lobbyState.activeMatchCount > 0 && (
                      <span className="text-[11px] font-mono text-emerald-300">
                        {lobbyState.activeMatchCount} live{' '}
                        {lobbyState.activeMatchCount === 1 ? 'match' : 'matches'}
                      </span>
                    )}
                  </div>

                  {lobbyState.lastError && lobbyState.lastError !== dismissedErrorText && (
                    <div
                      role="alert"
                      data-testid="mp-lobby-error-notice"
                      className="rounded-xl border border-rose-500/50 bg-rose-950/45 px-3 py-2 flex items-center justify-between gap-2 text-xs text-rose-100"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                        <span className="truncate sm:whitespace-normal">{lobbyState.lastError}</span>
                      </div>
                      <button
                        type="button"
                        aria-label="Dismiss lobby notice"
                        onClick={() => setDismissedErrorText(lobbyState.lastError)}
                        className="p-1 rounded hover:bg-rose-500/20 text-rose-200 shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {rightTab === 'LEADERBOARD' ? (
                    <LeaderboardPanel
                      currentPlayerId={accountSnap.profile?.playerId ?? null}
                      onSelectOperator={(playerId) => {
                        const onlineMatch =
                          lobbyState.players.find((pl) => pl.playerId === playerId) ?? null;
                        setSelectedProfileTarget({ playerId, onlinePlayer: onlineMatch });
                      }}
                    />
                  ) : rightTab === 'RECORDS' ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-200">
                          Recent Online Shifts
                        </span>
                        <button
                          type="button"
                          onClick={() => void loadMatchRecords()}
                          disabled={recordsLoading}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300 hover:text-amber-200 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${recordsLoading ? 'animate-spin' : ''}`} />
                          <span>Refresh</span>
                        </button>
                      </div>

                      {recordsLoading ? (
                        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                          <span>Loading match ledger...</span>
                        </div>
                      ) : matchRecords.length === 0 ? (
                        <div className="py-10 px-4 rounded-xl border border-slate-800/70 bg-slate-900/40 text-center text-xs text-slate-400">
                          No completed online matches recorded on your account yet.
                        </div>
                      ) : (
                        <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 divide-y divide-slate-800/70 max-h-96 overflow-y-auto">
                          {matchRecords.map((rec) => {
                            const deltaPrefix = rec.ratingDelta > 0 ? '+' : '';
                            return (
                              <div
                                key={rec.matchId}
                                className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase border shrink-0 ${
                                      rec.outcome === 'WIN'
                                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                                        : rec.outcome === 'LOSS'
                                          ? 'bg-rose-500/20 border-rose-400/45 text-rose-300'
                                          : 'bg-slate-800 border-slate-600 text-slate-300'
                                    }`}
                                  >
                                    {rec.outcome}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-slate-400">vs</span>
                                      {rec.opponentPlayerId ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const onlineMatch =
                                              lobbyState.players.find(
                                                (pl) => pl.playerId === rec.opponentPlayerId
                                              ) ?? null;
                                            setSelectedProfileTarget({
                                              playerId: rec.opponentPlayerId,
                                              onlinePlayer: onlineMatch,
                                            });
                                          }}
                                          className="font-bold text-amber-100 hover:text-amber-300 underline decoration-amber-500/40 truncate cursor-pointer"
                                        >
                                          {rec.opponentTag}
                                        </button>
                                      ) : (
                                        <span className="font-bold text-slate-200 truncate">
                                          {rec.opponentTag}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-400 truncate">
                                      {rec.finishReason} · {rec.turns} turns
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0 font-mono">
                                  <div
                                    className={`text-xs font-black ${
                                      rec.ratingDelta > 0
                                        ? 'text-emerald-300'
                                        : rec.ratingDelta < 0
                                          ? 'text-rose-300'
                                          : 'text-slate-400'
                                    }`}
                                  >
                                    {deltaPrefix}
                                    {rec.ratingDelta}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {new Date(rec.endedAt).toLocaleDateString(undefined, {
                                      month: 'short',
                                      day: 'numeric',
                                    })}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : null}

                  {/* Keep Lobby view mounted across tab switches so Lobby Chat scroll position is preserved */}
                  <div className={rightTab === 'LOBBY' ? 'space-y-4' : 'hidden'}>
                      {!isConnected ? (
                        <div className="py-10 px-4 rounded-xl border border-slate-800/70 bg-slate-900/40 text-center space-y-2">
                          <div className="text-sm font-bold text-amber-100">
                            Welcome, {effectiveDisplayName.trim()}!
                          </div>
                          <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">
                            {lobbyState.connectionStatus === 'CONNECTING'
                              ? 'Connecting you to the Booking Centre Global Lobby...'
                              : 'The Arena Server is currently resting. Hit Retry above when ready, or spin a few reels or flip cards on the left.'}
                          </p>
                        </div>
                      ) : otherPlayers.length === 0 ? (
                        <div className="py-10 px-4 rounded-xl border border-slate-800/70 bg-slate-900/40 text-center space-y-2">
                          <div className="text-sm font-bold text-amber-100">
                            Welcome to the Counter, {effectiveDisplayName.trim()}!
                          </div>
                          <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">
                            You&rsquo;re the first operator here. Tap{' '}
                            <span className="text-amber-300 font-semibold">Find Quick Match</span> or
                            spin a few reels or flip cards while another player drops in.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {otherPlayers.map((p) => {
                            const outgoing = lobbyState.outgoingChallenges.find(
                              (c) => c.toClientId === p.clientId
                            );
                            const supArt = p.supervisorCardId
                              ? resolveCardArtwork(p.supervisorCardId)
                              : null;
                            const opponentHasNoDeck =
                              !p.deckName || p.deckName === 'No Deck Selected';
                            const statusBadge =
                              p.status === 'SEARCHING'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                                : p.status === 'IN_MATCH'
                                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/45'
                                  : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45';
                            const statusLabel =
                              p.status === 'SEARCHING'
                                ? 'Searching'
                                : p.status === 'IN_MATCH'
                                  ? 'In Match'
                                  : 'Ready';

                            return (
                              <div
                                key={p.clientId}
                                className="rounded-xl border border-slate-800/90 bg-slate-900/65 px-3 py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-800 border border-amber-500/35 shrink-0 flex items-center justify-center">
                                    {supArt ? (
                                      <img
                                        src={supArt}
                                        alt=""
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <Users className="w-4 h-4 text-amber-300/70" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {p.playerId ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setSelectedProfileTarget({
                                              playerId: p.playerId!,
                                              onlinePlayer: p,
                                            })
                                          }
                                          className="font-bold text-sm text-slate-100 hover:text-amber-300 underline decoration-amber-500/35 truncate cursor-pointer"
                                        >
                                          {p.displayName}
                                        </button>
                                      ) : (
                                        <span className="font-bold text-sm text-slate-100 truncate">
                                          {p.displayName}
                                        </span>
                                      )}
                                      {p.topBadge && (
                                        <TopFiveBadgePlaque badge={p.topBadge} compact />
                                      )}
                                      <span
                                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusBadge}`}
                                      >
                                        {statusLabel}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-400 truncate">
                                      {p.deckName || 'No Deck Selected'}
                                      {typeof p.rating === 'number' ? ` · ${p.rating} pts` : ''}
                                    </div>
                                  </div>
                                </div>

                                <div className="shrink-0">
                                  {outgoing ? (
                                    <ArenaButton
                                      variant="utility"
                                      size="sm"
                                      onClick={() =>
                                        lobbyClient.cancelChallenge(outgoing.challengeId)
                                      }
                                    >
                                      Cancel
                                    </ArenaButton>
                                  ) : (
                                    <span
                                      title={
                                        opponentHasNoDeck
                                          ? 'Waiting for player to select a valid deck'
                                          : p.status === 'IN_MATCH'
                                            ? 'Operator is currently in a match'
                                            : isSearching
                                              ? 'Cancel Quick Match search to send direct challenges'
                                              : `Challenge ${p.displayName}`
                                      }
                                      className="inline-block"
                                    >
                                      <ArenaButton
                                        variant="secondary"
                                        size="sm"
                                        disabled={
                                          !canPlayOnline ||
                                          p.status === 'IN_MATCH' ||
                                          isSearching ||
                                          opponentHasNoDeck
                                        }
                                        onClick={() =>
                                          lobbyClient.sendChallenge(
                                            p.clientId,
                                            toMultiplayerDeckSubmission(activeDeckEntry.deck)
                                          )
                                        }
                                        leftIcon={<Swords className="w-3.5 h-3.5" />}
                                      >
                                        Challenge
                                      </ArenaButton>
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Open Lobby Chat */}
                      <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200/85">
                            <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                            <span>Lobby Chat</span>
                          </div>
                          <span
                            data-testid="mp-chat-char-count"
                            className={`text-[10px] font-mono tabular-nums ${
                              chatInput.length >= LOBBY_CHAT_MAX_CHARS
                                ? 'text-amber-300 font-bold'
                                : 'text-slate-400'
                            }`}
                          >
                            {chatInput.length}/{LOBBY_CHAT_MAX_CHARS}
                          </span>
                        </div>

                        <div
                          ref={chatScrollRef}
                          data-testid="mp-chat-feed"
                          onScroll={(e) => {
                            const el = e.currentTarget;
                            chatScrollTopRef.current = el.scrollTop;
                            const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                            chatStickToBottomRef.current = distFromBottom <= 24;
                          }}
                          className="rounded-xl border border-slate-800/80 bg-slate-900/50 px-3 py-2.5 h-28 overflow-y-auto space-y-1.5 text-xs"
                        >
                          {lobbyState.feed.length === 0 ? (
                            <div className="text-slate-400/80 italic text-[11px]">
                              Say hello to the counter — type a message to everyone in the lobby...
                            </div>
                          ) : (
                            lobbyState.feed.map((item) => (
                              <div key={item.id} className="leading-relaxed break-words">
                                {item.actorName ? (
                                  <>
                                    <span className="font-bold text-amber-300">
                                      {item.actorName}:{' '}
                                    </span>
                                    <span className="text-slate-100">{item.text}</span>
                                  </>
                                ) : (
                                  <span className="text-emerald-300/90 text-[11px]">
                                    • {item.text}
                                  </span>
                                )}
                              </div>
                            ))
                          )}
                        </div>

                        <form onSubmit={handleSendChat} className="flex items-center gap-2">
                          <input
                            type="text"
                            data-testid="mp-chat-input"
                            maxLength={LOBBY_CHAT_MAX_CHARS}
                            disabled={!isConnected}
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder={
                              isConnected
                                ? 'Type a message to everyone in the lobby...'
                                : 'Connect to chat...'
                            }
                            className="flex-1 rounded-xl bg-slate-900/90 border border-amber-500/30 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 disabled:opacity-50"
                          />
                          <button
                            type="submit"
                            data-testid="mp-chat-send-btn"
                            disabled={!isConnected || !chatInput.trim()}
                            aria-label="Send chat message"
                            className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send</span>
                          </button>
                        </form>
                      </div>
                  </div>
                </ArenaPanel>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* Operator Dossier Modal */}
      <OperatorProfileModal
        playerId={selectedProfileTarget?.playerId ?? null}
        currentPlayerId={accountSnap.profile?.playerId ?? null}
        onlinePlayer={selectedProfileTarget?.onlinePlayer ?? null}
        onClose={() => setSelectedProfileTarget(null)}
        onChallenge={(clientId) => {
          if (!canPlayOnline || isSearching || !activeDeckEntry) return;
          lobbyClient.sendChallenge(clientId, toMultiplayerDeckSubmission(activeDeckEntry.deck));
        }}
      />

      {/* Fallback Local Auth Modal when rendered standalone without App.tsx handler */}
      {!onOpenAuthModal && (
        <FirstTimeLoginModal
          isOpen={localAuthModalOpen}
          onClose={() => setLocalAuthModalOpen(false)}
        />
      )}
    </div>
  );
};
