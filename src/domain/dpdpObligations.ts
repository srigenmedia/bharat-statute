import {
  type DpdpAnchorMilestone,
  type DpdpObligationItem,
  type DpdpObligationsInput,
  type DpdpObligationsResult,
  type DpdpPenaltyCeiling,
  type StatuteEnvelope,
  makeCitation,
  wrapEnvelope,
} from "./types.js";

const MS_PER_DAY = 86_400_000;
const DATE_GSR_846E = "2025-11-13";
const DATE_CONSENT_MANAGER = "2026-11-13";
const DATE_FULL_ENFORCEMENT = "2027-05-13";

function parseUtcCalendarDateMs(isoUtc: string): { dateStr: string; utcMs: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(isoUtc.trim());
  if (!match) throw new Error(`Invalid ISO UTC date: ${isoUtc}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Calendar date out of range: ${isoUtc}`);
  }
  return { dateStr: `${match[1]}-${match[2]}-${match[3]}`, utcMs };
}

function buildMilestones(asOfDate: string): readonly DpdpAnchorMilestone[] {
  return [
    {
      date_utc: DATE_GSR_846E,
      reference: "G.S.R. 846(E)",
      milestone: "DPDP Rules 2025 notification & initial institutional rules",
      status: asOfDate >= DATE_GSR_846E ? "EFFECTIVE" : "UPCOMING",
    },
    {
      date_utc: DATE_CONSENT_MANAGER,
      reference: "DPDP Rules 2025 — Consent Manager",
      milestone: "Consent Manager registration & interoperability obligations effective",
      status: asOfDate >= DATE_CONSENT_MANAGER ? "EFFECTIVE" : "UPCOMING",
    },
    {
      date_utc: DATE_FULL_ENFORCEMENT,
      reference: "DPDP Act 2023 / G.S.R. 846(E)",
      milestone: "Full Data Fiduciary compliance & penalty enforcement effective",
      status: asOfDate >= DATE_FULL_ENFORCEMENT ? "EFFECTIVE" : "UPCOMING",
    },
  ];
}

function buildObligations(input: DpdpObligationsInput): readonly DpdpObligationItem[] {
  const isFiduciary = input.entity_role === "data_fiduciary" || input.entity_role === "significant_data_fiduciary";
  const guardianReq = input.processes_children_data || input.processes_person_with_disability;
  const items: DpdpObligationItem[] = [
    {
      code: "SEC_3_SCOPE",
      title: "Territorial & Extraterritorial Applicability",
      section_or_rule: "DPDP Act Section 3(a)-(b)",
      mandatory: true,
      summary:
        input.processing_scope === "foreign_extraterritorial"
          ? "Applies extraterritorially to foreign entities offering goods or services to Data Principals in India."
          : "Applies to digital personal data processing within the territory of India.",
    },
    {
      code: "RULE_5_NOTICE_22_LANG",
      title: "Standalone Notice & 22 Eighth Schedule Language Availability",
      section_or_rule: "DPDP Act Section 5 / Rule 3 & Rule 5 (Eighth Schedule)",
      mandatory: isFiduciary || input.entity_role === "consent_manager",
      summary: "Provide itemized data & purpose notice in English or any of the 22 Eighth Schedule languages with withdrawal and DPBI complaint links.",
    },
    {
      code: "RULE_6_8_RETENTION_365",
      title: "Mandatory 365-Day Log, Traffic & Consent Retention",
      section_or_rule: "DPDP Rules 2025 Rule 6(1)(e) & Rule 8(3)",
      mandatory: true,
      summary: "Retain access logs, traffic data, and consent artefacts for a minimum of 365 days for audit and breach reconstruction.",
    },
    {
      code: "RULE_7_DUAL_BREACH",
      title: "Dual Personal Data Breach Intimation & 72h Report",
      section_or_rule: "DPDP Act Section 8(6) / Rule 7(1)-(2)",
      mandatory: isFiduciary || input.entity_role === "consent_manager",
      summary: "Notify DPBI and affected Data Principals without delay, followed by detailed 72-hour statutory report.",
    },
  ];
  if (guardianReq) {
    items.push({
      code: "RULE_10_GUARDIAN_CONSENT",
      title: "Verifiable Parental / Lawful Guardian Consent",
      section_or_rule: "DPDP Act Section 9 / Rule 10",
      mandatory: true,
      summary: "Verify parent or lawful guardian identity/age before processing data of under-18 children or persons with disability; bar behavioral tracking.",
    });
  }
  if (input.entity_role === "significant_data_fiduciary") {
    items.push({
      code: "SEC_10_SDF_DPIA_AUDIT",
      title: "SDF DPO in India, DPIA & Independent Data Audit",
      section_or_rule: "DPDP Act Section 10 / Rule 13",
      mandatory: true,
      summary: "Appoint India-based DPO, conduct annual DPIA and independent audit, and verify algorithmic software safety.",
    });
  } else if (input.data_volume_tier === "enterprise" && isFiduciary) {
    items.push({
      code: "SEC_10_SDF_READINESS",
      title: "Enterprise SDF Designation Readiness",
      section_or_rule: "DPDP Act Section 10(1)",
      mandatory: false,
      summary: "Enterprise volume tier may attract Central Government SDF notification; prepare DPIA and India DPO governance.",
    });
  }
  if (input.entity_role === "consent_manager") {
    items.push({
      code: "RULE_4_CM_REGISTRATION",
      title: "Consent Manager Registration & Interoperable Ledger",
      section_or_rule: "DPDP Act Section 6(7)-(9) / Rule 4 & First Schedule",
      mandatory: true,
      summary: "Maintain DPBI registration, INR 2 Crore net-worth threshold, conflict firewall, and interoperable consent dashboard.",
    });
  }
  if (input.entity_role === "data_processor") {
    items.push({
      code: "SEC_8_2_PROCESSOR_CONTRACT",
      title: "Valid Fiduciary Contract & Security Safeguards",
      section_or_rule: "DPDP Act Section 8(2) & 8(5)",
      mandatory: true,
      summary: "Process personal data solely under valid Data Fiduciary contract, enforce security safeguards, and escalate breaches immediately.",
    });
  }
  return items;
}

function buildPenalties(input: DpdpObligationsInput): readonly DpdpPenaltyCeiling[] {
  const isSdf = input.entity_role === "significant_data_fiduciary";
  const guardianApp = input.processes_children_data || input.processes_person_with_disability;
  return [
    { category: "Failure to maintain reasonable security safeguards", section_or_rule: "DPDP Act Section 8(5) / Third Schedule Sr. 1", max_inr_crore: 250, ceiling_label: "INR 250 Crore", applicable_to_role: true },
    { category: "Failure to notify DPBI & Data Principals of breach", section_or_rule: "DPDP Act Section 8(6) / Third Schedule Sr. 2", max_inr_crore: 200, ceiling_label: "INR 200 Crore", applicable_to_role: input.entity_role !== "data_processor" },
    { category: "Non-fulfilment of children / guardian consent obligations", section_or_rule: "DPDP Act Section 9 / Third Schedule Sr. 3", max_inr_crore: 200, ceiling_label: "INR 200 Crore", applicable_to_role: guardianApp },
    { category: "Non-fulfilment of Significant Data Fiduciary obligations", section_or_rule: "DPDP Act Section 10 / Third Schedule Sr. 4", max_inr_crore: 150, ceiling_label: "INR 150 Crore", applicable_to_role: isSdf },
    { category: "General non-compliance with Act or Rules", section_or_rule: "DPDP Act Third Schedule Sr. 6", max_inr_crore: 50, ceiling_label: "INR 50 Crore", applicable_to_role: true },
  ];
}

export function evaluateDpdpObligations(input: DpdpObligationsInput): StatuteEnvelope<DpdpObligationsResult> {
  const asOf = parseUtcCalendarDateMs(input.as_of_iso_utc);
  const fullEnf = parseUtcCalendarDateMs(DATE_FULL_ENFORCEMENT);
  const daysUntilFull = Math.round((fullEnf.utcMs - asOf.utcMs) / MS_PER_DAY);
  const result: DpdpObligationsResult = {
    entity_role: input.entity_role,
    processing_scope: input.processing_scope,
    as_of_date_utc: asOf.dateStr,
    extraterritorial_section3_applies: input.processing_scope === "foreign_extraterritorial",
    days_until_full_enforcement: daysUntilFull,
    full_enforcement_date_utc: DATE_FULL_ENFORCEMENT,
    retention_days_minimum: 365,
    verifiable_guardian_consent_required: input.processes_children_data || input.processes_person_with_disability,
    sdf_dpia_audit_triggered: input.entity_role === "significant_data_fiduciary",
    anchor_milestones: buildMilestones(asOf.dateStr),
    obligations: buildObligations(input),
    penalty_ceilings: buildPenalties(input),
  };
  return wrapEnvelope(
    [
      makeCitation("G.S.R. 846(E) (DPDP Rules 2025)", "Rules 3, 5, 6(1)(e), 7, 8(3), 10, 13"),
      makeCitation("Digital Personal Data Protection Act, 2023", "Sections 3, 5, 8, 9, 10 & Third Schedule"),
    ],
    result,
  );
}
