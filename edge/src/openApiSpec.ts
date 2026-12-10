import { TOOL_CATALOG, findToolDefinition } from "../../src/mcp/toolCatalog.js";
import { SRIGEN_API_VERSION } from "./apiDx.js";

const BEARER_AUTH = [{ bearerAuth: [] }];

function toolSchema(name: string) {
  const def = findToolDefinition(name);
  return def
    ? { type: "object", required: [...def.inputSchema.required], additionalProperties: false, properties: def.inputSchema.properties }
    : { type: "object" };
}

function problemRef(description: string) {
  return {
    description,
    content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } },
  };
}

function statuteOp(summary: string, toolName: string) {
  return {
    summary,
    security: BEARER_AUTH,
    requestBody: { required: true, content: { "application/json": { schema: toolSchema(toolName) } } },
    responses: {
      "200": { description: "Deterministic statutory envelope with determination_sha256" },
      "400": problemRef("Invalid input or Zero-PII guard rejection"),
      "401": problemRef("Missing or invalid Bearer token / sk_statute_live_* API key"),
      "402": problemRef("Inactive entitlement or monthly quota exhausted"),
    },
  };
}

export function buildBharatStatuteOpenApi(origin = "https://statute.srigenmedia.com"): Record<string, unknown> {
  return {
    openapi: "3.1.0",
    info: {
      title: "BharatStatute Statutory Engineering API",
      version: SRIGEN_API_VERSION,
      description:
        "Deterministic Indian statutory engineering oracle (DPDP Act 2023 & Rules 2025, CERT-In Directions 2022, FEMA EDF & GST LUT) over REST and MCP Streamable HTTP.",
    },
    servers: [{ url: origin }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "Google OIDC Session JWT or sk_statute_live_* API key",
        },
      },
      schemas: {
        Problem: {
          type: "object",
          required: ["type", "title", "status", "detail", "instance", "request_id", "docs_url", "error"],
          properties: {
            type: { type: "string", format: "uri" },
            title: { type: "string" },
            status: { type: "integer" },
            detail: { type: "string" },
            instance: { type: "string" },
            request_id: { type: "string" },
            docs_url: { type: "string", format: "uri" },
            error: { type: "string" },
          },
        },
      },
    },
    paths: {
      "/health": {
        get: {
          summary: "Service liveness and active rulepack version",
          responses: { "200": { description: "Healthy service status" } },
        },
      },
      "/api/v1/rulepack": {
        get: {
          summary: "Public statutory rulepack metadata, milestones, and active statutes",
          responses: { "200": { description: "Rulepack metadata" } },
        },
      },
      "/api/v1/verify-receipt": {
        post: {
          summary: "Offline-compatible zero-PII cryptographic receipt SHA-256 verifier",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["payload", "determination_sha256"],
                  properties: {
                    payload: { type: "object", description: "Canonical determination payload" },
                    determination_sha256: { type: "string", description: "64-hex SHA-256 receipt digest" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Cryptographic verification verdict" }, "400": problemRef("Invalid JSON or PII detected") },
        },
      },
      "/api/v1/statute/dpdp": { post: statuteOp("Evaluate DPDP Act 2023 & Rules 2025 obligations", "statute_evaluate_dpdp_obligations") },
      "/api/v1/statute/breach": { post: statuteOp("Compute CERT-In 6h & DPDP 72h breach deadlines", "statute_compute_breach_deadlines") },
      "/api/v1/statute/consent": { post: statuteOp("Validate DPDP Section 5 / Rule 3 consent notice", "statute_validate_consent_notice") },
      "/api/v1/statute/edf": { post: statuteOp("Validate Indian GST LUT & FEMA 2026 EDF obligations", "statute_validate_export_edf_gst") },
      "/api/v1/statute/ai-lifecycle": { post: statuteOp("Evaluate DPDP 2025 AI Lifecycle, SGI & Cross-Border Rules", "statute_evaluate_ai_lifecycle") },
      "/api/v1/statute/prelaunch": { post: statuteOp("Run composite DPDP Pre-Launch Developer & App Compliance Gate", "statute_dpdp_prelaunch_check") },
      "/api/v1/keys": {
        get: {
          summary: "List tenant API keys (cursor paginated metadata only; never plaintext secrets)",
          security: BEARER_AUTH,
          parameters: [
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 50 } },
            { name: "cursor", in: "query", required: false, schema: { type: "string" } },
          ],
          responses: { "200": { description: "Paginated API key metadata" }, "401": problemRef("Unauthorized") },
        },
        post: {
          summary: "Mint a new sk_statute_live_* API key (plaintext returned once)",
          security: BEARER_AUTH,
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { label: { type: "string", minLength: 1, maxLength: 64 } },
                },
              },
            },
          },
          responses: { "201": { description: "Minted API key metadata and one-time plaintext secret" }, "400": problemRef("Invalid label or PII"), "401": problemRef("Unauthorized") },
        },
      },
      "/api/v1/keys/{keyId}": {
        delete: {
          summary: "Revoke a tenant API key (BOLA cross-tenant enforced)",
          security: BEARER_AUTH,
          parameters: [{ name: "keyId", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Key revoked" }, "401": problemRef("Unauthorized"), "403": problemRef("Forbidden cross-tenant revocation"), "404": problemRef("Key not found") },
        },
      },
      "/api/v1/diagnostic/readiness": {
        post: {
          summary: "Public pre-login DPDP readiness diagnostic teaser (IP rate limited)",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
          responses: { "200": { description: "Redacted readiness preview" }, "429": problemRef("IP burst limit exceeded") },
        },
      },
      "/api/v1/diagnostic/benchmark": {
        post: {
          summary: "Public live privacy policy URL benchmark (SSRF-guarded)",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["policy_url"], properties: { policy_url: { type: "string", format: "uri" } } } } },
          },
          responses: { "200": { description: "Benchmark scorecard" }, "400": problemRef("Invalid or blocked URL") },
        },
      },
      "/api/v1/auth/google": {
        post: {
          summary: "Exchange verified Google OIDC id_token for a tenant session JWT",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["id_token"], properties: { id_token: { type: "string" } } } } },
          },
          responses: { "200": { description: "Session JWT and tenant entitlement status" }, "401": problemRef("Google OIDC verification failed") },
        },
      },
      "/api/v1/billing/entitlement": {
        get: {
          summary: "Inspect active subscription tier and monthly call quota",
          security: BEARER_AUTH,
          responses: { "200": { description: "Tenant entitlement status" }, "401": problemRef("Unauthorized") },
        },
      },
      "/consent.js": {
        get: { summary: "Zero-dependency <12 KB Shadow-DOM DPDP 2025 consent widget script", responses: { "200": { description: "JavaScript embed bundle" } } },
      },
      "/consent-embed": {
        get: { summary: "Self-serve 1-line DPDP consent widget setup & 23-language live preview", responses: { "200": { description: "HTML setup page" } } },
      },
      "/api/v1/consent/sites": {
        get: { summary: "List tenant DPDP consent sites and monthly usage", security: BEARER_AUTH, responses: { "200": { description: "Consent sites" }, "401": problemRef("Unauthorized") } },
        post: { summary: "Register a DPDP consent site and mint pk_dpdp_live_*", security: BEARER_AUTH, requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["site_name", "allowed_origins", "grievance_email"] } } } }, responses: { "201": { description: "Site created" }, "400": problemRef("Invalid arguments"), "401": problemRef("Unauthorized") } },
      },
      "/api/v1/consent/sites/{siteId}": {
        patch: { summary: "Update DPDP consent site settings (BOLA enforced)", security: BEARER_AUTH, parameters: [{ name: "siteId", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Updated" }, "403": problemRef("Forbidden"), "404": problemRef("Not found") } },
      },
      "/api/v1/consent/sites/{siteId}/receipts": {
        get: { summary: "Export zero-PII DPDP consent receipts (JSON or CSV)", security: BEARER_AUTH, parameters: [{ name: "siteId", in: "path", required: true, schema: { type: "string" } }, { name: "format", in: "query", required: false, schema: { type: "string", enum: ["json", "csv"] } }], responses: { "200": { description: "Receipt audit log" }, "403": problemRef("Forbidden") } },
      },
      "/api/v1/consent/config": {
        get: { summary: "Fetch origin-checked site notice config & localized Rule 3 strings", parameters: [{ name: "site", in: "query", required: true, schema: { type: "string" } }, { name: "lang", in: "query", required: false, schema: { type: "string" } }], responses: { "200": { description: "Site config" }, "403": problemRef("Origin not allowed"), "404": problemRef("Site not found") } },
      },
      "/api/v1/consent/receipt": {
        post: { summary: "Record zero-PII DPDP consent grant receipt (rate-limited & metered)", requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["site_id", "client_token", "purposes"] } } } }, responses: { "201": { description: "Receipt minted" }, "403": problemRef("Origin not allowed"), "429": problemRef("Rate limit exceeded") } },
      },
      "/api/v1/consent/withdraw": {
        post: { summary: "Record 1-click DPDP §6(4) consent withdrawal (never quota-blocked)", requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["site_id", "client_token"] } } } }, responses: { "201": { description: "Withdrawal recorded" }, "403": problemRef("Origin not allowed"), "429": problemRef("Rate limit exceeded") } },
      },
      "/api/v1/consent/verify/{receiptId}": {
        get: { summary: "Public zero-PII cryptographic consent receipt verifier", parameters: [{ name: "receiptId", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Verified receipt" }, "404": problemRef("Not found") } },
      },
      "/mcp": {
        post: {
          summary: `MCP Streamable HTTP JSON-RPC 2.0 endpoint (${TOOL_CATALOG.length} statutory tools)`,
          security: BEARER_AUTH,
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["jsonrpc", "id", "method"], properties: { jsonrpc: { type: "string", enum: ["2.0"] }, id: { type: "string" }, method: { type: "string" }, params: { type: "object" } } } } },
          },
          responses: { "200": { description: "JSON-RPC 2.0 response" }, "401": problemRef("Unauthorized"), "402": problemRef("Payment required"), "405": problemRef("Method Not Allowed (GET /mcp)") },
        },
      },
    },
  };
}
