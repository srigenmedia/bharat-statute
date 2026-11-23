import {
  type BillingLedgerRow,
  type D1AllResult,
  type D1BindValue,
  type D1DatabaseLike,
  type D1PreparedStatementLike,
  type D1RunResult,
  type EntitlementStatus,
} from "../../edge/src/billing/ledgerStore.js";
import { type BillingCurrency } from "../../edge/src/billing/skuCatalog.js";

type WebhookRow = { readonly provider: string; readonly event_id: string; readonly received_at_utc: string; readonly payload_sha256: string };
type MutableEntitlement = {
  tenant_id: string;
  tier_id: string;
  status: EntitlementStatus;
  monthly_call_limit: number;
  calls_used: number;
  period_end_utc: string | null;
  updated_at_utc: string;
};

export type MockD1Database = D1DatabaseLike & {
  readonly webhooks: Map<string, WebhookRow>;
  readonly entitlements: Map<string, MutableEntitlement>;
  readonly ledger: BillingLedgerRow[];
};

export function createMockD1Database(): MockD1Database {
  const webhooks = new Map<string, WebhookRow>();
  const entitlements = new Map<string, MutableEntitlement>();
  const ledger: BillingLedgerRow[] = [];

  function execRun(sql: string, args: readonly D1BindValue[]): D1RunResult {
    if (sql.startsWith("INSERT OR IGNORE INTO webhook_events")) {
      const [provider, eventId, receivedAtUtc, payloadSha] = args as [string, string, string, string];
      const key = `${provider}:${eventId}`;
      if (webhooks.has(key)) return { success: true, meta: { changes: 0 } };
      webhooks.set(key, { provider, event_id: eventId, received_at_utc: receivedAtUtc, payload_sha256: payloadSha });
      return { success: true, meta: { changes: 1 } };
    }
    if (sql.startsWith("INSERT INTO tenant_entitlements")) {
      const [tenantId, tierId, status, limit, periodEnd, updatedAt] = args as [string, string, EntitlementStatus, number, string | null, string];
      const existing = entitlements.get(tenantId);
      const calls_used = existing && !sql.includes("calls_used=0") ? existing.calls_used : 0;
      entitlements.set(tenantId, { tenant_id: tenantId, tier_id: tierId, status, monthly_call_limit: limit, calls_used, period_end_utc: periodEnd, updated_at_utc: updatedAt });
      return { success: true, meta: { changes: 1 } };
    }
    if (sql.startsWith("UPDATE tenant_entitlements SET status = ?")) {
      const [status, updatedAt, tenantId] = args as [EntitlementStatus, string, string];
      const existing = entitlements.get(tenantId);
      if (!existing) return { success: true, meta: { changes: 0 } };
      existing.status = status;
      existing.updated_at_utc = updatedAt;
      return { success: true, meta: { changes: 1 } };
    }
    if (sql.startsWith("UPDATE tenant_entitlements SET calls_used = calls_used + 1")) {
      const [updatedAt, tenantId] = args as [string, string];
      const existing = entitlements.get(tenantId);
      if (!existing || existing.status !== "active" || existing.calls_used >= existing.monthly_call_limit) {
        return { success: true, meta: { changes: 0 } };
      }
      existing.calls_used += 1;
      existing.updated_at_utc = updatedAt;
      return { success: true, meta: { changes: 1 } };
    }
    if (sql.startsWith("INSERT INTO billing_ledger")) {
      const [receipt_seq, tenant_id, provider, provider_ref, tier_id, currency, base_minor, tax_minor, total_minor, tax_regime, sac_or_purpose_code, prev_receipt_hash, receipt_hash, created_at_utc] =
        args as [number, string, string, string, string, BillingCurrency, number, number, number, string, string, string, string, string];
      ledger.push({ id: ledger.length + 1, receipt_seq, tenant_id, provider, provider_ref, tier_id, currency, base_minor, tax_minor, total_minor, tax_regime, sac_or_purpose_code, prev_receipt_hash, receipt_hash, created_at_utc });
      return { success: true, meta: { changes: 1, last_row_id: ledger.length } };
    }
    throw new Error(`Unsupported mock D1 run SQL: ${sql}`);
  }

  function execFirst<T>(sql: string, args: readonly D1BindValue[]): T | null {
    if (sql.includes("FROM tenant_entitlements WHERE tenant_id = ?")) {
      const row = entitlements.get(args[0] as string);
      return (row ? { ...row } : null) as T | null;
    }
    if (sql.includes("FROM billing_ledger ORDER BY receipt_seq DESC LIMIT 1")) {
      const last = ledger[ledger.length - 1];
      return (last ? { receipt_seq: last.receipt_seq, receipt_hash: last.receipt_hash } : null) as T | null;
    }
    throw new Error(`Unsupported mock D1 first SQL: ${sql}`);
  }

  function execAll<T>(sql: string, args: readonly D1BindValue[]): D1AllResult<T> {
    if (sql.includes("FROM billing_ledger WHERE tenant_id = ?")) {
      return { results: ledger.filter((r) => r.tenant_id === (args[0] as string)) as unknown as readonly T[] };
    }
    throw new Error(`Unsupported mock D1 all SQL: ${sql}`);
  }

  return {
    webhooks,
    entitlements,
    ledger,
    prepare(sql: string): D1PreparedStatementLike {
      let bound: readonly D1BindValue[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...values) { bound = values; return stmt; },
        async first<T>() { return execFirst<T>(sql, bound); },
        async run() { return execRun(sql, bound); },
        async all<T>() { return execAll<T>(sql, bound); },
      };
      return stmt;
    },
  };
}

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function signTestJwtHs256(claims: Readonly<Record<string, unknown>>, secret: string): Promise<string> {
  const headerSeg = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadSeg = toBase64Url(JSON.stringify(claims));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${headerSeg}.${payloadSeg}`));
  return `${headerSeg}.${payloadSeg}.${toBase64Url(new Uint8Array(sig))}`;
}
