import {
  type BreachChannelDeadline,
  type BreachDeadlinesInput,
  type BreachDeadlinesResult,
  type SectoralRegulator,
  type StatuteEnvelope,
  makeCitation,
  wrapEnvelope,
} from "./types.js";

const MS_PER_HOUR = 3_600_000;
const IST_OFFSET_MS = 5.5 * MS_PER_HOUR;
const DATE_DPDP_FULL = "2027-05-13";
const SECTORAL_REFS: Readonly<Record<SectoralRegulator, { readonly hours: number; readonly channel: string; readonly ref: string }>> = {
  RBI: { hours: 6, channel: "RBI CSITE / DAKSH Cyber Incident Portal", ref: "RBI Cyber Security Framework (2–6h incident reporting)" },
  SEBI: { hours: 6, channel: "SEBI CSCRF / Market Infrastructure Incident Desk", ref: "SEBI CSCRF 6-hour cyber incident reporting" },
  IRDAI: { hours: 6, channel: "IRDAI Information & Cyber Security Desk", ref: "IRDAI Cyber Security Guidelines (6h initial / 48h follow-up)" },
};

const pad2 = (n: number): string => String(n).padStart(2, "0");

function parseStrictUtcTimestampMs(isoUtc: string): number {
  const trimmed = isoUtc.trim();
  if (!/(?:Z|[+-]\d{2}:\d{2})$/.test(trimmed)) throw new Error(`Timestamp must include explicit UTC 'Z' or offset: ${isoUtc}`);
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) throw new Error(`Invalid ISO timestamp: ${isoUtc}`);
  return ms;
}

function formatUtcIso(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}Z`;
}

function formatIstIso(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}+05:30`;
}

function buildTimedDeadline(
  authority: BreachChannelDeadline["authority"],
  applicable: boolean,
  enforcement_status: BreachChannelDeadline["enforcement_status"],
  reporting_channel: string,
  discoveredMs: number,
  windowHours: number,
  urgency_code: string,
  statutory_ref: string,
): BreachChannelDeadline {
  if (!applicable) {
    return { authority, applicable: false, enforcement_status, reporting_channel, urgency_code: "NOT_APPLICABLE", window_hours: null, deadline_utc: null, deadline_ist: null, statutory_ref };
  }
  const deadlineMs = discoveredMs + windowHours * MS_PER_HOUR;
  return { authority, applicable: true, enforcement_status, reporting_channel, urgency_code, window_hours: windowHours, deadline_utc: formatUtcIso(deadlineMs), deadline_ist: formatIstIso(deadlineMs), statutory_ref };
}

export function computeBreachDeadlines(input: BreachDeadlinesInput): StatuteEnvelope<BreachDeadlinesResult> {
  const discoveredMs = parseStrictUtcTimestampMs(input.incident_discovered_iso_utc);
  const dpdpApplies = input.involves_personal_data && input.affected_principals_in_india;
  const dpdpStatus: BreachChannelDeadline["enforcement_status"] =
    formatUtcIso(discoveredMs).slice(0, 10) >= DATE_DPDP_FULL ? "ACTIVE_TODAY" : "EFFECTIVE_2027_05_13_PREP_MODE";

  const certInDeadline = buildTimedDeadline(
    "CERT-In",
    input.cert_in_reportable_category,
    "ACTIVE_TODAY",
    "incident@cert-in.org.in | Helpline 1800-11-4949",
    discoveredMs,
    6,
    "WITHIN_6_HOURS",
    "CERT-In Cyber Security Directions No. 20(3)/2022-CERT-In (28.04.2022)",
  );
  const dpbiInitial: BreachChannelDeadline = {
    authority: "DPBI",
    applicable: dpdpApplies,
    enforcement_status: dpdpStatus,
    reporting_channel: "Data Protection Board of India (dpbi.gov.in)",
    urgency_code: dpdpApplies ? "IMMEDIATE_WITHOUT_DELAY" : "NOT_APPLICABLE",
    window_hours: dpdpApplies ? 0 : null,
    deadline_utc: dpdpApplies ? formatUtcIso(discoveredMs) : null,
    deadline_ist: dpdpApplies ? formatIstIso(discoveredMs) : null,
    statutory_ref: "DPDP Rules 2025 Rule 7(2)(a)",
  };
  const dpbiDetailed = buildTimedDeadline(
    "DPBI",
    dpdpApplies,
    dpdpStatus,
    "Data Protection Board of India (dpbi.gov.in)",
    discoveredMs,
    72,
    "WITHIN_72_HOURS",
    "DPDP Rules 2025 Rule 7(2)",
  );
  const principalsNotice: BreachChannelDeadline = {
    authority: "DATA_PRINCIPALS",
    applicable: dpdpApplies,
    enforcement_status: dpdpStatus,
    reporting_channel: "Direct intimation to affected Data Principals",
    urgency_code: dpdpApplies ? "IMMEDIATE_WITHOUT_DELAY" : "NOT_APPLICABLE",
    window_hours: dpdpApplies ? 0 : null,
    deadline_utc: dpdpApplies ? formatUtcIso(discoveredMs) : null,
    deadline_ist: dpdpApplies ? formatIstIso(discoveredMs) : null,
    statutory_ref: "DPDP Rules 2025 Rule 7(1)(a)-(e)",
  };

  const sectoralAndSla: BreachChannelDeadline[] = [];
  for (const reg of input.sectoral_regulators ?? []) {
    const meta = SECTORAL_REFS[reg];
    sectoralAndSla.push(buildTimedDeadline(reg, true, "ACTIVE_TODAY", meta.channel, discoveredMs, meta.hours, `WITHIN_${meta.hours}_HOURS`, meta.ref));
  }
  if (input.client_sla_hours !== undefined) {
    if (!Number.isInteger(input.client_sla_hours) || input.client_sla_hours < 1 || input.client_sla_hours > 720) {
      throw new Error("client_sla_hours must be an integer between 1 and 720");
    }
    sectoralAndSla.push(buildTimedDeadline("CLIENT_SLA", true, "ACTIVE_TODAY", "Contractual Customer Security Contact", discoveredMs, input.client_sla_hours, `WITHIN_${input.client_sla_hours}_HOURS`, "Master Services Agreement / Enterprise Security SLA"));
  }

  const timedCandidates = [certInDeadline, dpbiDetailed, ...sectoralAndSla].filter(
    (d): d is BreachChannelDeadline & { readonly window_hours: number } => d.applicable && d.window_hours !== null && d.window_hours > 0,
  );
  timedCandidates.sort((a, b) => a.window_hours - b.window_hours);

  const result: BreachDeadlinesResult = {
    discovered_utc: formatUtcIso(discoveredMs),
    discovered_ist: formatIstIso(discoveredMs),
    cert_in_to_dpbi_gap_hours: 66,
    clock_start_rule: "6-hour CERT-In clock starts upon noticing an incident or it being brought to notice (covers 20 Annexure-I categories, even without personal data)",
    cert_in_annexure_i_categories_count: 20,
    cert_in_max_penalty_inr_crore: 1,
    parallel_filing_required: input.cert_in_reportable_category && dpdpApplies,
    cert_in_deadline: certInDeadline,
    dpbi_initial_intimation: dpbiInitial,
    dpbi_detailed_report: dpbiDetailed,
    data_principals_notice: principalsNotice,
    sectoral_and_sla_deadlines: sectoralAndSla,
    earliest_binding_deadline: timedCandidates[0] ?? null,
    required_statutory_payload: dpdpApplies
      ? [
          "Description of breach including nature, extent, timing, and location of occurrence",
          "Categories and approximate volume of personal data affected & likely impact",
          "Remedial measures implemented and proposed to mitigate adverse effects",
          "Safety measures Data Principals can take to protect their interests",
          "Business contact details of Data Protection Officer (DPO) or authorized grievance officer",
          "Findings regarding person/actor responsible (if ascertained within 72 hours)",
        ]
      : [],
  };

  return wrapEnvelope(
    [
      makeCitation("No. 20(3)/2022-CERT-In", "Para 4 & Annexure-I (20 categories, 6h mandatory reporting; active today)"),
      makeCitation("Jan Vishwas (Amendment of Provisions) Act, 2023", "IT Act Section 70B(7) penalty raised to INR 1 Crore"),
      makeCitation("G.S.R. 846(E) (DPDP Rules 2025)", "Rule 7(1)-(2) (Immediate + 72h reporting effective 2027-05-13)"),
    ],
    result,
  );
}
