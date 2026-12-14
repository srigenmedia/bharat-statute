https://statute.srigenmedia.com

# BharatStatute (`com.srigenmedia/bharat-statute`)

Deterministic statutory engineering oracle for Indian Digital Personal Data Protection (DPDP Act 2023 / DPDP Rules 2025 `G.S.R. 846(E)`), CERT-In 2022 Directions, GST / LUT (`Form RFD-11`), and FEMA `23(R)/2026-RB` EDF export compliance over MCP JSON-RPC 2.0.

> Deterministic statutory engineering oracle — not formal legal counsel.

## MCP Tools (Read-Only, Idempotent, Zero-PII)

- `statute_evaluate_dpdp_obligations` — Role, extraterritoriality, 22-language Rule 5 notice, 365-day log retention, enforcement countdowns, and INR penalty ceilings.
- `statute_compute_breach_deadlines` — Exact UTC & IST (`+05:30`) breach reporting deadlines across CERT-In (+6h) and DPDP Rule 7(1)/(2) (+72h, 66h gap).
- `statute_validate_consent_notice` — Section 5 / Rule 3 standalone clarity, Eighth Schedule languages, and Rule 10 verifiable parental consent scoring.
- `statute_validate_export_edf_gst` — Domestic 18% GST (`SAC 998315`), cross-border 0% IGST LUT (`RFD-11`), and FEMA `23(R)/2026-RB` EDF (`P0807` / `P0802`) validation.

## Verification

```bash
npm install
npm run pr-gate
```
`n<a href="https://mcprush.com/to/bharat-statute-mcp"><img width="380" height="200" src="https://mcprush.com/badge/bharat-statute-mcp/card.svg" alt="bharat-statute MCP server" loading="lazy" /></a>`n