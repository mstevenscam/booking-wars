-- BOOKING WARS — Cloudflare D1 Migration 0004: Shift Tokens, Daily Claims & Locked Pack Unlocks

ALTER TABLE players ADD COLUMN shift_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN slot_pity_misses INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN last_daily_token_day TEXT;

CREATE TABLE IF NOT EXISTS player_unlocked_live_cards (
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  playable_card_id TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'SLOT_PRIZE',
  PRIMARY KEY (player_id, playable_card_id)
);

CREATE TABLE IF NOT EXISTS player_token_claims (
  claim_key TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  tokens_awarded INTEGER NOT NULL,
  source TEXT NOT NULL,
  claimed_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_unlocked_live_cards_player ON player_unlocked_live_cards(player_id);
CREATE INDEX IF NOT EXISTS idx_token_claims_player ON player_token_claims(player_id, claimed_at DESC);
