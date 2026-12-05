import { canonicalJson } from "../../../src/domain/types.js";
import { buildProblemResponse } from "../apiDx.js";
import { type ApiKeyAuthEnv, primaryD1, verifyApiKeyOrSessionBearer } from "../apiKeysRoutes.js";
import { type TokenVerifier } from "../auth/oauthGuard.js";
import { constantTimeEqual, createLedgerStore, sha256HexWeb } from "../billing/ledgerStore.js";
import { CONSENT_EMBED_PLANS, type ConsentEmbedPlanId } from "../billing/skuCatalog.js";
import { type PqcRateLimiter } from "../diagnostic/pqcProxy.js";
import { CONSENT_LANGUAGES, getConsentStrings, isConsentLangCode } from "./consentLanguages.js";
import {
  EMAIL_RE, type PurposeItem, RCPT_ID_RE, type ReceiptRow, SITE_ID_RE, type SiteRow,
  csvCell, normalizeLangs, normalizeOrigins, normalizePurposes, safeText,
} from "./consentValidation.js";

export type ConsentEnv = ApiKeyAuthEnv & { readonly CONSENT_LIMITER?: PqcRateLimiter };

const jsonRes = (body: unknown, status: number, extra?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...(extra ?? {}) } });
const corsHeaders = (matchedOrigin: string, extra?: Record<string, string>) => ({ "access-control-allow-origin": matchedOrigin, vary: "Origin", ...(extra ?? {}) });

async function parseBodyObj(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await req.json();
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch { return null; }
}

function originAllowed(req: Request, site: SiteRow): string | null {
  const reqOrigin = req.headers.get("origin")?.trim();
  return reqOrigin && (JSON.parse(site.allowed_origins_json) as string[]).includes(reqOrigin) ? reqOrigin : null;
}

async function resolveTenantEmbedPlan(db: ReturnType<typeof primaryD1>, tenantId: string): Promise<ConsentEmbedPlanId> {
  const ent = await createLedgerStore(db).getEntitlement(tenantId);
  if (!ent || ent.status !== "active") return "embed_free";
  if (ent.tier_id in CONSENT_EMBED_PLANS) return ent.tier_id as ConsentEmbedPlanId;
  return ent.tier_id === "enterprise_gcc" ? "embed_scale" : ent.tier_id === "fiduciary_core" || ent.tier_id === "pilot_30d" ? "embed_growth" : "embed_starter";
}

export async function handleConsentRoute(req: Request, env: ConsentEnv, nowIso: string, verifier: TokenVerifier, requestId: string): Promise<Response | null> {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  if (!path.startsWith("/api/v1/consent/")) return null;
  const origin = new URL(env.CANONICAL_RESOURCE_URI ?? "https://statute.srigenmedia.com/mcp").origin;
  const db = primaryD1(env.STATUTE_DB);
  const problem = (status: number, error: string, title: string, detail: string, headers?: Record<string, string>) =>
    buildProblemResponse({ status, error, title, detail, instance: path, requestId, origin, headers });

  if (method === "OPTIONS" && (path === "/api/v1/consent/config" || path === "/api/v1/consent/receipt" || path === "/api/v1/consent/withdraw")) {
    const reqOrigin = req.headers.get("origin")?.trim() ?? "";
    if (!reqOrigin.startsWith("https://")) return problem(403, "ORIGIN_NOT_ALLOWED", "Forbidden", "Valid HTTPS Origin required.");
    return new Response(null, { status: 204, headers: { ...corsHeaders(reqOrigin), "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" } });
  }

  if (path === "/api/v1/consent/config" && method === "GET") {
    const siteId = (url.searchParams.get("site") ?? "").trim();
    if (!SITE_ID_RE.test(siteId)) return problem(400, "INVALID_SITE_ID", "Bad Request", "Invalid site identifier.");
    const site = await db.prepare("SELECT * FROM consent_sites WHERE site_id = ?1").bind(siteId).first<SiteRow>();
    if (!site) return problem(404, "SITE_NOT_FOUND", "Not Found", "Consent site not found.");
    const reqOrigin = req.headers.get("origin")?.trim();
    const matched = reqOrigin ? originAllowed(req, site) : null;
    if (reqOrigin && !matched) return problem(403, "ORIGIN_NOT_ALLOWED", "Forbidden", "Origin is not allowlisted for this site.");
    const enabled = JSON.parse(site.enabled_langs_json) as string[];
    const { code, strings } = getConsentStrings(url.searchParams.get("lang") ?? site.default_lang);
    const languageNames = Object.fromEntries(enabled.filter(isConsentLangCode).map((c) => [c, CONSENT_LANGUAGES[c].name]));
    return jsonRes({
      site_id: site.site_id, site_name: site.site_name, notice_version: site.notice_version, grievance_email: site.grievance_email,
      dpo_url: site.dpo_url, default_lang: site.default_lang, enabled_langs: enabled, show_badge: site.show_badge === 1,
      purposes: JSON.parse(site.purposes_json), lang: code, strings, language_names: languageNames,
    }, 200, { "cache-control": "public, max-age=300", ...(matched ? corsHeaders(matched) : {}) });
  }

  if ((path === "/api/v1/consent/receipt" || path === "/api/v1/consent/withdraw") && method === "POST") {
    const body = await parseBodyObj(req);
    if (!body) return problem(400, "INVALID_JSON", "Bad Request", "Body must be JSON object.");
    const siteId = typeof body.site_id === "string" ? body.site_id.trim() : "";
    const clientToken = typeof body.client_token === "string" ? body.client_token.trim() : "";
    if (!SITE_ID_RE.test(siteId) || clientToken.length < 16 || clientToken.length > 128 || !safeText(clientToken)) {
      return problem(400, "INVALID_ARGUMENTS", "Bad Request", "Valid site_id and non-PII client_token required.");
    }
    const ip = req.headers.get("cf-connecting-ip")?.trim() || "anon";
    if (env.CONSENT_LIMITER && !(await env.CONSENT_LIMITER.limit({ key: `consent:${siteId}:${ip}` })).success) {
      return problem(429, "RATE_LIMIT_EXCEEDED", "Too Many Requests", "Consent rate limit exceeded.", { "retry-after": "60" });
    }
    const site = await db.prepare("SELECT * FROM consent_sites WHERE site_id = ?1").bind(siteId).first<SiteRow>();
    if (!site) return problem(404, "SITE_NOT_FOUND", "Not Found", "Consent site not found.");
    const matchedOrigin = originAllowed(req, site);
    if (!matchedOrigin) return problem(403, "ORIGIN_NOT_ALLOWED", "Forbidden", "Origin is not allowlisted for this site.");

    const isWithdraw = path.endsWith("/withdraw");
    const lang = getConsentStrings(typeof body.language === "string" ? body.language : site.default_lang).code;
    let accepted: string[] = [];
    if (!isWithdraw) {
      const configured = JSON.parse(site.purposes_json) as PurposeItem[];
      const validIds = new Set(configured.map((p) => p.id));
      const reqIds = configured.filter((p) => p.required).map((p) => p.id);
      const rawP = Array.isArray(body.purposes) ? body.purposes.filter((x): x is string => typeof x === "string" && validIds.has(x)) : [];
      accepted = Array.from(new Set([...reqIds, ...rawP])).sort();
      const monthUtc = nowIso.slice(0, 7);
      const graceCap = site.tier_id === "embed_free" ? site.monthly_receipt_limit : Math.floor(site.monthly_receipt_limit * 1.1);
      await db.prepare("INSERT OR IGNORE INTO consent_monthly_usage (site_id, month_utc, receipt_count, updated_at) VALUES (?1, ?2, 0, ?3)").bind(siteId, monthUtc, nowIso).run();
      const inc = await db.prepare("UPDATE consent_monthly_usage SET receipt_count = receipt_count + 1, updated_at = ?1 WHERE site_id = ?2 AND month_utc = ?3 AND receipt_count < ?4").bind(nowIso, siteId, monthUtc, graceCap).run();
      if ((inc.meta?.changes ?? 0) === 0) return jsonRes({ ok: true, quota_exceeded: true, upgrade_url: `${origin}/consent-embed#pricing`, month_utc: monthUtc }, 200, corsHeaders(matchedOrigin));
    }

    const tokenSha256 = await sha256HexWeb(`${siteId}:${clientToken}`);
    const receiptId = `rcpt_dpdp_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    const action = isWithdraw ? "withdraw" : "grant";
    const receiptSha256 = await sha256HexWeb(canonicalJson({ receipt_id: receiptId, site_id: siteId, token_sha256: tokenSha256, action, notice_version: site.notice_version, language: lang, purposes: accepted, created_at: nowIso }));
    await db.prepare("INSERT INTO consent_receipts (receipt_id, site_id, token_sha256, action, notice_version, language, purposes_json, receipt_sha256, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)")
      .bind(receiptId, siteId, tokenSha256, action, site.notice_version, lang, JSON.stringify(accepted), receiptSha256, nowIso).run();
    return jsonRes({ ok: true, quota_exceeded: false, receipt_id: receiptId, site_id: siteId, action, notice_version: site.notice_version, language: lang, purposes: accepted, receipt_sha256: receiptSha256, verify_url: `${origin}/api/v1/consent/verify/${receiptId}`, created_at: nowIso }, 201, corsHeaders(matchedOrigin));
  }

  const verifyMatch = /^\/api\/v1\/consent\/verify\/([^/]+)$/.exec(path);
  if (verifyMatch?.[1] && method === "GET") {
    const receiptId = decodeURIComponent(verifyMatch[1]);
    if (!RCPT_ID_RE.test(receiptId)) return problem(400, "INVALID_RECEIPT_ID", "Bad Request", "Malformed receipt_id.");
    const row = await db.prepare("SELECT * FROM consent_receipts WHERE receipt_id = ?1").bind(receiptId).first<ReceiptRow>();
    if (!row) return problem(404, "RECEIPT_NOT_FOUND", "Not Found", "Consent receipt not found.");
    const site = await db.prepare("SELECT site_name FROM consent_sites WHERE site_id = ?1").bind(row.site_id).first<Pick<SiteRow, "site_name">>();
    const purposes = JSON.parse(row.purposes_json) as string[];
    const expected = await sha256HexWeb(canonicalJson({ receipt_id: row.receipt_id, site_id: row.site_id, token_sha256: row.token_sha256, action: row.action, notice_version: row.notice_version, language: row.language, purposes, created_at: row.created_at }));
    return jsonRes({ valid: constantTimeEqual(expected, row.receipt_sha256), receipt_id: row.receipt_id, site_id: row.site_id, site_name: site?.site_name ?? "", notice_version: row.notice_version, action: row.action, language: row.language, purposes, receipt_sha256: row.receipt_sha256, created_at: row.created_at }, 200);
  }

  const authRes = await verifyApiKeyOrSessionBearer(req, env, { verifier, nowEpochSec: Math.floor(Date.parse(nowIso) / 1000), requestId });
  if (!authRes.ok) return authRes.response;

  if (path === "/api/v1/consent/sites" && method === "POST") {
    const body = await parseBodyObj(req);
    if (!body) return problem(400, "INVALID_JSON", "Bad Request", "Body must be JSON object.");
    const origins = normalizeOrigins(body.allowed_origins);
    const purposes = normalizePurposes(body.purposes);
    const grievanceEmail = typeof body.grievance_email === "string" ? body.grievance_email.trim() : "";
    if (!safeText(body.site_name) || !origins || !purposes || !EMAIL_RE.test(grievanceEmail) || grievanceEmail.length > 120) {
      return problem(400, "INVALID_ARGUMENTS", "Bad Request", "Valid site_name, HTTPS allowed_origins, grievance_email, and purposes are required.");
    }
    const plan = CONSENT_EMBED_PLANS[await resolveTenantEmbedPlan(db, authRes.auth.tenant_id)];
    const showBadge = plan.allow_hide_badge && body.show_badge === false ? 0 : 1;
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const siteId = `pk_dpdp_live_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
    const defLang = getConsentStrings(typeof body.default_lang === "string" ? body.default_lang : "en").code;
    const enabledLangs = normalizeLangs(body.enabled_langs);
    const dpoUrl = typeof body.dpo_url === "string" && body.dpo_url.startsWith("https://") ? body.dpo_url.trim().slice(0, 200) : "";
    const noticeVer = typeof body.notice_version === "string" && /^[A-Za-z0-9._-]{1,24}$/.test(body.notice_version) ? body.notice_version : "v1";
    await db.prepare("INSERT INTO consent_sites (site_id, tenant_id, site_name, allowed_origins_json, grievance_email, dpo_url, notice_version, purposes_json, default_lang, enabled_langs_json, tier_id, monthly_receipt_limit, show_badge, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)")
      .bind(siteId, authRes.auth.tenant_id, (body.site_name as string).trim().slice(0, 80), JSON.stringify(origins), grievanceEmail, dpoUrl, noticeVer, JSON.stringify(purposes), defLang, JSON.stringify(enabledLangs), plan.tier_id, plan.monthly_receipt_limit, showBadge, nowIso, nowIso).run();
    return jsonRes({ site_id: siteId, site_name: (body.site_name as string).trim(), allowed_origins: origins, grievance_email: grievanceEmail, notice_version: noticeVer, tier_id: plan.tier_id, monthly_receipt_limit: plan.monthly_receipt_limit, show_badge: showBadge === 1, embed_snippet: `<script src="${origin}/consent.js" data-site="${siteId}" async></script>` }, 201);
  }

  if (path === "/api/v1/consent/sites" && method === "GET") {
    const monthUtc = nowIso.slice(0, 7);
    const { results } = await db.prepare("SELECT s.*, COALESCE(u.receipt_count, 0) AS current_month_receipts FROM consent_sites s LEFT JOIN consent_monthly_usage u ON u.site_id = s.site_id AND u.month_utc = ?2 WHERE s.tenant_id = ?1 ORDER BY s.created_at DESC").bind(authRes.auth.tenant_id, monthUtc).all<SiteRow>();
    return jsonRes({ month_utc: monthUtc, data: results.map((s) => ({ site_id: s.site_id, site_name: s.site_name, allowed_origins: JSON.parse(s.allowed_origins_json), grievance_email: s.grievance_email, notice_version: s.notice_version, tier_id: s.tier_id, monthly_receipt_limit: s.monthly_receipt_limit, current_month_receipts: s.current_month_receipts ?? 0, show_badge: s.show_badge === 1, created_at: s.created_at })) }, 200);
  }

  const siteMatch = /^\/api\/v1\/consent\/sites\/([^/]+)(\/receipts)?$/.exec(path);
  if (siteMatch?.[1]) {
    const siteId = decodeURIComponent(siteMatch[1]);
    if (!SITE_ID_RE.test(siteId)) return problem(400, "INVALID_SITE_ID", "Bad Request", "Malformed site_id.");
    const site = await db.prepare("SELECT * FROM consent_sites WHERE site_id = ?1").bind(siteId).first<SiteRow>();
    if (!site) return problem(404, "SITE_NOT_FOUND", "Not Found", "Consent site not found.");
    if (site.tenant_id !== authRes.auth.tenant_id) return problem(403, "FORBIDDEN", "Forbidden", "Cross-tenant consent site access denied.");

    if (siteMatch[2] === "/receipts" && method === "GET") {
      const { results } = await db.prepare("SELECT receipt_id, site_id, token_sha256, action, notice_version, language, purposes_json, receipt_sha256, created_at FROM consent_receipts WHERE site_id = ?1 ORDER BY created_at DESC, receipt_id DESC LIMIT 100").bind(siteId).all<ReceiptRow>();
      if (url.searchParams.get("format") === "csv") {
        const lines = ["receipt_id,site_id,token_sha256,action,notice_version,language,purposes,receipt_sha256,created_at", ...results.map((r) => [r.receipt_id, r.site_id, r.token_sha256, r.action, r.notice_version, r.language, r.purposes_json, r.receipt_sha256, r.created_at].map(csvCell).join(","))];
        return new Response(lines.join("\n"), { status: 200, headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store" } });
      }
      return jsonRes({ data: results.map((r) => ({ ...r, purposes: JSON.parse(r.purposes_json) })) }, 200);
    }

    if (!siteMatch[2] && method === "PATCH") {
      const body = await parseBodyObj(req);
      if (!body) return problem(400, "INVALID_JSON", "Bad Request", "Body must be JSON object.");
      const nextName = safeText(body.site_name) ? (body.site_name as string).trim().slice(0, 80) : site.site_name;
      const nextOrigins = body.allowed_origins !== undefined ? normalizeOrigins(body.allowed_origins) : (JSON.parse(site.allowed_origins_json) as string[]);
      const nextPurposes = body.purposes !== undefined ? normalizePurposes(body.purposes) : (JSON.parse(site.purposes_json) as PurposeItem[]);
      if (!nextOrigins || !nextPurposes) return problem(400, "INVALID_ARGUMENTS", "Bad Request", "Invalid allowed_origins or purposes.");
      const nextEmail = typeof body.grievance_email === "string" && EMAIL_RE.test(body.grievance_email.trim()) ? body.grievance_email.trim() : site.grievance_email;
      const nextVer = typeof body.notice_version === "string" && /^[A-Za-z0-9._-]{1,24}$/.test(body.notice_version) ? body.notice_version : site.notice_version;
      await db.prepare("UPDATE consent_sites SET site_name = ?1, allowed_origins_json = ?2, grievance_email = ?3, notice_version = ?4, purposes_json = ?5, updated_at = ?6 WHERE site_id = ?7 AND tenant_id = ?8")
        .bind(nextName, JSON.stringify(nextOrigins), nextEmail, nextVer, JSON.stringify(nextPurposes), nowIso, siteId, authRes.auth.tenant_id).run();
      return jsonRes({ ok: true, site_id: siteId, site_name: nextName, allowed_origins: nextOrigins, grievance_email: nextEmail, notice_version: nextVer, purposes: nextPurposes }, 200);
    }
  }

  return problem(405, "METHOD_NOT_ALLOWED", "Method Not Allowed", `Unsupported method ${method} for ${path}.`);
}
