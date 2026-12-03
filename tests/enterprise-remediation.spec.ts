import { describe, expect, it } from "vitest";
import { computeBreachDeadlines } from "../src/domain/breachDeadlines.js";
import { validateConsentNotice } from "../src/domain/consentNotice.js";
import { evaluateDpdpObligations } from "../src/domain/dpdpObligations.js";
import { validateExportEdfGst } from "../src/domain/exportEdfGst.js";
import { validateToolInputAgainstSchema } from "../src/mcp/inputGuard.js";
import { findToolDefinition } from "../src/mcp/toolCatalog.js";
import { createWorkerHandler } from "../edge/src/worker.js";
import { createMockD1Database } from "./helpers/mockD1.js";

describe("BharatStatute 44-Question & METR Q4 2026 Enterprise Remediation", () => {
  it("evaluates Dec 2026 interim SPDI regime, S.O. 5458(E), Sec 6(10) CM liability & 180d+NTP+5y/365d log stack", () => {
    const env = evaluateDpdpObligations({
      entity_role: "data_fiduciary",
      processing_scope: "foreign_extraterritorial",
      as_of_iso_utc: "2026-12-03T00:00:00Z",
      processes_children_data: false,
      processes_person_with_disability: true,
      data_volume_tier: "enterprise",
      is_cloud_vps_vpn_dc_vasp: true,
    });

    expect(env.result.interim_governing_regime.section_43a_spdi_active).toBe(true);
    expect(env.result.interim_governing_regime.sc_dnpa_stay_granted).toBe(false);
    expect(env.result.consent_manager_guidance.cm_registration_required).toBe(false);
    expect(env.result.consent_manager_guidance.cm_integration_mandatory).toBe(false);
    expect(env.result.consent_manager_guidance.fiduciary_burden_of_proof_section).toBe("DPDP Act Section 6(10)");
    expect(env.result.log_retention_stack.cert_in_ict_logs_days).toBe(180);
    expect(env.result.log_retention_stack.cert_in_ntp_sync_servers).toContain("samay1.nic.in");
    expect(env.result.log_retention_stack.cert_in_ntp_sync_servers).toContain("time.nplindia.org");
    expect(env.result.log_retention_stack.cert_in_subscriber_kyc_retention_years).toBe(5);
    expect(env.result.log_retention_stack.cert_in_max_penalty_inr_crore).toBe(1);
    expect(env.result.anchor_milestones.some((m) => m.reference.includes("S.O. 5458(E)"))).toBe(true);
    expect(env.gazette_citations.some((c) => c.gazette_ref.includes("S.O. 5458(E)"))).toBe(true);
  });

  it("computes CERT-In active clock, Jan Vishwas INR 1 Cr, sectoral RBI/SEBI/IRDAI & earliest SLA deadline", () => {
    const decEnv = computeBreachDeadlines({
      incident_discovered_iso_utc: "2026-12-03T08:00:00Z",
      involves_personal_data: true,
      cert_in_reportable_category: true,
      affected_principals_in_india: true,
      sectoral_regulators: ["RBI", "SEBI", "IRDAI"],
      client_sla_hours: 4,
    });

    expect(decEnv.result.cert_in_deadline.enforcement_status).toBe("ACTIVE_TODAY");
    expect(decEnv.result.dpbi_detailed_report.enforcement_status).toBe("EFFECTIVE_2027_05_13_PREP_MODE");
    expect(decEnv.result.cert_in_annexure_i_categories_count).toBe(20);
    expect(decEnv.result.cert_in_max_penalty_inr_crore).toBe(1);
    expect(decEnv.result.parallel_filing_required).toBe(true);
    expect(decEnv.result.sectoral_and_sla_deadlines).toHaveLength(4);
    expect(decEnv.result.earliest_binding_deadline?.authority).toBe("CLIENT_SLA");
    expect(decEnv.result.earliest_binding_deadline?.window_hours).toBe(4);

    const postMayEnv = computeBreachDeadlines({
      incident_discovered_iso_utc: "2027-06-01T08:00:00Z",
      involves_personal_data: true,
      cert_in_reportable_category: false,
      affected_principals_in_india: true,
    });
    expect(postMayEnv.result.dpbi_detailed_report.enforcement_status).toBe("ACTIVE_TODAY");
    expect(postMayEnv.result.parallel_filing_required).toBe(false);
  });

  it("flags Rule 10(2) disability lawful guardian gaps & cites S.O. 5458(E)", () => {
    const env = validateConsentNotice({
      itemized_personal_data_categories: ["health_metric"],
      specific_purposes: ["patient_portal"],
      withdrawal_mechanism_as_easy_as_grant: true,
      grievance_redressal_contact_present: true,
      dpbi_complaint_right_disclosed: true,
      languages_provided: ["English", "Hindi"],
      targets_under_18: false,
      verifiable_parental_consent_flow: false,
      bundled_with_unrelated_terms: false,
      targets_person_with_disability: true,
      verifiable_lawful_guardian_consent_flow: false,
    });
    expect(env.result.compliant).toBe(false);
    expect(env.result.max_penalty_exposure_inr_crore).toBe(200);
    expect(env.result.violations.map((v) => v.code)).toContain("MISSING_LAWFUL_GUARDIAN_CONSENT");
    expect(env.gazette_citations.some((c) => c.gazette_ref.includes("S.O. 5458(E)"))).toBe(true);
  });

  it("enforces FEMA 23(R)/(2)/2026-RB INR 10 lakh deemed-filed EDF rule across entity types", () => {
    const resInd = validateExportEdfGst({
      supplier_country: "IN",
      customer_country_iso2: "US",
      service_type: "consulting",
      currency: "USD",
      amount_minor: 2000000,
      has_active_gst_lut_rfd11: true,
      invoice_date_iso_utc: "2026-12-03",
      exporter_entity_type: "resident_individual",
    });
    expect(resInd.result.edf_deemed_filed_status).toBe("DEEMED_FILED_RESIDENT_INDIVIDUAL");

    const under10L = validateExportEdfGst({
      supplier_country: "IN",
      customer_country_iso2: "US",
      service_type: "saas_subscription",
      currency: "USD",
      amount_minor: 1100000,
      has_active_gst_lut_rfd11: true,
      invoice_date_iso_utc: "2026-12-03",
      inr_equivalent_minor: 95_000_000,
    });
    expect(under10L.result.edf_deemed_filed_status).toBe("DEEMED_FILED_UNDER_10_LAKH");

    const over10L = validateExportEdfGst({
      supplier_country: "IN",
      customer_country_iso2: "US",
      service_type: "saas_subscription",
      currency: "USD",
      amount_minor: 1500000,
      has_active_gst_lut_rfd11: true,
      invoice_date_iso_utc: "2026-12-03",
      inr_equivalent_minor: 120_000_000,
    });
    expect(over10L.result.edf_deemed_filed_status).toBe("FORMAL_EDF_REQUIRED_30D_MONTH_END");
  });

  it("blocks 16-digit card numbers & invalid sectoral regulator enums at inputGuard", () => {
    const consentSchema = findToolDefinition("statute_validate_consent_notice")?.inputSchema;
    const breachSchema = findToolDefinition("statute_compute_breach_deadlines")?.inputSchema;
    expect(consentSchema && breachSchema).toBeTruthy();
    if (!consentSchema || !breachSchema) return;

    const cardFail = validateToolInputAgainstSchema(
      {
        itemized_personal_data_categories: ["4111-1111-1111-1111"],
        specific_purposes: ["billing"],
        withdrawal_mechanism_as_easy_as_grant: true,
        grievance_redressal_contact_present: true,
        dpbi_complaint_right_disclosed: true,
        languages_provided: ["English"],
        targets_under_18: false,
        verifiable_parental_consent_flow: false,
        bundled_with_unrelated_terms: false,
      },
      consentSchema,
    );
    expect(cardFail.ok).toBe(false);
    if (!cardFail.ok) expect(cardFail.error_code).toBe("PII_DETECTED");

    const enumFail = validateToolInputAgainstSchema(
      {
        incident_discovered_iso_utc: "2026-12-03T08:00:00Z",
        involves_personal_data: true,
        cert_in_reportable_category: true,
        affected_principals_in_india: true,
        sectoral_regulators: ["INVALID_REG"],
      },
      breachSchema,
    );
    expect(enumFail.ok).toBe(false);
    if (!enumFail.ok) expect(enumFail.fault_code).toBe("ARG-01");
  });

  it("eliminates vashishta brand leak and serves /faq (44Q + METR), /trust, policies & CSP headers", async () => {
    const db = createMockD1Database();
    const handler = createWorkerHandler();
    const env = { STATUTE_DB: db };

    for (const slug of ["/", "/faq", "/trust", "/terms", "/privacy", "/refund", "/contact"]) {
      const res = await handler.fetch(new Request(`https://statute.srigenmedia.com${slug}`), env);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
      const html = await res.text();
      expect(html.toLowerCase()).not.toContain("vashishta");
      if (slug === "/faq") {
        expect(html).toContain("METR Q4 2026");
        expect(html).toContain("S.O. 5458(E)");
        expect(html).toContain("CIAD-2026-0062");
        expect(html).toContain("CRAFTY FALCON");
        expect(html).toContain("INR 1 Crore");
      }
      if (slug === "/trust") {
        expect(html).toContain("APAC");
        expect(html).toContain("SOC 2 Type II");
      }
    }

    const healthRes = await handler.fetch(new Request("https://statute.srigenmedia.com/health"), env);
    expect(healthRes.headers.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'");
  });
});
