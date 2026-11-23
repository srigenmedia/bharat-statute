-- BharatStatute Week 2 Billing, Webhook Idempotency, Entitlements & Tamper-Evident Ledger

CREATE TABLE IF NOT EXISTS webhook_events (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  received_at_utc TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL,
  PRIMARY KEY (provider, event_id)
);

CREATE TABLE IF NOT EXISTS tenant_entitlements (
  tenant_id TEXT PRIMARY KEY,
  tier_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('inactive', 'active', 'past_due', 'cancelled')),
  monthly_call_limit INTEGER NOT NULL,
  calls_used INTEGER NOT NULL DEFAULT 0,
  period_end_utc TEXT,
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS billing_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_seq INTEGER NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_ref TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  base_minor INTEGER NOT NULL,
  tax_minor INTEGER NOT NULL,
  total_minor INTEGER NOT NULL,
  tax_regime TEXT NOT NULL,
  sac_or_purpose_code TEXT NOT NULL,
  prev_receipt_hash TEXT NOT NULL,
  receipt_hash TEXT NOT NULL,
  created_at_utc TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_billing_ledger_tenant ON billing_ledger (tenant_id, receipt_seq);
CREATE INDEX IF NOT EXISTS idx_tenant_entitlements_status ON tenant_entitlements (status);
