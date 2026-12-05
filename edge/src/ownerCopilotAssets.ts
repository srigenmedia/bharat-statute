import { type GoogleOidcFetchLike } from "./auth/googleOidc.js";
import { COPILOT_APP_ID, extractVerifiedOwner, notFoundCopilot, type OwnerCopilotEnv } from "./ownerCopilot.js";

const OWNER_COPILOT_CLIENT_JS = `(function(){
  if(window.__bsOwnerCopilotLoaded)return;
  window.__bsOwnerCopilotLoaded=true;
  var APP_ID=${JSON.stringify(COPILOT_APP_ID)};
  function hdrs(isPost){
    var h={};
    if(window.__bsOwnerToken)h.authorization="Bearer "+window.__bsOwnerToken;
    if(isPost)h["content-type"]="application/json";
    return h;
  }
  async function api(path,body){
    var isPost=body!==undefined;
    var r=await fetch(path,{method:isPost?"POST":"GET",credentials:"same-origin",headers:hdrs(isPost),body:isPost?JSON.stringify(body):undefined});
    var d=await r.json().catch(function(){return {};});
    if(!r.ok)throw new Error(d.code||d.error||("HTTP_"+r.status));
    return d;
  }
  api("/api/owner/copilot/whoami").then(function(who){
    if(!who||!who.ok||!who.enabled)return;
    var wrap=document.createElement("div");
    wrap.id="bs-owner-copilot-root";
    wrap.style.cssText="position:fixed;right:16px;bottom:16px;z-index:9999;font-family:system-ui,-apple-system,sans-serif;color:#dfe2ef";
    var pill=document.createElement("button");
    pill.type="button";
    pill.textContent="Owner Copilot";
    pill.style.cssText="min-height:48px;padding:0 16px;border-radius:999px;border:1px solid #f59e0b;background:#0f131c;color:#f59e0b;font-weight:700;font-size:13px;cursor:pointer";
    var drawer=document.createElement("aside");
    drawer.hidden=true;
    drawer.setAttribute("aria-label","Owner Copilot Drawer");
    drawer.style.cssText="margin-top:8px;width:min(380px,92vw);max-height:76vh;overflow:auto;background:#181b25;border:1px solid rgba(245,158,11,.45);border-radius:10px;padding:14px";
    drawer.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong style="color:#f59e0b;font-size:14px">Owner Copilot · '+APP_ID+'</strong><button type="button" id="bs-oc-close" style="min-height:36px;padding:4px 10px;background:#0f131c;color:#dfe2ef;border:1px solid rgba(255,255,255,.15);border-radius:6px;cursor:pointer">Close</button></div><div id="bs-oc-usage" style="margin:8px 0;font-size:12px;color:#9aa3b8">Loading credit meter...</div><textarea id="bs-oc-q" rows="3" placeholder="Ask grounded owner query..." style="width:100%;padding:8px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:#0f131c;color:#dfe2ef"></textarea><div style="display:flex;gap:8px;margin-top:8px"><button type="button" id="bs-oc-go" style="min-height:44px;flex:1;background:#f59e0b;color:#0f131c;font-weight:700;border:none;border-radius:6px;cursor:pointer">Ground</button><button type="button" id="bs-oc-ref" style="min-height:44px;padding:0 12px;background:#0f131c;color:#dfe2ef;border:1px solid rgba(255,255,255,.15);border-radius:6px;cursor:pointer">Usage</button></div><div id="bs-oc-out" style="margin-top:10px;font-size:12px"></div>';
    wrap.appendChild(pill);
    wrap.appendChild(drawer);
    document.body.appendChild(wrap);
    var usageEl=document.getElementById("bs-oc-usage"),outEl=document.getElementById("bs-oc-out"),qEl=document.getElementById("bs-oc-q");
    function loadUsage(){
      api("/api/owner/copilot/usage").then(function(u){
        var rem=u.remaining!==undefined?u.remaining:(u.limit!==undefined&&u.used!==undefined?u.limit-u.used:"-");
        usageEl.textContent="Credits: used "+(u.used??"-")+" / "+(u.limit??"-")+" · remaining "+rem;
      }).catch(function(e){usageEl.textContent="Usage unavailable: "+e.message;});
    }
    pill.onclick=function(){drawer.hidden=!drawer.hidden;if(!drawer.hidden)loadUsage();};
    document.getElementById("bs-oc-close").onclick=function(){drawer.hidden=true;};
    document.getElementById("bs-oc-ref").onclick=loadUsage;
    document.getElementById("bs-oc-go").onclick=function(){
      var query=(qEl.value||"").trim();if(!query)return;
      outEl.textContent="Grounding...";
      api("/api/owner/copilot/ground",{appId:APP_ID,query:query}).then(function(g){
        outEl.textContent="";
        var p=document.createElement("p");p.textContent=g.answer||g.summary||JSON.stringify(g);outEl.appendChild(p);
        if(Array.isArray(g.citations)&&g.citations.length){
          var ul=document.createElement("ul");ul.style.paddingLeft="16px";
          g.citations.forEach(function(c){var li=document.createElement("li");li.textContent=typeof c==="string"?c:(c.title||c.url||JSON.stringify(c));ul.appendChild(li);});
          outEl.appendChild(ul);
        }
        if(g.proposal&&g.proposal.id){
          var box=document.createElement("div");box.style.cssText="margin-top:8px;padding:8px;border:1px solid #f59e0b;border-radius:6px";
          var lbl=document.createElement("div");lbl.textContent="Step-Up Proposal: "+(g.proposal.summary||g.proposal.id);box.appendChild(lbl);
          var inp=document.createElement("input");inp.placeholder="Confirm token / reason";inp.style.cssText="width:100%;margin-top:6px;padding:6px;background:#0f131c;color:#dfe2ef;border:1px solid rgba(255,255,255,.15);border-radius:4px";
          var btn=document.createElement("button");btn.type="button";btn.textContent="Approve Step-Up Execute";btn.style.cssText="margin-top:6px;min-height:44px;width:100%;background:#10b981;color:#0f131c;font-weight:700;border:none;border-radius:6px;cursor:pointer";
          btn.onclick=function(){api("/api/owner/copilot/execute",{appId:APP_ID,proposalId:g.proposal.id,approved:true,stepUpConfirmation:inp.value.trim()}).then(function(ex){lbl.textContent="Executed: "+JSON.stringify(ex);loadUsage();}).catch(function(e){lbl.textContent="Execute failed: "+e.message;});};
          box.appendChild(inp);box.appendChild(btn);outEl.appendChild(box);
        }
        loadUsage();
      }).catch(function(e){outEl.textContent="Ground failed: "+e.message;});
    };
  }).catch(function(){});
})();`;

export async function handleOwnerCopilotScript(
  request: Request,
  env: OwnerCopilotEnv,
  nowEpochSec: number,
  fetchFn?: GoogleOidcFetchLike,
): Promise<Response> {
  const owner = await extractVerifiedOwner(request, env, nowEpochSec, fetchFn);
  if (!owner) return notFoundCopilot();
  return new Response(OWNER_COPILOT_CLIENT_JS, {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export function injectOwnerCopilotTag(html: string, isOwner: boolean): string {
  if (!isOwner) return html;
  const tag = '<script defer src="/assets/owner-copilot.js"></script>';
  return html.includes("</body>") ? html.replace("</body>", `${tag}\n</body>`) : `${html}\n${tag}`;
}
