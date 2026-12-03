import { validateConsentNotice } from "../../../src/domain/consentNotice.js";
import { evaluateDpdpObligations } from "../../../src/domain/dpdpObligations.js";
import { validateExportEdfGst } from "../../../src/domain/exportEdfGst.js";
import {
  ADVISORY_DISCLAIMER,
  type CanonicalValue,
  type DpdpDataVolumeTier,
  type DpdpEntityRole,
  type DpdpProcessingScope,
  RULEPACK_VERSION,
} from "../../../src/domain/types.js";
import { type PlainObject, validateToolInputAgainstSchema } from "../../../src/mcp/inputGuard.js";
import { type ToolInputSchema } from "../../../src/mcp/toolCatalog.js";
import { STATUTE_SKU_CATALOG } from "../billing/skuCatalog.js";

const MAX_BODY_BYTES = 8192;
const MAX_REQ_PER_WINDOW = 5;
const WINDOW_MS = 60_000;
const MAX_BUCKETS = 2048;
const ROOT_KEYS = new Set([
  "entity_role", "processing_scope", "processes_children_data",
  "processes_person_with_disability", "data_volume_tier", "consent_notice_flags",
  "breach_readiness_flags", "export_lut_check",
]);

const ipBuckets = new Map<string, number[]>();

export function resetDiagnosticRateLimitForTest(): void {
  ipBuckets.clear();
}

function checkRateLimit(request: Request, nowMs: number): boolean {
  const ip = request.headers.get("cf-connecting-ip")?.trim() || "anonymous";
  const active = (ipBuckets.get(ip) ?? []).filter((ts) => nowMs - ts < WINDOW_MS);
  if (active.length >= MAX_REQ_PER_WINDOW) {
    ipBuckets.set(ip, active);
    return false;
  }
  if (!ipBuckets.has(ip) && ipBuckets.size >= MAX_BUCKETS) {
    const oldest = ipBuckets.keys().next().value;
    if (oldest !== undefined) ipBuckets.delete(oldest);
  }
  active.push(nowMs);
  ipBuckets.set(ip, active);
  return true;
}

const ROOT_SCALAR_SCHEMA: ToolInputSchema = {
  type: "object", additionalProperties: false,
  required: ["entity_role", "processing_scope", "processes_children_data", "processes_person_with_disability", "data_volume_tier"],
  properties: {
    entity_role: { type: "string", description: "DPDP entity role", enum: ["data_fiduciary", "significant_data_fiduciary", "consent_manager", "data_processor"] },
    processing_scope: { type: "string", description: "Territorial scope", enum: ["india_domestic", "foreign_extraterritorial"] },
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

const EXPORT_LUT_SCHEMA: ToolInputSchema = {
  type: "object", additionalProperties: false,
  required: ["include_export", "has_active_gst_lut_rfd11"],
  properties: {
    include_export: { type: "boolean", description: "Include illustrative US SaaS export LUT risk check" },
    has_active_gst_lut_rfd11: { type: "boolean", description: "Active Form GST RFD-11 LUT" },
  },
};

type Severity = "CRITICAL" | "HIGH" | "MEDIUM";
type RedactedGap = { readonly code: string; readonly severity: Severity; readonly headline: string };
const SEV_RANK: Readonly<Record<Severity, number>> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };

function jsonErr(status: number, error_code: string, message: string, fault_code?: string, retryAfter?: string): Response {
  const headers: Record<string, string> = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (retryAfter) headers["retry-after"] = retryAfter;
  return new Response(JSON.stringify({ ok: false, error_code, ...(fault_code ? { fault_code } : {}), message, zero_pii_verified: status === 429 }), { status, headers });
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
  if (obj["export_lut_check"] !== undefined) {
    const expChk = validateToolInputAgainstSchema(obj["export_lut_check"], EXPORT_LUT_SCHEMA);
    if (!expChk.ok) return { ok: false, response: jsonErr(400, expChk.error_code, expChk.message, expChk.fault_code) };
  }
  return { ok: true, body: obj };
}

export async function handleDiagnosticReadiness(request: Request, nowIsoUtc: string = new Date().toISOString()): Promise<Response> {
  const parsedNow = Date.parse(nowIsoUtc);
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();
  if (!checkRateLimit(request, nowMs)) {
    return jsonErr(429, "RATE_LIMITED", "Diagnostic preview limit reached (5 requests/min). Book a 15-min call or subscribe for metered API access.", undefined, "60");
  }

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
  const ex = b["export_lut_check"] as PlainObject | undefined;
  const includeExport = Boolean(ex && ex["include_export"] === true);
  const serverDateIso = nowIsoUtc.slice(0, 10);

  try {
    const dpdp = evaluateDpdpObligations({
      entity_role: b["entity_role"] as DpdpEntityRole, processing_scope: b["processing_scope"] as DpdpProcessingScope,
      as_of_iso_utc: nowIsoUtc, processes_children_data: b["processes_children_data"] as boolean,
      processes_person_with_disability: b["processes_person_with_disability"] as boolean, data_volume_tier: b["data_volume_tier"] as DpdpDataVolumeTier,
    });
    const consent = validateConsentNotice({
      itemized_personal_data_categories: ["account_identifiers"], specific_purposes: ["statutory_service_delivery"],
      withdrawal_mechanism_as_easy_as_grant: cf["withdrawal_parity"] as boolean, grievance_redressal_contact_present: cf["grievance_contact_present"] as boolean,
      dpbi_complaint_right_disclosed: cf["dpbi_complaint_disclosed"] as boolean, languages_provided: cf["languages_provided"] as readonly string[],
      targets_under_18: (b["processes_children_data"] as boolean) || (b["processes_person_with_disability"] as boolean),
      verifiable_parental_consent_flow: cf["rule10_verifiable_parental_consent"] as boolean, bundled_with_unrelated_terms: !(cf["standalone_notice"] as boolean),
    });
    const exportRes = includeExport ? validateExportEdfGst({
      supplier_country: "IN", customer_country_iso2: "US", service_type: "saas_subscription",
      currency: "USD", amount_minor: 17900, has_active_gst_lut_rfd11: Boolean(ex?.["has_active_gst_lut_rfd11"]),
      invoice_date_iso_utc: serverDateIso,
    }) : null;

    const gaps: RedactedGap[] = consent.result.violations.map((v) => ({
      code: v.code, severity: v.severity, headline: "Consent notice statutory compliance gap",
    }));
    let score = consent.result.score_0_100;
    let maxPenalty = consent.result.max_penalty_exposure_inr_crore;
    if (!(bf["has_6h_cert_in_playbook"] as boolean)) {
      score -= 15;
      gaps.push({ code: "CERT_IN_6H_MISSING", severity: "HIGH", headline: "6-hour cyber incident escalation gap" });
    }
    if (!(bf["has_72h_dpbi_rule7_playbook"] as boolean)) {
      score -= 20; maxPenalty = Math.max(maxPenalty, 200);
      gaps.push({ code: "DPBI_RULE7_72H_MISSING", severity: "CRITICAL", headline: "72-hour breach reporting workflow gap" });
    }
    if (!(bf["has_365d_rule6_8_log_retention"] as boolean)) {
      score -= 20; maxPenalty = Math.max(maxPenalty, 250);
      gaps.push({ code: "LOG_RETENTION_365D_MISSING", severity: "CRITICAL", headline: "Mandatory log & consent retention gap" });
    }
    const exportRiskFlagged = Boolean(exportRes && exportRes.result.gst_treatment === "IGST_WITH_REFUND_CLAIM_REQUIRED");
    if (exportRiskFlagged) {
      score -= 5;
      gaps.push({ code: "EXPORT_LUT_RFD11_MISSING", severity: "MEDIUM", headline: "Cross-border export GST/LUT filing risk" });
    }

    const sortedGaps = [...gaps].sort((a, bGap) => SEV_RANK[a.severity] - SEV_RANK[bGap.severity]);
    const topGap = sortedGaps[0] ?? null;
    const finalScore = Math.max(0, Math.min(100, score));
    const riskTier = sortedGaps.some((g) => g.severity === "CRITICAL") || finalScore < 40 ? "CRITICAL" : finalScore < 65 ? "HIGH" : finalScore < 85 ? "MODERATE" : "READY";
    const finalPenalty: 250 | 200 | 150 | 50 = maxPenalty >= 250 ? 250 : maxPenalty >= 200 ? 200 : b["entity_role"] === "significant_data_fiduciary" ? 150 : 50;
    const sku = riskTier === "CRITICAL" || riskTier === "HIGH" ? STATUTE_SKU_CATALOG.pilot_30d : STATUTE_SKU_CATALOG.fiduciary_core;

    const payload: Record<string, CanonicalValue> = {
      preview_locked: true, audit_proof_locked: true,
      readiness_score_0_100: finalScore, risk_tier: riskTier,
      days_until_may_2027_enforcement: dpdp.result.days_until_full_enforcement,
      max_statutory_penalty_inr_crore: finalPenalty,
      gap_summary: {
        total: sortedGaps.length,
        critical: sortedGaps.filter((g) => g.severity === "CRITICAL").length,
        high: sortedGaps.filter((g) => g.severity === "HIGH").length,
        medium: sortedGaps.filter((g) => g.severity === "MEDIUM").length,
      },
      sample_gap: topGap ? { code: topGap.code, severity: topGap.severity, headline: topGap.headline, details_locked: true } : null,
      locked_gaps_count: Math.max(0, sortedGaps.length - (topGap ? 1 : 0)),
      breach_clock_preview: {
        cert_in_window_hours: 6, dpbi_window_hours: 72,
        gap_flagged: !(bf["has_6h_cert_in_playbook"] as boolean) || !(bf["has_72h_dpbi_rule7_playbook"] as boolean),
        details_locked: true,
      },
      export_check_preview: includeExport ? { export_risk_flagged: exportRiskFlagged, details_locked: true } : null,
      locked_paid_features: ["full_gazette_citations", "remediation_playbook", "export_edf_gst_codes", "sha256_audit_receipt", "mcp_oauth_api"],
      recommended_cta: { tier_id: sku.tier_id, display_name: sku.display_name, inr_total_minor: sku.inr.total_minor, usd_total_minor: sku.usd.total_minor, checkout_url: "/", pilot_email: "srikant@srigenmedia.com" },
      rulepack_version: RULEPACK_VERSION, advisory_disclaimer: ADVISORY_DISCLAIMER, zero_pii_verified: true,
    };
    return new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  } catch (err) {
    return jsonErr(400, "INVALID_ARGUMENTS", err instanceof Error ? err.message : "Invalid diagnostic input.", "ARG-01");
  }
}
