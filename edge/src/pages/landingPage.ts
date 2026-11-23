import { STATUTE_SKU_CATALOG, STATUTE_TIER_ORDER } from "../billing/skuCatalog.js";

function formatInr(minor: number): string {
  return `INR ${(minor / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatUsd(minor: number): string {
  return `USD ${(minor / 100).toFixed(2)}`;
}

export function renderLandingPageHtml(): string {
  const tierCards = STATUTE_TIER_ORDER.map((tierId) => {
    const sku = STATUTE_SKU_CATALOG[tierId];
    return `<article class="tier">
      <div class="tier-top">
        <h2>${sku.display_name}</h2>
        <span class="pill num">${sku.monthly_call_limit.toLocaleString("en-US")} calls / ${sku.cadence === "30d" ? "30d" : "mo"}</span>
      </div>
      <div class="price-row num">
        <div><strong>${formatInr(sku.inr.base_minor)}</strong> + 18% GST (${formatInr(sku.inr.tax_minor)}) = <strong>${formatInr(sku.inr.total_minor)}</strong></div>
        <div class="sub">${sku.inr.sac_or_purpose_code} | Razorpay INR</div>
      </div>
      <div class="price-row num">
        <div><strong>${formatUsd(sku.usd.total_minor)}</strong> (${sku.usd.tax_regime})</div>
        <div class="sub">FEMA Purpose ${sku.usd.sac_or_purpose_code} | PayPal USD</div>
      </div>
    </article>`;
  }).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>BharatStatute | DPDP 2025, CERT-In &amp; FEMA EDF MCP Oracle</title>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;line-height:1.5}
.wrap{max-width:1120px;margin:0 auto;padding:24px 16px}
.topbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid #E0E2E0}
.brand{font-weight:700;font-size:18px;color:#1F1F1F;text-decoration:none}
.links{display:flex;gap:14px;flex-wrap:wrap}
.links a{color:#0B57D0;text-decoration:none;font-weight:600;font-size:14px}
.hero{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:14px;padding:22px;margin-top:18px}
.hero h1{margin:0 0 8px;font-size:26px;line-height:1.25}
.banner{margin-top:14px;padding:12px 14px;border-radius:10px;background:#FAF6EE;border:1px solid #E0E2E0;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.cta{background:#0B57D0;color:#FFFFFF;padding:8px 14px;border-radius:8px;text-decoration:none;font-weight:600;font-size:13px;white-space:nowrap}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:18px}
.tier{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:10px}
.tier-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.tier h2{margin:0;font-size:16px}
.pill{background:#E8F0FE;color:#0B57D0;border-radius:999px;padding:2px 8px;font-size:12px;font-weight:600;white-space:nowrap}
.num{font-variant-numeric:tabular-nums}
.price-row{border-top:1px solid #E0E2E0;padding-top:8px;font-size:13px}
.sub{font-size:12px;color:#444746;margin-top:2px}
footer{margin-top:24px;padding-top:14px;border-top:1px solid #E0E2E0;font-size:13px;color:#444746;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
</style>
</head>
<body>
<main class="wrap">
  <header class="topbar">
    <a class="brand" href="/">BharatStatute — SriGenMedia</a>
    <nav class="links" aria-label="Legal and policy links">
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/refund">Refund</a>
      <a href="/contact">Contact</a>
    </nav>
  </header>
  <section class="hero">
    <h1>Deterministic Indian Statutory MCP Oracle</h1>
    <p>DPDP Act 2023 &amp; Rules 2025, CERT-In 6h vs 72h breach deadlines, 22-language consent validation, GST 18% / 0% LUT, and FEMA 23(R)/2026-RB EDF verification over OAuth 2.1 MCP.</p>
    <div class="banner" role="status">
      <div><strong>Paid MCP Cockpit Locked:</strong> Live <code>tools/call</code> execution requires an OAuth 2.1 Bearer token (RFC 8707 audience <code>https://statute.srigenmedia.com/mcp</code>) and an active subscription entitlement.</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="cta" href="/diagnostic">Run Free May 2027 Readiness Diagnostic</a>
        <a class="cta" href="/.well-known/oauth-protected-resource" style="background:#FFFFFF;color:#0B57D0;border:1px solid #E0E2E0">OAuth Resource Metadata</a>
      </div>
    </div>
  </section>
  <section aria-label="Subscription tiers" class="grid">
    ${tierCards}
  </section>
  <footer>
    <span>SriGenMedia, Bengaluru, India | <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a></span>
    <span>Deterministic statutory engineering oracle — not formal legal counsel.</span>
  </footer>
</main>
</body>
</html>`;
}
