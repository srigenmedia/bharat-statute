import {
  type ConsentNoticeInput,
  type ConsentNoticeResult,
  type ConsentViolation,
  type StatuteEnvelope,
  makeCitation,
  wrapEnvelope,
} from "./types.js";

const EIGHTH_SCHEDULE_LANGUAGES: readonly string[] = [
  "assamese", "bengali", "bodo", "dogri", "gujarati", "hindi", "kannada",
  "kashmiri", "konkani", "maithili", "malayalam", "manipuri", "marathi",
  "nepali", "odia", "punjabi", "sanskrit", "santali", "sindhi", "tamil",
  "telugu", "urdu",
];

const LANGUAGE_ALIASES: ReadonlyMap<string, string> = new Map([
  ["en", "english"], ["english", "english"], ["hi", "hindi"], ["bn", "bengali"],
  ["te", "telugu"], ["mr", "marathi"], ["ta", "tamil"], ["ur", "urdu"],
  ["gu", "gujarati"], ["kn", "kannada"], ["ml", "malayalam"], ["or", "odia"],
  ["oriya", "odia"], ["pa", "punjabi"], ["as", "assamese"], ["ks", "kashmiri"],
  ["kok", "konkani"], ["mai", "maithili"], ["mni", "manipuri"], ["ne", "nepali"],
  ["sa", "sanskrit"], ["sat", "santali"], ["sd", "sindhi"], ["brx", "bodo"],
  ["doi", "dogri"],
]);

function normalizeLanguages(langs: readonly string[]): {
  hasEnglish: boolean;
  eighthMatched: readonly string[];
} {
  let hasEnglish = false;
  const matchedSet = new Set<string>();
  for (const raw of langs) {
    const key = raw.trim().toLowerCase();
    const canonical = LANGUAGE_ALIASES.get(key) ?? key;
    if (canonical === "english") hasEnglish = true;
    else if (EIGHTH_SCHEDULE_LANGUAGES.includes(canonical)) matchedSet.add(canonical);
  }
  return { hasEnglish, eighthMatched: Array.from(matchedSet).sort() };
}

export function validateConsentNotice(input: ConsentNoticeInput): StatuteEnvelope<ConsentNoticeResult> {
  const violations: ConsentViolation[] = [];
  const remediations: string[] = [];
  let score = 100;
  let maxPenaltyCrore = 0;

  const pushViolation = (
    v: ConsentViolation,
    remediation: string,
    penaltyDeduct: number,
    exposureCrore: number,
  ): void => {
    violations.push(v);
    remediations.push(remediation);
    score -= penaltyDeduct;
    maxPenaltyCrore = Math.max(maxPenaltyCrore, exposureCrore);
  };

  const { hasEnglish, eighthMatched } = normalizeLanguages(input.languages_provided);

  if (input.bundled_with_unrelated_terms) {
    pushViolation(
      { code: "BUNDLED_CONSENT", severity: "HIGH", section_or_rule: "DPDP Act Section 5(1) / Rule 3(a)", message: "Consent notice must be presented independently and clearly, not bundled with unrelated terms." },
      "Separate the DPDP consent notice from general Terms of Service or marketing clauses.",
      20,
      50,
    );
  }
  if (input.itemized_personal_data_categories.filter((s) => s.trim().length > 0).length === 0) {
    pushViolation(
      { code: "MISSING_DATA_CATEGORIES", severity: "HIGH", section_or_rule: "DPDP Act Section 5(1)(i) / Rule 3(b)(i)", message: "Notice must provide an itemized description of personal data categories collected." },
      "Enumerate every personal data category collected in plain language.",
      15,
      50,
    );
  }
  if (input.specific_purposes.filter((s) => s.trim().length > 0).length === 0) {
    pushViolation(
      { code: "MISSING_SPECIFIC_PURPOSES", severity: "HIGH", section_or_rule: "DPDP Act Section 5(1)(i) / Rule 3(b)(ii)", message: "Notice must enumerate specific purposes and corresponding goods or services." },
      "Map each personal data category to a specific processing purpose.",
      15,
      50,
    );
  }
  if (!input.withdrawal_mechanism_as_easy_as_grant) {
    pushViolation(
      { code: "ASYMMETRIC_WITHDRAWAL", severity: "HIGH", section_or_rule: "DPDP Act Section 6(4) / Rule 3(c)(i)", message: "Consent withdrawal mechanism must be as easy as the mechanism used to give consent." },
      "Provide a one-tap or parity consent withdrawal link directly in the notice & account settings.",
      15,
      50,
    );
  }
  if (!input.grievance_redressal_contact_present) {
    pushViolation(
      { code: "MISSING_GRIEVANCE_CONTACT", severity: "MEDIUM", section_or_rule: "DPDP Act Section 5(1)(ii) / Rule 3(c)(ii)", message: "Notice must disclose DPO or grievance redressal contact details." },
      "Add the Grievance Officer / DPO email or portal contact link.",
      10,
      50,
    );
  }
  if (!input.dpbi_complaint_right_disclosed) {
    pushViolation(
      { code: "MISSING_DPBI_COMPLAINT_RIGHT", severity: "MEDIUM", section_or_rule: "DPDP Act Section 5(1)(iii) / Rule 3(c)(iii)", message: "Notice must disclose the Data Principal's right to make a complaint to the DPBI." },
      "Include explicit notice of the right to file a complaint with the Data Protection Board of India.",
      10,
      50,
    );
  }
  if (!hasEnglish && eighthMatched.length === 0) {
    pushViolation(
      { code: "NO_EIGHTH_SCHEDULE_OR_ENGLISH", severity: "HIGH", section_or_rule: "DPDP Act Section 5(3) / Rule 5", message: "Notice must be available in English or at least one Eighth Schedule language." },
      "Publish notice in English and supported Eighth Schedule Indian languages.",
      15,
      50,
    );
  } else if (eighthMatched.length === 0) {
    remediations.push("Consider adding Eighth Schedule regional languages matching user demographics (22 languages total).");
  }
  if (input.targets_under_18 && !input.verifiable_parental_consent_flow) {
    pushViolation(
      { code: "MISSING_VERIFIABLE_PARENTAL_CONSENT", severity: "CRITICAL", section_or_rule: "DPDP Act Section 9(1) (S.O. 5458(E)) / Rule 10(1)", message: "Processing data of under-18 children without verifiable parental consent triggers INR 200 Crore penalty exposure." },
      "Implement Rule 10(1) verifiable parental consent (DigiLocker / Govt-backed token or verified adult fiduciary check) before collecting child data.",
      40,
      200,
    );
  }
  if (input.targets_person_with_disability && !input.verifiable_lawful_guardian_consent_flow) {
    pushViolation(
      { code: "MISSING_LAWFUL_GUARDIAN_CONSENT", severity: "CRITICAL", section_or_rule: "DPDP Act Section 9(1) (S.O. 5458(E)) / Rule 10(2)", message: "Processing personal data of a person with disability without verifiable lawful guardian consent triggers INR 200 Crore penalty exposure." },
      "Implement Rule 10(2) lawful guardian verification (court / designated authority under RPwD Act or National Trust Act) before collecting disability principal data.",
      40,
      200,
    );
  }

  const result: ConsentNoticeResult = {
    compliant: violations.length === 0,
    score_0_100: Math.max(0, Math.min(100, score)),
    max_penalty_exposure_inr_crore: maxPenaltyCrore,
    max_penalty_exposure_label: maxPenaltyCrore > 0 ? `INR ${maxPenaltyCrore} Crore` : "INR 0 Crore (Compliant)",
    eighth_schedule_languages_matched: eighthMatched,
    violations,
    remediation_steps: remediations,
  };

  return wrapEnvelope(
    [
      makeCitation("Digital Personal Data Protection Act, 2023", "Sections 5, 6, 9 & Third Schedule"),
      makeCitation("S.O. 5458(E) (DPDP Removal of Difficulties Order, 2026)", "Section 9(1) guardian consent clarification (05.10.2026)"),
      makeCitation("G.S.R. 846(E) (DPDP Rules 2025)", "Rules 3, 5 & 10(1)-(2)"),
    ],
    result,
  );
}
