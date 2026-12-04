// pqc-scan: ignore-file
import { beforeEach, describe, expect, it } from "vitest";
import { resetPqcFallbackLimiter } from "../edge/src/diagnostic/pqcProxy.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database } from "./helpers/mockD1.js";

const JWT_SECRET = "test-statute-pqc-jwt-secret";
const CANONICAL_URI = "https://statute.srigenmedia.com/mcp";
const NOW_ISO = "2026-12-04T03:00:00Z";
const NOW_SEC = Math.floor(Date.parse(NOW_ISO) / 1000);
const ENC = new TextEncoder();

function b64u(raw: string | Uint8Array): string {
  const bytes = typeof raw === "string" ? ENC.encode(raw) : raw;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function mintBearer(): Promise<string> {
  const h = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = b64u(JSON.stringify({ sub: "t_1", tenant_id: "t_1", aud: CANONICAL_URI, scopes: ["statute:read"], iat: NOW_SEC, exp: NOW_SEC + 3600 }));
  const key = await crypto.subtle.importKey("raw", ENC.encode(JWT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, ENC.encode(`${h}.${p}`));
  return `${h}.${p}.${b64u(new Uint8Array(sig))}`;
}

function makeEnv(): WorkerEnv {
  return {
    STATUTE_DB: createMockD1Database(),
    OAUTH_JWT_SECRET: JWT_SECRET,
    CANONICAL_RESOURCE_URI: CANONICAL_URI,
    GOOGLE_CLIENT_ID: "test-google-client-id",
    PROBE_BACKEND_URL: "https://probe.internal.test",
    PROBE_BACKEND_HMAC_SECRET: "kavach-vector-secret",
  };
}

describe("BharatStatute /pqc integrated route", () => {
  beforeEach(() => resetPqcFallbackLimiter());

  it("serves GET /pqc and links /diagnostic <-> /pqc", async () => {
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const env = makeEnv();
    const rp = await worker.fetch(new Request("https://statute.srigenmedia.com/pqc"), env);
    expect(rp.status).toBe(200);
    expect(await rp.text()).toContain("X25519MLKEM768");

    const rd = await worker.fetch(new Request("https://statute.srigenmedia.com/diagnostic"), env);
    expect(rd.status).toBe(200);
    expect(await rd.text()).toContain('href="/pqc"');
  });

  it("redacts unauth /api/v1/pqc/probe teaser, blocks SSRF 400, enforces 429 burst cap, and requires auth for cbom/brief", async () => {
    let sawSig = "";
    const worker = createWorkerHandler({
      nowIsoUtc: () => NOW_ISO,
      fetchFn: async (_url, init) => {
        const hdrs = (init?.headers ?? {}) as Record<string, string>;
        sawSig = hdrs["x-kavach-signature"] ?? "";
        return new Response(JSON.stringify({
          domain: "cloudflare.com",
          score: 90,
          grade: "A",
          hndl_risk_tier: "LOW",
          mlkem768_supported: true,
          tls_version: "TLSv1.3",
          determination_sha256: "secret-digest",
          certificate: { valid: true },
          remediation: ["Set HSTS"],
        }), { status: 200 });
      },
    });
    const env = makeEnv();

    const r1 = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/pqc/probe", {
      method: "POST",
      headers: { "cf-connecting-ip": "203.0.113.5" },
      body: JSON.stringify({ domain: "cloudflare.com" }),
    }), env);
    expect(r1.status).toBe(200);
    expect(sawSig.length).toBe(64);
    const teaser = await r1.json() as Record<string, unknown>;
    expect(teaser.preview_locked).toBe(true);
    expect(teaser).not.toHaveProperty("determination_sha256");

    const rSsrf = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/pqc/probe", {
      method: "POST",
      headers: { "cf-connecting-ip": "203.0.113.6" },
      body: JSON.stringify({ domain: "169.254.169.254" }),
    }), env);
    expect(rSsrf.status).toBe(400);

    const rCbom = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/pqc/cbom", {
      method: "POST",
      body: JSON.stringify({ content: "RSA" }),
    }), env);
    expect(rCbom.status).toBe(401);

    for (let i = 0; i < 4; i += 1) {
      await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/pqc/probe", {
        method: "POST",
        headers: { "cf-connecting-ip": "203.0.113.5" },
        body: JSON.stringify({ domain: "cloudflare.com" }),
      }), env);
    }
    const r429 = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/pqc/probe", {
      method: "POST",
      headers: { "cf-connecting-ip": "203.0.113.5" },
      body: JSON.stringify({ domain: "cloudflare.com" }),
    }), env);
    expect(r429.status).toBe(429);

    const token = await mintBearer();
    const rFull = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/pqc/probe", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ domain: "cloudflare.com" }),
    }), env);
    expect(rFull.status).toBe(200);
    expect((await rFull.json() as Record<string, unknown>).determination_sha256).toBe("secret-digest");
  });
});
