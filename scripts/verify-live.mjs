const BASE = (process.env.LIVE_URL || "https://statute.srigenmedia.com").replace(/\/+$/, "");
const JSON_HDR = { "content-type": "application/json" };

const DIAG_PAYLOAD = {
  entity_role: "data_fiduciary",
  processing_scope: "india_domestic",
  processes_children_data: false,
  processes_person_with_disability: false,
  data_volume_tier: "startup",
  consent_notice_flags: {
    standalone_notice: true,
    withdrawal_parity: true,
    grievance_contact_present: true,
    dpbi_complaint_disclosed: true,
    languages_provided: ["en"],
    rule10_verifiable_parental_consent: true,
  },
  breach_readiness_flags: {
    has_6h_cert_in_playbook: true,
    has_72h_dpbi_rule7_playbook: false,
    has_365d_rule6_8_log_retention: true,
  },
  export_lut_check: {
    include_export: true,
    has_active_gst_lut_rfd11: false,
  },
};

const PROBES = [
  { name: "health", path: "/health", method: "GET", expect: [200], check: (d) => d?.ok === true },
  {
    name: "diagnostic_readiness",
    path: "/api/v1/diagnostic/readiness",
    method: "POST",
    headers: JSON_HDR,
    body: JSON.stringify(DIAG_PAYLOAD),
    expect: [200],
    check: (d) =>
      d?.preview_locked === true &&
      d?.audit_proof_locked === true &&
      d?.determination_sha256 === undefined &&
      typeof d?.readiness_score_0_100 === "number",
  },
  {
    name: "diagnostic_legacy_export_rejected",
    path: "/api/v1/diagnostic/readiness",
    method: "POST",
    headers: JSON_HDR,
    body: JSON.stringify({
      ...DIAG_PAYLOAD,
      export_invoice_scenario: {
        customer_country_iso2: "US",
        service_type: "saas_subscription",
        currency: "USD",
        amount_minor: 17900,
        has_active_gst_lut_rfd11: false,
        invoice_date_iso_utc: "2026-12-01",
      },
    }),
    expect: [400],
  },
  {
    name: "benchmark_ssrf_blocked",
    path: "/api/v1/diagnostic/benchmark",
    method: "POST",
    headers: JSON_HDR,
    body: JSON.stringify({ policy_url: "https://169.254.169.254/latest/meta-data/" }),
    expect: [400],
  },
  {
    name: "benchmark_live_policy",
    path: "/api/v1/diagnostic/benchmark",
    method: "POST",
    headers: JSON_HDR,
    body: JSON.stringify({ policy_url: "https://www.zoho.com/privacy.html" }),
    expect: [200],
    check: (d) =>
      d?.preview_locked === true &&
      d?.audit_proof_locked === true &&
      d?.determination_sha256 === undefined &&
      d?.cohort_benchmark?.sample_size === 19 &&
      Array.isArray(d?.controls) &&
      d.controls.length === 10,
  },
  {
    name: "raw_email_blocked",
    path: "/api/v1/auth/session",
    method: "POST",
    headers: JSON_HDR,
    body: JSON.stringify({ email: "spoof@example.com" }),
    expect: [403],
  },
  {
    name: "mcp_unauth_blocked",
    path: "/mcp",
    method: "POST",
    headers: { ...JSON_HDR, authorization: "Bearer invalid-token-probe" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "statute_compute_breach_deadlines", arguments: {} } }),
    expect: [401],
  },
  {
    name: "mcp_public_free_tier",
    path: "/mcp",
    method: "POST",
    headers: JSON_HDR,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "statute_compute_breach_deadlines",
        arguments: {
          incident_discovered_iso_utc: "2026-12-15T00:00:00Z",
          involves_personal_data: true,
          cert_in_reportable_category: true,
          affected_principals_in_india: true,
        },
      },
    }),
    expect: [200, 429],
    checkText: (text, res) => res.status === 429 || text.includes("2026.12.10"),
  },
  {
    name: "faq_live_and_clean",
    path: "/faq",
    method: "GET",
    expect: [200],
    checkText: (text, res) =>
      Boolean(res.headers.get("content-security-policy")) &&
      !text.toLowerCase().includes("vashishta") &&
      text.includes("CIAD-2026-0062") &&
      text.includes("S.O. 5458(E)"),
  },
  {
    name: "trust_live_and_clean",
    path: "/trust",
    method: "GET",
    expect: [200],
    checkText: (text, res) =>
      Boolean(res.headers.get("content-security-policy")) &&
      !text.toLowerCase().includes("vashishta") &&
      text.includes("APAC"),
  },
  {
    name: "terms_brand_leak_fixed",
    path: "/terms",
    method: "GET",
    expect: [200],
    checkText: (text) => !text.toLowerCase().includes("vashishta") && text.includes("statute.srigenmedia.com/#pricing"),
  },
  { name: "landing_referrer_policy", path: "/", method: "GET", expect: [200], checkText: (_t, res) => res.headers.get("referrer-policy") === "strict-origin-when-cross-origin" },
  { name: "oauth_prm_root", path: "/.well-known/oauth-protected-resource", method: "GET", expect: [200], check: (d) => d?.resource === "https://statute.srigenmedia.com/mcp" && Array.isArray(d?.authorization_servers) && d.authorization_servers.includes("https://statute.srigenmedia.com") },
  { name: "oauth_prm_scoped", path: "/.well-known/oauth-protected-resource/mcp", method: "GET", expect: [200], check: (d) => d?.resource === "https://statute.srigenmedia.com/mcp" && Array.isArray(d?.authorization_servers) && d.authorization_servers.includes("https://statute.srigenmedia.com") },
  { name: "oauth_as_metadata", path: "/.well-known/oauth-authorization-server", method: "GET", expect: [200], check: (d) => d?.issuer === "https://statute.srigenmedia.com" && Array.isArray(d?.code_challenge_methods_supported) && d.code_challenge_methods_supported.includes("S256") && !d?.registration_endpoint },
  { name: "mcp_forged_alg_none_401", path: "/mcp", method: "POST", headers: { ...JSON_HDR, authorization: "Bearer eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJpc3MiOiJodHRwczovL21jcHByb2JlLmludmFsaWQiLCJhdWQiOiJodHRwczovL25vdC10aGUtdGFyZ2V0LmludmFsaWQiLCJzdWIiOiJwcm9iZSJ9." }, body: JSON.stringify({ jsonrpc: "2.0", id: 13, method: "initialize", params: { protocolVersion: "2025-11-25" } }), expect: [401], checkText: (_t, res) => Boolean(res.headers.get("www-authenticate")) },
  { name: "mcp_query_token_401", path: "/mcp?access_token=x", method: "POST", headers: JSON_HDR, body: JSON.stringify({ jsonrpc: "2.0", id: 16, method: "ping", params: {} }), expect: [401], checkText: (_t, res) => Boolean(res.headers.get("www-authenticate")) },
  { name: "mcp_evil_origin_403", path: "/mcp", method: "POST", headers: { ...JSON_HDR, origin: "https://evil.example" }, body: JSON.stringify({ jsonrpc: "2.0", id: 14, method: "initialize", params: { protocolVersion: "2025-11-25" } }), expect: [403] },
  { name: "mcp_bad_proto_400", path: "/mcp", method: "POST", headers: { ...JSON_HDR, "mcp-protocol-version": "1999-01-01" }, body: JSON.stringify({ jsonrpc: "2.0", id: 15, method: "initialize", params: { protocolVersion: "2025-11-25" } }), expect: [400] },
  { name: "mcp_initialize", path: "/mcp", method: "POST", headers: JSON_HDR, body: JSON.stringify({ jsonrpc: "2.0", id: 10, method: "initialize", params: { protocolVersion: "2026-07-28" } }), expect: [200], check: (d) => d?.result?.protocolVersion === "2026-07-28" && d?.result?.serverInfo?.name === "bharat-statute" },
  { name: "mcp_notification_202", path: "/mcp", method: "POST", headers: JSON_HDR, body: JSON.stringify({ jsonrpc: "2.0", id: 11, method: "notifications/initialized", params: {} }), expect: [202] },
  { name: "mcp_tools_list", path: "/mcp", method: "POST", headers: JSON_HDR, body: JSON.stringify({ jsonrpc: "2.0", id: 12, method: "tools/list", params: {} }), expect: [200], check: (d) => Array.isArray(d?.result?.tools) && d.result.tools.length === 6 },
];

const results = [];
let ok = true;
for (const p of PROBES) {
  const res = await fetch(`${BASE}${p.path}`, {
    method: p.method,
    headers: p.headers,
    body: p.body,
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON body */ }
  const pass =
    p.expect.includes(res.status) &&
    (!p.check || Boolean(p.check(json))) &&
    (!p.checkText || Boolean(p.checkText(text, res)));
  if (!pass) ok = false;
  results.push({ name: p.name, status: res.status, pass });
}

console.log(JSON.stringify({ ok, repo: "bharat-statute", baseUrl: BASE, checks: results }));
process.exit(ok ? 0 : 1);
