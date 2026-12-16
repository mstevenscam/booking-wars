import React, { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Loader2,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
} from 'lucide-react';
import {
  getTopFiveLeaderboardBadge,
  type MatchRecordSummary,
  type OnlinePlayerSummary,
  type PlayerAccountProfile,
} from '../../../../worker/src/protocol';
import { resolveCardArtwork } from '../../archive/cardArtworkRegistry';
import { cardBridge } from '../../archive/cardBridge';
import { accountClient } from '../../multiplayer/accountClient';
import { ArenaButton } from '../ui/ArenaButton';
import { ArenaModal } from '../ui/ArenaModal';
import { TopFiveBadgePlaque } from './LeaderboardPanel';

export interface OperatorProfileModalProps {
  playerId: string | null;
  currentPlayerId?: string | null;
  onClose: () => void;
  onlinePlayer?: OnlinePlayerSummary | null;
  onChallenge?: (clientId: string) => void;
}

interface LoadedOperatorProfile {
  profile: PlayerAccountProfile;
  rank: number | null;
  topBadge: string | null;
  recentMatches: MatchRecordSummary[];
}

function formatRecordTime(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export const OperatorProfileModal: React.FC<OperatorProfileModalProps> = ({
  playerId,
  currentPlayerId = null,
  onClose,
  onlinePlayer = null,
  onChallenge,
}) => {
  const [data, setData] = useState<LoadedOperatorProfile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!playerId) {
      setData(null);
      setIsLoading(false);
      setNotFound(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    setNotFound(false);
    setData(null);

    void accountClient.fetchPlayerProfile(playerId).then((res) => {
      if (!active) return;
      if (!res) {
        setNotFound(true);
      } else {
        setData(res);
      }
      setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [playerId]);

  const supervisorMeta = useMemo(() => {
    const supId = data?.profile.favoriteSupervisorId || onlinePlayer?.supervisorCardId || null;
    if (!supId) return null;
    const artworkUrl = resolveCardArtwork(supId);
    let name = onlinePlayer?.supervisorName || supId;
    try {
      const staticCatalog = cardBridge.getStaticPlayableCatalogSync();
      const match = staticCatalog.find((c) => c.templateId === supId || c.id === supId);
      if (match?.name) name = match.name;
    } catch {
      // Fallback to id/onlinePlayer name
    }
    return { supId, artworkUrl, name };
  }, [data?.profile.favoriteSupervisorId, onlinePlayer?.supervisorCardId, onlinePlayer?.supervisorName]);

  const badge = data
    ? data.topBadge ?? getTopFiveLeaderboardBadge(data.rank)
    : onlinePlayer?.topBadge ?? null;

  const winRate = useMemo(() => {
    if (!data) return 0;
    const { wins, losses, draws } = data.profile;
    const total = wins + losses + draws;
    if (total <= 0) return 0;
    return Math.round((wins / total) * 100);
  }, [data]);

  const isSelf = Boolean(
    currentPlayerId &&
      (playerId === currentPlayerId ||
        (onlinePlayer?.playerId && onlinePlayer.playerId === currentPlayerId))
  );
  const opponentHasNoDeck = Boolean(
    onlinePlayer && (!onlinePlayer.deckName || onlinePlayer.deckName === 'No Deck Selected')
  );
  const canChallenge = Boolean(
    !isSelf && onlinePlayer && onlinePlayer.status === 'IN_LOBBY' && onChallenge
  );

  return (
    <ArenaModal
      isOpen={Boolean(playerId)}
      onClose={onClose}
      size="md"
      title={data?.profile.displayTag || onlinePlayer?.displayName || 'Operator File'}
      description={
        data
          ? data.rank !== null
            ? `Ranked #${data.rank} on the Booking Centre Ledger`
            : 'Registered Booking Centre Operator'
          : 'Booking Centre Operator Record'
      }
      icon={<UserCheck className="w-4 h-4" />}
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <ArenaButton
            variant="utility"
            size="sm"
            data-testid="mp-profile-close-btn"
            onClick={onClose}
          >
            Close
          </ArenaButton>
          {canChallenge && onlinePlayer && (
            <ArenaButton
              variant="primary"
              size="sm"
              data-testid="mp-profile-challenge-btn"
              disabled={opponentHasNoDeck}
              title={
                opponentHasNoDeck
                  ? 'Waiting for player to select a valid deck'
                  : `Challenge ${onlinePlayer.displayName}`
              }
              leftIcon={<Swords className="w-3.5 h-3.5" />}
              onClick={() => {
                onChallenge?.(onlinePlayer.clientId);
                onClose();
              }}
            >
              Challenge {onlinePlayer.displayName}
            </ArenaButton>
          )}
        </div>
      }
    >
      <div data-testid="mp-operator-profile-modal" className="space-y-4">
        {isLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
            <span>Loading operator dossier...</span>
          </div>
        ) : notFound || !data ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Operator profile could not be loaded right now.
          </div>
        ) : (
          <>
            {/* Top Identity & Favorite Supervisor */}
            <div className="rounded-xl border border-amber-500/35 bg-slate-950/80 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-14 h-16 rounded-xl overflow-hidden bg-slate-900 border border-amber-500/40 shrink-0 flex items-center justify-center">
                  {supervisorMeta?.artworkUrl ? (
                    <img
                      src={supervisorMeta.artworkUrl}
                      alt={supervisorMeta.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Shield className="w-6 h-6 text-amber-300/60" />
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-black text-amber-100 truncate">
                      {data.profile.displayTag}
                    </span>
                    {badge && <TopFiveBadgePlaque badge={badge} />}
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    {supervisorMeta
                      ? `Signature Supervisor: ${supervisorMeta.name}`
                      : 'No signature supervisor logged yet'}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-xl font-mono font-black text-amber-300">
                  {data.profile.rating}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  {data.rank !== null ? `Rank #${data.rank}` : 'Unranked'}
                </div>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex items-center gap-1">
                  <Trophy className="w-3 h-3 text-amber-400" />
                  <span>W-L-D</span>
                </div>
                <div className="mt-1 text-sm font-mono font-black text-slate-100">
                  {data.profile.wins}-{data.profile.losses}-{data.profile.draws}
                </div>
                <div className="text-[11px] text-emerald-300 font-semibold">{winRate}% Win Rate</div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-400" />
                  <span>Streaks</span>
                </div>
                <div className="mt-1 text-sm font-mono font-black text-slate-100">
                  {data.profile.currentStreak} Current
                </div>
                <div className="text-[11px] text-amber-300/90 font-semibold">
                  Best: {data.profile.bestStreak}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 col-span-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span>Booking Centre Slots</span>
                </div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-sm font-mono font-black text-amber-200">
                    High Score: {data.profile.slotHighScore}
                  </span>
                  <span className="text-xs font-mono text-slate-300">
                    {data.profile.slotJackpots}{' '}
                    {data.profile.slotJackpots === 1 ? 'Jackpot' : 'Jackpots'}
                  </span>
                </div>
              </div>
            </div>

            {/* Recent Matches */}
            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-amber-200/90">
                Recent Shifts
              </div>
              {data.recentMatches.length === 0 ? (
                <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-4 text-center text-xs text-slate-400">
                  No completed online matches recorded yet.
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800/90 bg-slate-950/65 divide-y divide-slate-800/70 max-h-48 overflow-y-auto">
                  {data.recentMatches.map((rec) => {
                    const deltaPrefix = rec.ratingDelta > 0 ? '+' : '';
                    return (
                      <div
                        key={rec.matchId}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase border ${
                              rec.outcome === 'WIN'
                                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                : rec.outcome === 'LOSS'
                                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                                  : 'bg-slate-800 border-slate-600 text-slate-300'
                            }`}
                          >
                            {rec.outcome}
                          </span>
                          <span className="text-slate-200 font-semibold truncate">
                            vs {rec.opponentTag}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px]">
                          <span
                            className={`font-bold ${
                              rec.ratingDelta > 0
                                ? 'text-emerald-300'
                                : rec.ratingDelta < 0
                                  ? 'text-rose-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {deltaPrefix}
                            {rec.ratingDelta}
                          </span>
                          <span className="text-slate-500">{rec.turns}T</span>
                          <span className="text-slate-500">{formatRecordTime(rec.endedAt)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </ArenaModal>
  );
};
