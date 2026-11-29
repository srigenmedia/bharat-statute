# BharatStatute — Paid Pilot Launch Playbook (`pilot_30d`)

**Product:** Deterministic Indian Statutory Engineering Oracle (DPDP Act 2023 / Rules 2025, CERT-In 6h, FEMA EDF / GST LUT, EPF/ESI)
**Zero-Login Diagnostic:** `https://statute.srigenmedia.com/diagnostic`
**Stdio MCP Bridge:** `npx -y @srigenmedia/bharat-statute-mcp` (`com.srigenmedia/bharat-statute`)

---

## 1. Authoritative SKU Ladder (`edge/src/billing/skuCatalog.ts`)

| Tier ID | Plan | Quota | INR (Razorpay, +18% GST `SAC 998315`) | USD (PayPal, `0% LUT` `P0802`) |
|---|---|---|---|---|
| `pilot_30d` | **30-Day Compliance Pilot** | `25,000` calls / 30d | **₹25,000 + ₹4,500 GST = ₹29,500** | **$300** |
| `starter_ca` | Starter CA / Boutique Practice | `2,500` calls / mo | ₹7,999 + ₹1,439.82 GST = ₹9,438.82 | $99 / mo |
| `fiduciary_core` | Fiduciary Core | `15,000` calls / mo | ₹14,999 + ₹2,699.82 GST = ₹17,698.82 | $179 / mo |
| `enterprise_gcc` | Enterprise GCC | `75,000` calls / mo | ₹32,999 + ₹5,939.82 GST = ₹38,938.82 | $399 / mo |

---

## 2. Target Buyer Personas

1. **Indian FinTech / SaaS CTOs & DPOs** — Preparing for May 2027 full DPDP enforcement, CERT-In 6h escalation, 72h DPBI Rule 7 reporting, and 365-day Rule 6(1)(e)/8(3) log retention (max statutory exposure ₹250 Cr).
2. **CA & Privacy Legal Practices** — Checking client export invoices for 0% GST LUT (Form RFD-11) / FEMA 23(R)/2026-RB EDF P0802 parity (post-SOFTEX retirement) plus DPDP consent notices.
3. **India GCC Engineering Leads** — Embedding deterministic, zero-PII statutory guardrails directly into CI/PR workflows and Claude/Cursor MCP agents.

---

## 3. Copy-Paste Outreach Templates

### A. LinkedIn DM (CTO / DPO / VP Eng)
> Quick technical share — we built a **zero-login, zero-PII DPDP + CERT-In readiness check** that outputs your exact statutory gap score and SHA-256 determination hash in 10 seconds:
> `https://statute.srigenmedia.com/diagnostic`
>
> Runs deterministically (no LLM guessing, no customer data stored) against DPDP Rules 2025, 6h CERT-In, 72h DPBI Rule 7, and 365-day log retention. Happy to unlock a 30-day team pilot key if the gap report surfaces blockers.

### B. WhatsApp / Warm Founder Intro
> Hey `[Name]`, shipped **BharatStatute** (`statute.srigenmedia.com`) — a deterministic statutory oracle + MCP server for Indian SaaS/FinTech teams (DPDP 2025 rules, 6h CERT-In, 365d retention, GST LUT / FEMA EDF).
>
> Can you run your engineering setup through the 10-sec free check (zero login/PII): `https://statute.srigenmedia.com/diagnostic`? Takes 3 clicks and tells you your exact statutory exposure score.

### C. Cold Email (CTO / DPO / CA Partner)
> **Subject:** 10-sec DPDP 2025 + CERT-In 6h readiness score (zero PII, zero login)
>
> Hi `[Name]`,
>
> Ahead of full DPDP enforcement, missing a 72h DPBI Rule 7 workflow or 365-day log retention exposes Data Fiduciaries up to ₹250 Cr — and generic LLMs hallucinate rule numbers.
>
> We built **BharatStatute**, a deterministic statutory engine exposed over HTTPS and MCP (`npx -y @srigenmedia/bharat-statute-mcp`):
> - **Free 10-second Diagnostic (no login, zero PII):** `https://statute.srigenmedia.com/diagnostic`
> - **What it checks:** DPDP Rule 3 standalone notice, Rule 10 parental consent, CERT-In 6h, DPBI 72h, 365d log retention, and FEMA EDF (`P0802`) / GST RFD-11 LUT exports.
> - **30-Day Compliance Pilot (`pilot_30d`):** `25,000` deterministic checks/MCP calls for **₹25,000 + 18% GST (`₹29,500`, `SAC 998315`)** or **$300 (`0% LUT`)** — live instant self-serve activation with Google Sign-In.
>
> Run the free diagnostic on `[Company]`'s posture and reply with your score if you'd like a 15-minute walkthrough.
>
> Best,  
> Srikant | SriGen Media (`https://statute.srigenmedia.com`)

---

## 4. 60-Second Live Call Demo & Objections

1. **Live Demo (60s):** Open `https://statute.srigenmedia.com/diagnostic` → toggle `has_72h_dpbi_rule7_playbook: false` → show live readiness drop, statutory rule citation, and SHA-256 `determination_sha256` hash → run `npx -y @srigenmedia/bharat-statute-mcp` `tools/list`.
2. **Objection — "Can't we ask ChatGPT/Claude?":** LLMs cannot produce reproducible audit hashes (`determination_sha256`) or guarantee exact DPDP Rule / FEMA Purpose Code citations without drift.
3. **Objection — "Data privacy / PII risk?":** Zero personal data ever hits BharatStatute; `/diagnostic` and `/mcp` accept only boolean/enum posture flags.
4. **Objection — "Procurement / GST?":** Instant self-serve checkout via Razorpay (`SAC 998315`, 18% GST) or PayPal (`0% LUT`, `P0802`), starting with a no-lock-in 30-day `pilot_30d`.

---

## 5. Weekly Execution Target
- **Weekly Funnel:** `15` targeted outreaches → `>= 3` external `/diagnostic` runs logged → `>= 1` paid `pilot_30d` checkout recorded in `.antigravity/specs/bharat-statute.md`.
