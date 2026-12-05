export type StatuteTierId = "starter_ca" | "fiduciary_core" | "enterprise_gcc" | "pilot_30d";
export type BillingCurrency = "USD" | "INR";

export type CurrencySkuPricing = {
  readonly currency: BillingCurrency;
  readonly base_minor: number;
  readonly tax_minor: number;
  readonly total_minor: number;
  readonly tax_regime: string;
  readonly sac_or_purpose_code: string;
};

export type StatuteSkuEntry = {
  readonly tier_id: StatuteTierId;
  readonly display_name: string;
  readonly cadence: "monthly" | "30d";
  readonly monthly_call_limit: number;
  readonly razorpay_plan_id: string;
  readonly paypal_plan_id: string;
  readonly usd: CurrencySkuPricing;
  readonly inr: CurrencySkuPricing;
};

export type ResolvedSkuQuote = {
  readonly tier_id: StatuteTierId;
  readonly display_name: string;
  readonly cadence: "monthly" | "30d";
  readonly monthly_call_limit: number;
  readonly razorpay_plan_id: string;
  readonly paypal_plan_id: string;
  readonly pricing: CurrencySkuPricing;
};

export type SkuResolutionResult =
  | { readonly ok: true; readonly quote: ResolvedSkuQuote }
  | { readonly ok: false; readonly status: 400; readonly code: string; readonly reason: string };

const freezeEntry = (entry: StatuteSkuEntry): StatuteSkuEntry =>
  Object.freeze({
    ...entry,
    usd: Object.freeze({ ...entry.usd }),
    inr: Object.freeze({ ...entry.inr }),
  });

export const STATUTE_SKU_CATALOG: Readonly<Record<StatuteTierId, StatuteSkuEntry>> = Object.freeze({
  starter_ca: freezeEntry({
    tier_id: "starter_ca",
    display_name: "Starter CA / Boutique Practice",
    cadence: "monthly",
    monthly_call_limit: 2500,
    razorpay_plan_id: "plan_U3hnYjkkIYYs24",
    paypal_plan_id: "P-92X83339RM695563WNMCH2CA",
    usd: { currency: "USD", base_minor: 9900, tax_minor: 0, total_minor: 9900, tax_regime: "0% LUT", sac_or_purpose_code: "P0802" },
    inr: { currency: "INR", base_minor: 799900, tax_minor: 143982, total_minor: 943882, tax_regime: "18% GST", sac_or_purpose_code: "SAC 998315" },
  }),
  fiduciary_core: freezeEntry({
    tier_id: "fiduciary_core",
    display_name: "Fiduciary Core",
    cadence: "monthly",
    monthly_call_limit: 15000,
    razorpay_plan_id: "plan_U3hnZ2wQlaElhx",
    paypal_plan_id: "P-19W00686EY7423538NMCH2CA",
    usd: { currency: "USD", base_minor: 17900, tax_minor: 0, total_minor: 17900, tax_regime: "0% LUT", sac_or_purpose_code: "P0802" },
    inr: { currency: "INR", base_minor: 1499900, tax_minor: 269982, total_minor: 1769882, tax_regime: "18% GST", sac_or_purpose_code: "SAC 998315" },
  }),
  enterprise_gcc: freezeEntry({
    tier_id: "enterprise_gcc",
    display_name: "Enterprise GCC",
    cadence: "monthly",
    monthly_call_limit: 75000,
    razorpay_plan_id: "plan_U3hnZJAi3x1TcI",
    paypal_plan_id: "P-3JG649335K5994911NMCH2CI",
    usd: { currency: "USD", base_minor: 39900, tax_minor: 0, total_minor: 39900, tax_regime: "0% LUT", sac_or_purpose_code: "P0802" },
    inr: { currency: "INR", base_minor: 3299900, tax_minor: 593982, total_minor: 3893882, tax_regime: "18% GST", sac_or_purpose_code: "SAC 998315" },
  }),
  pilot_30d: freezeEntry({
    tier_id: "pilot_30d",
    display_name: "30-Day Compliance Pilot",
    cadence: "30d",
    monthly_call_limit: 25000,
    razorpay_plan_id: "plan_U3hnZd4M4CdAkv",
    paypal_plan_id: "P-7RX12475BA161230SNMCH2CI",
    usd: { currency: "USD", base_minor: 30000, tax_minor: 0, total_minor: 30000, tax_regime: "0% LUT", sac_or_purpose_code: "P0802" },
    inr: { currency: "INR", base_minor: 2500000, tax_minor: 450000, total_minor: 2950000, tax_regime: "18% GST", sac_or_purpose_code: "SAC 998315" },
  }),
});

export const STATUTE_TIER_ORDER: readonly StatuteTierId[] = Object.freeze([
  "starter_ca",
  "fiduciary_core",
  "enterprise_gcc",
  "pilot_30d",
]);

export function isStatuteTierId(value: unknown): value is StatuteTierId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(STATUTE_SKU_CATALOG, value);
}

export function resolveSkuQuote(
  tierId: unknown,
  currency: unknown,
  clientAmountMinor?: unknown,
): SkuResolutionResult {
  if (!isStatuteTierId(tierId)) {
    return { ok: false, status: 400, code: "INVALID_SKU_TIER", reason: "Unknown tier_id." };
  }
  if (currency !== "USD" && currency !== "INR") {
    return { ok: false, status: 400, code: "INVALID_CURRENCY", reason: "Currency must be USD or INR." };
  }
  const entry = STATUTE_SKU_CATALOG[tierId];
  const pricing = currency === "USD" ? entry.usd : entry.inr;
  if (clientAmountMinor !== undefined) {
    if (typeof clientAmountMinor !== "number" || !Number.isInteger(clientAmountMinor) || clientAmountMinor !== pricing.total_minor) {
      return {
        ok: false,
        status: 400,
        code: "CLIENT_PRICE_MISMATCH",
        reason: "Client-supplied amount does not match server SKU total.",
      };
    }
  }
  return {
    ok: true,
    quote: {
      tier_id: entry.tier_id,
      display_name: entry.display_name,
      cadence: entry.cadence,
      monthly_call_limit: entry.monthly_call_limit,
      razorpay_plan_id: entry.razorpay_plan_id,
      paypal_plan_id: entry.paypal_plan_id,
      pricing,
    },
  };
}

export type ConsentEmbedPlanId = "embed_free" | "embed_starter" | "embed_growth" | "embed_scale";
export type ConsentEmbedPlan = {
  readonly tier_id: ConsentEmbedPlanId;
  readonly display_name: string;
  readonly monthly_receipt_limit: number;
  readonly allow_hide_badge: boolean;
  readonly inr_base_minor: number;
  readonly inr_tax_minor: number;
  readonly inr_total_minor: number;
  readonly razorpay_plan_id: string | null;
};

export const CONSENT_EMBED_PLANS: Readonly<Record<ConsentEmbedPlanId, ConsentEmbedPlan>> = Object.freeze({
  embed_free: Object.freeze({ tier_id: "embed_free", display_name: "Free Embed", monthly_receipt_limit: 1000, allow_hide_badge: false, inr_base_minor: 0, inr_tax_minor: 0, inr_total_minor: 0, razorpay_plan_id: null }),
  embed_starter: Object.freeze({ tier_id: "embed_starter", display_name: "Starter Embed", monthly_receipt_limit: 25000, allow_hide_badge: true, inr_base_minor: 99900, inr_tax_minor: 17982, inr_total_minor: 117882, razorpay_plan_id: "plan_U8FlJ8JpWidTYl" }),
  embed_growth: Object.freeze({ tier_id: "embed_growth", display_name: "Growth Embed", monthly_receipt_limit: 150000, allow_hide_badge: true, inr_base_minor: 299900, inr_tax_minor: 53982, inr_total_minor: 353882, razorpay_plan_id: "plan_U8FlJQJfLiwisF" }),
  embed_scale: Object.freeze({ tier_id: "embed_scale", display_name: "Scale Embed", monthly_receipt_limit: 1000000, allow_hide_badge: true, inr_base_minor: 999900, inr_tax_minor: 179982, inr_total_minor: 1179882, razorpay_plan_id: "plan_U8FlJjHDofGOUT" }),
});
