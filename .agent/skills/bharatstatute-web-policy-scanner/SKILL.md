---
name: bharatstatute-web-policy-scanner
description: Zero-PII public webpage & policy touchpoint scanner for DPDP 2025, 22-language notice parity, and G.S.R. 120(E) SGI readiness. Supports --selftest.
tier: S
selftest: true
---
# Zero-PII Web Policy & Touchpoint Scanner

## Execution Steps
1. Query web search using dorks from `bharatstatute-domain-icp-mapper` (max 10 results per query).
2. Fetch ONLY public root `/`, `/privacy`, `/privacy-policy`, `/terms`, and `/security` with `User-Agent: BharatStatute-ResearchBot/1.0`.
3. Evaluate deterministic gap flags:
   - `MISSING_DPDP_RULE3_NOTICE`: No itemized data categories, purpose, or 1-click withdrawal mechanism.
   - `MISSING_22_LANG_PARITY`: English-only notice with no Scheduled VIII Indian language selector.
   - `MISSING_SGI_LABEL_DISCLOSURE`: AI/synthetic media generation claimed without G.S.R. 120(E) 3h takedown/labelling clause.
   - `MINOR_TRACKER_RISK`: EdTech/HealthTech domain loading ad pixels without Rule 10 verifiable guardian gate.
4. Capture ONLY role-based public contacts (`dpo@`, `compliance@`, `legal@`, `security@`, `contact@`). Drop any personal local-part emails.