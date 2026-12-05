import { type LedgerStore, sha256HexWeb } from "../billing/ledgerStore.js";
import { verifyGoogleOidcToken } from "./googleOidc.js";

export type SelfServeAuthEnv = {
  readonly OAUTH_JWT_SECRET?: string;
  readonly CANONICAL_RESOURCE_URI?: string;
  readonly GOOGLE_CLIENT_ID?: string;
};

export type SelfServeFetchLike = (input: string, init: RequestInit) => Promise<Response>;

const TEXT_ENCODER = new TextEncoder();
const SESSION_TTL_SEC = 86400;
const DEFAULT_FETCH: SelfServeFetchLike = (input, init) => fetch(input, init);

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? TEXT_ENCODER.encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function parseJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await req.json();
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function mintHs256Jwt(claims: Readonly<Record<string, unknown>>, secret: string): Promise<string> {
  const headerSeg = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadSeg = toBase64Url(JSON.stringify(claims));
  const key = await crypto.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, TEXT_ENCODER.encode(`${headerSeg}.${payloadSeg}`));
  return `${headerSeg}.${payloadSeg}.${toBase64Url(new Uint8Array(sig))}`;
}

const OWNER_EMAIL = "srikant@srigenmedia.com";

function sessionJsonResponse(body: Record<string, unknown>, status: number, ownerCookieToken?: string): Response {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  if (ownerCookieToken) {
    headers.set("set-cookie", `__Host-bs_owner=${ownerCookieToken}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL_SEC}`);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

async function issueTenantSession(
  email: string,
  secret: string,
  canonicalResourceUri: string,
  ledgerStore: LedgerStore,
  nowEpochSec: number,
): Promise<Response> {
  const normalizedEmail = email.trim().toLowerCase();
  const tenantId = `t_${(await sha256HexWeb(normalizedEmail)).slice(0, 16)}`;
  const token = await mintHs256Jwt(
    {
      sub: tenantId,
      tenant_id: tenantId,
      email: normalizedEmail,
      email_verified: true,
      aud: canonicalResourceUri,
      scopes: ["statute:read"],
      iat: nowEpochSec,
      exp: nowEpochSec + SESSION_TTL_SEC,
    },
    secret,
  );
  const entitlement = await ledgerStore.getEntitlement(tenantId);
  const status = entitlement?.status ?? "inactive";
  const isOwner = normalizedEmail === OWNER_EMAIL;
  return sessionJsonResponse(
    {
      token,
      tenant_id: tenantId,
      authenticated: true,
      active: status === "active",
      status,
      ...(isOwner ? { owner_copilot: true, owner_copilot_src: "/assets/owner-copilot.js" } : {}),
    },
    200,
    isOwner ? token : undefined,
  );
}

export async function handleSelfServeAuth(
  req: Request,
  env: SelfServeAuthEnv,
  ledgerStore: LedgerStore,
  nowIso: string,
  fetchFn: SelfServeFetchLike = DEFAULT_FETCH,
): Promise<Response> {
  const path = new URL(req.url).pathname;
  if (path !== "/api/v1/auth/session" && path !== "/api/v1/auth/google") {
    return jsonResponse({ error: "NOT_FOUND" }, 404);
  }

  const body = await parseJsonObject(req);
  if (!body) {
    return jsonResponse({ error: "INVALID_JSON" }, 400);
  }

  const idToken = typeof body.id_token === "string" ? body.id_token.trim() : "";
  if (path === "/api/v1/auth/session" && !idToken) {
    return jsonResponse(
      {
        error: "EMAIL_AUTH_REQUIRES_VERIFICATION",
        message: "Sign in with Google to access your workspace.",
      },
      403,
    );
  }
  if (!idToken) {
    return jsonResponse({ error: "MISSING_ID_TOKEN" }, 400);
  }

  const secret = env.OAUTH_JWT_SECRET?.trim();
  if (!secret) {
    return jsonResponse({ error: "OAUTH_SIGNER_UNBOUND" }, 503);
  }
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return jsonResponse({ error: "GOOGLE_AUTH_UNCONFIGURED" }, 503);
  }

  const canonicalResourceUri = env.CANONICAL_RESOURCE_URI ?? "https://statute.srigenmedia.com/mcp";
  const nowEpochSec = Math.floor(Date.parse(nowIso) / 1000);
  const verified = await verifyGoogleOidcToken(idToken, clientId, nowEpochSec, fetchFn);
  if (!verified.ok) {
    return jsonResponse({ error: verified.error }, 401);
  }

  return issueTenantSession(verified.email, secret, canonicalResourceUri, ledgerStore, nowEpochSec);
}
