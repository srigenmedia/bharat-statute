-- BharatStatute Self-Serve API Keys (SHA-256 hashed at rest, zero plaintext storage)

CREATE TABLE IF NOT EXISTS api_keys (
  key_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_statute_api_keys_tenant ON api_keys(tenant_id, created_at DESC);
