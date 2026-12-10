import { GENESIS_RULEPACK_ANCHOR } from "../../src/domain/aiLifecycleCatalog.js";
import { type AiLifecycleComplianceInput, computeRulepackProvenanceHash, evaluateAiLifecycleCompliance } from "../../src/domain/aiLifecycleRules.js";
import { computeBreachDeadlines } from "../../src/domain/breachDeadlines.js";
import { validateConsentNotice } from "../../src/domain/consentNotice.js";
import { evaluateDpdpObligations } from "../../src/domain/dpdpObligations.js";
import { type DpdpPrelaunchInput, evaluateDpdpPrelaunch } from "../../src/domain/dpdpPrelaunchRules.js";
import { validateExportEdfGst } from "../../src/domain/exportEdfGst.js";
import {
  ADVISORY_DISCLAIMER,
  type BreachDeadlinesInput,
  type CanonicalValue,
  type ConsentNoticeInput,
  type DpdpObligationsInput,
  type ExportEdfGstInput,
  RULEPACK_VERSION,
  type StatuteEnvelope,
  canonicalJson,
} from "../../src/domain/types.js";
import { type GuardFailure } from "../../src/mcp/guardTypes.js";
import { validateToolInputAgainstSchema } from "../../src/mcp/inputGuard.js";
import { TOOL_CATALOG, type ToolInputSchema, findToolDefinition } from "../../src/mcp/toolCatalog.js";
import { buildProblemResponse, resolveRequestId, wrapWithDxHeaders } from "./apiDx.js";
import { type ApiKeyAuthEnv, primaryD1, verifyApiKeyOrSessionBearer } from "./apiKeysRoutes.js";
import { buildPaymentRequired402Response, type TokenVerifier } from "./auth/oauthGuard.js";
import { constantTimeEqual, createLedgerStore, type TenantEntitlement, sha256HexWeb } from "./billing/ledgerStore.js";

export type StatuteRestEnv = ApiKeyAuthEnv & { readonly OVERAGE_402_PORTAL_URL?: string };

type StatuteRouteSpec = {
  readonly toolName: string;
  readonly evaluate: (args: Record<string, unknown>) => StatuteEnvelope<CanonicalValue>;
};

const STR_LEAF_SCHEMA: ToolInputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["v"],
  properties: { v: { type: "string", description: "Leaf string check" } },
};

const STATUTE_ROUTES: Readonly<Record<string, StatuteRouteSpec>> = {
  "/api/v1/statute/dpdp": { toolName: "statute_evaluate_dpdp_obligations", evaluate: (a) => evaluateDpdpObligations(a as unknown as DpdpObligationsInput) },
  "/api/v1/statute/breach": { toolName: "statute_compute_breach_deadlines", evaluate: (a) => computeBreachDeadlines(a as unknown as BreachDeadlinesInput) },
  "/api/v1/statute/consent": { toolName: "statute_validate_consent_notice", evaluate: (a) => validateConsentNotice(a as unknown as ConsentNoticeInput) },
  "/api/v1/statute/edf": { toolName: "statute_validate_export_edf_gst", evaluate: (a) => validateExportEdfGst(a as unknown as ExportEdfGstInput) },
  "/api/v1/statute/ai-lifecycle": { toolName: "statute_evaluate_ai_lifecycle", evaluate: (a) => evaluateAiLifecycleCompliance(a as unknown as AiLifecycleComplianceInput) },
  "/api/v1/statute/prelaunch": { toolName: "statute_dpdp_prelaunch_check", evaluate: (a) => evaluateDpdpPrelaunch(a as unknown as DpdpPrelaunchInput) },
};

function scanPiiDeep(value: unknown): GuardFailure | null {
  if (typeof value === "string") {
    const res = validateToolInputAgainstSchema({ v: value }, STR_LEAF_SCHEMA);
    return res.ok ? null : res;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const err = scanPiiDeep(item);
      if (err) return err;
    }
    return null;
  }
  if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      const err = scanPiiDeep(k) ?? scanPiiDeep(v);
      if (err) return err;
    }
  }
  return null;
}

function buildRateLimitHeaders(ent: TenantEntitlement, nowIso: string): Record<string, string> {
  const remaining = Math.max(0, ent.monthly_call_limit - ent.calls_used);
  let resetSec = 2_592_000;
  if (ent.period_end_utc) {
    const diff = Math.floor((Date.parse(ent.period_end_utc) - Date.parse(nowIso)) / 1000);
    if (Number.isFinite(diff)) resetSec = Math.max(0, diff);
  }
  return {
    "ratelimit-limit": String(ent.monthly_call_limit),
    "ratelimit-remaining": String(remaining),
    "ratelimit-reset": String(resetSec),
    "ratelimit-policy": `${ent.monthly_call_limit};w=2592000`,
  };
}

function jsonOk(body: unknown, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8", ...(extraHeaders ?? {}) } });
}

export async function handleStatuteRestRoute(req: Request, env: StatuteRestEnv, nowIso: string, verifier: TokenVerifier): Promise<Response | null> {
  const path = new URL(req.url).pathname;
  const method = req.method.toUpperCase();
  const canonicalResourceUri = env.CANONICAL_RESOURCE_URI ?? "https://statute.srigenmedia.com/mcp";
  const overagePortalUrl = env.OVERAGE_402_PORTAL_URL ?? "https://statute.srigenmedia.com/#pricing";
  const origin = new URL(canonicalResourceUri).origin;
  const requestId = resolveRequestId(req);
  const problem = (status: number, error: string, title: string, detail: string, extra?: Record<string, unknown>) =>
    buildProblemResponse({ status, error, title, detail, instance: path, requestId, origin, extra });

  if (path === "/api/v1/rulepack" && method === "GET") {
    const sample = evaluateDpdpObligations({
      entity_role: "data_fiduciary", processing_scope: "india_domestic", as_of_iso_utc: nowIso,
      processes_children_data: false, processes_person_with_disability: false, data_volume_tier: "startup",
    });
    return jsonOk({
      rulepack_version: RULEPACK_VERSION,
      genesis_anchor: GENESIS_RULEPACK_ANCHOR,
      catalog_provenance_sha256: computeRulepackProvenanceHash(),
      advisory_disclaimer: ADVISORY_DISCLAIMER,
      verify_endpoint: `${origin}/api/v1/verify-receipt`,
      effective_milestones: sample.result.anchor_milestones,
      active_statutes: [
        "DPDP Act 2023 & DPDP Rules 2025 (G.S.R. 843(E) 13 Nov 2025, G.S.R. 846(E), G.S.R. 892(E) 11 Dec 2025, S.O. 5458(E) 05 Oct 2026)",
        "IT Intermediary Rules 2026 SGI & Deepfakes (G.S.R. 120(E) 10 Feb 2026; eff. 20 Feb 2026)",
        "CERT-In Directions 2022 & Jan Vishwas Act 2023 Sec 70B(7) (6h breach, 180d ICT logs, INR 1 Cr)",
        "IT Act Section 43A & 2011 SPDI Rules (interim active until 2027-05-13)",
        "FEMA 23(R)/(2)/2026-RB Unified Export Declaration Form (EDF) & GST Form RFD-11 LUT",
        "Regulation (EU) 2024/1689 Art. 50 & Regulation (EU) 2026/1744 Digital Omnibus (Foreign Crosswalk)",
      ],
      tools: TOOL_CATALOG.map((t) => ({ name: t.name, title: t.title })),
    });
  }

  if (path === "/api/v1/verify-receipt" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad");
      body = parsed as Record<string, unknown>;
    } catch {
      return problem(400, "INVALID_JSON", "Bad Request", "Request body must be a JSON object.");
    }
    if (body.payload === undefined || typeof body.determination_sha256 !== "string" || body.determination_sha256.trim().length === 0) {
      return problem(400, "INVALID_ARGUMENTS", "Bad Request", "Both 'payload' and non-empty 'determination_sha256' are required.");
    }
    const piiErr = scanPiiDeep(body.payload);
    if (piiErr) return problem(400, piiErr.error_code, "Bad Request", piiErr.message, { fault_code: piiErr.fault_code });
    const computed = await sha256HexWeb(canonicalJson(body.payload as CanonicalValue));
    const provided = body.determination_sha256.trim();
    return jsonOk({ verified: constantTimeEqual(computed, provided.toLowerCase()), computed_sha256: computed, provided_sha256: provided, rulepack_version: RULEPACK_VERSION });
  }

  const spec = STATUTE_ROUTES[path];
  if (!spec || method !== "POST") return null;

  const nowEpochSec = Math.floor(Date.parse(nowIso) / 1000);
  const authRes = await verifyApiKeyOrSessionBearer(req, env, { verifier, nowEpochSec, requestId });
  if (!authRes.ok) return authRes.response;
  if (!authRes.auth.scopes.includes("statute:read")) return problem(403, "FORBIDDEN", "Forbidden", "Missing statute:read scope.");

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return problem(400, "INVALID_JSON", "Bad Request", "Request body must be valid JSON.");
  }

  const primaryLedger = createLedgerStore(primaryD1(env.STATUTE_DB));
  const currentEnt = await primaryLedger.getEntitlement(authRes.auth.tenant_id);
  if (!currentEnt || currentEnt.status !== "active") {
    return wrapWithDxHeaders(buildPaymentRequired402Response(currentEnt, overagePortalUrl, canonicalResourceUri, "INACTIVE"), requestId);
  }
  if (currentEnt.calls_used >= currentEnt.monthly_call_limit) {
    return wrapWithDxHeaders(buildPaymentRequired402Response(currentEnt, overagePortalUrl, canonicalResourceUri, "QUOTA_EXHAUSTED"), requestId);
  }

  const piiErr = scanPiiDeep(rawBody);
  if (piiErr) return problem(400, piiErr.error_code, "Bad Request", piiErr.message, { fault_code: piiErr.fault_code });

  const toolDef = findToolDefinition(spec.toolName);
  if (!toolDef) return problem(500, "TOOL_NOT_FOUND", "Internal Error", "Statutory tool definition missing.");
  const guarded = validateToolInputAgainstSchema(rawBody as CanonicalValue, toolDef.inputSchema);
  if (!guarded.ok) return problem(400, guarded.error_code, "Bad Request", guarded.message, { fault_code: guarded.fault_code });

  const quota = await primaryLedger.consumeCallQuota(authRes.auth.tenant_id, nowIso);
  if (!quota.allowed) {
    return wrapWithDxHeaders(buildPaymentRequired402Response(quota.entitlement, overagePortalUrl, canonicalResourceUri, quota.reason), requestId);
  }

  try {
    return jsonOk(spec.evaluate(guarded.value), buildRateLimitHeaders(quota.entitlement, nowIso));
  } catch (err) {
    return problem(400, "INVALID_ARGUMENTS", "Bad Request", err instanceof Error ? err.message : "Statutory evaluation failed.");
  }
}
