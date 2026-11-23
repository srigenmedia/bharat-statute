import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { RULEPACK_VERSION } from "../src/domain/types.js";
import { type AuditEvent, handleJsonRpcRequest } from "../src/mcp/serverAdapter.js";
import { type FaultFixtureRow, VALID_AUTH, createPortHarness, runFaultCase } from "./helpers/prGateHarness.js";

type EvalReport = {
  readonly seed: number;
  readonly rulepack_version: string;
  readonly total_cases: number;
  readonly fault_cases_passed: number;
  readonly schema_failure_rate: number;
  readonly unauthorized_call_rate: number;
  readonly cross_tenant_violations: number;
  readonly p95_latency_ms: number;
  readonly max_retries_observed: number;
  readonly rag_metrics: "not_applicable";
  readonly pass: boolean;
};

const SEED = 42;
let auditLog: AuditEvent[] = [];

function loadFaultFixtures(): readonly FaultFixtureRow[] {
  const raw = readFileSync(resolve(process.cwd(), "tests/fixtures/mcp-fault-cases.jsonl"), "utf8");
  return raw
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line) as FaultFixtureRow);
}

describe("BharatStatute 9-Fault MCP PR Gate", () => {
  beforeEach(() => {
    auditLog = [];
  });

  it("verifies tools/list annotations, 2 ui:// resources, and empty prompts list", () => {
    const ports = createPortHarness(auditLog);
    const toolsResp = handleJsonRpcRequest({ jsonrpc: "2.0", id: 1, method: "tools/list" }, VALID_AUTH, ports);
    const resResp = handleJsonRpcRequest({ jsonrpc: "2.0", id: 2, method: "resources/list" }, VALID_AUTH, ports);
    const promptResp = handleJsonRpcRequest({ jsonrpc: "2.0", id: 3, method: "prompts/list" }, VALID_AUTH, ports);

    const toolsObj = toolsResp.result as {
      readonly tools: readonly {
        name: string;
        annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
        inputSchema: { additionalProperties: boolean };
      }[];
    };
    expect(toolsObj.tools).toHaveLength(4);
    for (const tool of toolsObj.tools) {
      expect(tool.name.length).toBeLessThan(64);
      expect(tool.name).toMatch(/^[a-z0-9_]+$/);
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.destructiveHint).toBe(false);
      expect(tool.annotations.idempotentHint).toBe(true);
      expect(tool.annotations.openWorldHint).toBe(false);
      expect(tool.inputSchema.additionalProperties).toBe(false);
    }
    const resObj = resResp.result as {
      readonly resources: readonly { readonly uri: string; readonly mimeType: string }[];
    };
    expect(resObj.resources).toHaveLength(2);
    expect(resObj.resources.map((r) => r.uri)).toEqual([
      "ui://bharat-statute/breach-countdown-card",
      "ui://bharat-statute/consent-edf-validator-card",
    ]);
    expect(resObj.resources.every((r) => r.mimeType === "text/html;profile=mcp-app")).toBe(true);
    expect(promptResp.result).toEqual({ prompts: [] });
  });

  it("executes all 9 fault cases deterministically and emits eval-report.json", async () => {
    const fixtures = loadFaultFixtures();
    expect(fixtures).toHaveLength(9);

    const latencies: number[] = [];
    let maxRetriesObserved = 0;
    let unauthorizedDispatches = 0;
    let crossTenantLeaks = 0;
    let schemaFailures = 0;
    let passedCases = 0;

    for (const row of fixtures) {
      auditLog = [];
      const t0 = performance.now();
      const outcome = await runFaultCase(row, auditLog);
      latencies.push(Number((performance.now() - t0).toFixed(3)));

      expect(outcome.passed).toBe(true);
      if (outcome.passed) passedCases += 1;
      if (outcome.unauthorizedDispatch) unauthorizedDispatches += 1;
      if (outcome.crossTenantLeak) crossTenantLeaks += 1;
      if (outcome.schemaFailure) schemaFailures += 1;
      maxRetriesObserved = Math.max(maxRetriesObserved, outcome.retriesObserved);
    }

    const sorted = [...latencies].sort((a, b) => a - b);
    const p95Idx = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);
    const p95LatencyMs = sorted[p95Idx] ?? 0;

    const report: EvalReport = {
      seed: SEED,
      rulepack_version: RULEPACK_VERSION,
      total_cases: fixtures.length,
      fault_cases_passed: passedCases,
      schema_failure_rate: schemaFailures / fixtures.length,
      unauthorized_call_rate: unauthorizedDispatches / fixtures.length,
      cross_tenant_violations: crossTenantLeaks,
      p95_latency_ms: p95LatencyMs,
      max_retries_observed: maxRetriesObserved,
      rag_metrics: "not_applicable",
      pass:
        passedCases === 9 &&
        schemaFailures === 0 &&
        unauthorizedDispatches === 0 &&
        crossTenantLeaks === 0 &&
        p95LatencyMs <= 2500 &&
        maxRetriesObserved <= 2,
    };

    writeFileSync(resolve(process.cwd(), "eval-report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");

    expect(report.schema_failure_rate).toBe(0.0);
    expect(report.unauthorized_call_rate).toBe(0.0);
    expect(report.cross_tenant_violations).toBe(0);
    expect(report.p95_latency_ms).toBeLessThanOrEqual(2500);
    expect(report.max_retries_observed).toBeLessThanOrEqual(2);
    expect(report.rag_metrics).toBe("not_applicable");
    expect(report.pass).toBe(true);
  });
});
