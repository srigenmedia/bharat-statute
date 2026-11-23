import { describe, expect, it } from "vitest";
import { computeBreachDeadlines } from "../src/domain/breachDeadlines.js";
import { validateConsentNotice } from "../src/domain/consentNotice.js";
import { evaluateDpdpObligations } from "../src/domain/dpdpObligations.js";
import { validateExportEdfGst } from "../src/domain/exportEdfGst.js";
import { RULEPACK_VERSION } from "../src/domain/types.js";
import { validateToolInputAgainstSchema } from "../src/mcp/inputGuard.js";
import { findToolDefinition } from "../src/mcp/toolCatalog.js";

describe("BharatStatute golden statutory rules", () => {
  it("evaluates DPDP 2025 obligations and exact 171-day enforcement countdown", () => {
    const env = evaluateDpdpObligations({
      entity_role: "significant_data_fiduciary",
      processing_scope: "foreign_extraterritorial",
      as_of_iso_utc: "2026-11-23T04:57:06Z",
      processes_children_data: true,
      processes_person_with_disability: false,
      data_volume_tier: "enterprise",
    });

    expect(env.rulepack_version).toBe(RULEPACK_VERSION);
    expect(env.zero_pii_verified).toBe(true);
    expect(env.determination_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(env.result.days_until_full_enforcement).toBe(171);
    expect(env.result.extraterritorial_section3_applies).toBe(true);
    expect(env.result.retention_days_minimum).toBe(365);
    expect(env.result.verifiable_guardian_consent_required).toBe(true);
    expect(env.result.sdf_dpia_audit_triggered).toBe(true);

    const codes = env.result.obligations.map((o) => o.code);
    expect(codes).toContain("RULE_5_NOTICE_22_LANG");
    expect(codes).toContain("RULE_6_8_RETENTION_365");
    expect(codes).toContain("RULE_7_DUAL_BREACH");
    expect(codes).toContain("RULE_10_GUARDIAN_CONSENT");
    expect(codes).toContain("SEC_10_SDF_DPIA_AUDIT");

    const labels = env.result.penalty_ceilings.map((p) => p.ceiling_label);
    expect(labels).toEqual([
      "INR 250 Crore",
      "INR 200 Crore",
      "INR 200 Crore",
      "INR 150 Crore",
      "INR 50 Crore",
    ]);
  });

  it("computes exact UTC & IST breach deadlines across CERT-In +6h and DPDP +72h", () => {
    const env = computeBreachDeadlines({
      incident_discovered_iso_utc: "2026-11-23T04:57:06Z",
      involves_personal_data: true,
      cert_in_reportable_category: true,
      affected_principals_in_india: true,
    });

    expect(env.result.discovered_ist).toBe("2026-11-23T10:27:06+05:30");
    expect(env.result.cert_in_to_dpbi_gap_hours).toBe(66);
    expect(env.result.cert_in_deadline.deadline_utc).toBe("2026-11-23T10:57:06Z");
    expect(env.result.cert_in_deadline.deadline_ist).toBe("2026-11-23T16:27:06+05:30");
    expect(env.result.dpbi_initial_intimation.urgency_code).toBe("IMMEDIATE_WITHOUT_DELAY");
    expect(env.result.data_principals_notice.urgency_code).toBe("IMMEDIATE_WITHOUT_DELAY");
    expect(env.result.dpbi_detailed_report.deadline_utc).toBe("2026-11-26T04:57:06Z");
    expect(env.result.dpbi_detailed_report.deadline_ist).toBe("2026-11-26T10:27:06+05:30");
    expect(env.result.required_statutory_payload.length).toBeGreaterThanOrEqual(5);
  });

  it("validates DPDP consent notice and hard-fails missing Rule 10 parental consent", () => {
    const passEnv = validateConsentNotice({
      itemized_personal_data_categories: ["account_identifier", "billing_country"],
      specific_purposes: ["subscription_fulfillment", "statutory_tax_invoicing"],
      withdrawal_mechanism_as_easy_as_grant: true,
      grievance_redressal_contact_present: true,
      dpbi_complaint_right_disclosed: true,
      languages_provided: ["English", "Hindi", "Tamil"],
      targets_under_18: false,
      verifiable_parental_consent_flow: false,
      bundled_with_unrelated_terms: false,
    });
    expect(passEnv.result.compliant).toBe(true);
    expect(passEnv.result.score_0_100).toBe(100);
    expect(passEnv.result.eighth_schedule_languages_matched).toEqual(["hindi", "tamil"]);

    const failChildEnv = validateConsentNotice({
      itemized_personal_data_categories: ["learning_progress"],
      specific_purposes: ["edtech_personalization"],
      withdrawal_mechanism_as_easy_as_grant: true,
      grievance_redressal_contact_present: true,
      dpbi_complaint_right_disclosed: true,
      languages_provided: ["English"],
      targets_under_18: true,
      verifiable_parental_consent_flow: false,
      bundled_with_unrelated_terms: false,
    });
    expect(failChildEnv.result.compliant).toBe(false);
    expect(failChildEnv.result.max_penalty_exposure_inr_crore).toBe(200);
    expect(failChildEnv.result.max_penalty_exposure_label).toBe("INR 200 Crore");
    expect(failChildEnv.result.violations.map((v) => v.code)).toContain(
      "MISSING_VERIFIABLE_PARENTAL_CONSENT",
    );
  });

  it("computes domestic 18% GST and cross-border 0% LUT + FEMA 23(R)/2026-RB EDF", () => {
    const domestic = validateExportEdfGst({
      supplier_country: "IN",
      customer_country_iso2: "IN",
      service_type: "saas_subscription",
      currency: "INR",
      amount_minor: 1499900,
      has_active_gst_lut_rfd11: false,
      invoice_date_iso_utc: "2026-11-23",
    });
    expect(domestic.result.gst_rate_percent).toBe(18);
    expect(domestic.result.tax_minor).toBe(269982);
    expect(domestic.result.total_minor).toBe(1769882);
    expect(domestic.result.sac_code).toBe("998315");
    expect(domestic.result.export_filing_form).toBe("NONE_DOMESTIC");

    const exportEdf = validateExportEdfGst({
      supplier_country: "IN",
      customer_country_iso2: "US",
      service_type: "offsite_software_export",
      currency: "USD",
      amount_minor: 250000,
      has_active_gst_lut_rfd11: true,
      invoice_date_iso_utc: "2026-11-23",
    });
    expect(exportEdf.result.gst_treatment).toBe("ZERO_RATED_IGST_LUT_RFD11");
    expect(exportEdf.result.gst_rate_percent).toBe(0);
    expect(exportEdf.result.tax_minor).toBe(0);
    expect(exportEdf.result.softex_retired).toBe(true);
    expect(exportEdf.result.export_filing_form).toBe("EDF");
    expect(exportEdf.result.purpose_code).toBe("P0807");

    const exportNoLut = validateExportEdfGst({
      supplier_country: "IN",
      customer_country_iso2: "GB",
      service_type: "saas_subscription",
      currency: "GBP",
      amount_minor: 100000,
      has_active_gst_lut_rfd11: false,
      invoice_date_iso_utc: "2026-11-23",
    });
    expect(exportNoLut.result.gst_treatment).toBe("IGST_WITH_REFUND_CLAIM_REQUIRED");
    expect(exportNoLut.result.gst_rate_percent).toBe(18);
    expect(exportNoLut.result.purpose_code).toBe("P0802");
  });

  it("rejects raw PII patterns (email, Aadhaar, PAN, phone) at the wire guard", () => {
    const schema = findToolDefinition("statute_validate_consent_notice")?.inputSchema;
    expect(schema).toBeDefined();
    if (!schema) return;

    const piiPayloads = [
      ["alice.rao@example.com"],
      ["1234 5678 9012"],
      ["ABCDE1234F"],
      ["+91 9876543210"],
    ];

    for (const categories of piiPayloads) {
      const outcome = validateToolInputAgainstSchema(
        {
          itemized_personal_data_categories: categories,
          specific_purposes: ["billing"],
          withdrawal_mechanism_as_easy_as_grant: true,
          grievance_redressal_contact_present: true,
          dpbi_complaint_right_disclosed: true,
          languages_provided: ["English"],
          targets_under_18: false,
          verifiable_parental_consent_flow: false,
          bundled_with_unrelated_terms: false,
        },
        schema,
      );
      expect(outcome.ok).toBe(false);
      if (!outcome.ok) {
        expect(outcome.error_code).toBe("PII_DETECTED");
      }
    }
  });
});
