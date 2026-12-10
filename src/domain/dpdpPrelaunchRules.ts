import {
  PRELAUNCH_RULE_META,
  PRELAUNCH_SCHEDULE_CAPS_CR,
  type PrelaunchGrounding,
  type PrelaunchSeverity,
  type PrelaunchStack,
  RULE7_USER_BREACH_TEMPLATE,
  SEC5_NOTICE_SCAFFOLD,
  STACK_RLS_REMEDIATIONS,
  type ScheduleHeadId,
} from "./dpdpPrelaunchCatalog.js";
import { type StatuteEnvelope, makeCitation, wrapEnvelope } from "./types.js";

export type DpdpPrelaunchInput = {
  readonly stack: PrelaunchStack;
  readonly is_third_schedule_large_platform?: boolean;
  readonly fourth_schedule_child_exempt?: boolean;
  readonly has_itemized_notice: boolean;
  readonly has_consent_withdrawal_flow: boolean;
  readonly has_grievance_officer: boolean;
  readonly supports_eighth_schedule_lang: boolean;
  readonly has_tenant_isolation_rls: boolean;
  readonly has_encryption_at_rest_transit: boolean;
  readonly retains_security_logs_1yr: boolean;
  readonly has_data_backups_continuity: boolean;
  readonly has_processor_safeguard_contracts: boolean;
  readonly has_certin_6h_runbook: boolean;
  readonly has_dpb_72h_webhook: boolean;
  readonly has_user_breach_template: boolean;
  readonly has_delete_endpoint: boolean;
  readonly cascades_delete_to_processors: boolean;
  readonly sends_48h_pre_erasure_notice: boolean;
  readonly collects_minor_data: boolean;
  readonly processes_person_with_disability?: boolean;
  readonly has_age_gate_or_parental_vpc: boolean;
  readonly has_lawful_guardian_verification?: boolean;
  readonly blocks_minor_tracking_ads: boolean;
};

export type DpdpPrelaunchFinding = {
  readonly id: string;
  readonly section: "§5" | "§8(5)" | "§8(6)" | "§8(7)" | "§9";
  readonly rule: string;
  readonly grounding_basis: PrelaunchGrounding;
  readonly severity: PrelaunchSeverity;
  readonly schedule_head: ScheduleHeadId | "ADVISORY_ONLY";
  readonly penalty_cap_inr_cr: number;
  readonly gap: string;
  readonly remediation: string;
};

export type DpdpPrelaunchResult = {
  readonly schema_version: "bharatstatute.dpdp.prelaunch.v1";
  readonly stack: PrelaunchStack;
  readonly is_third_schedule_large_platform: boolean;
  readonly verdict: "PASS" | "FAIL_BLOCKED";
  readonly score_pct: number;
  readonly max_single_head_exposure_inr_cr: number;
  readonly cumulative_distinct_heads_exposure_inr_cr: number;
  readonly cert_in_exposure_inr_cr: number;
  readonly triggered_schedule_heads: readonly ScheduleHeadId[];
  readonly passed_checks: number;
  readonly total_checks: number;
  readonly canonical_check_bitmask: string;
  readonly findings: readonly DpdpPrelaunchFinding[];
  readonly sec5_notice_scaffold: typeof SEC5_NOTICE_SCAFFOLD;
  readonly rule7_user_breach_template: typeof RULE7_USER_BREACH_TEMPLATE;
};

const VALID_STACKS: ReadonlySet<string> = new Set([
  "cloudflare-d1", "supabase", "postgres", "mongodb", "firebase", "other",
]);

function addMetaFinding(list: DpdpPrelaunchFinding[], key: string): void {
  const m = PRELAUNCH_RULE_META[key];
  if (!m) return;
  list.push({
    id: m.id, section: m.section, rule: `${m.gazette_ref} · ${m.clause}`,
    grounding_basis: m.grounding_basis, severity: m.severity,
    schedule_head: m.schedule_head, penalty_cap_inr_cr: m.penalty_cap_inr_cr,
    gap: m.gap, remediation: m.remediation,
  });
}

function collectCoreFindings(input: DpdpPrelaunchInput, findings: DpdpPrelaunchFinding[]): number {
  const checks: readonly [string, boolean][] = [
    ["PRE_NOTICE_ITEMIZED", input.has_itemized_notice],
    ["PRE_NOTICE_WITHDRAWAL", input.has_consent_withdrawal_flow],
    ["PRE_NOTICE_GRIEVANCE", input.has_grievance_officer],
    ["PRE_NOTICE_LANG_22", input.supports_eighth_schedule_lang],
    ["PRE_SEC_ENCRYPTION", input.has_encryption_at_rest_transit],
    ["PRE_SEC_LOGS_1YR", input.retains_security_logs_1yr],
    ["PRE_SEC_BACKUPS", input.has_data_backups_continuity],
    ["PRE_SEC_PROCESSOR_CONTRACT", input.has_processor_safeguard_contracts],
    ["PRE_BREACH_CERTIN_6H", input.has_certin_6h_runbook],
    ["PRE_BREACH_DPBI_72H", input.has_dpb_72h_webhook],
    ["PRE_BREACH_USER_TEMPLATE", input.has_user_breach_template],
    ["PRE_ERASE_ENDPOINT", input.has_delete_endpoint],
    ["PRE_ERASE_CASCADE", input.cascades_delete_to_processors],
  ];
  let passed = 0;
  for (const [id, ok] of checks) {
    if (ok) passed += 1;
    else addMetaFinding(findings, id);
  }
  if (input.has_tenant_isolation_rls) {
    passed += 1;
  } else {
    findings.push({
      id: "PRE_SEC_RLS_ISOLATION", section: "§8(5)", rule: "G.S.R. 846(E) · Sec 8(5) & Rule 6(1)(b)",
      grounding_basis: "STATUTORY_TEXT", severity: "BLOCKER", schedule_head: "SR1_SEC8_5",
      penalty_cap_inr_cr: 250,
      gap: `Cross-user tenant isolation / RLS not verified for stack '${input.stack}'.`,
      remediation: STACK_RLS_REMEDIATIONS[input.stack],
    });
  }
  return passed;
}

function collectErasureAndMinorChecks(
  input: DpdpPrelaunchInput,
  findings: DpdpPrelaunchFinding[],
): { readonly passedExtra: number; readonly extraTotal: number } {
  let passedExtra = 0;
  let extraTotal = 0;
  const thirdSched = input.is_third_schedule_large_platform === true;
  if (thirdSched) {
    extraTotal += 1;
    if (input.sends_48h_pre_erasure_notice) {
      passedExtra += 1;
    } else {
      findings.push({
        id: "PRE_ERASE_48H_THIRD_SCHED", section: "§8(7)",
        rule: "G.S.R. 846(E) · Rule 8(1)-(2) & Third Schedule",
        grounding_basis: "STATUTORY_TEXT", severity: "HIGH", schedule_head: "SR6_RESIDUAL",
        penalty_cap_inr_cr: 50,
        gap: "Third Schedule large platform missing mandatory >=48h pre-erasure notice prior to 3-year inactivity purge.",
        remediation: "Dispatch a 48-hour warning notice on registered user channels before purging inactive accounts.",
      });
    }
  } else if (!input.sends_48h_pre_erasure_notice) {
    findings.push({
      id: "PRE_ERASE_48H_ADVISORY", section: "§8(7)",
      rule: "G.S.R. 846(E) · Rule 8(2) & Third Schedule (Threshold Watch)",
      grounding_basis: "OPERATIONAL_INTERPRETATION", severity: "ADVISORY", schedule_head: "ADVISORY_ONLY",
      penalty_cap_inr_cr: 0,
      gap: "48h inactivity pre-erasure notice is not enabled (statutorily mandatory only if hitting Third Schedule user thresholds).",
      remediation: "Set is_third_schedule_large_platform=true if crossing 2 Cr e-commerce/social or 50L gaming India users.",
    });
  }

  const exemptChild = input.fourth_schedule_child_exempt === true;
  if (input.collects_minor_data && !exemptChild) {
    extraTotal += 2;
    if (input.has_age_gate_or_parental_vpc) passedExtra += 1;
    else addMetaFinding(findings, "PRE_CHILD_VPC");
    if (input.blocks_minor_tracking_ads) passedExtra += 1;
    else addMetaFinding(findings, "PRE_CHILD_TRACKING");
  } else if (!input.collects_minor_data) {
    extraTotal += 1;
    if (input.has_age_gate_or_parental_vpc) {
      passedExtra += 1;
    } else {
      findings.push({
        id: "PRE_AGE_GATE_PROOF", section: "§9",
        rule: "Act No. 22 of 2023 · Sec 9(1) Age-Assurance Safeguard",
        grounding_basis: "OPERATIONAL_INTERPRETATION", severity: "HIGH", schedule_head: "SR3_SEC9",
        penalty_cap_inr_cr: 200,
        gap: "App declares collects_minor_data=false without an explicit age-gate declaration to prove <18 exclusion.",
        remediation: "Add a date-of-birth / self-attestation age gate rejecting under-18 signups or enforce Rule 10 VPC.",
      });
    }
  }

  if (input.processes_person_with_disability === true) {
    extraTotal += 1;
    if (input.has_lawful_guardian_verification === true) passedExtra += 1;
    else addMetaFinding(findings, "PRE_PWD_GUARDIAN");
  }
  return { passedExtra, extraTotal };
}

export function evaluateDpdpPrelaunch(
  input: DpdpPrelaunchInput,
): StatuteEnvelope<DpdpPrelaunchResult> {
  if (!VALID_STACKS.has(input.stack)) throw new Error(`Unsupported stack '${String(input.stack)}'`);

  const findings: DpdpPrelaunchFinding[] = [];
  const basePassed = collectCoreFindings(input, findings);
  const { passedExtra, extraTotal } = collectErasureAndMinorChecks(input, findings);
  const total_checks = 14 + extraTotal;
  const passed_checks = basePassed + passedExtra;
  const score_pct = Math.round((passed_checks / total_checks) * 100);

  const uniqueHeads = new Set<ScheduleHeadId>();
  for (const f of findings) {
    if (f.schedule_head !== "ADVISORY_ONLY") uniqueHeads.add(f.schedule_head);
  }
  const triggered_schedule_heads = Array.from(uniqueHeads).sort();
  const caps = triggered_schedule_heads.map((h) => PRELAUNCH_SCHEDULE_CAPS_CR[h]);
  const max_single_head_exposure_inr_cr = caps.length > 0 ? Math.max(...caps) : 0;
  const cumulative_distinct_heads_exposure_inr_cr = caps.reduce((acc, v) => acc + v, 0);
  const cert_in_exposure_inr_cr = input.has_certin_6h_runbook ? 0 : PRELAUNCH_SCHEDULE_CAPS_CR.CERT_IN_70B7;
  const verdict: "PASS" | "FAIL_BLOCKED" = findings.some((f) => f.severity === "BLOCKER") ? "FAIL_BLOCKED" : "PASS";

  const bitmaskKeys = [
    input.stack, input.is_third_schedule_large_platform === true, input.fourth_schedule_child_exempt === true,
    input.has_itemized_notice, input.has_consent_withdrawal_flow, input.has_grievance_officer,
    input.supports_eighth_schedule_lang, input.has_tenant_isolation_rls, input.has_encryption_at_rest_transit,
    input.retains_security_logs_1yr, input.has_data_backups_continuity, input.has_processor_safeguard_contracts,
    input.has_certin_6h_runbook, input.has_dpb_72h_webhook, input.has_user_breach_template,
    input.has_delete_endpoint, input.cascades_delete_to_processors, input.sends_48h_pre_erasure_notice,
    input.collects_minor_data, input.processes_person_with_disability === true,
    input.has_age_gate_or_parental_vpc, input.has_lawful_guardian_verification === true, input.blocks_minor_tracking_ads,
  ];
  const canonical_check_bitmask = bitmaskKeys.map((v, idx) => (idx === 0 ? String(v) : v ? "1" : "0")).join("|");

  return wrapEnvelope(
    [
      makeCitation("Act No. 22 of 2023 (11 Aug 2023)", "Sections 5, 6(4), 8(5)-(7), 9, 12(3), 33 & The Schedule"),
      makeCitation("G.S.R. 846(E) (13 Nov 2025) & G.S.R. 892(E) (11 Dec 2025)", "Rules 3, 5, 6(1)(a)-(g), 7(1)-(2), 8, 10, 11, 12 & Third/Fourth Schedules"),
      makeCitation("S.O. 5458(E) (05 Oct 2026)", "Section 9(1) disability guardian & Section 10(2)(c)(ii) data audit clarifications"),
      makeCitation("No. 20(3)/2022-CERT-In & Jan Vishwas Act 2023", "6h Breach Clock, 180d India Logs & Sec 70B(7) INR 1 Cr Penalty"),
    ],
    {
      schema_version: "bharatstatute.dpdp.prelaunch.v1",
      stack: input.stack,
      is_third_schedule_large_platform: input.is_third_schedule_large_platform === true,
      verdict,
      score_pct,
      max_single_head_exposure_inr_cr,
      cumulative_distinct_heads_exposure_inr_cr,
      cert_in_exposure_inr_cr,
      triggered_schedule_heads,
      passed_checks,
      total_checks,
      canonical_check_bitmask,
      findings,
      sec5_notice_scaffold: SEC5_NOTICE_SCAFFOLD,
      rule7_user_breach_template: RULE7_USER_BREACH_TEMPLATE,
    },
  );
}
