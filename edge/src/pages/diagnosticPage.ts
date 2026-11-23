export function renderDiagnosticPageHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>May 2027 DPDP &amp; FEMA EDF Readiness Diagnostic | BharatStatute</title>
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
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
label.fld{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}
select,input{padding:8px 10px;border:1px solid #E0E2E0;border-radius:8px;font-size:14px;background:#FFFFFF;color:#1F1F1F;max-width:100%}
.checks{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin-top:12px;font-size:13px}
.checks label{display:flex;align-items:center;gap:8px}
.btn{background:#0B57D0;color:#FFFFFF;border:none;border-radius:8px;padding:10px 16px;font-weight:600;font-size:14px;cursor:pointer;min-height:42px}
.btn-sec{background:#FAF6EE;color:#0B57D0;border:1px solid #E0E2E0;border-radius:8px;padding:8px 12px;font-weight:600;font-size:13px;cursor:pointer;text-decoration:none;display:inline-block}
.num{font-variant-numeric:tabular-nums}
.kpi-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:12px}
.kpi{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:10px}
.kpi .lbl{font-size:11px;text-transform:uppercase;color:#444746}
.kpi .val{font-size:18px;font-weight:700;margin-top:2px}
.gap{border:1px solid #E0E2E0;border-radius:8px;padding:10px;margin-top:8px;background:#FFFFFF}
.sev{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#E8F0FE;color:#0B57D0}
.warn{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:10px;font-size:13px;margin-top:10px}
pre{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:10px;overflow-x:auto;font-size:12px;max-width:100%}
footer{margin-top:20px;padding-top:12px;border-top:1px solid #E0E2E0;font-size:13px;color:#444746;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
</style>
</head>
<body>
<main class="wrap">
  <header class="topbar">
    <a class="brand" href="/">BharatStatute — SriGenMedia</a>
    <nav class="links" aria-label="Navigation and legal policies">
      <a href="/">Pricing</a>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/refund">Refund</a>
      <a href="/contact">Contact</a>
    </nav>
  </header>
  <section class="card">
    <h1>May 2027 DPDP &amp; FEMA EDF Readiness Diagnostic</h1>
    <p style="margin:4px 0 0;font-size:14px;color:#444746">Free pre-login gap audit against DPDP Act 2023 / Rules 2025, CERT-In 6h Directions, and FEMA 23(R)/2026-RB EDF. <strong>Zero-PII:</strong> never enter personal names, emails, Aadhaar, PAN, or phone numbers.</p>
    <form id="diag-form" style="margin-top:14px">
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
        <label><input type="checkbox" name="include_export" checked> Include FEMA EDF &amp; GST LUT Check (US SaaS Export)</label>
        <label><input type="checkbox" name="has_lut"> Active Form GST RFD-11 LUT</label>
      </div>
      <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn" type="submit">Run Free Readiness Audit</button>
        <a class="btn-sec" href="/">View Core ($179/mo) &amp; 30-Day Pilot (INR 29,500 incl. GST)</a>
      </div>
    </form>
  </section>
  <section id="out-card" class="card" hidden>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <h2 style="margin:0">Executive Readiness Scorecard</h2>
      <button id="copy-btn" class="btn-sec" type="button">Copy Shareable JSON</button>
    </div>
    <div class="kpi-row num" id="kpis"></div>
    <div id="gaps-box"></div>
    <div class="warn" id="mcp-preview">
      <strong>Included Paid MCP Apps:</strong> <code>ui://bharat-statute/breach-countdown-card</code> (6h CERT-In vs 72h DPBI, 66h gap) &amp; <code>ui://bharat-statute/consent-edf-validator-card</code> (22 Eighth Schedule languages + FEMA EDF P0802/P0807).
    </div>
    <pre id="raw-json" tabindex="0" aria-label="Diagnostic JSON output"></pre>
  </section>
  <footer>
    <span>SriGenMedia, Bengaluru, India | <a href="mailto:srikant@srigenmedia.com">srikant@srigenmedia.com</a></span>
    <span>Deterministic statutory engineering oracle — not formal legal counsel.</span>
  </footer>
</main>
<script>
(function(){
  var f=document.getElementById("diag-form"),lastJson="";
  function copyText(txt){
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).catch(function(){});}
    var ta=document.createElement("textarea");ta.value=txt;ta.style.position="fixed";ta.style.opacity="0";document.body.appendChild(ta);ta.select();try{document.execCommand("copy");}catch(e){}document.body.removeChild(ta);
  }
  document.getElementById("copy-btn").addEventListener("click",function(){if(lastJson)copyText(lastJson);});
  f.addEventListener("submit",function(ev){
    ev.preventDefault();
    var fd=new FormData(f),langs=String(fd.get("languages")||"English").split(",").map(function(s){return s.trim();}).filter(Boolean);
    var body={
      entity_role:fd.get("entity_role"),processing_scope:fd.get("processing_scope"),as_of_iso_utc:new Date().toISOString().slice(0,10)+"T00:00:00Z",
      processes_children_data:fd.has("processes_children_data"),processes_person_with_disability:fd.has("processes_person_with_disability"),data_volume_tier:fd.get("data_volume_tier"),
      consent_notice_flags:{standalone_notice:fd.has("standalone_notice"),withdrawal_parity:fd.has("withdrawal_parity"),grievance_contact_present:fd.has("grievance_contact_present"),dpbi_complaint_disclosed:fd.has("dpbi_complaint_disclosed"),languages_provided:langs,rule10_verifiable_parental_consent:fd.has("rule10_vpc")},
      breach_readiness_flags:{has_6h_cert_in_playbook:fd.has("has_6h_cert_in_playbook"),has_72h_dpbi_rule7_playbook:fd.has("has_72h_dpbi_rule7_playbook"),has_365d_rule6_8_log_retention:fd.has("has_365d_rule6_8_log_retention")}
    };
    if(fd.has("include_export")){body.export_invoice_scenario={customer_country_iso2:"US",service_type:"saas_subscription",currency:"USD",amount_minor:17900,has_active_gst_lut_rfd11:fd.has("has_lut"),invoice_date_iso_utc:new Date().toISOString().slice(0,10)};}
    fetch("/api/v1/diagnostic/readiness",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}).then(function(r){return r.json();}).then(function(d){
      document.getElementById("out-card").hidden=false;
      lastJson=JSON.stringify(d,null,2);
      document.getElementById("raw-json").textContent=lastJson;
      if(d.ok===false){document.getElementById("kpis").innerHTML='<div class="kpi"><div class="lbl">Error</div><div class="val">'+d.error_code+'</div></div>';document.getElementById("gaps-box").innerHTML='<div class="gap">'+d.message+'</div>';return;}
      document.getElementById("kpis").innerHTML='<div class="kpi"><div class="lbl">Readiness Score</div><div class="val">'+d.readiness_score_0_100+'/100</div></div><div class="kpi"><div class="lbl">Risk Tier</div><div class="val">'+d.risk_tier+'</div></div><div class="kpi"><div class="lbl">May 2027 Countdown</div><div class="val">'+d.days_until_may_2027_enforcement+' days</div></div><div class="kpi"><div class="lbl">Max Statutory Exposure</div><div class="val">INR '+d.max_statutory_penalty_inr_crore+' Cr</div></div>';
      document.getElementById("gaps-box").innerHTML=(d.gaps||[]).map(function(g){return '<div class="gap"><span class="sev">'+g.severity+'</span> <strong>'+g.code+'</strong> ('+g.section_or_rule+')<div>'+g.message+'</div><div style="color:#0B57D0;font-size:13px">Fix: '+g.remediation+'</div></div>';}).join("")||'<div class="gap"><strong>Zero critical gaps detected.</strong></div>';
    });
  });
})();
</script>
</body>
</html>`;
}
