export type UiResourceDescriptor = {
  readonly uri: string;
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly mimeType: "text/html;profile=mcp-app";
};

export type UiResourceContent = {
  readonly uri: string;
  readonly mimeType: "text/html;profile=mcp-app";
  readonly text: string;
};

const CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\';">';

const BASE_STYLE = `*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:12px;max-width:100%;overflow-x:hidden;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.5}
.card{background:#FFFFFF;border:1px solid #E0E2E0;border-radius:12px;padding:14px;max-width:100%}
.hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border-bottom:1px solid #E0E2E0;padding-bottom:8px;margin-bottom:10px}
.badge{background:#E8F0FE;color:#0B57D0;border:1px solid #D2E3FC;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:600}
.num{font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
.box{border:1px solid #E0E2E0;border-radius:8px;padding:10px;background:#FAF6EE}
.lbl{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#444746}
.val{font-size:14px;font-weight:600;margin-top:2px;word-break:break-word}
ul{margin:8px 0 0;padding-left:18px}
.foot{margin-top:10px;padding-top:8px;border-top:1px solid #E0E2E0;font-size:11px;color:#444746;word-break:break-all}`;

function buildMcpAppShell(title: string, bodyHtml: string, scriptBody: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${CSP_META}
<title>${title}</title>
<style>${BASE_STYLE}</style>
</head>
<body>
${bodyHtml}
<script>
(function(){
  function setText(id,val){var el=document.getElementById(id);if(el){el.textContent=val==null?"—":String(val);}}
  function handleEnv(env){
    if(!env||typeof env!=="object")return;
    setText("rp-ver",env.rulepack_version||"—");
    setText("det-sha",env.determination_sha256||"—");
    if(typeof window.__renderStatute==="function"){window.__renderStatute(env.result||{},setText);}
  }
  window.addEventListener("message",function(ev){
    var d=ev&&ev.data;
    if(!d||d.jsonrpc!=="2.0")return;
    if(d.method==="ui/notifications/tool-result"&&d.params){
      handleEnv(d.params.structuredContent||d.params);
    }else if(d.result&&d.result.structuredContent){
      handleEnv(d.result.structuredContent);
    }
  });
  if(window.parent&&window.parent!==window){
    window.parent.postMessage({jsonrpc:"2.0",id:1,method:"ui/initialize",params:{protocolVersion:"2025-03-26"}},"*");
  }
  ${scriptBody}
})();
</script>
</body>
</html>`;
}

const BREACH_HTML = buildMcpAppShell(
  "CERT-In 6h vs DPDP 72h Breach Countdown",
  `<section class="card">
  <div class="hdr">
    <strong>Breach Notification Countdown (CERT-In 6h vs DPDP Rule 7 72h)</strong>
    <span class="badge num" id="gap-badge">66h gap</span>
  </div>
  <div class="grid">
    <div class="box"><div class="lbl">Discovered (UTC / IST)</div><div class="val num" id="disc-utc">—</div><div class="num" id="disc-ist">—</div></div>
    <div class="box"><div class="lbl">CERT-In +6h Deadline</div><div class="val num" id="cert-utc">—</div><div class="num" id="cert-ist">—</div></div>
    <div class="box"><div class="lbl">DPDP Rule 7(1) DPBI</div><div class="val num" id="dpbi-init">IMMEDIATE_WITHOUT_DELAY</div></div>
    <div class="box"><div class="lbl">DPDP Rule 7(2) +72h</div><div class="val num" id="dpbi-72-utc">—</div><div class="num" id="dpbi-72-ist">—</div></div>
  </div>
  <div class="box" style="margin-top:10px">
    <div class="lbl">Rule 7(2) Statutory Payload Checklist</div>
    <ul id="r7-list"><li>Nature, extent &amp; timing of breach</li><li>Likely impact on Data Principals</li><li>Mitigation &amp; remedial measures</li></ul>
  </div>
  <div class="foot num">Rulepack: <span id="rp-ver">2026.12.03-dpdp2025-so5458e-fema2026</span> | SHA-256: <span id="det-sha">awaiting tool-result</span></div>
</section>`,
  `window.__renderStatute=function(r,setText){
    setText("gap-badge",(r.cert_in_to_dpbi_gap_hours||66)+"h gap");
    setText("disc-utc",r.discovered_utc);
    setText("disc-ist",r.discovered_ist);
    if(r.cert_in_deadline){setText("cert-utc",r.cert_in_deadline.deadline_utc);setText("cert-ist",r.cert_in_deadline.deadline_ist);}
    if(r.dpbi_initial_intimation){setText("dpbi-init",r.dpbi_initial_intimation.urgency_code);}
    if(r.dpbi_detailed_report){setText("dpbi-72-utc",r.dpbi_detailed_report.deadline_utc);setText("dpbi-72-ist",r.dpbi_detailed_report.deadline_ist);}
    var ul=document.getElementById("r7-list");
    if(ul&&Array.isArray(r.required_statutory_payload)){
      ul.textContent="";
      r.required_statutory_payload.forEach(function(item){var li=document.createElement("li");li.textContent=String(item);ul.appendChild(li);});
    }
  };`,
);

const CONSENT_EDF_HTML = buildMcpAppShell(
  "DPDP Consent & FEMA EDF / GST LUT Validator",
  `<section class="card">
  <div class="hdr">
    <strong>DPDP Sec 5 / Rule 3 / Rule 10 &amp; FEMA EDF (P0807/P0802) + GST Receipt</strong>
    <span class="badge num" id="status-badge">STATUTORY MATRIX</span>
  </div>
  <div class="grid">
    <div class="box"><div class="lbl">DPDP Consent Score / Status</div><div class="val num" id="consent-score">—</div><div class="num" id="consent-pen">—</div></div>
    <div class="box"><div class="lbl">GST Treatment &amp; Rate</div><div class="val num" id="gst-treat">18% GST / 0% LUT</div><div class="num" id="sac-code">SAC / Purpose: P0807 / P0802</div></div>
    <div class="box"><div class="lbl">FEMA 23(R)/2026-RB EDF</div><div class="val num" id="edf-form">—</div><div class="num" id="purpose-code">—</div></div>
    <div class="box"><div class="lbl">Receipt Totals (Minor)</div><div class="val num" id="tot-minor">—</div><div class="num" id="tax-minor">—</div></div>
  </div>
  <div class="foot num">Rulepack: <span id="rp-ver">2026.12.03-dpdp2025-so5458e-fema2026</span> | determination_sha256: <span id="det-sha">awaiting tool-result</span></div>
</section>`,
  `window.__renderStatute=function(r,setText){
    if(typeof r.score_0_100==="number"){
      setText("status-badge",r.compliant?"COMPLIANT":"VIOLATIONS");
      setText("consent-score",r.score_0_100+"/100");
      setText("consent-pen",r.max_penalty_exposure_label||"—");
    }
    if(r.supply_classification){
      setText("status-badge",r.supply_classification);
      setText("gst-treat",(r.gst_rate_percent||0)+"% ("+(r.gst_treatment||"")+")");
      setText("sac-code","SAC "+(r.sac_code||"998315"));
      setText("edf-form",r.export_filing_form||"—");
      setText("purpose-code","Purpose: "+(r.purpose_code||"DOMESTIC"));
      setText("tot-minor",(r.currency||"")+" "+r.total_minor);
      setText("tax-minor","Net "+r.net_amount_minor+" | Tax "+r.tax_minor);
    }
  };`,
);

export const UI_BREACH_RESOURCE_URI = "ui://bharat-statute/breach-countdown-card";
export const UI_CONSENT_EDF_RESOURCE_URI = "ui://bharat-statute/consent-edf-validator-card";

const DESCRIPTORS: readonly UiResourceDescriptor[] = Object.freeze([
  {
    uri: UI_BREACH_RESOURCE_URI,
    name: "breach-countdown-card",
    title: "CERT-In 6h vs DPDP 72h Breach Countdown",
    description: "Interactive 6h CERT-In vs 72h DPDP Rule 7 DPBI countdown card with UTC+IST and 66h gap.",
    mimeType: "text/html;profile=mcp-app",
  },
  {
    uri: UI_CONSENT_EDF_RESOURCE_URI,
    name: "consent-edf-validator-card",
    title: "DPDP Consent & FEMA EDF / GST LUT Validator",
    description: "Interactive DPDP Sec 5/Rule 3/Rule 10 matrix and FEMA EDF P0807/P0802 + GST 18%/0% LUT receipt card.",
    mimeType: "text/html;profile=mcp-app",
  },
]);

const CONTENT_BY_URI: Readonly<Record<string, UiResourceContent>> = Object.freeze({
  [UI_BREACH_RESOURCE_URI]: Object.freeze({
    uri: UI_BREACH_RESOURCE_URI,
    mimeType: "text/html;profile=mcp-app",
    text: BREACH_HTML,
  }),
  [UI_CONSENT_EDF_RESOURCE_URI]: Object.freeze({
    uri: UI_CONSENT_EDF_RESOURCE_URI,
    mimeType: "text/html;profile=mcp-app",
    text: CONSENT_EDF_HTML,
  }),
});

export function listUiResources(): readonly UiResourceDescriptor[] {
  return DESCRIPTORS;
}

export function readUiResource(uri: string): UiResourceContent | null {
  return Object.prototype.hasOwnProperty.call(CONTENT_BY_URI, uri) ? (CONTENT_BY_URI[uri] ?? null) : null;
}
