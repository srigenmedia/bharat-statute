import { STATUTE_SKU_CATALOG, STATUTE_TIER_ORDER } from "../billing/skuCatalog.js";

function formatInr(minor: number): string {
  return `INR ${(minor / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatUsd(minor: number): string {
  return `USD ${(minor / 100).toFixed(2)}`;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderLandingPageHtml(googleClientId = ""): string {
  const safeClientId = googleClientId.trim();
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
      <div class="tier-actions">
        <button class="cta sub-btn" type="button" data-tier="${sku.tier_id}" data-rail="razorpay">Subscribe — Razorpay (INR)</button>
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
<title>BharatStatute | DPDP 2025, CERT-In &amp; FEMA EDF MCP Oracle</title>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;line-height:1.5}
.wrap{max-width:1120px;margin:0 auto;padding:24px 16px}
.topbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid #E0E2E0}
.brand{font-weight:700;font-size:18px;color:#1F1F1F;text-decoration:none}
.links{display:flex;gap:14px;flex-wrap:wrap}
.links a{color:#0B57D0;text-decoration:none;font-weight:600;font-size:14px}
.hero,.auth-bar{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:14px;padding:20px;margin-top:18px}
.hero h1{margin:0 0 8px;font-size:26px;line-height:1.25}
.banner{margin-top:14px;padding:12px 14px;border-radius:10px;background:#FAF6EE;border:1px solid #E0E2E0;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.cta,.cta-sec{padding:9px 14px;border-radius:8px;text-decoration:none;font-weight:600;font-size:13px;white-space:nowrap;cursor:pointer}
.cta{background:#0B57D0;color:#FFFFFF;border:none}
.cta-sec{background:#FFFFFF;color:#0B57D0;border:1px solid #E0E2E0}
.auth-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.auth-row input[type="email"]{flex:1;min-width:220px;padding:9px 12px;border:1px solid #E0E2E0;border-radius:8px;font-size:14px;background:#FFFFFF;color:#1F1F1F}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:18px}
.tier{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:10px}
.tier-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.tier h2{margin:0;font-size:16px}
.pill{background:#E8F0FE;color:#0B57D0;border-radius:999px;padding:2px 8px;font-size:12px;font-weight:600;white-space:nowrap}
.num{font-variant-numeric:tabular-nums}
.price-row{border-top:1px solid #E0E2E0;padding-top:8px;font-size:13px}
.sub{font-size:12px;color:#444746;margin-top:4px}
.tier-actions{display:flex;flex-direction:column;gap:8px;margin-top:auto;padding-top:8px;border-top:1px solid #E0E2E0}
pre{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:10px;overflow-x:auto;font-size:12px;margin:10px 0 0}
footer{margin-top:24px;padding-top:14px;border-top:1px solid #E0E2E0;font-size:13px;color:#444746;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
</style>${gsiTag}
</head>
<body>
<main class="wrap">
  <header class="topbar">
    <a class="brand" href="/">BharatStatute — SriGenMedia</a>
    <nav class="links" aria-label="Legal and policy links">
      <a href="#pricing">Pricing</a>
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
        <a class="cta-sec" href="/.well-known/oauth-protected-resource">OAuth Resource Metadata</a>
      </div>
    </div>
  </section>
  <section class="auth-bar" aria-label="Self-serve sign-in and checkout">
    <div class="auth-row">
      <input id="work-email" type="email" value="" placeholder="you@company.com" autocomplete="email" aria-label="Work email">
      <button id="email-signin-btn" class="cta" type="button">Continue with Work Email</button>
      <div id="google-signin-btn" data-client-id="${escapeAttr(safeClientId)}"></div>
    </div>
    <div id="auth-status" class="sub" role="status">Sign in with Google or your work email to mint an RFC 8707 Bearer token and start checkout.</div>
    <div id="checkout-link-row" class="sub" hidden></div>
    <pre id="session-out" hidden></pre>
  </section>
  <section id="pricing" aria-label="Subscription tiers" class="grid">
    ${tierCards}
  </section>
  <footer>
    <span>SriGenMedia, Bengaluru, India | <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a></span>
    <span>Deterministic statutory engineering oracle — not formal legal counsel.</span>
  </footer>
</main>
<script>
(function(){
  var emailEl=document.getElementById("work-email"),statusEl=document.getElementById("auth-status"),outEl=document.getElementById("session-out");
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
        if(d&&d.entitlement&&d.entitlement.status==="active"){stopPoll();setCheckoutLink("");show("Subscription active (webhook verified). Copy your RFC 8707 Bearer token below.",{token:token,entitlement:d.entitlement});}
      }catch{}
    },5000);
  }
  function saveSession(d){
    session=d;
    show("Authenticated "+d.tenant_id+" (entitlement: "+d.status+", active: "+String(d.active)+"). Select a tier below to start hosted checkout.",d);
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
  async function signInWithEmail(){
    var email=(emailEl.value||"").trim();
    if(!email){emailEl.focus();show("Enter a valid work email first.");return null;}
    var d=await postJson("/api/v1/auth/session",{email:email});
    return saveSession(d);
  }
  emailEl.addEventListener("input",function(){session=null;stopPoll();setCheckoutLink("");});
  document.getElementById("email-signin-btn").addEventListener("click",function(){
    signInWithEmail().catch(function(err){show("Sign-in failed: "+err.message);});
  });
  document.querySelectorAll(".sub-btn").forEach(function(btn){
    btn.addEventListener("click",async function(){
      try{
        var activeSession=session||(await signInWithEmail());
        if(!activeSession)return;
        var tierId=btn.getAttribute("data-tier"),rail=btn.getAttribute("data-rail");
        var currency=rail==="razorpay"?"INR":"USD";
        var idemp="statute_"+Date.now()+"_"+Math.random().toString(36).slice(2,8);
        var chk=await postJson("/api/v1/billing/checkout/"+rail,{tier_id:tierId,currency:currency},activeSession.token,{"Idempotency-Key":idemp});
        if(chk.checkout_url){
          setCheckoutLink(chk.checkout_url);
          window.open(chk.checkout_url,"_blank","noopener,noreferrer");
          startPoll(activeSession.token);
          show("Pending Payment Verification via "+rail+" ("+currency+"). Complete checkout in the opened window — access activates only after webhook confirmation.",chk);
        }else{throw new Error("MISSING_CHECKOUT_URL");}
      }catch(err){show("Checkout failed: "+err.message);}
    });
  });
  var qs=new URLSearchParams(window.location.search||"");
  if(qs.get("checkout")==="success"){show("Checkout returned — waiting for gateway webhook confirmation before activating entitlement.");}
  else if(qs.get("checkout")==="cancelled"){show("Checkout cancelled before payment capture. No entitlement was changed.");}
  var clientId=gBtn.getAttribute("data-client-id")||"";
  function initGoogle(){
    if(!clientId||!window.google||!window.google.accounts||!window.google.accounts.id)return;
    window.google.accounts.id.initialize({
      client_id:clientId,
      callback:function(resp){
        postJson("/api/v1/auth/google",{id_token:resp.credential}).then(saveSession).catch(function(err){show("Google sign-in failed: "+err.message);});
      }
    });
    window.google.accounts.id.renderButton(gBtn,{theme:"outline",size:"medium"});
  }
  window.addEventListener("load",initGoogle);
})();
</script>
</body>
</html>`;
}
