import { describe, expect, it } from "vitest";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database } from "./helpers/mockD1.js";

const JWT_SECRET = "test-oauth-jwt-secret-statute";
const CANONICAL_RESOURCE = "https://statute.srigenmedia.com/mcp";
const GOOGLE_CLIENT_ID = "881404917699-1ebhr621t0068i9uqj19tdd0g935936s.apps.googleusercontent.com";

function makeEnv(db = createMockD1Database(), overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    STATUTE_DB: db,
    X402_CRYPTO_ENABLED: "false",
    CANONICAL_RESOURCE_URI: CANONICAL_RESOURCE,
    OVERAGE_402_PORTAL_URL: "https://vashishta.srigenmedia.com/402",
    OAUTH_JWT_SECRET: JWT_SECRET,
    GOOGLE_CLIENT_ID,
    ...overrides,
  };
}

function decodeJwtClaims(token: string): Record<string, unknown> {
  const payload = token.split(".")[1] ?? "";
  const norm = payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(payload.length + ((4 - (payload.length % 4)) % 4), "=");
  return JSON.parse(atob(norm)) as Record<string, unknown>;
}

describe("BharatStatute Self-Serve Auth & Direct Pricing Checkout", () => {
  it("mints RFC 8707 JWT on POST /api/v1/auth/session, passes entitlement (active: false), and enforces 402 on tools/call", async () => {
    const db = createMockD1Database();
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-11-23T12:00:00Z" });
    const env = makeEnv(db);
    const sessRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/session", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: " Counsel@AcmeCorp.in " }),
    }), env);
    expect(sessRes.status).toBe(200);
    const sessBody = (await sessRes.json()) as { token: string; tenant_id: string; authenticated: boolean; active: boolean; status: string };
    expect(sessBody.authenticated).toBe(true);
    expect(sessBody.active).toBe(false);
    expect(sessBody.status).toBe("inactive");
    expect(sessBody.tenant_id).toMatch(/^t_[a-f0-9]{16}$/);
    expect(db.entitlements.get(sessBody.tenant_id)).toBeUndefined();

    const claims = decodeJwtClaims(sessBody.token);
    expect(claims.aud).toBe(CANONICAL_RESOURCE);
    expect(claims.sub).toBe(sessBody.tenant_id);
    expect(claims.tenant_id).toBe(sessBody.tenant_id);
    expect(claims.scopes).toEqual(["statute:read"]);

    const entRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/billing/entitlement", {
      headers: { authorization: `Bearer ${sessBody.token}` },
    }), env);
    expect(entRes.status).toBe(200);
    const entBody = (await entRes.json()) as { entitlement: { status: string; monthly_call_limit: number } };
    expect(entBody.entitlement.status).toBe("inactive");
    expect(entBody.entitlement.monthly_call_limit).toBe(0);

    const mcpCall = await worker.fetch(new Request(CANONICAL_RESOURCE, {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${sessBody.token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "statute_compute_breach_deadlines", arguments: {} } }),
    }), env);
    expect(mcpCall.status).toBe(402);
  });

  it("rejects invalid emails with 400 and fails closed with 503 when OAUTH_JWT_SECRET is missing", async () => {
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-11-23T12:00:00Z" });
    const badRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/session", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "not-an-email" }),
    }), makeEnv());
    expect(badRes.status).toBe(400);

    const unboundRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/session", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "founder@company.com" }),
    }), makeEnv(createMockD1Database(), { OAUTH_JWT_SECRET: undefined }));
    expect(unboundRes.status).toBe(503);
  });

  it("verifies Google tokeninfo on POST /api/v1/auth/google and renders #pricing interactive checkout", async () => {
    const worker = createWorkerHandler({
      nowIsoUtc: () => "2026-11-23T12:00:00Z",
      fetchFn: async (url) => {
        expect(url).toContain("https://oauth2.googleapis.com/tokeninfo?id_token=");
        return new Response(JSON.stringify({ aud: GOOGLE_CLIENT_ID, email: "cto@firm.in", email_verified: "true" }), { status: 200 });
      },
    });
    const env = makeEnv();
    const gRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/google", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id_token: "google-id-token-sample" }),
    }), env);
    expect(gRes.status).toBe(200);
    const gBody = (await gRes.json()) as { token: string; active: boolean };
    expect(gBody.active).toBe(false);
    expect(decodeJwtClaims(gBody.token).aud).toBe(CANONICAL_RESOURCE);

    const html = await (await worker.fetch(new Request("https://statute.srigenmedia.com/"), env)).text();
    expect(html).toContain('id="pricing"');
    expect(html).toContain('value="" placeholder="you@company.com"');
    expect(html).toContain("Continue with Work Email");
    expect(html).toContain("Subscribe — Razorpay (INR)");
    expect(html).toContain("Subscribe — PayPal (USD)");
    expect(html).toContain("/api/v1/auth/session");
    expect(html).toContain("/api/v1/billing/checkout/");
  });
});
