-- BOOKING WARS — Cloudflare D1 Schema: Accounts, Sessions, Cloud Saves, Match Records

CREATE TABLE IF NOT EXISTS players (
  player_id TEXT PRIMARY KEY,
  display_tag TEXT NOT NULL,
  tag_normalized TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  recovery_hash TEXT,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  rating INTEGER NOT NULL DEFAULT 1000,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  current_streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  favorite_supervisor_id TEXT,
  slot_high_score INTEGER NOT NULL DEFAULT 0,
  slot_jackpots INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS player_saves (
  player_id TEXT PRIMARY KEY REFERENCES players(player_id) ON DELETE CASCADE,
  payload_json TEXT NOT NULL,
  save_version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS match_records (
  match_id TEXT PRIMARY KEY,
  p1_id TEXT NOT NULL,
  p2_id TEXT NOT NULL,
  p1_tag TEXT NOT NULL,
  p2_tag TEXT NOT NULL,
  winner_id TEXT,
  finish_reason TEXT NOT NULL,
  turns INTEGER NOT NULL,
  p1_rating_delta INTEGER NOT NULL DEFAULT 0,
  p2_rating_delta INTEGER NOT NULL DEFAULT 0,
  p1_supervisor_id TEXT,
  p2_supervisor_id TEXT,
  ended_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_players_rating ON players(rating DESC, wins DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_players_slot ON players(slot_high_score DESC, slot_jackpots DESC, rating DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_player ON sessions(player_id);
CREATE INDEX IF NOT EXISTS idx_match_records_p1 ON match_records(p1_id, ended_at DESC);
CREATE INDEX IF NOT EXISTS idx_match_records_p2 ON match_records(p2_id, ended_at DESC);
CREATE INDEX IF NOT EXISTS idx_match_records_ended_at ON match_records(ended_at DESC);
