---
name: bharatstatute-domain-icp-mapper
description: Maps BharatStatute 8 sectors to DPDP 2025, CERT-In 6h, MeitY G.S.R. 120(E) SGI, and FEMA Unified EDF search dorks. Supports --selftest.
tier: S
selftest: true
---
# BharatStatute Domain ICP & Dork Mapper

## Inputs
- `sector_id`: `1..8` (BFSI | SEBI_IRDAI | ADVISORY | GCC_EXPORT | AI_SGI | EDTECH_HEALTH | CONSUMER_GAMING | VC_PORTFOLIO)
- `batch_size`: integer `<= 25` (K=1 quota-shield batching)

## Deterministic Dork Matrix
1. **BFSI (`1`)**: Web `"payment aggregator" OR "NBFC" "privacy policy" site:.in`; Git `"razorpay" OR "cashfree" language:TypeScript`
2. **SEBI/IRDAI (`2`)**: Web `"SEBI registered" OR "WealthTech" "grievance officer" site:.in`; Git `"kiteconnect" OR "smallcase" org:`
3. **Advisory (`3`)**: Web `"vDPO" OR "DPDP compliance" "CA" OR "law firm" India`; Git `"dpdp" OR "cert-in" topic:compliance`
4. **GCC/Export (`4`)**: Web `"Global Capability Centre" OR "Export SaaS" "Bengaluru" OR "Hyderabad"`; Git `"fema" OR "lut" OR "stripe" India`
5. **AI/SGI (`5`)**: Web `"generative AI" "Bengaluru" OR "India" "terms of service"`; Git `"@supabase/supabase-js" OR "firebase" "openai" OR "gemini"`
6. **EdTech/Health (`6`)**: Web `"EdTech" OR "telemedicine" "children" OR "patient" "privacy" site:.in`; Git `"webrtc" OR "fhir" "india"`
7. **Consumer/Gaming (`7`)**: Web `"real money gaming" OR "D2C" "account deletion" site:.in`; Git `"nextjs" "ecommerce" "razorpay"`
8. **VC/Diligence (`8`)**: Web `"venture capital" "portfolio" "Bengaluru" OR "Mumbai"`; Git `"vc-portfolio" OR "startup-india"`

## Guardrails
- Output corporate domains, public org handles, and statutory trigger hypotheses only.
- NEVER extract personal phone numbers, residential addresses, or private individual emails.