import { authenticateBearerRequest, type TokenVerifier } from "../auth/oauthGuard.js";

export interface PqcRateLimiter {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

export type PqcProxyEnv = {
  readonly PROBE_BACKEND_URL?: string;
  readonly PROBE_BACKEND_HMAC_SECRET?: string;
  readonly PQC_LIMITER?: PqcRateLimiter;
};

export type PqcFetchLike = (input: string, init: RequestInit) => Promise<Response>;

const ENC = new TextEncoder();
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const FORBIDDEN = [".local", ".internal", ".localhost", ".arpa"];
const buckets = new Map<string, { count: number; resetAtMs: number }>();

export function resetPqcFallbackLimiter(): void {
  buckets.clear();
}

function jsonRes(body: unknown, status = 200, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(extra ?? {}) },
  });
}

function prevalidateFqdn(raw: unknown): { ok: true; domain: string } | { ok: false; reason: string } {
  if (typeof raw !== "string" || !raw.trim()) return { ok: false, reason: "Domain is required." };
  const text = raw.trim();
  if (text.toLowerCase().startsWith("http://")) return { ok: false, reason: "Only https:// or bare domain allowed." };
  let host = text;
  if (text.includes("://")) {
    if (!text.toLowerCase().startsWith("https://")) return { ok: false, reason: "Unsupported scheme." };
    try {
      const u = new URL(text);
      if (u.username || u.password) return { ok: false, reason: "Credentials rejected." };
      if (u.port && u.port !== "443") return { ok: false, reason: "Only port 443 allowed." };
      host = u.hostname;
    } catch {
      return { ok: false, reason: "Malformed URL." };
    }
  } else if (/[@/?#\s\\]/.test(text)) {
    return { ok: false, reason: "Invalid domain syntax." };
  } else if (text.includes(":")) {
    const idx = text.lastIndexOf(":");
    if (text.slice(idx + 1) !== "443") return { ok: false, reason: "Only port 443 allowed." };
    host = text.slice(0, idx);
  }
  const fqdn = host.replace(/\.+$/, "").toLowerCase();
  if (!fqdn || fqdn.length > 253 || fqdn === "localhost" || FORBIDDEN.some((s) => fqdn.endsWith(s))) {
    return { ok: false, reason: "Local or invalid hostname." };
  }
  if (fqdn.includes("[") || fqdn.includes("]") || IPV4_RE.test(fqdn) || fqdn.includes(":")) {
    return { ok: false, reason: "Direct IP literals forbidden." };
  }
  const labels = fqdn.split(".");
  if (labels.length < 2 || /^\d+$/.test(labels[labels.length - 1] ?? "") || !labels.every((l) => LABEL_RE.test(l))) {
    return { ok: false, reason: "Public multi-label FQDN required." };
  }
  return { ok: true, domain: fqdn };
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function signBackend(secret: string, ts: string, path: string, bodyText: string): Promise<string> {
  const digest = toHex(await crypto.subtle.digest("SHA-256", ENC.encode(bodyText)));
  const key = await crypto.subtle.importKey("raw", ENC.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, ENC.encode(`${ts}.POST.${path}.${digest}`)));
}

async function checkAnonLimit(req: Request, limiter: PqcRateLimiter | undefined, nowMs: number): Promise<Response | null> {
  const ip = req.headers.get("cf-connecting-ip")?.trim() || "127.0.0.1";
  const key = `statute_pqc:${ip}`;
  let allowed = true;
  if (limiter) {
    allowed = (await limiter.limit({ key })).success;
  } else {
    const cur = buckets.get(key);
    if (!cur || nowMs >= cur.resetAtMs) buckets.set(key, { count: 1, resetAtMs: nowMs + 60_000 });
    else if (cur.count >= 5) allowed = false;
    else cur.count += 1;
  }
  return allowed ? null : jsonRes({ error: "RATE_LIMIT_EXCEEDED", retry_after_sec: 60 }, 429, { "retry-after": "60" });
}

async function forward(env: PqcProxyEnv, path: "/internal/v1/probe" | "/internal/v1/cbom" | "/internal/v1/brief", payload: Record<string, unknown>, fetchFn: PqcFetchLike, nowSec: number): Promise<Response> {
  const base = env.PROBE_BACKEND_URL?.trim().replace(/\/+$/, "");
  const secret = env.PROBE_BACKEND_HMAC_SECRET?.trim();
  if (!base || !secret) return jsonRes({ error: "PROBE_BACKEND_NOT_CONFIGURED" }, 503);
  const bodyText = JSON.stringify(payload);
  const ts = String(nowSec);
  const sig = await signBackend(secret, ts, path, bodyText);
  try {
    const res = await fetchFn(`${base}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8", "x-kavach-timestamp": ts, "x-kavach-signature": sig },
      body: bodyText,
    });
    return res.status >= 500 ? jsonRes({ error: "PROBE_BACKEND_UNAVAILABLE" }, 502) : res;
  } catch {
    return jsonRes({ error: "PROBE_BACKEND_UNAVAILABLE" }, 502);
  }
}

export async function handlePqcProxy(
  request: Request,
  path: string,
  env: PqcProxyEnv,
  canonicalResourceUri: string,
  verifier: TokenVerifier,
  nowEpochSec: number,
  fetchFn: PqcFetchLike = (i, init) => fetch(i, init),
): Promise<Response> {
  const hasAuthHeader = Boolean(request.headers.get("authorization")?.trim());
  let authenticated = false;
  if (hasAuthHeader) {
    const authRes = await authenticateBearerRequest(request, canonicalResourceUri, verifier, nowEpochSec);
    if (!authRes.ok) return authRes.response;
    authenticated = true;
  }

  if (path === "/api/v1/pqc/cbom" || path === "/api/v1/pqc/brief") {
    if (!authenticated) return jsonRes({ error: "SIGN_IN_REQUIRED" }, 401);
  } else if (!authenticated) {
    const limited = await checkAnonLimit(request, env.PQC_LIMITER, nowEpochSec * 1000);
    if (limited) return limited;
  }

  const rawText = await request.text();
  if (ENC.encode(rawText).byteLength > 128 * 1024) return jsonRes({ error: "PAYLOAD_TOO_LARGE" }, 413);
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return jsonRes({ error: "INVALID_JSON" }, 400);
    data = parsed as Record<string, unknown>;
  } catch {
    return jsonRes({ error: "INVALID_JSON" }, 400);
  }

  if (path === "/api/v1/pqc/cbom") return forward(env, "/internal/v1/cbom", data, fetchFn, nowEpochSec);
  if (path === "/api/v1/pqc/brief") {
    if (typeof data.domain === "string" && data.domain.trim()) {
      const check = prevalidateFqdn(data.domain);
      if (!check.ok) return jsonRes({ error: "TARGET_REJECTED", reason: check.reason }, 400);
      data.domain = check.domain;
    }
    return forward(env, "/internal/v1/brief", data, fetchFn, nowEpochSec);
  }

  const check = prevalidateFqdn(data.domain);
  if (!check.ok) return jsonRes({ error: "TARGET_REJECTED", reason: check.reason }, 400);
  const res = await forward(env, "/internal/v1/probe", { domain: check.domain }, fetchFn, nowEpochSec);
  if (!res.ok) return res;
  const full = (await res.json()) as Record<string, unknown>;
  if (authenticated) return jsonRes(full, 200);
  return jsonRes({
    preview_locked: true,
    domain: full.domain ?? check.domain,
    score: full.score ?? 0,
    grade: full.grade ?? "F",
    hndl_risk_tier: full.hndl_risk_tier ?? "CRITICAL",
    mlkem768_supported: Boolean(full.mlkem768_supported),
    tls_version: full.tls_version ?? "unknown",
    upgrade_cta: "Sign in with Google above to unlock full X.509/CBOM diagnostics and CNSA 2.0 / DPDP brief export.",
  }, 200);
}
