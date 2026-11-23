# BharatStatute Checkpoint State

- **Package**: `com.srigenmedia/bharat-statute`
- **Canonical URL**: `https://statute.srigenmedia.com`
- **Rulepack Version**: `2026.11.23-dpdp2025-fema2026`
- **Current Branch**: `feat/week2-edge-billing-ui-apps`

## Milestones

- [x] **Week 1 — Statutory Core, Hexagonal MCP Adapter & 9-Fault PR Gate**
  - Hexagonal domain modules (`dpdpObligations`, `breachDeadlines`, `consentNotice`, `exportEdfGst`)
  - Strict MCP catalog (`readOnlyHint: true`), input/zero-PII guard, JSON-RPC 2.0 adapter, injectable transport client
  - Golden statutory suite (`5` tests) + 9-fault `mcp-pr-gate.spec.ts` (`2` tests) emitting `eval-report.json` (`pass: true`)
  - `npm run typecheck`, `npm run lint` (`0` errors), and `npm test` (`7/7` passed)
- [x] **Week 2 — Cloudflare Edge Worker, Dual-Rail Billing, OAuth 2.1, 402 Overage & `ui://` MCP Apps**
  - Worker & D1 migration (`edge/wrangler.toml`, `edge/migrations/0001_statute_billing.sql`)
  - Frozen server SKU catalog (`skuCatalog.ts`) & SHA-256 `GENESIS_0000` ledger store (`ledgerStore.ts`)
  - Fail-closed Razorpay HMAC-SHA256 & cert-pinned PayPal webhooks + checkout/entitlement routes
  - OAuth 2.1 RFC 9728 / RFC 8707 guard (`oauthGuard.ts`), HTTP 402 `SRG-COMPUTE-UNIT-V1` handoff, Surya Sanctum landing & 4 Razorpay policy pages
  - Interactive `ui://` MCP Apps (`breach-countdown-card`, `consent-edf-validator-card`) wired into `toolCatalog.ts` & `serverAdapter.ts`
  - Full PR gate (`npm run typecheck`, `npm run lint`, `npm test` across `3` test suites) passing with zero `any` and zero live external network calls
- [ ] **Week 3 — Glama/Registry Packaging, Read-Only Observability & Final Release Gate**
  - Registry metadata validation & production telemetry schemas
  - Final security/BOLA/PII-zero audit prior to release

## Safety & Release Flags

- `X402_CRYPTO_ENABLED = "false"`
- `deploy_executed: false`
- `pushed_to_origin: false`
- `npm_published: false`
- `registry_published: false`
