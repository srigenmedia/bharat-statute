import { describe, expect, it } from "vitest";
import { computeRazorpaySignatureHex } from "../edge/src/billing/razorpayWebhook.js";
import { GENESIS_RECEIPT_HASH } from "../edge/src/billing/ledgerStore.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database, signTestJwtHs256 } from "./helpers/mockD1.js";

const JWT_SECRET = "test-oauth-jwt-secret-statute";
const RZP_SECRET = "test-rzp-webhook-secret";
const CANONICAL_RESOURCE = "https://statute.srigenmedia.com/mcp";

function makeEnv(db = createMockD1Database(), overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    STATUTE_DB: db, X402_CRYPTO_ENABLED: "false", CANONICAL_RESOURCE_URI: CANONICAL_RESOURCE,
    OVERAGE_402_PORTAL_URL: "https://statute.srigenmedia.com/#pricing", OAUTH_JWT_SECRET: JWT_SECRET,
    RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: "rzp_test_secret",
    RAZORPAY_WEBHOOK_SECRET: RZP_SECRET, PAYPAL_WEBHOOK_ID: "WH-TEST-123", PAYPAL_CLIENT_ID: "pp-client-test",
    PAYPAL_CLIENT_SECRET: "pp-secret-test", ...overrides,
  };
}

function mcpReq(method: string, params?: Record<string, unknown>, token?: string): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request(CANONICAL_RESOURCE, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
}

describe("BharatStatute Week 2 Edge Billing, OAuth 2.1, 402 & ui:// MCP Apps", () => {
  it("serves public landing, 4 policy pages, health, OAuth metadata & glama.json with security headers", async () => {
    const db = createMockD1Database();
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-11-23T05:00:00Z" });
    const env = makeEnv(db);

    for (const path of ["/", "/terms", "/privacy", "/refund", "/contact", "/health", "/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp", "/.well-known/glama.json"]) {
      const res = await worker.fetch(new Request(`https://statute.srigenmedia.com${path}`), env);
      expect(res.status).toBe(200);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("x-frame-options")).toBe("DENY");
    }

    const landingHtml = await (await worker.fetch(new Request("https://statute.srigenmedia.com/"), env)).text();
    expect(landingHtml).toContain("18% GST");
    expect(landingHtml).toContain("SAC 998315");
    expect(landingHtml).toContain("0% LUT");
    expect(landingHtml).toContain("P0802");
    expect(landingHtml).toContain("/terms");
    expect(landingHtml).toContain("/refund");

    const refundHtml = await (await worker.fetch(new Request("https://statute.srigenmedia.com/refund"), env)).text();
    expect(refundHtml).toContain("SriGenMedia");
    expect(refundHtml).toContain("srikant@srigenmedia.com");
    expect(refundHtml).toContain("5-7 business days");

    const meta = (await (await worker.fetch(new Request("https://statute.srigenmedia.com/.well-known/oauth-protected-resource"), env)).json()) as Record<string, unknown>;
    expect(meta.resource).toBe(CANONICAL_RESOURCE);
    expect(meta.client_id_metadata_document_supported).toBe(true);
  });

  it("enforces RFC 8707 OAuth 401 WWW-Authenticate, 402 overage handoff, and unauth ui:// discovery", async () => {
    const db = createMockD1Database();
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-11-23T05:00:00Z" });
    const env = makeEnv(db);

    const listToolsRes = await worker.fetch(mcpReq("tools/list"), env);
    expect(listToolsRes.status).toBe(200);
    const listToolsJson = (await listToolsRes.json()) as { result: { tools: { name: string; _meta?: { ui?: { resourceUri: string } } }[] } };
    const breachTool = listToolsJson.result.tools.find((t) => t.name === "statute_compute_breach_deadlines");
    expect(breachTool?._meta?.ui?.resourceUri).toBe("ui://bharat-statute/breach-countdown-card");

    const resRead = await worker.fetch(mcpReq("resources/read", { uri: "ui://bharat-statute/breach-countdown-card" }), env);
    const resReadJson = (await resRead.json()) as { result: { contents: { mimeType: string; text: string }[] } };
    expect(resReadJson.result.contents[0]?.mimeType).toBe("text/html;profile=mcp-app");
    expect(resReadJson.result.contents[0]?.text).toContain("default-src 'none'");
    expect(resReadJson.result.contents[0]?.text).not.toMatch(/<script[^>]+src=/i);
    expect((await (await worker.fetch(mcpReq("prompts/list"), env)).json()) as Record<string, unknown>).toMatchObject({ result: { prompts: [] } });

    const unauthCall = await worker.fetch(mcpReq("tools/call", { name: "statute_compute_breach_deadlines", arguments: {} }), env);
    expect(unauthCall.status).toBe(401);
    expect(unauthCall.headers.get("www-authenticate")).toBe('Bearer resource_metadata="https://statute.srigenmedia.com/.well-known/oauth-protected-resource"');

    const wrongAudToken = await signTestJwtHs256({ sub: "u1", tenant_id: "t-1", scopes: ["statute:read"], aud: "https://other.example/mcp", exp: 1900000000 }, JWT_SECRET);
    const wrongAudCall = await worker.fetch(mcpReq("tools/call", { name: "statute_compute_breach_deadlines", arguments: {} }, wrongAudToken), env);
    expect(wrongAudCall.status).toBe(401);

    const validToken = await signTestJwtHs256({ sub: "u1", tenant_id: "t-unpaid", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);
    const unpaidCall = await worker.fetch(mcpReq("tools/call", { name: "statute_compute_breach_deadlines", arguments: {} }, validToken), env);
    expect(unpaidCall.status).toBe(402);
    expect(unpaidCall.headers.get("payment-required")).toContain("SRG-COMPUTE-UNIT-V1");
    const unpaidBody = (await unpaidCall.json()) as { compute_unit_sku: string; overage_portal_url: string };
    expect(unpaidBody.compute_unit_sku).toBe("SRG-COMPUTE-UNIT-V1");
    expect(unpaidBody.overage_portal_url).toBe("https://statute.srigenmedia.com/#pricing");
  });

  it("rejects checkout price/plan tampering, fails closed on missing secrets or 502, and creates hosted Razorpay/PayPal URLs", async () => {
    const db = createMockD1Database();
    let failUpstream = false;
    let lastRzpBody: Record<string, unknown> = {};
    const worker = createWorkerHandler({
      nowIsoUtc: () => "2026-11-23T05:00:00Z",
      fetchFn: async (url, init) => {
        if (failUpstream) return new Response("upstream down", { status: 500 });
        if (url === "https://api-m.paypal.com/v1/oauth2/token") return new Response(JSON.stringify({ access_token: "pp-tok-1" }), { status: 200 });
        if (url === "https://api-m.paypal.com/v1/billing/subscriptions") {
          return new Response(JSON.stringify({ id: "I-PP-CHK-1", links: [{ rel: "approve", href: "https://www.paypal.com/webapps/billing/subscriptions?ba_token=BA-1" }] }), { status: 201 });
        }
        if (url === "https://api.razorpay.com/v1/subscriptions") {
          lastRzpBody = JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>;
          return new Response(JSON.stringify({ id: "sub_rzp_chk_1", short_url: "https://rzp.io/rzp/statuteChk1" }), { status: 200 });
        }
        return new Response("unexpected url", { status: 500 });
      },
    });
    const env = makeEnv(db);
    const token = await signTestJwtHs256({ sub: "u1", tenant_id: "t-chk", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);
    const postChk = (rail: "razorpay" | "paypal", body: Record<string, unknown>, customEnv = env) =>
      worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/billing/checkout/${rail}`, {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "Idempotency-Key": "idemp-statute-1" },
        body: JSON.stringify(body),
      }), customEnv);

    expect((await postChk("razorpay", { tier_id: "fiduciary_core", currency: "INR", client_amount_minor: 100 })).status).toBe(400);
    expect((await postChk("razorpay", { tier_id: "starter_ca", currency: "INR", plan_id: "plan_evil" })).status).toBe(400);
    expect((await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/billing/entitlement?tenant_id=t-other", { headers: { authorization: `Bearer ${token}` } }), env)).status).toBe(403);

    const noRzp = await postChk("razorpay", { tier_id: "starter_ca", currency: "INR" }, makeEnv(db, { RAZORPAY_KEY_ID: "" }));
    expect(noRzp.status).toBe(503);
    expect(((await noRzp.json()) as { error: string }).error).toBe("GATEWAY_SECRETS_MISSING");
    const noPp = await postChk("paypal", { tier_id: "starter_ca", currency: "USD" }, makeEnv(db, { PAYPAL_CLIENT_SECRET: "" }));
    expect(noPp.status).toBe(503);
    expect(((await noPp.json()) as { error: string }).error).toBe("GATEWAY_SECRETS_MISSING");

    failUpstream = true;
    expect((await postChk("razorpay", { tier_id: "starter_ca", currency: "INR" })).status).toBe(502);
    expect((await postChk("paypal", { tier_id: "starter_ca", currency: "USD" })).status).toBe(502);
    failUpstream = false;

    const ppRes = await postChk("paypal", { tier_id: "starter_ca", currency: "USD" });
    expect(ppRes.status).toBe(200);
    const ppBody = (await ppRes.json()) as { entitlement_activated: boolean; checkout_url: string; subscription_id: string; checkout_metadata: { custom_id: string }; quote: { pricing: { total_minor: number } } };
    expect(ppBody.entitlement_activated).toBe(false);
    expect(ppBody.checkout_url).toBe("https://www.paypal.com/webapps/billing/subscriptions?ba_token=BA-1");
    expect(ppBody.subscription_id).toBe("I-PP-CHK-1");
    expect(ppBody.checkout_metadata.custom_id).toBe("t-chk|starter_ca");
    expect(ppBody.quote.pricing.total_minor).toBe(9900);

    const rzpRes = await postChk("razorpay", { tier_id: "pilot_30d", currency: "INR" });
    expect(rzpRes.status).toBe(200);
    const rzpBody = (await rzpRes.json()) as { entitlement_activated: boolean; checkout_url: string; subscription_id: string };
    expect(rzpBody.entitlement_activated).toBe(false);
    expect(rzpBody.checkout_url).toBe("https://rzp.io/rzp/statuteChk1");
    expect(rzpBody.subscription_id).toBe("sub_rzp_chk_1");
    expect(lastRzpBody.total_count).toBe(1);
    expect(lastRzpBody.notes).toMatchObject({ tenant_id: "t-chk", tier_id: "pilot_30d" });
    expect(db.entitlements.get("t-chk")).toBeUndefined();
  });

  it("verifies Razorpay HMAC & PayPal cert-pinned postback, chains GENESIS_0000 ledger, dedups replays, and triggers 402 at quota limit", async () => {
    const db = createMockD1Database();
    let paypalVerifyCalls = 0;
    const worker = createWorkerHandler({
      nowIsoUtc: () => "2026-11-23T05:10:00Z",
      fetchFn: async (url) => {
        paypalVerifyCalls += 1;
        expect(url).toBe("https://api-m.paypal.com/v1/notifications/verify-webhook-signature");
        return new Response(JSON.stringify({ verification_status: "SUCCESS" }), { status: 200 });
      },
    });
    const env = makeEnv(db);

    const rzpBody = JSON.stringify({
      event: "subscription.activated",
      payload: { subscription: { entity: { id: "sub_rzp_1", current_end: 1800000000, notes: { tenant_id: "t-in", tier_id: "fiduciary_core" } } } },
    });
    const badRzp = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/webhooks/razorpay", { method: "POST", headers: { "x-razorpay-signature": "deadbeef" }, body: rzpBody }), env);
    expect(badRzp.status).toBe(401);

    const sig = await computeRazorpaySignatureHex(RZP_SECRET, rzpBody);
    const rzpReq = (): Request => new Request("https://statute.srigenmedia.com/api/v1/webhooks/razorpay", { method: "POST", headers: { "x-razorpay-signature": sig, "x-razorpay-event-id": "evt_rzp_1" }, body: rzpBody });
    expect((await worker.fetch(rzpReq(), env)).status).toBe(200);
    const rzpDup = (await (await worker.fetch(rzpReq(), env)).json()) as { deduplicated?: boolean };
    expect(rzpDup.deduplicated).toBe(true);
    expect(db.ledger).toHaveLength(1);
    expect(db.ledger[0]?.prev_receipt_hash).toBe(GENESIS_RECEIPT_HASH);
    expect(db.ledger[0]?.tax_regime).toBe("18% GST");
    expect(db.ledger[0]?.sac_or_purpose_code).toBe("SAC 998315");

    const ppBody = JSON.stringify({ id: "WH-PP-1", event_type: "BILLING.SUBSCRIPTION.ACTIVATED", resource: { id: "I-PP-1", custom_id: "t-us|starter_ca" } });
    const missingHdrPp = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/webhooks/paypal", { method: "POST", body: ppBody }), env);
    expect(missingHdrPp.status).toBe(401);
    expect(((await missingHdrPp.json()) as { error: string }).error).toBe("MISSING_PAYPAL_WEBHOOK_HEADERS");

    const basePpHeaders = {
      "paypal-transmission-id": "tx-1",
      "paypal-transmission-time": "2026-11-23T05:10:00Z",
      "paypal-transmission-sig": "sig-1",
      "paypal-auth-algo": "SHA256withRSA",
    };
    const spoofedCertPp = await worker.fetch(
      new Request("https://statute.srigenmedia.com/api/v1/webhooks/paypal", { method: "POST", headers: { ...basePpHeaders, "paypal-cert-url": "https://evil.attacker.test/cert.pem" }, body: ppBody }),
      env,
    );
    expect(spoofedCertPp.status).toBe(401);
    expect(paypalVerifyCalls).toBe(0);

    const ppReq = (): Request =>
      new Request("https://statute.srigenmedia.com/api/v1/webhooks/paypal", { method: "POST", headers: { ...basePpHeaders, "paypal-cert-url": "https://api-m.paypal.com/v1/notifications/certs/CERT-1" }, body: ppBody });
    expect((await worker.fetch(ppReq(), env)).status).toBe(200);
    const ppDup = (await (await worker.fetch(ppReq(), env)).json()) as { deduplicated?: boolean };
    expect(ppDup.deduplicated).toBe(true);
    expect(db.ledger).toHaveLength(2);
    expect(db.ledger[1]?.prev_receipt_hash).toBe(db.ledger[0]?.receipt_hash);
    expect(db.ledger[1]?.tax_regime).toContain("0% Export LUT");
    expect(db.ledger[1]?.sac_or_purpose_code).toBe("P0802");

    const entUs = db.entitlements.get("t-us");
    if (entUs) entUs.calls_used = entUs.monthly_call_limit - 1;
    const tokenUs = await signTestJwtHs256({ sub: "u-us", tenant_id: "t-us", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);
    const callArgs = { incident_discovered_iso_utc: "2026-11-23T04:57:06Z", involves_personal_data: true, cert_in_reportable_category: true, affected_principals_in_india: true };
    const passCall = await worker.fetch(mcpReq("tools/call", { name: "statute_compute_breach_deadlines", arguments: callArgs }, tokenUs), env);
    expect(passCall.status).toBe(200);
    const limitCall = await worker.fetch(mcpReq("tools/call", { name: "statute_compute_breach_deadlines", arguments: callArgs }, tokenUs), env);
    expect(limitCall.status).toBe(402);

    const entGet = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/billing/entitlement", { headers: { authorization: `Bearer ${tokenUs}` } }), env);
    expect(entGet.status).toBe(200);
    expect(((await entGet.json()) as { entitlement: { calls_remaining: number } }).entitlement.calls_remaining).toBe(0);

    const unboundRzp = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/webhooks/razorpay", { method: "POST", body: rzpBody }), makeEnv(db, { RAZORPAY_WEBHOOK_SECRET: "" }));
    expect(unboundRzp.status).toBe(503);
    const unboundPp = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/webhooks/paypal", { method: "POST", headers: { ...basePpHeaders, "paypal-cert-url": "https://api.paypal.com/cert" }, body: ppBody }), makeEnv(db, { PAYPAL_WEBHOOK_ID: "" }));
    expect(unboundPp.status).toBe(503);

    const ppCancelBody = JSON.stringify({ id: "WH-PP-CANCEL", event_type: "BILLING.SUBSCRIPTION.CANCELLED", resource: { id: "I-PP-1", custom_id: "t-us|starter_ca" } });
    const ppCancelRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/webhooks/paypal", { method: "POST", headers: { ...basePpHeaders, "paypal-cert-url": "https://api.paypal.com/cert" }, body: ppCancelBody }), env);
    expect(ppCancelRes.status).toBe(200);
    expect(db.entitlements.get("t-us")?.status).toBe("cancelled");
  });
});
