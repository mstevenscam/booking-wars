import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, ChevronRight, Crown, Flame, Loader2, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import {
  getTopFiveLeaderboardBadge,
  type LeaderboardEntry,
} from '../../../../worker/src/protocol';
import { accountClient } from '../../multiplayer/accountClient';

export interface TopFiveBadgePlaqueProps {
  badge: string | null | undefined;
  compact?: boolean;
  testId?: string;
}

export const TopFiveBadgePlaque: React.FC<TopFiveBadgePlaqueProps> = ({
  badge,
  compact = false,
  testId,
}) => {
  if (!badge) return null;
  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center gap-1 rounded-md border border-amber-400/60 bg-gradient-to-b from-amber-400/25 via-amber-500/18 to-amber-900/30 font-black tracking-wide text-amber-200 shadow-[inset_0_1px_0_rgba(253,230,138,0.3)] shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
      }`}
      title={`Top 5 Honor: ${badge}`}
    >
      <Crown className={compact ? 'w-2.5 h-2.5 text-amber-300' : 'w-3 h-3 text-amber-300'} />
      <span>{badge}</span>
    </span>
  );
};

export interface LeaderboardPanelProps {
  onSelectOperator?: (playerId: string, displayTag: string) => void;
  currentPlayerId?: string | null;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  onSelectOperator,
  currentPlayerId = null,
}) => {
  const [mode, setMode] = useState<'pvp' | 'slot'>('pvp');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [selfStanding, setSelfStanding] = useState<LeaderboardEntry | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const requestSeqRef = useRef<number>(0);

  const loadLeaderboard = useCallback(async (targetMode: 'pvp' | 'slot') => {
    const seq = ++requestSeqRef.current;
    setIsLoading(true);
    try {
      const res = await accountClient.fetchLeaderboard(targetMode, 25);
      if (requestSeqRef.current !== seq) return;
      setEntries(res.entries);
      setSelfStanding(res.selfStanding);
    } finally {
      if (requestSeqRef.current === seq) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const seq = ++requestSeqRef.current;
    let active = true;
    setIsLoading(true);
    void accountClient.fetchLeaderboard(mode, 25).then(
      (res) => {
        if (!active || requestSeqRef.current !== seq) return;
        setEntries(res.entries);
        setSelfStanding(res.selfStanding);
        setIsLoading(false);
      },
      () => {
        if (!active || requestSeqRef.current !== seq) return;
        setIsLoading(false);
      }
    );
    return () => {
      active = false;
      requestSeqRef.current += 1;
    };
  }, [mode]);

  const formatWinPercent = (entry: LeaderboardEntry) => {
    if (typeof entry.winRate === 'number' && Number.isFinite(entry.winRate)) {
      return `${Math.round(entry.winRate)}%`;
    }
    const total = entry.wins + entry.losses + entry.draws;
    if (total === 0) return '0%';
    return `${Math.round((entry.wins / total) * 100)}%`;
  };

  return (
    <div className="space-y-3">
      {/* Sub-Toggle & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-amber-500/25">
          <button
            type="button"
            data-testid="mp-leaderboard-tab-pvp"
            onClick={() => setMode('pvp')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
              mode === 'pvp'
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Top Operators</span>
          </button>
          <button
            type="button"
            data-testid="mp-leaderboard-tab-slot"
            onClick={() => setMode('slot')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
              mode === 'slot'
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Slot High Scores</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadLeaderboard(mode)}
          disabled={isLoading}
          aria-label="Refresh leaderboard"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300 hover:text-amber-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Leaderboard List */}
      <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 overflow-hidden">
        {isLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
            <span>Loading Booking Centre ledger...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-400">
            {mode === 'pvp'
              ? 'No ranked operators recorded yet. Finish an online shift to claim #1.'
              : 'No slot high scores posted yet. Pull the cabinet lever to set the bar!'}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
            {entries.map((entry) => {
              const badge =
                entry.topBadge ??
                (mode === 'pvp' ? getTopFiveLeaderboardBadge(entry.rank) : null);
              const isSelf = Boolean(currentPlayerId && entry.playerId === currentPlayerId);
              const isTopThree = entry.rank >= 1 && entry.rank <= 3;

              return (
                <button
                  key={`${mode}-${entry.playerId}`}
                  type="button"
                  data-testid="mp-leaderboard-row"
                  onClick={() => onSelectOperator?.(entry.playerId, entry.displayTag)}
                  className={`group w-full text-left px-3 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelf
                      ? 'bg-amber-500/12 hover:bg-amber-500/18'
                      : 'hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-black shrink-0 border ${
                        entry.rank === 1
                          ? 'bg-amber-400/25 border-amber-300/70 text-amber-200'
                          : isTopThree
                            ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                            : 'bg-slate-900 border-slate-700/80 text-slate-400'
                      }`}
                    >
                      #{entry.rank}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                          {entry.displayTag}
                        </span>
                        {badge && <TopFiveBadgePlaque badge={badge} compact />}
                      </div>

                      <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                        {mode === 'pvp' ? (
                          <>
                            <span>
                              {entry.wins}W-{entry.losses}L ({formatWinPercent(entry)})
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="inline-flex items-center gap-0.5 text-amber-300/85">
                              <Flame className="w-3 h-3" />
                              {entry.currentStreak}
                            </span>
                          </>
                        ) : (
                          <span>
                            {entry.slotJackpots}{' '}
                            {entry.slotJackpots === 1 ? 'Jackpot' : 'Jackpots'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right">
                      <div className="text-xs sm:text-sm font-mono font-black text-amber-200">
                        {mode === 'pvp' ? entry.rating : entry.slotHighScore}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        {mode === 'pvp' ? 'Rating' : 'Pts'}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 opacity-60 group-hover:opacity-100 group-hover:text-amber-300 transition-all">
                      <span className="hidden sm:inline">View</span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Your Standing Footer */}
      <div
        data-testid="mp-leaderboard-your-standing"
        className="rounded-xl border border-amber-500/40 bg-slate-950/90 px-3.5 py-2.5 flex items-center justify-between gap-3"
      >
        {selfStanding ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <Award className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-amber-100">
                  <span>Your Standing: #{selfStanding.rank}</span>
                  <span className="text-slate-400">·</span>
                  <span className="truncate">{selfStanding.displayTag}</span>
                  {(selfStanding.topBadge ??
                    (mode === 'pvp'
                      ? getTopFiveLeaderboardBadge(selfStanding.rank)
                      : null)) && (
                    <TopFiveBadgePlaque
                      badge={
                        selfStanding.topBadge ??
                        getTopFiveLeaderboardBadge(selfStanding.rank)
                      }
                      compact
                    />
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  {mode === 'pvp'
                    ? `${selfStanding.wins}W-${selfStanding.losses}L (${formatWinPercent(
                        selfStanding
                      )}) · Streak ${selfStanding.currentStreak}`
                    : `Jackpots: ${selfStanding.slotJackpots}`}
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-sm font-mono font-black text-amber-300">
                {mode === 'pvp' ? selfStanding.rating : selfStanding.slotHighScore}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                {mode === 'pvp' ? 'Rating' : 'Best Score'}
              </div>
            </div>
          </>
        ) : (
          <div className="text-xs text-slate-400">
            Your Standing: Sign in and post a {mode === 'pvp' ? 'match result' : 'slot spin'} to
            claim a spot on the ledger.
          </div>
        )}
      </div>
    </div>
  );
};
