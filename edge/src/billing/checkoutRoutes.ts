import { type AuthContext } from "../../../src/mcp/serverAdapter.js";
import { createHostedCheckoutSession, type GatewayCheckoutEnv, type GatewayFetchLike } from "./gatewayCheckout.js";
import { hashTenantRef, type LedgerStore } from "./ledgerStore.js";
import { type BillingCurrency, resolveSkuQuote, STATUTE_TIER_ORDER } from "./skuCatalog.js";

type CheckoutRequestBody = {
  readonly tier_id?: unknown;
  readonly currency?: unknown;
  readonly client_amount_minor?: unknown;
  readonly amount_minor?: unknown;
  readonly tenant_id?: unknown;
  readonly plan_id?: unknown;
  readonly razorpay_plan_id?: unknown;
  readonly paypal_plan_id?: unknown;
  readonly price?: unknown;
  readonly amount?: unknown;
};

const TAMPER_FIELDS: ReadonlyArray<keyof CheckoutRequestBody> = [
  "plan_id",
  "razorpay_plan_id",
  "paypal_plan_id",
  "price",
  "amount",
];

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export async function handleCheckoutRoute(
  request: Request,
  provider: "razorpay" | "paypal",
  auth: AuthContext,
  canonicalResourceUri: string,
  env: GatewayCheckoutEnv,
  fetchFn: GatewayFetchLike,
): Promise<Response> {
  let body: CheckoutRequestBody;
  try {
    const parsed: unknown = await request.json();
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse({ error: "INVALID_CHECKOUT_BODY" }, 400);
    }
    body = parsed as CheckoutRequestBody;
  } catch {
    return jsonResponse({ error: "INVALID_JSON" }, 400);
  }

  for (const field of TAMPER_FIELDS) {
    if (body[field] !== undefined) {
      return jsonResponse({ error: "CLIENT_PRICE_OR_PLAN_TAMPER", detail: `Rejected client-supplied ${field}.` }, 400);
    }
  }

  if (typeof body.tenant_id === "string" && body.tenant_id !== auth.tenant_id) {
    return jsonResponse({ error: "FORBIDDEN", code: "BOLA_TENANT_MISMATCH" }, 403);
  }

  const expectedCurrency: BillingCurrency = provider === "razorpay" ? "INR" : "USD";
  if (body.currency !== undefined && body.currency !== expectedCurrency) {
    return jsonResponse(
      { error: "CURRENCY_RAIL_MISMATCH", expected_currency: expectedCurrency },
      400,
    );
  }

  const clientAmount = body.client_amount_minor !== undefined ? body.client_amount_minor : body.amount_minor;
  const resolved = resolveSkuQuote(body.tier_id, expectedCurrency, clientAmount);
  if (!resolved.ok) {
    return jsonResponse({ error: resolved.code, detail: resolved.reason }, 400);
  }

  const tenantRef = await hashTenantRef(auth.tenant_id);
  const origin = new URL(canonicalResourceUri).origin;
  const rawIdemp = request.headers.get("Idempotency-Key")?.trim() ?? "";
  const idempotencyKey =
    rawIdemp.length >= 6
      ? rawIdemp
      : `statute_${tenantRef.slice(0, 8)}_${resolved.quote.tier_id}_${crypto.randomUUID().slice(0, 8)}`;

  const hosted = await createHostedCheckoutSession(
    provider,
    resolved.quote,
    auth.tenant_id,
    idempotencyKey,
    origin,
    env,
    fetchFn,
  );
  if (!hosted.ok) {
    return jsonResponse({ error: hosted.code, detail: hosted.detail }, hosted.status);
  }

  return jsonResponse(
    {
      ok: true,
      provider,
      checkout_mode: "hosted_subscription_pending_webhook",
      entitlement_activated: false,
      subscription_id: hosted.subscription_id,
      plan_id: hosted.plan_id,
      checkout_url: hosted.checkout_url,
      tenant_ref: tenantRef,
      quote: resolved.quote,
      checkout_metadata:
        provider === "razorpay"
          ? { notes: { tenant_id: auth.tenant_id, tier_id: resolved.quote.tier_id } }
          : { custom_id: `${auth.tenant_id}|${resolved.quote.tier_id}` },
      policy_links: {
        terms: `${origin}/terms`,
        privacy: `${origin}/privacy`,
        refund: `${origin}/refund`,
        contact: `${origin}/contact`,
      },
    },
    200,
  );
}

export async function handleGetEntitlementRoute(
  request: Request,
  auth: AuthContext,
  ledgerStore: LedgerStore,
  overagePortalUrl: string,
  canonicalResourceUri: string,
): Promise<Response> {
  const url = new URL(request.url);
  const requestedTenantId = url.searchParams.get("tenant_id");
  if (requestedTenantId && requestedTenantId !== auth.tenant_id) {
    return jsonResponse({ error: "FORBIDDEN", code: "BOLA_TENANT_MISMATCH" }, 403);
  }

  const entitlement = await ledgerStore.getEntitlement(auth.tenant_id);
  const origin = new URL(canonicalResourceUri).origin;
  const callsRemaining = entitlement
    ? Math.max(0, entitlement.monthly_call_limit - entitlement.calls_used)
    : 0;

  return jsonResponse(
    {
      tenant_ref: await hashTenantRef(auth.tenant_id),
      entitlement: entitlement
        ? {
            tier_id: entitlement.tier_id,
            status: entitlement.status,
            monthly_call_limit: entitlement.monthly_call_limit,
            calls_used: entitlement.calls_used,
            calls_remaining: callsRemaining,
            period_end_utc: entitlement.period_end_utc,
            updated_at_utc: entitlement.updated_at_utc,
          }
        : {
            tier_id: null,
            status: "inactive",
            monthly_call_limit: 0,
            calls_used: 0,
            calls_remaining: 0,
            period_end_utc: null,
            updated_at_utc: null,
          },
      overage_402: {
        compute_unit_sku: "SRG-COMPUTE-UNIT-V1",
        portal_url: overagePortalUrl,
        tiers_url: `${origin}/`,
        available_tiers: STATUTE_TIER_ORDER,
      },
    },
    200,
  );
}
