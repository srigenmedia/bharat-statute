import { type LedgerStore, sha256HexWeb } from "../billing/ledgerStore.js";

export type SelfServeAuthEnv = {
  readonly OAUTH_JWT_SECRET?: string;
  readonly CANONICAL_RESOURCE_URI?: string;
  readonly GOOGLE_CLIENT_ID?: string;
};

export type SelfServeFetchLike = (input: string, init: RequestInit) => Promise<Response>;

const TEXT_ENCODER = new TextEncoder();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SESSION_TTL_SEC = 86400;

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? TEXT_ENCODER.encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function isValidEmail(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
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
      aud: canonicalResourceUri,
      scopes: ["statute:read"],
      iat: nowEpochSec,
      exp: nowEpochSec + SESSION_TTL_SEC,
    },
    secret,
  );
  const entitlement = await ledgerStore.getEntitlement(tenantId);
  const status = entitlement?.status ?? "inactive";
  return jsonResponse(
    {
      token,
      tenant_id: tenantId,
      authenticated: true,
      active: status === "active",
      status,
    },
    200,
  );
}

export async function handleSelfServeAuth(
  req: Request,
  env: SelfServeAuthEnv,
  ledgerStore: LedgerStore,
  nowIso: string,
  fetchFn: SelfServeFetchLike = (input, init) => fetch(input, init),
): Promise<Response> {
  const secret = env.OAUTH_JWT_SECRET?.trim();
  if (!secret) {
    return jsonResponse({ error: "OAUTH_SIGNER_UNBOUND" }, 503);
  }
  const path = new URL(req.url).pathname;
  const canonicalResourceUri = env.CANONICAL_RESOURCE_URI ?? "https://statute.srigenmedia.com/mcp";
  const nowEpochSec = Math.floor(Date.parse(nowIso) / 1000);
  const body = await parseJsonObject(req);
  if (!body) {
    return jsonResponse({ error: "INVALID_JSON" }, 400);
  }

  if (path === "/api/v1/auth/session") {
    if (!isValidEmail(body.email)) {
      return jsonResponse({ error: "INVALID_EMAIL" }, 400);
    }
    return issueTenantSession(body.email, secret, canonicalResourceUri, ledgerStore, nowEpochSec);
  }

  if (path === "/api/v1/auth/google") {
    const idToken = typeof body.id_token === "string" ? body.id_token.trim() : "";
    if (!idToken) {
      return jsonResponse({ error: "MISSING_ID_TOKEN" }, 400);
    }
    const clientId = env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      return jsonResponse({ error: "GOOGLE_AUTH_UNCONFIGURED" }, 503);
    }
    const tokenInfoUrl = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
    const verifyRes = await fetchFn(tokenInfoUrl, { method: "GET" });
    if (!verifyRes.ok) {
      return jsonResponse({ error: "INVALID_GOOGLE_TOKEN" }, 401);
    }
    let info: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = await verifyRes.json();
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        info = parsed as Record<string, unknown>;
      }
    } catch {
      info = null;
    }
    if (!info || info.aud !== clientId || info.email_verified !== "true" || !isValidEmail(info.email)) {
      return jsonResponse({ error: "GOOGLE_TOKEN_UNVERIFIED" }, 401);
    }
    return issueTenantSession(info.email, secret, canonicalResourceUri, ledgerStore, nowEpochSec);
  }

  return jsonResponse({ error: "NOT_FOUND" }, 404);
}
