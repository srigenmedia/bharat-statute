import { CONSENT_LANG_CODES, CONSENT_LANGUAGES } from "../consent/consentLanguages.js";

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderConsentEmbedPageHtml(googleClientId = ""): string {
  const safeClientId = googleClientId.trim();
  const gsiTag = safeClientId ? '<script src="https://accounts.google.com/gsi/client" async defer></script>' : "";
  const langOptions = CONSENT_LANG_CODES.map((c) => `<option value="${c}">${CONSENT_LANGUAGES[c].name} (${c})</option>`).join("");
  const langDictJson = JSON.stringify(CONSENT_LANGUAGES).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>1-Line DPDP 2025 Consent Script | BharatStatute</title>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;line-height:1.5}
.wrap{max-width:1080px;margin:0 auto;padding:20px 16px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid #E0E2E0}
.brand{font-weight:700;font-size:18px;color:#1F1F1F;text-decoration:none}
.links{display:flex;gap:14px;flex-wrap:wrap}
.links a{color:#0B57D0;text-decoration:none;font-weight:600;font-size:14px}
.card{background:#FFF;border:1px solid #E0E2E0;border-radius:14px;padding:18px;margin-top:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin-top:12px}
.tier{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:12px;padding:14px}
.tier h3{margin:0 0 4px;font-size:16px}
.pill{display:inline-block;background:#E8F0FE;color:#0B57D0;border-radius:999px;padding:2px 8px;font-size:12px;font-weight:700}
label.fld{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}
input,select{padding:10px;border:1px solid #747775;border-radius:8px;font-size:14px;background:#FFF;color:#1F1F1F;min-height:44px}
.btn{background:#0B57D0;color:#FFF;border:none;border-radius:8px;padding:10px 16px;font-weight:700;font-size:14px;cursor:pointer;min-height:44px}
.btn-sec{background:#FAF6EE;color:#0B57D0;border:1px solid #E0E2E0;border-radius:8px;padding:8px 12px;font-weight:600;font-size:13px;cursor:pointer;min-height:44px}
pre{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:12px;overflow-x:auto;font-size:12px;margin:10px 0 0}
.preview-box{border:1px solid #747775;border-radius:14px;padding:16px;background:#FAF6EE;margin-top:12px}
.p-item{display:flex;align-items:center;gap:8px;padding:6px 10px;background:#FFF;border:1px solid #E0E2E0;border-radius:8px;margin-top:6px;font-size:13px}
footer{margin-top:20px;padding-top:12px;border-top:1px solid #E0E2E0;font-size:13px;color:#444746;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
</style>${gsiTag}
</head>
<body>
<main class="wrap">
  <header class="top">
    <a class="brand" href="/">BharatStatute — DPDP 1-Line Consent</a>
    <nav class="links" aria-label="Navigation">
      <a href="/">Pricing</a>
      <a href="/diagnostic">Diagnostic</a>
      <a href="/docs">API Explorer</a>
      <a href="/trust">Trust</a>
    </nav>
  </header>

  <section class="card">
    <span class="pill">&lt;12 KB Shadow-DOM · Zero PII · 22 Eighth-Schedule Languages</span>
    <h1 style="margin:8px 0 6px;font-size:24px">1-Line DPDP Act 2023 &amp; Rules 2025 Consent Widget</h1>
    <p style="margin:0;color:#444746;font-size:14px">Drop one <code>&lt;script&gt;</code> tag into any site to render an itemized DPDP Rule 3 notice in English + 22 Indian languages, mint tamper-evident <code>rcpt_dpdp_*</code> cryptographic receipts in D1 (zero personal PII stored), and enforce 1-click §6(4) withdrawal parity.</p>
  </section>

  <section class="card">
    <h2 style="margin:0 0 8px;font-size:18px">Live 23-Language Widget Preview</h2>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <label class="fld" style="min-width:240px">Language Preview<select id="pv-lang">${langOptions}</select></label>
      <span id="pv-status" style="font-size:13px;color:#444746">Interactive preview — zero network PII.</span>
    </div>
    <div class="preview-box" id="pv-box">
      <strong id="pv-title"></strong>
      <label class="p-item"><input type="checkbox" checked disabled> Essential Service Security (Required)</label>
      <label class="p-item"><input type="checkbox" checked id="pv-ana"> Product Analytics (Optional)</label>
      <label class="p-item"><input type="checkbox" id="pv-com"> Service Updates (Optional)</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button type="button" class="btn" id="pv-acc"></button>
        <button type="button" class="btn-sec" id="pv-rej"></button>
        <button type="button" class="btn-sec" id="pv-wd"></button>
      </div>
      <p id="pv-meta" style="font-size:12px;color:#444746;margin:8px 0 0"></p>
    </div>
  </section>

  <section class="card">
    <h2 style="margin:0 0 8px;font-size:18px">60-Second Self-Serve Site Registration</h2>
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
      <div id="g-btn" data-client-id="${escapeAttr(safeClientId)}"></div>
      <label class="fld" style="flex:1 1 260px">Or Bearer JWT / sk_statute_live_* Key<input id="reg-token" type="password" placeholder="Paste Bearer token or sign in with Google"></label>
    </div>
    <form id="site-form" class="grid">
      <label class="fld">Site Name<input id="site-name" required placeholder="Acme India SaaS"></label>
      <label class="fld">Allowed HTTPS Origin<input id="site-origin" type="url" required placeholder="https://app.example.com"></label>
      <label class="fld">Grievance Officer Email (Rule 3)<input id="site-email" type="email" required placeholder="grievance@example.com"></label>
      <label class="fld">Default Language<select id="site-lang">${langOptions}</select></label>
      <div style="display:flex;align-items:flex-end"><button class="btn" type="submit">Mint pk_dpdp_live_* Snippet</button></div>
    </form>
    <div id="reg-msg" style="margin-top:10px;font-size:13px;color:#444746"></div>
    <div id="snippet-wrap" hidden>
      <pre id="snippet-out"></pre>
      <button type="button" class="btn-sec" id="copy-snippet" style="margin-top:8px">Copy 1-Line Embed Snippet</button>
    </div>
    <div class="grid" style="margin-top:14px">
      <div class="tier"><strong>WordPress</strong><p style="font-size:12px;margin:4px 0 0">Paste into <em>WPCode → Header</em> or <code>wp_head</code> hook.</p></div>
      <div class="tier"><strong>Shopify</strong><p style="font-size:12px;margin:4px 0 0">Online Store → Themes → Edit <code>theme.liquid</code> before <code>&lt;/head&gt;</code>.</p></div>
      <div class="tier"><strong>Cloudflare Zaraz</strong><p style="font-size:12px;margin:4px 0 0">Zaraz → Third-party tools → Custom HTML (All pages trigger).</p></div>
    </div>
  </section>

  <section id="pricing" class="card">
    <h2 style="margin:0 0 8px;font-size:18px">Transparent Receipt Metering (INR + 18% GST · SAC 998315)</h2>
    <div class="grid">
      <div class="tier"><h3>Free</h3><span class="pill">₹0 / mo</span><p style="font-size:13px;margin:8px 0 0">&lt;1,000 receipts/mo · All 23 languages · Subtle BharatStatute pill · Graceful cap fallback</p></div>
      <div class="tier"><h3>Starter</h3><span class="pill">₹999 + 18% GST / mo</span><p style="font-size:13px;margin:8px 0 0">25,000 receipts/mo · Optional badge removal · CSV/JSON DPBI audit log</p></div>
      <div class="tier"><h3>Growth</h3><span class="pill">₹2,999 + 18% GST / mo</span><p style="font-size:13px;margin:8px 0 0">150,000 receipts/mo · Multi-origin SaaS · 10% soft burst grace</p></div>
      <div class="tier"><h3>Scale</h3><span class="pill">₹9,999 + 18% GST / mo</span><p style="font-size:13px;margin:8px 0 0">1,000,000 receipts/mo · Enterprise GCCs &amp; multi-brand portfolios</p></div>
    </div>
  </section>
  <footer>
    <span>SriGenMedia, Bengaluru, India | <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a></span>
    <span>Technical statutory tooling — Data Fiduciaries remain responsible for notice accuracy.</span>
  </footer>
</main>
<script>
(function(){
  var DICT = ${langDictJson};
  var pvLang=document.getElementById("pv-lang"),pvTtl=document.getElementById("pv-title"),pvAcc=document.getElementById("pv-acc"),pvRej=document.getElementById("pv-rej"),pvWd=document.getElementById("pv-wd"),pvMeta=document.getElementById("pv-meta"),pvSt=document.getElementById("pv-status");
  function renderPv(){
    var s=DICT[pvLang.value]||DICT.en;
    pvTtl.textContent=s.title;pvAcc.textContent=s.acceptSelected;pvRej.textContent=s.rejectOptional;pvWd.textContent=s.withdraw;
    pvMeta.textContent=s.grievanceLabel+": grievance@example.com · "+s.verifiedBy;
  }
  pvLang.addEventListener("change",renderPv);renderPv();
  pvAcc.onclick=function(){pvSt.textContent="Preview granted (essential"+(document.getElementById("pv-ana").checked?", analytics":"")+(document.getElementById("pv-com").checked?", communications":"")+").";};
  pvRej.onclick=function(){pvSt.textContent="Preview rejected optional purposes (essential only).";};
  pvWd.onclick=function(){pvSt.textContent="Preview §6(4) consent withdrawn in 1 click.";};

  var tokenInput=document.getElementById("reg-token"),gBtn=document.getElementById("g-btn"),msg=document.getElementById("reg-msg"),wrap=document.getElementById("snippet-wrap"),out=document.getElementById("snippet-out");
  var clientId=gBtn.getAttribute("data-client-id")||"";
  function initGoogle(){
    if(!clientId||!window.google||!window.google.accounts||!window.google.accounts.id)return false;
    window.google.accounts.id.initialize({client_id:clientId,callback:function(resp){
      fetch("/api/v1/auth/google",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id_token:resp.credential})})
        .then(function(r){return r.json();}).then(function(d){if(d.token){tokenInput.value=d.token;msg.textContent="Signed in as "+d.tenant_id;}});
    }});
    window.google.accounts.id.renderButton(gBtn,{theme:"outline",size:"medium"});return true;
  }
  if(!initGoogle())window.addEventListener("load",initGoogle);

  document.getElementById("site-form").addEventListener("submit",async function(e){
    e.preventDefault();
    var tok=tokenInput.value.trim();
    if(!tok){msg.textContent="Sign in with Google or paste a Bearer token first.";return;}
    msg.textContent="Registering consent site...";
    try{
      var r=await fetch("/api/v1/consent/sites",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+tok},body:JSON.stringify({
        site_name:document.getElementById("site-name").value.trim(),
        allowed_origins:[document.getElementById("site-origin").value.trim()],
        grievance_email:document.getElementById("site-email").value.trim(),
        default_lang:document.getElementById("site-lang").value,
        enabled_langs:"all"
      })});
      var d=await r.json();
      if(!r.ok){msg.textContent="Error: "+(d.detail||d.error||r.status);return;}
      out.textContent=d.embed_snippet;wrap.hidden=false;msg.textContent="Minted "+d.site_id+" ("+d.tier_id+", "+d.monthly_receipt_limit+" receipts/mo).";
    }catch(err){msg.textContent="Failed: "+err.message;}
  });
  document.getElementById("copy-snippet").onclick=function(){
    var txt=out.textContent;
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).catch(function(){});
    else{var ta=document.createElement("textarea");ta.value=txt;document.body.appendChild(ta);ta.select();try{document.execCommand("copy");}catch(e){}document.body.removeChild(ta);}
    msg.textContent="Copied embed snippet to clipboard.";
  };
})();
</script>
</body>
</html>`;
}
