import { beforeEach, describe, expect, it } from "vitest";
import { resetAnonymousMcpBurstForTests } from "../edge/src/auth/anonMcpBurst.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database, signTestJwtHs256 } from "./helpers/mockD1.js";

const JWT_SECRET = "test-oauth-jwt-secret-statute";
const CANONICAL_RESOURCE = "https://statute.srigenmedia.com/mcp";
const ALG_NONE_JWT = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJpc3MiOiJodHRwczovL21jcHByb2JlLmludmFsaWQiLCJhdWQiOiJodHRwczovL25vdC10aGUtdGFyZ2V0LmludmFsaWQiLCJzdWIiOiJwcm9iZSJ9.";

function makeEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    STATUTE_DB: createMockD1Database(),
    X402_CRYPTO_ENABLED: "false",
    PUBLIC_MCP_FREE_TIER: "true",
    CANONICAL_RESOURCE_URI: CANONICAL_RESOURCE,
    OVERAGE_402_PORTAL_URL: "https://statute.srigenmedia.com/#pricing",
    OAUTH_JWT_SECRET: JWT_SECRET,
    ...overrides,
  };
}

function mcpPost(body: unknown, extraHeaders: Record<string, string> = {}): Request {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new Request(CANONICAL_RESOURCE, {
    method: "POST",
    headers: { "content-type": "application/json", ...extraHeaders },
    body: payload,
  });
}

describe("BharatStatute MCP Security & Connected Apps Remediation", () => {
  beforeEach(() => {
    resetAnonymousMcpBurstForTests();
  });

  it("rejects forged alg=none and wrong-audience HS256 tokens even on initialize and tools/list (AUTH-04)", async () => {
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-12-15T13:00:00Z" });
    const env = makeEnv();
    const forgedWrongAud = await signTestJwtHs256(
      { sub: "mcpprobe-probe", tenant_id: "t1", aud: "https://not-the-target.invalid", iss: "https://mcpprobe.invalid", scopes: ["statute:read"], exp: 1900000000 },
      "random-attacker-key",
    );

    for (const method of ["initialize", "tools/list"]) {
      for (const badToken of [ALG_NONE_JWT, forgedWrongAud]) {
        const res = await worker.fetch(
          mcpPost({ jsonrpc: "2.0", id: 1, method, params: { protocolVersion: "2025-11-25" } }, { authorization: `Bearer ${badToken}` }),
          env,
        );
        expect(res.status).toBe(401);
        expect(res.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource");
      }
    }

    for (const method of ["initialize", "ping"]) {
      const qRes = await worker.fetch(
        new Request(`${CANONICAL_RESOURCE}?access_token=forged`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 9, method, params: {} }),
        }),
        env,
      );
      expect(qRes.status).toBe(401);
      expect(qRes.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource");
    }
  });

  it("publishes RFC 9728 authorization_servers and RFC 8414 OAuth AS metadata without DCR (AUTH-02/03/05/06)", async () => {
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-12-15T13:00:00Z" });
    const env = makeEnv();

    for (const path of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
      const res = await worker.fetch(new Request(`https://statute.srigenmedia.com${path}`), env);
      expect(res.status).toBe(200);
      const prm = (await res.json()) as { resource: string; authorization_servers?: string[] };
      expect(prm.resource).toBe(CANONICAL_RESOURCE);
      expect(prm.authorization_servers).toEqual(["https://statute.srigenmedia.com"]);
    }

    const asRes = await worker.fetch(new Request("https://statute.srigenmedia.com/.well-known/oauth-authorization-server"), env);
    expect(asRes.status).toBe(200);
    const asMeta = (await asRes.json()) as Record<string, unknown>;
    expect(asMeta.issuer).toBe("https://statute.srigenmedia.com");
    expect(asMeta.code_challenge_methods_supported).toEqual(["S256"]);
    expect(asMeta.authorization_response_iss_parameter_supported).toBe(true);
    expect(asMeta.registration_endpoint).toBeUndefined();
  });

  it("blocks disallowed Origin headers with 403 and invalid MCP-Protocol-Version headers with 400 (TRANS-01/02)", async () => {
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-12-15T13:00:00Z" });
    const env = makeEnv();
    const initBody = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25" } };

    for (const badOrigin of ["https://evil.example", "null"]) {
      const res = await worker.fetch(mcpPost(initBody, { origin: badOrigin }), env);
      expect(res.status).toBe(403);
    }
    const allowedOriginRes = await worker.fetch(mcpPost(initBody, { origin: "https://statute.srigenmedia.com" }), env);
    expect(allowedOriginRes.status).toBe(200);
    const noOriginRes = await worker.fetch(mcpPost(initBody), env);
    expect(noOriginRes.status).toBe(200);

    const badProto = await worker.fetch(mcpPost(initBody, { "mcp-protocol-version": "1999-01-01" }), env);
    expect(badProto.status).toBe(400);
    const goodProto = await worker.fetch(mcpPost(initBody, { "mcp-protocol-version": "2025-11-25" }), env);
    expect(goodProto.status).toBe(200);
  });

  it("enforces payload byte/depth bounds and rate-limits anonymous bursts with Retry-After (DOS-01)", async () => {
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-12-15T13:00:00Z" });
    const env = makeEnv();

    const oversized = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", params: { pad: "x".repeat(70_000) } });
    const overRes = await worker.fetch(mcpPost(oversized), env);
    expect(overRes.status).toBe(413);

    let deep: Record<string, unknown> = { leaf: true };
    for (let i = 0; i < 20; i += 1) deep = { nested: deep };
    const deepRes = await worker.fetch(mcpPost({ jsonrpc: "2.0", id: 1, method: "ping", params: deep }), env);
    expect(deepRes.status).toBe(400);

    let got429 = false;
    for (let i = 0; i < 16; i += 1) {
      const res = await worker.fetch(mcpPost({ jsonrpc: "2.0", id: i + 1, method: "tools/list", params: {} }, { "cf-connecting-ip": "203.0.113.99" }), env);
      if (res.status === 429) {
        got429 = true;
        expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
      } else {
        expect(res.status).toBe(200);
      }
    }
    expect(got429).toBe(true);
  });

  it("preserves Connected Apps unauthenticated initialize, notifications/initialized 202, tools/list, and free tools/call", async () => {
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-12-15T13:00:00Z" });
    const env = makeEnv();

    const initRes = await worker.fetch(mcpPost({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2026-07-28" } }), env);
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as { result: { instructions?: string } };
    expect(initJson.result.instructions).toContain("DPDP");

    const notifRes = await worker.fetch(mcpPost({ jsonrpc: "2.0", id: 2, method: "notifications/initialized", params: {} }), env);
    expect(notifRes.status).toBe(202);

    const listRes = await worker.fetch(mcpPost({ jsonrpc: "2.0", id: 3, method: "tools/list", params: {} }), env);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { result: { tools: unknown[] } };
    expect(listJson.result.tools).toHaveLength(6);

    const callRes = await worker.fetch(
      mcpPost({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "statute_compute_breach_deadlines",
          arguments: {
            incident_discovered_iso_utc: "2026-12-15T00:00:00Z",
            involves_personal_data: true,
            cert_in_reportable_category: true,
            affected_principals_in_india: true,
          },
        },
      }),
      env,
    );
    expect(callRes.status).toBe(200);
  });
});
