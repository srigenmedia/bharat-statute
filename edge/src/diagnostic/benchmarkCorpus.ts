export type CohortBenchmarkRank = {
  readonly cohort_label: string;
  readonly audited_utc: string;
  readonly sample_size: number;
  readonly median_score: number;
  readonly p25_score: number;
  readonly p75_score: number;
  readonly p90_score: number;
  readonly percentile_rank: number;
  readonly peers_beaten_count: number;
};

export const INDIA_BENCHMARK_COHORT = Object.freeze({
  cohort_label: "Indian FinTech & SaaS Public Privacy Policies",
  audited_utc: "2026-12-01",
  sample_size: 19,
  sorted_scores: Object.freeze([15, 17, 47, 47, 49, 51, 55, 59, 59, 59, 59, 61, 63, 63, 68, 73, 80, 85, 90] as const),
  median_score: 59,
  p25_score: 49,
  p75_score: 68,
  p90_score: 85,
  adoption_pct: Object.freeze({
    itemized_data_categories: 89,
    withdrawal_consent_right: 89,
    grievance_officer_contact: 79,
    dpdp_or_dpbi_disclosure: 47,
    children_or_parental_clause: 63,
    cert_in_6h_reference: 0,
    dpbi_72h_breach_notice: 21,
    retention_schedule_disclosed: 84,
    hsts_transport_enforced: 89,
    regional_language_signal: 0,
  } as const),
});

export type BenchmarkControlId = keyof typeof INDIA_BENCHMARK_COHORT.adoption_pct;

export function computeCohortRank(score: number): CohortBenchmarkRank {
  const scores = INDIA_BENCHMARK_COHORT.sorted_scores;
  const below = scores.filter((s) => s < score).length;
  const equal = scores.filter((s) => s === score).length;
  const percentile = Math.max(1, Math.min(99, Math.round(((below + 0.5 * equal) / INDIA_BENCHMARK_COHORT.sample_size) * 100)));
  return {
    cohort_label: INDIA_BENCHMARK_COHORT.cohort_label,
    audited_utc: INDIA_BENCHMARK_COHORT.audited_utc,
    sample_size: INDIA_BENCHMARK_COHORT.sample_size,
    median_score: INDIA_BENCHMARK_COHORT.median_score,
    p25_score: INDIA_BENCHMARK_COHORT.p25_score,
    p75_score: INDIA_BENCHMARK_COHORT.p75_score,
    p90_score: INDIA_BENCHMARK_COHORT.p90_score,
    percentile_rank: percentile,
    peers_beaten_count: below,
  };
}
