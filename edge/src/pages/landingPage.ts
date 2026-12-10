import { STATUTE_SKU_CATALOG } from "../billing/skuCatalog.js";
import {
  ASSURANCE_PILLARS,
  DISPLAY_TIER_ORDER,
  LANDING_CSS,
  SECTOR_CARDS,
  STATUTORY_INSTRUMENTS,
  TIER_COPY,
} from "./landingStylesAndData.js";

function formatInr(minor: number): string {
  return `INR ${(minor / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatUsd(minor: number): string {
  return `USD ${(minor / 100).toFixed(2)}`;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const SEAL_SVG = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2L4 5.5V11.2C4 16.3 7.4 20.9 12 22C16.6 20.9 20 16.3 20 11.2V5.5L12 2Z" stroke="#E5D19B" stroke-width="1.6"/><path d="M8.5 11.8L10.9 14.2L15.6 9.5" stroke="#E5D19B" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function renderLandingPageHtml(googleClientId = ""): string {
  const safeClientId = googleClientId.trim();
  const instrumentRows = STATUTORY_INSTRUMENTS.map((row) => `
    <div class="ledger-row">
      <div>
        <div class="ledger-name">${row.instrument}</div>
        <div class="ledger-ref">${row.gazette} · ${row.exposure}</div>
      </div>
      <span class="badge ${row.tone === "emerald" ? "badge-emerald" : "badge-brass"}">${row.status}</span>
    </div>`).join("");

  const assuranceCards = ASSURANCE_PILLARS.map((item) => `
    <div class="assure-card">
      <div class="assure-lbl">${item.label}</div>
      <div class="assure-val">${item.value}</div>
    </div>`).join("");

  const sectorCards = SECTOR_CARDS.map((card) => `
    <article class="sector-card">
      <div class="sector-code">${card.code}</div>
      <h3>${card.title}</h3>
      <p>${card.body}</p>
    </article>`).join("");

  const tierCards = DISPLAY_TIER_ORDER.map((tierId) => {
    const sku = STATUTE_SKU_CATALOG[tierId];
    const copy = TIER_COPY[tierId];
    const featured = tierId === "pilot_30d" ? " tier-featured" : "";
    const proFormaBtn = tierId === "pilot_30d"
      ? `\n        <a class="cta" href="mailto:srikant@srigenmedia.com?subject=BharatStatute%2030-Day%20Institutional%20Pilot%20Pro-Forma%20GST%20Invoice">Request Pro-Forma GST Invoice (PO / NEFT)</a>`
      : "";
    return `<article class="tier${featured}">
      <div class="tier-top">
        <h2>${sku.display_name}</h2>
        <span class="pill">${copy.badge}</span>
      </div>
      <p class="sub">${copy.summary}</p>
      <div class="price-row num">
        <div><strong>${formatInr(sku.inr.base_minor)}</strong> + 18% GST (${formatInr(sku.inr.tax_minor)}) = <strong>${formatInr(sku.inr.total_minor)}</strong></div>
        <div class="sub">${sku.inr.sac_or_purpose_code} · ${sku.monthly_call_limit.toLocaleString("en-US")} checks / ${sku.cadence === "30d" ? "30d" : "mo"} · Razorpay INR</div>
      </div>
      <div class="price-row num">
        <div><strong>${formatUsd(sku.usd.total_minor)}</strong> (${sku.usd.tax_regime})</div>
        <div class="sub">FEMA Purpose ${sku.usd.sac_or_purpose_code} · PayPal USD</div>
      </div>
      <div class="tier-actions">${proFormaBtn}
        <button class="${tierId === "pilot_30d" ? "cta-sec" : "cta"} sub-btn" type="button" data-tier="${sku.tier_id}" data-rail="razorpay">Subscribe — Razorpay (INR)</button>
        <button class="cta-sec sub-btn" type="button" data-tier="${sku.tier_id}" data-rail="paypal">Subscribe — PayPal (USD)</button>
      </div>
    </article>`;
  }).join("\n");

  const gsiTag = safeClientId ? '<script src="https://accounts.google.com/gsi/client" async defer></script>' : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>BharatStatute | Institutional India Statutory &amp; Regulatory Readiness Infrastructure</title>
<style>${LANDING_CSS}</style>${gsiTag}
</head>
<body>
<header class="masthead">
  <div class="mast-in topbar">
    <a class="brand" href="/">
      ${SEAL_SVG}
      <span><span class="brand-t">BharatStatute</span><span class="brand-s">SriGen Media · Statutory Infrastructure</span></span>
    </a>
    <nav class="links" aria-label="Primary and institutional navigation">
      <a href="/diagnostic">Readiness Diagnostic</a>
      <a href="#sectors">Applicable Sectors</a>
      <a href="#pricing">Licensing</a>
      <a href="/faq">FAQ</a>
      <a href="/trust">Trust &amp; Receipts</a>
      <a href="/docs">API Spec</a>
      <a href="/contact">Contact</a>
    </nav>
  </div>
  <div class="mast-in meta-bar">
    <span>RULEPACK ANCHOR: GENESIS_0000</span>
    <span>ZERO-PII STATELESS EDGE (APAC)</span>
    <span>INDIA GAZETTE VERIFIED</span>
    <span>SAC 998315 · FEMA P0802 LUT</span>
  </div>
</header>
<main class="wrap">
  <section class="hero" aria-label="Institutional overview">
    <div>
      <div class="kicker">DPDP Rules Tranche 2 Live · Full Fiduciary Enforcement 13 May 2027</div>
      <h1>Audit-Grade Indian Statutory Readiness for Financial, Enterprise &amp; Digital Teams</h1>
      <p class="lead">Deterministic regulatory evaluation for RBI/SEBI/IRDAI regulated entities, law firms, CA/CS desks, GCCs, AI-native SaaS, HealthTech/EdTech, consumer platforms, and VC portfolios — verifying DPDP 2025 notice &amp; DB/RLS readiness, parallel 6-hour CERT-In vs. 72-hour DPBI clocks, G.S.R. 120(E) AI SGI rules, and FEMA Unified EDF with <strong>zero customer PII ingested and zero code installs</strong>.</p>
      <div class="hero-actions">
        <a class="cta" href="/diagnostic">Run Free Zero-PII Statutory Diagnostic</a>
        <a class="cta-sec" href="mailto:srikant@srigenmedia.com?subject=BharatStatute%20Institutional%20Walkthrough%20%26%20GST%20Invoice">Book 15-Min Walkthrough / Request GST Invoice</a>
      </div>
    </div>
    <aside class="ledger-box" aria-label="Tracked Gazette instruments">
      <div class="ledger-head"><span>ACTIVE GAZETTE REGISTER</span><span>INDIA STATUTORY</span></div>
      ${instrumentRows}
    </aside>
  </section>
  <section class="assurance" aria-label="Procurement and security assurances">
    ${assuranceCards}
  </section>
  <div class="section-head" id="sectors">
    <h2>Built for Regulated Financial, Compliance &amp; Digital Sectors</h2>
    <span class="sub">8 applicable domains · 6 deterministic statutory engines backed by offline-verifiable SHA-256 receipts</span>
  </div>
  <section class="sector-grid" aria-label="Institutional sector use cases">
    ${sectorCards}
  </section>
  <div class="section-head" id="pricing">
    <h2>Institutional Pilots &amp; Workspace Licensing</h2>
    <span class="sub">Domestic INR (18% GST · SAC 998315) or Export USD (0% LUT · FEMA P0802)</span>
  </div>
  <section aria-label="Subscription tiers" class="grid">
    ${tierCards}
  </section>
  <section class="auth-bar" aria-label="Workspace sign-in and online checkout">
    <div class="auth-row">
      <div>
        <strong>Online Workspace Sign-In &amp; Activation</strong>
        <div id="auth-status" class="sub" role="status">Sign in with Google Workspace to activate a pilot or subscription online — or request a Pro-Forma GST Invoice (PO / NEFT) above with zero sign-in required.</div>
      </div>
      <div id="google-signin-btn" data-client-id="${escapeAttr(safeClientId)}"></div>
    </div>
    <div id="checkout-link-row" class="sub" hidden></div>
    <pre id="session-out" hidden></pre>
  </section>
  <section class="dev-strip" aria-label="Engineering and API resources">
    <span><strong>For InfoSec, AppSec &amp; Engineering Teams:</strong> Integrate statutory gates into CI, APIs, or consent banners.</span>
    <div class="dev-links">
      <a href="/docs">OpenAPI 3.1 Docs</a>
      <a href="/consent-embed">22-Language Consent Embed</a>
      <a href="/pqc">PQC TLS Readiness</a>
      <a href="/.well-known/oauth-protected-resource">MCP &amp; OAuth Metadata</a>
    </div>
  </section>
  <footer>
    <span>SriGen Media, Bengaluru, India · <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/refund">Refund</a></span>
    <span>Zero customer PII ingested (Cloudflare Edge · APAC D1). Deterministic statutory engineering oracle — not formal legal counsel.</span>
  </footer>
</main>
<script>
(function(){
  var statusEl=document.getElementById("auth-status"),outEl=document.getElementById("session-out");
  var gBtn=document.getElementById("google-signin-btn"),linkRow=document.getElementById("checkout-link-row"),session=null,pollId=0;
  function show(msg,data){statusEl.textContent=msg;if(data!==undefined){outEl.hidden=false;outEl.textContent=JSON.stringify(data,null,2);}}
  function setCheckoutLink(url){
    linkRow.textContent="";
    if(typeof url==="string"&&url.indexOf("https://")===0){
      linkRow.hidden=false;
      var a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.className="cta-sec";a.textContent="Open Hosted Checkout";
      linkRow.appendChild(a);
    }else{linkRow.hidden=true;}
  }
  function stopPoll(){if(pollId){window.clearInterval(pollId);pollId=0;}}
  function startPoll(token){
    stopPoll();
    pollId=window.setInterval(async function(){
      try{
        var r=await fetch("/api/v1/billing/entitlement",{headers:{authorization:"Bearer "+token}});
        if(!r.ok)return;
        var d=await r.json();
        if(d&&d.entitlement&&d.entitlement.status==="active"){stopPoll();setCheckoutLink("");show("Subscription active (webhook verified). Copy your workspace access token below.",{token:token,entitlement:d.entitlement});}
      }catch{}
    },5000);
  }
  function saveSession(d){
    session=d;
    if(d&&typeof d.owner_copilot_src==="string"&&d.owner_copilot_src.indexOf("/")===0&&d.token){window.__bsOwnerToken=d.token;if(!document.querySelector('script[src="'+d.owner_copilot_src+'"]')){var sc=document.createElement("script");sc.defer=true;sc.src=d.owner_copilot_src;document.head.appendChild(sc);}}
    show("Signed in as "+d.tenant_id+" (status: "+d.status+", active: "+String(d.active)+"). Choose a tier above to open hosted checkout.",d);
    return d;
  }
  async function postJson(url,body,token,extraHeaders){
    var headers={"content-type":"application/json"};
    if(token)headers.authorization="Bearer "+token;
    if(extraHeaders)Object.keys(extraHeaders).forEach(function(k){headers[k]=extraHeaders[k];});
    var r=await fetch(url,{method:"POST",headers:headers,body:JSON.stringify(body)});
    var d=await r.json();
    if(!r.ok)throw new Error(d.error||("HTTP_"+r.status));
    return d;
  }
  document.querySelectorAll(".sub-btn").forEach(function(btn){
    btn.addEventListener("click",async function(){
      try{
        if(!session){show("Sign in with Google below before starting online subscription checkout, or request a Pro-Forma GST Invoice directly.");return;}
        var activeSession=session;
        var tierId=btn.getAttribute("data-tier"),rail=btn.getAttribute("data-rail");
        var currency=rail==="razorpay"?"INR":"USD";
        var idemp="statute_"+Date.now()+"_"+(window.crypto&&window.crypto.randomUUID?window.crypto.randomUUID().slice(0,8):String(Date.now()).slice(-6));
        var chk=await postJson("/api/v1/billing/checkout/"+rail,{tier_id:tierId,currency:currency},activeSession.token,{"Idempotency-Key":idemp});
        if(chk.checkout_url){
          setCheckoutLink(chk.checkout_url);
          window.open(chk.checkout_url,"_blank","noopener,noreferrer");
          startPoll(activeSession.token);
          show("Pending payment verification via "+rail+" ("+currency+"). Complete checkout in the opened tab — access activates after webhook confirmation.",chk);
        }else{throw new Error("MISSING_CHECKOUT_URL");}
      }catch(err){show("Checkout failed: "+err.message);}
    });
  });
  var qs=new URLSearchParams(window.location.search||"");
  if(qs.get("checkout")==="success"){show("Checkout returned — waiting for gateway webhook confirmation before activating workspace.");}
  else if(qs.get("checkout")==="cancelled"){show("Checkout cancelled before payment capture. No workspace entitlement was changed.");}
  var clientId=gBtn.getAttribute("data-client-id")||"";
  function initGoogle(){
    if(!clientId||!window.google||!window.google.accounts||!window.google.accounts.id)return false;
    window.google.accounts.id.initialize({
      client_id:clientId,
      callback:function(resp){
        postJson("/api/v1/auth/google",{id_token:resp.credential}).then(saveSession).catch(function(err){show("Google sign-in failed: "+err.message);});
      }
    });
    window.google.accounts.id.renderButton(gBtn,{theme:"outline",size:"medium"});
    return true;
  }
  if(!initGoogle()){window.addEventListener("load",initGoogle);}
})();
</script>
</body>
</html>`;
}
