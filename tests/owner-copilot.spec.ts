import { describe, expect, it } from "vitest";
import { GOOGLE_JWKS_URL } from "../edge/src/auth/googleOidc.js";
import { sha256HexWeb } from "../edge/src/billing/ledgerStore.js";
import { type CopilotHubBinding } from "../edge/src/ownerCopilot.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database } from "./helpers/mockD1.js";

const JWT_SECRET = "test-oauth-jwt-secret-statute";
const BRIDGE_SECRET = "test-bridge-hmac-secret-statute";
const CANONICAL_RESOURCE = "https://statute.srigenmedia.com/mcp";
const GOOGLE_CLIENT_ID = "881404917699-1ebhr621t0068i9uqj19tdd0g935936s.apps.googleusercontent.com";
const OWNER_EMAIL = "srikant@srigenmedia.com";
const NOW_ISO = "2026-12-05T12:00:00Z";
const NOW_EPOCH_SEC = Math.floor(Date.parse(NOW_ISO) / 1000);
const TEXT_ENCODER = new TextEncoder();

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? TEXT_ENCODER.encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function mintHs256(claims: Record<string, unknown>): Promise<string> {
  const hSeg = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const pSeg = toBase64Url(JSON.stringify(claims));
  const key = await crypto.subtle.importKey("raw", TEXT_ENCODER.encode(JWT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, TEXT_ENCODER.encode(`${hSeg}.${pSeg}`));
  return `${hSeg}.${pSeg}.${toBase64Url(new Uint8Array(sig))}`;
}

async function generateRsaKey(kid: string) {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as Record<string, unknown>;
  return { privateKey: pair.privateKey, pubJwk: { ...jwk, kid, use: "sig", alg: "RS256" } };
}

async function signRs256(claims: Record<string, unknown>, privateKey: CryptoKey, kid: string): Promise<string> {
  const hSeg = toBase64Url(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const pSeg = toBase64Url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, TEXT_ENCODER.encode(`${hSeg}.${pSeg}`));
  return `${hSeg}.${pSeg}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyBridgeSignature(req: Request, secret: string): Promise<{ ok: boolean; rawBody: string; pathname: string }> {
  const caller = req.headers.get("x-copilot-caller") ?? "";
  const ts = req.headers.get("x-copilot-ts") ?? "";
  const nonce = req.headers.get("x-copilot-nonce") ?? "";
  const owner = req.headers.get("x-copilot-owner") ?? "";
  const bridge = req.headers.get("x-copilot-bridge") ?? "";
  const rawBody = req.method === "POST" ? await req.text() : "";
  const pathname = new URL(req.url).pathname;
  const bodyHash = await sha256HexWeb(rawBody);
  const canonical = `${caller}\n${ts}\n${nonce}\n${owner}\n${req.method.toUpperCase()}\n${pathname}\n${bodyHash}`;
  const key = await crypto.subtle.importKey("raw", TEXT_ENCODER.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sigBytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, TEXT_ENCODER.encode(canonical)));
  let hex = "";
  for (const b of sigBytes) hex += b.toString(16).padStart(2, "0");
  return { ok: caller === "bharat-statute-edge" && owner === OWNER_EMAIL && bridge === `v1=${hex}`, rawBody, pathname };
}

function makeEnv(hub?: CopilotHubBinding, overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    STATUTE_DB: createMockD1Database(),
    CANONICAL_RESOURCE_URI: CANONICAL_RESOURCE,
    OAUTH_JWT_SECRET: JWT_SECRET,
    GOOGLE_CLIENT_ID,
    COPILOT_HUB: hub,
    COPILOT_BRIDGE_HMAC_SECRET: BRIDGE_SECRET,
    ...overrides,
  };
}

describe("BharatStatute Owner Copilot Bridge", () => {
  it("returns 404 no-store with zero hint headers for anonymous, non-owner, and unverified callers", async () => {
    const { privateKey, pubJwk } = await generateRsaKey("kid-owner");
    const worker = createWorkerHandler({
      nowIsoUtc: () => NOW_ISO,
      fetchFn: async (url) => {
        expect(url).toBe(GOOGLE_JWKS_URL);
        return new Response(JSON.stringify({ keys: [pubJwk] }), { status: 200, headers: { "content-type": "application/json" } });
      },
    });
    const hubCalls: string[] = [];
    const env = makeEnv({ fetch: async (req) => { hubCalls.push(String(req)); return new Response("{}"); } });

    const nonOwnerHs = await mintHs256({ sub: "t_other", tenant_id: "t_other", email: "other@firm.in", email_verified: true, aud: CANONICAL_RESOURCE, exp: NOW_EPOCH_SEC + 600 });
    const unverifiedFalseHs = await mintHs256({ sub: "t_own", tenant_id: "t_own", email: OWNER_EMAIL, email_verified: false, aud: CANONICAL_RESOURCE, exp: NOW_EPOCH_SEC + 600 });
    const unverifiedStrHs = await mintHs256({ sub: "t_own", tenant_id: "t_own", email: OWNER_EMAIL, email_verified: "true", aud: CANONICAL_RESOURCE, exp: NOW_EPOCH_SEC + 600 });
    const missingVerifiedHs = await mintHs256({ sub: "t_own", tenant_id: "t_own", email: OWNER_EMAIL, aud: CANONICAL_RESOURCE, exp: NOW_EPOCH_SEC + 600 });
    const nonOwnerOidc = await signRs256({ iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: "other@firm.in", email_verified: true }, privateKey, "kid-owner");
    const unverifiedOidc = await signRs256({ iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: OWNER_EMAIL, email_verified: false }, privateKey, "kid-owner");

    const badAuthHeaders = [undefined, `Bearer ${nonOwnerHs}`, `Bearer ${unverifiedFalseHs}`, `Bearer ${unverifiedStrHs}`, `Bearer ${missingVerifiedHs}`, `Bearer ${nonOwnerOidc}`, `Bearer ${unverifiedOidc}`];
    for (const auth of badAuthHeaders) {
      for (const [method, path] of [["GET", "/api/owner/copilot/whoami"], ["GET", "/api/owner/copilot/usage"], ["POST", "/api/owner/copilot/ground"], ["GET", "/assets/owner-copilot.js"]] as const) {
        const res = await worker.fetch(new Request(`https://statute.srigenmedia.com${path}`, {
          method,
          headers: auth ? { authorization: auth, "content-type": "application/json" } : {},
          body: method === "POST" ? JSON.stringify({ appId: "bharat-statute", query: "test" }) : undefined,
        }), env);
        expect(res.status).toBe(404);
        expect(res.headers.get("cache-control")).toBe("no-store");
        expect(res.headers.get("www-authenticate")).toBeNull();
        expect(res.headers.get("x-copilot-caller")).toBeNull();
        expect(await res.json()).toEqual({ ok: false });
      }
    }
    const landingHtml = await (await worker.fetch(new Request("https://statute.srigenmedia.com/"), env)).text();
    expect(landingHtml).not.toContain("/assets/owner-copilot.js");
    expect(hubCalls).toHaveLength(0);
  });

  it("returns 503 COPILOT_HUB_UNCONFIGURED when binding or HMAC secret is missing for verified owner", async () => {
    const ownerHs = await mintHs256({ sub: "t_own", tenant_id: "t_own", email: OWNER_EMAIL, email_verified: true, aud: CANONICAL_RESOURCE, exp: NOW_EPOCH_SEC + 600 });
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });

    for (const overrides of [{ COPILOT_HUB: undefined }, { COPILOT_BRIDGE_HMAC_SECRET: "" }]) {
      const env = makeEnv({ fetch: async () => new Response("{}") }, overrides);
      const res = await worker.fetch(new Request("https://statute.srigenmedia.com/api/owner/copilot/whoami", {
        headers: { authorization: `Bearer ${ownerHs}` },
      }), env);
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ ok: false, code: "COPILOT_HUB_UNCONFIGURED" });
    }
  });

  it("serves whoami 200, verifies outbound HMAC bridge headers, enforces appId 403, and serves owner script", async () => {
    const { privateKey, pubJwk } = await generateRsaKey("kid-own-2");
    const recorded: Array<{ ok: boolean; rawBody: string; pathname: string; url: string }> = [];
    const hub: CopilotHubBinding = {
      async fetch(input) {
        const req = typeof input === "string" ? new Request(input) : input;
        const check = await verifyBridgeSignature(req, BRIDGE_SECRET);
        recorded.push({ ...check, url: req.url });
        return new Response(JSON.stringify({ ok: true, used: 12, limit: 500, remaining: 488 }), { status: 200, headers: { "content-type": "application/json" } });
      },
    };
    const worker = createWorkerHandler({
      nowIsoUtc: () => NOW_ISO,
      fetchFn: async () => new Response(JSON.stringify({ keys: [pubJwk] }), { status: 200, headers: { "content-type": "application/json" } }),
    });
    const env = makeEnv(hub);

    const oidcToken = await signRs256({ iss: "https://accounts.google.com", aud: GOOGLE_CLIENT_ID, exp: NOW_EPOCH_SEC + 600, email: "Srikant@SriGenMedia.com", email_verified: true }, privateKey, "kid-own-2");
    const loginRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/auth/google", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id_token: oidcToken }),
    }), env);
    expect(loginRes.status).toBe(200);
    const session = (await loginRes.json()) as { token: string; owner_copilot?: boolean; owner_copilot_src?: string };
    expect(session.owner_copilot).toBe(true);
    expect(session.owner_copilot_src).toBe("/assets/owner-copilot.js");

    const whoRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/owner/copilot/whoami", {
      headers: { authorization: `Bearer ${session.token}` },
    }), env);
    expect(whoRes.status).toBe(200);
    expect(await whoRes.json()).toEqual({ ok: true, enabled: true, owner: OWNER_EMAIL, appIds: ["bharat-statute"] });

    const usageRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/owner/copilot/usage", {
      headers: { authorization: `Bearer ${oidcToken}` },
    }), env);
    expect(usageRes.status).toBe(200);
    expect(recorded[0]).toMatchObject({ ok: true, pathname: "/api/internal/copilot/usage" });
    expect(recorded[0]?.url).toBe("https://copilot-hub.internal/api/internal/copilot/usage?appId=bharat-statute");

    const badScope = await worker.fetch(new Request("https://statute.srigenmedia.com/api/owner/copilot/ground", {
      method: "POST",
      headers: { authorization: `Bearer ${session.token}`, "content-type": "application/json" },
      body: JSON.stringify({ appId: "kavach-kya", query: "cross-app" }),
    }), env);
    expect(badScope.status).toBe(403);
    expect(await badScope.json()).toEqual({ ok: false, code: "COPILOT_APP_SCOPE" });
    expect(recorded).toHaveLength(1);

    const groundBody = JSON.stringify({ appId: "bharat-statute", query: "DPDP Rule 7 status" });
    const groundRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/owner/copilot/ground", {
      method: "POST",
      headers: { authorization: `Bearer ${session.token}`, "content-type": "application/json" },
      body: groundBody,
    }), env);
    expect(groundRes.status).toBe(200);
    expect(recorded[1]).toMatchObject({ ok: true, pathname: "/api/internal/copilot/ground", rawBody: groundBody });

    const execBody = JSON.stringify({ appId: "bharat-statute", proposalId: "prop_1", approved: true });
    const execRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/owner/copilot/execute", {
      method: "POST",
      headers: { authorization: `Bearer ${session.token}`, "content-type": "application/json" },
      body: execBody,
    }), env);
    expect(execRes.status).toBe(200);
    expect(recorded[2]).toMatchObject({ ok: true, pathname: "/api/internal/copilot/execute", rawBody: execBody });

    const scriptRes = await worker.fetch(new Request("https://statute.srigenmedia.com/assets/owner-copilot.js", {
      headers: { authorization: `Bearer ${session.token}` },
    }), env);
    expect(scriptRes.status).toBe(200);
    expect(scriptRes.headers.get("content-type")).toContain("javascript");
    expect(await scriptRes.text()).toContain("/api/owner/copilot/whoami");

    const authedLanding = await (await worker.fetch(new Request("https://statute.srigenmedia.com/", {
      headers: { cookie: `__Host-bs_owner=${session.token}` },
    }), env)).text();
    expect(authedLanding).toContain('<script defer src="/assets/owner-copilot.js"></script>');
  });
});
