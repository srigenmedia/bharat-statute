import {
  type BenchmarkControlId,
  type CohortBenchmarkRank,
  computeCohortRank,
  INDIA_BENCHMARK_COHORT,
} from "./benchmarkCorpus.js";

export type BenchmarkSeverity = "CRITICAL" | "HIGH" | "MEDIUM";

export type BenchmarkControlResult = {
  readonly id: BenchmarkControlId;
  readonly label: string;
  readonly weight: number;
  readonly detected: boolean;
  readonly peer_adoption_pct: number;
};

export type RedactedBenchmarkGap = {
  readonly code: string;
  readonly severity: BenchmarkSeverity;
  readonly headline: string;
};

export type PolicyAnalysisResult = {
  readonly benchmark_score_0_100: number;
  readonly risk_tier: "CRITICAL" | "HIGH" | "MODERATE" | "LEADING";
  readonly max_statutory_penalty_inr_crore: 250 | 200 | 50;
  readonly text_chars_analyzed: number;
  readonly cohort_benchmark: CohortBenchmarkRank;
  readonly controls: readonly BenchmarkControlResult[];
  readonly gap_summary: { readonly total: number; readonly critical: number; readonly high: number; readonly medium: number };
  readonly sample_gap: (RedactedBenchmarkGap & { readonly details_locked: true }) | null;
  readonly locked_gaps_count: number;
};

type ControlRule = {
  readonly id: BenchmarkControlId;
  readonly label: string;
  readonly weight: number;
  readonly severity: BenchmarkSeverity;
  readonly headline: string;
  readonly pattern?: RegExp;
  readonly checkHeader?: boolean;
};

const CONTROL_RULES: readonly ControlRule[] = [
  {
    id: "dpdp_or_dpbi_disclosure",
    label: "DPDP Act / DPBI Right Reference",
    weight: 14,
    severity: "CRITICAL",
    headline: "No observable DPDP Act or DPBI complaint-right reference",
    pattern: /data\s+protection\s+board|\bdpbi\b|\bdpdp\b|digital\s+personal\s+data\s+protection/i,
  },
  {
    id: "grievance_officer_contact",
    label: "Grievance Officer / DPO Disclosure",
    weight: 12,
    severity: "CRITICAL",
    headline: "Missing Grievance Officer or DPO contact disclosure",
    pattern: /grievance\s+(redressal\s+)?officer|data\s+protection\s+officer|\bdpo\b|nodal\s+(grievance\s+)?officer|grievance@|dpo@/i,
  },
  {
    id: "dpbi_72h_breach_notice",
    label: "72-Hour Breach Notification Clause",
    weight: 12,
    severity: "CRITICAL",
    headline: "Missing 72-hour data breach intimation disclosure",
    pattern: /72\s*hours?.*(breach|notify|report|authority|board)|rule\s*7|data\s+breach\s+notification|intimat(e|ion)\s+.*breach/i,
  },
  {
    id: "children_or_parental_clause",
    label: "Children / Under-18 Parental Clause",
    weight: 10,
    severity: "CRITICAL",
    headline: "Missing children & verifiable parental consent disclosure",
    pattern: /verifiable\s+parental\s+consent|parental\s+consent|under\s+(the\s+age\s+of\s+)?18|children.{0,2}s\s+(privacy|data)|minor(s)?\b/i,
  },
  {
    id: "itemized_data_categories",
    label: "Itemized Personal Data Categories",
    weight: 12,
    severity: "HIGH",
    headline: "Missing clear itemized personal data collection disclosure",
    pattern: /categories\s+of\s+(personal\s+)?data|information\s+(we|that\s+we)\s+collect|personal\s+(data|information)\s+(we\s+)?collect|types\s+of\s+(personal\s+)?(data|information)/i,
  },
  {
    id: "withdrawal_consent_right",
    label: "Consent Withdrawal Mechanism",
    weight: 12,
    severity: "HIGH",
    headline: "Consent withdrawal path not clearly disclosed",
    pattern: /withdraw\s+(your\s+|their\s+)?consent|revok(e|ing)\s+(your\s+)?consent|right\s+to\s+withdraw|opt[\s-]out/i,
  },
  {
    id: "cert_in_6h_reference",
    label: "CERT-In 6-Hour Incident Reference",
    weight: 10,
    severity: "HIGH",
    headline: "No observable 6-hour cyber incident reporting commitment",
    pattern: /cert[\s-]in|computer\s+emergency\s+response\s+team|6\s*hours?.*(incident|breach|report)/i,
  },
  {
    id: "retention_schedule_disclosed",
    label: "Data Retention Schedule",
    weight: 8,
    severity: "MEDIUM",
    headline: "Missing data retention duration disclosure",
    pattern: /365\s*days|retention\s+(period|policy|schedule)|retain\s+(your\s+)?(personal\s+)?(data|information)/i,
  },
  {
    id: "hsts_transport_enforced",
    label: "HSTS Transport Security Header",
    weight: 5,
    severity: "MEDIUM",
    headline: "Strict-Transport-Security (HSTS) header not enforced",
    checkHeader: true,
  },
  {
    id: "regional_language_signal",
    label: "Regional Indian Language Availability",
    weight: 5,
    severity: "MEDIUM",
    headline: "No observable Indian regional-language notice availability",
    pattern: /eighth\s+schedule|regional\s+language|22\s+languages|\b(hindi|tamil|telugu|kannada|marathi|bengali|gujarati|malayalam|punjabi|odia)\b/i,
  },
];

const SEV_RANK: Readonly<Record<BenchmarkSeverity, number>> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };

export function extractPolicyText(rawHtml: string): string {
  return rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function isLikelyBotWallOrEmpty(text: string): boolean {
  if (text.length < 1200) return true;
  if (/just a moment|enable javascript and cookies|checking your browser|access denied/i.test(text)) return true;
  return !/privacy\s+policy|personal\s+(data|information)/i.test(text);
}

export function analyzePublicPolicy(text: string, hasHstsHeader: boolean): PolicyAnalysisResult {
  let score = 0;
  const controls: BenchmarkControlResult[] = [];
  const missing: RedactedBenchmarkGap[] = [];

  for (const rule of CONTROL_RULES) {
    const detected = rule.checkHeader ? hasHstsHeader : Boolean(rule.pattern?.test(text));
    if (detected) score += rule.weight;
    else missing.push({ code: rule.id.toUpperCase(), severity: rule.severity, headline: rule.headline });
    controls.push({
      id: rule.id,
      label: rule.label,
      weight: rule.weight,
      detected,
      peer_adoption_pct: INDIA_BENCHMARK_COHORT.adoption_pct[rule.id],
    });
  }

  const missingIds = new Set(missing.map((g) => g.code));
  const sortedMissing = [...missing].sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity]);
  const topGap = sortedMissing[0] ?? null;
  const riskTier: PolicyAnalysisResult["risk_tier"] =
    score < 45 ? "CRITICAL" : score < 60 ? "HIGH" : score < 75 ? "MODERATE" : "LEADING";
  const maxPenalty: 250 | 200 | 50 =
    missingIds.has("DPBI_72H_BREACH_NOTICE") || missingIds.has("RETENTION_SCHEDULE_DISCLOSED")
      ? 250
      : missingIds.has("CHILDREN_OR_PARENTAL_CLAUSE") ||
          missingIds.has("GRIEVANCE_OFFICER_CONTACT") ||
          missingIds.has("DPDP_OR_DPBI_DISCLOSURE")
        ? 200
        : 50;

  return {
    benchmark_score_0_100: score,
    risk_tier: riskTier,
    max_statutory_penalty_inr_crore: maxPenalty,
    text_chars_analyzed: text.length,
    cohort_benchmark: computeCohortRank(score),
    controls,
    gap_summary: {
      total: sortedMissing.length,
      critical: sortedMissing.filter((g) => g.severity === "CRITICAL").length,
      high: sortedMissing.filter((g) => g.severity === "HIGH").length,
      medium: sortedMissing.filter((g) => g.severity === "MEDIUM").length,
    },
    sample_gap: topGap ? { ...topGap, details_locked: true } : null,
    locked_gaps_count: Math.max(0, sortedMissing.length - (topGap ? 1 : 0)),
  };
}
