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
const DATE_SO_5458E = "2026-10-05";
const DATE_CONSENT_MANAGER = "2026-11-13";
const DATE_FULL_ENFORCEMENT = "2027-05-13";

function parseUtcCalendarDateMs(isoUtc: string): { dateStr: string; utcMs: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(isoUtc.trim());
  if (!match) throw new Error(`Invalid ISO UTC date: ${isoUtc}`);
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`Calendar date out of range: ${isoUtc}`);
  }
  return { dateStr: `${match[1]}-${match[2]}-${match[3]}`, utcMs };
}

function buildMilestones(asOfDate: string): readonly DpdpAnchorMilestone[] {
  return [
    {
      date_utc: DATE_GSR_846E,
      reference: "G.S.R. 846(E)",
      milestone: "DPDP Rules 2025 notified; Rule 1 & Board setup provisions effective",
      status: asOfDate >= DATE_GSR_846E ? "EFFECTIVE" : "UPCOMING",
    },
    {
      date_utc: DATE_SO_5458E,
      reference: "S.O. 5458(E) (Removal of Difficulties Order)",
      milestone: "MeitY Oct 5, 2026 textual order clarifying Sec 9(1) guardian scope & Sec 10(2)(c)(ii) periodic data audit",
      status: asOfDate >= DATE_SO_5458E ? "EFFECTIVE" : "UPCOMING",
    },
    {
      date_utc: DATE_CONSENT_MANAGER,
      reference: "DPDP Act Sec 6(9) & Rule 4",
      milestone: "Consent Manager registration rules effective only (Rules 3, 5-16, 22-23 commence May 13, 2027)",
      status: asOfDate >= DATE_CONSENT_MANAGER ? "EFFECTIVE" : "UPCOMING",
    },
    {
      date_utc: DATE_FULL_ENFORCEMENT,
      reference: "DPDP Act 2023 / G.S.R. 846(E) Rule 1 & Sec 44(2)",
      milestone: "Substantive Data Fiduciary duties (Rules 3, 5-16, 22-23), enforcement & IT Act Sec 43A repeal (DNPA SC petition declined stay Oct 27, 2026)",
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
      title: "Territorial & Extraterritorial Applicability (CERT-In + DPDP)",
      section_or_rule: "DPDP Act Sec 3(a)-(b) & CERT-In 2022 Directions",
      mandatory: true,
      enforcement_phase: "ACTIVE_TODAY",
      summary:
        input.processing_scope === "foreign_extraterritorial"
          ? "CERT-In Directions apply today with no foreign carve-out; DPDP Sec 3(b) applies extraterritorially from 2027-05-13 to foreign entities serving Indian users."
          : "IT Act Sec 43A/2011 SPDI Rules & CERT-In 2022 Directions apply today; DPDP domestic duties commence 2027-05-13.",
    },
    {
      code: "RULE_5_NOTICE_22_LANG",
      title: "Standalone Notice & 22 Eighth Schedule Language Availability",
      section_or_rule: "DPDP Act Section 5 / Rule 3 & Rule 5 (Eighth Schedule)",
      mandatory: isFiduciary || input.entity_role === "consent_manager",
      enforcement_phase: "EFFECTIVE_2027_05_13",
      summary: "Provide itemized data & purpose notice in English or any of the 22 Eighth Schedule languages with withdrawal parity and DPBI complaint links.",
    },
    {
      code: "RULE_6_8_RETENTION_365",
      title: "Stacked Retention: CERT-In 180d India + NTP vs DPDP 365d Logs",
      section_or_rule: "CERT-In Para 3/6 & DPDP Rules 6(1)(e) & 8(3)",
      mandatory: true,
      enforcement_phase: "ACTIVE_TODAY",
      summary: "Maintain 180-day rolling ICT logs inside India synced to NIC/NPL NTP today (5 years KYC/subscriber logs if Cloud/VPS/VPN/DC/VASP), plus 365-day DPDP processing logs from 2027-05-13.",
    },
    {
      code: "RULE_7_DUAL_BREACH",
      title: "Parallel CERT-In 6h (Active) & DPDP Rule 7 Immediate/72h Breach Clocks",
      section_or_rule: "CERT-In No. 20(3)/2022-CERT-In; DPDP Sec 8(6) / Rule 7",
      mandatory: isFiduciary || input.entity_role === "consent_manager",
      enforcement_phase: "ACTIVE_TODAY",
      summary: "File with CERT-In within 6h today (non-substitutable); notify DPBI & Data Principals immediately plus 72h detailed report starting 2027-05-13.",
    },
  ];
  if (isFiduciary) {
    items.push({
      code: "SEC_6_10_BURDEN_OF_PROOF",
      title: "Fiduciary Burden of Proving Valid Notice & Consent",
      section_or_rule: "DPDP Act Section 6(10)",
      mandatory: true,
      enforcement_phase: "EFFECTIVE_2027_05_13",
      summary: "Consent Manager integration is optional and never offloads liability: the Data Fiduciary retains strict statutory burden of proving valid notice and consent.",
    });
  }
  if (guardianReq) {
    items.push({
      code: "RULE_10_GUARDIAN_CONSENT",
      title: "Verifiable Parental / Lawful Guardian Consent",
      section_or_rule: "DPDP Act Sec 9(1) (S.O. 5458(E)) / Rule 10",
      mandatory: true,
      enforcement_phase: "EFFECTIVE_2027_05_13",
      summary: "Verify parent or lawful guardian before processing under-18 child or of a person with disability data; bar behavioral tracking.",
    });
  }
  if (input.entity_role === "significant_data_fiduciary") {
    items.push({
      code: "SEC_10_SDF_DPIA_AUDIT",
      title: "SDF India DPO, DPIA & Periodic Data Audit (Act + Rules)",
      section_or_rule: "DPDP Act Sec 10(2)(c)(ii) (S.O. 5458(E)) / Rule 13",
      mandatory: true,
      enforcement_phase: "EFFECTIVE_2027_05_13",
      summary: "Appoint India-based DPO, conduct annual DPIA and independent periodic data audit against both Act and Rules (S.O. 5458(E)).",
    });
  } else if (input.data_volume_tier === "enterprise" && isFiduciary) {
    items.push({
      code: "SEC_10_SDF_READINESS",
      title: "Enterprise SDF Designation Readiness",
      section_or_rule: "DPDP Act Section 10(1)",
      mandatory: false,
      enforcement_phase: "EFFECTIVE_2027_05_13",
      summary: "Enterprise volume tier may attract Central Government SDF notification; prepare DPIA, periodic data audit & India DPO governance.",
    });
  }
  if (input.entity_role === "consent_manager") {
    items.push({
      code: "RULE_4_CM_REGISTRATION",
      title: "Consent Manager Registration & Interoperable Ledger",
      section_or_rule: "DPDP Act Section 6(7)-(9) / Rule 4 & First Schedule",
      mandatory: true,
      enforcement_phase: "EFFECTIVE_2026_11_13",
      summary: "Indian company with >= INR 2 Crore net worth & 17-document DPBI filing (Board appointments, fees & technical certification standards pending).",
    });
  }
  if (input.entity_role === "data_processor") {
    items.push({
      code: "SEC_8_2_PROCESSOR_CONTRACT",
      title: "Valid Fiduciary Contract & Security Safeguards",
      section_or_rule: "DPDP Act Section 8(2) & 8(5)",
      mandatory: true,
      enforcement_phase: "EFFECTIVE_2027_05_13",
      summary: "Process personal data solely under valid Data Fiduciary contract, maintain reasonable security safeguards, and escalate breaches without delay.",
    });
  }
  return items;
}

function buildPenalties(input: DpdpObligationsInput): readonly DpdpPenaltyCeiling[] {
  const isSdf = input.entity_role === "significant_data_fiduciary";
  const guardianApp = input.processes_children_data || input.processes_person_with_disability;
  return [
    { category: "Failure to maintain reasonable security safeguards", section_or_rule: "DPDP Act Section 8(5) / Third Schedule Sr. 1", max_inr_crore: 250, ceiling_label: "INR 250 Crore", applicable_to_role: true, enforcement_phase: "EFFECTIVE_2027_05_13" },
    { category: "Failure to notify DPBI & Data Principals of breach", section_or_rule: "DPDP Act Section 8(6) / Third Schedule Sr. 2", max_inr_crore: 200, ceiling_label: "INR 200 Crore", applicable_to_role: input.entity_role !== "data_processor", enforcement_phase: "EFFECTIVE_2027_05_13" },
    { category: "Non-fulfilment of children / guardian consent obligations", section_or_rule: "DPDP Act Section 9(1) (S.O. 5458(E)) / Third Schedule Sr. 3", max_inr_crore: 200, ceiling_label: "INR 200 Crore", applicable_to_role: guardianApp, enforcement_phase: "EFFECTIVE_2027_05_13" },
    { category: "Non-fulfilment of Significant Data Fiduciary obligations", section_or_rule: "DPDP Act Section 10 / Third Schedule Sr. 4", max_inr_crore: 150, ceiling_label: "INR 150 Crore", applicable_to_role: isSdf, enforcement_phase: "EFFECTIVE_2027_05_13" },
    { category: "General non-compliance with Act or Rules", section_or_rule: "DPDP Act Third Schedule Sr. 6", max_inr_crore: 50, ceiling_label: "INR 50 Crore", applicable_to_role: true, enforcement_phase: "EFFECTIVE_2027_05_13" },
  ];
}

export function evaluateDpdpObligations(input: DpdpObligationsInput): StatuteEnvelope<DpdpObligationsResult> {
  const asOf = parseUtcCalendarDateMs(input.as_of_iso_utc);
  const fullEnf = parseUtcCalendarDateMs(DATE_FULL_ENFORCEMENT);
  const daysUntilFull = Math.round((fullEnf.utcMs - asOf.utcMs) / MS_PER_DAY);
  const preFullEnforcement = asOf.dateStr < DATE_FULL_ENFORCEMENT;
  const kycYears: 0 | 5 = input.is_cloud_vps_vpn_dc_vasp ? 5 : 0;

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
    interim_governing_regime: {
      active_today: preFullEnforcement
        ? "IT Act Section 43A & 2011 SPDI Rules + CERT-In 2022 Directions (up to INR 1 Crore under Jan Vishwas Sec 70B(7))"
        : "DPDP Act 2023 & Rules 2025 full enforcement active alongside CERT-In 2022 Directions",
      section_43a_spdi_active: preFullEnforcement,
      section_44_2_omission_date: DATE_FULL_ENFORCEMENT,
      sc_dnpa_stay_granted: false,
    },
    consent_manager_guidance: {
      cm_registration_required: input.entity_role === "consent_manager",
      cm_integration_mandatory: false,
      fiduciary_burden_of_proof_section: "DPDP Act Section 6(10)",
      dpbi_cm_requirements: "Applies only to third-party Consent Managers (Indian company, >= INR 2 Crore net worth, 17-document filing; Board appointments, fees & certification standards pending).",
      rbi_aa_overlap_note: "DPDP Rules do not expressly resolve RBI Account Aggregator (AA) overlap; industry proposed deeming AAs as sectoral Consent Managers, with judicial precedent favoring sectoral primacy.",
    },
    log_retention_stack: {
      cert_in_ict_logs_days: 180,
      cert_in_india_residency_required: true,
      cert_in_ntp_sync_servers: ["samay1.nic.in", "samay2.nic.in", "time.nplindia.org"],
      cert_in_subscriber_kyc_retention_years: kycYears,
      dpdp_processing_logs_days: 365,
      cert_in_max_penalty_inr_crore: 1,
      cert_in_penalty_statutory_ref: "IT Act Section 70B(7) (Jan Vishwas Act, 2023)",
      reconciliation_guidance: "Maintain 180-day India-resident ICT security logs synced to NIC/NPL NTP today (5 years KYC/subscriber logs if Cloud/VPS/VPN/DC/VASP), reconciled with 365-day DPDP logs & purpose-limitation deletion from 2027-05-13.",
    },
    anchor_milestones: buildMilestones(asOf.dateStr),
    obligations: buildObligations(input),
    penalty_ceilings: buildPenalties(input),
  };

  return wrapEnvelope(
    [
      makeCitation("G.S.R. 846(E) (DPDP Rules 2025)", "Rules 1, 3, 4, 5-16, 22-23"),
      makeCitation("S.O. 5458(E) (DPDP Removal of Difficulties Order, 2026)", "Sections 9(1) & 10(2)(c)(ii) clarifications (05.10.2026)"),
      makeCitation("Digital Personal Data Protection Act, 2023", "Sections 3, 5, 6(9)-(10), 8, 9, 10, 44(2) & Third Schedule"),
      makeCitation("No. 20(3)/2022-CERT-In & Jan Vishwas Act, 2023", "180d India logs, NIC/NPL NTP, 5y KYC & Sec 70B(7) INR 1 Crore penalty"),
    ],
    result,
  );
}
