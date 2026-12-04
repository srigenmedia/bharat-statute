export function renderDiagnosticPageHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Live Indian Privacy Policy Benchmark | BharatStatute</title>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;line-height:1.5}
.wrap{max-width:1040px;margin:0 auto;padding:20px 16px}
.topbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid #E0E2E0}
.brand{font-weight:700;font-size:17px;color:#1F1F1F;text-decoration:none}
.links{display:flex;gap:14px;flex-wrap:wrap}
.links a{color:#0B57D0;text-decoration:none;font-weight:600;font-size:14px}
.card{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:12px;padding:18px;margin-top:16px}
h1{margin:0 0 6px;font-size:23px;line-height:1.25}
h2{margin:0 0 10px;font-size:16px}
.url-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}
.url-row input{flex:1 1 320px;padding:10px 12px;border:1px solid #E0E2E0;border-radius:8px;font-size:14px;min-height:42px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
label.fld{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}
select,input{padding:8px 10px;border:1px solid #E0E2E0;border-radius:8px;font-size:14px;background:#FFFFFF;color:#1F1F1F;max-width:100%}
.checks{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin-top:12px;font-size:13px}
.checks label{display:flex;align-items:center;gap:8px}
.btn{background:#0B57D0;color:#FFFFFF;border:none;border-radius:8px;padding:10px 16px;font-weight:600;font-size:14px;cursor:pointer;min-height:42px;text-decoration:none;display:inline-flex;align-items:center}
.btn-sec{background:#FAF6EE;color:#0B57D0;border:1px solid #E0E2E0;border-radius:8px;padding:6px 12px;font-weight:600;font-size:13px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;min-height:34px}
.num{font-variant-numeric:tabular-nums}
.kpi-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:12px}
.kpi{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:10px}
.kpi .lbl{font-size:11px;text-transform:uppercase;color:#444746}
.kpi .val{font-size:18px;font-weight:700;margin-top:2px}
table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}
th,td{padding:8px 10px;border-bottom:1px solid #E0E2E0;text-align:left}
th{background:#FAF6EE;font-size:12px;text-transform:uppercase;color:#444746}
.gap{border:1px solid #E0E2E0;border-radius:8px;padding:12px;margin-top:12px;background:#FFFFFF}
.sev{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#E8F0FE;color:#0B57D0}
.lock{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:12px;font-size:13px;margin-top:12px}
.cta-row{margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
summary{cursor:pointer;font-weight:700;font-size:15px}
footer{margin-top:20px;padding-top:12px;border-top:1px solid #E0E2E0;font-size:13px;color:#444746;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
</style>
</head>
<body>
<main class="wrap">
  <header class="topbar">
    <a class="brand" href="/">BharatStatute — SriGenMedia</a>
    <nav class="links" aria-label="Navigation and legal policies">
      <a href="/">Pricing</a>
      <a href="/faq">FAQ (44Q)</a>
      <a href="/trust">Trust</a>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/refund">Refund</a>
      <a href="/contact">Contact</a>
    </nav>
  </header>
  <section class="card">
    <h1>Live Indian Privacy Policy Benchmark</h1>
    <p style="margin:4px 0 0;font-size:14px;color:#444746">Fetches any public <code>https://</code> privacy policy in real time, checks 10 observable DPDP Act 2023 / CERT-In / HSTS controls, and ranks your score against <strong>N = 19 audited Indian FinTech &amp; SaaS policies</strong> (2026-12-01 baseline; median 59/100). <strong>Zero-PII:</strong> never stores fetched policy text or emails.</p>
    <form id="bench-form">
      <div class="url-row">
        <input id="policy-url" name="policy_url" type="url" required placeholder="https://company.com/privacy-policy" value="https://razorpay.com/privacy/">
        <button class="btn" type="submit" id="bench-btn">Benchmark Live Policy URL</button>
      </div>
      <div class="cta-row" style="margin-top:8px;font-size:12px;color:#444746">
        <span>Public India samples:</span>
        <button type="button" class="btn-sec sample-btn" data-url="https://razorpay.com/privacy/">Razorpay</button>
        <button type="button" class="btn-sec sample-btn" data-url="https://www.zoho.com/privacy.html">Zoho</button>
        <button type="button" class="btn-sec sample-btn" data-url="https://darwinbox.com/privacy-policy">Darwinbox</button>
        <a class="btn-sec" href="/pqc">Run PQC TLS 1.3 Probe</a>
      </div>
    </form>
  </section>
  <section id="out-card" class="card" hidden>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <h2 id="out-title" style="margin:0">Executive Benchmark Scorecard</h2>
      <span class="sev">FULL AUDIT LOCKED</span>
    </div>
    <div class="kpi-row num" id="kpis"></div>
    <div id="matrix-box"></div>
    <div id="gaps-box"></div>
    <div class="lock" id="lock-summary"></div>
    <div class="cta-row">
      <a class="btn" href="mailto:srikant@srigenmedia.com?subject=BharatStatute%2030-Day%20Pilot%20(INR%2025K%20%2B%20GST)">Book 15-Min Call / Request GST Pilot Invoice</a>
      <a class="btn-sec" href="/">View Paid Plans &amp; Sign In</a>
    </div>
  </section>
  <section class="card">
    <details>
      <summary>Offline / Pre-Launch Manual Posture Simulator (For Internal or JS-Gated Policies)</summary>
      <form id="diag-form" style="margin-top:12px">
        <div class="grid">
          <label class="fld">Entity Role<select name="entity_role"><option value="data_fiduciary">Data Fiduciary</option><option value="significant_data_fiduciary">Significant Data Fiduciary (SDF)</option><option value="consent_manager">Consent Manager</option><option value="data_processor">Data Processor</option></select></label>
          <label class="fld">Processing Scope<select name="processing_scope"><option value="india_domestic">India Domestic</option><option value="foreign_extraterritorial">Foreign Extraterritorial (Sec 3(b))</option></select></label>
          <label class="fld">Data Volume Tier<select name="data_volume_tier"><option value="startup">Startup</option><option value="midmarket" selected>Midmarket</option><option value="enterprise">Enterprise</option></select></label>
          <label class="fld">Languages (comma-separated)<input name="languages" value="English, Hindi"></label>
        </div>
        <div class="checks">
          <label><input type="checkbox" name="processes_children_data"> Processes under-18 children data</label>
          <label><input type="checkbox" name="processes_person_with_disability"> Processes person with disability data</label>
          <label><input type="checkbox" name="standalone_notice" checked> Standalone Rule 3 consent notice</label>
          <label><input type="checkbox" name="withdrawal_parity" checked> One-tap withdrawal parity (Sec 6(4))</label>
          <label><input type="checkbox" name="grievance_contact_present" checked> Grievance Officer / DPO contact</label>
          <label><input type="checkbox" name="dpbi_complaint_disclosed" checked> DPBI complaint right disclosed</label>
          <label><input type="checkbox" name="rule10_vpc"> Rule 10 verifiable parental consent</label>
          <label><input type="checkbox" name="has_6h_cert_in_playbook"> 6h CERT-In escalation playbook</label>
          <label><input type="checkbox" name="has_72h_dpbi_rule7_playbook"> 72h DPBI Rule 7 breach playbook</label>
          <label><input type="checkbox" name="has_365d_rule6_8_log_retention"> 365-day Rule 6(1)(e)/8(3) log retention</label>
        </div>
        <div class="checks" style="border-top:1px solid #E0E2E0;padding-top:10px">
          <label><input type="checkbox" name="include_export" checked> Flag Cross-Border Export LUT Risk (US SaaS Check)</label>
          <label><input type="checkbox" name="has_lut"> Active Form GST RFD-11 LUT</label>
        </div>
        <div class="cta-row"><button class="btn-sec" type="submit">Run Manual Simulator Preview</button></div>
      </form>
    </details>
  </section>
  <footer>
    <span>SriGenMedia, Bengaluru, India | <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a></span>
    <span>Deterministic statutory engineering oracle — not formal legal counsel.</span>
  </footer>
</main>
<script>
(function(){
  var bf=document.getElementById("bench-form"),df=document.getElementById("diag-form"),urlInput=document.getElementById("policy-url");
  function esc(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
  document.querySelectorAll(".sample-btn").forEach(function(b){b.addEventListener("click",function(){urlInput.value=b.getAttribute("data-url")||"";});});
  function showError(d){
    document.getElementById("out-card").hidden=false;
    document.getElementById("kpis").innerHTML='<div class="kpi"><div class="lbl">Status</div><div class="val">'+esc(d.error_code||"ERROR")+'</div></div>';
    document.getElementById("matrix-box").innerHTML="";
    document.getElementById("gaps-box").innerHTML='<div class="gap">'+esc(d.message||"Unable to complete check.")+'</div>';
    document.getElementById("lock-summary").textContent="Use the Manual Posture Simulator below or book a 15-min live audit call.";
  }
  bf.addEventListener("submit",function(ev){
    ev.preventDefault();
    var btn=document.getElementById("bench-btn");btn.disabled=true;btn.textContent="Scanning Live Policy...";
    fetch("/api/v1/diagnostic/benchmark",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({policy_url:urlInput.value})})
    .then(function(r){return r.json();}).then(function(d){
      btn.disabled=false;btn.textContent="Benchmark Live Policy URL";
      if(d.ok===false)return showError(d);
      document.getElementById("out-card").hidden=false;
      document.getElementById("out-title").textContent="Live Policy Benchmark — "+d.target_host;
      var cb=d.cohort_benchmark||{};
      document.getElementById("kpis").innerHTML='<div class="kpi"><div class="lbl">Policy Score</div><div class="val">'+esc(d.benchmark_score_0_100)+'/100</div></div><div class="kpi"><div class="lbl">India Percentile</div><div class="val">P'+esc(cb.percentile_rank)+' ('+esc(cb.peers_beaten_count)+'/'+esc(cb.sample_size)+')</div></div><div class="kpi"><div class="lbl">Cohort Median</div><div class="val">'+esc(cb.median_score)+'/100 (N='+esc(cb.sample_size)+')</div></div><div class="kpi"><div class="lbl">May 2027 Countdown</div><div class="val">'+esc(d.days_until_may_2027_enforcement)+' days</div></div><div class="kpi"><div class="lbl">Max Exposure</div><div class="val">INR '+esc(d.max_statutory_penalty_inr_crore)+' Cr</div></div>';
      var rows=(d.controls||[]).map(function(c){return '<tr><td>'+esc(c.label)+' ('+esc(c.weight)+' pts)</td><td><strong>'+(c.detected?"PASS":"MISSING")+'</strong></td><td>'+esc(c.peer_adoption_pct)+'% of peers</td></tr>';}).join("");
      document.getElementById("matrix-box").innerHTML='<table><thead><tr><th>Observable Control</th><th>Your Policy</th><th>India Peers (N='+esc(cb.sample_size)+')</th></tr></thead><tbody>'+rows+'</tbody></table>';
      var sg=d.sample_gap;
      document.getElementById("gaps-box").innerHTML=sg?'<div class="gap"><span class="sev">'+esc(sg.severity)+'</span> <strong>'+esc(sg.code)+'</strong><div>'+esc(sg.headline)+'</div><div style="color:#444746;font-size:13px;margin-top:4px">Gazette citations &amp; clause-level remediation locked in preview.</div></div>':'<div class="gap"><strong>All 10 observable benchmark controls detected.</strong></div>';
      document.getElementById("lock-summary").innerHTML='<strong>Locked Deliverables (+'+esc(d.locked_gaps_count||0)+' additional gaps):</strong> Subscribe or start a fixed INR 25K + 18% GST 30-day pilot to unlock full Gazette citations, clause-level remediation diffs, FEMA EDF/GST LUT verification, SHA-256 audit receipts, and authenticated MCP tools.';
    }).catch(function(){btn.disabled=false;btn.textContent="Benchmark Live Policy URL";showError({error_code:"NETWORK_ERROR",message:"Request failed."});});
  });
  df.addEventListener("submit",function(ev){
    ev.preventDefault();
    var fd=new FormData(df),langs=String(fd.get("languages")||"English").split(",").map(function(s){return s.trim();}).filter(Boolean);
    var body={entity_role:fd.get("entity_role"),processing_scope:fd.get("processing_scope"),processes_children_data:fd.has("processes_children_data"),processes_person_with_disability:fd.has("processes_person_with_disability"),data_volume_tier:fd.get("data_volume_tier"),consent_notice_flags:{standalone_notice:fd.has("standalone_notice"),withdrawal_parity:fd.has("withdrawal_parity"),grievance_contact_present:fd.has("grievance_contact_present"),dpbi_complaint_disclosed:fd.has("dpbi_complaint_disclosed"),languages_provided:langs,rule10_verifiable_parental_consent:fd.has("rule10_vpc")},breach_readiness_flags:{has_6h_cert_in_playbook:fd.has("has_6h_cert_in_playbook"),has_72h_dpbi_rule7_playbook:fd.has("has_72h_dpbi_rule7_playbook"),has_365d_rule6_8_log_retention:fd.has("has_365d_rule6_8_log_retention")},export_lut_check:{include_export:fd.has("include_export"),has_active_gst_lut_rfd11:fd.has("has_lut")}};
    fetch("/api/v1/diagnostic/readiness",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}).then(function(r){return r.json();}).then(function(d){
      if(d.ok===false)return showError(d);
      document.getElementById("out-card").hidden=false;document.getElementById("out-title").textContent="Manual Posture Simulator Preview";document.getElementById("matrix-box").innerHTML="";
      var gs=d.gap_summary||{};
      document.getElementById("kpis").innerHTML='<div class="kpi"><div class="lbl">Readiness Score</div><div class="val">'+esc(d.readiness_score_0_100)+'/100</div></div><div class="kpi"><div class="lbl">Risk Tier</div><div class="val">'+esc(d.risk_tier)+'</div></div><div class="kpi"><div class="lbl">May 2027 Countdown</div><div class="val">'+esc(d.days_until_may_2027_enforcement)+' days</div></div><div class="kpi"><div class="lbl">Max Exposure</div><div class="val">INR '+esc(d.max_statutory_penalty_inr_crore)+' Cr</div></div><div class="kpi"><div class="lbl">Gaps Detected</div><div class="val">'+esc(gs.total||0)+' ('+esc(gs.critical||0)+' critical)</div></div>';
      var sg=d.sample_gap;
      document.getElementById("gaps-box").innerHTML=sg?'<div class="gap"><span class="sev">'+esc(sg.severity)+'</span> <strong>'+esc(sg.code)+'</strong><div>'+esc(sg.headline)+'</div></div>':'<div class="gap"><strong>Zero critical gaps detected.</strong></div>';
      document.getElementById("lock-summary").innerHTML='<strong>Locked Deliverables (+'+esc(d.locked_gaps_count||0)+' additional gaps):</strong> Book a 15-min call or subscribe for full Gazette citations, remediation playbook, FEMA EDF/GST codes, and SHA-256 receipts.';
    });
  });
})();
</script>
</body>
</html>`;
}
