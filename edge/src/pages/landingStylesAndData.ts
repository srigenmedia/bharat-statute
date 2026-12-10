import { type StatuteTierId } from "../billing/skuCatalog.js";

export const DISPLAY_TIER_ORDER: readonly StatuteTierId[] = [
  "pilot_30d",
  "fiduciary_core",
  "starter_ca",
  "enterprise_gcc",
];

export const TIER_COPY: Readonly<Record<StatuteTierId, { readonly badge: string; readonly summary: string }>> = {
  pilot_30d: {
    badge: "Institutional Entry · 100% Credited",
    summary:
      "30-day statutory gap audit across DPDP 2025, CERT-In 6h & public touchpoints with SHA-256 evidence receipts. Fixed SAC 998315 GST invoice.",
  },
  fiduciary_core: {
    badge: "Core Governance",
    summary:
      "Continuous 6-engine statutory validation (DPDP, CERT-In, AI SGI, Pre-Launch RLS, FEMA EDF), REST & MCP automation, and 22-language notice parity.",
  },
  starter_ca: {
    badge: "Compliance & Advisory",
    summary:
      "Multi-client DPDP, CERT-In, GST LUT, and FEMA Unified EDF verification desk for Law Firms, CA/CS practices, and vDPO agencies.",
  },
  enterprise_gcc: {
    badge: "Regulated BFSI & GCC",
    summary:
      "High-throughput statutory checks, CI/CD compliance gates, and board-auditable cryptographic proof trails for Banks, NBFCs, and GCCs.",
  },
};

export const STATUTORY_INSTRUMENTS = [
  {
    instrument: "DPDP Act 2023 & Rules 2025",
    gazette: "G.S.R. 843(E), 846(E), 892(E) & S.O. 5458(E)",
    status: "TRANCHE 2 LIVE",
    tone: "brass",
    exposure: "Up to INR 250 Cr · Full duties 13 May 2027",
  },
  {
    instrument: "CERT-In Directions & Jan Vishwas",
    gazette: "No. 20(3)/2022-CERT-In · IT Act Sec 70B(7)",
    status: "ACTIVE TODAY",
    tone: "emerald",
    exposure: "6h Breach Clock · 180d India Logs · INR 1 Cr",
  },
  {
    instrument: "IT Intermediary Rules 2026 (SGI)",
    gazette: "G.S.R. 120(E) (Eff. 20 Feb 2026)",
    status: "ACTIVE TODAY",
    tone: "emerald",
    exposure: "3h SGI Takedown · Traceable IDs · Sec 79",
  },
  {
    instrument: "RBI FEMA Unified EDF & GST LUT",
    gazette: "FEMA 23(R)/(2)/2026-RB · Form RFD-11",
    status: "ACTIVE TODAY",
    tone: "emerald",
    exposure: "SOFTEX Retired · P0802 / P0807 · 30d EDF",
  },
] as const;

export const SECTOR_CARDS = [
  {
    code: "RBI REGULATED ENTITIES",
    title: "Banks, NBFCs & Payment Aggregators",
    body: "Align parallel 6-hour CERT-In, RBI CSITE/DAKSH, and 72-hour DPBI breach clocks, 180-day India ICT log retention + NIC/NPL NTP sync, and Consent Manager boundaries without touching customer PII.",
  },
  {
    code: "SEBI & IRDAI INTERMEDIARIES",
    title: "Brokers, WealthTech, AIFs & Insurers",
    body: "Verify public privacy notices, SEBI CSCRF 6h clocks, Rule 10/11 guardian gates, 22-language notice parity, and deterministic gap backlogs mapped verbatim to Indian Official Gazette notifications.",
  },
  {
    code: "LEGAL, CA/CS & VDPO DESKS",
    title: "Compliance & Audit Advisory Agencies",
    body: "Run repeatable multi-client checks across all 6 statutory engines with offline-verifiable SHA-256 receipts (GENESIS_0000) that remain permanently verifiable across future rulepack upgrades.",
  },
  {
    code: "GLOBAL CAPABILITY CENTRES",
    title: "Regulated GCCs & Export SaaS Treasury",
    body: "Automate FEMA 23(R)/(2)/2026-RB Unified EDF checks (P0802 / P0807, INR 10L deemed-EDF), GST Form RFD-11 LUT treatment, and DPDP Section 3(b) extraterritorial obligations across cross-border billing.",
  },
  {
    code: "B2B SAAS & AI PLATFORMS",
    title: "AI-Native SaaS & Synthetic Media (SGI)",
    body: "Enforce MeitY G.S.R. 120(E) AI labelling & 3-hour unlawful SGI takedown readiness, stack-aware DB/RLS pre-launch gates (Postgres, Supabase, D1, Mongo, Firebase), and EU AI Act 2026/1744 crosswalks.",
  },
  {
    code: "EDTECH, HEALTHTECH & CARE",
    title: "Minors (<18), Health & PwD Platforms",
    body: "Validate Rule 10(1) verifiable parental consent, Rule 11 Persons-with-Disability lawful guardian flows, Fourth Schedule exemptions, zero minor tracking/ads, and 22-language /consent.js banners.",
  },
  {
    code: "E-COMMERCE, GAMING & SOCIAL",
    title: "Consumer Platforms & Large Fiduciaries",
    body: "Gate Rule 8(2) Third Schedule 48-hour pre-erasure notices (>=2 Cr e-commerce/social, >=50L gaming), Section 8(7) processor deletion cascades, 1-click withdrawal parity, and SDF DPIA readiness.",
  },
  {
    code: "VC FUNDS & PRE-IPO DILIGENCE",
    title: "Venture Portfolios & Investor Data Rooms",
    body: "Offer founders zero-PII 60-second readiness diagnostics benchmarked against an Indian cohort and hand institutional auditors independent POST /api/v1/verify-receipt cryptographic proofs.",
  },
] as const;

export const ASSURANCE_PILLARS = [
  { label: "DATA INGESTION", value: "0 Bytes Customer PII Stored" },
  { label: "AUDIT INTEGRITY", value: "SHA-256 Offline Verifiable Receipts" },
  { label: "BROWSER SECURITY", value: "Strict Zero-Tracker Edge CSP" },
  { label: "PROCUREMENT", value: "PO / NEFT · SAC 998315 · P0802 LUT" },
] as const;

export const LANDING_CSS = `*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden;background:#F8FAFC;color:#0F172A;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.5}
svg{max-width:100%;display:inline-block;vertical-align:middle}
a:focus-visible,button:focus-visible{outline:2px solid #0B57D0;outline-offset:2px}
.masthead{background:#0F172A;color:#F8FAFC;border-bottom:1px solid #1E293B}
.mast-in,.wrap{max-width:1160px;margin:0 auto;padding:0 20px}
.topbar{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;padding:14px 0}
.brand{display:flex;align-items:center;gap:10px;color:#FFFFFF;text-decoration:none}
.brand-t{font-family:Georgia,"Times New Roman",serif;font-weight:700;font-size:19px;letter-spacing:-0.01em;line-height:1.1}
.brand-s{display:block;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;letter-spacing:0.12em;color:#CBD5E1;text-transform:uppercase;margin-top:2px}
.links{display:flex;gap:18px;flex-wrap:wrap;align-items:center}
.links a{color:#E2E8F0;text-decoration:none;font-size:13px;font-weight:600}
.links a:hover{color:#FFFFFF;text-decoration:underline}
.meta-bar{border-top:1px solid #1E293B;background:#0B1324;padding:8px 0;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;color:#CBD5E1;display:flex;gap:18px;flex-wrap:wrap}
.wrap{padding-top:24px;padding-bottom:44px}
.hero{background:#FFFFFF;border:1px solid #CBD5E1;border-radius:10px;padding:28px;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,0.85fr);gap:24px;align-items:start}
.kicker{display:inline-flex;align-items:center;gap:6px;background:#FEF9E7;color:#7C580B;border:1px solid #E5D19B;border-radius:4px;padding:4px 10px;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:12px}
.hero h1{margin:0 0 12px;font-family:Georgia,"Times New Roman",serif;font-size:clamp(25px,3vw,34px);line-height:1.18;letter-spacing:-0.02em;color:#0F172A}
.lead{margin:0;font-size:15px;color:#334155;max-width:65ch}
.hero-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:20px}
.cta,.cta-sec{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;font-size:13px;cursor:pointer;text-align:center}
.cta{background:#0F2942;color:#FFFFFF;border:1px solid #0F2942}
.cta:hover{background:#163B5E}
.cta-sec{background:#FFFFFF;color:#0F2942;border:1px solid #94A3B8}
.cta-sec:hover{background:#F1F5F9}
.ledger-box{background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;padding:16px}
.ledger-head{display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:1px solid #CBD5E1;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;font-weight:700;color:#334155;letter-spacing:0.06em}
.ledger-row{padding:10px 0;border-bottom:1px solid #E2E8F0;display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.ledger-row:last-child{border-bottom:0;padding-bottom:0}
.ledger-name{font-size:13px;font-weight:700;color:#0F172A}
.ledger-ref{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;color:#475569;margin-top:2px}
.badge{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;font-weight:700;padding:3px 7px;border-radius:4px;white-space:nowrap}
.badge-emerald{background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0}
.badge-brass{background:#FEF9E7;color:#7C580B;border:1px solid #E5D19B}
.assurance{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-top:16px}
.assure-card{background:#FFFFFF;border:1px solid #CBD5E1;border-radius:8px;padding:14px 16px}
.assure-lbl{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;letter-spacing:0.08em;color:#475569;font-weight:700}
.assure-val{font-size:14px;font-weight:700;color:#0F172A;margin-top:4px}
.section-head{margin:28px 0 12px;display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;border-bottom:1px solid #CBD5E1;padding-bottom:8px}
.section-head h2{margin:0;font-family:Georgia,"Times New Roman",serif;font-size:21px;color:#0F172A}
.sector-grid,.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px}
.sector-card,.tier{background:#FFFFFF;border:1px solid #CBD5E1;border-radius:8px;padding:18px;display:flex;flex-direction:column;gap:8px}
.sector-code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;font-weight:700;color:#7C580B;letter-spacing:0.08em}
.sector-card h3,.tier h2{margin:0;font-size:16px;color:#0F172A}
.sector-card p{margin:0;font-size:13px;color:#334155}
.tier-featured{border:2px solid #0F2942;box-shadow:0 1px 2px rgba(15,23,42,0.06)}
.tier-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap}
.pill{background:#EFF6FF;color:#1E3A8A;border:1px solid #BFDBFE;border-radius:4px;padding:3px 8px;font-size:11px;font-weight:700;white-space:nowrap}
.num{font-variant-numeric:tabular-nums}
.price-row{border-top:1px solid #E2E8F0;padding-top:8px;font-size:13px}
.sub{font-size:12px;color:#475569;margin:0}
.tier-actions{display:flex;flex-direction:column;gap:8px;margin-top:auto;padding-top:10px;border-top:1px solid #E2E8F0}
.auth-bar,.dev-strip{background:#FFFFFF;border:1px solid #CBD5E1;border-radius:8px;padding:18px 20px;margin-top:18px}
.auth-row,.dev-strip{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.dev-strip{background:#F1F5F9;font-size:13px;color:#334155}
.dev-links{display:flex;gap:14px;flex-wrap:wrap}
.dev-links a{color:#0F2942;text-decoration:none;font-weight:600;font-size:13px}
pre{background:#F8FAFC;border:1px solid #CBD5E1;border-radius:6px;padding:10px;overflow-x:auto;font-size:12px;margin:10px 0 0}
footer{margin-top:26px;padding-top:14px;border-top:1px solid #CBD5E1;font-size:12px;color:#475569;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
footer a{color:#0F2942;text-decoration:none;font-weight:600}
@media(max-width:860px){.hero{grid-template-columns:1fr;padding:20px}.topbar{gap:10px}}`;
