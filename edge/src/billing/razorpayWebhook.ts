import { constantTimeEqual, hashTenantRef, type LedgerStore, sha256HexWeb } from "./ledgerStore.js";
import { resolveSkuQuote } from "./skuCatalog.js";

const TEXT_ENCODER = new TextEncoder();

export async function computeRazorpaySignatureHex(secret: string, rawBody: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, TEXT_ENCODER.encode(rawBody));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

type RazorpaySubscriptionEntity = {
  readonly id?: string;
  readonly current_end?: number;
  readonly notes?: Readonly<Record<string, unknown>>;
};

type RazorpayPaymentEntity = {
  readonly id?: string;
  readonly notes?: Readonly<Record<string, unknown>>;
};

type RazorpayWebhookBody = {
  readonly event?: string;
  readonly created_at?: number;
  readonly payload?: {
    readonly subscription?: { readonly entity?: RazorpaySubscriptionEntity };
    readonly payment?: { readonly entity?: RazorpayPaymentEntity };
  };
};

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function readStringNote(notes: Readonly<Record<string, unknown>> | undefined, key: string): string | null {
  const value = notes?.[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

const ACTIVATION_EVENTS = new Set([
  "subscription.authenticated",
  "subscription.activated",
  "subscription.charged",
]);
const REVOCATION_EVENTS = new Set(["subscription.halted", "subscription.cancelled"]);

export async function handleRazorpayWebhook(
  request: Request,
  webhookSecret: string | undefined,
  ledgerStore: LedgerStore,
  nowIsoUtc: string,
): Promise<Response> {
  if (!webhookSecret || webhookSecret.trim().length === 0) {
    return jsonResponse({ error: "RAZORPAY_WEBHOOK_SECRET_UNBOUND" }, 503);
  }
  const providedSig = request.headers.get("x-razorpay-signature")?.trim().toLowerCase() ?? "";
  if (providedSig.length === 0) {
    return jsonResponse({ error: "INVALID_RAZORPAY_SIGNATURE" }, 401);
  }
  const rawBody = await request.text();
  const expectedSig = await computeRazorpaySignatureHex(webhookSecret, rawBody);
  if (!constantTimeEqual(providedSig, expectedSig)) {
    return jsonResponse({ error: "INVALID_RAZORPAY_SIGNATURE" }, 401);
  }

  let parsed: RazorpayWebhookBody;
  try {
    parsed = JSON.parse(rawBody) as RazorpayWebhookBody;
  } catch {
    return jsonResponse({ error: "INVALID_WEBHOOK_JSON" }, 400);
  }
  const eventName = typeof parsed.event === "string" ? parsed.event : "";
  const subEntity = parsed.payload?.subscription?.entity;
  const payEntity = parsed.payload?.payment?.entity;
  const providerRef = subEntity?.id ?? payEntity?.id ?? "";
  const eventIdHeader = request.headers.get("x-razorpay-event-id")?.trim();
  const payloadSha256 = await sha256HexWeb(rawBody);
  const eventId = eventIdHeader && eventIdHeader.length > 0 ? eventIdHeader : `${eventName}:${providerRef}:${payloadSha256.slice(0, 12)}`;

  const isNew = await ledgerStore.recordWebhookOnce("razorpay", eventId, nowIsoUtc, payloadSha256);
  if (!isNew) {
    return jsonResponse({ ok: true, deduplicated: true, event_id: eventId }, 200);
  }

  const notes = subEntity?.notes ?? payEntity?.notes;
  const tenantId = readStringNote(notes, "tenant_id");
  const tierId = readStringNote(notes, "tier_id");

  if (ACTIVATION_EVENTS.has(eventName)) {
    if (!tenantId || !tierId || !providerRef) {
      return jsonResponse({ error: "MISSING_SUBSCRIPTION_METADATA" }, 400);
    }
    const sku = resolveSkuQuote(tierId, "INR");
    if (!sku.ok) return jsonResponse({ error: sku.code }, 400);
    const periodEndUtc = typeof subEntity?.current_end === "number"
      ? new Date(subEntity.current_end * 1000).toISOString()
      : null;
    await ledgerStore.upsertEntitlement({
      tenant_id: tenantId,
      tier_id: sku.quote.tier_id,
      status: "active",
      monthly_call_limit: sku.quote.monthly_call_limit,
      period_end_utc: periodEndUtc,
      updated_at_utc: nowIsoUtc,
      reset_usage: eventName === "subscription.activated" || eventName === "subscription.charged",
    });
    const ledgerRow = await ledgerStore.appendLedgerEntry({
      tenant_id: tenantId,
      provider: "razorpay",
      provider_ref: providerRef,
      tier_id: sku.quote.tier_id,
      currency: "INR",
      base_minor: sku.quote.pricing.base_minor,
      tax_minor: sku.quote.pricing.tax_minor,
      total_minor: sku.quote.pricing.total_minor,
      tax_regime: sku.quote.pricing.tax_regime,
      sac_or_purpose_code: sku.quote.pricing.sac_or_purpose_code,
      created_at_utc: nowIsoUtc,
    });
    return jsonResponse(
      {
        ok: true,
        event: eventName,
        tenant_ref: await hashTenantRef(tenantId),
        receipt_seq: ledgerRow.receipt_seq,
        receipt_hash: ledgerRow.receipt_hash,
      },
      200,
    );
  }

  if (REVOCATION_EVENTS.has(eventName)) {
    if (!tenantId) return jsonResponse({ error: "MISSING_TENANT_METADATA" }, 400);
    const nextStatus = eventName === "subscription.halted" ? "past_due" : "cancelled";
    await ledgerStore.updateEntitlementStatus(tenantId, nextStatus, nowIsoUtc);
    return jsonResponse({ ok: true, event: eventName, status: nextStatus, tenant_ref: await hashTenantRef(tenantId) }, 200);
  }

  return jsonResponse({ ok: true, ignored: true, event: eventName }, 200);
}
