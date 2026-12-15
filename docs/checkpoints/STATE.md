# BharatStatute Checkpoint State

- **Package**: `com.srigenmedia/bharat-statute`
- **Canonical URL**: `https://statute.srigenmedia.com`
- **Rulepack Version**: `2026.12.10-dpdp2025-gsr120e-gsr843e-gsr892e-so5458e-fema2026`
- **Genesis Anchor**: `GENESIS_0000`
- **Current Branch**: `main` (Worker `91803be4-8e63-4c3c-b940-c48ac32ea125`)

## Milestones

- [x] **Dec 15 Post-Freeze Compliance, SEO/Sitemap & 7-Worker HMAC Cutover (`c3df3a4` -> `50743c0`)**
  - Restored dirty `eval-report.json`; 3-way merged staged compliance/SEO/MCP bundle preserving `allowAnonymousMcpBurst` & `PUBLIC_MCP_FREE_TIER = "true"` (`edge/src/worker.ts` 246 LOC, `edge/src/seoRoutes.ts` 52 LOC, `edge/src/pages/policyPages.ts` 109 LOC, `src/mcp/serverAdapter.ts` 219 LOC).
  - Enforced 6 OWASP headers (incl. HSTS & `Permissions-Policy`), RFC 9116 `/.well-known/security.txt`, `/sitemap.xml` (`application/xml`), `/robots.txt` (`text/plain`), DPDP 22-lang notice parity, CERT-In 6h / DPBI 72h / 180d logs / NIC-NPL NTP / MeitY `G.S.R. 120(E)` SGI clauses, and MCP `notifications/*` `202` + `protocolVersion` negotiation.
  - Updated `scripts/verify-live.mjs` (`50743c0`) to test BOTH invalid-Bearer `401` (`mcp_unauth_blocked`) and public free-tier `200`/`429` (`mcp_public_free_tier`), preserving commit `3320420`.
  - Pushed `origin/main` (`https://github.com/srigenmedia/bharat-statute.git`), deployed `bharat-statute-edge` (`ae0b6957-2dee-47e0-8507-60c7e82b7b71`), and rotated `COPILOT_BRIDGE_HMAC_SECRET`.
- [x] **Verified Live**
  - `npm run gate:prepush`: `tsc` `0`, zero-sim `53` files `0`, Vitest `14/14` files (`53/53` PASS).
  - `npm run verify:live`: `11/11` checks PASS (`ok: true`); `audit_all_apps_compliance.py` PASS; `verify-copilot-rollout.mjs` `404` PASS; `scan_domain_pqc` `hybrid_pqc=True`.
- [x] **Dec 15 MCP / Connected Apps Directory Listing Readiness**
  - Removed tracked backup artifacts `edge/src/worker.ts.bak` and `src/mcp/serverAdapter.ts.bak`.
  - Updated `edge/src/worker.ts` (231 LOC) to emit `Referrer-Policy: strict-origin-when-cross-origin` directly in Worker code and serve RFC 9728 Section 3.1 path-scoped discovery on `/.well-known/oauth-protected-resource/mcp`.
  - Updated `tests/edge-billing-ui.spec.ts` (208 LOC) and extended `scripts/verify-live.mjs` (217 LOC) with `landing_referrer_policy`, `oauth_prm_root`, `oauth_prm_scoped`, `mcp_initialize`, `mcp_notification_202`, and `mcp_tools_list`.
  - Verified `npm run pr-gate` (`tsc` 0, `oxlint` 0 errors, Vitest `14/14` files `53/53` PASS), `npm run gate:prepush` (`zero-sim` 0 violations), deployed Worker `91803be4-8e63-4c3c-b940-c48ac32ea125`, and passed `npm run verify:live` (`17/17` checks PASS, `ok: true`).

## Safety & Release Flags

- `X402_CRYPTO_ENABLED = "false"`
- `PUBLIC_MCP_FREE_TIER = "true"`
- `deploy_executed: true`
- `pushed_to_origin: true`
