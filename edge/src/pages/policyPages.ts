export type PolicyPageSlug = "/terms" | "/privacy" | "/refund" | "/contact";

const PAGE_CSS = `*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;line-height:1.6}
.wrap{max-width:860px;margin:0 auto;padding:24px 16px}
.nav{display:flex;gap:14px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:20px;padding-bottom:12px;border-bottom:1px solid #E0E2E0}
.nav a{color:#0B57D0;text-decoration:none;font-weight:600;font-size:14px}
.card{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:12px;padding:24px}
h1{margin:0 0 12px;font-size:24px;line-height:1.25}
h2{margin:18px 0 8px;font-size:16px}
p,li{font-size:14px;color:#303134}
.disc{margin-top:20px;padding:12px;border-radius:8px;background:#FAF6EE;border:1px solid #E0E2E0;font-size:13px}`;

function renderPolicyLayout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | BharatStatute — SriGenMedia</title>
<style>${PAGE_CSS}</style>
</head>
<body>
<main class="wrap">
  <nav class="nav" aria-label="Site navigation">
    <a href="/">BharatStatute (statute.srigenmedia.com)</a>
    <div style="display:flex;gap:14px;flex-wrap:wrap">
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/refund">Refund &amp; Cancellation</a>
      <a href="/contact">Contact</a>
    </div>
  </nav>
  <article class="card">
    <h1>${title}</h1>
    ${bodyHtml}
    <aside class="disc">
      <strong>Statutory Disclaimer:</strong> BharatStatute is a deterministic statutory engineering oracle operated by SriGenMedia (Bengaluru, India). Outputs are engineering compliance calculations and do not constitute formal legal counsel.
    </aside>
  </article>
</main>
</body>
</html>`;
}

const TERMS_HTML = renderPolicyLayout(
  "Terms of Service",
  `<p>These Terms govern access to <strong>BharatStatute</strong> (<code>com.srigenmedia/bharat-statute</code>) operated by <strong>SriGenMedia</strong>, Bengaluru, India.</p>
  <h2>1. Service Scope &amp; Non-Legal-Counsel Disclaimer</h2>
  <p>BharatStatute provides deterministic statutory engineering calculations for Indian DPDP Act 2023 / Rules 2025, CERT-In 2022 Directions, GST / Form RFD-11 LUT, and FEMA 23(R)/2026-RB EDF compliance. It is not a law firm and does not provide formal legal counsel.</p>
  <h2>2. Authorized API &amp; Billing Rails</h2>
  <p>Domestic Indian subscriptions in INR are billed via Razorpay with 18% GST (SAC 998315). International USD subscriptions are billed via PayPal as 0% Export LUT (Form RFD-11, Purpose Code P0802). Entitlements activate solely upon verified payment webhook confirmation.</p>
  <h2>3. Fair Use &amp; Overage Handling</h2>
  <p>Monthly tool-call quotas are enforced per tenant. Exhausted quotas return HTTP 402 with upgrade or compute-unit top-up instructions via <code>https://vashishta.srigenmedia.com/402</code>.</p>`,
);

const PRIVACY_HTML = renderPolicyLayout(
  "Privacy & Zero-PII Policy",
  `<p><strong>SriGenMedia</strong> (Bengaluru, India) operates BharatStatute under a strict <strong>Zero-PII Wire &amp; Storage Invariant</strong>.</p>
  <h2>1. Zero Raw Data Principal PII</h2>
  <p>BharatStatute MCP tools reject personal identifiers, emails, phone numbers, Aadhaar/PAN strings, and credentials at the input guard boundary. No raw Data Principal PII is stored in Cloudflare D1 databases or Worker logs.</p>
  <h2>2. Pseudonymous Telemetry &amp; Billing Records</h2>
  <p>Tenant references in operational logs are SHA-256 hashed. Billing ledgers store only non-PII tenant identifiers, SKU codes, tax regimes (18% GST / 0% LUT), SAC/purpose codes, and tamper-evident SHA-256 receipt chains.</p>
  <h2>3. Inquiries</h2>
  <p>Privacy and DPDP grievance inquiries may be sent to <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a>.</p>`,
);

const REFUND_HTML = renderPolicyLayout(
  "Refund & Cancellation Policy",
  `<p>BharatStatute subscriptions are billed on a recurring monthly or 30-day pilot basis by <strong>SriGenMedia</strong>, Bengaluru, India.</p>
  <h2>1. Cancel Anytime</h2>
  <p>You may cancel your subscription at any time prior to the next billing cycle to stop future renewals. Access remains active through the end of the current paid period unless terminated for abuse.</p>
  <h2>2. Refund SLA (5-7 Business Days)</h2>
  <p>Duplicate charges or verified uncredited billing errors are eligible for a full refund. Approved refunds are processed within <strong>5-7 business days</strong> back to the original Razorpay or PayPal payment method.</p>
  <h2>3. Billing Support</h2>
  <p>Include your payment reference ID and tenant identifier when contacting <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a>.</p>`,
);

const CONTACT_HTML = renderPolicyLayout(
  "Contact & Grievance Redressal",
  `<p><strong>Operator:</strong> SriGenMedia</p>
  <p><strong>Jurisdiction &amp; Office:</strong> Bengaluru, Karnataka, India</p>
  <p><strong>Support &amp; Billing Email:</strong> <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a></p>
  <p><strong>Canonical Resource URI:</strong> <code>https://statute.srigenmedia.com/mcp</code></p>
  <h2>Response &amp; Grievance Window</h2>
  <p>Billing, webhook reconciliation, and DPDP grievance inquiries are acknowledged within 24 business hours and resolved in line with statutory timelines.</p>`,
);

const POLICY_MAP: Readonly<Record<PolicyPageSlug, string>> = Object.freeze({
  "/terms": TERMS_HTML,
  "/privacy": PRIVACY_HTML,
  "/refund": REFUND_HTML,
  "/contact": CONTACT_HTML,
});

export function renderPolicyPage(pathname: string): Response | null {
  if (!Object.prototype.hasOwnProperty.call(POLICY_MAP, pathname)) return null;
  const html = POLICY_MAP[pathname as PolicyPageSlug];
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
