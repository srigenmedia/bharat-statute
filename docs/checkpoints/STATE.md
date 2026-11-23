# BharatStatute Checkpoint State

- **Package**: `com.srigenmedia/bharat-statute`
- **Canonical URL**: `https://statute.srigenmedia.com`
- **Rulepack Version**: `2026.11.23-dpdp2025-fema2026`
- **Current Branch**: `feat/week3-bridge-docker-diagnostic`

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
- [x] **Week 3 — MIT npm Bridge, Official Registry / Glama / Docker Catalog & Public Readiness Diagnostic Scanner**
  - Canonical `distribution/listing-copy.json` char-capped copy, root `server.json` (`2025-12-11` schema), `distribution/DNS-VERIFICATION.md`, and `glama.json` parity with `/.well-known/glama.json`
  - Resilient thin MIT stdio-to-HTTP bridge (`packages/bharat-statute-mcp-bridge` / `@srigenmedia/bharat-statute-mcp` with `ERR-01`/`ERR-02`/`ERR-03` + `401`/`402` hints, clean `npm pack --dry-run`)
  - Non-root `node:22-alpine` Docker MCP Catalog (`docker/mcp-bridge/Dockerfile`, `.dockerignore`, `server-catalog.yaml`)
  - Public Zero-PII May 2027 DPDP & FEMA EDF Readiness Diagnostic (`GET /diagnostic`, `POST /api/v1/diagnostic/readiness` with `0` D1 writes and `0` DO wake-ups)
  - Full PR gate (`tsc --noEmit`, `oxlint`, `vitest run` across `4` test suites / `14` tests) passing with `maxLoc <= 218`, `any_type_count: 0`, and `eval-report.json` (`9/9` fault cases pass)

## Safety & Release Flags

- `X402_CRYPTO_ENABLED = "false"`
- `deploy_executed: false`
- `pushed_to_origin: false`
- `npm_published: false`
- `registry_published: false`
