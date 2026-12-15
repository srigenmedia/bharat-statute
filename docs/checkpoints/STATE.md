# BharatStatute Checkpoint State

- **Package**: `com.srigenmedia/bharat-statute`
- **Canonical URL**: `https://statute.srigenmedia.com`
- **Rulepack Version**: `2026.12.10-dpdp2025-gsr120e-gsr843e-gsr892e-so5458e-fema2026`
- **Genesis Anchor**: `GENESIS_0000`
- **Current Branch**: `main` (Worker `c8948c29-c820-4ccd-a1cd-20ea0c405466`)

## Milestones

- [x] **Dec 15 Post-Freeze Compliance, SEO/Sitemap & 7-Worker HMAC Cutover (`c3df3a4` -> `50743c0`)**
  - Restored dirty `eval-report.json`; 3-way merged staged compliance/SEO/MCP bundle preserving `allowAnonymousMcpBurst` & `PUBLIC_MCP_FREE_TIER = "true"` (`edge/src/worker.ts` 246 LOC, `edge/src/seoRoutes.ts` 52 LOC, `edge/src/pages/policyPages.ts` 109 LOC, `src/mcp/serverAdapter.ts` 219 LOC).
  - Enforced 6 OWASP headers (incl. HSTS & `Permissions-Policy`), RFC 9116 `/.well-known/security.txt`, `/sitemap.xml` (`application/xml`), `/robots.txt` (`text/plain`), DPDP 22-lang notice parity, CERT-In 6h / DPBI 72h / 180d logs / NIC-NPL NTP / MeitY `G.S.R. 120(E)` SGI clauses, and MCP `notifications/*` `202` + `protocolVersion` negotiation.
  - Updated `scripts/verify-live.mjs` (`50743c0`) to test BOTH invalid-Bearer `401` (`mcp_unauth_blocked`) and public free-tier `200`/`429` (`mcp_public_free_tier`), preserving commit `3320420`.
  - Pushed `origin/main` (`https://github.com/srigenmedia/bharat-statute.git`), deployed `bharat-statute-edge` (`ae0b6957-2dee-47e0-8507-60c7e82b7b71`), and rotated `COPILOT_BRIDGE_HMAC_SECRET`.
- [x] **Verified Live**
  - `npm run gate:prepush`: `tsc` `0`, zero-sim `53` files `0`, Vitest `14/14` files (`53/53` PASS).
  - `npm run verify:live`: `11/11` checks PASS (`ok: true`); `audit_all_apps_compliance.py` PASS; `verify-copilot-rollout.mjs` `404` PASS; `scan_domain_pqc` `hybrid_pqc=True`.
- [x] **Dec 15 MCP / Connected Apps Directory Listing Readiness (`bd9b3c6`)**
  - Removed tracked backup artifacts `edge/src/worker.ts.bak` and `src/mcp/serverAdapter.ts.bak`.
  - Updated `edge/src/worker.ts` (231 LOC) to emit `Referrer-Policy: strict-origin-when-cross-origin` directly in Worker code and serve RFC 9728 Section 3.1 path-scoped discovery on `/.well-known/oauth-protected-resource/mcp`.
  - Updated `tests/edge-billing-ui.spec.ts` (208 LOC) and extended `scripts/verify-live.mjs` (217 LOC); deployed Worker `91803be4-8e63-4c3c-b940-c48ac32ea125` and passed `verify:live` (`17/17`).
- [x] **Dec 15 `mcpprobe 0.3.5` Security Hardening (`0a14454` + query-token `AUTH-04`)**
  - Fixed `AUTH-04` (pre-discovery Bearer validation on `/mcp` + `401 TOKEN_IN_QUERY_FORBIDDEN` for URI query credentials), `AUTH-02/03/05/06` (RFC 9728 `authorization_servers` + RFC 8414 `/.well-known/oauth-authorization-server`), `TRANS-01/02` (`Origin` allow-list `403`, `MCP-Protocol-Version` `400`), and `DOS-01` (64 KiB / depth-16 / `Retry-After` burst limiter) across `worker.ts` (240 LOC), `oauthGuard.ts` (196 LOC), `mcpTransportGuard.ts` (100 LOC), `anonMcpBurst.ts` (52 LOC), `mcp-security-probe.spec.ts` (173 LOC), and `verify-live.mjs` (186 LOC).
  - Verified `npm run pr-gate` (`tsc` 0, `oxlint` 0 errors, Vitest `15/15` files `58/58` PASS), `npm run gate:prepush` (`zero-sim` 54 files 0), deployed Worker `c8948c29-c820-4ccd-a1cd-20ea0c405466`, and passed `npm run verify:live` (`22/22` checks PASS, `ok: true`).

## Safety & Release Flags

- `X402_CRYPTO_ENABLED = "false"`
- `PUBLIC_MCP_FREE_TIER = "true"`
- `deploy_executed: true`
- `pushed_to_origin: true`
