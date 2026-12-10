import { describe, expect, it } from "vitest";
import { type DpdpPrelaunchInput, evaluateDpdpPrelaunch } from "../src/domain/dpdpPrelaunchRules.js";

const COMPLIANT_STARTUP_INPUT: DpdpPrelaunchInput = {
  stack: "cloudflare-d1",
  is_third_schedule_large_platform: false,
  fourth_schedule_child_exempt: false,
  has_itemized_notice: true,
  has_consent_withdrawal_flow: true,
  has_grievance_officer: true,
  supports_eighth_schedule_lang: true,
  has_tenant_isolation_rls: true,
  has_encryption_at_rest_transit: true,
  retains_security_logs_1yr: true,
  has_data_backups_continuity: true,
  has_processor_safeguard_contracts: true,
  has_certin_6h_runbook: true,
  has_dpb_72h_webhook: true,
  has_user_breach_template: true,
  has_delete_endpoint: true,
  cascades_delete_to_processors: true,
  sends_48h_pre_erasure_notice: false,
  collects_minor_data: false,
  processes_person_with_disability: false,
  has_age_gate_or_parental_vpc: true,
  has_lawful_guardian_verification: false,
  blocks_minor_tracking_ads: true,
};

describe("BharatStatute statute_dpdp_prelaunch_check golden rules", () => {
  it("passes compliant startup with 0 exposure and treats Rule 8(2) 48h notice as advisory only", () => {
    const env = evaluateDpdpPrelaunch(COMPLIANT_STARTUP_INPUT);
    expect(env.zero_pii_verified).toBe(true);
    expect(env.result.verdict).toBe("PASS");
    expect(env.result.max_single_head_exposure_inr_cr).toBe(0);
    expect(env.result.cumulative_distinct_heads_exposure_inr_cr).toBe(0);
    expect(env.result.cert_in_exposure_inr_cr).toBe(0);
    expect(env.result.triggered_schedule_heads).toEqual([]);
    expect(env.result.findings.some((f) => f.id === "PRE_ERASE_48H_ADVISORY" && f.severity === "ADVISORY")).toBe(true);
    expect(env.result.sec5_notice_scaffold.communication_links_rule_3c.one_click_withdrawal_url).toBe("/privacy/withdraw-consent");
    expect(env.result.rule7_user_breach_template.required_sections.d_user_safety_steps).toContain("rotate credentials");
  });

  it("enforces mandatory >=48h pre-erasure notice (50 Cr HIGH) on Third Schedule platforms", () => {
    const env = evaluateDpdpPrelaunch({
      ...COMPLIANT_STARTUP_INPUT,
      is_third_schedule_large_platform: true,
      sends_48h_pre_erasure_notice: false,
    });
    expect(env.result.verdict).toBe("PASS");
    expect(env.result.max_single_head_exposure_inr_cr).toBe(50);
    expect(env.result.cumulative_distinct_heads_exposure_inr_cr).toBe(50);
    expect(env.result.findings.find((f) => f.id === "PRE_ERASE_48H_THIRD_SCHED")?.grounding_basis).toBe("STATUTORY_TEXT");
  });

  it("deduplicates multiple failures within Sec 8(5) Schedule head to one 250 Cr cap (never 1,250 Cr)", () => {
    const env = evaluateDpdpPrelaunch({
      ...COMPLIANT_STARTUP_INPUT,
      stack: "supabase",
      has_tenant_isolation_rls: false,
      has_encryption_at_rest_transit: false,
      retains_security_logs_1yr: false,
      has_data_backups_continuity: false,
      has_processor_safeguard_contracts: false,
    });
    expect(env.result.verdict).toBe("FAIL_BLOCKED");
    expect(env.result.triggered_schedule_heads).toEqual(["SR1_SEC8_5"]);
    expect(env.result.max_single_head_exposure_inr_cr).toBe(250);
    expect(env.result.cumulative_distinct_heads_exposure_inr_cr).toBe(250);
    const rls = env.result.findings.find((f) => f.id === "PRE_SEC_RLS_ISOLATION");
    expect(rls?.remediation).toContain("ENABLE ROW LEVEL SECURITY");
  });

  it("emits stack-aware D1 tenant_id guidance and sums distinct Schedule heads (250 + 200 + 200 = 650 Cr)", () => {
    const env = evaluateDpdpPrelaunch({
      ...COMPLIANT_STARTUP_INPUT,
      stack: "cloudflare-d1",
      has_tenant_isolation_rls: false,
      has_certin_6h_runbook: false,
      collects_minor_data: true,
      has_age_gate_or_parental_vpc: false,
    });
    expect(env.result.verdict).toBe("FAIL_BLOCKED");
    expect(env.result.triggered_schedule_heads).toEqual(["SR1_SEC8_5", "SR2_SEC8_6", "SR3_SEC9"]);
    expect(env.result.max_single_head_exposure_inr_cr).toBe(250);
    expect(env.result.cumulative_distinct_heads_exposure_inr_cr).toBe(650);
    expect(env.result.cert_in_exposure_inr_cr).toBe(1);
    const rls = env.result.findings.find((f) => f.id === "PRE_SEC_RLS_ISOLATION");
    expect(rls?.remediation).toContain("?1 tenant_id");
  });

  it("enforces Rule 11 lawful guardian verification for disability data and honors Rule 12 Fourth Schedule exemption", () => {
    const pwdFail = evaluateDpdpPrelaunch({
      ...COMPLIANT_STARTUP_INPUT,
      processes_person_with_disability: true,
      has_lawful_guardian_verification: false,
    });
    expect(pwdFail.result.verdict).toBe("FAIL_BLOCKED");
    const pwdFinding = pwdFail.result.findings.find((f) => f.id === "PRE_PWD_GUARDIAN");
    expect(pwdFinding?.rule).toContain("Rule 11");
    expect(pwdFail.result.max_single_head_exposure_inr_cr).toBe(200);

    const fourthSchedExempt = evaluateDpdpPrelaunch({
      ...COMPLIANT_STARTUP_INPUT,
      collects_minor_data: true,
      fourth_schedule_child_exempt: true,
      has_age_gate_or_parental_vpc: false,
      blocks_minor_tracking_ads: false,
    });
    expect(fourthSchedExempt.result.verdict).toBe("PASS");
    expect(fourthSchedExempt.result.max_single_head_exposure_inr_cr).toBe(0);
  });
});
