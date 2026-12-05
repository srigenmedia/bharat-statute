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
