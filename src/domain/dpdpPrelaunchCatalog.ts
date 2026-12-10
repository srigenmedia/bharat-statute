export type PrelaunchStack =
  | "cloudflare-d1"
  | "supabase"
  | "postgres"
  | "mongodb"
  | "firebase"
  | "other";

export type PrelaunchGrounding = "STATUTORY_TEXT" | "OPERATIONAL_INTERPRETATION";
export type PrelaunchSeverity = "BLOCKER" | "HIGH" | "MEDIUM" | "ADVISORY";
export type ScheduleHeadId = "SR1_SEC8_5" | "SR2_SEC8_6" | "SR3_SEC9" | "SR6_RESIDUAL";

export const PRELAUNCH_SCHEDULE_CAPS_CR = Object.freeze({
  SR1_SEC8_5: 250,
  SR2_SEC8_6: 200,
  SR3_SEC9: 200,
  SR6_RESIDUAL: 50,
  CERT_IN_70B7: 1,
} as const);

export const STACK_RLS_REMEDIATIONS: Readonly<Record<PrelaunchStack, string>> = Object.freeze({
  "cloudflare-d1":
    "Enforce mandatory positional ?1 tenant_id WHERE predicates in every Cloudflare Worker D1 query and reject cross-tenant access with HTTP 403.",
  supabase:
    "Execute ALTER TABLE ... ENABLE ROW LEVEL SECURITY and enforce auth.uid() = tenant_id SELECT/INSERT/UPDATE/DELETE RLS policies across all personal data tables.",
  postgres:
    "Enable PostgreSQL RLS policies scoped via app.current_tenant_id session variables and force non-superuser role execution on API connections.",
  mongodb:
    "Mandate a server-side tenant_id filter plugin/aggregation $match stage on every personal data collection query and block raw client-supplied filters.",
  firebase:
    "Enforce Firestore Security Rules checking request.auth != null && request.auth.uid == resource.data.tenantId and deny wildcard reads.",
  other:
    "Enforce server-side tenant_id authorization on every repository read/write to eliminate BOLA/IDOR cross-user data leaks under Rule 6(1)(b).",
});

export type PrelaunchRuleMeta = {
  readonly id: string;
  readonly section: "§5" | "§8(5)" | "§8(6)" | "§8(7)" | "§9";
  readonly gazette_ref: string;
  readonly clause: string;
  readonly grounding_basis: PrelaunchGrounding;
  readonly schedule_head: ScheduleHeadId;
  readonly penalty_cap_inr_cr: number;
  readonly severity: PrelaunchSeverity;
  readonly gap: string;
  readonly remediation: string;
};

export const PRELAUNCH_RULE_META: Readonly<Record<string, PrelaunchRuleMeta>> = Object.freeze({
  PRE_NOTICE_ITEMIZED: {
    id: "PRE_NOTICE_ITEMIZED", section: "§5", gazette_ref: "G.S.R. 846(E)", clause: "Sec 5(1)(i) & Rule 3(a)-(b)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR6_RESIDUAL", penalty_cap_inr_cr: 50, severity: "HIGH",
    gap: "Standalone Rule 3(a) privacy notice with itemised personal data categories and specified purposes is missing.",
    remediation: "Render an independent pre-consent notice listing exact data fields and specific service purposes using the sec5_notice_scaffold.",
  },
  PRE_NOTICE_WITHDRAWAL: {
    id: "PRE_NOTICE_WITHDRAWAL", section: "§5", gazette_ref: "G.S.R. 846(E)", clause: "Sec 6(4) & Rule 3(c)(i)-(ii)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR6_RESIDUAL", penalty_cap_inr_cr: 50, severity: "HIGH",
    gap: "Consent withdrawal & Data Principal rights link is harder to reach or less prominent than consent grant.",
    remediation: "Expose a 1-click consent withdrawal & rights URL in the notice banner and account settings matching grant ease.",
  },
  PRE_NOTICE_GRIEVANCE: {
    id: "PRE_NOTICE_GRIEVANCE", section: "§5", gazette_ref: "G.S.R. 846(E)", clause: "Sec 5(1)(ii)-(iii), Rule 3(c)(iii) & Rule 14(3)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR6_RESIDUAL", penalty_cap_inr_cr: 50, severity: "MEDIUM",
    gap: "Grievance Officer / DPO contact details or Data Protection Board complaint disclosure missing.",
    remediation: "Publish Grievance Officer contact details (<=90d SLA under Rule 14) and explicit right to complain to DPBI.",
  },
  PRE_NOTICE_LANG_22: {
    id: "PRE_NOTICE_LANG_22", section: "§5", gazette_ref: "G.S.R. 846(E)", clause: "Sec 5(3) & Rule 5",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR6_RESIDUAL", penalty_cap_inr_cr: 50, severity: "HIGH",
    gap: "Notice is unavailable in English or Eighth Schedule Indian languages.",
    remediation: "Serve the Rule 3 notice in English and all 22 Eighth Schedule languages selectable by the Data Principal.",
  },
  PRE_SEC_ENCRYPTION: {
    id: "PRE_SEC_ENCRYPTION", section: "§8(5)", gazette_ref: "G.S.R. 846(E)", clause: "Sec 8(5) & Rule 6(1)(a)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR1_SEC8_5", penalty_cap_inr_cr: 250, severity: "BLOCKER",
    gap: "Missing encryption, obfuscation, masking, or virtual tokenization of stored/transmitted personal data.",
    remediation: "Enforce TLS 1.3 in transit and AES-256 encryption, masking, or virtual tokens at rest for personal data.",
  },
  PRE_SEC_LOGS_1YR: {
    id: "PRE_SEC_LOGS_1YR", section: "§8(5)", gazette_ref: "G.S.R. 846(E)", clause: "Sec 8(5), Rule 6(1)(c),(e) & Rule 8(3)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR1_SEC8_5", penalty_cap_inr_cr: 250, severity: "BLOCKER",
    gap: "Security access logs and traffic/processing records are not retained for the statutory 1-year minimum.",
    remediation: "Retain tamper-evident security access logs for >= 365 days (plus 180d India CERT-In ICT logs synced to NIC/NPL NTP).",
  },
  PRE_SEC_BACKUPS: {
    id: "PRE_SEC_BACKUPS", section: "§8(5)", gazette_ref: "G.S.R. 846(E)", clause: "Sec 8(5) & Rule 6(1)(d)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR1_SEC8_5", penalty_cap_inr_cr: 250, severity: "BLOCKER",
    gap: "Missing data backups / continuity safeguards to sustain processing after confidentiality or availability loss.",
    remediation: "Enable automated encrypted database backups and verify restore drills before launch.",
  },
  PRE_SEC_PROCESSOR_CONTRACT: {
    id: "PRE_SEC_PROCESSOR_CONTRACT", section: "§8(5)", gazette_ref: "G.S.R. 846(E)", clause: "Sec 8(2), 8(5) & Rule 6(1)(f)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR1_SEC8_5", penalty_cap_inr_cr: 250, severity: "BLOCKER",
    gap: "Missing Data Processor contract clauses obligating reasonable security safeguards.",
    remediation: "Execute Data Processing Addenda (DPAs) incorporating Rule 6 safeguard duties with every LLM, cloud, and email vendor.",
  },
  PRE_BREACH_CERTIN_6H: {
    id: "PRE_BREACH_CERTIN_6H", section: "§8(6)", gazette_ref: "No. 20(3)/2022-CERT-In", clause: "Clause 2(iv) & Sec 70B(7) (INR 1 Cr)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR2_SEC8_6", penalty_cap_inr_cr: 200, severity: "BLOCKER",
    gap: "No active 6-hour CERT-In incident reporting runbook (enforceable today with INR 1 Cr Sec 70B(7) fine).",
    remediation: "Add incident@cert-in.org.in 6h triage automation covering all 20 Annexure-I incident categories.",
  },
  PRE_BREACH_DPBI_72H: {
    id: "PRE_BREACH_DPBI_72H", section: "§8(6)", gazette_ref: "G.S.R. 846(E)", clause: "Sec 8(6) & Rule 7(2)(a)-(b)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR2_SEC8_6", penalty_cap_inr_cr: 200, severity: "BLOCKER",
    gap: "Missing immediate DPBI intimation + 72-hour detailed breach reporting workflow.",
    remediation: "Configure a breach webhook/runbook emitting immediate initial notice and 72h Rule 7(2)(b)(i)-(vi) details to DPBI.",
  },
  PRE_BREACH_USER_TEMPLATE: {
    id: "PRE_BREACH_USER_TEMPLATE", section: "§8(6)", gazette_ref: "G.S.R. 846(E)", clause: "Sec 8(6) & Rule 7(1)(a)-(e)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR2_SEC8_6", penalty_cap_inr_cr: 200, severity: "BLOCKER",
    gap: "Missing plain-language user breach notification template covering consequences, mitigation, and user safety steps.",
    remediation: "Adopt the bundled rule7_user_breach_template for direct registered-channel delivery without delay.",
  },
  PRE_ERASE_ENDPOINT: {
    id: "PRE_ERASE_ENDPOINT", section: "§8(7)", gazette_ref: "Act No. 22 of 2023", clause: "Sec 8(7)(a) & Sec 12(3)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR6_RESIDUAL", penalty_cap_inr_cr: 50, severity: "HIGH",
    gap: "No automated account/personal-data erasure endpoint on consent withdrawal or purpose completion.",
    remediation: "Implement an authenticated deletion endpoint scrubbing personal data while preserving 1-year Rule 6(1)(e)/8(3) security logs.",
  },
  PRE_ERASE_CASCADE: {
    id: "PRE_ERASE_CASCADE", section: "§8(7)", gazette_ref: "Act No. 22 of 2023", clause: "Sec 8(7)(b)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR6_RESIDUAL", penalty_cap_inr_cr: 50, severity: "HIGH",
    gap: "Personal data erasure does not cascade to third-party Data Processors, vector DBs, or LLM logs.",
    remediation: "Propagate synchronous deletion webhooks/jobs to every sub-processor unless legal retention overrides.",
  },
  PRE_CHILD_VPC: {
    id: "PRE_CHILD_VPC", section: "§9", gazette_ref: "G.S.R. 846(E) & S.O. 5458(E)", clause: "Sec 9(1) & Rule 10",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR3_SEC9", penalty_cap_inr_cr: 200, severity: "BLOCKER",
    gap: "Minor (<18) data processed without Rule 10 verifiable parental consent (DigiLocker/virtual token or verified adult).",
    remediation: "Block child onboarding until Rule 10 verifiable parental consent passes.",
  },
  PRE_CHILD_TRACKING: {
    id: "PRE_CHILD_TRACKING", section: "§9", gazette_ref: "G.S.R. 846(E)", clause: "Sec 9(3)",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR3_SEC9", penalty_cap_inr_cr: 200, severity: "BLOCKER",
    gap: "Behavioral monitoring, tracking, or targeted advertising enabled for under-18 users.",
    remediation: "Hard-disable behavioral analytics pixels, profiling, and targeted ad SDKs on minor sessions.",
  },
  PRE_PWD_GUARDIAN: {
    id: "PRE_PWD_GUARDIAN", section: "§9", gazette_ref: "G.S.R. 846(E) & S.O. 5458(E)", clause: "Sec 9(1) & Rule 11",
    grounding_basis: "STATUTORY_TEXT", schedule_head: "SR3_SEC9", penalty_cap_inr_cr: 200, severity: "BLOCKER",
    gap: "Personal data of a person with disability processed without Rule 11 court/authority-appointed lawful guardian verification.",
    remediation: "Verify guardian appointment under RPwD Act 2016 or National Trust Act 1999 per Rule 11.",
  },
});

export const SEC5_NOTICE_SCAFFOLD = Object.freeze({
  rule_reference: "DPDP Act Sec 5 & G.S.R. 846(E) Rule 3(a)-(c), Rule 5, Rule 14",
  standalone_presentation_rule_3a: true,
  itemised_personal_data_categories: ["account_identifier", "transaction_or_service_payload"],
  specified_purposes_and_services: ["core_service_delivery", "statutory_security_audit_logs"],
  communication_links_rule_3c: {
    website_or_app_rights_url: "/privacy/rights",
    one_click_withdrawal_url: "/privacy/withdraw-consent",
    dpbi_complaint_disclosure: "Right to complain to the Data Protection Board of India (dpbi.gov.in) after exhausting grievance redressal.",
  },
  grievance_officer: { contact_channel: "grievance@<your-domain>", max_resolution_sla_days: 90 },
  supported_languages: ["en", "22 Eighth Schedule Indian languages"],
});

export const RULE7_USER_BREACH_TEMPLATE = Object.freeze({
  rule_reference: "G.S.R. 846(E) Rule 7(1)(a)-(e) — Plain-Language Data Principal Intimation",
  timing: "Without delay via user account or registered communication mode",
  required_sections: {
    a_breach_description: "Nature, extent, and date/time (IST/UTC) of the incident.",
    b_likely_consequences: "Specific impact on the affected user's account or personal data.",
    c_mitigation_measures: "Containment and remediation actions implemented by the Data Fiduciary.",
    d_user_safety_steps: "Actionable steps the user should take (e.g., rotate credentials, revoke tokens).",
    e_fiduciary_contact: "Business contact details of the DPO or grievance responder.",
  },
});
