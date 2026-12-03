import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import { resolve } from "node:path";
import process from "node:process";
import { describe, expect, it } from "vitest";
import { resetDiagnosticRateLimitForTest } from "../edge/src/diagnostic/readinessScanner.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createBridgeClient } from "../packages/bharat-statute-mcp-bridge/lib/transport.mjs";
import { createMockD1Database, signTestJwtHs256 } from "./helpers/mockD1.js";

const ROOT = process.cwd();
const JWT_SECRET = "test-oauth-jwt-secret-statute";
const CANONICAL_RESOURCE = "https://statute.srigenmedia.com/mcp";

function makeEnv(db = createMockD1Database()): WorkerEnv {
  return {
    STATUTE_DB: db, X402_CRYPTO_ENABLED: "false", CANONICAL_RESOURCE_URI: CANONICAL_RESOURCE,
    OVERAGE_402_PORTAL_URL: "https://statute.srigenmedia.com/#pricing", OAUTH_JWT_SECRET: JWT_SECRET,
    RAZORPAY_WEBHOOK_SECRET: "rzp-sec", PAYPAL_WEBHOOK_ID: "WH-1", PAYPAL_CLIENT_ID: "pp-id", PAYPAL_CLIENT_SECRET: "pp-sec",
  };
}

describe("BharatStatute Week 3 Distribution, Bridge & Diagnostic Scanner", () => {
  it("validates server.json, listing-copy.json caps, glama parity, README line-1, and non-root Dockerfile", async () => {
    const rootPkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")) as { version: string };
    const bridgePkg = JSON.parse(readFileSync(resolve(ROOT, "packages/bharat-statute-mcp-bridge/package.json"), "utf8")) as { name: string; version: string };
    const srv = JSON.parse(readFileSync(resolve(ROOT, "server.json"), "utf8")) as {
      name: string; version: string; packages: { registryType: string; identifier: string; version?: string; environmentVariables: { name: string; isSecret: boolean; isRequired: boolean }[] }[];
    };
    const copy = JSON.parse(readFileSync(resolve(ROOT, "distribution/listing-copy.json"), "utf8")) as Record<string, string>;
    const glama = JSON.parse(readFileSync(resolve(ROOT, "glama.json"), "utf8")) as { $schema: string; maintainers: string[] };

    expect(srv.name).toBe("com.srigenmedia/bharat-statute");
    expect(srv.version).toBe(rootPkg.version);
    expect(srv.version).toBe(bridgePkg.version);
    expect(bridgePkg.name).toBe("@srigenmedia/bharat-statute-mcp");
    const npmPkg = srv.packages.find((p) => p.registryType === "npm");
    expect(npmPkg?.identifier).toBe("@srigenmedia/bharat-statute-mcp");
    expect(npmPkg?.version).toBe(bridgePkg.version);
    expect(npmPkg?.environmentVariables[0]?.isSecret).toBe(true);
    expect(npmPkg?.environmentVariables[0]?.isRequired).toBe(true);

    expect((copy.openai_display_name ?? "").length).toBeLessThanOrEqual(30);
    expect((copy.openai_short_description ?? "").length).toBeLessThanOrEqual(30);
    expect((copy.registry_description ?? "").length).toBeLessThanOrEqual(100);
    expect((copy.awesome_remote_description ?? "").length).toBeLessThanOrEqual(120);
    expect((copy.anthropic_one_liner ?? "").length).toBeLessThanOrEqual(200);

    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-11-23T05:00:00Z" });
    const wkGlama = (await (await worker.fetch(new Request("https://statute.srigenmedia.com/.well-known/glama.json"), makeEnv())).json()) as { $schema: string; maintainers: string[] };
    expect(wkGlama.$schema).toBe(glama.$schema);
    expect(wkGlama.maintainers).toEqual(glama.maintainers);

    const readmeLines = readFileSync(resolve(ROOT, "packages/bharat-statute-mcp-bridge/README.md"), "utf8").split(/\r?\n/);
    expect(readmeLines[0]?.trim()).toBe("https://statute.srigenmedia.com");

    const dockerfile = readFileSync(resolve(ROOT, "docker/mcp-bridge/Dockerfile"), "utf8");
    expect(dockerfile).toContain("USER node");
    expect(dockerfile).toContain("org.opencontainers.image.licenses=\"MIT\"");
  });

  it("enforces ERR-01/02/03 retries, 401/402 formatting, stdio round-trip & zero token logging", async () => {
    let calls429 = 0;
    const errLogs: string[] = [];
    const secret = "bs_secret_token_999";
    const c1 = createBridgeClient({
      apiKey: secret, baseDelayMs: 10, maxRetryDelayMs: 50, logErr: (l) => errLogs.push(l), sleepFn: async () => undefined,
      fetchFn: async (_u, init) => {
        expect(init.headers.authorization).toBe(`Bearer ${secret}`);
        calls429 += 1;
        return calls429 === 1
          ? { status: 429, headers: { get: (k) => (k === "retry-after" ? "0.01" : null) }, text: async () => "slow" }
          : { status: 200, headers: { get: () => null }, text: async () => '{"jsonrpc":"2.0","id":1,"result":{"ok":true}}' };
      },
    });
    const r1 = await c1.sendJsonRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(r1.retries_attempted).toBe(1);
    expect(r1.response?.result).toEqual({ ok: true });

    const c2 = createBridgeClient({
      apiKey: secret, baseDelayMs: 5, logErr: (l) => errLogs.push(l), sleepFn: async () => undefined,
      fetchFn: async () => ({ status: 500, headers: { get: () => null }, text: async () => "boom" }),
    });
    const r500 = await c2.sendJsonRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    expect(r500.retries_attempted).toBe(2);
    expect(r500.response?.error?.message).toBe("UPSTREAM_ERROR");

    const cBad = createBridgeClient({ logErr: (l) => errLogs.push(l), fetchFn: async () => ({ status: 200, headers: { get: () => null }, text: async () => '{"jsonrpc":"2.0"' }) });
    expect((await cBad.sendJsonRpc({ jsonrpc: "2.0", id: 3, method: "tools/list" })).response?.error?.message).toBe("MALFORMED_JSON_RESPONSE");

    const cHang = createBridgeClient({
      timeoutMs: 25, logErr: (l) => errLogs.push(l),
      fetchFn: (_u, init) => new Promise((_res, rej) => { init.signal.addEventListener("abort", () => { const e = new Error("Aborted"); e.name = "AbortError"; rej(e); }); }),
    });
    expect((await cHang.sendJsonRpc({ jsonrpc: "2.0", id: 4, method: "tools/list" })).response?.error?.message).toBe("DEADLINE_EXCEEDED");

    const c401 = createBridgeClient({ apiKey: secret, logErr: (l) => errLogs.push(l), fetchFn: async () => ({ status: 401, headers: { get: () => null }, text: async () => "" }) });
    expect((await c401.sendJsonRpc({ jsonrpc: "2.0", id: 5, method: "tools/call" })).response?.error?.data?.action_url).toBe("https://statute.srigenmedia.com");
    const c402 = createBridgeClient({ apiKey: secret, logErr: (l) => errLogs.push(l), fetchFn: async () => ({ status: 402, headers: { get: () => null }, text: async () => "" }) });
    expect((await c402.sendJsonRpc({ jsonrpc: "2.0", id: 6, method: "tools/call" })).response?.error?.data?.overage_portal_url).toBe("https://statute.srigenmedia.com/#pricing");
    expect(errLogs.join("\n")).not.toContain(secret);

    let seenAuth = "";
    const srv = http.createServer((req, res) => {
      seenAuth = String(req.headers.authorization || "");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: 10, result: { tools: [] } }));
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    try {
      const addr = srv.address() as { port: number };
      const proc = spawn(process.execPath, [resolve(ROOT, "packages/bharat-statute-mcp-bridge/bin/bridge.mjs")], {
        env: { ...process.env, BHARAT_STATUTE_MCP_URL: `http://127.0.0.1:${addr.port}/mcp`, BHARAT_STATUTE_API_KEY: secret },
      });
      let stdout = "";
      let stderr = "";
      proc.stdout.on("data", (d) => { stdout += String(d); });
      proc.stderr.on("data", (d) => { stderr += String(d); });
      proc.stdin.write('{"jsonrpc":"2.0","id":10,"method":"tools/list"}\n');
      proc.stdin.end();
      await new Promise<void>((r) => proc.on("close", () => r()));
      expect(seenAuth).toBe(`Bearer ${secret}`);
      expect(JSON.parse(stdout.trim())).toEqual({ jsonrpc: "2.0", id: 10, result: { tools: [] } });
      expect(stderr).not.toContain(secret);
    } finally {
      await new Promise<void>((r) => srv.close(() => r()));
    }
  });

  it("serves /diagnostic & POST /api/v1/diagnostic/readiness as locked teaser with 429 burst cap, 0 D1 writes, and 401/402 non-regression", async () => {
    resetDiagnosticRateLimitForTest();
    const db = createMockD1Database();
    const worker = createWorkerHandler({ nowIsoUtc: () => "2026-11-23T05:00:00Z" });
    const env = makeEnv(db);

    const pageRes = await worker.fetch(new Request("https://statute.srigenmedia.com/diagnostic"), env);
    expect(pageRes.status).toBe(200);
    const html = await pageRes.text();
    expect(html).toContain("#FAF6EE");
    expect(html).toContain("#0B57D0");
    expect(html).toContain("not formal legal counsel");
    expect(html).not.toContain("Copy Shareable JSON");
    expect(html).not.toContain("raw-json");

    const goodBody = {
      entity_role: "data_fiduciary", processing_scope: "india_domestic",
      processes_children_data: true, processes_person_with_disability: false, data_volume_tier: "midmarket",
      consent_notice_flags: { standalone_notice: true, withdrawal_parity: true, grievance_contact_present: true, dpbi_complaint_disclosed: false, languages_provided: ["English", "Hindi"], rule10_verifiable_parental_consent: false },
      breach_readiness_flags: { has_6h_cert_in_playbook: false, has_72h_dpbi_rule7_playbook: false, has_365d_rule6_8_log_retention: true },
      export_lut_check: { include_export: true, has_active_gst_lut_rfd11: true },
    };
    const scanRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/readiness", {
      method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" }, body: JSON.stringify(goodBody),
    }), env);
    expect(scanRes.status).toBe(200);
    const scanText = await scanRes.text();
    expect(scanText).not.toContain("P0802");
    expect(scanText).not.toContain("Implement Rule 10");
    expect(scanText).not.toContain("Automate 6-hour");
    expect(scanText).not.toContain("section_or_rule");
    expect(scanText).not.toContain("IGST_WITH_REFUND");
    expect(scanText).not.toContain("softex_retired");
    const scan = JSON.parse(scanText) as {
      preview_locked: boolean; audit_proof_locked: boolean; readiness_score_0_100: number;
      days_until_may_2027_enforcement: number; max_statutory_penalty_inr_crore: number;
      gap_summary: { total: number; critical: number }; sample_gap: Record<string, unknown> | null;
      locked_gaps_count: number; export_check_preview: { export_risk_flagged: boolean; details_locked: boolean } | null;
      determination_sha256?: unknown; gaps?: unknown; export_edf_gst_summary?: unknown; zero_pii_verified: boolean;
    };
    expect(scan.sample_gap?.["remediation"]).toBeUndefined();
    expect(scan.sample_gap?.["section_or_rule"]).toBeUndefined();
    expect(scan.preview_locked).toBe(true);
    expect(scan.audit_proof_locked).toBe(true);
    expect(scan.determination_sha256).toBeUndefined();
    expect(scan.gaps).toBeUndefined();
    expect(scan.export_edf_gst_summary).toBeUndefined();
    expect(scan.zero_pii_verified).toBe(true);
    expect(scan.days_until_may_2027_enforcement).toBe(171);
    expect(scan.max_statutory_penalty_inr_crore).toBe(200);
    expect(scan.sample_gap?.["code"]).toBe("MISSING_VERIFIABLE_PARENTAL_CONSENT");
    expect(scan.sample_gap?.["details_locked"]).toBe(true);
    expect(scan.locked_gaps_count).toBeGreaterThanOrEqual(1);
    expect(scan.gap_summary.total).toBe(1 + scan.locked_gaps_count);
    expect(scan.export_check_preview).toEqual({ export_risk_flagged: false, details_locked: true });
    expect(db.ledger).toHaveLength(0);
    expect(db.entitlements.size).toBe(0);

    const noLutRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/readiness", {
      method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" },
      body: JSON.stringify({ ...goodBody, export_lut_check: { include_export: true, has_active_gst_lut_rfd11: false } }),
    }), env);
    expect(noLutRes.status).toBe(200);
    expect(((await noLutRes.json()) as { export_check_preview: { export_risk_flagged: boolean } }).export_check_preview.export_risk_flagged).toBe(true);

    const piiRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/readiness", {
      method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" },
      body: JSON.stringify({ ...goodBody, consent_notice_flags: { ...goodBody.consent_notice_flags, languages_provided: ["citizen@example.com"] } }),
    }), env);
    expect(piiRes.status).toBe(400);

    const legacyExportRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/readiness", {
      method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" },
      body: JSON.stringify({ ...goodBody, export_invoice_scenario: { customer_country_iso2: "US", service_type: "saas_subscription", currency: "USD", amount_minor: 17900, has_active_gst_lut_rfd11: true, invoice_date_iso_utc: "2026-11-23" } }),
    }), env);
    expect(legacyExportRes.status).toBe(400);

    const legacyDateRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/readiness", {
      method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" },
      body: JSON.stringify({ ...goodBody, as_of_iso_utc: "2026-11-23T00:00:00Z" }),
    }), env);
    expect(legacyDateRes.status).toBe(400);

    const burstRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/readiness", {
      method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" },
      body: JSON.stringify(goodBody),
    }), env);
    expect(burstRes.status).toBe(429);
    expect(burstRes.headers.get("retry-after")).toBe("60");

    const bigRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/readiness", {
      method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.11" }, body: JSON.stringify({ ...goodBody, pad: "x".repeat(9000) }),
    }), env);
    expect(bigRes.status).toBe(413);

    const unauth = await worker.fetch(new Request(CANONICAL_RESOURCE, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "statute_compute_breach_deadlines", arguments: {} } }) }), env);
    expect(unauth.status).toBe(401);
    const tok = await signTestJwtHs256({ sub: "u1", tenant_id: "t-0", scopes: ["statute:read"], aud: CANONICAL_RESOURCE, exp: 1900000000 }, JWT_SECRET);
    const unpaid = await worker.fetch(new Request(CANONICAL_RESOURCE, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "statute_compute_breach_deadlines", arguments: {} } }) }), env);
    expect(unpaid.status).toBe(402);
  });
});
