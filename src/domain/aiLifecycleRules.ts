import {
  AI_LIFECYCLE_CATALOG,
  type AiRuleDescriptor,
  type AiRuleSeverity,
  type BreachClockSpec,
  type EuCrosswalkDelta,
  GENESIS_RULEPACK_ANCHOR,
  type GroundingBasis,
} from "./aiLifecycleCatalog.js";
import {
  type GazetteCitation,
  RULEPACK_VERSION,
  type StatuteEnvelope,
  canonicalJson,
  makeCitation,
  sha256Hex,
  wrapEnvelope,
} from "./types.js";

export type EnforcementGatePhase =
  | "PRE_ENFORCEMENT_BOARD_ACTIVE"
  | "CONSENT_MANAGER_WINDOW"
  | "FULL_ENFORCEMENT_ACTIVE";

export type AiLifecycleComplianceInput = {
  readonly as_of_iso_utc: string;
  readonly is_significant_data_fiduciary: boolean;
  readonly uses_personal_data_for_ai_training: boolean;
  readonly training_data_made_public_by_principal_or_law: boolean;
  readonly has_reasonable_security_safeguards: boolean;
  readonly processes_minor_under_18: boolean;
  readonly processes_person_with_disability: boolean;
  readonly has_verifiable_guardian_consent: boolean;
  readonly performs_minor_tracking_or_targeted_ads: boolean;
  readonly transfers_data_outside_india: boolean;
  readonly destination_on_sec16_blacklist: boolean;
  readonly meets_rule15_foreign_state_conditions: boolean;
  readonly complies_rule13_4_localization_directives: boolean;
  readonly has_sdf_algorithmic_due_diligence: boolean;
  readonly has_sdf_dpia_and_audit: boolean;
  readonly grievance_redressal_sla_days: number;
  readonly generates_or_hosts_synthetic_media_sgi?: boolean;
  readonly has_sgi_labelling_and_traceable_metadata?: boolean;
  readonly supports_3h_unlawful_sgi_takedown?: boolean;
  readonly active_breach_suspected?: boolean;
  readonly eu_market_exposure?: boolean;
};

export type ApplicableObligationItem = {
  readonly rule_id: string;
  readonly title: string;
  readonly gazette_ref: string;
  readonly section_or_rule: string;
  readonly grounding_basis: GroundingBasis;
  readonly status: "COMPLIANT" | "GAP";
};

export type UnmetGapItem = {
  readonly rule_id: string;
  readonly title: string;
  readonly severity: AiRuleSeverity;
  readonly gazette_ref: string;
  readonly section_or_rule: string;
  readonly grounding_basis: GroundingBasis;
  readonly max_penalty_inr: number;
  readonly remediation: string;
};

export type AiLifecycleComplianceResult = {
  readonly as_of_date_utc: string;
  readonly enforcement_phase: EnforcementGatePhase;
  readonly days_until_full_enforcement: number;
  readonly blocked: boolean;
  readonly safe_harbor_at_risk: boolean;
  readonly max_single_head_exposure_inr: number;
  readonly cumulative_exposure_inr: number;
  readonly applicable_obligations: readonly ApplicableObligationItem[];
  readonly unmet_gaps: readonly UnmetGapItem[];
  readonly breach_clocks_active: readonly BreachClockSpec[];
  readonly eu_crosswalk_deltas: readonly EuCrosswalkDelta[];
  readonly provenance: {
    readonly genesis_anchor: typeof GENESIS_RULEPACK_ANCHOR;
    readonly catalog_provenance_sha256: string;
  };
};

export function computeRulepackProvenanceHash(previousHash: string = GENESIS_RULEPACK_ANCHOR): string {
  return sha256Hex(`${previousHash}|${RULEPACK_VERSION}|${canonicalJson(AI_LIFECYCLE_CATALOG)}`);
}

export function resolveEnforcementGate(asOfIsoUtc: string): {
  readonly as_of_date_utc: string;
  readonly enforcement_phase: EnforcementGatePhase;
  readonly days_until_full_enforcement: number;
} {
  const parsedMs = Date.parse(asOfIsoUtc);
  if (!Number.isFinite(parsedMs)) throw new Error("as_of_iso_utc must be a valid ISO 8601 UTC timestamp.");
  const cmMs = Date.parse(AI_LIFECYCLE_CATALOG.enforcement_gates.CONSENT_MANAGERS_2026_11_13);
  const fullMs = Date.parse(AI_LIFECYCLE_CATALOG.enforcement_gates.FULL_ENFORCEMENT_2027_05_13);
  const enforcement_phase: EnforcementGatePhase =
    parsedMs >= fullMs ? "FULL_ENFORCEMENT_ACTIVE" : parsedMs >= cmMs ? "CONSENT_MANAGER_WINDOW" : "PRE_ENFORCEMENT_BOARD_ACTIVE";
  const days_until_full_enforcement = Math.max(0, Math.ceil((fullMs - parsedMs) / 86_400_000));
  return { as_of_date_utc: new Date(parsedMs).toISOString(), enforcement_phase, days_until_full_enforcement };
}

type RuleCheck = { readonly ruleId: string; readonly applicable: boolean; readonly gap: boolean };

function buildRuleChecks(input: AiLifecycleComplianceInput): readonly RuleCheck[] {
  const needsGuardianFlow = input.processes_minor_under_18 || input.processes_person_with_disability;
  const guardianGap =
    (needsGuardianFlow && !input.has_verifiable_guardian_consent) ||
    (input.processes_minor_under_18 && input.performs_minor_tracking_or_targeted_ads);
  const handlesSgi = input.generates_or_hosts_synthetic_media_sgi === true;
  const sgiGap = handlesSgi && (!input.has_sgi_labelling_and_traceable_metadata || !input.supports_3h_unlawful_sgi_takedown);
  const sdfTraining = input.is_significant_data_fiduciary && input.uses_personal_data_for_ai_training;
  const sdfTransfer = input.is_significant_data_fiduciary && input.transfers_data_outside_india;

  return [
    { ruleId: "AI-01", applicable: true, gap: !input.has_reasonable_security_safeguards },
    { ruleId: "AI-02", applicable: input.uses_personal_data_for_ai_training, gap: input.uses_personal_data_for_ai_training && !input.training_data_made_public_by_principal_or_law },
    { ruleId: "AI-03", applicable: sdfTraining, gap: sdfTraining && !input.has_sdf_algorithmic_due_diligence },
    { ruleId: "AI-04", applicable: needsGuardianFlow, gap: guardianGap },
    { ruleId: "AI-05", applicable: handlesSgi, gap: sgiGap },
    { ruleId: "CB-01", applicable: input.transfers_data_outside_india, gap: input.transfers_data_outside_india && input.destination_on_sec16_blacklist },
    { ruleId: "CB-02", applicable: input.transfers_data_outside_india, gap: input.transfers_data_outside_india && !input.meets_rule15_foreign_state_conditions },
    { ruleId: "CB-03", applicable: sdfTransfer, gap: sdfTransfer && !input.complies_rule13_4_localization_directives },
    { ruleId: "SDF-01", applicable: input.is_significant_data_fiduciary, gap: input.is_significant_data_fiduciary && !input.has_sdf_dpia_and_audit },
    { ruleId: "GRV-01", applicable: true, gap: input.grievance_redressal_sla_days > 90 },
  ];
}

function buildCitations(input: AiLifecycleComplianceInput): readonly GazetteCitation[] {
  const { instruments } = AI_LIFECYCLE_CATALOG;
  const list: GazetteCitation[] = [
    makeCitation(instruments.COMMENCEMENT_GSR_843E, "Phased Commencement (2025-11-13 / 2026-11-13 / 2027-05-13)"),
    makeCitation(instruments.DPDP_RULES_GSR_846E, "Rules 3, 4, 6, 7, 8, 10, 13(1)-(4), 14, 15"),
    makeCitation(instruments.CORRIGENDUM_GSR_892E, "DPDP Rules 2025 Corrigendum"),
    makeCitation(instruments.SO_5458E, "Sec 9(1) & Sec 10(2)(c)(ii) Removal of Difficulties"),
  ];
  if (input.generates_or_hosts_synthetic_media_sgi === true) {
    list.push(makeCitation(instruments.IT_RULES_SGI_GSR_120E, "SGI Labelling, Metadata & 3h Takedown"));
  }
  if (input.active_breach_suspected === true) {
    list.push(makeCitation(instruments.CERT_IN_2022, "Clause 2(iv) 6h Breach & Sec 70B(7) INR 1 Cr"));
  }
  if (input.eu_market_exposure === true) {
    list.push(makeCitation(instruments.EU_AI_ACT_CROSSWALK, "Arts. 10, 50, 73 Foreign Crosswalk"));
    list.push(makeCitation(instruments.EU_DIGITAL_OMNIBUS_2026_1744, "High-Risk Deferrals (Dec 2027 / Aug 2028)"));
  }
  return list;
}

export function evaluateAiLifecycleCompliance(
  input: AiLifecycleComplianceInput,
): StatuteEnvelope<AiLifecycleComplianceResult> {
  if (!Number.isInteger(input.grievance_redressal_sla_days) || input.grievance_redressal_sla_days < 1) {
    throw new Error("grievance_redressal_sla_days must be a positive integer.");
  }
  const gate = resolveEnforcementGate(input.as_of_iso_utc);
  const ruleById = new Map<string, AiRuleDescriptor>(AI_LIFECYCLE_CATALOG.rules.map((r) => [r.id, r]));
  const applicable_obligations: ApplicableObligationItem[] = [];
  const unmet_gaps: UnmetGapItem[] = [];

  const headCaps = new Map<string, number>();
  for (const check of buildRuleChecks(input)) {
    if (!check.applicable) continue;
    const rule = ruleById.get(check.ruleId);
    if (!rule) continue;
    applicable_obligations.push({
      rule_id: rule.id, title: rule.title, gazette_ref: rule.gazette_ref,
      section_or_rule: rule.section_or_rule, grounding_basis: rule.grounding_basis,
      status: check.gap ? "GAP" : "COMPLIANT",
    });
    if (check.gap) {
      headCaps.set(rule.penalty_tier, Math.max(headCaps.get(rule.penalty_tier) ?? 0, rule.max_penalty_inr));
      unmet_gaps.push({
        rule_id: rule.id, title: rule.title, severity: rule.severity_on_gap,
        gazette_ref: rule.gazette_ref, section_or_rule: rule.section_or_rule,
        grounding_basis: rule.grounding_basis, max_penalty_inr: rule.max_penalty_inr, remediation: rule.remediation,
      });
    }
  }

  const headValues = Array.from(headCaps.values());
  return wrapEnvelope(buildCitations(input), {
    as_of_date_utc: gate.as_of_date_utc,
    enforcement_phase: gate.enforcement_phase,
    days_until_full_enforcement: gate.days_until_full_enforcement,
    blocked: unmet_gaps.some((g) => g.severity === "HARD_BLOCK"),
    safe_harbor_at_risk: unmet_gaps.some((g) => g.rule_id === "AI-05"),
    max_single_head_exposure_inr: headValues.length > 0 ? Math.max(...headValues) : 0,
    cumulative_exposure_inr: headValues.reduce((sum, val) => sum + val, 0),
    applicable_obligations,
    unmet_gaps,
    breach_clocks_active: input.active_breach_suspected === true ? AI_LIFECYCLE_CATALOG.breach_clocks : [],
    eu_crosswalk_deltas: input.eu_market_exposure === true ? AI_LIFECYCLE_CATALOG.eu_ai_act_crosswalk : [],
    provenance: { genesis_anchor: GENESIS_RULEPACK_ANCHOR, catalog_provenance_sha256: computeRulepackProvenanceHash() },
  });
}
