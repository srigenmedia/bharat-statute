import { describe, expect, it } from "vitest";
import { GOOGLE_JWKS_URL } from "../edge/src/auth/googleOidc.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database } from "./helpers/mockD1.js";

const JWT_SECRET = "test-oauth-jwt-secret-statute";
const CANONICAL_RESOURCE = "https://statute.srigenmedia.com/mcp";
const GOOGLE_CLIENT_ID = "881404917699-1ebhr621t0068i9uqj19tdd0g935936s.apps.googleusercontent.com";
const NOW_ISO = "2026-11-23T12:00:00Z";
const NOW_EPOCH_SEC = Math.floor(Date.parse(NOW_ISO) / 1000);
const TEXT_ENCODER = new TextEncoder();

function makeEnv(db = createMockD1Database(), overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    STATUTE_DB: db,
    X402_CRYPTO_ENABLED: "false",
    CANONICAL_RESOURCE_URI: CANONICAL_RESOURCE,
    OVERAGE_402_PORTAL_URL: "https://statute.srigenmedia.com/#pricing",
    OAUTH_JWT_SECRET: JWT_SECRET,
    GOOGLE_CLIENT_ID,
    ...overrides,
  };
}

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? TEXT_ENCODER.encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeJwtClaims(token: string): Record<string, unknown> {
  const payload = token.split(".")[1] ?? "";
  const norm = payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(payload.length + ((4 - (payload.length % 4)) % 4), "=");
  return JSON.parse(atob(norm)) as Record<string, unknown>;
}

async function generateTestGoogleRsaKey(kid: string) {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as Record<string, unknown>;
  return {
    privateKey: pair.privateKey,
    pubJwk: { ...jwk, kid, use: "sig", alg: "RS256" },
  };
}

async function signRs256Jwt(
  header: Record<string, unknown>,
  claims: Record<string, unknown>,
  privateKey: CryptoKey,
): Promise<string> {
  const hSeg = toBase64Url(JSON.stringify(header));
  const pSeg = toBase64Url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, TEXT_ENCODER.encode(`${hSeg}.${pSeg}`));
  return `${hSeg}.${pSeg}.${toBase64Url(new Uint8Array(sig))}`;
}

describe("BharatStatute Google OIDC Auth Lock & #pricing UI", () => {
  it("fails closed with 403 on unverified raw email POST /api/v1/auth/session and mints no token", async () => {
    const db = createMockD1Database();
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const env = makeEnv(db);

    for (const payload of [{ email: "victim@company.com" }, {}]) {
      const res = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }), env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as { error: string; message: string; token?: string };
      expect(body.error).toBe("EMAIL_AUTH_REQUIRES_VERIFICATION");
      expect(body.message).toBe("Sign in with Google to access your workspace.");
      expect(body.token).toBeUndefined();
    }
    expect(db.entitlements.size).toBe(0);
    expect(db.ledger).toHaveLength(0);
  });

  it("verifies Google OIDC RS256 JWK signature, caches certs via Cache-Control, mints RFC 8707 JWT, and enforces 402", async () => {
    const db = createMockD1Database();
    const { privateKey, pubJwk } = await generateTestGoogleRsaKey("google-kid-1");
    let nowSec = NOW_EPOCH_SEC;
    let jwksFetchCount = 0;

    const worker = createWorkerHandler({
      nowIsoUtc: () => new Date(nowSec * 1000).toISOString(),
      fetchFn: async (url) => {
        expect(url).toBe(GOOGLE_JWKS_URL);
        jwksFetchCount += 1;
        return new Response(JSON.stringify({ keys: [pubJwk] }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" },
        });
      },
    });
    const env = makeEnv(db);

    const token1 = await signRs256Jwt(
      { alg: "RS256", kid: "google-kid-1", typ: "JWT" },
      { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: nowSec + 3600, email: " CTO@Firm.in ", email_verified: true },
      privateKey,
    );
    const gRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/google", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id_token: token1 }),
    }), env);
    expect(gRes.status).toBe(200);
    expect(jwksFetchCount).toBe(1);

    const gBody = (await gRes.json()) as { token: string; tenant_id: string; authenticated: boolean; active: boolean; status: string };
    expect(gBody.authenticated).toBe(true);
    expect(gBody.active).toBe(false);
    expect(gBody.status).toBe("inactive");
    expect(gBody.tenant_id).toMatch(/^t_[a-f0-9]{16}$/);

    const claims = decodeJwtClaims(gBody.token);
    expect(claims.aud).toBe(CANONICAL_RESOURCE);
    expect(claims.sub).toBe(gBody.tenant_id);
    expect(claims.scopes).toEqual(["statute:read"]);

    const entRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/billing/entitlement", {
      headers: { authorization: `Bearer ${gBody.token}` },
    }), env);
    expect(entRes.status).toBe(200);
    expect(((await entRes.json()) as { entitlement: { monthly_call_limit: number } }).entitlement.monthly_call_limit).toBe(0);

    const mcpCall = await worker.fetch(new Request(CANONICAL_RESOURCE, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${gBody.token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "statute_compute_breach_deadlines", arguments: {} } }),
    }), env);
    expect(mcpCall.status).toBe(402);

    // Second request within max-age uses cached JWKS and accepts accounts.google.com on /api/v1/auth/session with id_token.
    const token2 = await signRs256Jwt(
      { alg: "RS256", kid: "google-kid-1" },
      { iss: "accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: nowSec + 7200, email: "cto@firm.in", email_verified: true },
      privateKey,
    );
    const sRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id_token: token2 }),
    }), env);
    expect(sRes.status).toBe(200);
    expect(jwksFetchCount).toBe(1);

    // Advancing clock past max-age refreshes JWKS cache.
    nowSec += 4000;
    const sRes2 = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id_token: token2 }),
    }), env);
    expect(sRes2.status).toBe(200);
    expect(jwksFetchCount).toBe(2);
  });

  it("rejects tampered signatures, unknown keys, wrong aud/iss, expired exp, non-boolean email_verified, and missing secret", async () => {
    const key1 = await generateTestGoogleRsaKey("kid-good");
    const rogueKey = await generateTestGoogleRsaKey("kid-good");
    const worker = createWorkerHandler({
      nowIsoUtc: () => NOW_ISO,
      fetchFn: async () => new Response(JSON.stringify({ keys: [key1.pubJwk] }), {
        status: 200,
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      }),
    });
    const env = makeEnv();
    const postGoogle = (idToken: string, customEnv = env) =>
      worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/google", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id_token: idToken }),
      }), customEnv);

    const validTok = await signRs256Jwt(
      { alg: "RS256", kid: "kid-good" },
      { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: "legit@firm.in", email_verified: true },
      key1.privateKey,
    );
    const [hSeg, , sSeg] = validTok.split(".");
    const tamperedPayload = toBase64Url(JSON.stringify({
      iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: "victim@company.com", email_verified: true,
    }));

    const badTokens: string[] = [
      `${hSeg}.${tamperedPayload}.${sSeg}`,
      await signRs256Jwt({ alg: "RS256", kid: "kid-good" }, { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: "a@b.com", email_verified: true }, rogueKey.privateKey),
      await signRs256Jwt({ alg: "RS256", kid: "kid-good" }, { iss: "https://accounts.google.com", aud: "wrong-aud.apps.googleusercontent.com", exp: NOW_EPOCH_SEC + 600, email: "a@b.com", email_verified: true }, key1.privateKey),
      await signRs256Jwt({ alg: "RS256", kid: "kid-good" }, { iss: "https://evil.example", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: "a@b.com", email_verified: true }, key1.privateKey),
      await signRs256Jwt({ alg: "RS256", kid: "kid-good" }, { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC - 1, email: "a@b.com", email_verified: true }, key1.privateKey),
      await signRs256Jwt({ alg: "RS256", kid: "kid-good" }, { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: "a@b.com", email_verified: false }, key1.privateKey),
      await signRs256Jwt({ alg: "RS256", kid: "kid-good" }, { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: "a@b.com", email_verified: "true" }, key1.privateKey),
      `${toBase64Url(JSON.stringify({ alg: "none", kid: "kid-good" }))}.${tamperedPayload}.`,
    ];

    for (const tok of badTokens) {
      const res = await postGoogle(tok);
      expect(res.status).toBe(401);
      expect(((await res.json()) as { token?: string }).token).toBeUndefined();
    }

    const unboundRes = await postGoogle(validTok, makeEnv(createMockD1Database(), { OAUTH_JWT_SECRET: undefined }));
    expect(unboundRes.status).toBe(503);
  });

  it("renders landing page with Google Sign-In only and without unverified email login form", async () => {
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const html = await (await worker.fetch(new Request("https://statute.srigenmedia.com/"), makeEnv())).text();

    expect(html).toContain('id="pricing"');
    expect(html).toContain('id="google-signin-btn"');
    expect(html).toContain("https://accounts.google.com/gsi/client");
    expect(html).toContain("Subscribe — Razorpay (INR)");
    expect(html).toContain("Subscribe — PayPal (USD)");
    expect(html).toContain("/api/v1/auth/google");
    expect(html).toContain("/api/v1/billing/checkout/");

    expect(html).not.toContain("work-email");
    expect(html).not.toContain("email-signin-btn");
    expect(html).not.toContain("Continue with Work Email");
    expect(html).not.toContain("/api/v1/auth/session");
  });
});
