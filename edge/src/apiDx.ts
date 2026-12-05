export const SRIGEN_API_VERSION = "2026-12-01";

const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

export type ProblemOpts = {
  readonly status: number;
  readonly error: string;
  readonly title: string;
  readonly detail: string;
  readonly instance: string;
  readonly requestId: string;
  readonly origin: string;
  readonly typeSlug?: string;
  readonly headers?: Record<string, string>;
  readonly extra?: Record<string, unknown>;
};

export function resolveRequestId(req: Request): string {
  const incoming = req.headers.get("x-request-id")?.trim() ?? "";
  return SAFE_REQUEST_ID_RE.test(incoming) ? incoming : `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function wrapWithDxHeaders(res: Response, requestId: string, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers(res.headers);
  headers.set("x-request-id", requestId);
  headers.set("x-api-version", SRIGEN_API_VERSION);
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v);
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export function buildProblemResponse(opts: ProblemOpts): Response {
  const slug = opts.typeSlug ?? opts.error.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const body = {
    type: `${opts.origin}/docs#errors-${slug}`,
    title: opts.title,
    status: opts.status,
    detail: opts.detail,
    instance: opts.instance,
    request_id: opts.requestId,
    docs_url: `${opts.origin}/docs`,
    error: opts.error,
    ...(opts.extra ?? {}),
  };
  const headers = new Headers({
    "content-type": "application/problem+json; charset=utf-8",
    "x-request-id": opts.requestId,
    "x-api-version": SRIGEN_API_VERSION,
  });
  if (opts.headers) {
    for (const [k, v] of Object.entries(opts.headers)) headers.set(k, v);
  }
  return new Response(JSON.stringify(body), { status: opts.status, headers });
}

export function mcpMethodNotAllowed(req: Request, origin: string): Response {
  return buildProblemResponse({
    status: 405,
    error: "METHOD_NOT_ALLOWED",
    title: "Method Not Allowed",
    detail: "The /mcp Streamable HTTP endpoint accepts POST JSON-RPC 2.0 requests only.",
    instance: new URL(req.url).pathname,
    requestId: resolveRequestId(req),
    origin,
    typeSlug: "method-not-allowed",
    headers: { allow: "POST" },
  });
}

export function renderApiDocsHtml(origin: string): string {
  const safeOrigin = origin.replace(/[<>"'&]/g, "");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BharatStatute API Explorer | SriGenMedia</title>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;background:#FAF6EE;color:#1F1F1F;font-family:system-ui,-apple-system,sans-serif;line-height:1.5}
.wrap{max-width:1040px;margin:0 auto;padding:20px 16px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid #E0E2E0}
.top a{color:#0B57D0;text-decoration:none;font-weight:600;font-size:14px}
.card,.ep{background:#FFF;border:1px solid #E0E2E0;border-radius:12px;padding:16px;margin-top:12px}
.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between}
.m{display:inline-block;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:700;background:#E8F0FE;color:#0B57D0}
.p{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:14px;font-weight:700}
.btn{background:#FAF6EE;color:#0B57D0;border:1px solid #E0E2E0;border-radius:8px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer}
.btn:hover{background:#E8F0FE}
pre{background:#FAF6EE;border:1px solid #E0E2E0;border-radius:8px;padding:10px;overflow-x:auto;font-size:12px;margin:8px 0 0}
.meta{font-size:13px;color:#444746;margin-top:6px}
</style></head><body><main class="wrap">
<header class="top"><strong>BharatStatute API Explorer (v${SRIGEN_API_VERSION})</strong>
<nav style="display:flex;gap:14px;flex-wrap:wrap"><a href="/">Home</a><a href="/diagnostic">Diagnostic</a><a href="/openapi.json">OpenAPI 3.1 JSON</a></nav></header>
<section class="card"><h1 style="margin:0 0 6px;font-size:22px">Deterministic Indian Statutory REST &amp; MCP API</h1>
<p class="meta" id="spec-meta">Loading OpenAPI 3.1.0 specification from <code>${safeOrigin}/openapi.json</code>...</p></section>
<section id="endpoints"></section></main>
<script>
(function(){
  var origin = ${JSON.stringify(safeOrigin)};
  function copyText(txt, btn){
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).catch(function(){ fallbackCopy(txt); }); }
    else { fallbackCopy(txt); }
    var old = btn.textContent; btn.textContent = "Copied"; setTimeout(function(){ btn.textContent = old; }, 1200);
  }
  function fallbackCopy(txt){
    var ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch(e){} document.body.removeChild(ta);
  }
  function snippet(lang, method, path, hasAuth, sample){
    var url = origin + path.replace("{keyId}", "key_123"), body = sample ? JSON.stringify(sample) : "{}";
    if (lang === "curl") return "curl -X " + method + " '" + url + "'" + (hasAuth ? " -H 'Authorization: Bearer <TOKEN_OR_SK_KEY>'" : "") + (method === "POST" ? " -H 'Content-Type: application/json' -d '" + body + "'" : "");
    if (lang === "node") return "await fetch('" + url + "', { method: '" + method + "', headers: {" + (hasAuth ? "'Authorization':'Bearer <TOKEN_OR_SK_KEY>'," : "") + (method === "POST" ? "'Content-Type':'application/json'" : "") + "}" + (method === "POST" ? ", body: JSON.stringify(" + body + ")" : "") + " });";
    return "import requests\\nrequests.request('" + method + "', '" + url + "'" + (hasAuth ? ", headers={'Authorization': 'Bearer <TOKEN_OR_SK_KEY>'}" : "") + (method === "POST" ? ", json=" + body : "") + ")";
  }
  fetch("/openapi.json").then(function(r){ return r.json(); }).then(function(spec){
    document.getElementById("spec-meta").textContent = (spec.info && spec.info.title ? spec.info.title : "API") + " · OpenAPI " + spec.openapi + " · Version " + (spec.info && spec.info.version ? spec.info.version : "");
    var root = document.getElementById("endpoints");
    Object.keys(spec.paths || {}).forEach(function(p){
      var item = spec.paths[p];
      Object.keys(item).forEach(function(m){
        var op = item[m], M = m.toUpperCase(), auth = !!(op.security && op.security.length);
        var schema = op.requestBody && op.requestBody.content && op.requestBody.content["application/json"] && op.requestBody.content["application/json"].schema;
        var props = schema && schema.properties ? Object.keys(schema.properties) : [];
        var params = (op.parameters || []).map(function(pr){ return pr.name + " (" + pr["in"] + ")"; });
        var card = document.createElement("article"); card.className = "ep";
        card.innerHTML = "<div class='row'><div><span class='m'>" + M + "</span> <span class='p'>" + p + "</span></div><div style='display:flex;gap:6px;flex-wrap:wrap'><button class='btn' data-l='curl'>Copy cURL</button><button class='btn' data-l='node'>Copy Node</button><button class='btn' data-l='python'>Copy Python</button></div></div>" +
          "<p class='meta'>" + (op.summary || "") + (auth ? " · Auth: Bearer JWT or sk_statute_live_*" : " · Public") + "</p>" +
          (params.length ? "<p class='meta'>Params: <code>" + params.join(", ") + "</code></p>" : "") +
          (props.length ? "<p class='meta'>Schema fields: <code>" + props.join(", ") + "</code></p>" : "") + "<pre></pre>";
        var pre = card.querySelector("pre");
        pre.textContent = snippet("curl", M, p, auth, schema && schema.example);
        card.querySelectorAll("button").forEach(function(b){
          b.addEventListener("click", function(){ var s = snippet(b.getAttribute("data-l"), M, p, auth, schema && schema.example); pre.textContent = s; copyText(s, b); });
        });
        root.appendChild(card);
      });
    });
  });
})();
</script></body></html>`;
}
