import { hashTenantRef, type LedgerStore, sha256HexWeb } from "./ledgerStore.js";
import { resolveSkuQuote } from "./skuCatalog.js";

export type PayPalFetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type PayPalEnvConfig = {
  readonly webhookId?: string;
  readonly clientId?: string;
  readonly clientSecret?: string;
};

type PayPalWebhookEvent = {
  readonly id?: string;
  readonly event_type?: string;
  readonly resource?: {
    readonly id?: string;
    readonly custom_id?: string;
    readonly billing_info?: { readonly next_billing_time?: string };
  };
};

const REQUIRED_PAYPAL_HEADERS = [
  "paypal-transmission-id",
  "paypal-transmission-time",
  "paypal-transmission-sig",
  "paypal-cert-url",
  "paypal-auth-algo",
] as const;

const TRUSTED_PAYPAL_CERT_HOSTS = new Set(["api.paypal.com", "api-m.paypal.com"]);

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export function isTrustedPayPalCertUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      TRUSTED_PAYPAL_CERT_HOSTS.has(parsed.hostname) &&
      parsed.username === "" &&
      parsed.password === "" &&
      (parsed.port === "" || parsed.port === "443")
    );
  } catch {
    return false;
  }
}

function parseCustomId(customId: string | undefined): { readonly tenantId: string; readonly tierId: string } | null {
  if (!customId || customId.trim().length === 0) return null;
  const trimmed = customId.trim();
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as { readonly tenant_id?: unknown; readonly tier_id?: unknown };
      if (typeof obj.tenant_id === "string" && typeof obj.tier_id === "string") {
        return { tenantId: obj.tenant_id, tierId: obj.tier_id };
      }
    } catch {
      return null;
    }
  }
  const sep = trimmed.indexOf("|");
  if (sep <= 0 || sep === trimmed.length - 1) return null;
  return { tenantId: trimmed.slice(0, sep), tierId: trimmed.slice(sep + 1) };
}

export async function handlePayPalWebhook(
  request: Request,
  config: PayPalEnvConfig,
  ledgerStore: LedgerStore,
  fetchFn: PayPalFetchLike,
  nowIsoUtc: string,
): Promise<Response> {
  const headerValues: Record<string, string> = {};
  for (const name of REQUIRED_PAYPAL_HEADERS) {
    const val = request.headers.get(name)?.trim() ?? "";
    if (val.length === 0) {
      return jsonResponse({ error: "MISSING_PAYPAL_WEBHOOK_HEADERS", missing: name }, 401);
    }
    headerValues[name] = val;
  }

  if (!config.webhookId?.trim() || !config.clientId?.trim() || !config.clientSecret?.trim()) {
    return jsonResponse({ error: "PAYPAL_WEBHOOK_CONFIG_UNBOUND" }, 503);
  }

  const certUrl = headerValues["paypal-cert-url"] ?? "";
  if (!isTrustedPayPalCertUrl(certUrl)) {
    return jsonResponse({ error: "UNTRUSTED_PAYPAL_CERT_URL" }, 401);
  }

  const rawBody = await request.text();
  let webhookEvent: PayPalWebhookEvent;
  try {
    webhookEvent = JSON.parse(rawBody) as PayPalWebhookEvent;
  } catch {
    return jsonResponse({ error: "INVALID_WEBHOOK_JSON" }, 400);
  }

  const basicCreds = btoa(`${config.clientId}:${config.clientSecret}`);
  const verifyRes = await fetchFn("https://api-m.paypal.com/v1/notifications/verify-webhook-signature", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Basic ${basicCreds}`,
    },
    body: JSON.stringify({
      auth_algo: headerValues["paypal-auth-algo"],
      cert_url: certUrl,
      transmission_id: headerValues["paypal-transmission-id"],
      transmission_sig: headerValues["paypal-transmission-sig"],
      transmission_time: headerValues["paypal-transmission-time"],
      webhook_id: config.webhookId,
      webhook_event: webhookEvent,
    }),
  });
  if (!verifyRes.ok) {
    return jsonResponse({ error: "PAYPAL_SIGNATURE_VERIFICATION_FAILED" }, 401);
  }
  const verifyPayload = (await verifyRes.json()) as { readonly verification_status?: string };
  if (verifyPayload.verification_status !== "SUCCESS") {
    return jsonResponse({ error: "PAYPAL_SIGNATURE_VERIFICATION_FAILED" }, 401);
  }

  const payloadSha256 = await sha256HexWeb(rawBody);
  const eventId = webhookEvent.id?.trim() || headerValues["paypal-transmission-id"] || payloadSha256;
  const isNew = await ledgerStore.recordWebhookOnce("paypal", eventId, nowIsoUtc, payloadSha256);
  if (!isNew) {
    return jsonResponse({ ok: true, deduplicated: true, event_id: eventId }, 200);
  }

  const eventType = webhookEvent.event_type ?? "";
  const parsedCustom = parseCustomId(webhookEvent.resource?.custom_id);
  const providerRef = webhookEvent.resource?.id ?? eventId;

  if (eventType === "BILLING.SUBSCRIPTION.ACTIVATED" || eventType === "PAYMENT.SALE.COMPLETED") {
    if (!parsedCustom) return jsonResponse({ error: "MISSING_SUBSCRIPTION_CUSTOM_ID" }, 400);
    const sku = resolveSkuQuote(parsedCustom.tierId, "USD");
    if (!sku.ok) return jsonResponse({ error: sku.code }, 400);
    await ledgerStore.upsertEntitlement({
      tenant_id: parsedCustom.tenantId,
      tier_id: sku.quote.tier_id,
      status: "active",
      monthly_call_limit: sku.quote.monthly_call_limit,
      period_end_utc: webhookEvent.resource?.billing_info?.next_billing_time ?? null,
      updated_at_utc: nowIsoUtc,
      reset_usage: true,
    });
    const ledgerRow = await ledgerStore.appendLedgerEntry({
      tenant_id: parsedCustom.tenantId,
      provider: "paypal",
      provider_ref: providerRef,
      tier_id: sku.quote.tier_id,
      currency: "USD",
      base_minor: sku.quote.pricing.base_minor,
      tax_minor: sku.quote.pricing.tax_minor,
      total_minor: sku.quote.pricing.total_minor,
      tax_regime: "0% Export LUT (Form RFD-11)",
      sac_or_purpose_code: sku.quote.pricing.sac_or_purpose_code,
      created_at_utc: nowIsoUtc,
    });
    return jsonResponse(
      {
        ok: true,
        event_type: eventType,
        tenant_ref: await hashTenantRef(parsedCustom.tenantId),
        receipt_seq: ledgerRow.receipt_seq,
        prev_receipt_hash: ledgerRow.prev_receipt_hash,
        receipt_hash: ledgerRow.receipt_hash,
      },
      200,
    );
  }

  if (eventType.endsWith("CANCELLED") || eventType.endsWith("SUSPENDED")) {
    if (!parsedCustom) return jsonResponse({ error: "MISSING_SUBSCRIPTION_CUSTOM_ID" }, 400);
    const nextStatus = eventType.endsWith("SUSPENDED") ? "past_due" : "cancelled";
    await ledgerStore.updateEntitlementStatus(parsedCustom.tenantId, nextStatus, nowIsoUtc);
    return jsonResponse(
      { ok: true, event_type: eventType, status: nextStatus, tenant_ref: await hashTenantRef(parsedCustom.tenantId) },
      200,
    );
  }

  return jsonResponse({ ok: true, ignored: true, event_type: eventType }, 200);
}
