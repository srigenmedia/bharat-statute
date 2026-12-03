import { FAQ_SECTIONS } from "./faqData.js";

const PAGE_CSS = `*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;line-height:1.55}
.wrap{max-width:960px;margin:0 auto;padding:24px 16px}
.nav{display:flex;gap:14px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:20px;padding-bottom:12px;border-bottom:1px solid #E0E2E0}
.nav a{color:#0B57D0;text-decoration:none;font-weight:600;font-size:14px}
.card{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:12px;padding:20px;margin-bottom:16px}
h1{margin:0 0 8px;font-size:24px;line-height:1.25}
h2{margin:0 0 10px;font-size:17px}
details{border-top:1px solid #E0E2E0;padding:10px 0}
details:first-of-type{border-top:none}
summary{cursor:pointer;font-weight:600;font-size:14px;color:#1F1F1F}
details p{margin:8px 0 0;font-size:13.5px;color:#303134}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th,td{padding:8px 10px;border-bottom:1px solid #E0E2E0;text-align:left;vertical-align:top}
th{background:#FAF6EE;font-size:12px;text-transform:uppercase;color:#444746}
pre{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:12px;overflow-x:auto;font-size:12px}
.foot{margin-top:16px;font-size:12.5px;color:#444746}`;

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function layout(title: string, innerHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | BharatStatute — SriGenMedia</title>
<style>${PAGE_CSS}</style>
</head>
<body>
<main class="wrap">
  <nav class="nav" aria-label="Site navigation">
    <a href="/">BharatStatute (statute.srigenmedia.com)</a>
    <div style="display:flex;gap:14px;flex-wrap:wrap">
      <a href="/diagnostic">Diagnostic</a>
      <a href="/faq">Enterprise FAQ (44Q)</a>
      <a href="/trust">Trust &amp; InfoSec</a>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/refund">Refund</a>
      <a href="/contact">Contact</a>
    </div>
  </nav>
  ${innerHtml}
  <p class="foot"><strong>Statutory Disclaimer:</strong> Deterministic statutory engineering oracle — not formal legal counsel. Operated by SriGenMedia, Bengaluru, India (<a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a>).</p>
</main>
</body>
</html>`;
}

function renderFaqHtml(): string {
  const sections = FAQ_SECTIONS.map((sec) => {
    const qa = sec.items
      .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
      .join("");
    return `<section class="card"><h2>${esc(sec.heading)}</h2>${qa}</section>`;
  }).join("");
  return layout(
    "Enterprise FAQ (44 Questions)",
    `<section class="card"><h1>Enterprise Buyer, Legal &amp; InfoSec FAQ (Q1–Q44)</h1><p style="margin:0;color:#444746;font-size:14px">Covers DPDP Act 2023 &amp; Rules 2025, MeitY S.O. 5458(E), SC DNPA status, CERT-In 6h / 180d log stack &amp; Jan Vishwas INR 1 Cr penalty, FEMA 23(R)/(2)/2026-RB EDF, GST SAC 998315 / RFD-11 LUT, Zero-PII security, METR Q4 2026 verification proof, and PO/NEFT pilot terms.</p></section>${sections}`,
  );
}

function renderTrustHtml(): string {
  return layout(
    "Enterprise Trust, Zero-PII & Procurement Hub",
    `<section class="card">
      <h1>Enterprise Trust, Security &amp; Procurement Hub</h1>
      <p style="margin:0;color:#444746;font-size:14px">Transparent controls for bank CISOs, Privacy Counsel, DPOs, and Finance procurement teams.</p>
    </section>
    <section class="card">
      <h2>1. Hosting, Zero-PII &amp; Honest Compliance Posture</h2>
      <table>
        <tbody>
          <tr><th>Raw PII Custody</th><td><strong>Zero PII:</strong> <code>inputGuard</code> blocks emails, Aadhaar, PAN, Indian mobile numbers, and 16-digit cards pre-execution (<code>PII-01</code>). Zero statutory payloads stored or logged.</td></tr>
          <tr><th>Hosting &amp; D1 Region</th><td>Runs on Cloudflare Workers Global Anycast (not contractually India-geofenced without CF Enterprise Regional Services). <code>statute-db</code> D1 runs single-region <strong>APAC</strong> storing 3 non-PII billing/quota tables with SHA-256 hashed <code>tenant_id</code>.</td></tr>
          <tr><th>Auth, Crypto &amp; PQC</th><td>Google OIDC -&gt; RFC 8707 <code>HS256</code> JWTs, <code>403</code> BOLA checks, SHA-256 hash-chained ledger, Cloudflare Edge TLS 1.2+/1.3 hybrid PQC (<code>X25519MLKEM768</code>), 6m HSTS, XFO DENY, nosniff, CSP.</td></tr>
          <tr><th>SOC 2 / ISO 27001</th><td><strong>Honest Status:</strong> SriGenMedia does not yet hold SOC 2 Type II / ISO 27001 (Q2 2027 roadmap). Enterprise reviews pass via Zero-PII architectural scope elimination + DPA + pre-filled SIG-Lite within 2 business days.</td></tr>
          <tr><th>Docker / Self-Hosted</th><td><code>docker/mcp-bridge/Dockerfile</code> is a thin MIT stdio-to-HTTP bridge, not an offline engine. Air-gapped Docker/VPC engine licensing is available on Enterprise GCC agreements.</td></tr>
        </tbody>
      </table>
    </section>
    <section class="card">
      <h2>2. Disclosed Subprocessors &amp; Fail-Closed Matrix</h2>
      <table>
        <thead><tr><th>Subprocessor / Control</th><th>Purpose / Outage Behavior</th></tr></thead>
        <tbody>
          <tr><td>Cloudflare, Inc.</td><td>Edge Worker compute &amp; APAC D1 non-PII billing ledger.</td></tr>
          <tr><td>Google LLC (OIDC)</td><td>Workspace <code>id_token</code> verification at session issuance.</td></tr>
          <tr><td>Razorpay &amp; PayPal</td><td>INR (18% GST, SAC 998315) &amp; USD (0% LUT, P0802) webhook verification.</td></tr>
          <tr><td>Fail-Closed Determinations</td><td>Determinations &amp; CI gates return 401/402/503 on error — never false <code>compliant: true</code>. Quota hits stop cleanly at 402 (zero surprise overages).</td></tr>
        </tbody>
      </table>
    </section>
    <section class="card">
      <h2>3. Offline Zero-Trust Audit Receipt Verification (Q6)</h2>
      <p style="font-size:13.5px;margin:0 0 8px">Verify any <code>determination_sha256</code> locally in Node.js with zero reliance on our servers:</p>
      <pre>import { createHash } from "node:crypto";
const canon = (v) =&gt; (v === null || typeof v !== "object") ? JSON.stringify(v)
  : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : "{" + Object.keys(v).sort().flatMap((k) =&gt; v[k] === undefined ? [] : [JSON.stringify(k) + ":" + canon(v[k])]).join(",") + "}";
const computed = createHash("sha256").update(canon({ rulepack_version: env.rulepack_version, gazette_citations: env.gazette_citations, result: env.result }), "utf8").digest("hex");
console.log({ verified: computed === env.determination_sha256, computed });</pre>
    </section>
    <section class="card">
      <h2>4. Procurement: PO / NEFT / GST Tax Invoice &amp; 100% Pilot Credit</h2>
      <p style="margin:0;font-size:13.5px">Request our DPA, Vendor Onboarding Kit (GSTIN, Udyam MSME #, Form RFD-11 LUT ARN), or a <strong>INR 25,000 + 18% GST (SAC 998315)</strong> / <strong>USD 300 (0% LUT)</strong> Pro-Forma Invoice at <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a>. 100% of the base pilot fee credits toward recurring plans upon converting within 30 days.</p>
    </section>`,
  );
}

export function renderFaqOrTrustPage(pathname: string): Response | null {
  if (pathname === "/faq") {
    return new Response(renderFaqHtml(), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (pathname === "/trust") {
    return new Response(renderTrustHtml(), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  return null;
}
