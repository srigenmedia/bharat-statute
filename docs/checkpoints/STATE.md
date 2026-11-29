# BharatStatute Checkpoint State

- **Package**: `com.srigenmedia/bharat-statute`
- **Canonical URL**: `https://statute.srigenmedia.com`
- **Rulepack Version**: `2026.11.23-dpdp2025-fema2026`
- **Current Branch**: `main`

## Milestones

- [x] **Week 1 — Statutory Core, Hexagonal MCP Adapter & 9-Fault PR Gate**
  - Hexagonal domain modules (`dpdpObligations`, `breachDeadlines`, `consentNotice`, `exportEdfGst`)
  - Strict MCP catalog (`readOnlyHint: true`), input/zero-PII guard, JSON-RPC 2.0 adapter, injectable transport client
  - `npm run typecheck`, `npm run lint` (`0` errors), and `npm test` (`7/7` passed)
- [x] **Week 2 — Cloudflare Edge Worker, Dual-Rail Billing, OAuth 2.1, 402 Overage & `ui://` MCP Apps**
  - Worker & D1 migration (`edge/wrangler.toml`, `edge/migrations/0001_statute_billing.sql`), frozen SKU catalog, SHA-256 ledger, fail-closed Razorpay/PayPal webhooks, RFC 9728 / RFC 8707 OAuth guard, HTTP 402 handoff
- [x] **Week 3 — MIT npm Bridge, Official Registry / Glama / Docker Catalog & Public Readiness Diagnostic**
  - Registry/Glama/Docker manifests, `@srigenmedia/bharat-statute-mcp` stdio bridge, zero-PII `/diagnostic` & `POST /api/v1/diagnostic/readiness`
- [x] **P0 Security Exception — Lock `/api/v1/auth/session` to Verified Google OIDC Only**
  - Added cryptographic RS256 Google OIDC JWK verifier (`edge/src/auth/googleOidc.ts`, `https://www.googleapis.com/oauth2/v3/certs` with `Cache-Control` caching, `iss`, `aud`, `exp`, `email_verified === true`)
  - Locked `POST /api/v1/auth/session` in `edge/src/auth/selfServeAuth.ts` so raw `{ email }` requests fail closed with HTTP `403` (`EMAIL_AUTH_REQUIRES_VERIFICATION`) and mint no JWT
  - Removed unverified work-email login form from `edge/src/pages/landingPage.ts` so Google Sign-In is the sole active self-serve login path
  - Verified `npx tsc --noEmit`, `npm run lint` (`0` errors), `npm test` (`5` files / `18` tests passed), `max_touched_file_loc: 206`
  - Deployed `bharat-statute-edge` (`12e0878e-3aa2-47c4-ba25-1268eff868ce`) to `statute.srigenmedia.com`; verified live `403` on raw email POST, `200` on `GET /` with `Referrer-Policy: strict-origin-when-cross-origin`, Google Sign-In rendered, and `0` console errors

- [x] **Distribution & Gate B Alignment (`2026-11-29`)**
  - Converted `edge/src/billing/ledgerStore.ts` to explicit positional D1 bindings (`?1, ?2, ...`)
  - Verified live npm `@srigenmedia/bharat-statute-mcp@0.1.0`, Official MCP Registry `com.srigenmedia/bharat-statute` (`0.1.0`), and live edge endpoints (`statute.srigenmedia.com`)

## Sibling Audit (Read-Only, Unmodified)

- `craft_email_bypass_found: true` (`E:\CraftCI\edge\src\selfServeAuth.ts`)
- `kavach_email_bypass_found: true` (`E:\KavachKYA\edge\src\selfServeAuth.ts`)

## Safety & Release Flags

- `X402_CRYPTO_ENABLED = "false"`
- `deploy_executed: true`
- `pushed_to_origin: true`
- `npm_published: true`
- `registry_published: true`
