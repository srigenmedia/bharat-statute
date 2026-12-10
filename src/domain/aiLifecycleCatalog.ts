export type GroundingBasis =
  | "STATUTORY_TEXT"
  | "OPERATIONAL_INTERPRETATION"
  | "FOREIGN_CROSSWALK";

export const GENESIS_RULEPACK_ANCHOR = "GENESIS_0000" as const;

export const PARKED_RULEPACK_VERSION =
  "2026.12.10-dpdp2025-gsr120e-gsr843e-gsr892e-so5458e-fema2026";

export type AiRuleSeverity = "HARD_BLOCK" | "HIGH" | "MEDIUM";

export type AiRuleDescriptor = {
  readonly id: string;
  readonly title: string;
  readonly gazette_ref: string;
  readonly section_or_rule: string;
  readonly grounding_basis: GroundingBasis;
  readonly enforcement_status: "ACTIVE_TODAY" | "EFFECTIVE_2027_05_13";
  readonly penalty_tier: string;
  readonly max_penalty_inr: number;
  readonly severity_on_gap: AiRuleSeverity;
  readonly remediation: string;
};

export type BreachClockSpec = {
  readonly clock_id: string;
  readonly authority: string;
  readonly window_label: string;
  readonly enforcement_status: "ACTIVE_TODAY" | "EFFECTIVE_2027_05_13";
  readonly gazette_ref: string;
  readonly section_or_rule: string;
  readonly grounding_basis: GroundingBasis;
};

export type EuCrosswalkDelta = {
  readonly topic: string;
  readonly eu_ai_act_ref: string;
  readonly india_dpdp_ref: string;
  readonly grounding_basis: "FOREIGN_CROSSWALK";
  readonly delta_summary: string;
};

function deepFreeze<T>(obj: T): T {
  if (obj !== null && typeof obj === "object") {
    Object.freeze(obj);
    for (const val of Object.values(obj as Record<string, unknown>)) deepFreeze(val);
  }
  return obj;
}

const GSR_DPDP = "G.S.R. 846(E) (13 Nov 2025) & G.S.R. 892(E) (11 Dec 2025)";

export const AI_LIFECYCLE_CATALOG = deepFreeze({
  instruments: {
    DPDP_ACT_2023: "Act No. 22 of 2023 (11 Aug 2023)",
    COMMENCEMENT_GSR_843E: "G.S.R. 843(E) (13 Nov 2025)",
    DPDP_RULES_GSR_846E: "G.S.R. 846(E) (13 Nov 2025)",
    CORRIGENDUM_GSR_892E: "G.S.R. 892(E) (issued 10 Dec 2025; Gazette 11 Dec 2025)",
    IT_RULES_SGI_GSR_120E: "G.S.R. 120(E) (10 Feb 2026; eff. 20 Feb 2026)",
    SO_5458E: "S.O. 5458(E) (issued 05 Oct 2026; Gazette 06 Oct 2026)",
    CERT_IN_2022: "No. 20(3)/2022-CERT-In (28 Apr 2022) & Jan Vishwas Act 2023 Sec 70B(7)",
    FEMA_EDF_2026: "FEMA 23(R)/2026-RB & FEMA 23(R)/(2)/2026-RB (eff. 01 Oct 2026; amd. 02 Nov 2026)",
    EU_AI_ACT_CROSSWALK: "Regulation (EU) 2024/1689 (Foreign Crosswalk)",
    EU_DIGITAL_OMNIBUS_2026_1744: "Regulation (EU) 2026/1744 (in force 27 Jul 2026; Foreign Crosswalk)",
  },
  gazette_status_as_of_2026_12_10: {
    sdf_notified_count: 0,
    sec16_restricted_countries_count: 0,
    consent_manager_portal_live: true,
    sgi_rules_active: true,
  },
  enforcement_gates: {
    BOARD_2025_11_13: "2025-11-13T00:00:00Z",
    SGI_RULES_2026_02_20: "2026-02-20T00:00:00Z",
    CONSENT_MANAGERS_2026_11_13: "2026-11-13T00:00:00Z",
    FULL_ENFORCEMENT_2027_05_13: "2027-05-13T00:00:00Z",
  },
  penalty_tiers_inr: {
    SECURITY_SAFEGUARDS: 2_500_000_000,
    BREACH_NOTIFICATION: 2_000_000_000,
    CHILD_AND_DISABILITY: 2_000_000_000,
    SDF_OBLIGATIONS: 1_500_000_000,
    RESIDUAL_DEFAULT: 500_000_000,
    CERT_IN_SEC_70B_7: 10_000_000,
    IT_SEC_79_SAFE_HARBOR_LOSS: 0,
  },
  breach_clocks: [
    {
      clock_id: "CERT_IN_6H", authority: "CERT-In",
      window_label: "6 hours from noticing or being brought to notice",
      enforcement_status: "ACTIVE_TODAY",
      gazette_ref: "No. 20(3)/2022-CERT-In (28 Apr 2022) & Jan Vishwas Act 2023",
      section_or_rule: "Clause 2(iv) & IT Act Sec 70B(7) (INR 1 Cr max)", grounding_basis: "STATUTORY_TEXT",
    },
    {
      clock_id: "DPDP_R7_1_PRINCIPAL_IMMEDIATE", authority: "Affected Data Principals",
      window_label: "Without delay in clear, concise plain language",
      enforcement_status: "EFFECTIVE_2027_05_13", gazette_ref: GSR_DPDP,
      section_or_rule: "Sec 8(6) & Rule 7(1)", grounding_basis: "STATUTORY_TEXT",
    },
    {
      clock_id: "DPDP_R7_2A_DPBI_WITHOUT_DELAY", authority: "Data Protection Board of India (Initial)",
      window_label: "Without delay upon becoming aware",
      enforcement_status: "EFFECTIVE_2027_05_13", gazette_ref: GSR_DPDP,
      section_or_rule: "Sec 8(6) & Rule 7(2)(a)", grounding_basis: "STATUTORY_TEXT",
    },
    {
      clock_id: "DPDP_R7_2B_DPBI_72H", authority: "Data Protection Board of India (Detailed)",
      window_label: "Within 72 hours (or Board-extended period)",
      enforcement_status: "EFFECTIVE_2027_05_13", gazette_ref: GSR_DPDP,
      section_or_rule: "Sec 8(6) & Rule 7(2)(b)", grounding_basis: "STATUTORY_TEXT",
    },
  ] as readonly BreachClockSpec[],
  rules: [
    {
      id: "AI-01", title: "Security Safeguards & Model Unlearning / Erasure Hygiene",
      gazette_ref: GSR_DPDP, section_or_rule: "Sec 8(5), Rule 6 & Rule 8 (1-year minimum log retention)",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "SECURITY_SAFEGUARDS", max_penalty_inr: 2_500_000_000, severity_on_gap: "HARD_BLOCK",
      remediation: "Enforce encryption, access controls, 365-day logs, and prompt/embedding/RAG erasure isolation.",
    },
    {
      id: "AI-02", title: "AI Training Corpus Public-Availability & Notice Boundary",
      gazette_ref: "Act No. 22 of 2023 (11 Aug 2023) & G.S.R. 846(E) (13 Nov 2025)",
      section_or_rule: "Sec 3(c)(ii) publicly available exception, Sec 5 & Rule 3",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "RESIDUAL_DEFAULT", max_penalty_inr: 500_000_000, severity_on_gap: "HIGH",
      remediation: "Restrict AI training on personal data to Principal/law-publicized data or itemized Rule 3 consent.",
    },
    {
      id: "AI-03", title: "SDF Algorithmic Software Due Diligence",
      gazette_ref: GSR_DPDP, section_or_rule: "Sec 10(2) & Rule 13(3)",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "SDF_OBLIGATIONS", max_penalty_inr: 1_500_000_000, severity_on_gap: "HIGH",
      remediation: "Verify algorithmic software deployed by an SDF does not pose risk to Data Principal rights.",
    },
    {
      id: "AI-04", title: "Child (<18) & Disability Guardian Consent + Tracking Prohibition",
      gazette_ref: `${GSR_DPDP} & S.O. 5458(E)`,
      section_or_rule: "Sec 9(1)-(3) (S.O. 5458(E)), Rule 10 (Child) & Rule 11 (Person with Disability)",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "CHILD_AND_DISABILITY", max_penalty_inr: 2_000_000_000, severity_on_gap: "HARD_BLOCK",
      remediation: "Obtain Rule 10 parental / Rule 11 lawful guardian consent and bar tracking, monitoring, or targeted ads on minors.",
    },
    {
      id: "AI-05", title: "Synthetically Generated Information (SGI) Labelling, Traceability & 3h Takedown",
      gazette_ref: "G.S.R. 120(E) (10 Feb 2026; eff. 20 Feb 2026)",
      section_or_rule: "IT Intermediary Rules 2026 SGI Duty & IT Act Sec 79 Safe Harbor",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "ACTIVE_TODAY",
      penalty_tier: "IT_SEC_79_SAFE_HARBOR_LOSS", max_penalty_inr: 0, severity_on_gap: "HARD_BLOCK",
      remediation: "Embed prominent visual/audio SGI labels, non-strippable metadata/IDs, and <=3h unlawful SGI takedown.",
    },
    {
      id: "CB-01", title: "Cross-Border Section 16 Restricted Jurisdiction Gate",
      gazette_ref: "Act No. 22 of 2023 (11 Aug 2023)",
      section_or_rule: "Sec 16(1) Central Govt negative list (0 countries notified as of 2026-12-10)",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "RESIDUAL_DEFAULT", max_penalty_inr: 500_000_000, severity_on_gap: "HARD_BLOCK",
      remediation: "Block personal data transfers and remote LLM inference routing to Sec 16 restricted countries.",
    },
    {
      id: "CB-02", title: "Cross-Border Rule 15 Foreign State / Agency Transfer Conditions",
      gazette_ref: GSR_DPDP, section_or_rule: "Sec 16 & Rule 15",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "RESIDUAL_DEFAULT", max_penalty_inr: 500_000_000, severity_on_gap: "HIGH",
      remediation: "Enforce Central Govt Rule 15 conditions before allowing access by any foreign State or agency.",
    },
    {
      id: "CB-03", title: "SDF Traffic & Data Localization Committee Gate",
      gazette_ref: "G.S.R. 846(E) (13 Nov 2025)", section_or_rule: "Sec 10 & Rule 13(4)",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "SDF_OBLIGATIONS", max_penalty_inr: 1_500_000_000, severity_on_gap: "HARD_BLOCK",
      remediation: "Keep committee-specified personal data and associated traffic data processed by SDFs within India.",
    },
    {
      id: "SDF-01", title: "SDF Annual DPIA, Independent Data Audit & India DPO",
      gazette_ref: "G.S.R. 846(E) (13 Nov 2025) & S.O. 5458(E) (05 Oct 2026)",
      section_or_rule: "Sec 10(2)(c)(ii) 'data audit' & Rule 13(1)-(2)",
      grounding_basis: "STATUTORY_TEXT", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "SDF_OBLIGATIONS", max_penalty_inr: 1_500_000_000, severity_on_gap: "HIGH",
      remediation: "Conduct annual DPIA + independent data audit, report findings to DPBI, and appoint an India DPO.",
    },
    {
      id: "GRV-01", title: "Data Principal Grievance Redressal SLA (<= 90 Days)",
      gazette_ref: GSR_DPDP, section_or_rule: "Sec 13 & Rule 14(3)",
      grounding_basis: "OPERATIONAL_INTERPRETATION", enforcement_status: "EFFECTIVE_2027_05_13",
      penalty_tier: "RESIDUAL_DEFAULT", max_penalty_inr: 500_000_000, severity_on_gap: "MEDIUM",
      remediation: "Configure published grievance SLA to resolve AI rights and erasure requests within <= 90 days.",
    },
  ] as readonly AiRuleDescriptor[],
  eu_ai_act_crosswalk: [
    {
      topic: "Synthetic Media Transparency & Watermarking (Live Both Regions)",
      eu_ai_act_ref: "Reg. (EU) 2024/1689 Art. 50 (eff. 02 Aug 2026; legacy grace ended 02 Dec 2026)",
      india_dpdp_ref: "G.S.R. 120(E) (eff. 20 Feb 2026) SGI Labelling, Metadata & 3h Takedown",
      grounding_basis: "FOREIGN_CROSSWALK",
      delta_summary: "Both India and EU enforce live AI transparency rules today; India ties 3h takedown to Sec 79 safe harbor.",
    },
    {
      topic: "High-Risk AI Deferred vs DPDP Phased Full Rollout",
      eu_ai_act_ref: "Reg. (EU) 2026/1744 Digital Omnibus (eff. 27 Jul 2026): Annex III 02 Dec 2027; Annex I 02 Aug 2028",
      india_dpdp_ref: "G.S.R. 843(E): Consent Managers live 13 Nov 2026; full DPDP fiduciary duties 13 May 2027",
      grounding_basis: "FOREIGN_CROSSWALK",
      delta_summary: "Full DPDP duties commence 13 May 2027 — ahead of deferred EU High-Risk Annex III (Dec 2027) and Annex I (Aug 2028).",
    },
    {
      topic: "Training Data & Algorithmic Governance",
      eu_ai_act_ref: "Reg. (EU) 2024/1689 Art. 10 (Bias & data governance)",
      india_dpdp_ref: "G.S.R. 846(E) Rule 13(3) & DPDP Sec 3(c)(ii)",
      grounding_basis: "FOREIGN_CROSSWALK",
      delta_summary: "India mandates SDF algorithmic due diligence (Rule 13(3)) and excludes only Principal/law-publicized data.",
    },
    {
      topic: "Incident Notification Windows",
      eu_ai_act_ref: "Reg. (EU) 2024/1689 Art. 73 (2d-15d serious incident)",
      india_dpdp_ref: "CERT-In 6h (Active Today) + G.S.R. 846(E) Rule 7 immediate & 72h",
      grounding_basis: "FOREIGN_CROSSWALK",
      delta_summary: "India CERT-In 6h clock is stricter than EU Art. 73 and carries INR 1 Cr Sec 70B(7) fine post-Jan Vishwas.",
    },
  ] as readonly EuCrosswalkDelta[],
});
