import { validateToolInputAgainstSchema } from "../../src/mcp/inputGuard.js";
import { type AuthContext } from "../../src/mcp/serverAdapter.js";
import { type ToolInputSchema } from "../../src/mcp/toolCatalog.js";
import { buildProblemResponse, resolveRequestId } from "./apiDx.js";
import { buildWwwAuthenticateHeader, createHs256JwtVerifier, type TokenVerifier } from "./auth/oauthGuard.js";
import { type D1DatabaseLike, sha256HexWeb } from "./billing/ledgerStore.js";

export type ApiKeyAuthEnv = {
  readonly STATUTE_DB: D1DatabaseLike;
  readonly OAUTH_JWT_SECRET?: string;
  readonly CANONICAL_RESOURCE_URI?: string;
};

export type VerifyBearerOpts = {
  readonly verifier?: TokenVerifier;
  readonly nowEpochSec?: number;
  readonly requestId?: string;
};

export type AuthBearerResult =
  | { readonly ok: true; readonly auth: AuthContext; readonly authMethod: "api_key" | "session_jwt"; readonly keyId?: string }
  | { readonly ok: false; readonly response: Response };

type D1SessionAware = D1DatabaseLike & { readonly withSession?: (constraint?: string) => D1DatabaseLike };
type ApiKeyRow = { readonly key_id: string; readonly tenant_id: string; readonly key_prefix: string; readonly label: string; readonly created_at: string; readonly revoked_at: string | null };

const SK_KEY_RE = /^sk_statute_live_[0-9a-f]{32}$/;
const KEY_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
const LABEL_SCHEMA: ToolInputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["label"],
  properties: { label: { type: "string", description: "API key label", pattern: "^.{1,64}$" } },
};

export function primaryD1(db: D1DatabaseLike): D1DatabaseLike {
  const s = db as D1SessionAware;
  return typeof s.withSession === "function" ? s.withSession("first-primary") : db;
}

function jsonNoStore(body: unknown, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(extraHeaders ?? {}) },
  });
}

function encodeCursor(createdAt: string, keyId: string): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ c: createdAt, k: keyId }));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeCursor(raw: string): { readonly c: string; readonly k: string } | null {
  try {
    const norm = raw.replace(/-/g, "+").replace(/_/g, "/");
    const padded = norm.padEnd(norm.length + ((4 - (norm.length % 4)) % 4), "=");
    const parsed: unknown = JSON.parse(atob(padded));
    if (!parsed || typeof parsed !== "object") return null;
    const rec = parsed as Record<string, unknown>;
    return typeof rec.c === "string" && typeof rec.k === "string" ? { c: rec.c, k: rec.k } : null;
  } catch {
    return null;
  }
}

export async function verifyApiKeyOrSessionBearer(req: Request, env: ApiKeyAuthEnv, opts: VerifyBearerOpts = {}): Promise<AuthBearerResult> {
  const canonicalUri = env.CANONICAL_RESOURCE_URI ?? "https://statute.srigenmedia.com/mcp";
  const origin = new URL(canonicalUri).origin;
  const instance = new URL(req.url).pathname;
  const requestId = opts.requestId ?? resolveRequestId(req);
  const wwwAuth = { "www-authenticate": buildWwwAuthenticateHeader(canonicalUri) };
  const failAuth = (status: 401 | 503, error: string, detail: string): AuthBearerResult => ({
    ok: false,
    response: buildProblemResponse({ status, error, title: status === 401 ? "Unauthorized" : "Service Unavailable", detail, instance, requestId, origin, headers: status === 401 ? wwwAuth : undefined }),
  });

  const match = /^Bearer\s+(.+)$/i.exec((req.headers.get("authorization") ?? "").trim());
  if (!match?.[1]) return failAuth(401, "UNAUTHORIZED", "Bearer token or sk_statute_live_* API key required.");

  const token = match[1].trim();
  if (token.startsWith("sk_statute_live_")) {
    if (!SK_KEY_RE.test(token)) return failAuth(401, "INVALID_API_KEY", "Malformed sk_statute_live_* API key.");
    const keyHash = await sha256HexWeb(token);
    const row = await primaryD1(env.STATUTE_DB).prepare("SELECT key_id, tenant_id, revoked_at FROM api_keys WHERE key_hash = ?1").bind(keyHash).first<Pick<ApiKeyRow, "key_id" | "tenant_id" | "revoked_at">>();
    if (!row) return failAuth(401, "INVALID_API_KEY", "API key not recognized.");
    if (row.revoked_at !== null) return failAuth(401, "API_KEY_REVOKED", "This API key has been revoked.");
    return { ok: true, authMethod: "api_key", keyId: row.key_id, auth: { subject_id: `apikey:${row.key_id}`, tenant_id: row.tenant_id, scopes: ["statute:read"] } };
  }

  const verifier = opts.verifier ?? createHs256JwtVerifier(env.OAUTH_JWT_SECRET);
  const outcome = await verifier.verify(token, canonicalUri, opts.nowEpochSec ?? Math.floor(Date.now() / 1000));
  if (!outcome.ok) return failAuth(outcome.status, outcome.error, `Bearer authentication failed (${outcome.error}).`);
  return { ok: true, authMethod: "session_jwt", auth: outcome.auth };
}

export async function handleApiKeysRoute(req: Request, env: ApiKeyAuthEnv, nowIso: string, opts: VerifyBearerOpts = {}): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const requestId = opts.requestId ?? resolveRequestId(req);
  const origin = new URL(env.CANONICAL_RESOURCE_URI ?? "https://statute.srigenmedia.com/mcp").origin;
  const problem = (status: number, error: string, title: string, detail: string, extra?: Record<string, unknown>) =>
    buildProblemResponse({ status, error, title, detail, instance: path, requestId, origin, extra });

  const authRes = await verifyApiKeyOrSessionBearer(req, env, { ...opts, requestId });
  if (!authRes.ok) return authRes.response;
  const db = primaryD1(env.STATUTE_DB);

  if (path === "/api/v1/keys" && method === "GET") {
    const rawLimit = url.searchParams.get("limit");
    let limit = 20;
    if (rawLimit !== null) {
      if (!/^\d+$/.test(rawLimit) || Number(rawLimit) < 1 || Number(rawLimit) > 50) {
        return problem(400, "INVALID_LIMIT", "Bad Request", "Query parameter 'limit' must be an integer between 1 and 50.");
      }
      limit = Number(rawLimit);
    }
    const rawCursor = url.searchParams.get("cursor");
    const decoded = rawCursor ? decodeCursor(rawCursor) : null;
    if (rawCursor && !decoded) return problem(400, "INVALID_CURSOR", "Bad Request", "Malformed pagination cursor.");
    const stmt = decoded
      ? db.prepare("SELECT key_id, tenant_id, key_prefix, label, created_at, revoked_at FROM api_keys WHERE tenant_id = ?1 AND (created_at < ?2 OR (created_at = ?2 AND key_id < ?3)) ORDER BY created_at DESC, key_id DESC LIMIT ?4").bind(authRes.auth.tenant_id, decoded.c, decoded.k, limit + 1)
      : db.prepare("SELECT key_id, tenant_id, key_prefix, label, created_at, revoked_at FROM api_keys WHERE tenant_id = ?1 ORDER BY created_at DESC, key_id DESC LIMIT ?2").bind(authRes.auth.tenant_id, limit + 1);
    const { results } = await stmt.all<ApiKeyRow>();
    const hasMore = results.length > limit;
    const page = (hasMore ? results.slice(0, limit) : results).map((r) => ({
      key_id: r.key_id, key_prefix: r.key_prefix, label: r.label, created_at: r.created_at, revoked_at: r.revoked_at, active: r.revoked_at === null,
    }));
    const last = hasMore ? page[page.length - 1] : undefined;
    const nextCursor = last ? encodeCursor(last.created_at, last.key_id) : null;
    const extraHeaders = nextCursor ? { link: `<${origin}/api/v1/keys?limit=${limit}&cursor=${encodeURIComponent(nextCursor)}>; rel="next"` } : undefined;
    return jsonNoStore({ data: page, next_cursor: nextCursor, has_more: nextCursor !== null }, 200, extraHeaders);
  }

  if (path === "/api/v1/keys" && method === "POST") {
    const rawText = (await req.text()).trim();
    let body: Record<string, unknown> = {};
    if (rawText.length > 0) {
      try {
        const parsed: unknown = JSON.parse(rawText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad");
        body = parsed as Record<string, unknown>;
      } catch {
        return problem(400, "INVALID_JSON", "Bad Request", "Request body must be a JSON object.");
      }
    }
    if (typeof body.tenant_id === "string" && body.tenant_id !== authRes.auth.tenant_id) {
      return problem(403, "FORBIDDEN", "Forbidden", "Cross-tenant API key creation denied.");
    }
    const rawLabel = body.label === undefined ? "api-key" : typeof body.label === "string" ? body.label.trim() : body.label;
    const guarded = validateToolInputAgainstSchema({ label: rawLabel as string }, LABEL_SCHEMA);
    if (!guarded.ok) return problem(400, guarded.error_code, "Bad Request", guarded.message, { fault_code: guarded.fault_code });

    const label = guarded.value.label as string;
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const plaintextKey = `sk_statute_live_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
    const keyPrefix = plaintextKey.slice(0, 24);
    const keyId = `key_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const keyHash = await sha256HexWeb(plaintextKey);
    await db.prepare("INSERT INTO api_keys (key_id, tenant_id, key_prefix, key_hash, label, created_at, revoked_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)")
      .bind(keyId, authRes.auth.tenant_id, keyPrefix, keyHash, label, nowIso)
      .run();
    return jsonNoStore({ key_id: keyId, key_prefix: keyPrefix, label, created_at: nowIso, revoked_at: null, api_key: plaintextKey }, 201);
  }

  const delMatch = /^\/api\/v1\/keys\/([^/]+)$/.exec(path);
  if (delMatch?.[1] && method === "DELETE") {
    const keyId = decodeURIComponent(delMatch[1]);
    if (!KEY_ID_RE.test(keyId)) return problem(400, "INVALID_KEY_ID", "Bad Request", "Malformed key_id path parameter.");
    const existing = await db.prepare("SELECT key_id, tenant_id, revoked_at FROM api_keys WHERE key_id = ?1").bind(keyId).first<Pick<ApiKeyRow, "key_id" | "tenant_id" | "revoked_at">>();
    if (!existing) return problem(404, "KEY_NOT_FOUND", "Not Found", `API key '${keyId}' not found.`);
    if (existing.tenant_id !== authRes.auth.tenant_id) return problem(403, "FORBIDDEN", "Forbidden", "Cross-tenant API key revocation denied.");
    await db.prepare("UPDATE api_keys SET revoked_at = COALESCE(revoked_at, ?1) WHERE key_id = ?2 AND tenant_id = ?3").bind(nowIso, keyId, authRes.auth.tenant_id).run();
    return jsonNoStore({ ok: true, key_id: keyId, revoked: true, revoked_at: existing.revoked_at ?? nowIso }, 200);
  }

  return problem(405, "METHOD_NOT_ALLOWED", "Method Not Allowed", `Unsupported method ${method} for ${path}.`);
}
