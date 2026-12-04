function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderPqcPageHtml(googleClientId = ""): string {
  const safeClientId = googleClientId.trim();
  const gsiTag = safeClientId ? '<script src="https://accounts.google.com/gsi/client" async defer></script>' : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Post-Quantum Cryptography (PQC) TLS 1.3 Probe | BharatStatute</title>
<style>
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;line-height:1.5}
[hidden]{display:none!important}
.wrap{max-width:1040px;margin:0 auto;padding:20px 16px}
.topbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid #E0E2E0}
.brand{font-weight:700;font-size:17px;color:#1F1F1F;text-decoration:none}
.links{display:flex;gap:14px;flex-wrap:wrap}
.links a{color:#0B57D0;text-decoration:none;font-weight:600;font-size:14px}
.card{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:12px;padding:18px;margin-top:16px}
h1{margin:0 0 6px;font-size:23px;line-height:1.25}
h2{margin:0 0 10px;font-size:16px}
.url-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}
.url-row input,textarea,input.fn{flex:1 1 300px;padding:10px 12px;border:1px solid #E0E2E0;border-radius:8px;font-size:14px;background:#fff;color:#1F1F1F;width:100%}
.btn{background:#0B57D0;color:#FFFFFF;border:none;border-radius:8px;padding:10px 16px;font-weight:600;font-size:14px;cursor:pointer;min-height:42px;text-decoration:none;display:inline-flex;align-items:center}
.btn-sec{background:#FAF6EE;color:#0B57D0;border:1px solid #E0E2E0;border-radius:8px;padding:6px 12px;font-weight:600;font-size:13px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;min-height:34px}
.kpi-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:12px}
.kpi{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:10px}
.kpi .lbl{font-size:11px;text-transform:uppercase;color:#444746}
.kpi .val{font-size:18px;font-weight:700;margin-top:2px}
.sev{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#E8F0FE;color:#0B57D0}
.cta-row{margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
pre{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:10px;overflow-x:auto;font-size:12px}
footer{margin-top:20px;padding-top:12px;border-top:1px solid #E0E2E0;font-size:13px;color:#444746;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
</style>${gsiTag}
</head>
<body>
<main class="wrap">
  <header class="topbar">
    <a class="brand" href="/">BharatStatute — SriGenMedia</a>
    <nav class="links" aria-label="Navigation and legal policies">
      <a href="/diagnostic">DPDP Diagnostic</a>
      <a href="/">Pricing</a>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/refund">Refund</a>
      <a href="/contact">Contact</a>
    </nav>
  </header>
  <section class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <h1>Post-Quantum Cryptography (TLS 1.3 X25519MLKEM768) Diagnostic</h1>
      <a class="btn-sec" href="/diagnostic">Switch to DPDP Policy Benchmark</a>
    </div>
    <p style="margin:6px 0 0;font-size:14px;color:#444746">Probes live public HTTPS endpoints for <code>X25519MLKEM768</code> hybrid key exchange, cipher strength, X.509 keys, and HSTS mapped to <strong>NSA CNSA 2.0</strong>, <strong>NIST IR 8547</strong>, and <strong>India DPDP Sec 8(5)</strong>.</p>
    <form id="pqc-form">
      <div class="url-row">
        <input id="pqc-domain" type="text" required placeholder="cloudflare.com" value="cloudflare.com">
        <button class="btn" id="pqc-btn" type="submit">Run PQC TLS Probe</button>
      </div>
      <div class="cta-row" style="margin-top:8px;font-size:12px;color:#444746">
        <span>Samples:</span>
        <button type="button" class="btn-sec sample-btn" data-domain="cloudflare.com">cloudflare.com</button>
        <button type="button" class="btn-sec sample-btn" data-domain="google.com">google.com</button>
        <button type="button" class="btn-sec sample-btn" data-domain="srigenmedia.com">srigenmedia.com</button>
      </div>
    </form>
  </section>
  <section class="card" aria-label="Google Sign-In">
    <div class="cta-row" style="margin-top:0;justify-content:space-between">
      <div id="auth-msg" style="font-size:13px;color:#444746">Sign in with Google to unlock full X.509 details, CycloneDX 1.6 Snippet CBOM, and printable CNSA 2.0 / DPDP HTML briefs.</div>
      <div id="google-signin-btn" data-client-id="${escapeAttr(safeClientId)}"></div>
    </div>
  </section>
  <section id="out-card" class="card" hidden>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <h2 id="out-title" style="margin:0">PQC Diagnostic Result</h2>
      <span id="lock-badge" class="sev">PREVIEW LOCKED</span>
    </div>
    <div class="kpi-row" id="kpis"></div>
    <pre id="raw-out" hidden></pre>
    <div class="cta-row">
      <a class="btn" href="mailto:srikant@srigenmedia.com?subject=BharatStatute%20PQC%20%2B%20DPDP%2030-Day%20Pilot">Request INR 29,500 GST Pilot (100% Credited)</a>
      <button id="brief-btn" class="btn-sec" type="button" hidden>Open Printable CNSA 2.0 / DPDP Brief</button>
    </div>
  </section>
  <section id="cbom-card" class="card" hidden>
    <h2>Snippet CycloneDX 1.6 CBOM Scanner</h2>
    <form id="cbom-form">
      <input id="cbom-fn" class="fn" type="text" value="wrangler.toml" style="margin-bottom:8px">
      <textarea id="cbom-txt" rows="5">alg = "RS256"
tls_groups = "X25519MLKEM768"</textarea>
      <div class="cta-row"><button class="btn-sec" type="submit">Scan Snippet CBOM</button></div>
    </form>
    <pre id="cbom-out" hidden></pre>
  </section>
  <footer>
    <span>SriGenMedia, Bengaluru, India | <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a></span>
    <span>Stateless Zero-Retention PQC mapping — not formal legal counsel.</span>
  </footer>
</main>
<script>
(function(){
  var session=null,lastDomain="cloudflare.com",gBtn=document.getElementById("google-signin-btn");
  var authMsg=document.getElementById("auth-msg"),outCard=document.getElementById("out-card"),kpis=document.getElementById("kpis"),rawOut=document.getElementById("raw-out");
  function esc(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
  async function postJson(url,body,token){
    var h={"content-type":"application/json"};if(token)h.authorization="Bearer "+token;
    var r=await fetch(url,{method:"POST",headers:h,body:JSON.stringify(body)});
    var d=await r.json();if(!r.ok)throw new Error(d.reason||d.error||("HTTP_"+r.status));return d;
  }
  function renderProbe(d){
    outCard.hidden=false;
    document.getElementById("out-title").textContent="PQC Diagnostic — "+d.domain;
    document.getElementById("lock-badge").textContent=d.preview_locked?"PREVIEW LOCKED":"FULL AUDIT UNLOCKED";
    kpis.innerHTML='<div class="kpi"><div class="lbl">PQC Score</div><div class="val">'+esc(d.score)+'/100 ('+esc(d.grade)+')</div></div><div class="kpi"><div class="lbl">HNDL Risk</div><div class="val">'+esc(d.hndl_risk_tier)+'</div></div><div class="kpi"><div class="lbl">X25519MLKEM768</div><div class="val">'+(d.mlkem768_supported?"SUPPORTED":"NOT DETECTED")+'</div></div><div class="kpi"><div class="lbl">TLS Version</div><div class="val">'+esc(d.tls_version)+'</div></div>';
    if(!d.preview_locked){rawOut.hidden=false;rawOut.textContent=JSON.stringify(d,null,2);}else{rawOut.hidden=true;}
  }
  async function runProbe(domain){
    lastDomain=domain;var btn=document.getElementById("pqc-btn");btn.disabled=true;
    try{renderProbe(await postJson("/api/v1/pqc/probe",{domain:domain},session&&session.token));}
    catch(e){outCard.hidden=false;kpis.innerHTML='<div class="kpi"><div class="lbl">Error</div><div class="val">'+esc(e.message)+'</div></div>';}
    finally{btn.disabled=false;}
  }
  document.getElementById("pqc-form").addEventListener("submit",function(e){e.preventDefault();runProbe(document.getElementById("pqc-domain").value);});
  document.querySelectorAll(".sample-btn").forEach(function(b){b.addEventListener("click",function(){var d=b.getAttribute("data-domain")||"cloudflare.com";document.getElementById("pqc-domain").value=d;runProbe(d);});});
  document.getElementById("cbom-form").addEventListener("submit",async function(e){
    e.preventDefault();if(!session)return;
    var out=document.getElementById("cbom-out");out.hidden=false;
    try{out.textContent=JSON.stringify(await postJson("/api/v1/pqc/cbom",{filename:document.getElementById("cbom-fn").value,content:document.getElementById("cbom-txt").value},session.token),null,2);}
    catch(err){out.textContent="Error: "+err.message;}
  });
  document.getElementById("brief-btn").addEventListener("click",async function(){
    if(!session)return;
    var r=await fetch("/api/v1/pqc/brief",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+session.token},body:JSON.stringify({domain:lastDomain})});
    if(!r.ok)return;
    window.open(URL.createObjectURL(new Blob([await r.text()],{type:"text/html"})),"_blank","noopener,noreferrer");
  });
  var cid=gBtn.getAttribute("data-client-id")||"";
  function initGoogle(){
    if(!cid||!window.google||!window.google.accounts||!window.google.accounts.id)return false;
    window.google.accounts.id.initialize({client_id:cid,callback:function(resp){
      postJson("/api/v1/auth/google",{id_token:resp.credential}).then(function(d){
        session=d;authMsg.textContent="Authenticated "+d.tenant_id+". Full PQC diagnostics, CBOM, and brief unlocked.";
        document.getElementById("cbom-card").hidden=false;document.getElementById("brief-btn").hidden=false;
        runProbe(lastDomain);
      }).catch(function(err){authMsg.textContent="Sign-in failed: "+err.message;});
    }});
    window.google.accounts.id.renderButton(gBtn,{theme:"outline",size:"medium"});return true;
  }
  if(!initGoogle())window.addEventListener("load",initGoogle);
})();
</script>
</body>
</html>`;
}
