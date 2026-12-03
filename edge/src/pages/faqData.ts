export type FaqItem = { readonly q: string; readonly a: string };
export type FaqSection = { readonly heading: string; readonly items: readonly FaqItem[] };

export const FAQ_SECTIONS: readonly FaqSection[] = Object.freeze([
  {
    heading: "1. Product, Accuracy & Legal Scope (Q1–Q6)",
    items: [
      {
        q: "Q1. What does BharatStatute actually do, and how is it different from ChatGPT or a general-purpose LLM?",
        a: "BharatStatute is a deterministic Indian statutory engineering oracle built in pure TypeScript. Unlike probabilistic LLMs, it runs audited rules over non-PII metadata returning reproducible JSON, gazette_citations, and determination_sha256. As shown in METR Q4 2026 Sec 3.B.2, frontier models and LLM-as-a-Judge evaluators overestimate output quality without deterministic verification.",
      },
      {
        q: "Q2. Does BharatStatute provide legal advice or replace our DPO, counsel, or Chartered Accountant?",
        a: "No. Every response embeds ADVISORY_DISCLAIMER ('Deterministic statutory engineering oracle — not formal legal counsel'). It automates statutory date, deadline, and tax arithmetic so your DPO, counsel, and CA can focus on sign-off.",
      },
      {
        q: "Q3. Why act now when full DPDP enforcement is May 13, 2027—what if the Supreme Court petition delays it?",
        a: "Rule 1 fixes May 13, 2027, and on Oct 27, 2026 CJI Surya Kant's bench issued notice on the DNPA challenge (next listed Dec 9, 2026) while declining an interim stay. Meanwhile, IT Act Sec 43A/2011 SPDI Rules, CERT-In 6h reporting, 18% GST / 0% RFD-11 LUT, and Oct 1, 2026 FEMA EDF are already enforceable today.",
      },
      {
        q: "Q4. How does BharatStatute differ from GDPR-first platforms like OneTrust, Scrut, or Sprinto?",
        a: "It complements global GRC vaults with an India-native engineering/API oracle covering 22 Eighth Schedule languages, CERT-In 6h vs DPDP 72h clocks, Rule 10 guardian checks, SAC 998315 / RFD-11 LUT, and FEMA 23(R)/2026-RB EDF.",
      },
      {
        q: "Q5. How quickly are statutory rulepacks updated when MeitY, DPBI, CERT-In, RBI, or CBIC publish circulars?",
        a: "Material amendments (such as S.O. 5458(E) and FEMA 23(R)/(2)/2026-RB) ship as versioned TypeScript rulepacks gated by our golden regression suite under a 5-business-day material amendment SLA.",
      },
      {
        q: "Q6. How can auditors or regulators verify which Gazette notification and rulepack version produced a result?",
        a: "Every envelope includes rulepack_version, per-citation citation_sha256, and determination_sha256 = SHA-256(canonicalJson({ rulepack_version, gazette_citations, result })), verifiable offline in Node.js with zero server trust (recipe on /trust).",
      },
    ],
  },
  {
    heading: "2. Statutory Coverage: DPDP, CERT-In, GST & FEMA (Q7–Q13)",
    items: [
      {
        q: "Q7. Which exact Indian statutes and compliance workflows are covered today?",
        a: "DPDP Act 2023 & Rules 2025 (G.S.R. 846(E) + S.O. 5458(E)), IT Act Sec 43A / 2011 SPDI interim regime, CERT-In 2022 Directions (Jan Vishwas Sec 70B(7)), CGST/IGST SAC 998315 & Form RFD-11 LUT, and FEMA 23(R)/2026-RB & 23(R)/(2)/2026-RB EDF. Labour, Income Tax, and Companies Act are out of scope.",
      },
      {
        q: "Q8. How does it reconcile CERT-In 6h, DPDP Rule 7 (immediate + 72h), sectoral RBI/SEBI/IRDAI, and client SLAs?",
        a: "statute_compute_breach_deadlines calculates exact UTC and IST (+05:30) clocks for CERT-In (6h active), DPDP Rule 7 (immediate + 72h, 66h delta), plus optional RBI/SEBI/IRDAI sectoral clocks and client_sla_hours, surfacing earliest_binding_deadline.",
      },
      {
        q: "Q9. Does it validate itemized Sec 5 / Rule 3 consent notices, Eighth Schedule 22 languages, and withdrawal parity?",
        a: "Yes. statute_validate_consent_notice scores standalone notice separation, itemized categories and purposes, Sec 6(4) withdrawal parity, grievance contact, DPBI complaint right, and English + all 22 Eighth Schedule languages.",
      },
      {
        q: "Q10. How does it check Rule 10 verifiable guardian consent for minors (<18) and persons with disabilities?",
        a: "Both DPDP and consent engines evaluate under-18 parental consent (Rule 10(1)) and lawful guardian consent for persons with disabilities (Sec 9(1) as clarified by S.O. 5458(E) & Rule 10(2)), flagging missing flows as CRITICAL (INR 200 Crore ceiling). It does not act as a DigiLocker/KYC broker.",
      },
      {
        q: "Q11. Does it cover SDF triggers, Consent Manager interoperability, and 365-day log retention?",
        a: "Yes: SDF India DPO/DPIA/periodic data audit (Sec 10(2)(c)(ii) / Rule 13), Rule 4 Consent Manager checks, and 365-day processing-log retention under Rules 6(1)(e) and 8(3).",
      },
      {
        q: "Q12. How does it handle SOFTEX retirement (Oct 1, 2026), EDF, INR 10 lakh deemed-filed rule, and P0802 vs P0807?",
        a: "Enforces FEMA 23(R)/2026-RB effective 2026-10-01, assigns P0807 (off-site software exports) vs P0802 (SaaS/API/consultancy), and implements FEMA 23(R)/(2)/2026-RB: resident individuals deemed-filed (no cap); non-individuals deemed-filed <= INR 10 lakh per remittance, else formal EDF within 30 days from invoice month-end.",
      },
      {
        q: "Q13. How does it validate domestic 18% GST (SAC 998315) vs 0% IGST exports under Form RFD-11 LUT?",
        a: "Domestic IN supplies apply 18% GST (SAC 998315); convertible-FX exports with active RFD-11 LUT yield 0% IGST plus invoice endorsement & AD-Bank FIRA steps (or 18% IGST + Sec 16(3)(b) refund guidance if LUT is inactive).",
      },
    ],
  },
  {
    heading: "3. Security, Zero-PII Architecture & InfoSec Review (Q14–Q19)",
    items: [
      {
        q: "Q14. Do we need to send raw customer, borrower, patient, or employee PII?",
        a: "No. All tools accept strictly structural metadata (entity roles, ISO dates, data category names, boolean flags, minor currency amounts).",
      },
      {
        q: "Q15. What happens if a developer or AI agent accidentally sends raw PII?",
        a: "inputGuard rejects unexpected properties (ARG-03), SQLi/XSS (ARG-02), and emails, 12-digit Aadhaar, 10-char PAN, Indian 10-digit phones, and 16-digit card numbers (PII-01) prior to execution with zero payload persistence.",
      },
      {
        q: "Q16. Where is BharatStatute hosted, what is stored, and does data cross Indian borders?",
        a: "Runs on Cloudflare Workers global Anycast edge (not contractually India-geofenced without CF Enterprise Regional Services). Cloudflare D1 (statute-db, single-region APAC) stores only 3 non-PII billing/entitlement tables with SHA-256 hashed tenant_id. Zero statutory payloads are stored or logged.",
      },
      {
        q: "Q17. Is BharatStatute DPDP compliant, and will you complete InfoSec questionnaires and sign a DPA?",
        a: "Yes. Zero-PII minimization eliminates personal-data payload custody. We provide our pre-filled Trust/SIG-Lite summary (/trust), complete vendor InfoSec questionnaires on Pilot/Core/GCC plans, and execute our standard DPA.",
      },
      {
        q: "Q18. How are auth, tenant isolation, and determination_sha256 enforced for CISO / ISO 27001 / SOC 2 reviews?",
        a: "Google OIDC -> RFC 8707 HS256 JWTs, 403 BOLA guards, SHA-256 hash-chained billing_ledger, deterministic determination_sha256, TLS 1.2+/1.3 hybrid PQC (X25519MLKEM768), HSTS, XFO DENY, and CSP. Note: We do not yet hold SOC 2 Type II / ISO 27001 (Q2 2027 roadmap) and pass CISO review via Zero-PII scope elimination.",
      },
      {
        q: "Q19. Is self-hosted, VPC, or on-prem deployment available?",
        a: "Our open-source MIT container (docker/mcp-bridge/Dockerfile) is a thin stdio-to-HTTP bridge to statute.srigenmedia.com, not an offline engine. Air-gapped Docker/VPC engine licensing is offered as a custom Enterprise GCC SKU.",
      },
    ],
  },
  {
    heading: "4. Integration, Output Format & Reliability (Q20–Q24)",
    items: [
      {
        q: "Q20. Must we adopt MCP, or can we integrate via HTTP and CI/CD pipelines?",
        a: "No MCP SDK is required: POST https://statute.srigenmedia.com/mcp accepts standard HTTPS JSON-RPC 2.0 via curl, GitHub Actions, Python, Java, Go, or Node.js. Convenience REST/OpenAPI endpoints ship on demand for Pilot/Enterprise buyers.",
      },
      {
        q: "Q21. Which AI agents, IDEs, and developer stacks work out of the box?",
        a: "Claude Desktop, Antigravity, Cursor, VS Code MCP, Cline (npx -y @srigenmedia/bharat-statute-mcp or direct /mcp), plus any HTTPS JSON-RPC CI runner.",
      },
      {
        q: "Q22. How much engineering effort does staging take, and must a pilot touch production?",
        a: "Under 1 hour in staging; zero production database access or PII exports required.",
      },
      {
        q: "Q23. Can non-technical DPO, Legal, and Finance teams get Board PDFs or Excel gap matrices?",
        a: "Yes. Every 30-day pilot, Core, and Enterprise GCC engagement includes human-readable A4 Print-to-PDF Board Executive Briefs and Excel-safe UTF-8-BOM CSV gap matrices (with formula-injection escaping).",
      },
      {
        q: "Q24. What are uptime SLAs, p95 latency, rate limits, and outage behavior?",
        a: "<50 ms p95 edge compute latency, 99.9% best-effort target (contractual SLA on Enterprise GCC), 5 req/min/IP on public /diagnostic/*, atomic D1 quota cap (402). Determinations and CI/CD gates fail closed (never emit false compliant: true); onboarding UIs fail graceful.",
      },
    ],
  },
  {
    heading: "5. Pricing, Pilot & Procurement (Q25–Q29)",
    items: [
      {
        q: "Q25. What is included in the INR 25,000 + 18% GST ($300) 30-day pilot & Day-30 pass/fail?",
        a: "25,000 API/MCP calls over 30 days, <1h staging onboarding, DPA/SIG-Lite review, Board PDF brief, and Excel CSV gap matrix — measured against a 5-point Day-30 rubric (staging run, zero-PII test, statutory outputs + SHA-256 verification, deliverables, InfoSec sign-off).",
      },
      {
        q: "Q26. Is 100% of the pilot fee credited toward a recurring monthly plan?",
        a: "Yes. 100% of the INR 25,000 ($300) base pilot fee is credited when converting within 30 days of pilot completion.",
      },
      {
        q: "Q27. How do recurring tiers scale, and will quota exhaustion trigger surprise auto-charges?",
        a: "Starter CA: 2,500/mo (INR 7,999 / $99); Fiduciary Core: 15,000/mo (INR 14,999 / $179); Enterprise GCC: 75,000/mo (INR 32,999 / $399). Quota exhaustion stops cleanly with HTTP 402 pointing to https://statute.srigenmedia.com/#pricing — zero surprise auto-charges.",
      },
      {
        q: "Q28. Can Finance pay via Corporate PO, NEFT/RTGS & GST tax invoice (SAC 998315) or 0% LUT USD?",
        a: "Yes. Email srikant@srigenmedia.com for a Pro-Forma GST Tax Invoice (SAC 998315, 18% GST ITC) via PO/NEFT/RTGS, or 0% Export LUT USD invoice (P0802) via wire, PayPal, or Razorpay International.",
      },
      {
        q: "Q29. What are SriGenMedia's vendor credentials, cancellation terms, and refund SLA?",
        a: "Operated by SriGenMedia (Bengaluru, Karnataka, India). Verified GSTIN, Udyam MSME #, Form RFD-11 LUT ARN, and NEFT bank details are furnished on our official Pro-Forma Invoice & Vendor Onboarding Kit. Cancel anytime before renewal; duplicate/uncredited errors refunded in 5–7 business days.",
      },
    ],
  },
  {
    heading: "6. Timeline, Supreme Court & Enforcement: Dec 2026 – May 2027 (Q30–Q33)",
    items: [
      {
        q: "Q30. Did DPDP enforcement start Nov 13, 2026, or is May 13, 2027 still the deadline?",
        a: "Only Rule 4 and Sec 6(9) (Consent Manager registration) took effect Nov 13, 2026. Substantive Data Fiduciary duties (Rules 3, 5–16, 22–23) and enforcement commence May 13, 2027.",
      },
      {
        q: "Q31. Will the Supreme Court petitions or an unstaffed DPBI delay May 13, 2027?",
        a: "No. On Oct 27, 2026, CJI Surya Kant's bench issued notice on the DNPA challenge (listed Dec 9, 2026) and declined an interim stay. May 13, 2027 is fixed by Rule 1 regardless of DPBI staffing.",
      },
      {
        q: "Q32. What law governs personal data between Dec 2026 and May 13, 2027?",
        a: "Until DPDP Sec 44(2) omits IT Act Sec 43A on May 13, 2027, the 2011 SPDI Rules continue to govern sensitive personal data alongside active CERT-In Directions.",
      },
      {
        q: "Q33. What changed under MeitY's Oct 5, 2026 Removal of Difficulties Order (S.O. 5458(E))?",
        a: "Clarified wording in Sec 9(1) ('child or of a person with disability who has a lawful guardian') and Sec 10(2)(c)(ii) ('periodic data audit' against both Act and Rules) without moving May 13, 2027.",
      },
    ],
  },
  {
    heading: "7. Consent Managers & Fiduciary Liability (Q34–Q37)",
    items: [
      {
        q: "Q34. Do we need to register on dpbi.gov.in as a Consent Manager right now?",
        a: "No. Registration (Indian company, >= INR 2 Crore net worth, 17-document filing) applies only to third-party Consent Manager intermediaries, not ordinary Data Fiduciaries.",
      },
      {
        q: "Q35. Does integrating a Consent Manager offload our compliance liability?",
        a: "No. Zero Consent Managers are registered yet (Board appointments, fees, certification pending), integration is optional, and under Sec 6(10) proving valid notice & consent stays strictly on the Data Fiduciary.",
      },
      {
        q: "Q36. How do DPDP Consent Managers overlap with RBI's Account Aggregator (AA) framework?",
        a: "The Rules do not expressly resolve the overlap yet; industry proposed deeming RBI AAs as sectoral Consent Managers, with judicial precedent favoring sectoral regulator primacy for financial consent.",
      },
      {
        q: "Q37. Why can't we wait until March 2027 to start engineering for May 13, 2027?",
        a: "Implementing itemized notices, 22 languages, withdrawal parity, Rule 10 guardian flows, processor DPAs, erasure pipelines, and breach clocks takes ~1 full quarter — leaving zero buffer before up to INR 250 Crore penalties.",
      },
    ],
  },
  {
    heading: "8. CERT-In 6-Hour Reporting, Log Stack & Late-2026 Threats (Q38–Q44)",
    items: [
      {
        q: "Q38. Is the 6-hour CERT-In breach rule live today or starting May 2027?",
        a: "CERT-In's Apr 28, 2022 Directions (IT Act Sec 70B(6)) are actively enforceable today; DPDP Rule 7 (immediate + 72h) commences May 13, 2027.",
      },
      {
        q: "Q39. When does the 6h CERT-In clock start, and does it only cover personal data?",
        a: "Starts when noticed or brought to notice (not compromise time) and covers 20 Annexure-I categories (scanning, DDoS, phishing, defacement) regardless of personal data involvement.",
      },
      {
        q: "Q40. Does filing with CERT-In within 6h satisfy DPDP Rule 7 (or vice versa)?",
        a: "No. They are separate parallel statutory filings with distinct triggers, channels (incident@cert-in.org.in / 1800-11-4949 vs DPBI & affected Data Principals), and deadlines (6h vs immediate + 72h).",
      },
      {
        q: "Q41. What is the current penalty for failing to comply with CERT-In Directions?",
        a: "The Jan Vishwas (Amendment of Provisions) Act, 2023 raised maximum IT Act Sec 70B(7) penalty from INR 1 lakh to INR 1 Crore.",
      },
      {
        q: "Q42. How do CERT-In's log retention rules stack with DPDP?",
        a: "Retain 180 days of rolling ICT logs inside India synced to NIC (samay1.nic.in / samay2.nic.in) or NPL (time.nplindia.org) NTP today (+ 5 years KYC/subscriber logs for Cloud, VPS, VPN, DC, and VASP providers), reconciled with DPDP's 365-day log rule and purpose-limitation deletion from May 2027.",
      },
      {
        q: "Q43. Do CERT-In and DPDP apply to foreign-headquartered SaaS serving Indian users?",
        a: "Yes to both: CERT-In has no foreign carve-out for systems serving India, and DPDP Sec 3(b) applies extraterritorially to foreign firms offering goods/services in India.",
      },
      {
        q: "Q44. Why are CISOs and BFSI teams escalating breach readiness right now in December 2026?",
        a: "Late-Nov 2026 CERT-In advisories — CIAD-2026-0062 (Nov 20, abuse of payment workflows & AI-driven agentic offensive frameworks) and CIAD-2026-0058 (Nov 4, BFSI-targeted CRAFTY FALCON) — plus METR Q4 2026 Sec 4 agentic cyber findings have put 6-hour detection under immediate Board scrutiny.",
      },
    ],
  },
]);
