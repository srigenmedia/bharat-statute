const BASE = (process.env.LIVE_URL || "https://statute.srigenmedia.com").replace(/\/+$/, "");
const JSON_HDR = { "content-type": "application/json" };

const DIAG_PAYLOAD = {
  entity_role: "data_fiduciary",
  processing_scope: "india_domestic",
  as_of_iso_utc: "2026-11-29T00:00:00Z",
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
    check: (d) => typeof d?.readiness_score_0_100 === "number",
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
    headers: JSON_HDR,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "statute_lookup", arguments: {} } }),
    expect: [401],
  },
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
  const pass = p.expect.includes(res.status) && (!p.check || Boolean(p.check(json)));
  if (!pass) ok = false;
  results.push({ name: p.name, status: res.status, pass });
}

console.log(JSON.stringify({ ok, repo: "bharat-statute", baseUrl: BASE, checks: results }));
process.exit(ok ? 0 : 1);
