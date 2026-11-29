import { type BillingCurrency, type StatuteTierId } from "./skuCatalog.js";

export type D1BindValue = string | number | null;
export interface D1ExecMeta { readonly changes?: number; readonly last_row_id?: number; }
export interface D1RunResult { readonly success: boolean; readonly meta?: D1ExecMeta; }
export interface D1AllResult<T> { readonly results: readonly T[]; }
export interface D1PreparedStatementLike {
  bind(...values: readonly D1BindValue[]): D1PreparedStatementLike;
  first<T>(): Promise<T | null>;
  run(): Promise<D1RunResult>;
  all<T>(): Promise<D1AllResult<T>>;
}
export interface D1DatabaseLike { prepare(sql: string): D1PreparedStatementLike; }

export type EntitlementStatus = "inactive" | "active" | "past_due" | "cancelled";
export type TenantEntitlement = {
  readonly tenant_id: string;
  readonly tier_id: string;
  readonly status: EntitlementStatus;
  readonly monthly_call_limit: number;
  readonly calls_used: number;
  readonly period_end_utc: string | null;
  readonly updated_at_utc: string;
};

export type BillingLedgerRow = {
  readonly id?: number;
  readonly receipt_seq: number;
  readonly tenant_id: string;
  readonly provider: string;
  readonly provider_ref: string;
  readonly tier_id: string;
  readonly currency: BillingCurrency;
  readonly base_minor: number;
  readonly tax_minor: number;
  readonly total_minor: number;
  readonly tax_regime: string;
  readonly sac_or_purpose_code: string;
  readonly prev_receipt_hash: string;
  readonly receipt_hash: string;
  readonly created_at_utc: string;
};

export type NewLedgerEntryInput = Omit<BillingLedgerRow, "id" | "receipt_seq" | "prev_receipt_hash" | "receipt_hash"> & {
  readonly provider: "razorpay" | "paypal";
  readonly tier_id: StatuteTierId;
};

export type QuotaConsumeOutcome =
  | { readonly allowed: true; readonly entitlement: TenantEntitlement }
  | { readonly allowed: false; readonly reason: "INACTIVE" | "QUOTA_EXHAUSTED"; readonly entitlement: TenantEntitlement | null };

const TEXT_ENCODER = new TextEncoder();
export const GENESIS_RECEIPT_HASH = "GENESIS_0000";

export async function sha256HexWeb(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", TEXT_ENCODER.encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (i < a.length ? a.charCodeAt(i) : 0) ^ (i < b.length ? b.charCodeAt(i) : 0);
  }
  return diff === 0;
}

export async function hashTenantRef(tenantId: string): Promise<string> {
  return (await sha256HexWeb(`tenant:${tenantId}`)).slice(0, 16);
}

export type UpsertEntitlementInput = {
  readonly tenant_id: string;
  readonly tier_id: string;
  readonly status: EntitlementStatus;
  readonly monthly_call_limit: number;
  readonly period_end_utc: string | null;
  readonly updated_at_utc: string;
  readonly reset_usage?: boolean;
};

export interface LedgerStore {
  recordWebhookOnce(provider: string, eventId: string, receivedAtUtc: string, payloadSha256: string): Promise<boolean>;
  getEntitlement(tenantId: string): Promise<TenantEntitlement | null>;
  upsertEntitlement(input: UpsertEntitlementInput): Promise<void>;
  updateEntitlementStatus(tenantId: string, status: EntitlementStatus, updatedAtUtc: string): Promise<void>;
  consumeCallQuota(tenantId: string, nowUtc: string): Promise<QuotaConsumeOutcome>;
  appendLedgerEntry(input: NewLedgerEntryInput): Promise<BillingLedgerRow>;
  listLedgerEntries(tenantId: string): Promise<readonly BillingLedgerRow[]>;
}

export function createLedgerStore(db: D1DatabaseLike): LedgerStore {
  return {
    async recordWebhookOnce(provider, eventId, receivedAtUtc, payloadSha256) {
      const res = await db
        .prepare("INSERT OR IGNORE INTO webhook_events (provider, event_id, received_at_utc, payload_sha256) VALUES (?1, ?2, ?3, ?4)")
        .bind(provider, eventId, receivedAtUtc, payloadSha256)
        .run();
      return (res.meta?.changes ?? 0) > 0;
    },
    async getEntitlement(tenantId) {
      return db
        .prepare("SELECT tenant_id, tier_id, status, monthly_call_limit, calls_used, period_end_utc, updated_at_utc FROM tenant_entitlements WHERE tenant_id = ?1")
        .bind(tenantId)
        .first<TenantEntitlement>();
    },
    async upsertEntitlement(input) {
      const resetClause = input.reset_usage ? ", calls_used=0" : "";
      const sql = `INSERT INTO tenant_entitlements (tenant_id, tier_id, status, monthly_call_limit, calls_used, period_end_utc, updated_at_utc) VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6) ON CONFLICT(tenant_id) DO UPDATE SET tier_id=excluded.tier_id, status=excluded.status, monthly_call_limit=excluded.monthly_call_limit${resetClause}, period_end_utc=excluded.period_end_utc, updated_at_utc=excluded.updated_at_utc`;
      await db
        .prepare(sql)
        .bind(input.tenant_id, input.tier_id, input.status, input.monthly_call_limit, input.period_end_utc, input.updated_at_utc)
        .run();
    },
    async updateEntitlementStatus(tenantId, status, updatedAtUtc) {
      await db
        .prepare("UPDATE tenant_entitlements SET status = ?1, updated_at_utc = ?2 WHERE tenant_id = ?3")
        .bind(status, updatedAtUtc, tenantId)
        .run();
    },
    async consumeCallQuota(tenantId, nowUtc) {
      const res = await db
        .prepare("UPDATE tenant_entitlements SET calls_used = calls_used + 1, updated_at_utc = ?1 WHERE tenant_id = ?2 AND status = 'active' AND calls_used < monthly_call_limit")
        .bind(nowUtc, tenantId)
        .run();
      const entitlement = await this.getEntitlement(tenantId);
      if ((res.meta?.changes ?? 0) === 1 && entitlement) return { allowed: true, entitlement };
      const reason = entitlement?.status === "active" ? "QUOTA_EXHAUSTED" : "INACTIVE";
      return { allowed: false, reason, entitlement };
    },
    async appendLedgerEntry(input) {
      const latest = await db
        .prepare("SELECT receipt_seq, receipt_hash FROM billing_ledger ORDER BY receipt_seq DESC LIMIT 1")
        .first<{ readonly receipt_seq: number; readonly receipt_hash: string }>();
      const receiptSeq = latest ? latest.receipt_seq + 1 : 1;
      const prevHash = latest ? latest.receipt_hash : GENESIS_RECEIPT_HASH;
      const receiptHash = await sha256HexWeb(JSON.stringify({ receipt_seq: receiptSeq, ...input, prev_receipt_hash: prevHash }));
      await db
        .prepare(
          "INSERT INTO billing_ledger (receipt_seq, tenant_id, provider, provider_ref, tier_id, currency, base_minor, tax_minor, total_minor, tax_regime, sac_or_purpose_code, prev_receipt_hash, receipt_hash, created_at_utc) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
        )
        .bind(
          receiptSeq, input.tenant_id, input.provider, input.provider_ref, input.tier_id,
          input.currency, input.base_minor, input.tax_minor, input.total_minor,
          input.tax_regime, input.sac_or_purpose_code, prevHash, receiptHash, input.created_at_utc,
        )
        .run();
      return { receipt_seq: receiptSeq, ...input, prev_receipt_hash: prevHash, receipt_hash: receiptHash };
    },
    async listLedgerEntries(tenantId) {
      const res = await db
        .prepare("SELECT id, receipt_seq, tenant_id, provider, provider_ref, tier_id, currency, base_minor, tax_minor, total_minor, tax_regime, sac_or_purpose_code, prev_receipt_hash, receipt_hash, created_at_utc FROM billing_ledger WHERE tenant_id = ?1 ORDER BY receipt_seq ASC")
        .bind(tenantId)
        .all<BillingLedgerRow>();
      return res.results;
    },
  };
}
