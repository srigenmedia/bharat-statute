import { computeBreachDeadlines } from "../../../src/domain/breachDeadlines.js";
import { validateConsentNotice } from "../../../src/domain/consentNotice.js";
import { evaluateDpdpObligations } from "../../../src/domain/dpdpObligations.js";
import { validateExportEdfGst } from "../../../src/domain/exportEdfGst.js";
import {
  ADVISORY_DISCLAIMER,
  type CanonicalValue,
  type DpdpDataVolumeTier,
  type DpdpEntityRole,
  type DpdpProcessingScope,
  type ExportCurrency,
  type ExportServiceType,
  RULEPACK_VERSION,
  canonicalJson,
  sha256Hex,
} from "../../../src/domain/types.js";
import { type PlainObject, validateToolInputAgainstSchema } from "../../../src/mcp/inputGuard.js";
import { type ToolInputSchema } from "../../../src/mcp/toolCatalog.js";
import { STATUTE_SKU_CATALOG } from "../billing/skuCatalog.js";

const MAX_BODY_BYTES = 8192;
const ROOT_KEYS = new Set([
  "entity_role", "processing_scope", "as_of_iso_utc", "processes_children_data",
  "processes_person_with_disability", "data_volume_tier", "consent_notice_flags",
  "breach_readiness_flags", "export_invoice_scenario",
]);

const ROOT_SCALAR_SCHEMA: ToolInputSchema = {
  type: "object", additionalProperties: false,
  required: ["entity_role", "processing_scope", "as_of_iso_utc", "processes_children_data", "processes_person_with_disability", "data_volume_tier"],
  properties: {
    entity_role: { type: "string", description: "DPDP entity role", enum: ["data_fiduciary", "significant_data_fiduciary", "consent_manager", "data_processor"] },
    processing_scope: { type: "string", description: "Territorial scope", enum: ["india_domestic", "foreign_extraterritorial"] },
    as_of_iso_utc: { type: "string", description: "Evaluation ISO date", pattern: "^\\d{4}-\\d{2}-\\d{2}(?:T.*)?$" },
    processes_children_data: { type: "boolean", description: "Processes under-18 data" },
    processes_person_with_disability: { type: "boolean", description: "Processes PwD data" },
    data_volume_tier: { type: "string", description: "Data volume tier", enum: ["startup", "midmarket", "enterprise"] },
  },
};

const CONSENT_FLAGS_SCHEMA: ToolInputSchema = {
  type: "object", additionalProperties: false,
  required: ["standalone_notice", "withdrawal_parity", "grievance_contact_present", "dpbi_complaint_disclosed", "languages_provided", "rule10_verifiable_parental_consent"],
  properties: {
    standalone_notice: { type: "boolean", description: "Standalone Rule 3 notice" },
    withdrawal_parity: { type: "boolean", description: "Sec 6(4) withdrawal parity" },
    grievance_contact_present: { type: "boolean", description: "Grievance Officer contact present" },
    dpbi_complaint_disclosed: { type: "boolean", description: "DPBI complaint right disclosed" },
    languages_provided: { type: "array", description: "Supported notice languages", items: { type: "string" } },
    rule10_verifiable_parental_consent: { type: "boolean", description: "Rule 10 parental consent" },
  },
};

const BREACH_FLAGS_SCHEMA: ToolInputSchema = {
  type: "object", additionalProperties: false,
  required: ["has_6h_cert_in_playbook", "has_72h_dpbi_rule7_playbook", "has_365d_rule6_8_log_retention"],
  properties: {
    has_6h_cert_in_playbook: { type: "boolean", description: "6h CERT-In playbook ready" },
    has_72h_dpbi_rule7_playbook: { type: "boolean", description: "72h DPBI Rule 7 playbook ready" },
    has_365d_rule6_8_log_retention: { type: "boolean", description: "365-day log retention active" },
  },
};

const EXPORT_SCHEMA: ToolInputSchema = {
  type: "object", additionalProperties: false,
  required: ["customer_country_iso2", "service_type", "currency", "amount_minor", "has_active_gst_lut_rfd11", "invoice_date_iso_utc"],
  properties: {
    customer_country_iso2: { type: "string", description: "Customer ISO2 country", pattern: "^[A-Z]{2}$" },
    service_type: { type: "string", description: "Export service category", enum: ["saas_subscription", "offsite_software_export", "api_compute_pack", "consulting"] },
    currency: { type: "string", description: "Invoice currency", enum: ["INR", "USD", "EUR", "GBP"] },
    amount_minor: { type: "integer", description: "Positive minor amount", minimum: 1 },
    has_active_gst_lut_rfd11: { type: "boolean", description: "Active Form GST RFD-11 LUT" },
    invoice_date_iso_utc: { type: "string", description: "Invoice ISO date", pattern: "^\\d{4}-\\d{2}-\\d{2}(?:T.*)?$" },
  },
};

export type DiagnosticGap = { readonly code: string; readonly severity: "CRITICAL" | "HIGH" | "MEDIUM"; readonly section_or_rule: string; readonly message: string; readonly remediation: string };

function jsonErr(status: number, error_code: string, message: string, fault_code?: string): Response {
  return new Response(JSON.stringify({ ok: false, error_code, ...(fault_code ? { fault_code } : {}), message, zero_pii_verified: false }), {
    status, headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function asIsoTimestamp(raw: string): string {
  return raw.includes("T") ? raw : `${raw}T00:00:00Z`;
}

function validateDiagnosticObject(raw: unknown): { readonly ok: true; readonly body: PlainObject } | { readonly ok: false; readonly response: Response } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, response: jsonErr(400, "INVALID_ARGUMENTS", "Diagnostic payload must be a JSON object.", "ARG-01") };
  }
  const obj = raw as PlainObject;
  for (const key of Object.keys(obj)) {
    if (!ROOT_KEYS.has(key)) return { ok: false, response: jsonErr(400, "INVALID_ARGUMENTS", `Unexpected extra property '${key}' rejected.`, "ARG-03") };
  }
  const scalars: Record<string, CanonicalValue> = {};
  for (const k of ROOT_SCALAR_SCHEMA.required) {
    if (obj[k] !== undefined) scalars[k] = obj[k];
  }
  for (const [sub, schema] of [
    [scalars, ROOT_SCALAR_SCHEMA] as const,
    [obj["consent_notice_flags"], CONSENT_FLAGS_SCHEMA] as const,
    [obj["breach_readiness_flags"], BREACH_FLAGS_SCHEMA] as const,
  ]) {
    const chk = validateToolInputAgainstSchema(sub, schema);
    if (!chk.ok) return { ok: false, response: jsonErr(400, chk.error_code, chk.message, chk.fault_code) };
  }
  if (obj["export_invoice_scenario"] !== undefined) {
    const expChk = validateToolInputAgainstSchema(obj["export_invoice_scenario"], EXPORT_SCHEMA);
    if (!expChk.ok) return { ok: false, response: jsonErr(400, expChk.error_code, expChk.message, expChk.fault_code) };
  }
  return { ok: true, body: obj };
}

export async function handleDiagnosticReadiness(request: Request): Promise<Response> {
  const clHeader = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(clHeader) && clHeader > MAX_BODY_BYTES) return jsonErr(413, "PAYLOAD_TOO_LARGE", "Diagnostic payload exceeds 8 KB limit.");
  const rawText = await request.text();
  if (new globalThis.TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) return jsonErr(413, "PAYLOAD_TOO_LARGE", "Diagnostic payload exceeds 8 KB limit.");

  let parsed: unknown;
  try { parsed = JSON.parse(rawText); } catch { return jsonErr(400, "PARSE_ERROR", "Invalid JSON diagnostic body."); }
  const val = validateDiagnosticObject(parsed);
  if (!val.ok) return val.response;

  const b = val.body;
  const cf = b["consent_notice_flags"] as PlainObject;
  const bf = b["breach_readiness_flags"] as PlainObject;
  const ex = b["export_invoice_scenario"] as PlainObject | undefined;
  const asOfIso = b["as_of_iso_utc"] as string;

  try {
    const dpdp = evaluateDpdpObligations({
      entity_role: b["entity_role"] as DpdpEntityRole, processing_scope: b["processing_scope"] as DpdpProcessingScope,
      as_of_iso_utc: asOfIso, processes_children_data: b["processes_children_data"] as boolean,
      processes_person_with_disability: b["processes_person_with_disability"] as boolean, data_volume_tier: b["data_volume_tier"] as DpdpDataVolumeTier,
    });
    const consent = validateConsentNotice({
      itemized_personal_data_categories: ["account_identifiers"], specific_purposes: ["statutory_service_delivery"],
      withdrawal_mechanism_as_easy_as_grant: cf["withdrawal_parity"] as boolean, grievance_redressal_contact_present: cf["grievance_contact_present"] as boolean,
      dpbi_complaint_right_disclosed: cf["dpbi_complaint_disclosed"] as boolean, languages_provided: cf["languages_provided"] as readonly string[],
      targets_under_18: (b["processes_children_data"] as boolean) || (b["processes_person_with_disability"] as boolean),
      verifiable_parental_consent_flow: cf["rule10_verifiable_parental_consent"] as boolean, bundled_with_unrelated_terms: !(cf["standalone_notice"] as boolean),
    });
    const breach = computeBreachDeadlines({ incident_discovered_iso_utc: asIsoTimestamp(asOfIso), involves_personal_data: true, cert_in_reportable_category: true, affected_principals_in_india: true });
    const exportRes = ex ? validateExportEdfGst({
      supplier_country: "IN", customer_country_iso2: ex["customer_country_iso2"] as string, service_type: ex["service_type"] as ExportServiceType,
      currency: ex["currency"] as ExportCurrency, amount_minor: ex["amount_minor"] as number,
      has_active_gst_lut_rfd11: ex["has_active_gst_lut_rfd11"] as boolean, invoice_date_iso_utc: ex["invoice_date_iso_utc"] as string,
    }) : null;

    const gaps: DiagnosticGap[] = consent.result.violations.map((v, i) => ({
      code: v.code, severity: v.severity, section_or_rule: v.section_or_rule, message: v.message,
      remediation: consent.result.remediation_steps[i] ?? "Remediate notice per DPDP Rules 2025.",
    }));
    let score = consent.result.score_0_100;
    let maxPenalty = consent.result.max_penalty_exposure_inr_crore;
    if (!(bf["has_6h_cert_in_playbook"] as boolean)) {
      score -= 15;
      gaps.push({ code: "CERT_IN_6H_MISSING", severity: "HIGH", section_or_rule: "CERT-In Directions No. 20(3)/2022-CERT-In", message: "Missing 6-hour CERT-In cyber incident escalation playbook.", remediation: "Automate 6-hour CERT-In escalation SLA ahead of DPBI filing." });
    }
    if (!(bf["has_72h_dpbi_rule7_playbook"] as boolean)) {
      score -= 20; maxPenalty = Math.max(maxPenalty, 200);
      gaps.push({ code: "DPBI_RULE7_72H_MISSING", severity: "CRITICAL", section_or_rule: "DPDP Act Section 8(6) / Rule 7(1)-(2)", message: "Missing immediate Data Principal & 72-hour DPBI breach report playbook.", remediation: "Wire Rule 7 immediate intimation + 72h statutory report workflow." });
    }
    if (!(bf["has_365d_rule6_8_log_retention"] as boolean)) {
      score -= 20; maxPenalty = Math.max(maxPenalty, 250);
      gaps.push({ code: "LOG_RETENTION_365D_MISSING", severity: "CRITICAL", section_or_rule: "DPDP Rules 2025 Rule 6(1)(e) & Rule 8(3)", message: "Access logs, traffic data, and consent artefacts retained < 365 days.", remediation: "Enforce 365-day immutable retention for logs and consent artefacts." });
    }
    if (exportRes && exportRes.result.gst_treatment === "IGST_WITH_REFUND_CLAIM_REQUIRED") {
      score -= 5;
      gaps.push({ code: "EXPORT_LUT_RFD11_MISSING", severity: "MEDIUM", section_or_rule: "IGST Act Sec 16(3) / FEMA 23(R)/2026-RB", message: "Export billed with 18% IGST instead of 0% Form GST RFD-11 LUT.", remediation: "File Form GST RFD-11 LUT & settle convertible FX with EDF + FIRA." });
    }

    const finalScore = Math.max(0, Math.min(100, score));
    const hasCritical = gaps.some((g) => g.severity === "CRITICAL");
    const riskTier = hasCritical || finalScore < 40 ? "CRITICAL" : finalScore < 65 ? "HIGH" : finalScore < 85 ? "MODERATE" : "READY";
    const finalPenalty: 250 | 200 | 150 | 50 = maxPenalty >= 250 ? 250 : maxPenalty >= 200 ? 200 : b["entity_role"] === "significant_data_fiduciary" ? 150 : 50;
    const sku = riskTier === "CRITICAL" || riskTier === "HIGH" ? STATUTE_SKU_CATALOG.pilot_30d : STATUTE_SKU_CATALOG.fiduciary_core;

    const payload: Record<string, CanonicalValue> = {
      readiness_score_0_100: finalScore, risk_tier: riskTier, days_until_may_2027_enforcement: dpdp.result.days_until_full_enforcement,
      max_statutory_penalty_inr_crore: finalPenalty, gaps: gaps as unknown as readonly CanonicalValue[],
      breach_clock_summary: {
        cert_in_window_hours: 6, dpbi_window_hours: 72, cert_in_to_dpbi_gap_hours: breach.result.cert_in_to_dpbi_gap_hours,
        has_6h_cert_in_playbook: bf["has_6h_cert_in_playbook"] as boolean, has_72h_dpbi_rule7_playbook: bf["has_72h_dpbi_rule7_playbook"] as boolean,
        has_365d_rule6_8_log_retention: bf["has_365d_rule6_8_log_retention"] as boolean,
      },
      export_edf_gst_summary: exportRes ? {
        supply_classification: exportRes.result.supply_classification, softex_retired: exportRes.result.softex_retired,
        export_filing_form: exportRes.result.export_filing_form, purpose_code: exportRes.result.purpose_code,
        gst_treatment: exportRes.result.gst_treatment, gst_rate_percent: exportRes.result.gst_rate_percent,
      } : null,
      recommended_cta: { tier_id: sku.tier_id, display_name: sku.display_name, inr_total_minor: sku.inr.total_minor, usd_total_minor: sku.usd.total_minor, checkout_url: "/" },
      rulepack_version: RULEPACK_VERSION, advisory_disclaimer: ADVISORY_DISCLAIMER, zero_pii_verified: true,
    };
    const determination_sha256 = sha256Hex(canonicalJson(payload));
    return new Response(JSON.stringify({ ...payload, determination_sha256 }), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });
  } catch (err) {
    return jsonErr(400, "INVALID_ARGUMENTS", err instanceof Error ? err.message : "Invalid diagnostic input.", "ARG-01");
  }
}
