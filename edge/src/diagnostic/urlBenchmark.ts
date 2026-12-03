import { evaluateDpdpObligations } from "../../../src/domain/dpdpObligations.js";
import { ADVISORY_DISCLAIMER, RULEPACK_VERSION } from "../../../src/domain/types.js";
import { STATUTE_SKU_CATALOG } from "../billing/skuCatalog.js";
import { type PayPalFetchLike } from "../billing/paypalWebhook.js";
import { analyzePublicPolicy, extractPolicyText, isLikelyBotWallOrEmpty } from "./policyAnalyzer.js";

const MAX_BODY_BYTES = 2048;
const MAX_URL_CHARS = 512;
const MAX_HTML_BYTES = 524_288;
const MAX_REDIRECTS = 2;
const FETCH_TIMEOUT_MS = 6000;
const MAX_REQ_PER_WINDOW = 5;
const WINDOW_MS = 60_000;
const MAX_BUCKETS = 2048;
const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".run.app", ".workers.dev", ".srigenmedia.com"];

const ipBuckets = new Map<string, number[]>();

export function resetBenchmarkRateLimitForTest(): void {
  ipBuckets.clear();
}

function checkRateLimit(request: Request, nowMs: number): boolean {
  const ip = request.headers.get("cf-connecting-ip")?.trim() || "anonymous";
  const active = (ipBuckets.get(ip) ?? []).filter((ts) => nowMs - ts < WINDOW_MS);
  if (active.length >= MAX_REQ_PER_WINDOW) {
    ipBuckets.set(ip, active);
    return false;
  }
  if (!ipBuckets.has(ip) && ipBuckets.size >= MAX_BUCKETS) {
    const oldest = ipBuckets.keys().next().value;
    if (oldest !== undefined) ipBuckets.delete(oldest);
  }
  active.push(nowMs);
  ipBuckets.set(ip, active);
  return true;
}

function jsonErr(status: number, error_code: string, message: string, fault_code?: string, retryAfter?: string): Response {
  const headers: Record<string, string> = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (retryAfter) headers["retry-after"] = retryAfter;
  return new Response(JSON.stringify({ ok: false, error_code, ...(fault_code ? { fault_code } : {}), message, zero_pii_verified: true }), { status, headers });
}

export function validatePublicHttpsUrl(rawUrl: string): { readonly ok: true; readonly url: URL } | { readonly ok: false; readonly reason: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_CHARS) return { ok: false, reason: "policy_url must be a non-empty HTTPS URL <= 512 chars." };
  let parsed: URL;
  try { parsed = new URL(trimmed); } catch { return { ok: false, reason: "policy_url is not a valid URL." }; }
  if (parsed.protocol !== "https:") return { ok: false, reason: "Only HTTPS public URLs are allowed." };
  if (parsed.username || parsed.password) return { ok: false, reason: "URL credentials are forbidden." };
  if (parsed.port && parsed.port !== "443") return { ok: false, reason: "Custom ports are forbidden." };

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (!host || host === "localhost" || host === "srigenmedia.com" || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    return { ok: false, reason: "Internal or reserved target host blocked." };
  }
  if (host.includes(":") || /^\d+(?:\.\d+){0,3}$/.test(host) || /^0x[0-9a-f.]+$/i.test(host)) {
    return { ok: false, reason: "Direct IP literals are blocked by SSRF policy." };
  }
  const labels = host.split(".");
  if (labels.length < 2 || labels.some((l) => !/^[a-z0-9-]+$/.test(l)) || !/^[a-z]{2,}$/.test(labels[labels.length - 1] ?? "")) {
    return { ok: false, reason: "Invalid public DNS hostname." };
  }
  return { ok: true, url: parsed };
}

async function readCappedText(res: Response): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, MAX_HTML_BYTES);
  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let total = 0;
  let out = "";
  try {
    while (total < MAX_HTML_BYTES) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const room = MAX_HTML_BYTES - total;
      const slice = value.byteLength > room ? value.subarray(0, room) : value;
      total += slice.byteLength;
      out += decoder.decode(slice, { stream: true });
      if (value.byteLength > room) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return out + decoder.decode();
}

export async function handleDiagnosticBenchmark(
  request: Request,
  nowIsoUtc: string = new Date().toISOString(),
  fetchFn: PayPalFetchLike = (input, init) => fetch(input, init),
): Promise<Response> {
  const parsedNow = Date.parse(nowIsoUtc);
  if (!checkRateLimit(request, Number.isFinite(parsedNow) ? parsedNow : Date.now())) {
    return jsonErr(429, "RATE_LIMITED", "Live benchmark limit reached (5 requests/min). Book a 15-min audit call or subscribe.", undefined, "60");
  }

  const clHeader = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(clHeader) && clHeader > MAX_BODY_BYTES) return jsonErr(413, "PAYLOAD_TOO_LARGE", "Request exceeds 2 KB limit.");
  const rawBody = await request.text();
  if (new globalThis.TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) return jsonErr(413, "PAYLOAD_TOO_LARGE", "Request exceeds 2 KB limit.");

  let parsedBody: unknown;
  try { parsedBody = JSON.parse(rawBody); } catch { return jsonErr(400, "PARSE_ERROR", "Invalid JSON body."); }
  if (typeof parsedBody !== "object" || parsedBody === null || Array.isArray(parsedBody)) {
    return jsonErr(400, "INVALID_ARGUMENTS", "Body must be a JSON object with policy_url.", "ARG-01");
  }
  const obj = parsedBody as Record<string, unknown>;
  const extraKey = Object.keys(obj).find((k) => k !== "policy_url");
  if (extraKey) return jsonErr(400, "INVALID_ARGUMENTS", `Unexpected extra property '${extraKey}' rejected.`, "ARG-03");
  if (typeof obj["policy_url"] !== "string") return jsonErr(400, "INVALID_ARGUMENTS", "Missing string field 'policy_url'.", "ARG-01");

  const urlChk = validatePublicHttpsUrl(obj["policy_url"]);
  if (!urlChk.ok) return jsonErr(400, "INVALID_POLICY_URL", urlChk.reason, "SSRF-01");

  let currentUrl = urlChk.url;
  let finalRes: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let res: Response;
    try {
      res = await fetchFn(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; BharatStatuteBenchmark/1.0)",
          accept: "text/html, text/plain;q=0.9",
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch {
      return jsonErr(422, "UPSTREAM_UNFETCHABLE", "Target URL timed out or refused connection.");
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc || hop === MAX_REDIRECTS) return jsonErr(422, "UPSTREAM_UNFETCHABLE", "Target URL exceeded safe redirect hops.");
      let resolvedLoc: string;
      try { resolvedLoc = new URL(loc, currentUrl.toString()).toString(); } catch { return jsonErr(422, "UPSTREAM_REDIRECT_BLOCKED", "Malformed redirect target."); }
      const nextChk = validatePublicHttpsUrl(resolvedLoc);
      if (!nextChk.ok) return jsonErr(422, "UPSTREAM_REDIRECT_BLOCKED", nextChk.reason, "SSRF-02");
      currentUrl = nextChk.url;
      continue;
    }
    finalRes = res;
    break;
  }

  if (!finalRes || !finalRes.ok) {
    const st = finalRes?.status ?? 0;
    return jsonErr(422, st === 403 || st === 429 ? "JS_RENDERED_OR_BOT_BLOCKED" : "UPSTREAM_UNFETCHABLE", `Target URL returned HTTP ${st || "error"}. Use the Manual Posture Simulator below or book a live call.`);
  }
  const ctype = (finalRes.headers.get("content-type") ?? "").toLowerCase();
  if (ctype && !ctype.includes("text/html") && !ctype.includes("text/plain") && !ctype.includes("application/xhtml")) {
    return jsonErr(422, "UNSUPPORTED_CONTENT_TYPE", "Target URL must return HTML or plain text.");
  }

  const html = await readCappedText(finalRes);
  const text = extractPolicyText(html);
  if (isLikelyBotWallOrEmpty(text)) {
    return jsonErr(422, "JS_RENDERED_OR_BOT_BLOCKED", "Target page requires JavaScript rendering or blocks automated fetches. Use the Manual Posture Simulator below or book a 15-min live audit call.");
  }

  const analysis = analyzePublicPolicy(text, Boolean(finalRes.headers.get("strict-transport-security")));
  const dpdp = evaluateDpdpObligations({
    entity_role: "data_fiduciary", processing_scope: "india_domestic", as_of_iso_utc: nowIsoUtc,
    processes_children_data: false, processes_person_with_disability: false, data_volume_tier: "midmarket",
  });
  const sku = analysis.risk_tier === "CRITICAL" || analysis.risk_tier === "HIGH" ? STATUTE_SKU_CATALOG.pilot_30d : STATUTE_SKU_CATALOG.fiduciary_core;

  return new Response(
    JSON.stringify({
      preview_locked: true,
      audit_proof_locked: true,
      zero_pii_verified: true,
      target_host: currentUrl.hostname.toLowerCase(),
      target_path: currentUrl.pathname || "/",
      fetched_utc: nowIsoUtc,
      days_until_may_2027_enforcement: dpdp.result.days_until_full_enforcement,
      ...analysis,
      locked_paid_features: ["full_gazette_citations", "clause_level_remediation_diffs", "export_edf_gst_codes", "sha256_audit_receipt", "mcp_oauth_api"],
      recommended_cta: { tier_id: sku.tier_id, display_name: sku.display_name, inr_total_minor: sku.inr.total_minor, usd_total_minor: sku.usd.total_minor, checkout_url: "/", pilot_email: "srikant@srigenmedia.com" },
      rulepack_version: RULEPACK_VERSION,
      advisory_disclaimer: ADVISORY_DISCLAIMER,
    }),
    { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } },
  );
}
