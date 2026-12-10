import { describe, expect, it } from "vitest";
import {
  AI_LIFECYCLE_CATALOG,
  GENESIS_RULEPACK_ANCHOR,
  PARKED_RULEPACK_VERSION,
} from "../src/domain/aiLifecycleCatalog.js";
import {
  type AiLifecycleComplianceInput,
  computeRulepackProvenanceHash,
  evaluateAiLifecycleCompliance,
} from "../src/domain/aiLifecycleRules.js";
import { RULEPACK_VERSION, canonicalJson, sha256Hex } from "../src/domain/types.js";
import { handleStatuteRestRoute } from "../edge/src/statuteRestRoutes.js";
import { type TokenVerifier } from "../edge/src/auth/oauthGuard.js";

const BASE_COMPLIANT_INPUT: AiLifecycleComplianceInput = {
  as_of_iso_utc: "2026-12-10T06:00:00Z",
  is_significant_data_fiduciary: false,
  uses_personal_data_for_ai_training: true,
  training_data_made_public_by_principal_or_law: true,
  has_reasonable_security_safeguards: true,
  processes_minor_under_18: true,
  processes_person_with_disability: true,
  has_verifiable_guardian_consent: true,
  performs_minor_tracking_or_targeted_ads: false,
  transfers_data_outside_india: true,
  destination_on_sec16_blacklist: false,
  meets_rule15_foreign_state_conditions: true,
  complies_rule13_4_localization_directives: true,
  has_sdf_algorithmic_due_diligence: true,
  has_sdf_dpia_and_audit: true,
  grievance_redressal_sla_days: 30,
  generates_or_hosts_synthetic_media_sgi: true,
  has_sgi_labelling_and_traceable_metadata: true,
  supports_3h_unlawful_sgi_takedown: true,
};

const DUMMY_VERIFIER: TokenVerifier = {
  verify: async () => ({ ok: false, status: 401, error: "UNAUTHORIZED" }),
};
const EMPTY_ENV = { STATUTE_DB: {} as never };

describe("BharatStatute parked AI lifecycle & Gazette rulepack upgrade", () => {
  it("pins verified Gazette dates, negative status, and GENESIS_0000 provenance", () => {
    expect(PARKED_RULEPACK_VERSION).toBe("2026.12.10-dpdp2025-gsr120e-gsr843e-gsr892e-so5458e-fema2026");
    expect(AI_LIFECYCLE_CATALOG.instruments.CORRIGENDUM_GSR_892E).toContain("11 Dec 2025");
    expect(AI_LIFECYCLE_CATALOG.instruments.CORRIGENDUM_GSR_892E).not.toContain("only 10 Dec 2025");
    expect(AI_LIFECYCLE_CATALOG.instruments.COMMENCEMENT_GSR_843E).toContain("13 Nov 2025");
    expect(AI_LIFECYCLE_CATALOG.instruments.IT_RULES_SGI_GSR_120E).toContain("10 Feb 2026");
    expect(AI_LIFECYCLE_CATALOG.instruments.IT_RULES_SGI_GSR_120E).toContain("20 Feb 2026");
    expect(AI_LIFECYCLE_CATALOG.instruments.SO_5458E).toContain("05 Oct 2026");
    expect(AI_LIFECYCLE_CATALOG.instruments.EU_DIGITAL_OMNIBUS_2026_1744).toContain("27 Jul 2026");
    expect(AI_LIFECYCLE_CATALOG.penalty_tiers_inr.CERT_IN_SEC_70B_7).toBe(10_000_000);
    expect(AI_LIFECYCLE_CATALOG.gazette_status_as_of_2026_12_10.sdf_notified_count).toBe(0);
    expect(AI_LIFECYCLE_CATALOG.gazette_status_as_of_2026_12_10.sec16_restricted_countries_count).toBe(0);
    for (const rule of AI_LIFECYCLE_CATALOG.rules) {
      expect(["STATUTORY_TEXT", "OPERATIONAL_INTERPRETATION", "FOREIGN_CROSSWALK"]).toContain(rule.grounding_basis);
    }
    expect(computeRulepackProvenanceHash(GENESIS_RULEPACK_ANCHOR)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("reports 0 exposure and unblocked status for compliant fiduciary with minor/SGI controls", () => {
    const env = evaluateAiLifecycleCompliance(BASE_COMPLIANT_INPUT);
    expect(env.rulepack_version).toBe(RULEPACK_VERSION);
    expect(env.result.enforcement_phase).toBe("CONSENT_MANAGER_WINDOW");
    expect(env.result.blocked).toBe(false);
    expect(env.result.safe_harbor_at_risk).toBe(false);
    expect(env.result.cumulative_exposure_inr).toBe(0);
    expect(env.result.unmet_gaps).toHaveLength(0);
    const ids = env.result.applicable_obligations.map((o) => o.rule_id);
    expect(ids).toContain("AI-01");
    expect(ids).toContain("AI-04");
    expect(ids).toContain("AI-05");
    expect(ids).toContain("GRV-01");
  });

  it("hard-blocks missing guardian consent or minor tracking on AI-04 (INR 200 Cr)", () => {
    const noConsent = evaluateAiLifecycleCompliance({ ...BASE_COMPLIANT_INPUT, has_verifiable_guardian_consent: false });
    expect(noConsent.result.blocked).toBe(true);
    expect(noConsent.result.unmet_gaps.map((g) => g.rule_id)).toEqual(["AI-04"]);
    expect(noConsent.result.cumulative_exposure_inr).toBe(2_000_000_000);

    const trackedMinor = evaluateAiLifecycleCompliance({
      ...BASE_COMPLIANT_INPUT,
      performs_minor_tracking_or_targeted_ads: true,
    });
    expect(trackedMinor.result.blocked).toBe(true);
    expect(trackedMinor.result.unmet_gaps.map((g) => g.rule_id)).toEqual(["AI-04"]);
    expect(trackedMinor.result.cumulative_exposure_inr).toBe(2_000_000_000);
  });

  it("flags G.S.R. 120(E) SGI labelling/3h takedown failures with Sec 79 safe_harbor_at_risk", () => {
    const sgiFail = evaluateAiLifecycleCompliance({
      ...BASE_COMPLIANT_INPUT,
      supports_3h_unlawful_sgi_takedown: false,
    });
    expect(sgiFail.result.blocked).toBe(true);
    expect(sgiFail.result.safe_harbor_at_risk).toBe(true);
    expect(sgiFail.result.unmet_gaps.map((g) => g.rule_id)).toEqual(["AI-05"]);
  });

  it("captures SDF, cross-border, 4 breach clocks, and Digital Omnibus EU crosswalk", () => {
    const nonCompliant = evaluateAiLifecycleCompliance({
      as_of_iso_utc: "2027-06-01T00:00:00Z",
      is_significant_data_fiduciary: true,
      uses_personal_data_for_ai_training: true,
      training_data_made_public_by_principal_or_law: false,
      has_reasonable_security_safeguards: false,
      processes_minor_under_18: true,
      processes_person_with_disability: false,
      has_verifiable_guardian_consent: false,
      performs_minor_tracking_or_targeted_ads: true,
      transfers_data_outside_india: true,
      destination_on_sec16_blacklist: true,
      meets_rule15_foreign_state_conditions: false,
      complies_rule13_4_localization_directives: false,
      has_sdf_algorithmic_due_diligence: false,
      has_sdf_dpia_and_audit: false,
      grievance_redressal_sla_days: 120,
      generates_or_hosts_synthetic_media_sgi: true,
      has_sgi_labelling_and_traceable_metadata: false,
      supports_3h_unlawful_sgi_takedown: false,
      active_breach_suspected: true,
      eu_market_exposure: true,
    });
    expect(nonCompliant.result.enforcement_phase).toBe("FULL_ENFORCEMENT_ACTIVE");
    expect(nonCompliant.result.blocked).toBe(true);
    expect(nonCompliant.result.safe_harbor_at_risk).toBe(true);
    expect(nonCompliant.result.unmet_gaps).toHaveLength(10);
    expect(nonCompliant.result.max_single_head_exposure_inr).toBe(2_500_000_000);
    expect(nonCompliant.result.cumulative_exposure_inr).toBe(6_500_000_000);
    expect(nonCompliant.result.breach_clocks_active).toHaveLength(4);
    expect(nonCompliant.result.eu_crosswalk_deltas).toHaveLength(4);
    expect(nonCompliant.result.eu_crosswalk_deltas[1]?.eu_ai_act_ref).toContain("02 Dec 2027");
  });

  it("preserves backward-compatible /api/v1/verify-receipt across legacy 2026.12.03 receipts", async () => {
    const legacyPayload = {
      rulepack_version: "2026.12.03-dpdp2025-so5458e-fema2026",
      gazette_citations: [{ gazette_ref: "G.S.R. 846(E)", section_or_rule: "Sec 8(5)", citation_sha256: "a".repeat(64) }],
      result: { compliant: true },
    };
    const legacySha = sha256Hex(canonicalJson(legacyPayload));
    const req = new Request("https://statute.srigenmedia.com/api/v1/verify-receipt", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ payload: legacyPayload, determination_sha256: legacySha }),
    });
    const res = await handleStatuteRestRoute(req, EMPTY_ENV, "2026-12-10T06:00:00Z", DUMMY_VERIFIER);
    expect(res?.status).toBe(200);
    const body = (await res?.json()) as { verified: boolean };
    expect(body.verified).toBe(true);

    const rulepackRes = await handleStatuteRestRoute(
      new Request("https://statute.srigenmedia.com/api/v1/rulepack"),
      EMPTY_ENV,
      "2026-12-10T06:00:00Z",
      DUMMY_VERIFIER,
    );
    expect(rulepackRes?.status).toBe(200);
    const rp = (await rulepackRes?.json()) as {
      rulepack_version: string;
      genesis_anchor: string;
      catalog_provenance_sha256: string;
      tools: readonly { name: string }[];
    };
    expect(rp.rulepack_version).toBe(RULEPACK_VERSION);
    expect(rp.genesis_anchor).toBe(GENESIS_RULEPACK_ANCHOR);
    expect(rp.catalog_provenance_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(rp.tools).toHaveLength(6);
  });
});
