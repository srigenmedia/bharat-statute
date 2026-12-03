# BharatStatute (`DPDP-MCP`) — Pre-Build Wedge & Autoplan Spec

- **Mode:** `PRODUCT` | `uiRequired: true` (`/` + `/diagnostic`) | `dxRequired: true` (`/mcp` + stdio npm bridge)
- **Live Origin:** `https://statute.srigenmedia.com` | **npm:** `@srigenmedia/bharat-statute-mcp@0.1.0` | **Registry:** `com.srigenmedia/bharat-statute`
- **Current Score:** Gate A `9.3 / 10` | Gate B `10.0 / 10` | Overall **`9.7 / 10`** (Target `9.9 / 10` after Q1/Q5 pilot proof)

## Implementation Plan

1. **Single Narrow Wedge (`REFRAME`):** Instead of building a broad legal-tech platform, ship one deterministic statutory oracle (`dpdp_compliance_evaluate`, `consent_notice_validate`, `breach_deadline_compute`, `export_edf_gst_check`) behind a zero-login, zero-PII public `/diagnostic` funnel converting directly into a 30-day pilot (`pilot_30d`).
2. **Frozen Server SKUs (`edge/src/billing/skuCatalog.ts`):** Authoritative `Object.freeze(STATUTE_SKU_CATALOG)`:
   - `pilot_30d` (`25,000` calls / 30d): `₹25,000 + 18% GST = ₹29,500` (`SAC 998315`) / `$300` (`0% LUT`, `P0802`)
   - `starter_ca` (`2,500` calls/mo): `₹7,999 + GST` / `$99`
   - `fiduciary_core` (`15,000` calls/mo): `₹14,999 + GST` / `$179`
   - `enterprise_gcc` (`75,000` calls/mo): `₹32,999 + GST` / `$399`
3. **Hexagonal Boundaries (`<= 250 LOC`):** Pure statutory domain rules in `src/domain/`, MCP transport/guards in `src/mcp/`, Cloudflare Worker + D1 `?1..?14` bindings in `edge/src/`.
4. **Zero-CI Local + Live Verification:** Pre-push gate runs strict `tsc` (`--allowUnreachableCode false --noUnusedLocals --noUnusedParameters`) + `vitest run` (`5/5` files, `18/18` tests), backed by `scripts/verify-live.mjs` (`4/4` checks against prod).

## NOT in Scope

- Human legal advisory opinions, bespoke contract drafting, or DPO-as-a-Service retainers.
- Ingestion or storage of end-user Data Principal PII (all diagnostic & MCP inputs are posture enums/booleans).
- Non-India statutory regimes (GDPR Article 30 packs, US HIPAA/SOX) ahead of first paid `pilot_30d`.

## Error, Rescue & Failure Modes

| Boundary | Enforcement | Verified Behavior |
|---|---|---|
| Auth (`POST /api/v1/auth/session`) | Verified Google OIDC RS256 `idToken` only; raw email rejected | HTTP `403` (`EMAIL_AUTH_REQUIRES_VERIFICATION`) |
| MCP Execution (`POST /mcp`) | HMAC-SHA256 Bearer required (`tools/call`); discovery public | HTTP `401` unauth; `402` overage (`statute.srigenmedia.com/#pricing`) |
| Billing & Webhooks | Razorpay HMAC SHA-256 + PayPal API cert verification + D1 replay lock | HTTP `401` forged webhook; `200` idempotent replay |
| D1 Ledger Store (`ledgerStore.ts`) | Explicit positional `?1..?14` SQL bindings | Zero unbound/interpolated SQL |

## Final Taste & Challenge Gate

### Gate A Q1 / Q5 Pilot Evidence Log (Target: `3` Diagnostics + `1` Paid `pilot_30d`)

| # | Date (IST) | External Org / Persona | Channel | Diagnostic Score & Determination Hash | Outcome |
|---|---|---|---|---|---|
| D1 | *Pending* | Indian FinTech / SaaS CTO or DPO | LinkedIn / WhatsApp | `/diagnostic` score + `determination_sha256` | Log external run |
| D2 | *Pending* | CA / Privacy Practice Partner | Email / Intro | `/diagnostic` score + `determination_sha256` | Log external run |
| D3 | *Pending* | India GCC Engineering Lead | MCP `npx` / `/diagnostic` | `/diagnostic` score + `determination_sha256` | Log external run |
| P1 | *Pending* | First Paid Pilot Customer (`pilot_30d`) | Razorpay / PayPal | Paid subscription + first live `/mcp` call | Promotes Gate A `9.3 -> 9.8` |
