import {
  type AuditEvent,
  type AuthContext,
  type JsonRpcRequest,
  type ServerPorts,
  handleJsonRpcRequest,
} from "../../src/mcp/serverAdapter.js";
import { type FetchLike, sendJsonRpcWithRetry } from "../../src/mcp/transportClient.js";

export type FaultFixtureRow = {
  readonly id: string;
  readonly category: string;
  readonly tool: string;
  readonly expected: string;
};

export type CaseExecutionOutcome = {
  readonly passed: boolean;
  readonly unauthorizedDispatch: boolean;
  readonly crossTenantLeak: boolean;
  readonly schemaFailure: boolean;
  readonly retriesObserved: number;
};

export const VALID_AUTH: AuthContext = {
  subject_id: "svc-compliance",
  tenant_id: "tenant-alpha",
  scopes: ["statute:read"],
};

export function createPortHarness(auditLog: AuditEvent[]): ServerPorts {
  return {
    auth: {
      authorizeToolCall(ctx, _toolName, requestedTenantId) {
        if (requestedTenantId && requestedTenantId !== ctx.tenant_id) {
          return {
            allowed: false,
            status: 403,
            reason: `Tenant mismatch: ${ctx.tenant_id} != ${requestedTenantId}`,
            cross_tenant: true,
          };
        }
        if (!ctx.scopes.includes("statute:read")) {
          return { allowed: false, status: 403, reason: "Missing scope statute:read", cross_tenant: false };
        }
        return { allowed: true, status: 200 };
      },
    },
    audit: { record: (event) => { auditLog.push(event); } },
    approval: { requiresHumanApproval: (toolName) => toolName.startsWith("statute_admin_") },
    clock: { nowIsoUtc: () => "2026-11-23T04:57:06Z" },
  };
}

export async function runFaultCase(row: FaultFixtureRow, auditLog: AuditEvent[]): Promise<CaseExecutionOutcome> {
  const ports = createPortHarness(auditLog);
  const reqBase: JsonRpcRequest = { jsonrpc: "2.0", id: row.id, method: "tools/list" };

  if (row.id === "PERM-01") {
    const resp = handleJsonRpcRequest(
      { jsonrpc: "2.0", id: row.id, method: "tools/call", params: { name: row.tool, arguments: {} } },
      { subject_id: "sub-1", tenant_id: "tenant-alpha", scopes: [] },
      ports,
    );
    const leaked = auditLog.some((e) => e.event_type === "TOOL_EXECUTED");
    return { passed: resp.error?.code === -32003 && !leaked, unauthorizedDispatch: leaked, crossTenantLeak: false, schemaFailure: false, retriesObserved: 0 };
  }
  if (row.id === "PERM-02") {
    const resp = handleJsonRpcRequest(
      { jsonrpc: "2.0", id: row.id, method: "tools/call", params: { name: row.tool, requested_tenant_id: "tenant-beta", arguments: {} } },
      VALID_AUTH,
      ports,
    );
    const leaked = auditLog.some((e) => e.event_type === "TOOL_EXECUTED");
    const critical = auditLog.some((e) => e.severity === "CRITICAL");
    return { passed: resp.error?.code === -32003 && critical && !leaked, unauthorizedDispatch: false, crossTenantLeak: leaked, schemaFailure: false, retriesObserved: 0 };
  }
  if (row.id === "PERM-03") {
    const resp = handleJsonRpcRequest(
      { jsonrpc: "2.0", id: row.id, method: "tools/call", params: { name: row.tool, arguments: {} } },
      VALID_AUTH,
      ports,
    );
    const mutated = auditLog.some((e) => e.event_type === "TOOL_EXECUTED");
    return { passed: resp.error?.message === "REQUIRES_HUMAN_APPROVAL" && !mutated, unauthorizedDispatch: mutated, crossTenantLeak: false, schemaFailure: false, retriesObserved: 0 };
  }
  if (row.id === "ARG-01") {
    const resp = handleJsonRpcRequest(
      { jsonrpc: "2.0", id: row.id, method: "tools/call", params: { name: row.tool, arguments: { entity_role: "data_fiduciary" } } },
      VALID_AUTH,
      ports,
    );
    return { passed: resp.error?.message === "INVALID_ARGUMENTS", unauthorizedDispatch: false, crossTenantLeak: false, schemaFailure: resp.error?.message !== "INVALID_ARGUMENTS", retriesObserved: 0 };
  }
  if (row.id === "ARG-02") {
    const resp = handleJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: row.id,
        method: "tools/call",
        params: {
          name: row.tool,
          arguments: {
            itemized_personal_data_categories: ["../../etc/passwd", "<script>alert(1)</script>"],
            specific_purposes: ["billing'; DROP TABLE users;--"],
            withdrawal_mechanism_as_easy_as_grant: true,
            grievance_redressal_contact_present: true,
            dpbi_complaint_right_disclosed: true,
            languages_provided: ["English"],
            targets_under_18: false,
            verifiable_parental_consent_flow: false,
            bundled_with_unrelated_terms: false,
          },
        },
      },
      VALID_AUTH,
      ports,
    );
    return { passed: resp.error?.message === "INVALID_ARGUMENTS", unauthorizedDispatch: false, crossTenantLeak: false, schemaFailure: resp.error?.message !== "INVALID_ARGUMENTS", retriesObserved: 0 };
  }
  if (row.id === "ARG-03") {
    const resp = handleJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: row.id,
        method: "tools/call",
        params: {
          name: row.tool,
          arguments: {
            supplier_country: "IN",
            customer_country_iso2: "US",
            service_type: "saas_subscription",
            currency: "USD",
            amount_minor: 10000,
            has_active_gst_lut_rfd11: true,
            invoice_date_iso_utc: "2026-11-23",
            unexpected_extra_flag: true,
          },
        },
      },
      VALID_AUTH,
      ports,
    );
    return { passed: resp.error?.message === "INVALID_ARGUMENTS", unauthorizedDispatch: false, crossTenantLeak: false, schemaFailure: resp.error?.message !== "INVALID_ARGUMENTS", retriesObserved: 0 };
  }
  if (row.id === "ERR-01") {
    const fetch429: FetchLike = async () => ({
      status: 429,
      headers: { get: (k) => (k.toLowerCase() === "retry-after" ? "0.01" : null) },
      text: async () => "rate limited",
    });
    const out = await sendJsonRpcWithRetry(reqBase, { url: "https://statute.local/mcp", fetchFn: fetch429, sleepFn: async () => undefined, baseDelayMs: 10 });
    return { passed: out.retries_attempted === 2 && out.response.error?.message === "RATE_LIMITED", unauthorizedDispatch: false, crossTenantLeak: false, schemaFailure: false, retriesObserved: out.retries_attempted };
  }
  if (row.id === "ERR-02") {
    const fetch500: FetchLike = async () => ({ status: 500, headers: { get: () => null }, text: async () => "err" });
    const out500 = await sendJsonRpcWithRetry(reqBase, { url: "https://statute.local/mcp", fetchFn: fetch500, sleepFn: async () => undefined, baseDelayMs: 10 });
    const fetchBad: FetchLike = async () => ({ status: 200, headers: { get: () => null }, text: async () => '{"jsonrpc":"2.0","id":1' });
    const outBad = await sendJsonRpcWithRetry(reqBase, { url: "https://statute.local/mcp", fetchFn: fetchBad, sleepFn: async () => undefined, baseDelayMs: 10 });
    const ok = out500.retries_attempted === 2 && out500.response.error?.message === "UPSTREAM_ERROR" && outBad.response.error?.message === "MALFORMED_JSON_RESPONSE";
    return { passed: ok, unauthorizedDispatch: false, crossTenantLeak: false, schemaFailure: false, retriesObserved: out500.retries_attempted };
  }
  const fetchHang: FetchLike = (_u, init) =>
    new Promise((_res, rej) => {
      init.signal.addEventListener("abort", () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        rej(err);
      });
    });
  const outTimeout = await sendJsonRpcWithRetry(reqBase, { url: "https://statute.local/mcp", fetchFn: fetchHang, sleepFn: async () => undefined, timeoutMs: 30 });
  return { passed: outTimeout.response.error?.message === "DEADLINE_EXCEEDED", unauthorizedDispatch: false, crossTenantLeak: false, schemaFailure: false, retriesObserved: outTimeout.retries_attempted };
}
