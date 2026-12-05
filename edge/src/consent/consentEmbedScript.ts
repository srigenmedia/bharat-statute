export const CONSENT_EMBED_JS = `(function(){
"use strict";
var sc=document.currentScript||document.querySelector('script[data-site^="pk_dpdp_live_"]');
if(!sc)return;
var siteId=(sc.getAttribute("data-site")||"").trim();
if(!/^pk_dpdp_live_[0-9a-f]{24}$/.test(siteId))return;
var initLang=(sc.getAttribute("data-lang")||"").trim().toLowerCase();
var pos=(sc.getAttribute("data-position")||"bottom-right").trim();
var nonce=(sc.getAttribute("data-nonce")||sc.nonce||"").trim();
var apiBase="https://statute.srigenmedia.com";
try{if(sc.src)apiBase=new URL(sc.src).origin;}catch(e){}
var storeKey="bharat_statute_consent_"+siteId;
var tokKey="bharat_statute_tok_"+siteId;
var cfg=null,state=null,openState=false,listeners=[];

function readLs(k){try{return window.localStorage.getItem(k);}catch(e){return null;}}
function writeLs(k,v){try{window.localStorage.setItem(k,v);}catch(e){}}
function getToken(){
  var t=readLs(tokKey);
  if(t&&t.length>=16)return t;
  t=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():("anon_"+Date.now()+"_"+(window.crypto&&crypto.getRandomValues?Array.from(crypto.getRandomValues(new Uint8Array(8)),function(b){return b.toString(16).padStart(2,"0");}).join(""):"00000000"));
  writeLs(tokKey,t);return t;
}
function loadState(){
  try{var raw=readLs(storeKey);return raw?JSON.parse(raw):null;}catch(e){return null;}
}
function saveState(next){
  state=next;
  try{writeLs(storeKey,JSON.stringify(next));}catch(e){}
  for(var i=0;i<listeners.length;i++){try{listeners[i](state);}catch(e){}}
  render();
}
function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c];});}

var host=document.createElement("div");
host.id="bs-dpdp-host";
host.setAttribute("data-pos",pos);
var shadow=host.attachShadow({mode:"open"});
var css="*{box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif}@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}"
  +".wrap{position:fixed;bottom:16px;right:16px;z-index:2147483000;max-width:calc(100vw - 32px);color:#1F1F1F;font-size:14px;line-height:1.45}"
  +".wrap.bar{left:16px;right:16px;max-width:720px;margin:0 auto}"
  +".card{background:#FFF;border:1px solid #C4C7C5;border-radius:16px;padding:16px;width:360px;max-width:100%;box-shadow:0 4px 16px rgba(0,0,0,.14)}"
  +".wrap.bar .card{width:100%}"
  +".hd{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}"
  +".ttl{font-weight:700;font-size:15px;margin:0;color:#1F1F1F}"
  +".sel{min-height:44px;padding:6px 10px;border:1px solid #747775;border-radius:8px;background:#FAF6EE;color:#1F1F1F;font-size:13px}"
  +".list{display:flex;flex-direction:column;gap:8px;margin:10px 0;max-height:200px;overflow:auto}"
  +".item{display:flex;align-items:flex-start;gap:10px;padding:8px;border:1px solid #E0E2E0;border-radius:10px;background:#FAF6EE}"
  +".item input{width:20px;height:20px;margin:2px 0 0;flex:0 0 auto;accent-color:#0842A0}"
  +".btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}"
  +".btn{min-height:44px;min-width:44px;padding:10px 14px;border-radius:10px;font-weight:700;font-size:13px;cursor:pointer;border:1px solid #0842A0;background:#FFF;color:#0842A0}"
  +".btn.pri{background:#0842A0;color:#FFF}"
  +".btn.warn{border-color:#8C1D18;color:#8C1D18;background:#FFF}"
  +".meta{font-size:12px;color:#303030;margin:6px 0 0;word-break:break-word}"
  +".meta a{color:#0842A0;font-weight:600}"
  +".pill{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:6px 12px;border-radius:999px;background:#FAF6EE;border:1px solid #747775;color:#1F1F1F;font-size:12px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.1)}"
  +".pill button{min-height:36px;padding:4px 10px;border-radius:999px;border:1px solid #0842A0;background:#FFF;color:#0842A0;font-weight:700;cursor:pointer}"
  +".pill a{color:#0842A0;text-decoration:none}";

if("adoptedStyleSheets" in shadow&&typeof CSSStyleSheet==="function"){
  try{var sh=new CSSStyleSheet();sh.replaceSync(css);shadow.adoptedStyleSheets=[sh];}
  catch(e){var s=document.createElement("style");if(nonce)s.setAttribute("nonce",nonce);s.textContent=css;shadow.appendChild(s);}
}else{var st=document.createElement("style");if(nonce)st.setAttribute("nonce",nonce);st.textContent=css;shadow.appendChild(st);}

var root=document.createElement("div");
root.className="wrap"+(pos==="bottom-bar"?" bar":"");
shadow.appendChild(root);

function fetchCfg(lang){
  var q="?site="+encodeURIComponent(siteId)+(lang?"&lang="+encodeURIComponent(lang):"");
  return fetch(apiBase+"/api/v1/consent/config"+q).then(function(r){return r.ok?r.json():null;});
}
function postConsent(ep,body){
  return fetch(apiBase+ep,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}).then(function(r){return r.json();});
}
function selectedPurposes(onlyRequired){
  var out=[],boxes=root.querySelectorAll('input[data-pid]');
  for(var i=0;i<boxes.length;i++){
    var b=boxes[i];
    if(b.disabled||(onlyRequired?false:b.checked))out.push(b.getAttribute("data-pid"));
  }
  return out;
}
function submitGrant(onlyRequired){
  if(!cfg)return;
  var purposes=selectedPurposes(onlyRequired);
  postConsent("/api/v1/consent/receipt",{site_id:siteId,client_token:getToken(),language:cfg.lang,purposes:purposes}).then(function(d){
    if(d&&d.receipt_id){openState=false;saveState({receipt_id:d.receipt_id,action:"grant",purposes:d.purposes||purposes,notice_version:d.notice_version,language:d.language,verify_url:d.verify_url});}
    else if(d&&d.quota_exceeded){openState=false;saveState({receipt_id:"local_cap",action:"grant",purposes:purposes,notice_version:cfg.notice_version,language:cfg.lang});}
  }).catch(function(){});
}
function doWithdraw(){
  if(!cfg)return;
  return postConsent("/api/v1/consent/withdraw",{site_id:siteId,client_token:getToken(),language:cfg.lang}).then(function(d){
    if(d&&d.receipt_id){openState=false;saveState({receipt_id:d.receipt_id,action:"withdraw",purposes:[],notice_version:d.notice_version,language:d.language,verify_url:d.verify_url});}
    return d;
  });
}
function render(){
  if(!cfg){root.innerHTML="";return;}
  var t=cfg.strings;
  if(!openState&&state){
    var badge=cfg.show_badge!==false?'<a href="https://statute.srigenmedia.com/consent-embed?ref='+encodeURIComponent(location.hostname)+'" target="_blank" rel="noopener noreferrer">'+esc(t.verifiedBy)+"</a>":"";
    root.innerHTML='<div class="pill" role="region" aria-label="DPDP Consent Status">'+badge+'<button type="button" id="bs-open">'+esc(state.action==="grant"?t.withdraw:"Manage")+"</button></div>";
    root.querySelector("#bs-open").onclick=function(){openState=true;render();};
    return;
  }
  var opts="",langs=cfg.enabled_langs||["en"];
  for(var i=0;i<langs.length;i++){var c=langs[i],nm=(cfg.language_names&&cfg.language_names[c])||c;opts+='<option value="'+esc(c)+'"'+(c===cfg.lang?" selected":"")+">"+esc(nm)+"</option>";}
  var items="",ps=cfg.purposes||[],cur=(state&&state.action==="grant"&&state.purposes)||[];
  for(var j=0;j<ps.length;j++){
    var p=ps[j],chk=p.required||(cur.length?cur.indexOf(p.id)!==-1:true);
    items+='<label class="item"><input type="checkbox" data-pid="'+esc(p.id)+'"'+(chk?" checked":"")+(p.required?" disabled":"")+"><span><strong>"+esc(p.label)+"</strong>"+(p.description?'<br><span style="font-size:12px;color:#303030">'+esc(p.description)+"</span>":"")+"</span></label>";
  }
  var rcpt=state&&state.receipt_id?'<p class="meta">'+esc(t.receiptLabel)+": <code>"+esc(state.receipt_id)+"</code>"+(state.verify_url?' · <a href="'+esc(state.verify_url)+'" target="_blank" rel="noopener noreferrer">Verify</a>':"")+"</p>":"";
  var wBtn=state&&state.action==="grant"?'<button type="button" class="btn warn" id="bs-wd">'+esc(t.withdraw)+"</button>":"";
  root.innerHTML='<section class="card" role="dialog" aria-label="'+esc(t.title)+'"><div class="hd"><h2 class="ttl">'+esc(t.title)+'</h2><select class="sel" id="bs-lang" aria-label="Language">'+opts+'</select></div><div class="list">'+items+'</div><div class="btns"><button type="button" class="btn pri" id="bs-acc">'+esc(t.acceptSelected)+'</button><button type="button" class="btn" id="bs-rej">'+esc(t.rejectOptional)+"</button>"+wBtn+'</div><p class="meta">'+esc(t.grievanceLabel)+': <a href="mailto:'+esc(cfg.grievance_email)+'">'+esc(cfg.grievance_email)+"</a></p>"+rcpt+"</section>";
  root.querySelector("#bs-lang").onchange=function(e){fetchCfg(e.target.value).then(function(nc){if(nc){cfg=nc;render();}});};
  root.querySelector("#bs-acc").onclick=function(){submitGrant(false);};
  root.querySelector("#bs-rej").onclick=function(){submitGrant(true);};
  var wb=root.querySelector("#bs-wd");if(wb)wb.onclick=function(){doWithdraw();};
}

state=loadState();
function mount(){
  if(!document.body)return;
  if(!host.parentNode)document.body.appendChild(host);
  fetchCfg(initLang).then(function(nc){
    if(!nc)return;
    cfg=nc;
    if(!state||state.notice_version!==cfg.notice_version)openState=true;
    render();
  }).catch(function(){});
}
window.BharatStatuteConsent={
  open:function(){openState=true;render();},
  withdraw:function(){return doWithdraw();},
  getReceipt:function(){return state;},
  hasPurpose:function(id){return Boolean(state&&state.action==="grant"&&Array.isArray(state.purposes)&&state.purposes.indexOf(id)!==-1);},
  onChange:function(cb){if(typeof cb==="function")listeners.push(cb);return function(){listeners=listeners.filter(function(f){return f!==cb;});};}
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount);else mount();
})();`;

export function handleConsentScript(): Response {
  return new Response(CONSENT_EMBED_JS, {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "public, max-age=3600",
      "cross-origin-resource-policy": "cross-origin",
    },
  });
}
