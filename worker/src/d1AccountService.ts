/**
 * BOOKING WARS — Cloudflare D1 Account, Auth, Cloud Save, Leaderboard & Match Record Service
 *
 * Uses zero external npm dependencies (Web Crypto API PBKDF2-SHA256 + SHA-256).
 */

import {
  getTopFiveLeaderboardBadge,
  type AdminMetaInsights,
  type AdminPlayerDetail,
  type AdminPlayerRow,
  type AdminSessionLogEntry,
  type AdminTelemetryOverview,
  type AdminTelemetryResponse,
  type CloudSaveEnvelope,
  type LeaderboardEntry,
  type LiveLobbyPresenceEntry,
  type MatchRecordSummary,
  type PlayerAccountProfile,
  type PostMatchRatingSummary,
} from './protocol.js';

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const SESSION_TOKEN_BYTES = 32;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const MAX_CLOUD_SAVE_BYTES = 262_144;
const ELO_K_FACTOR = 24;
const ELO_FLOOR = 100;
const MAX_SLOT_SCORE = 50_000;
const MAX_SLOT_JACKPOTS = 5_000;
const MIN_SESSION_SECONDS = 5;
const MAX_SESSION_SECONDS = 14_400;
const DAY_MS = 24 * 60 * 60 * 1000;

const RECOVERY_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TAG_REGEX = /^[A-Za-z0-9 _-]+$/;
const PIN_REGEX = /^\d{4}$/;

const textEncoder = new TextEncoder();

interface PlayerRow {
  player_id: string;
  display_tag: string;
  tag_normalized: string;
  pin_hash: string;
  pin_salt: string;
  recovery_hash: string | null;
  failed_attempts: number;
  locked_until: number;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  current_streak: number;
  best_streak: number;
  favorite_supervisor_id: string | null;
  slot_high_score: number;
  slot_jackpots: number;
  created_at: number;
  last_seen_at: number;
  total_online_seconds?: number;
  session_count?: number;
  last_session_seconds?: number;
  story_encounters_cleared?: number;
  story_highest_stage?: number;
  saved_deck_count?: number;
  secret_cards_count?: number;
  last_activity?: string | null;
  shift_tokens?: number;
}

interface MatchRecordRow {
  match_id: string;
  p1_id: string;
  p2_id: string;
  p1_tag: string;
  p2_tag: string;
  winner_id: string | null;
  finish_reason: string;
  turns: number;
  p1_rating_delta: number;
  p2_rating_delta: number;
  p1_supervisor_id: string | null;
  p2_supervisor_id: string | null;
  ended_at: number;
}

export interface NormalizedTagResult {
  valid: boolean;
  displayTag: string;
  tagNormalized: string;
  error?: string;
}

export interface TagAvailabilityResult {
  valid: boolean;
  available: boolean;
  displayTag: string;
  error?: string;
}

export type AuthFailure = {
  ok: false;
  status: number;
  code: string;
  error: string;
  lockedUntil?: number;
  retryAfterSec?: number;
};

export type RegisterResult =
  | AuthFailure
  | {
      ok: true;
      sessionToken: string;
      recoveryCode: string;
      profile: PlayerAccountProfile;
      rank: number | null;
      topBadge: string | null;
      saveSynced: boolean;
    };

export type LoginResult =
  | AuthFailure
  | {
      ok: true;
      sessionToken: string;
      profile: PlayerAccountProfile;
      rank: number | null;
      topBadge: string | null;
      cloudSave: CloudSaveEnvelope | null;
    };

export type RecoverResult =
  | AuthFailure
  | {
      ok: true;
      sessionToken: string;
      recoveryCode: string;
      profile: PlayerAccountProfile;
      rank: number | null;
      topBadge: string | null;
      cloudSave: CloudSaveEnvelope | null;
    };

export interface ResolvedSession {
  profile: PlayerAccountProfile;
  rank: number | null;
  topBadge: string | null;
}

export interface LeaderboardResult {
  mode: 'pvp' | 'slot';
  entries: LeaderboardEntry[];
  selfStanding: LeaderboardEntry | null;
}

export interface PublicPlayerProfileResult {
  profile: PlayerAccountProfile;
  rank: number | null;
  topBadge: string | null;
  recentMatches: MatchRecordSummary[];
}

export interface RecordCompletedMatchParams {
  matchId: string;
  p1: {
    accountId?: string;
    name: string;
    supervisorId?: string | null;
  };
  p2: {
    accountId?: string;
    name: string;
    supervisorId?: string | null;
  };
  winner: 'p1' | 'p2' | null;
  finishReason: string;
  turns: number;
  endedAt?: number;
}

export function normalizeGameTag(raw: unknown): NormalizedTagResult {
  if (typeof raw !== 'string') {
    return {
      valid: false,
      displayTag: '',
      tagNormalized: '',
      error: 'Game Tag must be 3–18 characters.',
    };
  }
  const displayTag = raw.trim().replace(/\s+/g, ' ');
  if (displayTag.length < 3 || displayTag.length > 18) {
    return {
      valid: false,
      displayTag,
      tagNormalized: displayTag.toLowerCase(),
      error: 'Game Tag must be 3–18 characters.',
    };
  }
  if (!TAG_REGEX.test(displayTag)) {
    return {
      valid: false,
      displayTag,
      tagNormalized: displayTag.toLowerCase(),
      error: 'Game Tag may only use letters, numbers, spaces, hyphens, or underscores.',
    };
  }
  return {
    valid: true,
    displayTag,
    tagNormalized: displayTag.toLowerCase(),
  };
}

export function validateFourDigitPin(pin: unknown): pin is string {
  return typeof pin === 'string' && PIN_REGEX.test(pin);
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function pbkdf2HashHex(secret: string, saltHex: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  return bytesToHex(new Uint8Array(digest));
}

function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    const ab = i < aBytes.length ? aBytes[i] : 0;
    const bb = i < bBytes.length ? bBytes[i] : 0;
    diff |= ab ^ bb;
  }
  return diff === 0;
}

export function verifyAdminKey(
  provided: string | null,
  expected: string | undefined
): boolean {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  if (!provided || !expected) return false;
  return constantTimeEqual(provided, expected);
}

function generateRecoveryCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += RECOVERY_CHARSET[bytes[i] % RECOVERY_CHARSET.length];
    part2 += RECOVERY_CHARSET[bytes[i + 4] % RECOVERY_CHARSET.length];
  }
  return `BW-${part1}-${part2}`;
}

async function hashRecoveryCode(code: string): Promise<string> {
  const saltHex = randomHex(SALT_BYTES);
  const hashHex = await pbkdf2HashHex(code, saltHex);
  return `${saltHex}:${hashHex}`;
}

async function verifyRecoveryCode(code: string, storedComposite: string | null): Promise<boolean> {
  if (!storedComposite) return false;
  const idx = storedComposite.indexOf(':');
  if (idx <= 0) return false;
  const saltHex = storedComposite.slice(0, idx);
  const expectedHashHex = storedComposite.slice(idx + 1);
  if (!saltHex || !expectedHashHex) return false;
  const actualHashHex = await pbkdf2HashHex(code, saltHex);
  return constantTimeEqual(actualHashHex, expectedHashHex);
}

function rowToProfile(row: PlayerRow): PlayerAccountProfile {
  return {
    playerId: row.player_id,
    displayTag: row.display_tag,
    rating: Number(row.rating),
    wins: Number(row.wins),
    losses: Number(row.losses),
    draws: Number(row.draws),
    currentStreak: Number(row.current_streak),
    bestStreak: Number(row.best_streak),
    favoriteSupervisorId: row.favorite_supervisor_id ?? null,
    slotHighScore: Number(row.slot_high_score),
    slotJackpots: Number(row.slot_jackpots),
    shiftTokens: Number(row.shift_tokens ?? 0),
    createdAt: Number(row.created_at),
    lastSeenAt: Number(row.last_seen_at),
  };
}

function computeWinRate(wins: number, losses: number, draws: number): number {
  const total = wins + losses + draws;
  if (total <= 0) return 0;
  return Math.round((wins / total) * 1000) / 10;
}

function rowToLeaderboardEntry(
  row: PlayerRow,
  rank: number,
  topBadge: string | null
): LeaderboardEntry {
  const wins = Number(row.wins);
  const losses = Number(row.losses);
  const draws = Number(row.draws);
  return {
    rank,
    topBadge,
    playerId: row.player_id,
    displayTag: row.display_tag,
    rating: Number(row.rating),
    wins,
    losses,
    draws,
    winRate: computeWinRate(wins, losses, draws),
    currentStreak: Number(row.current_streak),
    bestStreak: Number(row.best_streak),
    favoriteSupervisorId: row.favorite_supervisor_id ?? null,
    slotHighScore: Number(row.slot_high_score),
    slotJackpots: Number(row.slot_jackpots),
  };
}

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toLowerCase().includes('unique constraint');
}

function normalizeSaveEnvelope(raw: unknown): CloudSaveEnvelope | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const asNullableString = (v: unknown): string | null =>
    typeof v === 'string' ? v : null;

  return {
    schemaVersion: 1,
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now(),
    storyProgressRaw: asNullableString(obj.storyProgressRaw),
    savedDecksRaw: asNullableString(obj.savedDecksRaw),
    secretCardsRaw: asNullableString(obj.secretCardsRaw),
    settingsRaw: asNullableString(obj.settingsRaw),
    openingIntroSeenRaw: asNullableString(obj.openingIntroSeenRaw),
    selectedMpDeckId: asNullableString(obj.selectedMpDeckId),
  };
}

async function createSessionForPlayer(
  db: D1Database,
  playerId: string,
  now: number
): Promise<string> {
  const sessionToken = randomHex(SESSION_TOKEN_BYTES);
  const tokenHash = await sha256Hex(sessionToken);
  const expiresAt = now + SESSION_TTL_MS;
  await db
    .prepare(
      'INSERT INTO sessions (token_hash, player_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
    )
    .bind(tokenHash, playerId, expiresAt, now)
    .run();
  return sessionToken;
}

export async function getPlayerPvpRank(
  db: D1Database,
  playerId: string
): Promise<number | null> {
  const player = await db
    .prepare('SELECT rating, wins, created_at FROM players WHERE player_id = ?')
    .bind(playerId)
    .first<{ rating: number; wins: number; created_at: number }>();
  if (!player) return null;

  const res = await db
    .prepare(
      `SELECT COUNT(*) + 1 AS rank
       FROM players
       WHERE rating > ?
          OR (rating = ? AND wins > ?)
          OR (rating = ? AND wins = ? AND created_at < ?)`
    )
    .bind(
      player.rating,
      player.rating,
      player.wins,
      player.rating,
      player.wins,
      player.created_at
    )
    .first<{ rank: number }>();

  return res ? Number(res.rank) : 1;
}

async function getPlayerSlotRank(
  db: D1Database,
  playerId: string
): Promise<number | null> {
  const player = await db
    .prepare(
      'SELECT slot_high_score, slot_jackpots, rating, created_at FROM players WHERE player_id = ?'
    )
    .bind(playerId)
    .first<{
      slot_high_score: number;
      slot_jackpots: number;
      rating: number;
      created_at: number;
    }>();
  if (!player) return null;

  const res = await db
    .prepare(
      `SELECT COUNT(*) + 1 AS rank
       FROM players
       WHERE slot_high_score > ?
          OR (slot_high_score = ? AND slot_jackpots > ?)
          OR (slot_high_score = ? AND slot_jackpots = ? AND rating > ?)
          OR (slot_high_score = ? AND slot_jackpots = ? AND rating = ? AND created_at < ?)`
    )
    .bind(
      player.slot_high_score,
      player.slot_high_score,
      player.slot_jackpots,
      player.slot_high_score,
      player.slot_jackpots,
      player.rating,
      player.slot_high_score,
      player.slot_jackpots,
      player.rating,
      player.created_at
    )
    .first<{ rank: number }>();

  return res ? Number(res.rank) : 1;
}

export async function checkTagAvailability(
  db: D1Database,
  rawTag: unknown
): Promise<TagAvailabilityResult> {
  const norm = normalizeGameTag(rawTag);
  if (!norm.valid) {
    return {
      valid: false,
      available: false,
      displayTag: norm.displayTag,
      error: norm.error,
    };
  }
  const existing = await db
    .prepare('SELECT player_id FROM players WHERE tag_normalized = ?')
    .bind(norm.tagNormalized)
    .first<{ player_id: string }>();

  return {
    valid: true,
    available: !existing,
    displayTag: norm.displayTag,
    ...(existing ? { error: 'That Game Tag is already taken.' } : {}),
  };
}

export async function registerPlayer(
  db: D1Database,
  input: {
    displayTag: unknown;
    pin: unknown;
    initialSave?: unknown;
  }
): Promise<RegisterResult> {
  const norm = normalizeGameTag(input.displayTag);
  if (!norm.valid) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_TAG',
      error: norm.error || 'Invalid Game Tag.',
    };
  }
  if (!validateFourDigitPin(input.pin)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PIN',
      error: 'PIN must be exactly 4 numeric digits.',
    };
  }

  const existing = await db
    .prepare('SELECT player_id FROM players WHERE tag_normalized = ?')
    .bind(norm.tagNormalized)
    .first<{ player_id: string }>();
  if (existing) {
    return {
      ok: false,
      status: 409,
      code: 'TAG_TAKEN',
      error: 'That Game Tag is already taken.',
    };
  }

  const now = Date.now();
  const playerId = crypto.randomUUID();
  const pinSalt = randomHex(SALT_BYTES);
  const pinHash = await pbkdf2HashHex(input.pin, pinSalt);
  const recoveryCode = generateRecoveryCode();
  const recoveryHash = await hashRecoveryCode(recoveryCode);

  try {
    await db
      .prepare(
        `INSERT INTO players (
          player_id, display_tag, tag_normalized, pin_hash, pin_salt, recovery_hash,
          failed_attempts, locked_until, rating, wins, losses, draws,
          current_streak, best_streak, favorite_supervisor_id,
          slot_high_score, slot_jackpots, created_at, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 1000, 0, 0, 0, 0, 0, NULL, 0, 0, ?, ?)`
      )
      .bind(
        playerId,
        norm.displayTag,
        norm.tagNormalized,
        pinHash,
        pinSalt,
        recoveryHash,
        now,
        now
      )
      .run();
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return {
        ok: false,
        status: 409,
        code: 'TAG_TAKEN',
        error: 'That Game Tag is already taken.',
      };
    }
    throw err;
  }

  let saveSynced = false;
  if (input.initialSave !== undefined && input.initialSave !== null) {
    const saveRes = await upsertPlayerSave(db, playerId, input.initialSave);
    saveSynced = saveRes.ok;
  }

  await grantDailyCheckInTokenIfEligible(db, playerId);

  const sessionToken = await createSessionForPlayer(db, playerId, now);
  const playerRow = await db
    .prepare('SELECT * FROM players WHERE player_id = ?')
    .bind(playerId)
    .first<PlayerRow>();

  const profile = rowToProfile(playerRow!);
  const rank = await getPlayerPvpRank(db, playerId);
  const topBadge = getTopFiveLeaderboardBadge(rank);

  return {
    ok: true,
    sessionToken,
    recoveryCode,
    profile,
    rank,
    topBadge,
    saveSynced,
  };
}

export async function loginPlayer(
  db: D1Database,
  input: { displayTag: unknown; pin: unknown }
): Promise<LoginResult> {
  const norm = normalizeGameTag(input.displayTag);
  if (!norm.valid) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_TAG',
      error: norm.error || 'Invalid Game Tag.',
    };
  }
  if (!validateFourDigitPin(input.pin)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PIN',
      error: 'PIN must be exactly 4 numeric digits.',
    };
  }

  const player = await db
    .prepare('SELECT * FROM players WHERE tag_normalized = ?')
    .bind(norm.tagNormalized)
    .first<PlayerRow>();

  if (!player) {
    return {
      ok: false,
      status: 401,
      code: 'INVALID_CREDENTIALS',
      error: 'Invalid Game Tag or PIN.',
    };
  }

  const now = Date.now();
  if (Number(player.locked_until) > now) {
    const retryAfterSec = Math.max(1, Math.ceil((Number(player.locked_until) - now) / 1000));
    return {
      ok: false,
      status: 429,
      code: 'ACCOUNT_LOCKED',
      error: 'Too many failed PIN attempts. Wait 15 minutes or use your Recovery Code.',
      lockedUntil: Number(player.locked_until),
      retryAfterSec,
    };
  }

  const candidateHash = await pbkdf2HashHex(input.pin, player.pin_salt);
  if (!constantTimeEqual(candidateHash, player.pin_hash)) {
    const baseAttempts =
      Number(player.locked_until) > 0 && Number(player.locked_until) <= now
        ? 0
        : Number(player.failed_attempts);
    const nextAttempts = baseAttempts + 1;
    const nextLockedUntil =
      nextAttempts >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_DURATION_MS : 0;

    await db
      .prepare('UPDATE players SET failed_attempts = ?, locked_until = ? WHERE player_id = ?')
      .bind(nextAttempts, nextLockedUntil, player.player_id)
      .run();

    return {
      ok: false,
      status: 401,
      code: 'INVALID_CREDENTIALS',
      error:
        nextLockedUntil > 0
          ? 'Invalid PIN. Account locked for 15 minutes after 5 failed attempts.'
          : 'Invalid Game Tag or PIN.',
      ...(nextLockedUntil > 0 ? { lockedUntil: nextLockedUntil } : {}),
    };
  }

  await db
    .prepare(
      'UPDATE players SET failed_attempts = 0, locked_until = 0, last_seen_at = ? WHERE player_id = ?'
    )
    .bind(now, player.player_id)
    .run();

  await grantDailyCheckInTokenIfEligible(db, player.player_id);

  const sessionToken = await createSessionForPlayer(db, player.player_id, now);
  const updated = await db
    .prepare('SELECT * FROM players WHERE player_id = ?')
    .bind(player.player_id)
    .first<PlayerRow>();

  const profile = rowToProfile(updated ?? player);
  const rank = await getPlayerPvpRank(db, player.player_id);
  const topBadge = getTopFiveLeaderboardBadge(rank);
  const cloudSave = await getPlayerSave(db, player.player_id);

  return {
    ok: true,
    sessionToken,
    profile,
    rank,
    topBadge,
    cloudSave,
  };
}

export async function recoverPlayerPin(
  db: D1Database,
  input: { displayTag: unknown; recoveryCode: unknown; newPin: unknown }
): Promise<RecoverResult> {
  const norm = normalizeGameTag(input.displayTag);
  if (!norm.valid) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_TAG',
      error: norm.error || 'Invalid Game Tag.',
    };
  }
  if (!validateFourDigitPin(input.newPin)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PIN',
      error: 'New PIN must be exactly 4 numeric digits.',
    };
  }
  const normalizedCode =
    typeof input.recoveryCode === 'string' ? input.recoveryCode.trim().toUpperCase() : '';
  if (!normalizedCode) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_RECOVERY',
      error: 'Recovery Code is required.',
    };
  }

  const player = await db
    .prepare('SELECT * FROM players WHERE tag_normalized = ?')
    .bind(norm.tagNormalized)
    .first<PlayerRow>();

  if (!player || !(await verifyRecoveryCode(normalizedCode, player.recovery_hash))) {
    return {
      ok: false,
      status: 401,
      code: 'INVALID_RECOVERY',
      error: 'Invalid Game Tag or Recovery Code.',
    };
  }

  const now = Date.now();
  const nextPinSalt = randomHex(SALT_BYTES);
  const nextPinHash = await pbkdf2HashHex(input.newPin, nextPinSalt);
  const nextRecoveryCode = generateRecoveryCode();
  const nextRecoveryHash = await hashRecoveryCode(nextRecoveryCode);

  await db
    .prepare(
      `UPDATE players
       SET pin_hash = ?, pin_salt = ?, recovery_hash = ?,
           failed_attempts = 0, locked_until = 0, last_seen_at = ?
       WHERE player_id = ?`
    )
    .bind(nextPinHash, nextPinSalt, nextRecoveryHash, now, player.player_id)
    .run();

  // Invalidate existing sessions after PIN recovery
  await db
    .prepare('DELETE FROM sessions WHERE player_id = ?')
    .bind(player.player_id)
    .run();

  await grantDailyCheckInTokenIfEligible(db, player.player_id);

  const sessionToken = await createSessionForPlayer(db, player.player_id, now);
  const updated = await db
    .prepare('SELECT * FROM players WHERE player_id = ?')
    .bind(player.player_id)
    .first<PlayerRow>();

  const profile = rowToProfile(updated ?? player);
  const rank = await getPlayerPvpRank(db, player.player_id);
  const topBadge = getTopFiveLeaderboardBadge(rank);
  const cloudSave = await getPlayerSave(db, player.player_id);

  return {
    ok: true,
    sessionToken,
    recoveryCode: nextRecoveryCode,
    profile,
    rank,
    topBadge,
    cloudSave,
  };
}

export async function resolveSession(
  db: D1Database,
  token: string
): Promise<ResolvedSession | null> {
  if (typeof token !== 'string' || !token.trim()) return null;
  const tokenHash = await sha256Hex(token.trim());
  const now = Date.now();

  const row = await db
    .prepare(
      `SELECT p.*, s.expires_at AS session_expires_at
       FROM sessions s
       JOIN players p ON p.player_id = s.player_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first<PlayerRow & { session_expires_at: number }>();

  if (!row) return null;
  if (Number(row.session_expires_at) <= now) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }

  await db
    .prepare('UPDATE players SET last_seen_at = ? WHERE player_id = ?')
    .bind(now, row.player_id)
    .run();

  const profile = rowToProfile({ ...row, last_seen_at: now });
  const rank = await getPlayerPvpRank(db, row.player_id);
  const topBadge = getTopFiveLeaderboardBadge(rank);

  return { profile, rank, topBadge };
}

export async function logoutSession(db: D1Database, token: string): Promise<void> {
  if (typeof token !== 'string' || !token.trim()) return;
  const tokenHash = await sha256Hex(token.trim());
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
}

export async function getPlayerSave(
  db: D1Database,
  playerId: string
): Promise<CloudSaveEnvelope | null> {
  const row = await db
    .prepare('SELECT payload_json FROM player_saves WHERE player_id = ?')
    .bind(playerId)
    .first<{ payload_json: string }>();
  if (!row) return null;
  try {
    return normalizeSaveEnvelope(JSON.parse(row.payload_json));
  } catch {
    return null;
  }
}

export async function upsertPlayerSave(
  db: D1Database,
  playerId: string,
  envelope: unknown
): Promise<
  | { ok: true; save: CloudSaveEnvelope; updatedAt: number }
  | { ok: false; status: number; code: string; error: string }
> {
  const normalized = normalizeSaveEnvelope(envelope);
  if (!normalized) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_SAVE',
      error: 'Invalid cloud save payload.',
    };
  }

  const payloadJson = JSON.stringify(normalized);
  if (textEncoder.encode(payloadJson).byteLength > MAX_CLOUD_SAVE_BYTES) {
    return {
      ok: false,
      status: 413,
      code: 'SAVE_TOO_LARGE',
      error: 'Cloud save exceeds the 256 KB maximum size.',
    };
  }

  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO player_saves (player_id, payload_json, save_version, updated_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(player_id) DO UPDATE SET
         payload_json = excluded.payload_json,
         save_version = player_saves.save_version + 1,
         updated_at = excluded.updated_at`
    )
    .bind(playerId, payloadJson, now)
    .run();

  const summary = extractSaveTelemetrySummary(normalized);
  await db
    .prepare(
      `UPDATE players
       SET story_encounters_cleared = ?,
           story_highest_stage = ?,
           saved_deck_count = ?,
           secret_cards_count = ?,
           last_seen_at = MAX(last_seen_at, ?)
       WHERE player_id = ?`
    )
    .bind(
      summary.storyEncountersCleared,
      summary.storyHighestStage,
      summary.savedDeckCount,
      summary.secretCardsCount,
      now,
      playerId
    )
    .run();

  return { ok: true, save: normalized, updatedAt: now };
}

export async function getLeaderboard(
  db: D1Database,
  options: { mode: 'pvp' | 'slot'; limit?: number; viewerPlayerId?: string }
): Promise<LeaderboardResult> {
  const mode = options.mode === 'slot' ? 'slot' : 'pvp';
  const rawLimit = Number(options.limit ?? 25);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(100, Math.floor(rawLimit)))
    : 25;

  const orderClause =
    mode === 'slot'
      ? 'ORDER BY slot_high_score DESC, slot_jackpots DESC, rating DESC, created_at ASC'
      : 'ORDER BY rating DESC, wins DESC, created_at ASC';

  const rowsRes = await db
    .prepare(`SELECT * FROM players ${orderClause} LIMIT ?`)
    .bind(limit)
    .all<PlayerRow>();
  const rows = rowsRes.results ?? [];

  // Map Top 5 PvP players so Top 5 badges stay consistent even when viewing Slot leaderboard
  const topFivePvpMap = new Map<string, string>();
  if (mode === 'slot') {
    const topPvp = await db
      .prepare('SELECT player_id FROM players ORDER BY rating DESC, wins DESC, created_at ASC LIMIT 5')
      .all<{ player_id: string }>();
    (topPvp.results ?? []).forEach((r, idx) => {
      const badge = getTopFiveLeaderboardBadge(idx + 1);
      if (badge) topFivePvpMap.set(r.player_id, badge);
    });
  }

  const entries: LeaderboardEntry[] = rows.map((row, idx) => {
    const rank = idx + 1;
    const topBadge =
      mode === 'pvp'
        ? getTopFiveLeaderboardBadge(rank)
        : topFivePvpMap.get(row.player_id) ?? null;
    return rowToLeaderboardEntry(row, rank, topBadge);
  });

  let selfStanding: LeaderboardEntry | null = null;
  if (options.viewerPlayerId) {
    const existing = entries.find((e) => e.playerId === options.viewerPlayerId);
    if (existing) {
      selfStanding = existing;
    } else {
      const viewerRow = await db
        .prepare('SELECT * FROM players WHERE player_id = ?')
        .bind(options.viewerPlayerId)
        .first<PlayerRow>();
      if (viewerRow) {
        const modeRank =
          mode === 'slot'
            ? (await getPlayerSlotRank(db, viewerRow.player_id)) ?? 1
            : (await getPlayerPvpRank(db, viewerRow.player_id)) ?? 1;
        const pvpRank =
          mode === 'pvp' ? modeRank : await getPlayerPvpRank(db, viewerRow.player_id);
        selfStanding = rowToLeaderboardEntry(
          viewerRow,
          modeRank,
          getTopFiveLeaderboardBadge(pvpRank)
        );
      }
    }
  }

  return { mode, entries, selfStanding };
}

export async function getPlayerMatchRecords(
  db: D1Database,
  playerId: string,
  limit = 20
): Promise<MatchRecordSummary[]> {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 20;
  const res = await db
    .prepare(
      `SELECT * FROM match_records
       WHERE p1_id = ? OR p2_id = ?
       ORDER BY ended_at DESC
       LIMIT ?`
    )
    .bind(playerId, playerId, safeLimit)
    .all<MatchRecordRow>();

  return (res.results ?? []).map((row) => {
    const isP1 = row.p1_id === playerId;
    const outcome: 'WIN' | 'LOSS' | 'DRAW' =
      row.winner_id === null
        ? 'DRAW'
        : row.winner_id === playerId
          ? 'WIN'
          : 'LOSS';
    return {
      matchId: row.match_id,
      opponentTag: isP1 ? row.p2_tag : row.p1_tag,
      opponentPlayerId: isP1 ? row.p2_id : row.p1_id,
      outcome,
      finishReason: row.finish_reason,
      turns: Number(row.turns),
      ratingDelta: Number(isP1 ? row.p1_rating_delta : row.p2_rating_delta),
      localSupervisorId: isP1 ? row.p1_supervisor_id : row.p2_supervisor_id,
      opponentSupervisorId: isP1 ? row.p2_supervisor_id : row.p1_supervisor_id,
      endedAt: Number(row.ended_at),
    };
  });
}

export async function getPublicPlayerProfile(
  db: D1Database,
  playerId: string
): Promise<PublicPlayerProfileResult | null> {
  const row = await db
    .prepare('SELECT * FROM players WHERE player_id = ?')
    .bind(playerId)
    .first<PlayerRow>();
  if (!row) return null;

  const profile = rowToProfile(row);
  const rank = await getPlayerPvpRank(db, playerId);
  const topBadge = getTopFiveLeaderboardBadge(rank);
  const recentMatches = await getPlayerMatchRecords(db, playerId, 10);

  return { profile, rank, topBadge, recentMatches };
}

export async function grantDailyCheckInTokenIfEligible(
  db: D1Database,
  playerId: string
): Promise<{ awarded: boolean; shiftTokens: number }> {
  const todayUtc = new Date().toISOString().slice(0, 10);
  const res = await db
    .prepare(
      `UPDATE players
       SET shift_tokens = shift_tokens + 1,
           last_daily_token_day = ?
       WHERE player_id = ?
         AND (last_daily_token_day IS NULL OR last_daily_token_day != ?)`
    )
    .bind(todayUtc, playerId, todayUtc)
    .run();

  const row = await db
    .prepare('SELECT shift_tokens FROM players WHERE player_id = ?')
    .bind(playerId)
    .first<{ shift_tokens: number }>();

  return {
    awarded: (res.meta?.changes ?? 0) === 1,
    shiftTokens: Number(row?.shift_tokens ?? 0),
  };
}

export async function claimStoryVictoryToken(
  db: D1Database,
  playerId: string,
  params: { matchId: unknown; encounterId: unknown }
): Promise<
  | { ok: true; awarded: 0 | 1; shiftTokens: number }
  | { ok: false; status: number; code: string; error: string }
> {
  const cleanMatchId = typeof params.matchId === 'string' ? params.matchId.trim() : '';
  const cleanEncounterId =
    typeof params.encounterId === 'string' ? params.encounterId.trim() : '';
  if (
    !cleanMatchId ||
    cleanMatchId.length > 80 ||
    !cleanEncounterId ||
    cleanEncounterId.length > 80
  ) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_STORY_CLAIM',
      error: 'matchId and encounterId must be 1–80 characters.',
    };
  }

  const now = Date.now();
  const utcNow = new Date(now);
  const utcMidnightMs = Date.UTC(
    utcNow.getUTCFullYear(),
    utcNow.getUTCMonth(),
    utcNow.getUTCDate()
  );

  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM player_token_claims
       WHERE player_id = ? AND source = 'STORY_WIN' AND claimed_at >= ?`
    )
    .bind(playerId, utcMidnightMs)
    .first<{ cnt: number }>();

  if (Number(countRow?.cnt ?? 0) >= 10) {
    const tokenRow = await db
      .prepare('SELECT shift_tokens FROM players WHERE player_id = ?')
      .bind(playerId)
      .first<{ shift_tokens: number }>();
    return {
      ok: true,
      awarded: 0,
      shiftTokens: Number(tokenRow?.shift_tokens ?? 0),
    };
  }

  const claimKey = `story:${playerId}:${cleanMatchId}`;
  const insertRes = await db
    .prepare(
      `INSERT OR IGNORE INTO player_token_claims (
        claim_key, player_id, tokens_awarded, source, claimed_at
      ) VALUES (?, ?, 1, 'STORY_WIN', ?)`
    )
    .bind(claimKey, playerId, now)
    .run();

  const inserted = (insertRes.meta?.changes ?? 0) === 1;
  if (inserted) {
    await db
      .prepare('UPDATE players SET shift_tokens = shift_tokens + 1 WHERE player_id = ?')
      .bind(playerId)
      .run();
  }

  const tokenRow = await db
    .prepare('SELECT shift_tokens FROM players WHERE player_id = ?')
    .bind(playerId)
    .first<{ shift_tokens: number }>();

  return {
    ok: true,
    awarded: inserted ? 1 : 0,
    shiftTokens: Number(tokenRow?.shift_tokens ?? 0),
  };
}

export async function reportSlotHighScore(
  db: D1Database,
  playerId: string,
  score: unknown,
  jackpots: unknown
): Promise<{
  slotHighScore: number;
  slotJackpots: number;
  profile: PlayerAccountProfile | null;
}> {
  const rawScore = Number(score);
  const rawJackpots = Number(jackpots);
  const safeScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(MAX_SLOT_SCORE, Math.floor(rawScore)))
    : 0;
  const safeJackpots = Number.isFinite(rawJackpots)
    ? Math.max(0, Math.min(MAX_SLOT_JACKPOTS, Math.floor(rawJackpots)))
    : 0;

  await db
    .prepare(
      `UPDATE players
       SET slot_high_score = MAX(slot_high_score, ?),
           slot_jackpots = MAX(slot_jackpots, ?),
           last_seen_at = ?
       WHERE player_id = ?`
    )
    .bind(safeScore, safeJackpots, Date.now(), playerId)
    .run();

  const updated = await db
    .prepare('SELECT * FROM players WHERE player_id = ?')
    .bind(playerId)
    .first<PlayerRow>();

  return {
    slotHighScore: updated ? Number(updated.slot_high_score) : safeScore,
    slotJackpots: updated ? Number(updated.slot_jackpots) : safeJackpots,
    profile: updated ? rowToProfile(updated) : null,
  };
}

export async function recordCompletedMatch(
  db: D1Database,
  params: RecordCompletedMatchParams
): Promise<Partial<Record<'p1' | 'p2', PostMatchRatingSummary>> | null> {
  if (!params.matchId) return null;
  if (!params.p1.accountId && !params.p2.accountId) return null;

  const already = await db
    .prepare('SELECT match_id FROM match_records WHERE match_id = ?')
    .bind(params.matchId)
    .first<{ match_id: string }>();
  if (already) return null;

  const p1Row = params.p1.accountId
    ? await db
        .prepare('SELECT * FROM players WHERE player_id = ?')
        .bind(params.p1.accountId)
        .first<PlayerRow>()
    : null;
  const p2Row = params.p2.accountId
    ? await db
        .prepare('SELECT * FROM players WHERE player_id = ?')
        .bind(params.p2.accountId)
        .first<PlayerRow>()
    : null;

  if (!p1Row && !p2Row) return null;

  const endedAt = params.endedAt ?? Date.now();
  const isRated = Boolean(p1Row && p2Row);

  let p1Delta = 0;
  let p2Delta = 0;

  if (isRated && p1Row && p2Row) {
    const r1 = Number(p1Row.rating);
    const r2 = Number(p2Row.rating);
    const expectedP1 = 1 / (1 + Math.pow(10, (r2 - r1) / 400));
    const expectedP2 = 1 - expectedP1;
    const scoreP1 = params.winner === 'p1' ? 1 : params.winner === 'p2' ? 0 : 0.5;
    const scoreP2 = 1 - scoreP1;

    const nextR1 = Math.max(ELO_FLOOR, Math.round(r1 + ELO_K_FACTOR * (scoreP1 - expectedP1)));
    const nextR2 = Math.max(ELO_FLOOR, Math.round(r2 + ELO_K_FACTOR * (scoreP2 - expectedP2)));
    p1Delta = nextR1 - r1;
    p2Delta = nextR2 - r2;
  }

  const updatePlayer = async (
    row: PlayerRow,
    side: 'p1' | 'p2',
    delta: number,
    supervisorId?: string | null
  ) => {
    const won = params.winner === side;
    const draw = params.winner === null;
    const lost = params.winner !== null && params.winner !== side;

    const nextRating = Number(row.rating) + delta;
    const nextWins = Number(row.wins) + (won ? 1 : 0);
    const nextLosses = Number(row.losses) + (lost ? 1 : 0);
    const nextDraws = Number(row.draws) + (draw ? 1 : 0);
    const nextCurrentStreak = won ? Number(row.current_streak) + 1 : 0;
    const nextBestStreak = Math.max(Number(row.best_streak), nextCurrentStreak);
    const nextFavSup = supervisorId ?? row.favorite_supervisor_id ?? null;
    const tokensAwarded = won ? 2 : 1;

    await db
      .prepare(
        `UPDATE players
         SET rating = ?,
             wins = ?,
             losses = ?,
             draws = ?,
             current_streak = ?,
             best_streak = ?,
             favorite_supervisor_id = ?,
             shift_tokens = shift_tokens + ?,
             last_seen_at = ?
         WHERE player_id = ?`
      )
      .bind(
        nextRating,
        nextWins,
        nextLosses,
        nextDraws,
        nextCurrentStreak,
        nextBestStreak,
        nextFavSup,
        tokensAwarded,
        endedAt,
        row.player_id
      )
      .run();

    const tokenRow = await db
      .prepare('SELECT shift_tokens FROM players WHERE player_id = ?')
      .bind(row.player_id)
      .first<{ shift_tokens: number }>();
    const shiftTokensAfter = Number(
      tokenRow?.shift_tokens ?? Number(row.shift_tokens ?? 0) + tokensAwarded
    );

    return {
      ratingBefore: Number(row.rating),
      ratingAfter: nextRating,
      ratingDelta: delta,
      wins: nextWins,
      losses: nextLosses,
      draws: nextDraws,
      currentStreak: nextCurrentStreak,
      bestStreak: nextBestStreak,
      tokensAwarded,
      shiftTokensAfter,
    };
  };

  const p1Updated = p1Row ? await updatePlayer(p1Row, 'p1', p1Delta, params.p1.supervisorId) : null;
  const p2Updated = p2Row ? await updatePlayer(p2Row, 'p2', p2Delta, params.p2.supervisorId) : null;

  const p1Id = p1Row ? p1Row.player_id : `guest:${params.p1.name}`;
  const p2Id = p2Row ? p2Row.player_id : `guest:${params.p2.name}`;
  const p1Tag = p1Row ? p1Row.display_tag : params.p1.name;
  const p2Tag = p2Row ? p2Row.display_tag : params.p2.name;
  const winnerId =
    params.winner === 'p1' ? p1Id : params.winner === 'p2' ? p2Id : null;

  await db
    .prepare(
      `INSERT INTO match_records (
        match_id, p1_id, p2_id, p1_tag, p2_tag, winner_id,
        finish_reason, turns, p1_rating_delta, p2_rating_delta,
        p1_supervisor_id, p2_supervisor_id, ended_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      params.matchId,
      p1Id,
      p2Id,
      p1Tag,
      p2Tag,
      winnerId,
      params.finishReason,
      Math.max(1, Math.floor(Number(params.turns) || 1)),
      p1Delta,
      p2Delta,
      params.p1.supervisorId ?? null,
      params.p2.supervisorId ?? null,
      endedAt
    )
    .run();

  const summaries: Partial<Record<'p1' | 'p2', PostMatchRatingSummary>> = {};

  if (p1Row && p1Updated) {
    const rank = await getPlayerPvpRank(db, p1Row.player_id);
    summaries.p1 = {
      ...p1Updated,
      leaderboardRank: rank,
      topBadge: getTopFiveLeaderboardBadge(rank),
    };
  }
  if (p2Row && p2Updated) {
    const rank = await getPlayerPvpRank(db, p2Row.player_id);
    summaries.p2 = {
      ...p2Updated,
      leaderboardRank: rank,
      topBadge: getTopFiveLeaderboardBadge(rank),
    };
  }

  return summaries;
}

// ============================================================================
// TELEMETRY, SESSION TIME TRACKING & ADMIN ANALYTICS
// ============================================================================

export interface SaveTelemetrySummary {
  storyEncountersCleared: number;
  storyHighestStage: number;
  storyCompletedEncounterIds: string[];
  savedDeckCount: number;
  savedDeckNames: string[];
  secretCardsCount: number;
}

export interface RecordPlayerSessionParams {
  playerId: string;
  source: string;
  startedAt: number;
  endedAt: number;
  lastActivity?: string | null;
}

export interface RecordPlayerSessionResult {
  recorded: boolean;
  durationSeconds: number;
}

interface AdminPlayerDbRow {
  player_id: string;
  display_tag: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  current_streak: number;
  best_streak: number;
  favorite_supervisor_id: string | null;
  slot_high_score: number;
  slot_jackpots: number;
  created_at: number;
  last_seen_at: number;
  total_online_seconds: number;
  session_count: number;
  last_session_seconds: number;
  story_encounters_cleared: number;
  story_highest_stage: number;
  saved_deck_count: number;
  secret_cards_count: number;
  last_activity: string | null;
}

interface AdminSessionLogDbRow {
  id: string;
  source: string;
  started_at: number;
  ended_at: number;
  duration_seconds: number;
}

function safeJsonParse(raw: string | null | undefined): unknown {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function extractStageNumberFromToken(token: string): number {
  const trimmed = token.trim();
  if (!trimmed) return 0;
  const stageMatch = /(?:^|[-_])stage[-_]?0*([1-8])(?:$|[-_])/i.exec(trimmed);
  if (stageMatch) return parseInt(stageMatch[1], 10);

  const encMatch = /(?:^|[-_])s0*([1-8])(?:[-_]?e\d+|[-_]|$)/i.exec(trimmed);
  if (encMatch) return parseInt(encMatch[1], 10);

  const actMatch = /(?:^|[-_])(?:act|chapter)[-_]?0*([1-8])(?:$|[-_])/i.exec(trimmed);
  if (actMatch) return parseInt(actMatch[1], 10);

  return 0;
}

function collectEncounterTokens(val: unknown, target: Set<string>): void {
  if (Array.isArray(val)) {
    for (const item of val) {
      if (typeof item === 'string' && item.trim()) {
        target.add(item.trim());
      }
    }
    return;
  }
  if (val && typeof val === 'object') {
    for (const [key, entry] of Object.entries(val as Record<string, unknown>)) {
      if (entry && key.trim()) {
        target.add(key.trim());
      }
    }
  }
}

function parseStageHintNumber(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  const floored = Math.floor(val);
  return floored >= 1 && floored <= 8 ? floored : 0;
}

function parseStoryTelemetry(storyProgressRaw: string | null | undefined): {
  completedEncounterIds: string[];
  highestStage: number;
} {
  const parsed = safeJsonParse(storyProgressRaw);
  if (!parsed) {
    return { completedEncounterIds: [], highestStage: 0 };
  }

  const encounterSet = new Set<string>();
  let highestStage = 0;

  const inspectRecord = (rec: Record<string, unknown>): void => {
    collectEncounterTokens(rec.completedEncounterIds, encounterSet);
    collectEncounterTokens(rec.completedEncounters, encounterSet);
    collectEncounterTokens(rec.cleared, encounterSet);

    if (Array.isArray(rec.completedStageIds)) {
      for (const stageToken of rec.completedStageIds) {
        if (typeof stageToken === 'string') {
          highestStage = Math.max(highestStage, extractStageNumberFromToken(stageToken));
        }
      }
    }
    if (typeof rec.stageId === 'string') {
      highestStage = Math.max(highestStage, extractStageNumberFromToken(rec.stageId));
    }

    highestStage = Math.max(
      highestStage,
      parseStageHintNumber(rec.highestStage),
      parseStageHintNumber(rec.unlockedStageIndex),
      parseStageHintNumber(rec.stage),
      parseStageHintNumber(rec.chapter)
    );
  };

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim()) {
        const clean = item.trim();
        encounterSet.add(clean);
        highestStage = Math.max(highestStage, extractStageNumberFromToken(clean));
      }
    }
  } else if (typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    inspectRecord(obj);
    if (obj.campaigns && typeof obj.campaigns === 'object' && !Array.isArray(obj.campaigns)) {
      for (const campaignVal of Object.values(obj.campaigns as Record<string, unknown>)) {
        if (campaignVal && typeof campaignVal === 'object' && !Array.isArray(campaignVal)) {
          inspectRecord(campaignVal as Record<string, unknown>);
        }
      }
    }
  }

  const completedEncounterIds = Array.from(encounterSet);
  for (const id of completedEncounterIds) {
    highestStage = Math.max(highestStage, extractStageNumberFromToken(id));
  }

  return {
    completedEncounterIds,
    highestStage: Math.max(0, Math.min(8, highestStage)),
  };
}

function parseSavedDeckNames(savedDecksRaw: string | null | undefined): string[] {
  const parsed = safeJsonParse(savedDecksRaw);
  if (!parsed) return [];

  let candidates: unknown[] = [];
  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.decks)) {
      candidates = obj.decks;
    } else if (obj.decks && typeof obj.decks === 'object') {
      candidates = Object.values(obj.decks as Record<string, unknown>);
    } else if (Array.isArray(obj.savedDecks)) {
      candidates = obj.savedDecks;
    }
  }

  const names: string[] = [];
  for (const item of candidates) {
    if (typeof item === 'string') {
      const clean = item.trim();
      if (clean) names.push(clean);
      continue;
    }
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const deck = item as Record<string, unknown>;
      const rawName =
        typeof deck.name === 'string' && deck.name.trim()
          ? deck.name.trim()
          : typeof deck.deckName === 'string' && deck.deckName.trim()
            ? deck.deckName.trim()
            : typeof deck.title === 'string' && deck.title.trim()
              ? deck.title.trim()
              : typeof deck.id === 'string' && deck.id.trim()
                ? deck.id.trim()
                : '';
      if (rawName) {
        names.push(rawName);
      } else if (Array.isArray(deck.cards) && deck.cards.length > 0) {
        names.push('Untitled Deck');
      }
    }
  }

  return names;
}

function parseSecretCardCount(secretCardsRaw: string | null | undefined): number {
  const parsed = safeJsonParse(secretCardsRaw);
  if (!parsed) return 0;

  const ids = new Set<string>();
  const addItems = (arr: unknown[]): void => {
    for (const item of arr) {
      if (typeof item === 'string' && item.trim()) {
        ids.add(item.trim());
      } else if (item && typeof item === 'object' && !Array.isArray(item)) {
        const obj = item as Record<string, unknown>;
        const id =
          typeof obj.cardId === 'string' && obj.cardId.trim()
            ? obj.cardId.trim()
            : typeof obj.id === 'string' && obj.id.trim()
              ? obj.id.trim()
              : '';
        if (id) ids.add(id);
      }
    }
  };

  if (Array.isArray(parsed)) {
    addItems(parsed);
  } else if (typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.unlockedCardIds)) {
      addItems(obj.unlockedCardIds);
    } else if (Array.isArray(obj.unlockedIds)) {
      addItems(obj.unlockedIds);
    } else if (Array.isArray(obj.cards)) {
      addItems(obj.cards);
    } else if (Array.isArray(obj.unlocked)) {
      addItems(obj.unlocked);
    } else {
      const ignored = new Set(['version', 'updatedAt', 'unlockedAtById']);
      for (const [k, v] of Object.entries(obj)) {
        if (!ignored.has(k) && v && k.trim()) {
          ids.add(k.trim());
        }
      }
    }
  }

  return ids.size;
}

export function extractSaveTelemetrySummary(
  envelope: CloudSaveEnvelope | null | undefined
): SaveTelemetrySummary {
  if (!envelope) {
    return {
      storyEncountersCleared: 0,
      storyHighestStage: 0,
      storyCompletedEncounterIds: [],
      savedDeckCount: 0,
      savedDeckNames: [],
      secretCardsCount: 0,
    };
  }

  const story = parseStoryTelemetry(envelope.storyProgressRaw);
  const savedDeckNames = parseSavedDeckNames(envelope.savedDecksRaw);
  const secretCardsCount = parseSecretCardCount(envelope.secretCardsRaw);

  return {
    storyEncountersCleared: story.completedEncounterIds.length,
    storyHighestStage: story.highestStage,
    storyCompletedEncounterIds: story.completedEncounterIds,
    savedDeckCount: savedDeckNames.length,
    savedDeckNames,
    secretCardsCount,
  };
}

export async function recordPlayerSession(
  db: D1Database,
  params: RecordPlayerSessionParams
): Promise<RecordPlayerSessionResult> {
  if (
    !params.playerId ||
    !Number.isFinite(params.startedAt) ||
    !Number.isFinite(params.endedAt)
  ) {
    return { recorded: false, durationSeconds: 0 };
  }

  const rawDuration = Math.round((params.endedAt - params.startedAt) / 1000);
  const durationSeconds = Math.max(0, Math.min(MAX_SESSION_SECONDS, rawDuration));
  if (durationSeconds < MIN_SESSION_SECONDS) {
    return { recorded: false, durationSeconds: 0 };
  }

  const cleanSource =
    typeof params.source === 'string' && params.source.trim()
      ? params.source.trim().slice(0, 32)
      : 'APP';
  const cleanActivity =
    typeof params.lastActivity === 'string' && params.lastActivity.trim()
      ? params.lastActivity.trim().slice(0, 80)
      : null;

  const endedAt = Math.round(params.endedAt);
  const startedAt = Math.round(params.startedAt);

  const updateRes = await db
    .prepare(
      `UPDATE players
       SET total_online_seconds = total_online_seconds + ?,
           session_count = session_count + 1,
           last_session_seconds = ?,
           last_seen_at = MAX(last_seen_at, ?),
           last_activity = COALESCE(?, last_activity)
       WHERE player_id = ?`
    )
    .bind(durationSeconds, durationSeconds, endedAt, cleanActivity, params.playerId)
    .run();

  if ((updateRes.meta?.changes ?? 0) === 0) {
    return { recorded: false, durationSeconds: 0 };
  }

  const logId = `sess-${crypto.randomUUID()}`;
  await db
    .prepare(
      `INSERT INTO player_session_logs (
        id, player_id, source, started_at, ended_at, duration_seconds
      ) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(logId, params.playerId, cleanSource, startedAt, endedAt, durationSeconds)
    .run();

  return { recorded: true, durationSeconds };
}

function buildAdminPlayerRow(
  row: AdminPlayerDbRow,
  rank: number | null,
  presence: LiveLobbyPresenceEntry | undefined,
  saveFallback: SaveTelemetrySummary | null
): AdminPlayerRow {
  const wins = Number(row.wins ?? 0);
  const losses = Number(row.losses ?? 0);
  const draws = Number(row.draws ?? 0);

  const colEncounters = Number(row.story_encounters_cleared ?? 0);
  const colHighestStage = Number(row.story_highest_stage ?? 0);
  const colSavedDecks = Number(row.saved_deck_count ?? 0);
  const colSecretCards = Number(row.secret_cards_count ?? 0);

  const useFallback =
    saveFallback !== null &&
    colEncounters === 0 &&
    colHighestStage === 0 &&
    colSavedDecks === 0 &&
    colSecretCards === 0;

  return {
    playerId: row.player_id,
    displayTag: row.display_tag,
    rank,
    topBadge: getTopFiveLeaderboardBadge(rank),
    rating: Number(row.rating ?? 1000),
    wins,
    losses,
    draws,
    winRate: computeWinRate(wins, losses, draws),
    currentStreak: Number(row.current_streak ?? 0),
    bestStreak: Number(row.best_streak ?? 0),
    favoriteSupervisorId: row.favorite_supervisor_id ?? null,
    slotHighScore: Number(row.slot_high_score ?? 0),
    slotJackpots: Number(row.slot_jackpots ?? 0),
    totalOnlineSeconds: Number(row.total_online_seconds ?? 0),
    sessionCount: Number(row.session_count ?? 0),
    lastSessionSeconds: Number(row.last_session_seconds ?? 0),
    storyEncountersCleared: useFallback
      ? saveFallback.storyEncountersCleared
      : colEncounters,
    storyHighestStage: useFallback ? saveFallback.storyHighestStage : colHighestStage,
    savedDeckCount: useFallback ? saveFallback.savedDeckCount : colSavedDecks,
    secretCardsCount: useFallback ? saveFallback.secretCardsCount : colSecretCards,
    lastActivity: row.last_activity ?? null,
    createdAt: Number(row.created_at),
    lastSeenAt: Number(row.last_seen_at),
    liveStatus: presence?.status ?? null,
    liveMatchId: presence?.matchId ?? null,
  };
}

function toUtcDayKey(timestampMs: number): string {
  return new Date(timestampMs).toISOString().slice(0, 10);
}

export async function getAdminTelemetry(
  db: D1Database,
  livePresence: LiveLobbyPresenceEntry[]
): Promise<AdminTelemetryResponse> {
  const now = Date.now();
  const cutoff24h = now - DAY_MS;
  const cutoff7d = now - 7 * DAY_MS;

  const presenceByPlayerId = new Map<string, LiveLobbyPresenceEntry>();
  let liveInLobbyCount = 0;
  let liveSearchingCount = 0;
  let liveInMatchCount = 0;
  for (const entry of livePresence) {
    if (entry.playerId && !presenceByPlayerId.has(entry.playerId)) {
      presenceByPlayerId.set(entry.playerId, entry);
    }
    if (entry.status === 'IN_LOBBY') liveInLobbyCount++;
    else if (entry.status === 'SEARCHING') liveSearchingCount++;
    else if (entry.status === 'IN_MATCH') liveInMatchCount++;
  }

  const playersRes = await db
    .prepare(
      `SELECT
         player_id, display_tag, rating, wins, losses, draws,
         current_streak, best_streak, favorite_supervisor_id,
         slot_high_score, slot_jackpots, created_at, last_seen_at,
         total_online_seconds, session_count, last_session_seconds,
         story_encounters_cleared, story_highest_stage,
         saved_deck_count, secret_cards_count, last_activity
       FROM players
       ORDER BY rating DESC, wins DESC, created_at ASC`
    )
    .all<AdminPlayerDbRow>();
  const playerRows = playersRes.results ?? [];

  const savesRes = await db
    .prepare('SELECT player_id, payload_json FROM player_saves')
    .all<{ player_id: string; payload_json: string }>();
  const saveSummaryByPlayer = new Map<string, SaveTelemetrySummary>();
  for (const s of savesRes.results ?? []) {
    try {
      const env = normalizeSaveEnvelope(JSON.parse(s.payload_json));
      if (env) {
        saveSummaryByPlayer.set(s.player_id, extractSaveTelemetrySummary(env));
      }
    } catch {
      // Ignore malformed save payload
    }
  }

  const players: AdminPlayerRow[] = playerRows.map((row, idx) =>
    buildAdminPlayerRow(
      row,
      idx + 1,
      presenceByPlayerId.get(row.player_id),
      saveSummaryByPlayer.get(row.player_id) ?? null
    )
  );

  let newPlayers24h = 0;
  let newPlayers7d = 0;
  let activePlayers24h = 0;
  let activePlayers7d = 0;
  let totalOnlineSeconds = 0;

  for (const p of players) {
    if (p.createdAt >= cutoff24h) newPlayers24h++;
    if (p.createdAt >= cutoff7d) newPlayers7d++;
    if (p.lastSeenAt >= cutoff24h || p.liveStatus !== null) activePlayers24h++;
    if (p.lastSeenAt >= cutoff7d || p.liveStatus !== null) activePlayers7d++;
    totalOnlineSeconds += p.totalOnlineSeconds;
  }

  const matchesRes = await db
    .prepare(
      `SELECT p1_id, p2_id, winner_id, finish_reason, turns,
              p1_supervisor_id, p2_supervisor_id, ended_at
       FROM match_records`
    )
    .all<{
      p1_id: string;
      p2_id: string;
      winner_id: string | null;
      finish_reason: string;
      turns: number;
      p1_supervisor_id: string | null;
      p2_supervisor_id: string | null;
      ended_at: number;
    }>();
  const matchRows = matchesRes.results ?? [];

  let matches24h = 0;
  let totalTurns = 0;
  const supervisorAcc = new Map<string, { matches: number; wins: number }>();
  const finishReasonCounts = new Map<string, number>();

  for (const m of matchRows) {
    const endedAt = Number(m.ended_at);
    if (endedAt >= cutoff24h) matches24h++;
    totalTurns += Number(m.turns ?? 0);

    const reason = (m.finish_reason || 'Unknown').trim() || 'Unknown';
    finishReasonCounts.set(reason, (finishReasonCounts.get(reason) ?? 0) + 1);

    if (m.p1_supervisor_id) {
      const cur = supervisorAcc.get(m.p1_supervisor_id) ?? { matches: 0, wins: 0 };
      cur.matches++;
      if (m.winner_id === m.p1_id) cur.wins++;
      supervisorAcc.set(m.p1_supervisor_id, cur);
    }
    if (m.p2_supervisor_id) {
      const cur = supervisorAcc.get(m.p2_supervisor_id) ?? { matches: 0, wins: 0 };
      cur.matches++;
      if (m.winner_id === m.p2_id) cur.wins++;
      supervisorAcc.set(m.p2_supervisor_id, cur);
    }
  }

  const totalMatches = matchRows.length;
  const overview: AdminTelemetryOverview = {
    totalPlayers: players.length,
    newPlayers24h,
    newPlayers7d,
    activePlayers24h,
    activePlayers7d,
    liveOnlineCount: livePresence.length,
    liveInLobbyCount,
    liveSearchingCount,
    liveInMatchCount,
    totalMatches,
    matches24h,
    avgMatchTurns: totalMatches > 0 ? Math.round((totalTurns / totalMatches) * 10) / 10 : 0,
    totalOnlineSeconds,
    avgOnlineSeconds: players.length > 0 ? Math.round(totalOnlineSeconds / players.length) : 0,
  };

  const storyStageFunnel = [1, 2, 3, 4, 5, 6, 7, 8].map((stage) => ({
    stage,
    playersReached: players.filter((p) => p.storyHighestStage >= stage).length,
  }));

  const supervisorStats = Array.from(supervisorAcc.entries())
    .map(([supervisorCardId, stats]) => ({
      supervisorCardId,
      matches: stats.matches,
      wins: stats.wins,
      winRate: stats.matches > 0 ? Math.round((stats.wins / stats.matches) * 1000) / 10 : 0,
    }))
    .sort(
      (a, b) =>
        b.matches - a.matches ||
        b.wins - a.wins ||
        a.supervisorCardId.localeCompare(b.supervisorCardId)
    );

  const finishReasons = Array.from(finishReasonCounts.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));

  // Last 14 UTC days inclusive of today
  const todayUtcDate = new Date(Date.UTC(
    new Date(now).getUTCFullYear(),
    new Date(now).getUTCMonth(),
    new Date(now).getUTCDate()
  ));
  const start14dMs = todayUtcDate.getTime() - 13 * DAY_MS;

  const dailyMap = new Map<
    string,
    { dayKey: string; newPlayers: number; activeSessions: number; matchesPlayed: number }
  >();
  const dailyActivity: AdminMetaInsights['dailyActivity'] = [];
  for (let i = 0; i < 14; i++) {
    const dayKey = toUtcDayKey(start14dMs + i * DAY_MS);
    const bucket = { dayKey, newPlayers: 0, activeSessions: 0, matchesPlayed: 0 };
    dailyMap.set(dayKey, bucket);
    dailyActivity.push(bucket);
  }

  for (const p of players) {
    if (p.createdAt >= start14dMs) {
      const bucket = dailyMap.get(toUtcDayKey(p.createdAt));
      if (bucket) bucket.newPlayers++;
    }
  }
  for (const m of matchRows) {
    const endedAt = Number(m.ended_at);
    if (endedAt >= start14dMs) {
      const bucket = dailyMap.get(toUtcDayKey(endedAt));
      if (bucket) bucket.matchesPlayed++;
    }
  }

  const sessionsRes = await db
    .prepare('SELECT ended_at FROM player_session_logs WHERE ended_at >= ?')
    .bind(start14dMs)
    .all<{ ended_at: number }>();
  for (const s of sessionsRes.results ?? []) {
    const bucket = dailyMap.get(toUtcDayKey(Number(s.ended_at)));
    if (bucket) bucket.activeSessions++;
  }

  const insights: AdminMetaInsights = {
    storyStageFunnel,
    supervisorStats,
    finishReasons,
    dailyActivity,
  };

  return {
    generatedAt: now,
    overview,
    players,
    insights,
  };
}

export async function getAdminPlayerDetail(
  db: D1Database,
  playerId: string,
  livePresence: LiveLobbyPresenceEntry[]
): Promise<AdminPlayerDetail | null> {
  const row = await db
    .prepare(
      `SELECT
         player_id, display_tag, rating, wins, losses, draws,
         current_streak, best_streak, favorite_supervisor_id,
         slot_high_score, slot_jackpots, created_at, last_seen_at,
         total_online_seconds, session_count, last_session_seconds,
         story_encounters_cleared, story_highest_stage,
         saved_deck_count, secret_cards_count, last_activity
       FROM players
       WHERE player_id = ?`
    )
    .bind(playerId)
    .first<AdminPlayerDbRow>();

  if (!row) return null;

  const rank = await getPlayerPvpRank(db, playerId);
  const presence = livePresence.find((entry) => entry.playerId === playerId);

  const saveRow = await db
    .prepare('SELECT payload_json, updated_at FROM player_saves WHERE player_id = ?')
    .bind(playerId)
    .first<{ payload_json: string; updated_at: number }>();

  let saveSummary: SaveTelemetrySummary | null = null;
  let saveUpdatedAt: number | null = saveRow ? Number(saveRow.updated_at) : null;
  if (saveRow) {
    try {
      const env = normalizeSaveEnvelope(JSON.parse(saveRow.payload_json));
      if (env) {
        saveSummary = extractSaveTelemetrySummary(env);
        saveUpdatedAt = saveRow.updated_at ? Number(saveRow.updated_at) : env.updatedAt;
      }
    } catch {
      saveSummary = null;
    }
  }

  const player = buildAdminPlayerRow(row, rank, presence, saveSummary);
  const recentMatches = await getPlayerMatchRecords(db, playerId, 25);

  const sessionsRes = await db
    .prepare(
      `SELECT id, source, started_at, ended_at, duration_seconds
       FROM player_session_logs
       WHERE player_id = ?
       ORDER BY ended_at DESC
       LIMIT 25`
    )
    .bind(playerId)
    .all<AdminSessionLogDbRow>();

  const recentSessions: AdminSessionLogEntry[] = (sessionsRes.results ?? []).map((s) => ({
    id: s.id,
    source: s.source,
    startedAt: Number(s.started_at),
    endedAt: Number(s.ended_at),
    durationSeconds: Number(s.duration_seconds),
  }));

  return {
    player,
    recentMatches,
    recentSessions,
    storyCompletedEncounterIds: saveSummary?.storyCompletedEncounterIds ?? [],
    savedDeckNames: saveSummary?.savedDeckNames ?? [],
    saveUpdatedAt,
  };
}
