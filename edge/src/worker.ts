import { RULEPACK_VERSION } from "../../src/domain/types.js";
import { type AuthContext, handleJsonRpcRequest } from "../../src/mcp/serverAdapter.js";
import { TOOL_CATALOG } from "../../src/mcp/toolCatalog.js";
import {
  buildProblemResponse, mcpMethodNotAllowed, renderApiDocsHtml, resolveRequestId, wrapWithDxHeaders,
} from "./apiDx.js";
import { handleApiKeysRoute, primaryD1, verifyApiKeyOrSessionBearer } from "./apiKeysRoutes.js";
import {
  authenticateBearerRequest, buildAuthorizationServerMetadata, buildPaymentRequired402Response,
  buildProtectedResourceMetadata, createHs256JwtVerifier, type TokenVerifier,
} from "./auth/oauthGuard.js";
import { checkAnonymousMcpBurst, rateLimited429Response } from "./auth/anonMcpBurst.js";
import { parseBoundedJsonRpc, validateMcpTransportHeaders } from "./mcp/mcpTransportGuard.js";
import { handleSelfServeAuth } from "./auth/selfServeAuth.js";
import { handleCheckoutRoute, handleGetEntitlementRoute } from "./billing/checkoutRoutes.js";
import { createLedgerStore, type D1DatabaseLike, hashTenantRef } from "./billing/ledgerStore.js";
import { handlePayPalWebhook, type PayPalFetchLike } from "./billing/paypalWebhook.js";
import { handleRazorpayWebhook } from "./billing/razorpayWebhook.js";
import { handleConsentScript } from "./consent/consentEmbedScript.js";
import { handleConsentRoute } from "./consent/consentRoutes.js";
import { handleDiagnosticReadiness } from "./diagnostic/readinessScanner.js";
import { handlePqcProxy, type PqcFetchLike, type PqcRateLimiter } from "./diagnostic/pqcProxy.js";
import { handleDiagnosticBenchmark } from "./diagnostic/urlBenchmark.js";
import { buildBharatStatuteOpenApi } from "./openApiSpec.js";
import { renderConsentEmbedPageHtml } from "./pages/consentEmbedPage.js";
import { renderDiagnosticPageHtml } from "./pages/diagnosticPage.js";
import { renderFaqOrTrustPage } from "./pages/faqTrustPages.js";
import { renderLandingPageHtml } from "./pages/landingPage.js";
import { renderPolicyPage } from "./pages/policyPages.js";
import { renderPqcPageHtml } from "./pages/pqcPage.js";
import { handleStatuteRestRoute } from "./statuteRestRoutes.js";
import { handleStatuteSeoRoute, STATUTE_PERMISSIONS_POLICY } from "./seoRoutes.js";
import { type CopilotHubBinding, extractVerifiedOwner, handleOwnerCopilotRoute } from "./ownerCopilot.js";
import { handleOwnerCopilotScript, injectOwnerCopilotTag } from "./ownerCopilotAssets.js";

export type WorkerEnv = {
  readonly STATUTE_DB: D1DatabaseLike;
  readonly X402_CRYPTO_ENABLED?: string;
  readonly PUBLIC_MCP_FREE_TIER?: string;
  readonly CANONICAL_RESOURCE_URI?: string;
  readonly OVERAGE_402_PORTAL_URL?: string;
  readonly OAUTH_JWT_SECRET?: string;
  readonly RAZORPAY_KEY_ID?: string;
  readonly RAZORPAY_KEY_SECRET?: string;
  readonly RAZORPAY_WEBHOOK_SECRET?: string;
  readonly PAYPAL_WEBHOOK_ID?: string;
  readonly PAYPAL_CLIENT_ID?: string;
  readonly PAYPAL_CLIENT_SECRET?: string;
  readonly PAYPAL_API_BASE?: string;
  readonly GOOGLE_CLIENT_ID?: string;
  readonly PROBE_BACKEND_URL?: string;
  readonly PROBE_BACKEND_HMAC_SECRET?: string;
  readonly PQC_LIMITER?: PqcRateLimiter;
  readonly CONSENT_LIMITER?: PqcRateLimiter;
  readonly COPILOT_HUB?: CopilotHubBinding;
  readonly COPILOT_BRIDGE_HMAC_SECRET?: string;
};

export type WorkerDeps = {
  readonly fetchFn?: PayPalFetchLike & PqcFetchLike;
  readonly nowIsoUtc?: () => string;
  readonly tokenVerifier?: TokenVerifier;
};

const DISCOVERY_METHODS = new Set(["initialize", "tools/list", "resources/list", "resources/read", "prompts/list", "notifications/initialized", "resources/templates/list", "ping"]);
const PUBLIC_AUTH_CONTEXT: AuthContext = { subject_id: "public-discovery", tenant_id: "public", scopes: [] };

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  const ct = (headers.get("content-type") ?? "").toLowerCase();
  const csp = ct.includes("text/html")
    ? "default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/ https://cloudflareinsights.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'"
    : "default-src 'none'; frame-ancestors 'none'";
  headers.set("content-security-policy", csp);
  headers.set("x-content-type-options", "nosniff");
  headers.set("strict-transport-security", "max-age=63072000; includeSubDomains; preload");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("x-frame-options", "DENY");
  headers.set("permissions-policy", STATUTE_PERMISSIONS_POLICY);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

export function createWorkerHandler(deps: WorkerDeps = {}) {
  return {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
      const requestId = resolveRequestId(request);
      const response = await routeRequest(request, env, deps, requestId);
      return withSecurityHeaders(wrapWithDxHeaders(response, requestId));
    },
  };
}

async function routeRequest(request: Request, env: WorkerEnv, deps: WorkerDeps, requestId: string): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const nowIso = deps.nowIsoUtc ? deps.nowIsoUtc() : new Date().toISOString();
  const nowEpochSec = Math.floor(Date.parse(nowIso) / 1000);
  const canonicalResourceUri = env.CANONICAL_RESOURCE_URI ?? "https://statute.srigenmedia.com/mcp";
  const origin = new URL(canonicalResourceUri).origin;
  const overagePortalUrl = env.OVERAGE_402_PORTAL_URL ?? "https://statute.srigenmedia.com/#pricing";
  const verifier = deps.tokenVerifier ?? createHs256JwtVerifier(env.OAUTH_JWT_SECRET);
  const ledgerStore = createLedgerStore(env.STATUTE_DB);

  if (method === "GET" && path === "/health") return jsonResponse({ ok: true, service: "bharat-statute-edge", rulepack_version: RULEPACK_VERSION, x402_crypto_enabled: env.X402_CRYPTO_ENABLED === "true" });
  const seoRes = method === "GET" ? handleStatuteSeoRoute(path, url.origin) : null;
  if (seoRes) return seoRes;
  if (method === "GET" && path === "/assets/owner-copilot.js") return handleOwnerCopilotScript(request, env, nowEpochSec, deps.fetchFn);
  const ownerCopilotRes = await handleOwnerCopilotRoute(request, env, nowEpochSec, deps.fetchFn);
  if (ownerCopilotRes) return ownerCopilotRes;
  if (method === "GET" && path === "/openapi.json") return jsonResponse(buildBharatStatuteOpenApi(url.origin));
  if (method === "GET" && path === "/docs") return new Response(renderApiDocsHtml(url.origin), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  if (method === "GET" && path === "/consent.js") return handleConsentScript();
  if (method === "GET" && path === "/consent-embed") return new Response(renderConsentEmbedPageHtml(env.GOOGLE_CLIENT_ID), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  const consentRes = await handleConsentRoute(request, env, nowIso, verifier, requestId);
  if (consentRes) return consentRes;
  if (path === "/api/v1/keys" || path.startsWith("/api/v1/keys/")) {
    return handleApiKeysRoute(request, env, nowIso, { verifier, nowEpochSec, requestId });
  }
  const statuteRestRes = await handleStatuteRestRoute(request, env, nowIso, verifier);
  if (statuteRestRes) return statuteRestRes;
  if (method === "GET" && (path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp")) {
    return jsonResponse(buildProtectedResourceMetadata(canonicalResourceUri));
  }
  if (method === "GET" && path === "/.well-known/oauth-authorization-server") return jsonResponse(buildAuthorizationServerMetadata(canonicalResourceUri));
  if (method === "GET" && path === "/.well-known/glama.json") {
    return jsonResponse({
      $schema: "https://glama.ai/mcp/schemas/server.json",
      maintainers: ["srigenmedia"],
      name: "com.srigenmedia/bharat-statute",
      canonical_url: new URL(canonicalResourceUri).origin,
      mcp_endpoint: canonicalResourceUri,
      rulepack_version: RULEPACK_VERSION,
      read_only: true,
      zero_pii: true,
      tools: TOOL_CATALOG.map((t) => t.name),
    });
  }
  if (method === "GET" && path === "/") {
    const isOwner = Boolean(await extractVerifiedOwner(request, env, nowEpochSec, deps.fetchFn));
    return new Response(injectOwnerCopilotTag(renderLandingPageHtml(env.GOOGLE_CLIENT_ID), isOwner), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (method === "GET" && path === "/diagnostic") return new Response(renderDiagnosticPageHtml(), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  if (method === "GET" && path === "/pqc") {
    const isOwner = Boolean(await extractVerifiedOwner(request, env, nowEpochSec, deps.fetchFn));
    return new Response(injectOwnerCopilotTag(renderPqcPageHtml(env.GOOGLE_CLIENT_ID), isOwner), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (method === "POST" && (path === "/api/v1/pqc/probe" || path === "/api/v1/pqc/cbom" || path === "/api/v1/pqc/brief")) {
    return handlePqcProxy(request, path, env, canonicalResourceUri, verifier, nowEpochSec, deps.fetchFn);
  }
  if (method === "POST" && path === "/api/v1/diagnostic/readiness") {
    return handleDiagnosticReadiness(request, nowIso);
  }
  if (method === "POST" && path === "/api/v1/diagnostic/benchmark") {
    return handleDiagnosticBenchmark(request, nowIso, deps.fetchFn);
  }
  if (method === "POST" && (path === "/api/v1/auth/session" || path === "/api/v1/auth/google")) {
    return handleSelfServeAuth(request, env, ledgerStore, nowIso, deps.fetchFn);
  }
  if (method === "GET") {
    const faqOrTrustRes = renderFaqOrTrustPage(path);
    if (faqOrTrustRes) return faqOrTrustRes;
    const policyRes = renderPolicyPage(path);
    if (policyRes) return policyRes;
  }

  if (method === "POST" && (path === "/api/v1/webhooks/razorpay" || path === "/webhooks/razorpay")) return handleRazorpayWebhook(request, env.RAZORPAY_WEBHOOK_SECRET, ledgerStore, nowIso);
  if (method === "POST" && (path === "/api/v1/webhooks/paypal" || path === "/webhooks/paypal")) {
    const fetchFn: PayPalFetchLike = deps.fetchFn ?? ((input, init) => fetch(input, init));
    return handlePayPalWebhook(request, { webhookId: env.PAYPAL_WEBHOOK_ID, clientId: env.PAYPAL_CLIENT_ID, clientSecret: env.PAYPAL_CLIENT_SECRET }, ledgerStore, fetchFn, nowIso);
  }
  if (path === "/api/v1/billing/checkout/razorpay" && method === "POST") {
    const authRes = await authenticateBearerRequest(request, canonicalResourceUri, verifier, nowEpochSec);
    return authRes.ok ? handleCheckoutRoute(request, "razorpay", authRes.auth, canonicalResourceUri, env, deps.fetchFn ?? ((i, n) => fetch(i, n))) : authRes.response;
  }
  if (path === "/api/v1/billing/checkout/paypal" && method === "POST") {
    const authRes = await authenticateBearerRequest(request, canonicalResourceUri, verifier, nowEpochSec);
    return authRes.ok ? handleCheckoutRoute(request, "paypal", authRes.auth, canonicalResourceUri, env, deps.fetchFn ?? ((i, n) => fetch(i, n))) : authRes.response;
  }
  if (path === "/api/v1/billing/entitlement" && method === "GET") {
    const authRes = await authenticateBearerRequest(request, canonicalResourceUri, verifier, nowEpochSec);
    return authRes.ok ? handleGetEntitlementRoute(request, authRes.auth, ledgerStore, overagePortalUrl, canonicalResourceUri) : authRes.response;
  }
  if (path === "/mcp" && method !== "POST") return mcpMethodNotAllowed(request, origin);
  if (path === "/mcp" && method === "POST") {
    const transportErr = validateMcpTransportHeaders(request, origin);
    if (transportErr) return transportErr;
    const hasAuth = Boolean(request.headers.get("authorization")?.trim());
    const preAuth = hasAuth ? await verifyApiKeyOrSessionBearer(request, env, { verifier, nowEpochSec, requestId }) : null;
    if (preAuth && !preAuth.ok) return preAuth.response;
    const parsed = await parseBoundedJsonRpc(request);
    if (!parsed.ok) return parsed.response;
    const rpcReq = parsed.rpcReq;
    const ports = {
      auth: {
        authorizeToolCall(ctx: AuthContext, _tool: string, reqTenant?: string) {
          if (reqTenant && reqTenant !== ctx.tenant_id) return { allowed: false as const, status: 403 as const, reason: "Cross-tenant denied", cross_tenant: true };
          if (!ctx.scopes.includes("statute:read")) return { allowed: false as const, status: 403 as const, reason: "Missing statute:read scope", cross_tenant: false };
          return { allowed: true as const, status: 200 as const };
        },
      },
      audit: { record: () => undefined },
      approval: { requiresHumanApproval: (toolName: string) => toolName.startsWith("statute_admin_") },
      clock: { nowIsoUtc: () => nowIso },
    };
    const isFreePublic = rpcReq.method.startsWith("notifications/") || DISCOVERY_METHODS.has(rpcReq.method) || (env.PUBLIC_MCP_FREE_TIER === "true" && rpcReq.method === "tools/call");
    if (!hasAuth && isFreePublic) {
      const burst = await checkAnonymousMcpBurst(request);
      if (!burst.allowed) return rateLimited429Response(burst.retryAfterSec);
    }
    if (rpcReq.method.startsWith("notifications/")) return new Response(null, { status: 202 });
    if (DISCOVERY_METHODS.has(rpcReq.method)) return jsonResponse(handleJsonRpcRequest(rpcReq, preAuth ? preAuth.auth : PUBLIC_AUTH_CONTEXT, ports));
    if (!hasAuth && env.PUBLIC_MCP_FREE_TIER === "true" && rpcReq.method === "tools/call") {
      return jsonResponse(handleJsonRpcRequest(rpcReq, { subject_id: "public-free", tenant_id: "public", scopes: ["statute:read"] }, ports));
    }
    const authRes = preAuth ?? await verifyApiKeyOrSessionBearer(request, env, { verifier, nowEpochSec, requestId });
    if (!authRes.ok) return authRes.response;

    if (rpcReq.method === "tools/call") {
      if (rpcReq.params?.requested_tenant_id && rpcReq.params.requested_tenant_id !== authRes.auth.tenant_id) {
        return jsonResponse({ error: "FORBIDDEN", tenant_ref: await hashTenantRef(authRes.auth.tenant_id) }, 403);
      }
      const primaryLedger = createLedgerStore(primaryD1(env.STATUTE_DB));
      const quota = await primaryLedger.consumeCallQuota(authRes.auth.tenant_id, nowIso);
      if (!quota.allowed) {
        return buildPaymentRequired402Response(quota.entitlement, overagePortalUrl, canonicalResourceUri, quota.reason);
      }
    }
    return jsonResponse(handleJsonRpcRequest(rpcReq, authRes.auth, ports));
  }

  return buildProblemResponse({ status: 404, error: "NOT_FOUND", title: "Not Found", detail: `Route ${method} ${path} was not found.`, instance: path, requestId, origin, typeSlug: "not-found" });
}

export default createWorkerHandler();
