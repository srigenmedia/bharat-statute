import { type GoogleOidcFetchLike, verifyGoogleOidcToken } from "./auth/googleOidc.js";
import { verifyHs256JwtClaims } from "./auth/oauthGuard.js";
import { sha256HexWeb } from "./billing/ledgerStore.js";

export const OWNER_EMAIL = "srikant@srigenmedia.com";
export const COPILOT_CALLER = "bharat-statute-edge";
export const COPILOT_APP_ID = "bharat-statute";
const OWNER_COOKIE_NAME = "__Host-bs_owner";
const HUB_BASE_URL = "https://copilot-hub.internal";
const TEXT_ENCODER = new TextEncoder();

export type CopilotHubBinding = {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
};

export type OwnerCopilotEnv = {
  readonly COPILOT_HUB?: CopilotHubBinding;
  readonly COPILOT_BRIDGE_HMAC_SECRET?: string;
  readonly OAUTH_JWT_SECRET?: string;
  readonly GOOGLE_CLIENT_ID?: string;
  readonly CANONICAL_RESOURCE_URI?: string;
};

export type VerifiedOwner = {
  readonly email: typeof OWNER_EMAIL;
  readonly email_verified: true;
};

function noStoreJson(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function notFoundCopilot(): Response {
  return noStoreJson({ ok: false }, 404);
}

function toHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function parseJwtAlg(token: string): string | null {
  const seg = token.split(".")[0];
  if (!seg) return null;
  try {
    const norm = seg.replace(/-/g, "+").replace(/_/g, "/");
    const padded = norm.padEnd(norm.length + ((4 - (norm.length % 4)) % 4), "=");
    const parsed: unknown = JSON.parse(atob(padded));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const alg = (parsed as { readonly alg?: unknown }).alg;
      return typeof alg === "string" ? alg : null;
    }
  } catch {
    return null;
  }
  return null;
}

function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim() || null;
  }
  return null;
}

function extractToken(request: Request): { readonly token: string; readonly fromCookie: boolean } | null {
  const match = /^Bearer\s+(.+)$/i.exec((request.headers.get("authorization") ?? "").trim());
  if (match?.[1]) return { token: match[1].trim(), fromCookie: false };
  const cookieToken = readCookie(request.headers.get("cookie"), OWNER_COOKIE_NAME);
  return cookieToken ? { token: cookieToken, fromCookie: true } : null;
}

export async function extractVerifiedOwner(
  request: Request,
  env: OwnerCopilotEnv,
  nowEpochSec: number,
  fetchFn?: GoogleOidcFetchLike,
): Promise<VerifiedOwner | null> {
  const extracted = extractToken(request);
  if (!extracted) return null;
  if (extracted.fromCookie && request.method.toUpperCase() !== "GET") {
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin) return null;
  }

  const alg = parseJwtAlg(extracted.token);
  if (alg === "RS256") {
    const clientId = env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) return null;
    const oidc = await verifyGoogleOidcToken(
      extracted.token,
      clientId,
      nowEpochSec,
      fetchFn ?? ((input, init) => fetch(input, init)),
    );
    if (!oidc.ok || oidc.email.trim().toLowerCase() !== OWNER_EMAIL) return null;
    return { email: OWNER_EMAIL, email_verified: true };
  }

  if (alg === "HS256") {
    const canonicalUri = env.CANONICAL_RESOURCE_URI ?? "https://statute.srigenmedia.com/mcp";
    const verified = await verifyHs256JwtClaims(extracted.token, env.OAUTH_JWT_SECRET, canonicalUri, nowEpochSec);
    if (!verified.ok) return null;
    const email = verified.claims.email;
    const emailVerified = verified.claims.email_verified;
    if (typeof email !== "string" || email.trim().toLowerCase() !== OWNER_EMAIL || emailVerified !== true) {
      return null;
    }
    return { email: OWNER_EMAIL, email_verified: true };
  }

  return null;
}

export async function buildSignedBridgeHeaders(params: {
  readonly secret: string;
  readonly method: string;
  readonly pathname: string;
  readonly rawBody: string;
  readonly ts?: string;
  readonly nonce?: string;
}): Promise<Record<string, string>> {
  const ts = params.ts ?? String(Date.now());
  const nonce = params.nonce ?? crypto.randomUUID();
  const method = params.method.toUpperCase();
  const bodyHash = await sha256HexWeb(params.rawBody);
  const canonical = `${COPILOT_CALLER}\n${ts}\n${nonce}\n${OWNER_EMAIL}\n${method}\n${params.pathname}\n${bodyHash}`;
  const key = await crypto.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(params.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = toHex(await crypto.subtle.sign("HMAC", key, TEXT_ENCODER.encode(canonical)));
  return {
    "x-copilot-caller": COPILOT_CALLER,
    "x-copilot-ts": ts,
    "x-copilot-nonce": nonce,
    "x-copilot-owner": OWNER_EMAIL,
    "x-copilot-bridge": `v1=${sig}`,
  };
}

async function proxyToHub(
  hub: CopilotHubBinding,
  secret: string,
  method: "GET" | "POST",
  hubPathWithQuery: string,
  rawBody: string,
): Promise<Response> {
  const targetUrl = new URL(`${HUB_BASE_URL}${hubPathWithQuery}`);
  const bridgeHeaders = await buildSignedBridgeHeaders({
    secret,
    method,
    pathname: targetUrl.pathname,
    rawBody,
  });
  const headers = new Headers(bridgeHeaders);
  if (method === "POST") headers.set("content-type", "application/json");
  try {
    const upstream = await hub.fetch(new Request(targetUrl.toString(), {
      method,
      headers,
      body: method === "POST" ? rawBody : undefined,
    }));
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") ?? "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch {
    return noStoreJson({ ok: false, code: "COPILOT_HUB_UNREACHABLE" }, 502);
  }
}

export async function handleOwnerCopilotRoute(
  request: Request,
  env: OwnerCopilotEnv,
  nowEpochSec: number,
  fetchFn?: GoogleOidcFetchLike,
): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/owner/copilot/")) return null;

  const owner = await extractVerifiedOwner(request, env, nowEpochSec, fetchFn);
  if (!owner) return notFoundCopilot();

  const secret = env.COPILOT_BRIDGE_HMAC_SECRET?.trim() ?? "";
  if (!env.COPILOT_HUB || !secret) {
    return noStoreJson({ ok: false, code: "COPILOT_HUB_UNCONFIGURED" }, 503);
  }

  const method = request.method.toUpperCase();
  if (method === "GET" && path === "/api/owner/copilot/whoami") {
    return noStoreJson({ ok: true, enabled: true, owner: OWNER_EMAIL, appIds: [COPILOT_APP_ID] }, 200);
  }
  if (method === "GET" && path === "/api/owner/copilot/usage") {
    return proxyToHub(env.COPILOT_HUB, secret, "GET", `/api/internal/copilot/usage?appId=${COPILOT_APP_ID}`, "");
  }
  if (method === "POST" && (path === "/api/owner/copilot/ground" || path === "/api/owner/copilot/execute")) {
    const rawBody = await request.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return noStoreJson({ ok: false, code: "INVALID_JSON" }, 400);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return noStoreJson({ ok: false, code: "INVALID_JSON" }, 400);
    }
    if ((parsed as { readonly appId?: unknown }).appId !== COPILOT_APP_ID) {
      return noStoreJson({ ok: false, code: "COPILOT_APP_SCOPE" }, 403);
    }
    const action = path.endsWith("/execute") ? "execute" : "ground";
    return proxyToHub(env.COPILOT_HUB, secret, "POST", `/api/internal/copilot/${action}`, rawBody);
  }

  return notFoundCopilot();
}
