import { createHash } from "node:crypto";

export const RULEPACK_VERSION = "2026.11.23-dpdp2025-fema2026";
export const ADVISORY_DISCLAIMER =
  "Deterministic statutory engineering oracle — not formal legal counsel";

export type CanonicalValue =
  | string
  | number
  | boolean
  | null
  | readonly CanonicalValue[]
  | { readonly [key: string]: CanonicalValue };

export type GazetteCitation = {
  readonly gazette_ref: string;
  readonly section_or_rule: string;
  readonly citation_sha256: string;
};

export type StatuteEnvelope<T extends CanonicalValue> = {
  readonly rulepack_version: string;
  readonly gazette_citations: readonly GazetteCitation[];
  readonly determination_sha256: string;
  readonly advisory_disclaimer: string;
  readonly zero_pii_verified: true;
  readonly result: T;
};

export type DpdpEntityRole =
  | "data_fiduciary"
  | "significant_data_fiduciary"
  | "consent_manager"
  | "data_processor";
export type DpdpProcessingScope = "india_domestic" | "foreign_extraterritorial";
export type DpdpDataVolumeTier = "startup" | "midmarket" | "enterprise";

export type DpdpObligationsInput = {
  readonly entity_role: DpdpEntityRole;
  readonly processing_scope: DpdpProcessingScope;
  readonly as_of_iso_utc: string;
  readonly processes_children_data: boolean;
  readonly processes_person_with_disability: boolean;
  readonly data_volume_tier: DpdpDataVolumeTier;
};

export type DpdpObligationItem = {
  readonly code: string;
  readonly title: string;
  readonly section_or_rule: string;
  readonly mandatory: boolean;
  readonly summary: string;
};

export type DpdpPenaltyCeiling = {
  readonly category: string;
  readonly section_or_rule: string;
  readonly max_inr_crore: number;
  readonly ceiling_label: string;
  readonly applicable_to_role: boolean;
};

export type DpdpAnchorMilestone = {
  readonly date_utc: string;
  readonly reference: string;
  readonly milestone: string;
  readonly status: "EFFECTIVE" | "UPCOMING";
};

export type DpdpObligationsResult = {
  readonly entity_role: DpdpEntityRole;
  readonly processing_scope: DpdpProcessingScope;
  readonly as_of_date_utc: string;
  readonly extraterritorial_section3_applies: boolean;
  readonly days_until_full_enforcement: number;
  readonly full_enforcement_date_utc: string;
  readonly retention_days_minimum: number;
  readonly verifiable_guardian_consent_required: boolean;
  readonly sdf_dpia_audit_triggered: boolean;
  readonly anchor_milestones: readonly DpdpAnchorMilestone[];
  readonly obligations: readonly DpdpObligationItem[];
  readonly penalty_ceilings: readonly DpdpPenaltyCeiling[];
};

export type BreachDeadlinesInput = {
  readonly incident_discovered_iso_utc: string;
  readonly involves_personal_data: boolean;
  readonly cert_in_reportable_category: boolean;
  readonly affected_principals_in_india: boolean;
};

export type BreachChannelDeadline = {
  readonly authority: "CERT-In" | "DPBI" | "DATA_PRINCIPALS";
  readonly applicable: boolean;
  readonly urgency_code: string;
  readonly window_hours: number | null;
  readonly deadline_utc: string | null;
  readonly deadline_ist: string | null;
  readonly statutory_ref: string;
};

export type BreachDeadlinesResult = {
  readonly discovered_utc: string;
  readonly discovered_ist: string;
  readonly cert_in_to_dpbi_gap_hours: 66;
  readonly cert_in_deadline: BreachChannelDeadline;
  readonly dpbi_initial_intimation: BreachChannelDeadline;
  readonly dpbi_detailed_report: BreachChannelDeadline;
  readonly data_principals_notice: BreachChannelDeadline;
  readonly required_statutory_payload: readonly string[];
};

export type ConsentNoticeInput = {
  readonly itemized_personal_data_categories: readonly string[];
  readonly specific_purposes: readonly string[];
  readonly withdrawal_mechanism_as_easy_as_grant: boolean;
  readonly grievance_redressal_contact_present: boolean;
  readonly dpbi_complaint_right_disclosed: boolean;
  readonly languages_provided: readonly string[];
  readonly targets_under_18: boolean;
  readonly verifiable_parental_consent_flow: boolean;
  readonly bundled_with_unrelated_terms: boolean;
};

export type ConsentViolation = {
  readonly code: string;
  readonly severity: "CRITICAL" | "HIGH" | "MEDIUM";
  readonly section_or_rule: string;
  readonly message: string;
};

export type ConsentNoticeResult = {
  readonly compliant: boolean;
  readonly score_0_100: number;
  readonly max_penalty_exposure_inr_crore: number;
  readonly max_penalty_exposure_label: string;
  readonly eighth_schedule_languages_matched: readonly string[];
  readonly violations: readonly ConsentViolation[];
  readonly remediation_steps: readonly string[];
};

export type ExportServiceType =
  | "saas_subscription"
  | "offsite_software_export"
  | "api_compute_pack"
  | "consulting";
export type ExportCurrency = "INR" | "USD" | "EUR" | "GBP";

export type ExportEdfGstInput = {
  readonly supplier_country: "IN";
  readonly customer_country_iso2: string;
  readonly service_type: ExportServiceType;
  readonly currency: ExportCurrency;
  readonly amount_minor: number;
  readonly has_active_gst_lut_rfd11: boolean;
  readonly invoice_date_iso_utc: string;
  readonly sac_code?: string;
};

export type ExportEdfGstResult = {
  readonly supplier_country: "IN";
  readonly customer_country_iso2: string;
  readonly supply_classification: "DOMESTIC_TAXABLE" | "EXPORT_OF_SERVICES";
  readonly gst_treatment: "IGST_OR_CGST_SGST_18_PERCENT" | "ZERO_RATED_IGST_LUT_RFD11" | "IGST_WITH_REFUND_CLAIM_REQUIRED";
  readonly gst_rate_percent: 0 | 18;
  readonly currency: ExportCurrency;
  readonly net_amount_minor: number;
  readonly tax_minor: number;
  readonly total_minor: number;
  readonly sac_code: string;
  readonly softex_retired: boolean;
  readonly export_filing_form: "NONE_DOMESTIC" | "EDF" | "SOFTEX_OR_PRE_EDF";
  readonly purpose_code: "P0807" | "P0802" | null;
  readonly bank_ad_fira_checklist: readonly string[];
};

export function canonicalJson(value: CanonicalValue): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const record = value as { readonly [key: string]: CanonicalValue };
  const pairs = Object.keys(record)
    .sort()
    .flatMap((key) => {
      const entry = record[key];
      return entry === undefined ? [] : [`${JSON.stringify(key)}:${canonicalJson(entry)}`];
    });
  return `{${pairs.join(",")}}`;
}

export function sha256Hex(payload: string): string {
  return createHash("sha256").update(payload, "utf8").digest("hex");
}

export function makeCitation(gazette_ref: string, section_or_rule: string): GazetteCitation {
  return {
    gazette_ref,
    section_or_rule,
    citation_sha256: sha256Hex(`${gazette_ref}|${section_or_rule}|${RULEPACK_VERSION}`),
  };
}

export function wrapEnvelope<T extends CanonicalValue>(
  gazette_citations: readonly GazetteCitation[],
  result: T,
): StatuteEnvelope<T> {
  const determination_sha256 = sha256Hex(
    canonicalJson({ rulepack_version: RULEPACK_VERSION, gazette_citations, result }),
  );
  return {
    rulepack_version: RULEPACK_VERSION,
    gazette_citations,
    determination_sha256,
    advisory_disclaimer: ADVISORY_DISCLAIMER,
    zero_pii_verified: true,
    result,
  };
}
