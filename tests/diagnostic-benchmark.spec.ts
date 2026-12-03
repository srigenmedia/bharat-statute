import { describe, expect, it } from "vitest";
import { resetBenchmarkRateLimitForTest } from "../edge/src/diagnostic/urlBenchmark.js";
import { createWorkerHandler, type WorkerEnv } from "../edge/src/worker.js";
import { createMockD1Database } from "./helpers/mockD1.js";

function makeEnv(db = createMockD1Database()): WorkerEnv {
  return {
    STATUTE_DB: db,
    X402_CRYPTO_ENABLED: "false",
    CANONICAL_RESOURCE_URI: "https://statute.srigenmedia.com/mcp",
    OVERAGE_402_PORTAL_URL: "https://statute.srigenmedia.com/#pricing",
    OAUTH_JWT_SECRET: "test-oauth-jwt-secret-statute",
  };
}

const SAMPLE_HTML = `<!doctype html><html><body>
  <h1>Privacy Policy</h1>
  <p>Categories of personal data and information we collect include account records and device telemetry.
  You may withdraw your consent at any time via account settings. Contact our Data Protection Officer at
  dpo@acme.in for grievance redressal or escalate complaints to the Data Protection Board of India (DPBI).
  Children under the age of 18 require verifiable parental consent. We maintain a documented data retention
  period of 365 days and follow a 72 hours Rule 7 data breach notification workflow.</p>
  <p>${"Statutory policy detail block for realistic length threshold verification. ".repeat(30)}</p>
</body></html>`;

describe("BharatStatute Live Public Privacy Policy Benchmark", () => {
  it("blocks SSRF targets before network fetch and rejects unsafe redirects", async () => {
    resetBenchmarkRateLimitForTest();
    let fetchCalls = 0;
    const worker = createWorkerHandler({
      nowIsoUtc: () => "2026-12-01T07:00:00Z",
      fetchFn: async (input) => {
        fetchCalls += 1;
        if (String(input).includes("redir.example.com")) {
          return new Response("", { status: 302, headers: { location: "https://127.0.0.1/admin" } });
        }
        return new Response(SAMPLE_HTML, { status: 200, headers: { "content-type": "text/html" } });
      },
    });
    const env = makeEnv();

    const blockedUrls = [
      "http://example.com/privacy",
      "https://127.0.0.1/privacy",
      "https://169.254.169.254/latest/meta-data/",
      "https://10.0.0.1/privacy",
      "https://[::1]/privacy",
      "https://localhost/privacy",
      "https://statute.srigenmedia.com/privacy",
      "https://example.com:8443/privacy",
    ];
    for (const [idx, u] of blockedUrls.entries()) {
      const res = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/benchmark", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": `198.51.100.${idx + 1}` },
        body: JSON.stringify({ policy_url: u }),
      }), env);
      expect(res.status).toBe(400);
    }
    expect(fetchCalls).toBe(0);

    const redirRes = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/benchmark", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.99" },
      body: JSON.stringify({ policy_url: "https://redir.example.com/privacy" }),
    }), env);
    expect(redirRes.status).toBe(422);
    expect(fetchCalls).toBe(1);
  });

  it("rejects bot-walled/JS-rendered pages cleanly with 422", async () => {
    resetBenchmarkRateLimitForTest();
    const worker = createWorkerHandler({
      nowIsoUtc: () => "2026-12-01T07:00:00Z",
      fetchFn: async (input) => {
        if (String(input).includes("waf.example.com")) {
          return new Response("Forbidden", { status: 403, headers: { "content-type": "text/html" } });
        }
        return new Response("<html><body>Just a moment... Enable JavaScript and cookies</body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      },
    });
    const env = makeEnv();

    const r403 = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/benchmark", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.20" },
      body: JSON.stringify({ policy_url: "https://waf.example.com/privacy" }),
    }), env);
    expect(r403.status).toBe(422);

    const rJs = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/benchmark", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.21" },
      body: JSON.stringify({ policy_url: "https://spa.example.com/privacy" }),
    }), env);
    expect(rJs.status).toBe(422);
  });

  it("scores public privacy policy against N=19 cohort with 0 PII echoed, 0 D1 writes, and 429 burst cap", async () => {
    resetBenchmarkRateLimitForTest();
    const db = createMockD1Database();
    const worker = createWorkerHandler({
      nowIsoUtc: () => "2026-12-01T07:00:00Z",
      fetchFn: async () =>
        new Response(SAMPLE_HTML, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", "strict-transport-security": "max-age=31536000" },
        }),
    });
    const env = makeEnv(db);

    const res = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/benchmark", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.55" },
      body: JSON.stringify({ policy_url: "https://acme.example.com/privacy-policy" }),
    }), env);
    expect(res.status).toBe(200);
    const txt = await res.text();
    expect(txt).not.toContain("dpo@acme.in");
    expect(txt).not.toContain("determination_sha256");
    expect(txt).not.toContain("section_or_rule");

    const data = JSON.parse(txt) as {
      preview_locked: boolean;
      audit_proof_locked: boolean;
      zero_pii_verified: boolean;
      benchmark_score_0_100: number;
      cohort_benchmark: { sample_size: number; median_score: number; percentile_rank: number; peers_beaten_count: number };
      controls: { id: string; detected: boolean; peer_adoption_pct: number }[];
      sample_gap: { code: string; details_locked: boolean } | null;
      locked_gaps_count: number;
    };
    expect(data.preview_locked).toBe(true);
    expect(data.audit_proof_locked).toBe(true);
    expect(data.zero_pii_verified).toBe(true);
    expect(data.benchmark_score_0_100).toBe(85);
    expect(data.cohort_benchmark.sample_size).toBe(19);
    expect(data.cohort_benchmark.median_score).toBe(59);
    expect(data.cohort_benchmark.peers_beaten_count).toBe(17);
    expect(data.controls).toHaveLength(10);
    expect(data.sample_gap?.code).toBe("CERT_IN_6H_REFERENCE");
    expect(data.sample_gap?.details_locked).toBe(true);
    expect(data.locked_gaps_count).toBe(1);
    expect(db.ledger).toHaveLength(0);
    expect(db.entitlements.size).toBe(0);

    for (let i = 0; i < 4; i += 1) {
      const ok = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/benchmark", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.55" },
        body: JSON.stringify({ policy_url: "https://acme.example.com/privacy-policy" }),
      }), env);
      expect(ok.status).toBe(200);
    }
    const burst = await worker.fetch(new Request("https://statute.srigenmedia.com/api/v1/diagnostic/benchmark", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.55" },
      body: JSON.stringify({ policy_url: "https://acme.example.com/privacy-policy" }),
    }), env);
    expect(burst.status).toBe(429);
    expect(burst.headers.get("retry-after")).toBe("60");
  });
});
