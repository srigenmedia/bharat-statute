import { listUiResources, readUiResource } from "../../edge/src/mcp/uiResources.js";
import { type AiLifecycleComplianceInput, evaluateAiLifecycleCompliance } from "../domain/aiLifecycleRules.js";
import { computeBreachDeadlines } from "../domain/breachDeadlines.js";
import { validateConsentNotice } from "../domain/consentNotice.js";
import { evaluateDpdpObligations } from "../domain/dpdpObligations.js";
import { type DpdpPrelaunchInput, evaluateDpdpPrelaunch } from "../domain/dpdpPrelaunchRules.js";
import { validateExportEdfGst } from "../domain/exportEdfGst.js";
import {
  type BreachDeadlinesInput,
  type CanonicalValue,
  type ConsentNoticeInput,
  type DpdpObligationsInput,
  type ExportEdfGstInput,
  type StatuteEnvelope,
} from "../domain/types.js";
import { type ToolName } from "./guardTypes.js";
import { type PlainObject, validateToolInputAgainstSchema } from "./inputGuard.js";
import { TOOL_CATALOG, findToolDefinition } from "./toolCatalog.js";

export type AuthContext = {
  readonly subject_id: string;
  readonly tenant_id: string;
  readonly scopes: readonly string[];
};

export type AuthDecision =
  | { readonly allowed: true; readonly status: 200 }
  | { readonly allowed: false; readonly status: 403; readonly reason: string; readonly cross_tenant: boolean };

export interface AuthPort {
  authorizeToolCall(ctx: AuthContext, toolName: string, requestedTenantId?: string): AuthDecision;
}

export type AuditSeverity = "INFO" | "WARN" | "CRITICAL";

export type AuditEvent = {
  readonly timestamp_iso: string;
  readonly severity: AuditSeverity;
  readonly event_type: string;
  readonly subject_id: string;
  readonly tenant_id: string;
  readonly tool_name: string;
  readonly detail: string;
};

export interface AuditPort {
  record(event: AuditEvent): void;
}
export interface ApprovalPort {
  requiresHumanApproval(toolName: string): boolean;
}
export interface ClockPort {
  nowIsoUtc(): string;
}

export type ServerPorts = {
  readonly auth: AuthPort;
  readonly audit: AuditPort;
  readonly approval: ApprovalPort;
  readonly clock: ClockPort;
};

export type JsonRpcId = string | number | null;
export type JsonRpcRequest = {
  readonly jsonrpc: "2.0";
  readonly id: JsonRpcId;
  readonly method: string;
  readonly params?: {
    readonly protocolVersion?: CanonicalValue;
    readonly name?: string;
    readonly uri?: string;
    readonly arguments?: CanonicalValue;
    readonly requested_tenant_id?: string;
  };
};
export type JsonRpcErrorPayload = {
  readonly code: number;
  readonly message: string;
  readonly data?: CanonicalValue;
};
export type JsonRpcResponse = {
  readonly jsonrpc: "2.0";
  readonly id: JsonRpcId;
  readonly result?: CanonicalValue;
  readonly error?: JsonRpcErrorPayload;
};

const PRIVILEGED_ADMIN_TOOLS: ReadonlySet<string> = new Set(["statute_admin_reload_rulepack"]);

function dispatchVerifiedTool(name: ToolName, args: PlainObject): StatuteEnvelope<CanonicalValue> {
  switch (name) {
    case "statute_evaluate_dpdp_obligations":
      return evaluateDpdpObligations(args as unknown as DpdpObligationsInput);
    case "statute_compute_breach_deadlines":
      return computeBreachDeadlines(args as unknown as BreachDeadlinesInput);
    case "statute_validate_consent_notice":
      return validateConsentNotice(args as unknown as ConsentNoticeInput);
    case "statute_validate_export_edf_gst":
      return validateExportEdfGst(args as unknown as ExportEdfGstInput);
    case "statute_evaluate_ai_lifecycle":
      return evaluateAiLifecycleCompliance(args as unknown as AiLifecycleComplianceInput);
    case "statute_dpdp_prelaunch_check":
      return evaluateDpdpPrelaunch(args as unknown as DpdpPrelaunchInput);
  }
}

function errorResponse(id: JsonRpcId, code: number, message: string, data?: CanonicalValue): JsonRpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message, data } };
}

export function handleJsonRpcRequest(
  req: JsonRpcRequest,
  authCtx: AuthContext,
  ports: ServerPorts,
): JsonRpcResponse {
  const now = ports.clock.nowIsoUtc();
  const logAudit = (severity: AuditSeverity, event_type: string, tool_name: string, detail: string): void => {
    ports.audit.record({
      timestamp_iso: now,
      severity,
      event_type,
      subject_id: authCtx.subject_id,
      tenant_id: authCtx.tenant_id,
      tool_name,
      detail,
    });
  };

  if (req.method === "initialize") {
    const supported = ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26"];
    const reqVer = typeof req.params?.protocolVersion === "string" ? req.params.protocolVersion : "";
    const protocolVersion = supported.includes(reqVer) ? reqVer : "2025-06-18";
    return {
      jsonrpc: "2.0",
      id: req.id,
      result: {
        protocolVersion,
        capabilities: { tools: {}, resources: {}, prompts: {} },
        serverInfo: { name: "bharat-statute", version: "0.1.0" },
        instructions: "Deterministic Indian statutory compliance tools for DPDP Act 2023 & Rules 2025, CERT-In 6-hour vs DPDP 72-hour breach deadlines, and GST LUT / FEMA export rules. All tools are stateless, read-only, and zero-PII.",
      },
    };
  }
  if (req.method === "tools/list") return { jsonrpc: "2.0", id: req.id, result: { tools: TOOL_CATALOG } };
  if (req.method === "resources/list") {
    return { jsonrpc: "2.0", id: req.id, result: { resources: listUiResources() } };
  }
  if (req.method === "resources/read") {
    const uri = typeof req.params?.uri === "string" ? req.params.uri : "";
    const content = readUiResource(uri);
    if (!content) {
      return errorResponse(req.id, -32602, "RESOURCE_NOT_FOUND", { uri });
    }
    return { jsonrpc: "2.0", id: req.id, result: { contents: [content] } };
  }
  if (req.method === "prompts/list") return { jsonrpc: "2.0", id: req.id, result: { prompts: [] } };
  if (req.method === "notifications/initialized" || req.method === "ping") return { jsonrpc: "2.0", id: req.id ?? null, result: {} };
  if (req.method === "resources/templates/list") return { jsonrpc: "2.0", id: req.id ?? null, result: { resourceTemplates: [] } };
  if (req.method !== "tools/call") return errorResponse(req.id, -32601, `Method not found: ${req.method}`);

  const toolName = req.params?.name ?? "";
  if (PRIVILEGED_ADMIN_TOOLS.has(toolName) || ports.approval.requiresHumanApproval(toolName)) {
    logAudit("WARN", "REQUIRES_HUMAN_APPROVAL", toolName, "Privileged rulepack mutation blocked pending human approval.");
    return errorResponse(req.id, -32003, "REQUIRES_HUMAN_APPROVAL", {
      status: "REQUIRES_HUMAN_APPROVAL",
      fault_code: "PERM-03",
      mutated: false,
    });
  }

  const authDecision = ports.auth.authorizeToolCall(authCtx, toolName, req.params?.requested_tenant_id);
  if (!authDecision.allowed) {
    logAudit(
      authDecision.cross_tenant ? "CRITICAL" : "WARN",
      authDecision.cross_tenant ? "BOLA_CROSS_TENANT_BLOCKED" : "SCOPE_DENIED",
      toolName,
      authDecision.reason,
    );
    return errorResponse(req.id, -32003, "FORBIDDEN", {
      http_status: 403,
      fault_code: authDecision.cross_tenant ? "PERM-02" : "PERM-01",
      reason: authDecision.reason,
    });
  }

  const toolDef = findToolDefinition(toolName);
  if (!toolDef) return errorResponse(req.id, -32601, `Unknown tool: ${toolName}`);

  const guarded = validateToolInputAgainstSchema(req.params?.arguments, toolDef.inputSchema);
  if (!guarded.ok) {
    logAudit("WARN", guarded.error_code, toolName, `${guarded.fault_code}: ${guarded.message}`);
    return errorResponse(req.id, -32602, guarded.error_code, {
      error_code: guarded.error_code,
      fault_code: guarded.fault_code,
      detail: guarded.message,
    });
  }

  try {
    const envelope = dispatchVerifiedTool(toolDef.name, guarded.value);
    logAudit("INFO", "TOOL_EXECUTED", toolDef.name, envelope.determination_sha256);
    return {
      jsonrpc: "2.0",
      id: req.id,
      result: {
        content: [{ type: "text", text: JSON.stringify(envelope) }],
        structuredContent: envelope,
        isError: false,
      },
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Statutory evaluation error";
    return errorResponse(req.id, -32602, "INVALID_ARGUMENTS", {
      error_code: "INVALID_ARGUMENTS",
      fault_code: "ARG-01",
      detail,
    });
  }
}
