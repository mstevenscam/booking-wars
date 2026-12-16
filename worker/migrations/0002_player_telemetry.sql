-- BOOKING WARS — Cloudflare D1 Migration 0002: Player Telemetry, Session Time Tracking & Analytics

ALTER TABLE players ADD COLUMN total_online_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN session_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN last_session_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN story_encounters_cleared INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN story_highest_stage INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN saved_deck_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN secret_cards_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN last_activity TEXT;

CREATE TABLE IF NOT EXISTS player_session_logs (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_session_logs_player ON player_session_logs(player_id, ended_at DESC);
CREATE INDEX IF NOT EXISTS idx_session_logs_ended_at ON player_session_logs(ended_at DESC);
