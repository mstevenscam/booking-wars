/**
 * BOOKING WARS — Client Authentication, Account Profile & Cloud Save API Client
 */

import type {
  AdminPlayerDetail,
  AdminTelemetryResponse,
  CloudSaveEnvelope,
  LeaderboardEntry,
  MatchRecordSummary,
  PlayerAccountProfile,
} from '../../../worker/src/protocol';
import {
  getArenaHttpBaseUrl,
  isAuthOfflineDismissed,
  loadAuthSessionToken,
  saveAuthSessionToken,
  setAuthOfflineDismissed,
} from './config';
import {
  applyCloudSaveSnapshot,
  cancelScheduledCloudSync,
  collectLocalSaveSnapshot,
  detectSaveConflict,
  type SaveConflictDecision,
} from './cloudSaveService';
import { liveCardClient } from '../archive/liveCardClient';

export type AuthStatus = 'LOADING' | 'SIGNED_OUT' | 'SIGNED_IN';

export interface AccountSnapshot {
  status: AuthStatus;
  token: string | null;
  profile: PlayerAccountProfile | null;
  rank: number | null;
  topBadge: string | null;
  lastSyncedAt: number | null;
  offlineDismissed: boolean;
  pendingConflict: { local: CloudSaveEnvelope; cloud: CloudSaveEnvelope } | null;
}

interface HttpJsonResponse<T> {
  status: number;
  ok: boolean;
  data: T | null;
}

export class AccountClient {
  private snapshot: AccountSnapshot;
  private listeners = new Set<(snap: AccountSnapshot) => void>();
  private authEpoch = 0;

  constructor() {
    const token = loadAuthSessionToken();
    this.snapshot = {
      status: token ? 'LOADING' : 'SIGNED_OUT',
      token,
      profile: null,
      rank: null,
      topBadge: null,
      lastSyncedAt: null,
      offlineDismissed: isAuthOfflineDismissed(),
      pendingConflict: null,
    };
  }

  public getSnapshot(): AccountSnapshot {
    return { ...this.snapshot };
  }

  public getToken(): string | null {
    return this.snapshot.token;
  }

  public subscribe(listener: (snap: AccountSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private updateSnapshot(partial: Partial<AccountSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    const copy = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(copy);
      } catch {
        // Ignore subscriber error
      }
    }
  }

  private async requestJson<T>(
    path: string,
    init?: RequestInit,
    tokenOverride?: string | null
  ): Promise<HttpJsonResponse<T>> {
    if (typeof fetch !== 'function') {
      return { status: 0, ok: false, data: null };
    }
    const headers: Record<string, string> = {
      ...(init?.headers as Record<string, string> | undefined),
    };
    if (init?.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const token = tokenOverride !== undefined ? tokenOverride : this.snapshot.token;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const url = `${getArenaHttpBaseUrl()}${path}`;
      const res = await fetch(url, {
        ...init,
        headers,
      });
      let data: T | null = null;
      try {
        data = (await res.json()) as T;
      } catch {
        data = null;
      }
      return { status: res.status, ok: res.ok, data };
    } catch {
      return { status: 0, ok: false, data: null };
    }
  }

  public async bootstrapSession(): Promise<void> {
    const epoch = ++this.authEpoch;
    const token = this.snapshot.token ?? loadAuthSessionToken();
    if (!token) {
      this.updateSnapshot({
        status: 'SIGNED_OUT',
        token: null,
        profile: null,
        rank: null,
        topBadge: null,
        pendingConflict: null,
      });
      return;
    }

    if (typeof fetch !== 'function') {
      this.updateSnapshot({ status: 'SIGNED_OUT' });
      return;
    }

    this.updateSnapshot({ status: 'LOADING', token });

    const res = await this.requestJson<{
      ok: boolean;
      profile?: PlayerAccountProfile;
      rank?: number | null;
      topBadge?: string | null;
    }>('/api/auth/me', { method: 'GET' }, token);

    if (epoch !== this.authEpoch) return;

    if (res.status === 401) {
      saveAuthSessionToken(null);
      this.updateSnapshot({
        status: 'SIGNED_OUT',
        token: null,
        profile: null,
        rank: null,
        topBadge: null,
        pendingConflict: null,
      });
      void liveCardClient.bootstrapLiveCatalog();
      return;
    }

    if (res.ok && res.data?.ok && res.data.profile) {
      this.updateSnapshot({
        status: 'SIGNED_IN',
        token,
        profile: res.data.profile,
        rank: res.data.rank ?? null,
        topBadge: res.data.topBadge ?? null,
      });
      void liveCardClient.bootstrapLiveCatalog();
      return;
    }

    // Transient network/server failure: keep stored token intact, fall back to SIGNED_OUT view
    this.updateSnapshot({
      status: 'SIGNED_OUT',
      profile: null,
      rank: null,
      topBadge: null,
    });
  }

  public async checkTagAvailability(
    tag: string
  ): Promise<{ valid: boolean; available: boolean; displayTag: string; error?: string }> {
    const trimmed = tag.trim();
    const res = await this.requestJson<{
      valid?: boolean;
      available?: boolean;
      displayTag?: string;
      error?: string;
    }>(`/api/auth/check-tag?tag=${encodeURIComponent(trimmed)}`, { method: 'GET' }, null);

    if (!res.data) {
      return {
        valid: false,
        available: false,
        displayTag: trimmed,
        error: 'Unable to reach Arena Server.',
      };
    }

    return {
      valid: Boolean(res.data.valid),
      available: Boolean(res.data.available),
      displayTag: res.data.displayTag ?? trimmed,
      error: res.data.error,
    };
  }

  public async register(
    displayTag: string,
    pin: string,
    initialSave?: CloudSaveEnvelope
  ): Promise<
    | {
        ok: true;
        recoveryCode: string;
        profile: PlayerAccountProfile;
        rank: number | null;
        topBadge: string | null;
      }
    | { ok: false; code?: string; error: string }
  > {
    const epoch = ++this.authEpoch;
    const res = await this.requestJson<{
      ok: boolean;
      sessionToken?: string;
      recoveryCode?: string;
      profile?: PlayerAccountProfile;
      rank?: number | null;
      topBadge?: string | null;
      saveSynced?: boolean;
      code?: string;
      error?: string;
    }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({
          displayTag,
          pin,
          ...(initialSave ? { initialSave } : {}),
        }),
      },
      null
    );

    if (epoch !== this.authEpoch) {
      return { ok: false, code: 'SUPERSEDED', error: 'Authentication state changed.' };
    }

    if (res.ok && res.data?.ok && res.data.sessionToken && res.data.profile && res.data.recoveryCode) {
      saveAuthSessionToken(res.data.sessionToken);
      setAuthOfflineDismissed(false);
      this.updateSnapshot({
        status: 'SIGNED_IN',
        token: res.data.sessionToken,
        profile: res.data.profile,
        rank: res.data.rank ?? null,
        topBadge: res.data.topBadge ?? null,
        lastSyncedAt: res.data.saveSynced ? Date.now() : null,
        offlineDismissed: false,
        pendingConflict: null,
      });
      void liveCardClient.bootstrapLiveCatalog();
      return {
        ok: true,
        recoveryCode: res.data.recoveryCode,
        profile: res.data.profile,
        rank: res.data.rank ?? null,
        topBadge: res.data.topBadge ?? null,
      };
    }

    return {
      ok: false,
      code: res.data?.code,
      error: res.data?.error || 'Unable to register account.',
    };
  }

  private async finalizeAuthenticatedSession(
    params: {
      sessionToken: string;
      profile: PlayerAccountProfile;
      rank?: number | null;
      topBadge?: string | null;
      cloudSave: CloudSaveEnvelope | null;
      localSnapshot?: CloudSaveEnvelope;
    },
    epoch: number
  ): Promise<SaveConflictDecision> {
    if (epoch !== this.authEpoch) return 'NOOP';

    const local = params.localSnapshot ?? collectLocalSaveSnapshot();
    const conflictDecision = detectSaveConflict(local, params.cloudSave);

    saveAuthSessionToken(params.sessionToken);
    setAuthOfflineDismissed(false);

    let lastSyncedAt: number | null = params.cloudSave?.updatedAt ?? null;
    let pendingConflict: { local: CloudSaveEnvelope; cloud: CloudSaveEnvelope } | null = null;

    if (conflictDecision === 'AUTO_APPLY_CLOUD' && params.cloudSave) {
      applyCloudSaveSnapshot(params.cloudSave);
      lastSyncedAt = params.cloudSave.updatedAt || Date.now();
    } else if (conflictDecision === 'PROMPT_USER' && params.cloudSave) {
      pendingConflict = { local, cloud: params.cloudSave };
    }

    this.updateSnapshot({
      status: 'SIGNED_IN',
      token: params.sessionToken,
      profile: params.profile,
      rank: params.rank ?? null,
      topBadge: params.topBadge ?? null,
      lastSyncedAt,
      offlineDismissed: false,
      pendingConflict,
    });
    void liveCardClient.bootstrapLiveCatalog();

    if (conflictDecision === 'AUTO_UPLOAD_LOCAL') {
      await this.uploadCloudSave(local);
    }

    return conflictDecision;
  }

  public async login(
    displayTag: string,
    pin: string,
    localSnapshot?: CloudSaveEnvelope
  ): Promise<
    | {
        ok: true;
        profile: PlayerAccountProfile;
        conflictDecision: SaveConflictDecision;
        cloudSave: CloudSaveEnvelope | null;
      }
    | { ok: false; code?: string; error: string; retryAfterSec?: number }
  > {
    const epoch = ++this.authEpoch;
    const res = await this.requestJson<{
      ok: boolean;
      sessionToken?: string;
      profile?: PlayerAccountProfile;
      rank?: number | null;
      topBadge?: string | null;
      cloudSave?: CloudSaveEnvelope | null;
      code?: string;
      error?: string;
      retryAfterSec?: number;
    }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ displayTag, pin }),
      },
      null
    );

    if (epoch !== this.authEpoch) {
      return { ok: false, code: 'SUPERSEDED', error: 'Authentication state changed.' };
    }

    if (!res.ok || !res.data?.ok || !res.data.sessionToken || !res.data.profile) {
      return {
        ok: false,
        code: res.data?.code,
        error: res.data?.error || 'Invalid display tag or PIN.',
        retryAfterSec: res.data?.retryAfterSec,
      };
    }

    const cloudSave = res.data.cloudSave ?? null;
    const conflictDecision = await this.finalizeAuthenticatedSession(
      {
        sessionToken: res.data.sessionToken,
        profile: res.data.profile,
        rank: res.data.rank,
        topBadge: res.data.topBadge,
        cloudSave,
        localSnapshot,
      },
      epoch
    );

    if (epoch !== this.authEpoch) {
      return { ok: false, code: 'SUPERSEDED', error: 'Authentication state changed.' };
    }

    return {
      ok: true,
      profile: res.data.profile,
      conflictDecision,
      cloudSave,
    };
  }

  public async recoverPin(
    displayTag: string,
    recoveryCode: string,
    newPin: string,
    localSnapshot?: CloudSaveEnvelope
  ): Promise<
    | {
        ok: true;
        recoveryCode: string;
        profile: PlayerAccountProfile;
        conflictDecision: SaveConflictDecision;
        cloudSave: CloudSaveEnvelope | null;
      }
    | { ok: false; code?: string; error: string }
  > {
    const epoch = ++this.authEpoch;
    const res = await this.requestJson<{
      ok: boolean;
      sessionToken?: string;
      recoveryCode?: string;
      profile?: PlayerAccountProfile;
      rank?: number | null;
      topBadge?: string | null;
      cloudSave?: CloudSaveEnvelope | null;
      code?: string;
      error?: string;
    }>(
      '/api/auth/recover',
      {
        method: 'POST',
        body: JSON.stringify({ displayTag, recoveryCode, newPin }),
      },
      null
    );

    if (epoch !== this.authEpoch) {
      return { ok: false, code: 'SUPERSEDED', error: 'Authentication state changed.' };
    }

    if (res.ok && res.data?.ok && res.data.sessionToken && res.data.profile && res.data.recoveryCode) {
      const cloudSave = res.data.cloudSave ?? null;
      const conflictDecision = await this.finalizeAuthenticatedSession(
        {
          sessionToken: res.data.sessionToken,
          profile: res.data.profile,
          rank: res.data.rank,
          topBadge: res.data.topBadge,
          cloudSave,
          localSnapshot,
        },
        epoch
      );
      if (epoch !== this.authEpoch) {
        return { ok: false, code: 'SUPERSEDED', error: 'Authentication state changed.' };
      }
      return {
        ok: true,
        recoveryCode: res.data.recoveryCode,
        profile: res.data.profile,
        conflictDecision,
        cloudSave,
      };
    }

    return {
      ok: false,
      code: res.data?.code,
      error: res.data?.error || 'Unable to recover PIN.',
    };
  }

  public async resolveConflict(
    choice: 'USE_CLOUD' | 'UPLOAD_LOCAL'
  ): Promise<{ ok: boolean; error?: string }> {
    const epoch = this.authEpoch;
    const conflict = this.snapshot.pendingConflict;
    if (!conflict) {
      return { ok: false, error: 'No pending save conflict.' };
    }

    if (choice === 'USE_CLOUD') {
      applyCloudSaveSnapshot(conflict.cloud);
      this.updateSnapshot({
        pendingConflict: null,
        lastSyncedAt: conflict.cloud.updatedAt || Date.now(),
      });
      return { ok: true };
    }

    const uploaded = await this.uploadCloudSave(conflict.local);
    if (epoch !== this.authEpoch) {
      return { ok: false, error: 'Authentication state changed.' };
    }
    if (!uploaded) {
      return { ok: false, error: 'Failed to upload local save to cloud.' };
    }
    this.updateSnapshot({ pendingConflict: null });
    return { ok: true };
  }

  public async logout(): Promise<void> {
    this.authEpoch++;
    cancelScheduledCloudSync();
    const token = this.snapshot.token;
    saveAuthSessionToken(null);
    this.updateSnapshot({
      status: 'SIGNED_OUT',
      token: null,
      profile: null,
      rank: null,
      topBadge: null,
      lastSyncedAt: null,
      pendingConflict: null,
    });
    void liveCardClient.bootstrapLiveCatalog();

    if (token && typeof fetch === 'function') {
      await this.requestJson('/api/auth/logout', { method: 'POST' }, token);
    }
  }

  public dismissOffline(): void {
    setAuthOfflineDismissed(true);
    this.updateSnapshot({ offlineDismissed: true });
  }

  public openOfflineNoticeReset(): void {
    setAuthOfflineDismissed(false);
    this.updateSnapshot({ offlineDismissed: false });
  }

  public async refreshProfile(): Promise<void> {
    const epoch = this.authEpoch;
    const token = this.snapshot.token;
    if (!token || typeof fetch !== 'function') return;

    const res = await this.requestJson<{
      ok: boolean;
      profile?: PlayerAccountProfile;
      rank?: number | null;
      topBadge?: string | null;
    }>('/api/auth/me', { method: 'GET' }, token);

    if (epoch !== this.authEpoch) return;

    if (res.status === 401) {
      saveAuthSessionToken(null);
      this.updateSnapshot({
        status: 'SIGNED_OUT',
        token: null,
        profile: null,
        rank: null,
        topBadge: null,
        pendingConflict: null,
      });
      return;
    }

    if (res.ok && res.data?.ok && res.data.profile) {
      this.updateSnapshot({
        status: 'SIGNED_IN',
        profile: res.data.profile,
        rank: res.data.rank ?? null,
        topBadge: res.data.topBadge ?? null,
      });
    }
  }

  public async fetchLeaderboard(
    mode: 'pvp' | 'slot',
    limit = 25
  ): Promise<{ entries: LeaderboardEntry[]; selfStanding: LeaderboardEntry | null }> {
    const res = await this.requestJson<{
      ok: boolean;
      entries?: LeaderboardEntry[];
      selfStanding?: LeaderboardEntry | null;
    }>(`/api/leaderboard?mode=${encodeURIComponent(mode)}&limit=${encodeURIComponent(String(limit))}`, {
      method: 'GET',
    });

    if (res.ok && res.data?.ok) {
      return {
        entries: Array.isArray(res.data.entries) ? res.data.entries : [],
        selfStanding: res.data.selfStanding ?? null,
      };
    }

    return { entries: [], selfStanding: null };
  }

  public async fetchMatchRecords(limit = 20): Promise<MatchRecordSummary[]> {
    if (!this.snapshot.token) return [];
    const res = await this.requestJson<{
      ok: boolean;
      records?: MatchRecordSummary[];
    }>(`/api/records?limit=${encodeURIComponent(String(limit))}`, {
      method: 'GET',
    });

    if (res.ok && res.data?.ok && Array.isArray(res.data.records)) {
      return res.data.records;
    }
    return [];
  }

  public async fetchPlayerProfile(
    playerId: string
  ): Promise<{
    profile: PlayerAccountProfile;
    rank: number | null;
    topBadge: string | null;
    recentMatches: MatchRecordSummary[];
  } | null> {
    const res = await this.requestJson<{
      ok: boolean;
      profile?: PlayerAccountProfile;
      rank?: number | null;
      topBadge?: string | null;
      recentMatches?: MatchRecordSummary[];
    }>(`/api/players/${encodeURIComponent(playerId)}`, { method: 'GET' }, null);

    if (res.ok && res.data?.ok && res.data.profile) {
      return {
        profile: res.data.profile,
        rank: res.data.rank ?? null,
        topBadge: res.data.topBadge ?? null,
        recentMatches: Array.isArray(res.data.recentMatches) ? res.data.recentMatches : [],
      };
    }
    return null;
  }

  public async reportSlotHighScore(score: number, jackpots: number): Promise<void> {
    const epoch = this.authEpoch;
    const token = this.snapshot.token;
    if (!token || typeof fetch !== 'function') return;
    const res = await this.requestJson<{
      ok: boolean;
      slotHighScore?: number;
      slotJackpots?: number;
    }>(
      '/api/slot-score',
      {
        method: 'POST',
        body: JSON.stringify({ score, jackpots }),
      },
      token
    );

    if (epoch !== this.authEpoch) return;

    if (res.ok && res.data?.ok && this.snapshot.profile) {
      this.updateSnapshot({
        profile: {
          ...this.snapshot.profile,
          slotHighScore:
            typeof res.data.slotHighScore === 'number'
              ? res.data.slotHighScore
              : this.snapshot.profile.slotHighScore,
          slotJackpots:
            typeof res.data.slotJackpots === 'number'
              ? res.data.slotJackpots
              : this.snapshot.profile.slotJackpots,
        },
      });
    }
  }

  public updateShiftTokensLocal(shiftTokens: number): void {
    if (!this.snapshot.profile) return;
    const normalized = Math.max(0, Math.floor(Number(shiftTokens) || 0));
    this.updateSnapshot({
      profile: {
        ...this.snapshot.profile,
        shiftTokens: normalized,
      },
    });
  }

  public async claimStoryVictoryToken(
    matchId: string,
    encounterId: string
  ): Promise<{ awarded: number; shiftTokens: number } | null> {
    const epoch = this.authEpoch;
    const token = this.snapshot.token;
    if (
      this.snapshot.status !== 'SIGNED_IN' ||
      !token ||
      typeof fetch !== 'function'
    ) {
      return null;
    }

    const res = await this.requestJson<{
      ok: boolean;
      awarded?: number;
      shiftTokens?: number;
    }>(
      '/api/tokens/story-win',
      {
        method: 'POST',
        body: JSON.stringify({ matchId, encounterId }),
      },
      token
    );

    if (epoch !== this.authEpoch) return null;

    if (res.ok && res.data?.ok && typeof res.data.shiftTokens === 'number') {
      this.updateShiftTokensLocal(res.data.shiftTokens);
      return {
        awarded: typeof res.data.awarded === 'number' ? res.data.awarded : 0,
        shiftTokens: res.data.shiftTokens,
      };
    }

    return null;
  }

  public async uploadCloudSave(envelope: CloudSaveEnvelope): Promise<boolean> {
    const epoch = this.authEpoch;
    const token = this.snapshot.token;
    if (!token || typeof fetch !== 'function') return false;
    const res = await this.requestJson<{
      ok: boolean;
      updatedAt?: number;
    }>(
      '/api/save',
      {
        method: 'PUT',
        body: JSON.stringify(envelope),
      },
      token
    );

    if (epoch !== this.authEpoch) return false;

    if (res.status === 401) {
      saveAuthSessionToken(null);
      this.updateSnapshot({
        status: 'SIGNED_OUT',
        token: null,
        profile: null,
        rank: null,
        topBadge: null,
        pendingConflict: null,
      });
      return false;
    }

    if (res.ok && res.data?.ok) {
      this.updateSnapshot({
        lastSyncedAt: typeof res.data.updatedAt === 'number' ? res.data.updatedAt : Date.now(),
      });
      return true;
    }

    return false;
  }

  public async fetchCloudSave(): Promise<CloudSaveEnvelope | null> {
    if (!this.snapshot.token || typeof fetch !== 'function') return null;
    const res = await this.requestJson<{
      ok: boolean;
      save?: CloudSaveEnvelope | null;
    }>('/api/save', { method: 'GET' });

    if (res.ok && res.data?.ok) {
      return res.data.save ?? null;
    }
    return null;
  }

  public reportAppSession(params: {
    startedAt: number;
    endedAt: number;
    lastActivity: string;
  }): void {
    if (this.snapshot.status !== 'SIGNED_IN') return;
    const token = this.snapshot.token;
    if (!token || typeof fetch !== 'function') return;
    if (!Number.isFinite(params.startedAt) || !Number.isFinite(params.endedAt)) return;
    if (params.endedAt - params.startedAt < 5000) return;

    try {
      void fetch(`${getArenaHttpBaseUrl()}/api/telemetry/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          startedAt: params.startedAt,
          endedAt: params.endedAt,
          lastActivity: params.lastActivity,
          source: 'APP',
          sessionToken: token,
        }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Best-effort telemetry beacon; never disrupt UI lifecycle
    }
  }

  public async fetchAdminTelemetry(
    adminKey: string
  ): Promise<
    | { ok: true; telemetry: AdminTelemetryResponse }
    | { ok: false; status: number; error: string }
  > {
    const trimmedKey = adminKey.trim();
    if (!trimmedKey) {
      return { ok: false, status: 401, error: 'Admin access key is required.' };
    }

    const res = await this.requestJson<{
      ok: boolean;
      telemetry?: AdminTelemetryResponse;
      error?: string;
    }>(
      '/api/admin/telemetry',
      {
        method: 'GET',
        headers: {
          'X-Admin-Key': trimmedKey,
        },
      },
      null
    );

    if (res.ok && res.data?.ok && res.data.telemetry) {
      return { ok: true, telemetry: res.data.telemetry };
    }

    return {
      ok: false,
      status: res.status,
      error:
        res.data?.error ||
        (res.status === 401
          ? 'Invalid admin access key.'
          : res.status === 503
            ? 'Admin telemetry is not configured on the Arena server.'
            : 'Unable to reach Arena telemetry endpoint.'),
    };
  }

  public async fetchAdminPlayerDetail(
    adminKey: string,
    playerId: string
  ): Promise<
    | { ok: true; detail: AdminPlayerDetail }
    | { ok: false; status: number; error: string }
  > {
    const trimmedKey = adminKey.trim();
    if (!trimmedKey) {
      return { ok: false, status: 401, error: 'Admin access key is required.' };
    }

    const res = await this.requestJson<{
      ok: boolean;
      detail?: AdminPlayerDetail;
      error?: string;
    }>(
      `/api/admin/players/${encodeURIComponent(playerId)}`,
      {
        method: 'GET',
        headers: {
          'X-Admin-Key': trimmedKey,
        },
      },
      null
    );

    if (res.ok && res.data?.ok && res.data.detail) {
      return { ok: true, detail: res.data.detail };
    }

    return {
      ok: false,
      status: res.status,
      error:
        res.data?.error ||
        (res.status === 401
          ? 'Invalid admin access key.'
          : 'Unable to load operator telemetry details.'),
    };
  }
}

export const accountClient = new AccountClient();
