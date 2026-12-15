export type PolicyPageSlug = "/terms" | "/privacy" | "/refund" | "/security" | "/contact";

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
      <a href="/faq">FAQ</a>
      <a href="/trust">Trust</a>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/refund">Refund &amp; Cancellation</a>
      <a href="/security">Security</a>
      <a href="/contact">Contact</a>
    </div>
  </nav>
  <article class="card">
    <h1>${title}</h1>
    ${bodyHtml}
    <aside class="disc">
      <strong>Statutory Disclaimer:</strong> BharatStatute is a deterministic statutory engineering pre-check oracle operated by SriGen Media (<code>UDYAM-KR-03-0780749</code>, MS Residency, Whitefield, Bengaluru 560066, Karnataka, India). Outputs are technical compliance aids and do not constitute formal legal, tax, CA, or regulatory certification advice.
    </aside>
  </article>
</main>
</body>
</html>`;
}

const TERMS_HTML = renderPolicyLayout(
  "Terms of Service",
  `<p>These Terms govern access to <strong>BharatStatute</strong> (<code>com.srigenmedia/bharat-statute</code>) operated by <strong>SriGen Media</strong> (<code>UDYAM-KR-03-0780749</code>), MS Residency, Whitefield, Bengaluru 560066, Karnataka, India.</p>
  <h2>1. Service Scope &amp; Non-Legal-Counsel Disclaimer</h2>
  <p>BharatStatute provides deterministic statutory engineering calculations for Indian DPDP Act 2023 / Rules 2025 (including S.O. 5458(E)), IT Act Sec 43A/SPDI interim posture, CERT-In 2022 Directions, MeitY G.S.R. 120(E) (Feb 2026) SGI readiness, GST / Form RFD-11 LUT, and FEMA 23(R)/2026-RB EDF compliance. It is not a law firm or CA firm and does not provide formal legal advice. Operators must be 18+ (DPDP Rules 10/11 guardian authorization where applicable).</p>
  <h2>2. Authorized Billing Rails, PO / NEFT &amp; 100% Pilot Credit</h2>
  <p>Domestic Indian subscriptions in INR are billed via Razorpay or Corporate PO / NEFT / RTGS on a GST Tax Invoice with 18% GST (SAC 998315, ITC-eligible). International USD subscriptions are billed via PayPal, Razorpay International, or wire under 0% Export LUT (Form RFD-11, Purpose Code P0802). <strong>100% Pilot Conversion Credit:</strong> 100% of the INR 25,000 (USD 300) base pilot fee is credited toward a recurring subscription upon conversion within 30 days. Self-serve entitlements activate upon verified webhook confirmation; PO/NEFT entitlements activate upon UTR verification.</p>
  <h2>3. Fair Use, Hard Quota Cap &amp; Governing Law</h2>
  <p>Monthly tool-call quotas are enforced atomically per tenant and stop cleanly with <strong>HTTP 402 Payment Required</strong> linking to <a href="https://statute.srigenmedia.com/#pricing"><code>https://statute.srigenmedia.com/#pricing</code></a>. Governed by Indian law; Bengaluru courts have exclusive jurisdiction.</p>`,
);

const PRIVACY_HTML = renderPolicyLayout(
  "Privacy & Zero-PII Policy",
  `<p><strong>SriGen Media</strong> (<code>UDYAM-KR-03-0780749</code>, Whitefield, Bengaluru 560066, India) operates BharatStatute under a strict <strong>Zero-PII Wire &amp; Storage Invariant</strong> compliant with India&rsquo;s DPDP Act 2023 &amp; Rules 2025.</p>
  <h2>1. Zero Raw Data Principal PII, 22-Language Notice Access &amp; Rules 10/11</h2>
  <p>BharatStatute rejects personal identifiers, emails, phone numbers, Aadhaar/PAN strings, and payment card numbers at the input guard boundary. No raw statutory inputs are stored in Cloudflare D1 (<code>statute-db</code>) or Worker logs. Disclosed subprocessors: Cloudflare, Google LLC (OIDC sign-in), Razorpay, and PayPal. Itemized DPDP Rule 3 notices in all <strong>22 Eighth Schedule Indian languages</strong> are available via <a href="mailto:dpo@srigenmedia.com">dpo@srigenmedia.com</a>; account age is restricted to 18+ unless verifiable guardian consent applies under Rules 10/11.</p>
  <h2>2. Withdrawal, Rule 8(2) Pre-Erasure, CERT-In 6h / DPBI 72h &amp; MeitY G.S.R. 120(E)</h2>
  <p>Users may access, correct, withdraw consent, or request tenant erasure via <a href="mailto:dpo@srigenmedia.com">dpo@srigenmedia.com</a> (30-day Grievance Officer SLA; Rule 8(2) 48-hour pre-erasure notice prior to purge; 7-day wipe; 8-year anonymized GST ledgers). Security incidents follow parallel <strong>6-hour CERT-In</strong> &amp; <strong>72-hour DPBI</strong> notifications, <strong>180-day India ICT log retention</strong> (NIC/NPL NTP sync), and <strong>MeitY G.S.R. 120(E)</strong> SGI provenance with a 3-hour unlawful synthetic content takedown SLA.</p>`,
);

const REFUND_HTML = renderPolicyLayout(
  "Refund & Cancellation Policy",
  `<p>BharatStatute subscriptions are billed on a recurring monthly or 30-day pilot basis by <strong>SriGen Media</strong>, Bengaluru, India.</p>
  <h2>1. Cancel Anytime &amp; 100% Pilot Fee Credit</h2>
  <p>You may cancel your subscription at any time prior to the next billing cycle to stop future renewals; access remains active through the end of the current paid period. Base 30-day pilot fees (INR 25,000 / USD 300) are 100% credited toward your first recurring subscription upon conversion within 30 days.</p>
  <h2>2. Refund SLA (5-7 Business Days)</h2>
  <p>Duplicate charges or verified uncredited billing errors are eligible for a full refund, processed within <strong>5-7 business days</strong> back to the original payment method (or NEFT bank source).</p>
  <h2>3. Billing Support</h2>
  <p>Include your payment/UTR reference ID and tenant identifier when contacting <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a>.</p>`,
);

const SECURITY_HTML = renderPolicyLayout(
  "Security & Regulatory Compliance",
  `<h2>Coordinated Vulnerability Disclosure (RFC 9116) &amp; Safeguards</h2>
  <p>Report security issues to <a href="mailto:security@srigenmedia.com">security@srigenmedia.com</a> or see <a href="/.well-known/security.txt">/.well-known/security.txt</a>. Privacy/DPDP Grievance Officer: <a href="mailto:dpo@srigenmedia.com">dpo@srigenmedia.com</a>.</p>
  <ul><li><b>Transport &amp; Headers:</b> TLS 1.3, HSTS preload, strict CSP, <code>X-Frame-Options: DENY</code>, and <code>Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()</code>.</li>
  <li><b>CERT-In &amp; DPDP SLAs:</b> Parallel 6-hour CERT-In &amp; 72-hour DPBI breach notifications, 180-day India ICT logs synced to NIC/NPL NTP, and 3-hour MeitY G.S.R. 120(E) unlawful SGI takedown.</li></ul>`,
);

const CONTACT_HTML = renderPolicyLayout(
  "Contact, Vendor Onboarding & Grievance Redressal",
  `<p><strong>Operator:</strong> SriGen Media (<code>UDYAM-KR-03-0780749</code>) | <strong>Location:</strong> MS Residency, Whitefield, Bengaluru 560066, Karnataka, India</p>
  <p><strong>Support &amp; PO / NEFT Pro-Forma:</strong> <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a> &middot; <strong>Grievance Officer / DPO (22-language notice access, 30-day SLA):</strong> <a href="mailto:dpo@srigenmedia.com">dpo@srigenmedia.com</a> &middot; <strong>Security Desk:</strong> <a href="mailto:security@srigenmedia.com">security@srigenmedia.com</a></p>
  <p><strong>Canonical Resource URI:</strong> <code>https://statute.srigenmedia.com/mcp</code></p>
  <h2>Vendor Onboarding Credentials &amp; Response SLA</h2>
  <p>Verified GSTIN, Udyam MSME registration, Form GST RFD-11 LUT ARN, and NEFT bank details are furnished on our official Pro-Forma Invoice and Vendor Onboarding Kit upon procurement request. Billing, DPA, and DPDP grievance inquiries are acknowledged within 24 business hours.</p>`,
);

const POLICY_MAP: Readonly<Record<PolicyPageSlug, string>> = Object.freeze({
  "/terms": TERMS_HTML,
  "/privacy": PRIVACY_HTML,
  "/refund": REFUND_HTML,
  "/security": SECURITY_HTML,
  "/contact": CONTACT_HTML,
});

export function renderPolicyPage(pathname: string): Response | null {
  if (!Object.prototype.hasOwnProperty.call(POLICY_MAP, pathname)) return null;
  const html = POLICY_MAP[pathname as PolicyPageSlug];
  return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
}
