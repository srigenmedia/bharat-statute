---
name: bharatstatute-git-stack-harvester
description: Searches public GitHub repos & orgs for India SaaS/AI/FinTech stacks needing RLS pre-launch gates and DPDP/SGI compliance. Supports --selftest.
tier: S
selftest: true
---
# GitHub Stack & Pre-Launch Gap Harvester

## Execution Steps
1. Call GitHub REST Search API (`/search/repositories` and `/search/users?q=location:India+type:org`) respecting `X-RateLimit-Remaining`.
2. Inspect public metadata & dependency files (`package.json`, `requirements.txt`, `wrangler.toml`, `supabase/config.toml`).
3. Score lead fit (`0-100`):
   - `+30`: Active commit within last 90 days + verified corporate website URL in org profile.
   - `+25`: Uses `supabase`, `firebase`, `mongodb`, `cloudflare-d1`, or `prisma` (Pre-Launch DB/RLS gate candidate).
   - `+25`: Uses `openai`, `@google/genai`, `langchain`, or `diffusers` (MeitY G.S.R. 120(E) SGI candidate).
   - `+20`: Uses `razorpay`, `cashfree`, `stripe`, or `paypal` (CERT-In / FEMA Unified EDF candidate).
4. Emit normalized JSONL record with `org_name`, `domain`, `sector_id`, `repo_signals`, `gap_codes`, `fit_score`, and `diagnostic_url`.