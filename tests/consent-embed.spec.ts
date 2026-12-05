import { describe, expect, it } from "vitest";
import { type D1BindValue, type D1DatabaseLike, type D1PreparedStatementLike } from "../edge/src/billing/ledgerStore.js";
import { CONSENT_EMBED_JS } from "../edge/src/consent/consentEmbedScript.js";
import { CONSENT_LANG_CODES, getConsentStrings } from "../edge/src/consent/consentLanguages.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database, signTestJwtHs256 } from "./helpers/mockD1.js";

const JWT_SECRET = "test-consent-jwt-secret";
const CANONICAL_RESOURCE = "https://statute.srigenmedia.com/mcp";
const NOW_ISO = "2026-12-05T05:02:05Z";
const SITE_ORIGIN = "https://customer.example";

type SiteRec = Record<string, string | number> & { site_id: string; tenant_id: string; monthly_receipt_limit: number };
type UsageRec = { site_id: string; month_utc: string; receipt_count: number; updated_at: string };
type RcptRec = { receipt_id: string; site_id: string; token_sha256: string; action: string; notice_version: string; language: string; purposes_json: string; receipt_sha256: string; created_at: string };

function createConsentMockDb() {
  const base = createMockD1Database();
  const sites = new Map<string, SiteRec>();
  const usage = new Map<string, UsageRec>();
  const receipts = new Map<string, RcptRec>();
  let writeCount = 0;

  const db: D1DatabaseLike & { readonly withSession: (c?: string) => D1DatabaseLike } = {
    withSession: () => db,
    prepare(sql: string): D1PreparedStatementLike {
      if (!sql.includes("consent_")) return base.prepare(sql);
      let bound: readonly D1BindValue[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...v) { bound = v; return stmt; },
        async run() {
          writeCount += 1;
          if (sql.startsWith("INSERT INTO consent_sites")) {
            const [site_id, tenant_id, site_name, allowed_origins_json, grievance_email, dpo_url, notice_version, purposes_json, default_lang, enabled_langs_json, tier_id, monthly_receipt_limit, show_badge, created_at, updated_at] = bound as [string, string, string, string, string, string, string, string, string, string, string, number, number, string, string];
            sites.set(site_id, { site_id, tenant_id, site_name, allowed_origins_json, grievance_email, dpo_url, notice_version, purposes_json, default_lang, enabled_langs_json, tier_id, monthly_receipt_limit, show_badge, created_at, updated_at });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE consent_sites")) {
            const [site_name, allowed_origins_json, grievance_email, notice_version, purposes_json, updated_at, site_id, tenant_id] = bound as [string, string, string, string, string, string, string, string];
            const s = sites.get(site_id);
            if (!s || s.tenant_id !== tenant_id) return { success: true, meta: { changes: 0 } };
            Object.assign(s, { site_name, allowed_origins_json, grievance_email, notice_version, purposes_json, updated_at });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT OR IGNORE INTO consent_monthly_usage")) {
            const [site_id, month_utc, updated_at] = bound as [string, string, string];
            const k = `${site_id}:${month_utc}`;
            if (usage.has(k)) return { success: true, meta: { changes: 0 } };
            usage.set(k, { site_id, month_utc, receipt_count: 0, updated_at });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE consent_monthly_usage SET receipt_count = receipt_count + 1")) {
            const [updated_at, site_id, month_utc, cap] = bound as [string, string, string, number];
            const u = usage.get(`${site_id}:${month_utc}`);
            if (!u || u.receipt_count >= cap) return { success: true, meta: { changes: 0 } };
            u.receipt_count += 1;
            u.updated_at = updated_at;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO consent_receipts")) {
            const [receipt_id, site_id, token_sha256, action, notice_version, language, purposes_json, receipt_sha256, created_at] = bound as [string, string, string, string, string, string, string, string, string];
            receipts.set(receipt_id, { receipt_id, site_id, token_sha256, action, notice_version, language, purposes_json, receipt_sha256, created_at });
            return { success: true, meta: { changes: 1 } };
          }
          throw new Error(`Unsupported consent run SQL: ${sql}`);
        },
        async first<T>() {
          if (sql.includes("FROM consent_sites WHERE site_id = ?1")) return (sites.get(bound[0] as string) ?? null) as T | null;
          if (sql.includes("FROM consent_receipts WHERE receipt_id = ?1")) return (receipts.get(bound[0] as string) ?? null) as T | null;
          throw new Error(`Unsupported consent first SQL: ${sql}`);
        },
        async all<T>() {
          if (sql.includes("FROM consent_sites s")) {
            const [tenantId, monthUtc] = bound as [string, string];
            const list = [...sites.values()].filter((s) => s.tenant_id === tenantId).map((s) => ({ ...s, current_month_receipts: usage.get(`${s.site_id}:${monthUtc}`)?.receipt_count ?? 0 }));
            return { results: list as unknown as readonly T[] };
          }
          const list = [...receipts.values()].filter((r) => r.site_id === (bound[0] as string));
          list.sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
          return { results: list as unknown as readonly T[] };
        },
      };
      return stmt;
    },
  };
  return { db, sites, usage, receipts, getWrites: () => writeCount, resetWrites: () => { writeCount = 0; } };
}

function makeEnv(db: D1DatabaseLike, allowRateLimit = true): WorkerEnv {
  return {
    STATUTE_DB: db,
    OAUTH_JWT_SECRET: JWT_SECRET,
    CANONICAL_RESOURCE_URI: CANONICAL_RESOURCE,
    GOOGLE_CLIENT_ID: "881404917699-test.apps.googleusercontent.com",
    CONSENT_LIMITER: { async limit() { return { success: allowRateLimit }; } },
  };
}

describe("Phase 1 Surya Rail: DPDP 1-Line Consent Embed", () => {
  it("serves /consent.js < 12,288 bytes with Shadow DOM & zero external CDNs, plus /consent-embed 200 HTML", async () => {
    const { db } = createConsentMockDb();
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const env = makeEnv(db);

    const jsRes = await worker.fetch(new Request("https://statute.srigenmedia.com/consent.js"), env);
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get("content-type")).toContain("application/javascript");
    expect(jsRes.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
    expect(jsRes.headers.get("cache-control")).toBe("public, max-age=3600");
    const jsBytes = new TextEncoder().encode(await jsRes.text()).byteLength;
    expect(jsBytes).toBe(new TextEncoder().encode(CONSENT_EMBED_JS).byteLength);
    expect(jsBytes).toBeLessThan(12_288);
    expect(CONSENT_EMBED_JS).toContain("adoptedStyleSheets");
    expect(CONSENT_EMBED_JS).toContain("BharatStatuteConsent");
    expect(CONSENT_EMBED_JS).not.toContain("Math.random");
    expect(CONSENT_EMBED_JS).not.toMatch(/https:\/\/cdn|jsdelivr|unpkg|fonts\.googleapis/i);

    const pageRes = await worker.fetch(new Request("https://statute.srigenmedia.com/consent-embed"), env);
    expect(pageRes.status).toBe(200);
    expect(pageRes.headers.get("content-type")).toContain("text/html");
    const html = await pageRes.text();
    expect(html).toContain("1-Line DPDP Act 2023");
    expect(html).not.toMatch(/<script[^>]+src="https:\/\/(?!accounts\.google\.com)/i);
  });

  it("resolves English + all 22 Eighth-Schedule Indian languages cleanly", () => {
    expect(CONSENT_LANG_CODES).toHaveLength(23);
    for (const code of CONSENT_LANG_CODES) {
      const res = getConsentStrings(code);
      expect(res.code).toBe(code);
      expect(res.strings.title.length).toBeGreaterThan(5);
      expect(res.strings.withdraw.length).toBeGreaterThan(2);
    }
  });

  it("manages sites with BOLA 403, enforces Origin 403, and stops CONSENT_LIMITER floods at 429 with 0 D1 writes", async () => {
    const { db, resetWrites, getWrites } = createConsentMockDb();
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const jwtA = await signTestJwtHs256({ sub: "uA", tenant_id: "t_a", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);
    const jwtB = await signTestJwtHs256({ sub: "uB", tenant_id: "t_b", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);

    const createRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/consent/sites", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${jwtA}` },
      body: JSON.stringify({ site_name: "Acme", allowed_origins: [SITE_ORIGIN], grievance_email: "dpo@customer.example", enabled_langs: "all" }),
    }), makeEnv(db));
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { site_id: string; monthly_receipt_limit: number; embed_snippet: string };
    expect(created.site_id).toMatch(/^pk_dpdp_live_[0-9a-f]{24}$/);
    expect(created.monthly_receipt_limit).toBe(1000);
    expect(created.embed_snippet).toContain(created.site_id);

    expect((await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/consent/sites/${created.site_id}`, {
      method: "PATCH", headers: { "content-type": "application/json", authorization: `Bearer ${jwtB}` }, body: JSON.stringify({ site_name: "Hijack" }),
    }), makeEnv(db))).status).toBe(403);
    expect((await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/consent/sites/${created.site_id}/receipts`, {
      headers: { authorization: `Bearer ${jwtB}` },
    }), makeEnv(db))).status).toBe(403);

    const spoofCfg = await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/consent/config?site=${created.site_id}`, { headers: { origin: "https://evil.example" } }), makeEnv(db));
    expect(spoofCfg.status).toBe(403);
    expect(((await spoofCfg.json()) as { error: string }).error).toBe("ORIGIN_NOT_ALLOWED");

    const spoofWrite = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/consent/receipt", {
      method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ site_id: created.site_id, client_token: "anon-client-token-1234", purposes: ["analytics"] }),
    }), makeEnv(db));
    expect(spoofWrite.status).toBe(403);
    expect(spoofWrite.headers.get("access-control-allow-origin")).toBeNull();

    resetWrites();
    const flood = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/consent/receipt", {
      method: "POST", headers: { "content-type": "application/json", origin: SITE_ORIGIN, "cf-connecting-ip": "203.0.113.9" },
      body: JSON.stringify({ site_id: created.site_id, client_token: "anon-client-token-1234", purposes: ["analytics"] }),
    }), makeEnv(db, false));
    expect(flood.status).toBe(429);
    expect(getWrites()).toBe(0);
  });

  it("executes grant -> verify -> withdraw parity with 0 PII in D1 and allows withdraw over Free 1,000 cap", async () => {
    const { db, usage, receipts } = createConsentMockDb();
    const worker = createWorkerHandler({ nowIsoUtc: () => NOW_ISO });
    const env = makeEnv(db);
    const jwt = await signTestJwtHs256({ sub: "u1", tenant_id: "t_c", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);

    const { site_id } = (await (await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/consent/sites", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ site_name: "Shop", allowed_origins: [SITE_ORIGIN], grievance_email: "grievance@customer.example", enabled_langs: ["en", "hi", "ta"] }),
    }), env)).json()) as { site_id: string };

    const cfgRes = await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/consent/config?site=${site_id}&lang=hi`, { headers: { origin: SITE_ORIGIN } }), env);
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.headers.get("access-control-allow-origin")).toBe(SITE_ORIGIN);
    expect(((await cfgRes.json()) as { strings: { name: string } }).strings.name).toBe("हिन्दी");

    const clientToken = "9f1c2d3e-4a5b-6c7d-8e9f-0123456789ab";
    const grantRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/consent/receipt", {
      method: "POST", headers: { "content-type": "application/json", origin: SITE_ORIGIN },
      body: JSON.stringify({ site_id, client_token: clientToken, language: "hi", purposes: ["analytics"] }),
    }), env);
    expect(grantRes.status).toBe(201);
    expect(grantRes.headers.get("access-control-allow-origin")).toBe(SITE_ORIGIN);
    const grant = (await grantRes.json()) as { receipt_id: string; purposes: string[] };
    expect(grant.receipt_id).toMatch(/^rcpt_dpdp_[0-9a-f]{20}$/);
    expect(grant.purposes).toEqual(["analytics", "essential"]);

    const stored = receipts.get(grant.receipt_id)!;
    expect(JSON.stringify(stored)).not.toContain(clientToken);
    expect(stored.token_sha256).toMatch(/^[a-f0-9]{64}$/);

    const verify = (await (await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/consent/verify/${grant.receipt_id}`), env)).json()) as { valid: boolean; action: string };
    expect(verify.valid).toBe(true);
    expect(verify.action).toBe("grant");

    usage.set(`${site_id}:2026-12`, { site_id, month_utc: "2026-12", receipt_count: 1000, updated_at: NOW_ISO });
    const overCap = (await (await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/consent/receipt", {
      method: "POST", headers: { "content-type": "application/json", origin: SITE_ORIGIN },
      body: JSON.stringify({ site_id, client_token: clientToken, language: "en", purposes: ["analytics"] }),
    }), env)).json()) as { ok: boolean; quota_exceeded: boolean; upgrade_url: string };
    expect(overCap.ok).toBe(true);
    expect(overCap.quota_exceeded).toBe(true);
    expect(overCap.upgrade_url).toContain("/consent-embed#pricing");

    const wdRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/consent/withdraw", {
      method: "POST", headers: { "content-type": "application/json", origin: SITE_ORIGIN },
      body: JSON.stringify({ site_id, client_token: clientToken, language: "hi" }),
    }), env);
    expect(wdRes.status).toBe(201);
    const wd = (await wdRes.json()) as { receipt_id: string; action: string; purposes: string[] };
    expect(wd.action).toBe("withdraw");
    expect(wd.purposes).toEqual([]);

    const csvRes = await worker.fetch(new Request(`https://statute.srigenmedia.com/api/v1/consent/sites/${site_id}/receipts?format=csv`, { headers: { authorization: `Bearer ${jwt}` } }), env);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    expect(await csvRes.text()).toContain(wd.receipt_id);
  });
});
