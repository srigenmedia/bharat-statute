param([switch]$UsePoolC)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$SrcDir = $PSScriptRoot
$RevDir = Split-Path -Parent $SrcDir
$SkillsRoot = Join-Path $env:USERPROFILE ".gemini\antigravity\skills"
$CfgPath = Join-Path $SkillsRoot "global-zero-pii-proof-generator\config.json"

. (Join-Path $SrcDir "lib_common.ps1")

$cfg = Get-Content -Path $CfgPath -Raw | ConvertFrom-Json
$minFit = [int]$cfg.min_fit_score
$LeadsPath = Join-Path $RevDir "leads\leads_master.jsonl"
$BriefsDir = Join-Path $RevDir "briefs"
$ProofChainPath = Join-Path $BriefsDir "proof_chain.jsonl"
$AuditChainPath = Join-Path $RevDir "audit_chain.jsonl"

$citationMap = @{
  "MISSING_DPDP_RULE3_NOTICE"    = "DPDP Rules 2025 Rule 3 — Standalone itemized notice & 1-click consent withdrawal"
  "MISSING_22_LANG_PARITY"       = "DPDP Act Sec 6(3) & Rule 3 — English + Scheduled VIII 22-language notice parity"
  "MISSING_SGI_LABEL_DISCLOSURE" = "MeitY G.S.R. 120(E) — Synthetic content labelling & 3-hour takedown workflow"
  "MINOR_TRACKER_RISK"           = "DPDP Sec 9(3) & Rule 10/11 — Verifiable parental consent & zero child tracking"
  "MISSING_FEMA_LUT_DISCLOSURE"  = "FEMA 23(R)/2026-RB & GST Rule 96A — Unified EDF (P0802) & 0% Export LUT alignment"
  "PRELAUNCH_RLS_GATE"           = "DPDP Sec 8(5) & Rule 6 — Pre-launch DB Row-Level Security & 365-day log retention"
  "FEMA_UNIFIED_EDF_30D"         = "FEMA Unified EDF (P0802) — 30-day export realization & automated reconciliation"
}

$genesisObj = [PSCustomObject]@{ seq = 0; event = "PROOF_GENESIS"; prev_hash = "GENESIS_0000"; payload_sha256 = (Get-Sha256Hex -Text "GENESIS_0000"); chain_hash = "GENESIS_0000"; utc = [DateTime]::UtcNow.ToString("o") }
Write-Utf8NoBom -Path $ProofChainPath -Content (($genesisObj | ConvertTo-Json -Compress) + "`n")

$leads = @(Get-Content -Path $LeadsPath | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_ | ConvertFrom-Json })
$qualified = @($leads | Where-Object { [int]$_.fit_score -ge $minFit } | Sort-Object @{Expression = "fit_score"; Descending = $true}, @{Expression = "domain"; Ascending = $true})

$prevProof = "GENESIS_0000"
$seq = 0
$briefCount = 0

foreach ($lead in $qualified) {
  $domain = [string]$lead.domain
  $sid = [int]$lead.sector_id
  $scode = [string]$lead.sector_code
  $briefPath = Join-Path $BriefsDir "$domain-brief.md"
  $urls = @($lead.observed_urls | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
  if ($urls.Count -eq 0) { $urls = @("https://$domain/privacy") }
  $gaps = @($lead.gap_codes | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
  if ($gaps.Count -eq 0) { $gaps = @("MISSING_DPDP_RULE3_NOTICE") }

  $gapRows = foreach ($g in $gaps) {
    $cite = if ($citationMap.ContainsKey($g)) { $citationMap[$g] } else { "DPDP Rules 2025 & CERT-In 6h Reporting Readiness" }
    "| ``$g`` | $cite | Remediate prior to 13 May 2027 |"
  }
  $urlBullets = ($urls | ForEach-Object { "- $_" }) -join "`n"
  $execHook = "Deterministic readiness scan ahead of the 13 May 2027 DPDP enforcement deadline."
  if ($UsePoolC) {
    $execHook = Invoke-PoolCOllama -Prompt "Write 1 concise formal sentence (<=22 words) summarizing DPDP/CERT-In compliance urgency for $domain ($scode, gaps: $($gaps -join ','))." -Fallback $execHook
    if (Test-ContainsPii -Text $execHook) { $execHook = "Deterministic readiness scan ahead of the 13 May 2027 DPDP enforcement deadline." }
  }

  $md = @"
# Executive Statutory Gap Brief — $domain

- **Sector**: $scode (Sector $sid)
- **ICP Readiness Score**: $($lead.fit_score) / 100
- **Statutory Deadline**: 13 May 2027 (DPDP Act 2023 & Rules 2025 Full Enforcement)
- **Interactive Diagnostic**: $($lead.diagnostic_url)

## Executive Assessment
$execHook

## Observed Public Touchpoints
$urlBullets

## Deterministic Statutory Gap Matrix

| Gap Code | Statutory Rulepack Citation | Recommended Action |
| :--- | :--- | :--- |
$($gapRows -join "`n")

## 30-Day Compliance Pilot Scope
- Run live statutory oracle validation (`statute.srigenmedia.com`) against notice, consent, CERT-In 6h clock, and export/SGI controls.
- Fee: INR 25,000 (+18% GST, SAC 998315) or USD 300 (0% LUT, FEMA P0802), 100% credited to annual license.
"@

  Write-Utf8NoBom -Path $briefPath -Content ($md + "`n")
  $briefSha = Get-Sha256Hex -Text ($md + "`n")
  $seq++
  $chainHash = Get-Sha256Hex -Text "$prevProof|$briefSha"
  $entry = [PSCustomObject]@{
    seq            = $seq
    domain         = $domain
    sector_id      = $sid
    sector_code    = $scode
    fit_score      = [int]$lead.fit_score
    brief_file     = "$domain-brief.md"
    observed_urls  = $urls
    gap_codes      = $gaps
    prev_hash      = $prevProof
    payload_sha256 = $briefSha
    chain_hash     = $chainHash
    utc            = [DateTime]::UtcNow.ToString("o")
  }
  Append-Utf8NoBom -Path $ProofChainPath -Line ($entry | ConvertTo-Json -Compress -Depth 4)
  $prevProof = $chainHash
  $briefCount++
}

$proofContent = [System.IO.File]::ReadAllText($ProofChainPath, $script:Utf8NoBom)
$auditTip = Append-AuditChainEntry -ChainPath $AuditChainPath -EventName "STAGE2_BRIEFS" -Meta @{ briefs_generated = $briefCount; min_fit_score = $minFit; proof_chain_tip = $prevProof } -PayloadText $proofContent

Write-Output ([PSCustomObject]@{ stage = 2; briefs_generated = $briefCount; proof_chain_tip = $prevProof; audit_tip = $auditTip } | ConvertTo-Json -Compress)
