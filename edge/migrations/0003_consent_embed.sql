-- Phase 1 Surya Rail: Zero-PII DPDP Consent Sites & Cryptographic Receipt Ledger

CREATE TABLE IF NOT EXISTS consent_sites (
  site_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  site_name TEXT NOT NULL,
  allowed_origins_json TEXT NOT NULL,
  grievance_email TEXT NOT NULL,
  dpo_url TEXT NOT NULL DEFAULT '',
  notice_version TEXT NOT NULL DEFAULT 'v1',
  purposes_json TEXT NOT NULL,
  default_lang TEXT NOT NULL DEFAULT 'en',
  enabled_langs_json TEXT NOT NULL,
  tier_id TEXT NOT NULL DEFAULT 'embed_free',
  monthly_receipt_limit INTEGER NOT NULL DEFAULT 1000,
  show_badge INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_consent_sites_tenant ON consent_sites(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS consent_monthly_usage (
  site_id TEXT NOT NULL,
  month_utc TEXT NOT NULL,
  receipt_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (site_id, month_utc)
);

CREATE TABLE IF NOT EXISTS consent_receipts (
  receipt_id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  token_sha256 TEXT NOT NULL,
  action TEXT NOT NULL,
  notice_version TEXT NOT NULL,
  language TEXT NOT NULL,
  purposes_json TEXT NOT NULL,
  receipt_sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_consent_receipts_site_time ON consent_receipts(site_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consent_receipts_token ON consent_receipts(site_id, token_sha256, created_at DESC);
