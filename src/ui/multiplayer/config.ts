/**
 * BOOKING WARS — Multiplayer Server Configuration & Session Persistence
 */

import type { PlayerId } from '../../engine/state';
import type { MultiplayerBattlefieldTheme } from '../../../worker/src/protocol';

export const DEFAULT_MULTIPLAYER_SERVER_URL = 'wss://booking-wars-arena.booking-wars-arena.workers.dev';

const SERVER_URL_OVERRIDE_KEY = 'booking_wars_mp_server_url_v1';
const PLAYER_NAME_STORAGE_KEY = 'booking_wars_mp_player_name_v1';
const SELECTED_DECK_STORAGE_KEY = 'booking_wars_mp_selected_deck_v1';
const ACTIVE_MATCH_SESSION_KEY = 'booking_wars_mp_active_match_v1';
const AUTH_SESSION_STORAGE_KEY = 'booking_wars_auth_session_v1';
const AUTH_OFFLINE_DISMISSED_KEY = 'booking_wars_auth_offline_dismissed_v1';

export interface StoredActiveMatchSession {
  matchId: string;
  playerId: PlayerId;
  playerToken: string;
  localPlayerName: string;
  opponentName: string;
  battlefieldTheme: MultiplayerBattlefieldTheme;
  serverUrl: string;
  savedAt: number;
}

export function normalizeWebSocketBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_MULTIPLAYER_SERVER_URL;
  if (trimmed.startsWith('https://')) {
    return `wss://${trimmed.slice('https://'.length)}`;
  }
  if (trimmed.startsWith('http://')) {
    return `ws://${trimmed.slice('http://'.length)}`;
  }
  return trimmed;
}

export function toHttpHealthUrl(wsBaseUrl: string): string {
  const normalized = normalizeWebSocketBaseUrl(wsBaseUrl);
  if (normalized.startsWith('wss://')) {
    return `https://${normalized.slice('wss://'.length)}/health`;
  }
  if (normalized.startsWith('ws://')) {
    return `http://${normalized.slice('ws://'.length)}/health`;
  }
  return `${normalized}/health`;
}

export function getArenaHttpBaseUrl(): string {
  const normalized = normalizeWebSocketBaseUrl(getMultiplayerServerUrl()).replace(/\/+$/, '');
  if (normalized.startsWith('wss://')) {
    return `https://${normalized.slice('wss://'.length)}`;
  }
  if (normalized.startsWith('ws://')) {
    return `http://${normalized.slice('ws://'.length)}`;
  }
  return normalized;
}

export function getMultiplayerServerUrl(): string {
  try {
    if (typeof window !== 'undefined' && window.location) {
      const mpParam = new URLSearchParams(window.location.search).get('mp');
      if (mpParam && mpParam.trim()) {
        return normalizeWebSocketBaseUrl(mpParam);
      }
    }
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      const stored = globalThis.localStorage.getItem(SERVER_URL_OVERRIDE_KEY);
      if (stored && stored.trim()) {
        return normalizeWebSocketBaseUrl(stored);
      }
    }
  } catch {
    // Ignore storage restriction
  }
  return DEFAULT_MULTIPLAYER_SERVER_URL;
}

export function setMultiplayerServerUrlOverride(url: string | null): void {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      if (!url || !url.trim() || normalizeWebSocketBaseUrl(url) === DEFAULT_MULTIPLAYER_SERVER_URL) {
        globalThis.localStorage.removeItem(SERVER_URL_OVERRIDE_KEY);
      } else {
        globalThis.localStorage.setItem(SERVER_URL_OVERRIDE_KEY, normalizeWebSocketBaseUrl(url));
      }
    }
  } catch {
    // Ignore
  }
}

export function getStoredPlayerName(): string {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      const val = globalThis.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
      if (val && val.trim()) return val.trim().slice(0, 24);
    }
  } catch {
    // Ignore
  }
  return 'Booking Operator';
}

export function getStoredPlayerNameOrEmpty(): string {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      const val = globalThis.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
      if (val && val.trim()) return val.trim().slice(0, 24);
    }
  } catch {
    // Ignore
  }
  return '';
}

export function validateOnlineCheckIn(params: {
  displayName: string;
  hasValidDeck: boolean;
}): { canEnter: boolean; reason: string | null } {
  const trimmed = typeof params.displayName === 'string' ? params.displayName.trim() : '';
  if (trimmed.length < 2) {
    return {
      canEnter: false,
      reason: 'Enter a display name (at least 2 characters) to check in.',
    };
  }
  if (trimmed.length > 24) {
    return {
      canEnter: false,
      reason: 'Display name must be 24 characters or fewer.',
    };
  }
  if (!params.hasValidDeck) {
    return {
      canEnter: false,
      reason: 'Select an online-legal 30-card deck to continue.',
    };
  }
  return { canEnter: true, reason: null };
}

export function setStoredPlayerName(name: string): void {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      const trimmed = name.trim().slice(0, 24);
      if (trimmed) {
        globalThis.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, trimmed);
      }
    }
  } catch {
    // Ignore
  }
}

export function getStoredMultiplayerDeckId(): string | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage.getItem(SELECTED_DECK_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
  return null;
}

export function setStoredMultiplayerDeckId(deckId: string): void {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      globalThis.localStorage.setItem(SELECTED_DECK_STORAGE_KEY, deckId);
    }
  } catch {
    // Ignore
  }
}

export function saveActiveMatchSession(session: StoredActiveMatchSession): void {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
      globalThis.sessionStorage.setItem(ACTIVE_MATCH_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore
  }
}

export function loadActiveMatchSession(): StoredActiveMatchSession | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
      const raw = globalThis.sessionStorage.getItem(ACTIVE_MATCH_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredActiveMatchSession;
      if (!parsed || !parsed.matchId || !parsed.playerToken) return null;
      // Expire local resume hint after 2 hours
      if (Date.now() - (parsed.savedAt || 0) > 2 * 60 * 60 * 1000) {
        globalThis.sessionStorage.removeItem(ACTIVE_MATCH_SESSION_KEY);
        return null;
      }
      return parsed;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function clearActiveMatchSession(): void {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
      globalThis.sessionStorage.removeItem(ACTIVE_MATCH_SESSION_KEY);
    }
  } catch {
    // Ignore
  }
}

export function loadAuthSessionToken(): string | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      const raw = globalThis.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
      if (raw && raw.trim()) {
        return raw.trim();
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

export function saveAuthSessionToken(token: string | null): void {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      if (!token || !token.trim()) {
        globalThis.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      } else {
        globalThis.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, token.trim());
      }
    }
  } catch {
    // Ignore
  }
}

export function isAuthOfflineDismissed(): boolean {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage.getItem(AUTH_OFFLINE_DISMISSED_KEY) === '1';
    }
  } catch {
    // Ignore
  }
  return false;
}

export function setAuthOfflineDismissed(dismissed: boolean): void {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      if (dismissed) {
        globalThis.localStorage.setItem(AUTH_OFFLINE_DISMISSED_KEY, '1');
      } else {
        globalThis.localStorage.removeItem(AUTH_OFFLINE_DISMISSED_KEY);
      }
    }
  } catch {
    // Ignore
  }
}
