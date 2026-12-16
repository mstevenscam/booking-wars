/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Admin Telemetry Dashboard (Player Data & Live Operations)
 *
 * Consumes authenticated Arena Worker endpoints (/api/admin/telemetry,
 * /api/admin/players/:playerId) using an in-memory admin key only.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Clock,
  Coins,
  Download,
  KeyRound,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  Swords,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AdminPlayerDetail,
  AdminPlayerRow,
  AdminTelemetryResponse,
  LobbyPlayerStatus,
} from '../../../../worker/src/protocol';
import { accountClient } from '../../multiplayer/accountClient';
import { resolveCardArtwork } from '../../archive/cardArtworkRegistry';
import { cardBridge } from '../../archive/cardBridge';
import { TopFiveBadgePlaque } from '../multiplayer/LeaderboardPanel';
import { ArenaButton } from '../ui/ArenaButton';
import { ArenaFilterGroup } from '../ui/ArenaFilterGroup';
import { ArenaInput } from '../ui/ArenaInput';
import { ArenaModal } from '../ui/ArenaModal';
import { ArenaPanel } from '../ui/ArenaPanel';
import { ArenaSelect } from '../ui/ArenaSelect';
import { ArenaStatusBadge } from '../ui/ArenaStatusBadge';

export interface PlayerTelemetryPanelProps {
  adminAccessCode?: string;
}

type RosterFilter = 'ALL' | 'ONLINE_NOW' | 'ACTIVE_7D';
type RosterSort =
  | 'LAST_SEEN'
  | 'TIME_ONLINE'
  | 'RATING'
  | 'STORY_PROGRESS'
  | 'MATCHES'
  | 'NEWEST';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function formatTelemetryDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const rounded = Math.floor(seconds);
  if (rounded < 60) return `${rounded}s`;
  const totalMinutes = Math.floor(rounded / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatTelemetryRelativeTime(timestamp: number, now = Date.now()): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '—';
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  try {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

function formatAbsoluteTimestamp(timestamp: number | null | undefined): string {
  if (!timestamp || !Number.isFinite(timestamp)) return 'Never';
  try {
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildTelemetryCsv(players: ReadonlyArray<AdminPlayerRow>): string {
  const headers = [
    'Player ID',
    'Operator Tag',
    'Rank',
    'Top 5 Badge',
    'Live Status',
    'Last Seen',
    'Last Activity',
    'Time Online (s)',
    'Time Online',
    'Sessions',
    'Story Highest Stage',
    'Story Encounters Cleared',
    'Saved Decks',
    'Secret Cards',
    'Rating',
    'Wins',
    'Losses',
    'Draws',
    'Win Rate (%)',
    'Slot High Score',
    'Slot Jackpots',
    'Created At',
  ];

  const rows = players.map((p) => [
    p.playerId,
    p.displayTag,
    p.rank ?? '',
    p.topBadge ?? '',
    p.liveStatus ?? 'OFFLINE',
    p.lastSeenAt ? new Date(p.lastSeenAt).toISOString() : '',
    p.lastActivity ?? '',
    p.totalOnlineSeconds,
    formatTelemetryDuration(p.totalOnlineSeconds),
    p.sessionCount,
    p.storyHighestStage,
    p.storyEncountersCleared,
    p.savedDeckCount,
    p.secretCardsCount,
    p.rating,
    p.wins,
    p.losses,
    p.draws,
    Math.round(p.winRate),
    p.slotHighScore,
    p.slotJackpots,
    p.createdAt ? new Date(p.createdAt).toISOString() : '',
  ]);

  return [headers, ...rows]
    .map((line) => line.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n');
}

function formatLiveStatusLabel(status: LobbyPlayerStatus): string {
  switch (status) {
    case 'IN_LOBBY':
      return 'In Lobby';
    case 'SEARCHING':
      return 'In Queue';
    case 'IN_MATCH':
      return 'In Match';
    default:
      return status;
  }
}

function formatFinishReasonLabel(reason: string): { label: string; barColor: string } {
  const normalized = reason.trim().toUpperCase();
  if (normalized === 'VICTORY' || normalized === 'MORALE_ZERO' || normalized === 'STANDARD') {
    return { label: 'Victory', barColor: 'var(--bw-emerald-bright)' };
  }
  if (normalized === 'CONCEDE' || normalized === 'FORFEIT') {
    return { label: 'Concede', barColor: 'var(--bw-brass-bright)' };
  }
  if (normalized === 'DISCONNECT_FORFEIT' || normalized === 'DISCONNECT') {
    return { label: 'Disconnect Forfeit', barColor: 'var(--bw-crimson-bright)' };
  }
  if (normalized === 'DRAW' || normalized === 'STALEMATE') {
    return { label: 'Draw', barColor: 'var(--bw-cobalt-bright)' };
  }
  return {
    label: reason
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase()),
    barColor: 'var(--bw-text-secondary)',
  };
}

export const PlayerTelemetryPanel: React.FC<PlayerTelemetryPanelProps> = ({
  adminAccessCode,
}) => {
  const [activeKey, setActiveKey] = useState<string>(() => (adminAccessCode ?? '').trim());
  const [keyDraft, setKeyDraft] = useState<string>('');
  const [needsKeyPrompt, setNeedsKeyPrompt] = useState<boolean>(
    () => !(adminAccessCode ?? '').trim()
  );
  const [telemetry, setTelemetry] = useState<AdminTelemetryResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('ALL');
  const [sortBy, setSortBy] = useState<RosterSort>('LAST_SEEN');

  const [selectedRow, setSelectedRow] = useState<AdminPlayerRow | null>(null);
  const [playerDetail, setPlayerDetail] = useState<AdminPlayerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadSeqRef = useRef(0);
  const detailSeqRef = useRef(0);

  const supervisorNameMap = useMemo(() => {
    const map = new Map<string, string>();
    try {
      const catalog = cardBridge.getStaticPlayableCatalogSync();
      for (const card of catalog) {
        if (card.templateId) map.set(card.templateId, card.name);
        if (card.id) map.set(card.id, card.name);
      }
    } catch {
      // Fallback to raw supervisor card IDs
    }
    return map;
  }, []);

  const loadTelemetry = useCallback(async (keyToUse: string) => {
    const trimmed = keyToUse.trim();
    if (!trimmed) {
      setNeedsKeyPrompt(true);
      setTelemetry(null);
      setError(null);
      return;
    }

    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    setError(null);

    const res = await accountClient.fetchAdminTelemetry(trimmed);
    if (seq !== loadSeqRef.current) return;

    setIsLoading(false);
    if (!res.ok) {
      if (res.status === 401) {
        setNeedsKeyPrompt(true);
        setTelemetry(null);
        setError(res.error);
      } else {
        setNeedsKeyPrompt(false);
        setError(res.error);
      }
      return;
    }

    setNeedsKeyPrompt(false);
    setTelemetry(res.telemetry);
  }, []);

  useEffect(() => {
    const incoming = (adminAccessCode ?? '').trim();
    if (incoming && !activeKey) {
      setActiveKey(incoming);
    }
  }, [adminAccessCode, activeKey]);

  useEffect(() => {
    if (activeKey) {
      void loadTelemetry(activeKey);
    } else {
      setNeedsKeyPrompt(true);
    }
  }, [activeKey, loadTelemetry]);

  const handleSubmitKey = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = keyDraft.trim();
    if (!candidate) {
      setError('Enter an admin access key to load telemetry.');
      return;
    }
    setKeyDraft('');
    setActiveKey(candidate);
    void loadTelemetry(candidate);
  };

  const handleOpenInspector = (row: AdminPlayerRow) => {
    setSelectedRow(row);
    setPlayerDetail(null);
    setDetailError(null);

    const trimmedKey = activeKey.trim();
    if (!trimmedKey) {
      setDetailError('Admin access key is required.');
      return;
    }

    const seq = ++detailSeqRef.current;
    setDetailLoading(true);
    void accountClient.fetchAdminPlayerDetail(trimmedKey, row.playerId).then((res) => {
      if (seq !== detailSeqRef.current) return;
      setDetailLoading(false);
      if (!res.ok) {
        if (res.status === 401) {
          setSelectedRow(null);
          setNeedsKeyPrompt(true);
          setError(res.error);
          return;
        }
        setDetailError(res.error);
        return;
      }
      setPlayerDetail(res.detail);
    });
  };

  const handleCloseInspector = () => {
    detailSeqRef.current += 1;
    setSelectedRow(null);
    setPlayerDetail(null);
    setDetailLoading(false);
    setDetailError(null);
  };

  const filteredPlayers = useMemo(() => {
    const rows = telemetry?.players ?? [];
    const now = telemetry?.generatedAt ?? Date.now();
    const q = searchQuery.trim().toLowerCase();

    return rows
      .filter((row) => {
        if (q && !row.displayTag.toLowerCase().includes(q)) {
          return false;
        }
        if (rosterFilter === 'ONLINE_NOW' && !row.liveStatus) {
          return false;
        }
        if (rosterFilter === 'ACTIVE_7D') {
          const isRecent = now - row.lastSeenAt <= SEVEN_DAYS_MS;
          if (!row.liveStatus && !isRecent) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'TIME_ONLINE':
            return b.totalOnlineSeconds - a.totalOnlineSeconds || b.lastSeenAt - a.lastSeenAt;
          case 'RATING':
            return b.rating - a.rating || b.wins - a.wins;
          case 'STORY_PROGRESS':
            return (
              b.storyHighestStage - a.storyHighestStage ||
              b.storyEncountersCleared - a.storyEncountersCleared ||
              b.lastSeenAt - a.lastSeenAt
            );
          case 'MATCHES': {
            const aTotal = a.wins + a.losses + a.draws;
            const bTotal = b.wins + b.losses + b.draws;
            return bTotal - aTotal || b.rating - a.rating;
          }
          case 'NEWEST':
            return b.createdAt - a.createdAt;
          case 'LAST_SEEN':
          default: {
            const aLive = a.liveStatus ? 1 : 0;
            const bLive = b.liveStatus ? 1 : 0;
            return bLive - aLive || b.lastSeenAt - a.lastSeenAt;
          }
        }
      });
  }, [telemetry, searchQuery, rosterFilter, sortBy]);

  const handleExportCsv = () => {
    const csv = buildTelemetryCsv(filteredPlayers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'booking-wars-player-telemetry.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const sortOptions = [
    { value: 'LAST_SEEN', label: 'Sort: Last Seen' },
    { value: 'TIME_ONLINE', label: 'Sort: Time Online' },
    { value: 'RATING', label: 'Sort: Rating' },
    { value: 'STORY_PROGRESS', label: 'Sort: Story Progress' },
    { value: 'MATCHES', label: 'Sort: Matches' },
    { value: 'NEWEST', label: 'Sort: Newest' },
  ];

  const filterCounts = useMemo(() => {
    const rows = telemetry?.players ?? [];
    const now = telemetry?.generatedAt ?? Date.now();
    let onlineNow = 0;
    let active7d = 0;
    for (const row of rows) {
      if (row.liveStatus) onlineNow += 1;
      if (row.liveStatus || now - row.lastSeenAt <= SEVEN_DAYS_MS) active7d += 1;
    }
    return { all: rows.length, onlineNow, active7d };
  }, [telemetry]);

  const storyStages = useMemo(() => {
    const funnel = telemetry?.insights.storyStageFunnel ?? [];
    const byStage = new Map<number, number>();
    for (const entry of funnel) {
      byStage.set(entry.stage, entry.playersReached);
    }
    const maxStage = Math.max(8, ...funnel.map((f) => f.stage));
    const list: Array<{ stage: number; playersReached: number }> = [];
    for (let s = 1; s <= maxStage; s += 1) {
      list.push({ stage: s, playersReached: byStage.get(s) ?? 0 });
    }
    return list;
  }, [telemetry]);

  const maxDailySessions = useMemo(() => {
    const days = telemetry?.insights.dailyActivity ?? [];
    return Math.max(1, ...days.map((d) => Math.max(d.activeSessions, d.matchesPlayed, d.newPlayers)));
  }, [telemetry]);

  const totalFinishCount = useMemo(() => {
    const reasons = telemetry?.insights.finishReasons ?? [];
    return reasons.reduce((sum, r) => sum + r.count, 0);
  }, [telemetry]);

  if (needsKeyPrompt) {
    return (
      <div data-testid="archive-telemetry-panel" className="py-4">
        <ArenaPanel
          variant="elevated"
          padding="lg"
          className="max-w-md mx-auto"
          title="Admin Telemetry Key Required"
          description="Enter the Arena Admin Key to inspect live player telemetry, session dwell logs, and match health metrics."
        >
          <form onSubmit={handleSubmitKey} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="archive-telemetry-key-input"
                className="block text-xs font-bold uppercase tracking-[0.08em]"
                style={{ color: 'var(--bw-text-secondary)' }}
              >
                Admin Key
              </label>
              <ArenaInput
                id="archive-telemetry-key-input"
                data-testid="archive-telemetry-key-input"
                type="password"
                autoComplete="off"
                value={keyDraft}
                onChange={setKeyDraft}
                placeholder="Enter admin access key"
                leadingContent={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 text-xs rounded-lg px-3 py-2 border"
                style={{
                  backgroundColor: 'var(--bw-crimson-deep)',
                  borderColor: 'var(--bw-border-crimson)',
                  color: 'var(--bw-crimson-bright)',
                }}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <ArenaButton
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              loading={isLoading}
              data-testid="archive-telemetry-key-submit"
              leftIcon={<KeyRound className="w-4 h-4" aria-hidden="true" />}
            >
              Unlock Telemetry
            </ArenaButton>
          </form>
        </ArenaPanel>
      </div>
    );
  }

  const overview = telemetry?.overview;

  return (
    <div data-testid="archive-telemetry-panel" className="space-y-6">
      {/* Error / Offline Banner */}
      {error && (
        <ArenaPanel
          variant="iron"
          padding="sm"
          role="alert"
          style={{
            backgroundColor: 'var(--bw-crimson-deep)',
            borderColor: 'var(--bw-border-crimson)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2" style={{ color: 'var(--bw-crimson-bright)' }}>
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2">
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={() => void loadTelemetry(activeKey)}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Retry
              </ArenaButton>
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={() => {
                  setActiveKey('');
                  setNeedsKeyPrompt(true);
                  setError(null);
                }}
              >
                Change Key
              </ArenaButton>
            </div>
          </div>
        </ArenaPanel>
      )}

      {/* Initial Loading State */}
      {isLoading && !telemetry && (
        <ArenaPanel variant="iron" padding="lg" className="text-center py-12">
          <div className="inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--bw-brass-bright)' }}>
            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Loading Operator Telemetry...</span>
          </div>
        </ArenaPanel>
      )}

      {telemetry && overview && (
        <>
          {/* KPI Overview Strip (5 Cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <ArenaPanel variant="elevated" padding="sm">
              <div className="flex items-start gap-3">
                <div
                  className="p-2 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: 'rgba(185, 139, 58, 0.16)',
                    borderColor: 'var(--bw-border-brass)',
                    color: 'var(--bw-brass-bright)',
                  }}
                  aria-hidden="true"
                >
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-bold tracking-[0.08em]" style={{ color: 'var(--bw-text-muted)' }}>
                    Total Operators
                  </div>
                  <div className="bw-font-mono text-xl font-black" style={{ color: 'var(--bw-text-primary)' }}>
                    {overview.totalPlayers}
                  </div>
                  <div className="bw-font-mono text-[10px] mt-0.5" style={{ color: 'var(--bw-brass-bright)' }}>
                    +{overview.newPlayers24h} today / +{overview.newPlayers7d} 7d
                  </div>
                </div>
              </div>
            </ArenaPanel>

            <ArenaPanel variant="elevated" padding="sm">
              <div className="flex items-start gap-3">
                <div
                  className="p-2 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: 'var(--bw-emerald-deep)',
                    borderColor: 'rgba(110, 231, 183, 0.45)',
                    color: 'var(--bw-emerald-bright)',
                  }}
                  aria-hidden="true"
                >
                  <Activity className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-bold tracking-[0.08em]" style={{ color: 'var(--bw-text-muted)' }}>
                    Online Right Now
                  </div>
                  <div className="bw-font-mono text-xl font-black" style={{ color: 'var(--bw-emerald-bright)' }}>
                    {overview.liveOnlineCount}
                  </div>
                  <div className="bw-font-mono text-[10px] mt-0.5 truncate" style={{ color: 'var(--bw-text-secondary)' }}>
                    Lobby {overview.liveInLobbyCount} · Queue {overview.liveSearchingCount} · Match {overview.liveInMatchCount}
                  </div>
                </div>
              </div>
            </ArenaPanel>

            <ArenaPanel variant="elevated" padding="sm">
              <div className="flex items-start gap-3">
                <div
                  className="p-2 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: 'var(--bw-cobalt-deep)',
                    borderColor: 'rgba(96, 165, 250, 0.45)',
                    color: 'var(--bw-cobalt-bright)',
                  }}
                  aria-hidden="true"
                >
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-bold tracking-[0.08em]" style={{ color: 'var(--bw-text-muted)' }}>
                    Active Players
                  </div>
                  <div className="bw-font-mono text-xl font-black" style={{ color: 'var(--bw-cobalt-bright)' }}>
                    {overview.activePlayers24h} / {overview.activePlayers7d}
                  </div>
                  <div className="bw-font-mono text-[10px] mt-0.5" style={{ color: 'var(--bw-text-secondary)' }}>
                    24h / 7d active
                  </div>
                </div>
              </div>
            </ArenaPanel>

            <ArenaPanel variant="elevated" padding="sm">
              <div className="flex items-start gap-3">
                <div
                  className="p-2 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: 'rgba(185, 139, 58, 0.16)',
                    borderColor: 'var(--bw-border-brass)',
                    color: 'var(--bw-brass-bright)',
                  }}
                  aria-hidden="true"
                >
                  <Swords className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-bold tracking-[0.08em]" style={{ color: 'var(--bw-text-muted)' }}>
                    Online Matches
                  </div>
                  <div className="bw-font-mono text-xl font-black" style={{ color: 'var(--bw-text-primary)' }}>
                    {overview.totalMatches}
                  </div>
                  <div className="bw-font-mono text-[10px] mt-0.5" style={{ color: 'var(--bw-text-secondary)' }}>
                    +{overview.matches24h} 24h · avg {overview.avgMatchTurns.toFixed(1)} turns
                  </div>
                </div>
              </div>
            </ArenaPanel>

            <ArenaPanel variant="elevated" padding="sm">
              <div className="flex items-start gap-3">
                <div
                  className="p-2 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: 'rgba(185, 139, 58, 0.14)',
                    borderColor: 'var(--bw-border-brass)',
                    color: 'var(--bw-brass-bright)',
                  }}
                  aria-hidden="true"
                >
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-bold tracking-[0.08em]" style={{ color: 'var(--bw-text-muted)' }}>
                    Time Online
                  </div>
                  <div className="bw-font-mono text-xl font-black" style={{ color: 'var(--bw-brass-bright)' }}>
                    {formatTelemetryDuration(overview.totalOnlineSeconds)}
                  </div>
                  <div className="bw-font-mono text-[10px] mt-0.5" style={{ color: 'var(--bw-text-secondary)' }}>
                    avg {formatTelemetryDuration(overview.avgOnlineSeconds)} / op
                  </div>
                </div>
              </div>
            </ArenaPanel>
          </div>

          {/* Controls & Player Roster Table */}
          <ArenaPanel
            variant="iron"
            padding="md"
            title="Operator Roster"
            description={`Updated ${formatTelemetryRelativeTime(telemetry.generatedAt)} · Click any operator row for deep telemetry inspection.`}
            headerActions={
              <div className="flex flex-wrap items-center gap-2">
                <ArenaButton
                  variant="utility"
                  size="sm"
                  loading={isLoading}
                  onClick={() => void loadTelemetry(activeKey)}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Refresh
                </ArenaButton>
                <ArenaButton
                  variant="secondary"
                  size="sm"
                  onClick={handleExportCsv}
                  disabled={filteredPlayers.length === 0}
                  leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Export CSV
                </ArenaButton>
              </div>
            }
          >
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="w-full lg:max-w-xs">
                  <ArenaInput
                    size="sm"
                    type="text"
                    aria-label="Search operators by tag"
                    placeholder="Search operator tag..."
                    value={searchQuery}
                    onChange={setSearchQuery}
                    leadingContent={<Search className="w-3.5 h-3.5" aria-hidden="true" />}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <ArenaFilterGroup
                    ariaLabel="Filter operators by activity"
                    value={rosterFilter}
                    onChange={setRosterFilter}
                    options={[
                      { value: 'ALL', label: 'All', count: filterCounts.all },
                      { value: 'ONLINE_NOW', label: 'Online Now', count: filterCounts.onlineNow },
                      { value: 'ACTIVE_7D', label: 'Active 7d', count: filterCounts.active7d },
                    ]}
                  />

                  <div className="w-44">
                    <ArenaSelect
                      size="sm"
                      aria-label="Sort operator roster"
                      value={sortBy}
                      onChange={(val) => setSortBy(val as RosterSort)}
                      options={sortOptions}
                    />
                  </div>
                </div>
              </div>

              {/* Roster Table */}
              <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--bw-border-iron)' }}>
                <table
                  data-testid="archive-telemetry-table"
                  className="w-full text-left border-collapse text-xs"
                >
                  <thead>
                    <tr
                      className="border-b text-[10px] uppercase tracking-[0.08em]"
                      style={{
                        backgroundColor: 'var(--bw-surface-obsidian)',
                        borderColor: 'var(--bw-border-iron)',
                        color: 'var(--bw-text-muted)',
                      }}
                    >
                      <th className="py-2.5 px-3 font-bold">Operator</th>
                      <th className="py-2.5 px-3 font-bold">Status / Last Seen</th>
                      <th className="py-2.5 px-3 font-bold">Time Online</th>
                      <th className="py-2.5 px-3 font-bold">Story Mode</th>
                      <th className="py-2.5 px-3 font-bold">Decks &amp; Secrets</th>
                      <th className="py-2.5 px-3 font-bold">PvP</th>
                      <th className="py-2.5 px-3 font-bold">Slots</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPlayers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-10 px-4 text-center italic"
                          style={{ color: 'var(--bw-text-muted)' }}
                        >
                          No operators match the active filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredPlayers.map((row) => (
                        <tr
                          key={row.playerId}
                          data-testid="archive-telemetry-player-row"
                          tabIndex={0}
                          role="button"
                          aria-label={`Inspect operator ${row.displayTag}`}
                          onClick={() => handleOpenInspector(row)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenInspector(row);
                            }
                          }}
                          className="border-b last:border-b-0 transition-colors duration-150 motion-reduce:transition-none hover:bg-amber-500/[0.06] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--bw-focus-ring)] cursor-pointer"
                          style={{ borderColor: 'var(--bw-divider-subtle)' }}
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold" style={{ color: 'var(--bw-text-primary)' }}>
                                {row.displayTag}
                              </span>
                              {row.topBadge && <TopFiveBadgePlaque badge={row.topBadge} compact />}
                              {typeof row.rank === 'number' && (
                                <span className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                                  #{row.rank}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            {row.liveStatus ? (
                              <div className="inline-flex items-center gap-1.5">
                                <span
                                  className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse motion-reduce:animate-none shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="font-semibold text-emerald-300">
                                  {formatLiveStatusLabel(row.liveStatus)}
                                </span>
                              </div>
                            ) : (
                              <div>
                                <div style={{ color: 'var(--bw-text-secondary)' }}>
                                  {formatTelemetryRelativeTime(row.lastSeenAt, telemetry.generatedAt)}
                                </div>
                                {row.lastActivity && (
                                  <div className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                                    {row.lastActivity}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-3 bw-font-mono">
                            <div style={{ color: 'var(--bw-text-primary)' }}>
                              {formatTelemetryDuration(row.totalOnlineSeconds)}
                            </div>
                            <div className="text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                              {row.sessionCount} {row.sessionCount === 1 ? 'session' : 'sessions'}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 bw-font-mono">
                            <div style={{ color: 'var(--bw-brass-bright)' }}>
                              Stage {row.storyHighestStage}
                            </div>
                            <div className="text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                              {row.storyEncountersCleared} cleared
                            </div>
                          </td>

                          <td className="py-2.5 px-3 bw-font-mono">
                            <span style={{ color: 'var(--bw-text-secondary)' }}>
                              {row.savedDeckCount} decks · {row.secretCardsCount} secret
                            </span>
                          </td>

                          <td className="py-2.5 px-3 bw-font-mono">
                            <div style={{ color: 'var(--bw-text-primary)' }}>{row.rating}</div>
                            <div className="text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                              {row.wins}–{row.losses}–{row.draws}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 bw-font-mono">
                            <div style={{ color: 'var(--bw-brass-bright)' }}>
                              {row.slotHighScore.toLocaleString()}
                            </div>
                            {row.slotJackpots > 0 && (
                              <div className="text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                                {row.slotJackpots} {row.slotJackpots === 1 ? 'jackpot' : 'jackpots'}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </ArenaPanel>

          {/* Game Health & Meta Insights (4 Cards) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 1. Story Mode Drop-Off Funnel */}
            <ArenaPanel
              variant="iron"
              padding="md"
              title="Story Mode Drop-Off Funnel"
              description="Share of registered operators reaching each campaign stage."
            >
              <div className="space-y-2.5">
                {storyStages.map((entry) => {
                  const pct =
                    overview.totalPlayers > 0
                      ? Math.min(100, Math.round((entry.playersReached / overview.totalPlayers) * 100))
                      : 0;
                  return (
                    <div key={entry.stage} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold" style={{ color: 'var(--bw-text-secondary)' }}>
                          Stage {entry.stage}
                        </span>
                        <span className="bw-font-mono text-[11px]" style={{ color: 'var(--bw-brass-bright)' }}>
                          {entry.playersReached} ({pct}%)
                        </span>
                      </div>
                      <div
                        className="h-2 rounded-full overflow-hidden border"
                        style={{
                          backgroundColor: 'var(--bw-surface-obsidian)',
                          borderColor: 'var(--bw-border-iron)',
                        }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: 'var(--bw-brass-bright)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </ArenaPanel>

            {/* 2. Supervisor Online Meta */}
            <ArenaPanel
              variant="iron"
              padding="md"
              title="Supervisor Online Meta"
              description="Most deployed supervisors across recorded online matches."
            >
              {telemetry.insights.supervisorStats.length === 0 ? (
                <p className="text-xs italic py-6 text-center" style={{ color: 'var(--bw-text-muted)' }}>
                  No online supervisor telemetry recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {telemetry.insights.supervisorStats.map((sup) => {
                    const artUrl = resolveCardArtwork(sup.supervisorCardId);
                    const supName = supervisorNameMap.get(sup.supervisorCardId) ?? sup.supervisorCardId;
                    return (
                      <div
                        key={sup.supervisorCardId}
                        className="flex items-center justify-between gap-3 p-2 rounded-lg border"
                        style={{
                          backgroundColor: 'var(--bw-surface-obsidian)',
                          borderColor: 'var(--bw-border-iron)',
                        }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-9 h-9 rounded-md border overflow-hidden shrink-0 flex items-center justify-center"
                            style={{
                              backgroundColor: 'var(--bw-surface-iron-950)',
                              borderColor: 'var(--bw-border-brass)',
                            }}
                          >
                            {artUrl ? (
                              <img
                                src={artUrl}
                                alt={supName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Trophy className="w-4 h-4" style={{ color: 'var(--bw-brass-bright)' }} aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate" style={{ color: 'var(--bw-text-primary)' }}>
                              {supName}
                            </div>
                            <div className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                              {sup.matches} {sup.matches === 1 ? 'match' : 'matches'} · {sup.wins} wins
                            </div>
                          </div>
                        </div>

                        <ArenaStatusBadge status={sup.winRate >= 50 ? 'success' : 'neutral'} className="bw-font-mono">
                          {Math.round(sup.winRate)}% WR
                        </ArenaStatusBadge>
                      </div>
                    );
                  })}
                </div>
              )}
            </ArenaPanel>

            {/* 3. Match Finish Breakdown */}
            <ArenaPanel
              variant="iron"
              padding="md"
              title="Match Finish Breakdown"
              description="How online matches conclude (victory, concede, disconnect forfeit, draw)."
            >
              {telemetry.insights.finishReasons.length === 0 ? (
                <p className="text-xs italic py-6 text-center" style={{ color: 'var(--bw-text-muted)' }}>
                  No completed online matches recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {telemetry.insights.finishReasons.map((item) => {
                    const meta = formatFinishReasonLabel(item.reason);
                    const pct =
                      totalFinishCount > 0
                        ? Math.round((item.count / totalFinishCount) * 100)
                        : 0;
                    return (
                      <div key={item.reason} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold" style={{ color: 'var(--bw-text-primary)' }}>
                            {meta.label}
                          </span>
                          <span className="bw-font-mono text-[11px]" style={{ color: 'var(--bw-text-secondary)' }}>
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div
                          className="h-2 rounded-full overflow-hidden border"
                          style={{
                            backgroundColor: 'var(--bw-surface-obsidian)',
                            borderColor: 'var(--bw-border-iron)',
                          }}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: meta.barColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ArenaPanel>

            {/* 4. 14-Day Activity */}
            <ArenaPanel
              variant="iron"
              padding="md"
              title="14-Day Activity"
              description="Daily active sessions, new operator registrations, and online matches."
            >
              {telemetry.insights.dailyActivity.length === 0 ? (
                <p className="text-xs italic py-6 text-center" style={{ color: 'var(--bw-text-muted)' }}>
                  No 14-day activity recorded yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {telemetry.insights.dailyActivity.map((day) => {
                    const sessionPct = Math.round((day.activeSessions / maxDailySessions) * 100);
                    const matchPct = Math.round((day.matchesPlayed / maxDailySessions) * 100);
                    return (
                      <div
                        key={day.dayKey}
                        className="grid grid-cols-[74px_1fr_auto] items-center gap-3 text-[11px]"
                      >
                        <span className="bw-font-mono" style={{ color: 'var(--bw-text-muted)' }}>
                          {day.dayKey.slice(5)}
                        </span>
                        <div className="space-y-1">
                          <div
                            className="h-1.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--bw-surface-obsidian)' }}
                            title={`${day.activeSessions} sessions`}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${sessionPct}%`,
                                backgroundColor: 'var(--bw-brass-bright)',
                              }}
                            />
                          </div>
                          <div
                            className="h-1.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--bw-surface-obsidian)' }}
                            title={`${day.matchesPlayed} matches`}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${matchPct}%`,
                                backgroundColor: 'var(--bw-cobalt-bright)',
                              }}
                            />
                          </div>
                        </div>
                        <span className="bw-font-mono text-[10px] whitespace-nowrap" style={{ color: 'var(--bw-text-secondary)' }}>
                          {day.activeSessions}s · {day.matchesPlayed}m · +{day.newPlayers}
                        </span>
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-4 pt-2 border-t text-[10px]" style={{ borderColor: 'var(--bw-divider-subtle)', color: 'var(--bw-text-muted)' }}>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--bw-brass-bright)' }} />
                      Sessions (s)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--bw-cobalt-bright)' }} />
                      Matches (m)
                    </span>
                    <span>+ New Operators</span>
                  </div>
                </div>
              )}
            </ArenaPanel>
          </div>
        </>
      )}

      {/* Player Inspector Modal */}
      <ArenaModal
        isOpen={Boolean(selectedRow)}
        onClose={handleCloseInspector}
        size="xl"
        icon={<BarChart3 className="w-4 h-4" />}
        title={selectedRow ? `Operator Dossier · ${selectedRow.displayTag}` : 'Operator Dossier'}
        description={
          selectedRow
            ? `Player ID: ${selectedRow.playerId} · Joined ${formatAbsoluteTimestamp(selectedRow.createdAt)}`
            : undefined
        }
        footer={
          <ArenaButton variant="utility" size="sm" onClick={handleCloseInspector}>
            Close
          </ArenaButton>
        }
      >
        <div data-testid="archive-telemetry-player-modal" className="space-y-5">
          {detailLoading && (
            <div className="py-8 text-center text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--bw-brass-bright)' }}>
              Loading full operator telemetry...
            </div>
          )}

          {detailError && (
            <div
              role="alert"
              className="rounded-lg px-3 py-2 text-xs border"
              style={{
                backgroundColor: 'var(--bw-crimson-deep)',
                borderColor: 'var(--bw-border-crimson)',
                color: 'var(--bw-crimson-bright)',
              }}
            >
              {detailError}
            </div>
          )}

          {playerDetail && (
            <>
              {/* Top Summary + Favorite Supervisor Portrait */}
              <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-4 items-center">
                {(() => {
                  const supId = playerDetail.player.favoriteSupervisorId;
                  const artUrl = supId ? resolveCardArtwork(supId) : null;
                  const supName = supId ? supervisorNameMap.get(supId) ?? supId : 'None deployed';
                  return (
                    <div className="flex items-center gap-3 p-3 rounded-xl border" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                      <div className="w-16 h-20 rounded-lg border overflow-hidden shrink-0 flex items-center justify-center" style={{ backgroundColor: 'var(--bw-surface-iron-950)', borderColor: 'var(--bw-border-brass)' }}>
                        {artUrl ? (
                          <img src={artUrl} alt={supName} className="w-full h-full object-cover" />
                        ) : (
                          <Trophy className="w-5 h-5" style={{ color: 'var(--bw-brass-bright)' }} aria-hidden="true" />
                        )}
                      </div>
                      <div>
                        <div className="text-[10px] uppercase font-bold tracking-[0.08em]" style={{ color: 'var(--bw-text-muted)' }}>
                          Favorite Supervisor
                        </div>
                        <div className="text-xs font-bold mt-0.5" style={{ color: 'var(--bw-text-primary)' }}>
                          {supName}
                        </div>
                        {playerDetail.player.topBadge && (
                          <div className="mt-1.5">
                            <TopFiveBadgePlaque badge={playerDetail.player.topBadge} compact />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg border" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                    <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--bw-text-muted)' }}>
                      Rating / Record
                    </div>
                    <div className="bw-font-mono font-bold mt-0.5" style={{ color: 'var(--bw-text-primary)' }}>
                      {playerDetail.player.rating}
                    </div>
                    <div className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-secondary)' }}>
                      {playerDetail.player.wins}W–{playerDetail.player.losses}L–{playerDetail.player.draws}D
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg border" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                    <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--bw-text-muted)' }}>
                      Time Online
                    </div>
                    <div className="bw-font-mono font-bold mt-0.5" style={{ color: 'var(--bw-brass-bright)' }}>
                      {formatTelemetryDuration(playerDetail.player.totalOnlineSeconds)}
                    </div>
                    <div className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-secondary)' }}>
                      {playerDetail.player.sessionCount} sessions
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg border" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                    <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--bw-text-muted)' }}>
                      Last Cloud Save
                    </div>
                    <div className="bw-font-mono font-bold mt-0.5" style={{ color: 'var(--bw-text-primary)' }}>
                      {playerDetail.saveUpdatedAt
                        ? formatTelemetryRelativeTime(playerDetail.saveUpdatedAt)
                        : 'No save'}
                    </div>
                    <div className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-secondary)' }}>
                      {formatAbsoluteTimestamp(playerDetail.saveUpdatedAt)}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg border" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                    <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--bw-text-muted)' }}>
                      Secrets &amp; Slots
                    </div>
                    <div className="bw-font-mono font-bold mt-0.5 flex items-center gap-1" style={{ color: 'var(--bw-brass-bright)' }}>
                      <Coins className="w-3 h-3" aria-hidden="true" />
                      <span>{playerDetail.player.slotHighScore.toLocaleString()}</span>
                    </div>
                    <div className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-secondary)' }}>
                      {playerDetail.player.secretCardsCount} secrets · {playerDetail.player.slotJackpots} jackpots
                    </div>
                  </div>
                </div>
              </div>

              {/* Story Cleared Encounters & Saved Decks */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--bw-brass-bright)' }}>
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      Story Encounters Cleared ({playerDetail.storyCompletedEncounterIds.length})
                    </span>
                    <span className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                      Highest Stage {playerDetail.player.storyHighestStage}
                    </span>
                  </div>
                  {playerDetail.storyCompletedEncounterIds.length === 0 ? (
                    <p className="text-[11px] italic" style={{ color: 'var(--bw-text-muted)' }}>
                      No story encounters cleared yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                      {playerDetail.storyCompletedEncounterIds.map((encId) => (
                        <ArenaStatusBadge key={encId} status="neutral" className="bw-font-mono text-[10px]">
                          {encId}
                        </ArenaStatusBadge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--bw-brass-bright)' }}>
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      Saved Decks ({playerDetail.savedDeckNames.length})
                    </span>
                  </div>
                  {playerDetail.savedDeckNames.length === 0 ? (
                    <p className="text-[11px] italic" style={{ color: 'var(--bw-text-muted)' }}>
                      No saved decks in cloud save.
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs max-h-32 overflow-y-auto">
                      {playerDetail.savedDeckNames.map((deckName, idx) => (
                        <li
                          key={`${deckName}-${idx}`}
                          className="px-2 py-1 rounded border"
                          style={{
                            backgroundColor: 'var(--bw-surface-iron-950)',
                            borderColor: 'var(--bw-divider-subtle)',
                            color: 'var(--bw-text-primary)',
                          }}
                        >
                          {deckName}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Recent Sessions & Recent Online Matches */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                  <div className="text-xs font-bold inline-flex items-center gap-1.5" style={{ color: 'var(--bw-brass-bright)' }}>
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    Recent Session Logs
                  </div>
                  {playerDetail.recentSessions.length === 0 ? (
                    <p className="text-[11px] italic" style={{ color: 'var(--bw-text-muted)' }}>
                      No recent session logs recorded.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto text-[11px]">
                      {playerDetail.recentSessions.map((sess) => (
                        <div
                          key={sess.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border"
                          style={{
                            backgroundColor: 'var(--bw-surface-iron-950)',
                            borderColor: 'var(--bw-divider-subtle)',
                          }}
                        >
                          <div className="flex items-center gap-2">
                            <ArenaStatusBadge status="cobalt" className="bw-font-mono text-[9px]">
                              {sess.source}
                            </ArenaStatusBadge>
                            <span className="bw-font-mono font-bold" style={{ color: 'var(--bw-text-primary)' }}>
                              {formatTelemetryDuration(sess.durationSeconds)}
                            </span>
                          </div>
                          <span className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                            {formatAbsoluteTimestamp(sess.endedAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--bw-surface-obsidian)', borderColor: 'var(--bw-border-iron)' }}>
                  <div className="text-xs font-bold inline-flex items-center gap-1.5" style={{ color: 'var(--bw-brass-bright)' }}>
                    <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                    Recent Online Matches
                  </div>
                  {playerDetail.recentMatches.length === 0 ? (
                    <p className="text-[11px] italic" style={{ color: 'var(--bw-text-muted)' }}>
                      No online matches recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto text-[11px]">
                      {playerDetail.recentMatches.map((m) => {
                        const badgeStatus =
                          m.outcome === 'WIN'
                            ? 'success'
                            : m.outcome === 'LOSS'
                              ? 'crimson'
                              : 'neutral';
                        return (
                          <div
                            key={m.matchId}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border"
                            style={{
                              backgroundColor: 'var(--bw-surface-iron-950)',
                              borderColor: 'var(--bw-divider-subtle)',
                            }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <ArenaStatusBadge status={badgeStatus} className="bw-font-mono text-[9px]">
                                  {m.outcome}
                                </ArenaStatusBadge>
                                <span className="font-semibold truncate" style={{ color: 'var(--bw-text-primary)' }}>
                                  vs {m.opponentTag}
                                </span>
                              </div>
                              <div className="bw-font-mono text-[10px] mt-0.5" style={{ color: 'var(--bw-text-muted)' }}>
                                {m.finishReason} · {m.turns}t · {m.ratingDelta >= 0 ? `+${m.ratingDelta}` : m.ratingDelta} MMR
                              </div>
                            </div>
                            <span className="bw-font-mono text-[10px] shrink-0" style={{ color: 'var(--bw-text-muted)' }}>
                              {formatAbsoluteTimestamp(m.endedAt)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </ArenaModal>
    </div>
  );
};
