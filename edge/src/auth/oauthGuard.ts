import { type AuthContext } from "../../../src/mcp/serverAdapter.js";
import { type TenantEntitlement } from "../billing/ledgerStore.js";
import { STATUTE_TIER_ORDER } from "../billing/skuCatalog.js";

export type ProtectedResourceMetadata = {
  readonly resource: string;
  readonly authorization_servers: readonly [string];
  readonly bearer_methods_supported: readonly ["header"];
  readonly scopes_supported: readonly ["statute:read"];
  readonly client_id_metadata_document_supported: true;
};

export type AuthorizationServerMetadata = {
  readonly issuer: string;
  readonly authorization_endpoint: string;
  readonly token_endpoint: string;
  readonly response_types_supported: readonly ["code"];
  readonly grant_types_supported: readonly ["authorization_code"];
  readonly code_challenge_methods_supported: readonly ["S256"];
  readonly token_endpoint_auth_methods_supported: readonly ["none"];
  readonly scopes_supported: readonly ["statute:read"];
  readonly authorization_response_iss_parameter_supported: true;
  readonly client_id_metadata_document_supported: true;
};

export type TokenVerificationOutcome =
  | { readonly ok: true; readonly auth: AuthContext }
  | { readonly ok: false; readonly status: 401 | 503; readonly error: string };

export interface TokenVerifier {
  verify(token: string, expectedResourceUri: string, nowEpochSec: number): Promise<TokenVerificationOutcome>;
}

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

function decodeBase64Url(segment: string): Uint8Array | null {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function parseJsonRecord(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(TEXT_DECODER.decode(bytes));
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function audienceMatches(aud: unknown, resourceClaim: unknown, expected: string): boolean {
  if (aud === undefined && resourceClaim === undefined) return false;
  if (aud !== undefined) {
    if (typeof aud === "string" && aud !== expected) return false;
    if (Array.isArray(aud) && !aud.includes(expected)) return false;
    if (typeof aud !== "string" && !Array.isArray(aud)) return false;
  }
  return resourceClaim === undefined || resourceClaim === expected;
}

export type VerifiedJwtClaimsResult =
  | { readonly ok: true; readonly auth: AuthContext; readonly claims: Record<string, unknown> }
  | { readonly ok: false; readonly status: 401 | 503; readonly error: string };

export async function verifyHs256JwtClaims(
  token: string,
  secret: string | undefined,
  expectedResourceUri: string,
  nowEpochSec: number,
): Promise<VerifiedJwtClaimsResult> {
  if (!secret || secret.trim().length === 0) return { ok: false, status: 503, error: "OAUTH_VERIFIER_UNBOUND" };
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return { ok: false, status: 401, error: "INVALID_BEARER_TOKEN" };
  const [hSeg, pSeg, sSeg] = parts;
  const [headerBytes, payloadBytes, sigBytes] = [decodeBase64Url(hSeg), decodeBase64Url(pSeg), decodeBase64Url(sSeg)];
  if (!headerBytes || !payloadBytes || !sigBytes) return { ok: false, status: 401, error: "INVALID_BEARER_TOKEN" };
  const [header, claims] = [parseJsonRecord(headerBytes), parseJsonRecord(payloadBytes)];
  if (!header || !claims || header.alg !== "HS256") return { ok: false, status: 401, error: "INVALID_BEARER_TOKEN" };

  const key = await crypto.subtle.importKey("raw", TEXT_ENCODER.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const verified = await crypto.subtle.verify("HMAC", key, Uint8Array.from(sigBytes), Uint8Array.from(TEXT_ENCODER.encode(`${hSeg}.${pSeg}`)));
  if (!verified) return { ok: false, status: 401, error: "INVALID_TOKEN_SIGNATURE" };
  if (typeof claims.exp === "number" && claims.exp <= nowEpochSec) return { ok: false, status: 401, error: "TOKEN_EXPIRED" };
  if (!audienceMatches(claims.aud, claims.resource, expectedResourceUri)) return { ok: false, status: 401, error: "INVALID_TOKEN_AUDIENCE" };

  const sub = typeof claims.sub === "string" && claims.sub.length > 0 ? claims.sub : null;
  const tenantId = typeof claims.tenant_id === "string" && claims.tenant_id.length > 0 ? claims.tenant_id : null;
  if (!sub || !tenantId) return { ok: false, status: 401, error: "MISSING_TOKEN_CLAIMS" };
  const scopes = Array.isArray(claims.scopes)
    ? claims.scopes.filter((s): s is string => typeof s === "string")
    : typeof claims.scope === "string" ? claims.scope.split(/\s+/).filter(Boolean) : [];
  return { ok: true, auth: { subject_id: sub, tenant_id: tenantId, scopes }, claims };
}

export function createHs256JwtVerifier(secret: string | undefined): TokenVerifier {
  return {
    async verify(token, expectedResourceUri, nowEpochSec) {
      const res = await verifyHs256JwtClaims(token, secret, expectedResourceUri, nowEpochSec);
      return res.ok ? { ok: true, auth: res.auth } : res;
    },
  };
}

export function buildProtectedResourceMetadata(canonicalResourceUri: string): ProtectedResourceMetadata {
  return {
    resource: canonicalResourceUri,
    authorization_servers: [new URL(canonicalResourceUri).origin],
    bearer_methods_supported: ["header"],
    scopes_supported: ["statute:read"],
    client_id_metadata_document_supported: true,
  };
}

export function buildAuthorizationServerMetadata(canonicalResourceUri: string): AuthorizationServerMetadata {
  const origin = new URL(canonicalResourceUri).origin;
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/#pricing`,
    token_endpoint: `${origin}/api/v1/auth/session`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["statute:read"],
    authorization_response_iss_parameter_supported: true,
    client_id_metadata_document_supported: true,
  };
}

export function buildWwwAuthenticateHeader(canonicalResourceUri: string): string {
  const origin = new URL(canonicalResourceUri).origin;
  return `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`;
}

export async function authenticateBearerRequest(
  request: Request,
  canonicalResourceUri: string,
  verifier: TokenVerifier,
  nowEpochSec: number,
): Promise<{ readonly ok: true; readonly auth: AuthContext } | { readonly ok: false; readonly response: Response }> {
  const match = /^Bearer\s+(.+)$/i.exec((request.headers.get("authorization") ?? "").trim());
  if (!match?.[1]) {
    return {
      ok: false,
      response: new Response(JSON.stringify({ error: "UNAUTHORIZED", detail: "Bearer token required." }), {
        status: 401,
        headers: { "content-type": "application/json; charset=utf-8", "www-authenticate": buildWwwAuthenticateHeader(canonicalResourceUri) },
      }),
    };
  }
  const outcome = await verifier.verify(match[1].trim(), canonicalResourceUri, nowEpochSec);
  if (!outcome.ok) {
    const headers: Record<string, string> = { "content-type": "application/json; charset=utf-8" };
    if (outcome.status === 401) headers["www-authenticate"] = buildWwwAuthenticateHeader(canonicalResourceUri);
    return { ok: false, response: new Response(JSON.stringify({ error: outcome.error }), { status: outcome.status, headers }) };
  }
  return { ok: true, auth: outcome.auth };
}

export function buildPaymentRequired402Response(
  entitlement: TenantEntitlement | null,
  overagePortalUrl: string,
  canonicalResourceUri: string,
  reason: "INACTIVE" | "QUOTA_EXHAUSTED",
): Response {
  const origin = new URL(canonicalResourceUri).origin;
  const payload = {
    error: "PAYMENT_REQUIRED",
    reason,
    compute_unit_sku: "SRG-COMPUTE-UNIT-V1",
    overage_portal_url: overagePortalUrl,
    tiers_url: `${origin}/`,
    available_tiers: STATUTE_TIER_ORDER,
    entitlement: entitlement
      ? { tier_id: entitlement.tier_id, status: entitlement.status, monthly_call_limit: entitlement.monthly_call_limit, calls_used: entitlement.calls_used }
      : { status: "inactive", monthly_call_limit: 0, calls_used: 0 },
  };
  return new Response(JSON.stringify(payload), {
    status: 402,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "payment-required": `SRG-COMPUTE-UNIT-V1; portal="${overagePortalUrl}"; resource="${canonicalResourceUri}"`,
    },
  });
}
