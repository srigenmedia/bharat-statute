import { describe, expect, it } from "vitest";
import { RULEPACK_VERSION } from "../src/domain/types.js";
import { type D1BindValue, type D1DatabaseLike, type D1PreparedStatementLike } from "../edge/src/billing/ledgerStore.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database, signTestJwtHs256 } from "./helpers/mockD1.js";

const JWT_SECRET = "test-api-dx-jwt-secret";
const CANONICAL_RESOURCE = "https://statute.srigenmedia.com/mcp";
const NOW_ISO = "2026-12-05T03:46:37Z";
const DPDP_REQ = { entity_role: "data_fiduciary", processing_scope: "india_domestic", as_of_iso_utc: NOW_ISO, processes_children_data: false, processes_person_with_disability: false, data_volume_tier: "startup" };
const BREACH_REQ = { incident_discovered_iso_utc: NOW_ISO, involves_personal_data: true, cert_in_reportable_category: true, affected_principals_in_india: true };

type ApiKeyRec = { key_id: string; tenant_id: string; key_prefix: string; key_hash: string; label: string; created_at: string; revoked_at: string | null };

function createDxMockDb() {
  const base = createMockD1Database();
  const apiKeys = new Map<string, ApiKeyRec>();
  let sessionCalls = 0;
  const db: D1DatabaseLike & { readonly withSession: (c?: string) => D1DatabaseLike } = {
    withSession() { sessionCalls += 1; return db; },
    prepare(sql: string): D1PreparedStatementLike {
      if (!sql.includes("api_keys")) return base.prepare(sql);
      let bound: readonly D1BindValue[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...v) { bound = v; return stmt; },
        async run() {
          if (sql.startsWith("INSERT INTO api_keys")) {
            const [key_id, tenant_id, key_prefix, key_hash, label, created_at] = bound as [string, string, string, string, string, string];
            apiKeys.set(key_id, { key_id, tenant_id, key_prefix, key_hash, label, created_at, revoked_at: null });
            return { success: true, meta: { changes: 1 } };
          }
          const [revokedAt, keyId, tenantId] = bound as [string, string, string];
          const row = apiKeys.get(keyId);
          if (!row || row.tenant_id !== tenantId) return { success: true, meta: { changes: 0 } };
          row.revoked_at = row.revoked_at ?? revokedAt;
          return { success: true, meta: { changes: 1 } };
        },
        async first<T>() {
          const row = sql.includes("WHERE key_hash = ?1") ? [...apiKeys.values()].find((r) => r.key_hash === bound[0]) : apiKeys.get(bound[0] as string);
          return (row ? { key_id: row.key_id, tenant_id: row.tenant_id, revoked_at: row.revoked_at } : null) as T | null;
        },
        async all<T>() {
          let rows = [...apiKeys.values()].filter((r) => r.tenant_id === (bound[0] as string));
          rows.sort((a, b) => (a.created_at !== b.created_at ? (b.created_at > a.created_at ? 1 : -1) : b.key_id > a.key_id ? 1 : -1));
          const limit = bound.length === 4 ? (bound[3] as number) : (bound[1] as number);
          if (bound.length === 4) rows = rows.filter((r) => r.created_at < (bound[1] as string) || (r.created_at === bound[1] && r.key_id < (bound[2] as string)));
          return { results: rows.slice(0, limit) as unknown as readonly T[] };
        },
      };
      return stmt;
    },
  };
  return { db, base, apiKeys, getSessionCalls: () => sessionCalls };
}

function makeEnv(db: D1DatabaseLike): WorkerEnv {
  return { STATUTE_DB: db, OAUTH_JWT_SECRET: JWT_SECRET, CANONICAL_RESOURCE_URI: CANONICAL_RESOURCE, OVERAGE_402_PORTAL_URL: "https://statute.srigenmedia.com/#pricing" };
}

function seedPaid(base: ReturnType<typeof createMockD1Database>, tenantId: string, limit = 100) {
  base.entitlements.set(tenantId, { tenant_id: tenantId, tier_id: "starter_in", status: "active", monthly_call_limit: limit, calls_used: 0, period_end_utc: "2027-01-05T03:46:37Z", updated_at_utc: NOW_ISO });
}

function postJson(path: string, body: unknown, token?: string) {
  return new Request(`https://statute.srigenmedia.com${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

describe("Option A API DX Standard v1.0 & BharatStatute REST", () => {
  it("serves OpenAPI 3.1.0, zero-CDN M3 /docs Explorer, 405 on GET /mcp, and RFC 9457 401/404 with DX headers", async () => {
    const { db } = createDxMockDb();
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const env = makeEnv(db);

    const specRes = await worker.fetch(new Request("https://statute.srigenmedia.com/openapi.json"), env);
    expect(specRes.status).toBe(200);
    expect(specRes.headers.get("x-api-version")).toBe("2026-12-01");
    expect(specRes.headers.get("x-request-id")).toBeTruthy();
    const spec = (await specRes.json()) as { openapi: string; paths: Record<string, unknown>; components: { schemas: Record<string, unknown>; securitySchemes: Record<string, unknown> } };
    expect(spec.openapi).toBe("3.1.0");
    for (const p of ["/health", "/api/v1/rulepack", "/api/v1/verify-receipt", "/api/v1/statute/dpdp", "/api/v1/statute/breach", "/api/v1/statute/consent", "/api/v1/statute/edf", "/api/v1/keys", "/api/v1/keys/{keyId}", "/api/v1/diagnostic/readiness", "/api/v1/diagnostic/benchmark", "/api/v1/auth/google", "/api/v1/billing/entitlement", "/mcp"]) {
      expect(spec.paths[p]).toBeDefined();
    }
    expect(spec.components.schemas.Problem).toBeDefined();
    expect(spec.components.securitySchemes.bearerAuth).toBeDefined();

    const docsRes = await worker.fetch(new Request("https://statute.srigenmedia.com/docs"), env);
    expect(docsRes.status).toBe(200);
    const docsHtml = await docsRes.text();
    expect(docsHtml).toContain("/openapi.json");
    expect(docsHtml).toContain("Copy cURL");
    expect(docsHtml).not.toMatch(/<script[^>]+src=/i);

    const getMcp = await worker.fetch(new Request("https://statute.srigenmedia.com/mcp", { headers: { "x-request-id": "trace-405" } }), env);
    expect(getMcp.status).toBe(405);
    expect(getMcp.headers.get("allow")).toBe("POST");
    expect(getMcp.headers.get("content-type")).toContain("application/problem+json");
    expect(getMcp.headers.get("x-request-id")).toBe("trace-405");

    const notFound = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/nonexistent"), env);
    expect(notFound.status).toBe(404);
    expect(notFound.headers.get("content-type")).toContain("application/problem+json");
    expect(notFound.headers.get("x-request-id")).toBeTruthy();
    expect((await notFound.json()) as { error: string; status: number }).toMatchObject({ error: "NOT_FOUND", status: 404 });
  });

  it("serves public /api/v1/rulepack and cryptographic /api/v1/verify-receipt (true, tampered false, PII 400)", async () => {
    const { db, base } = createDxMockDb();
    seedPaid(base, "t_verify");
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const env = makeEnv(db);

    const rp = (await (await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/rulepack"), env)).json()) as { rulepack_version: string; effective_milestones: unknown[]; active_statutes: string[]; verify_endpoint: string };
    expect(rp.rulepack_version).toBe(RULEPACK_VERSION);
    expect(rp.effective_milestones.length).toBeGreaterThanOrEqual(4);
    expect(rp.active_statutes.length).toBeGreaterThanOrEqual(3);
    expect(rp.verify_endpoint).toBe("https://statute.srigenmedia.com/api/v1/verify-receipt");

    const jwt = await signTestJwtHs256({ sub: "u1", tenant_id: "t_verify", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);
    const envBody = (await (await worker.fetch(postJson("/api/v1/statute/dpdp", DPDP_REQ, jwt), env)).json()) as { rulepack_version: string; gazette_citations: unknown[]; result: unknown; determination_sha256: string };
    const payload = { rulepack_version: envBody.rulepack_version, gazette_citations: envBody.gazette_citations, result: envBody.result };

    const okVerify = await worker.fetch(postJson("/api/v1/verify-receipt", { payload, determination_sha256: envBody.determination_sha256 }), env);
    expect(((await okVerify.json()) as { verified: boolean }).verified).toBe(true);

    const tampered = await worker.fetch(postJson("/api/v1/verify-receipt", { payload: { ...payload, rulepack_version: "tampered" }, determination_sha256: envBody.determination_sha256 }), env);
    expect(((await tampered.json()) as { verified: boolean }).verified).toBe(false);

    const piiVerify = await worker.fetch(postJson("/api/v1/verify-receipt", { payload: { note: "leak@example.com" }, determination_sha256: envBody.determination_sha256 }), env);
    expect(piiVerify.status).toBe(400);
  });

  it("enforces auth, entitlement, RateLimit-*, and Zero-PII across /api/v1/statute/{dpdp,breach,consent,edf}", async () => {
    const { db, base } = createDxMockDb();
    seedPaid(base, "t_rest", 10);
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const env = makeEnv(db);
    const jwt = await signTestJwtHs256({ sub: "u1", tenant_id: "t_rest", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);
    const unpaidJwt = await signTestJwtHs256({ sub: "u2", tenant_id: "t_unpaid", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);

    const unauth = await worker.fetch(postJson("/api/v1/statute/dpdp", {}), env);
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get("www-authenticate")).toContain("oauth-protected-resource");
    expect(unauth.headers.get("x-request-id")).toBeTruthy();

    expect((await worker.fetch(postJson("/api/v1/statute/dpdp", DPDP_REQ, unpaidJwt), env)).status).toBe(402);

    const piiRes = await worker.fetch(postJson("/api/v1/statute/consent", { itemized_personal_data_categories: ["dpo@acme.in"], specific_purposes: ["billing"], withdrawal_mechanism_as_easy_as_grant: true, grievance_redressal_contact_present: true, dpbi_complaint_right_disclosed: true, languages_provided: ["English"], targets_under_18: false, verifiable_parental_consent_flow: false, bundled_with_unrelated_terms: false }, jwt), env);
    expect(piiRes.status).toBe(400);
    expect(((await piiRes.json()) as { error: string }).error).toBe("PII_DETECTED");

    const cases: readonly [string, Record<string, unknown>][] = [
      ["dpdp", DPDP_REQ],
      ["breach", BREACH_REQ],
      ["consent", { itemized_personal_data_categories: ["device_id"], specific_purposes: ["fraud_prevention"], withdrawal_mechanism_as_easy_as_grant: true, grievance_redressal_contact_present: true, dpbi_complaint_right_disclosed: true, languages_provided: ["English", "Hindi"], targets_under_18: false, verifiable_parental_consent_flow: false, bundled_with_unrelated_terms: false }],
      ["edf", { supplier_country: "IN", customer_country_iso2: "US", service_type: "saas_subscription", currency: "USD", amount_minor: 50000, has_active_gst_lut_rfd11: true, invoice_date_iso_utc: NOW_ISO }],
    ];
    for (const [slug, body] of cases) {
      const res = await worker.fetch(postJson(`/api/v1/statute/${slug}`, body, jwt), env);
      expect(res.status).toBe(200);
      expect(res.headers.get("ratelimit-limit")).toBe("10");
      expect(res.headers.get("ratelimit-remaining")).toBeTruthy();
      expect(((await res.json()) as { determination_sha256: string }).determination_sha256).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it("mints, cursor-paginates, uses sk_statute_live_* on REST & /mcp, revokes, and enforces BOLA 403", async () => {
    let tick = 0;
    const { db, base, apiKeys, getSessionCalls } = createDxMockDb();
    seedPaid(base, "t_alpha", 25);
    const worker = createWorkerHandler({ nowIsoUtc: () => `2026-12-05T03:46:0${++tick}Z` });
    const env = makeEnv(db);
    const jwtA = await signTestJwtHs256({ sub: "uA", tenant_id: "t_alpha", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);
    const jwtB = await signTestJwtHs256({ sub: "uB", tenant_id: "t_beta", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);

    const minted: { key_id: string; api_key: string }[] = [];
    for (const label of ["k1", "k2", "k3"]) {
      const res = await worker.fetch(postJson("/api/v1/keys", { label }, jwtA), env);
      expect(res.status).toBe(201);
      const body = (await res.json()) as { key_id: string; api_key: string };
      expect(body.api_key).toMatch(/^sk_statute_live_[0-9a-f]{32}$/);
      expect(apiKeys.get(body.key_id)?.key_hash).not.toBe(body.api_key);
      minted.push(body);
    }

    const page1 = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/keys?limit=2", { headers: { authorization: `Bearer ${jwtA}` } }), env);
    expect(page1.status).toBe(200);
    expect(page1.headers.get("link")).toContain('rel="next"');
    const p1 = (await page1.json()) as { data: Record<string, unknown>[]; next_cursor: string; has_more: boolean };
    expect(p1.data).toHaveLength(2);
    expect(p1.has_more).toBe(true);
    expect(p1.data[0]?.key_hash).toBeUndefined();
    expect(p1.data[0]?.api_key).toBeUndefined();

    const p2 = (await (await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/keys?limit=2&cursor=${encodeURIComponent(p1.next_cursor)}`, { headers: { authorization: `Bearer ${jwtA}` } }), env)).json()) as { data: Record<string, unknown>[]; has_more: boolean };
    expect(p2.data).toHaveLength(1);
    expect(p2.has_more).toBe(false);

    const activeKey = minted[0]!.api_key;
    expect((await worker.fetch(postJson("/api/v1/statute/dpdp", DPDP_REQ, activeKey), env)).status).toBe(200);

    const mcpRes = await worker.fetch(postJson("/mcp", { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "statute_compute_breach_deadlines", arguments: BREACH_REQ } }, activeKey), env);
    expect(mcpRes.status).toBe(200);
    expect(((await mcpRes.json()) as { result?: { isError?: boolean } }).result?.isError).toBe(false);

    expect((await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/keys/${minted[0]!.key_id}`, { method: "DELETE", headers: { authorization: `Bearer ${jwtB}` } }), env)).status).toBe(403);
    expect((await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/keys/${minted[0]!.key_id}`, { method: "DELETE", headers: { authorization: `Bearer ${jwtA}` } }), env)).status).toBe(200);
    expect((await worker.fetch(postJson("/api/v1/statute/dpdp", {}, activeKey), env)).status).toBe(401);
    expect(getSessionCalls()).toBeGreaterThan(0);
  });
});
