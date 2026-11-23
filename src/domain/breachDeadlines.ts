import {
  type BreachChannelDeadline,
  type BreachDeadlinesInput,
  type BreachDeadlinesResult,
  type StatuteEnvelope,
  makeCitation,
  wrapEnvelope,
} from "./types.js";

const MS_PER_HOUR = 3_600_000;
const IST_OFFSET_MS = 5.5 * MS_PER_HOUR;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseStrictUtcTimestampMs(isoUtc: string): number {
  const trimmed = isoUtc.trim();
  const hasExplicitZone = /(?:Z|[+-]\d{2}:\d{2})$/.test(trimmed);
  if (!hasExplicitZone) {
    throw new Error(`Timestamp must include explicit UTC 'Z' or offset: ${isoUtc}`);
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid ISO timestamp: ${isoUtc}`);
  }
  return ms;
}

function formatUtcIso(ms: number): string {
  const d = new Date(ms);
  return (
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}Z`
  );
}

function formatIstIso(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS);
  return (
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}+05:30`
  );
}

function buildTimedDeadline(
  authority: "CERT-In" | "DPBI",
  applicable: boolean,
  discoveredMs: number,
  windowHours: number,
  urgency_code: string,
  statutory_ref: string,
): BreachChannelDeadline {
  if (!applicable) {
    return {
      authority,
      applicable: false,
      urgency_code: "NOT_APPLICABLE",
      window_hours: null,
      deadline_utc: null,
      deadline_ist: null,
      statutory_ref,
    };
  }
  const deadlineMs = discoveredMs + windowHours * MS_PER_HOUR;
  return {
    authority,
    applicable: true,
    urgency_code,
    window_hours: windowHours,
    deadline_utc: formatUtcIso(deadlineMs),
    deadline_ist: formatIstIso(deadlineMs),
    statutory_ref,
  };
}

export function computeBreachDeadlines(
  input: BreachDeadlinesInput,
): StatuteEnvelope<BreachDeadlinesResult> {
  const discoveredMs = parseStrictUtcTimestampMs(input.incident_discovered_iso_utc);
  const dpdpApplies = input.involves_personal_data && input.affected_principals_in_india;

  const certInDeadline = buildTimedDeadline(
    "CERT-In",
    input.cert_in_reportable_category,
    discoveredMs,
    6,
    "WITHIN_6_HOURS",
    "CERT-In Cyber Security Directions No. 20(3)/2022-CERT-In (28.04.2022)",
  );

  const dpbiInitial: BreachChannelDeadline = {
    authority: "DPBI",
    applicable: dpdpApplies,
    urgency_code: dpdpApplies ? "IMMEDIATE_WITHOUT_DELAY" : "NOT_APPLICABLE",
    window_hours: dpdpApplies ? 0 : null,
    deadline_utc: dpdpApplies ? formatUtcIso(discoveredMs) : null,
    deadline_ist: dpdpApplies ? formatIstIso(discoveredMs) : null,
    statutory_ref: "DPDP Rules 2025 Rule 7(1)(a)",
  };

  const dpbiDetailed = buildTimedDeadline(
    "DPBI",
    dpdpApplies,
    discoveredMs,
    72,
    "WITHIN_72_HOURS",
    "DPDP Rules 2025 Rule 7(2)",
  );

  const principalsNotice: BreachChannelDeadline = {
    authority: "DATA_PRINCIPALS",
    applicable: dpdpApplies,
    urgency_code: dpdpApplies ? "IMMEDIATE_WITHOUT_DELAY" : "NOT_APPLICABLE",
    window_hours: dpdpApplies ? 0 : null,
    deadline_utc: dpdpApplies ? formatUtcIso(discoveredMs) : null,
    deadline_ist: dpdpApplies ? formatIstIso(discoveredMs) : null,
    statutory_ref: "DPDP Rules 2025 Rule 7(1)(b)",
  };

  const payloadChecklist: readonly string[] = dpdpApplies
    ? [
        "Description of breach including nature, extent, timing, and location of occurrence",
        "Categories and approximate volume of personal data affected & likely impact",
        "Remedial measures implemented and proposed to mitigate adverse effects",
        "Safety measures Data Principals can take to protect their interests",
        "Business contact details of Data Protection Officer (DPO) or authorized grievance officer",
        "Findings regarding person/actor responsible (if ascertained within 72 hours)",
      ]
    : [];

  const result: BreachDeadlinesResult = {
    discovered_utc: formatUtcIso(discoveredMs),
    discovered_ist: formatIstIso(discoveredMs),
    cert_in_to_dpbi_gap_hours: 66,
    cert_in_deadline: certInDeadline,
    dpbi_initial_intimation: dpbiInitial,
    dpbi_detailed_report: dpbiDetailed,
    data_principals_notice: principalsNotice,
    required_statutory_payload: payloadChecklist,
  };

  return wrapEnvelope(
    [
      makeCitation("No. 20(3)/2022-CERT-In", "Para 4 & Annexure-I (6-hour mandatory reporting)"),
      makeCitation("G.S.R. 846(E) (DPDP Rules 2025)", "Rule 7(1) & Rule 7(2) (Immediate + 72-hour reporting)"),
    ],
    result,
  );
}
