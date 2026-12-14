param([switch]$UsePoolC)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$SrcDir = $PSScriptRoot
$RevDir = Split-Path -Parent $SrcDir
$SkillsRoot = Join-Path $env:USERPROFILE ".gemini\antigravity\skills"
$CfgPath = Join-Path $SkillsRoot "global-b2b-signal-outreach-drafter\config.json"

. (Join-Path $SrcDir "lib_common.ps1")

$cfg = Get-Content -Path $CfgPath -Raw | ConvertFrom-Json
$cap = [Math]::Min(25, [int]$cfg.daily_send_cap)
$LeadsPath = Join-Path $RevDir "leads\leads_master.jsonl"
$ProofChainPath = Join-Path $RevDir "briefs\proof_chain.jsonl"
$QueuePath = Join-Path $RevDir "outreach\outreach_queue.jsonl"
$AuditChainPath = Join-Path $RevDir "audit_chain.jsonl"

$leadsByDomain = @{}
foreach ($l in @(Get-Content -Path $LeadsPath | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_ | ConvertFrom-Json })) {
  $leadsByDomain[[string]$l.domain] = $l
}

$proofEntries = @(Get-Content -Path $ProofChainPath | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_ | ConvertFrom-Json } | Where-Object { [int]$_.seq -gt 0 })
$sorted = @($proofEntries | Sort-Object @{Expression = "fit_score"; Descending = $true}, @{Expression = "domain"; Ascending = $true} | Select-Object -First $cap)

$allowedSet = @{}
foreach ($p in @($cfg.allowed_mailboxes)) { $allowedSet[([string]$p).ToLowerInvariant()] = $true }

$queueLines = New-Object 'System.Collections.Generic.List[string]'
foreach ($pe in $sorted) {
  $domain = [string]$pe.domain
  $scode = [string]$pe.sector_code
  $buyer = [string](Get-PropVal -Obj $cfg.buyer_map -Name $scode -Default "Compliance Lead")
  $lead = if ($leadsByDomain.ContainsKey($domain)) { $leadsByDomain[$domain] } else { $null }

  $verifiedBoxes = @()
  if ($lead -and $lead.role_mailboxes) {
    foreach ($mb in @($lead.role_mailboxes)) {
      $s = ([string]$mb).ToLowerInvariant()
      $prefix = ($s.Split('@')[0]) + "@"
      if ($allowedSet.ContainsKey($prefix)) { $verifiedBoxes += $s }
    }
  }
  $targetMailbox = if ($verifiedBoxes.Count -gt 0) { $verifiedBoxes[0] } else { "dpo@$domain" }
  $mailboxVerified = ($verifiedBoxes.Count -gt 0)

  $urls = @($pe.observed_urls)
  $gaps = @($pe.gap_codes)
  $f1 = if ($urls.Count -ge 1) { $urls[0] } else { "https://$domain/privacy" }
  $f2 = if ($gaps.Count -ge 2) { "$($gaps[0]) and $($gaps[1])" } else { "$($gaps[0])" }
  $receiptId = ([string]$pe.chain_hash).Substring(0, 16)
  $diagUrl = if ($lead) { [string]$lead.diagnostic_url } else { "https://statute.srigenmedia.com/#diagnostic?domain=$domain&sector=$($pe.sector_id)" }

  $touch1Body = "Observed on ${f1}: deterministic gap signals (${f2}) ahead of the 13 May 2027 DPDP enforcement deadline. Proof receipt SHA-256 prefix: ${receiptId}. Self-check diagnostic: ${diagUrl}. Offering a 30-Day Compliance Pilot (INR $($cfg.pilot_inr) / USD $($cfg.pilot_usd), 100% credited to annual license)."
  if ($UsePoolC) {
    $cand = Invoke-PoolCOllama -Prompt "Rewrite cleanly in <=35 words for $buyer at ${domain}: cite ${f1}, gaps ${f2}, receipt ${receiptId}, diagnostic ${diagUrl}, INR 25,000 / USD 300 30-Day Pilot (100% credited)." -Fallback $touch1Body
    if (-not (Test-ContainsPii -Text $cand) -and $cand -match [regex]::Escape($receiptId)) { $touch1Body = $cand }
  }

  $record = [PSCustomObject]@{
    domain           = $domain
    sector_id        = [int]$pe.sector_id
    sector_code      = $scode
    fit_score        = [int]$pe.fit_score
    economic_buyer   = $buyer
    recipient_email  = $targetMailbox
    mailbox_verified = $mailboxVerified
    sender_desk      = "contact@srigenmedia.com"
    receipt_id       = $receiptId
    diagnostic_url   = $diagUrl
    auto_send        = $false
    review_status    = "PENDING_HUMAN_REVIEW"
    touches          = @(
      [PSCustomObject]@{ touch = 1; channel = "email"; subject = "DPDP/Statutory gap brief for $domain (Receipt $receiptId)"; body = $touch1Body },
      [PSCustomObject]@{ touch = 2; channel = "linkedin_note"; subject = "48h $scode peer benchmark"; body = "Sharing 48h $scode statutory readiness benchmark for $domain ($f2). Pre-filled diagnostic ready at $diagUrl (Receipt $receiptId)." },
      [PSCustomObject]@{ touch = 3; channel = "email"; subject = "30-Day Compliance Pilot (100% credited) — $domain"; body = "Confirming 30-Day Compliance Pilot slot for $domain at INR 25,000 / USD 300 (100% credited to annual license) with GST SAC 998315 / FEMA P0802 0% LUT invoicing." }
    )
  }
  $jsonLine = $record | ConvertTo-Json -Compress -Depth 5
  if (-not (Test-ContainsPii -Text $jsonLine)) { [void]$queueLines.Add($jsonLine) }
}

$queueContent = if ($queueLines.Count -gt 0) { ($queueLines -join "`n") + "`n" } else { "" }
Write-Utf8NoBom -Path $QueuePath -Content $queueContent
$auditTip = Append-AuditChainEntry -ChainPath $AuditChainPath -EventName "STAGE3_OUTREACH" -Meta @{ queued = $queueLines.Count; daily_cap = $cap; auto_send = $false } -PayloadText $queueContent

Write-Output ([PSCustomObject]@{ stage = 3; outreach_queued = $queueLines.Count; audit_tip = $auditTip } | ConvertTo-Json -Compress)
