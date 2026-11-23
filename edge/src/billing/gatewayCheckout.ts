import type { ResolvedSkuQuote } from "./skuCatalog.js";

export type GatewayFetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type GatewayCheckoutEnv = {
  readonly RAZORPAY_KEY_ID?: string;
  readonly RAZORPAY_KEY_SECRET?: string;
  readonly PAYPAL_CLIENT_ID?: string;
  readonly PAYPAL_CLIENT_SECRET?: string;
  readonly PAYPAL_API_BASE?: string;
};

export type HostedCheckoutOutcome =
  | { readonly ok: true; readonly subscription_id: string; readonly checkout_url: string; readonly plan_id: string }
  | { readonly ok: false; readonly status: 502 | 503; readonly code: string; readonly detail: string };

async function createRazorpaySubscription(
  quote: ResolvedSkuQuote,
  tenantId: string,
  idempotencyKey: string,
  env: GatewayCheckoutEnv,
  fetchFn: GatewayFetchLike,
): Promise<HostedCheckoutOutcome> {
  const keyId = String(env.RAZORPAY_KEY_ID ?? "").trim();
  const keySecret = String(env.RAZORPAY_KEY_SECRET ?? "").trim();
  if (!keyId || !keySecret) {
    return { ok: false, status: 503, code: "GATEWAY_SECRETS_MISSING", detail: "Razorpay credentials not bound." };
  }
  const rzpRes = await fetchFn("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
      "content-type": "application/json",
      "X-Razorpay-Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({
      plan_id: quote.razorpay_plan_id,
      total_count: quote.cadence === "30d" ? 1 : 12,
      quantity: 1,
      customer_notify: 0,
      notes: { tenant_id: tenantId, tier_id: quote.tier_id, product: "bharat_statute", sac_code: "998315" },
    }),
  });
  if (!rzpRes.ok) {
    return { ok: false, status: 502, code: "RAZORPAY_SUBSCRIPTION_FAILED", detail: `Razorpay HTTP ${rzpRes.status}.` };
  }
  const data = (await rzpRes.json()) as { readonly id?: string; readonly short_url?: string };
  const checkoutUrl = String(data.short_url ?? "").trim();
  if (!checkoutUrl) {
    return { ok: false, status: 502, code: "RAZORPAY_SUBSCRIPTION_FAILED", detail: "Missing Razorpay short_url." };
  }
  return { ok: true, subscription_id: String(data.id ?? "").trim(), checkout_url: checkoutUrl, plan_id: quote.razorpay_plan_id };
}

async function createPayPalSubscription(
  quote: ResolvedSkuQuote,
  tenantId: string,
  idempotencyKey: string,
  origin: string,
  env: GatewayCheckoutEnv,
  fetchFn: GatewayFetchLike,
): Promise<HostedCheckoutOutcome> {
  const clientId = String(env.PAYPAL_CLIENT_ID ?? "").trim();
  const clientSecret = String(env.PAYPAL_CLIENT_SECRET ?? "").trim();
  if (!clientId || !clientSecret) {
    return { ok: false, status: 503, code: "GATEWAY_SECRETS_MISSING", detail: "PayPal credentials not bound." };
  }
  const base = String(env.PAYPAL_API_BASE || "https://api-m.paypal.com").replace(/\/+$/, "");
  const tokRes = await fetchFn(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!tokRes.ok) {
    return { ok: false, status: 502, code: "PAYPAL_AUTH_FAILED", detail: `PayPal OAuth HTTP ${tokRes.status}.` };
  }
  const accessToken = String(((await tokRes.json()) as { readonly access_token?: string }).access_token ?? "").trim();
  if (!accessToken) {
    return { ok: false, status: 502, code: "PAYPAL_AUTH_FAILED", detail: "PayPal OAuth missing access_token." };
  }
  const subRes = await fetchFn(`${base}/v1/billing/subscriptions`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json", "PayPal-Request-Id": idempotencyKey },
    body: JSON.stringify({
      plan_id: quote.paypal_plan_id,
      custom_id: `${tenantId}|${quote.tier_id}`,
      application_context: {
        brand_name: "BharatStatute by SriGenMedia",
        user_action: "SUBSCRIBE_NOW",
        return_url: `${origin}/?checkout=success`,
        cancel_url: `${origin}/?checkout=cancelled`,
      },
    }),
  });
  if (!subRes.ok) {
    return { ok: false, status: 502, code: "PAYPAL_SUBSCRIPTION_FAILED", detail: `PayPal HTTP ${subRes.status}.` };
  }
  const subData = (await subRes.json()) as {
    readonly id?: string;
    readonly links?: ReadonlyArray<{ readonly rel?: string; readonly href?: string }>;
  };
  const approveUrl = String(subData.links?.find((l) => l.rel === "approve")?.href ?? "").trim();
  if (!approveUrl) {
    return { ok: false, status: 502, code: "PAYPAL_SUBSCRIPTION_FAILED", detail: "PayPal missing approve link." };
  }
  return { ok: true, subscription_id: String(subData.id ?? "").trim(), checkout_url: approveUrl, plan_id: quote.paypal_plan_id };
}

export async function createHostedCheckoutSession(
  provider: "razorpay" | "paypal",
  quote: ResolvedSkuQuote,
  tenantId: string,
  idempotencyKey: string,
  origin: string,
  env: GatewayCheckoutEnv,
  fetchFn: GatewayFetchLike,
): Promise<HostedCheckoutOutcome> {
  return provider === "razorpay"
    ? createRazorpaySubscription(quote, tenantId, idempotencyKey, env, fetchFn)
    : createPayPalSubscription(quote, tenantId, idempotencyKey, origin, env, fetchFn);
}
