-- BOOKING WARS — Cloudflare D1 Migration 0003: Live Cards, Packs & Art Assets

CREATE TABLE IF NOT EXISTS live_card_packs (
  pack_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  delivery_mode TEXT NOT NULL DEFAULT 'DIRECT',
  status TEXT NOT NULL DEFAULT 'DRAFT',
  published_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS live_card_assets (
  asset_id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS live_cards (
  playable_card_id TEXT PRIMARY KEY,
  pack_id TEXT REFERENCES live_card_packs(pack_id) ON DELETE SET NULL,
  definition_json TEXT NOT NULL,
  front_asset_id TEXT REFERENCES live_card_assets(asset_id) ON DELETE SET NULL,
  back_asset_id TEXT REFERENCES live_card_assets(asset_id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  version INTEGER NOT NULL DEFAULT 1,
  published_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_live_cards_status ON live_cards(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_cards_pack ON live_cards(pack_id);
