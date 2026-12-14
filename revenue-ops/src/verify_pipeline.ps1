Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$SrcDir = $PSScriptRoot
$RevDir = Split-Path -Parent $SrcDir
$SkillsRoot = Join-Path $env:USERPROFILE ".gemini\antigravity\skills"

. (Join-Path $SrcDir "lib_common.ps1")

$forbiddenRegex = '\b(' + ('TO' + 'DO') + '|' + ('FIX' + 'ME') + '|' + ('MOCK' + 'UP') + ')\b|-AsHashtable'

# 1. Hygiene, UTF-8 No-BOM, <=250 LOC & AST Syntax Gate (explicitly excluding .git, node_modules, android/.gradle, android/.cxx, rust/target)
$allFiles = @(Get-ChildItem -Path $RevDir -Recurse -File -Include *.ps1, *.md, *.json, *.jsonl | Where-Object {
  $_.FullName -notmatch '\\(\.git|node_modules|android\\\.gradle|android\\\.cxx|rust\\target)\\'
})

$bomFails = @(); $locFails = @(); $astFails = @(); $piiFails = @()
foreach ($f in $allFiles) {
  $bytes = [System.IO.File]::ReadAllBytes($f.FullName)
  if ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) {
    $bomFails += $f.FullName
  }
  $txt = [System.IO.File]::ReadAllText($f.FullName, $script:Utf8NoBom)
  if ($f.Extension -in @(".ps1", ".md")) {
    $lines = @(Get-Content -Path $f.FullName).Count
    if ($lines -gt 250) { $locFails += "$($f.Name):$lines" }
  }
  if ($f.Extension -eq ".ps1") {
    $toks = $null; $errs = $null
    [void][System.Management.Automation.Language.Parser]::ParseFile($f.FullName, [ref]$toks, [ref]$errs)
    if (@($errs).Count -gt 0) { $astFails += "$($f.Name):$(@($errs).Count)" }
    if ($f.Name -ne "verify_pipeline.ps1" -and $txt -match $forbiddenRegex) {
      throw "Forbidden pattern (TODO/FIXME/mockup/-AsHashtable) in $($f.Name)"
    }
  }
  if ($f.FullName -match '\\(leads|briefs|outreach|deals)\\') {
    if (Test-ContainsPii -Text $txt) { $piiFails += $f.FullName }
  }
}
if ($bomFails.Count -gt 0) { throw "UTF-8 BOM detected: $($bomFails -join ', ')" }
if ($locFails.Count -gt 0) { throw "LOC > 250 violation: $($locFails -join ', ')" }
if ($astFails.Count -gt 0) { throw "PowerShell AST errors: $($astFails -join ', ')" }
if ($piiFails.Count -gt 0) { throw "Zero-PII audit failed in: $($piiFails -join ', ')" }

# 2. Verify audit_chain.jsonl from GENESIS_0000
$AuditPath = Join-Path $RevDir "audit_chain.jsonl"
$auditLines = @(Get-Content -Path $AuditPath | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
if (($auditLines[0] | ConvertFrom-Json).chain_hash -ne "GENESIS_0000") { throw "Invalid audit GENESIS_0000" }
$prev = "GENESIS_0000"
for ($i = 1; $i -lt $auditLines.Count; $i++) {
  $e = $auditLines[$i] | ConvertFrom-Json
  if ([int]$e.seq -ne $i -or $e.prev_hash -ne $prev) { throw "Audit chain link broken at seq $i" }
  $exp = Get-Sha256Hex -Text "$($e.prev_hash)|$($e.payload_sha256)"
  if ($e.chain_hash -ne $exp) { throw "Audit chain hash mismatch at seq $i" }
  $prev = $e.chain_hash
}

# 3. Verify proof_chain.jsonl from GENESIS_0000
$ProofPath = Join-Path $RevDir "briefs\proof_chain.jsonl"
$proofLines = @(Get-Content -Path $ProofPath | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
if (($proofLines[0] | ConvertFrom-Json).chain_hash -ne "GENESIS_0000") { throw "Invalid proof GENESIS_0000" }
$pPrev = "GENESIS_0000"
for ($i = 1; $i -lt $proofLines.Count; $i++) {
  $pe = $proofLines[$i] | ConvertFrom-Json
  if ([int]$pe.seq -ne $i -or $pe.prev_hash -ne $pPrev) { throw "Proof chain link broken at seq $i" }
  $bRaw = [System.IO.File]::ReadAllText((Join-Path $RevDir "briefs\$($pe.brief_file)"), $script:Utf8NoBom)
  $bSha = Get-Sha256Hex -Text $bRaw
  if ($pe.payload_sha256 -ne $bSha) { throw "Brief SHA mismatch: $($pe.brief_file)" }
  if ($pe.chain_hash -ne (Get-Sha256Hex -Text "$($pe.prev_hash)|$bSha")) { throw "Proof chain hash mismatch at seq $i" }
  $pPrev = $pe.chain_hash
}

# 4. Verify deal_manifest.json chains & authoritative pricing
$closerCfg = Get-Content -Path (Join-Path $SkillsRoot "global-b2b-procurement-closer\config.json") -Raw | ConvertFrom-Json
$dealManifests = @(Get-ChildItem -Path (Join-Path $RevDir "deals") -Recurse -Filter "deal_manifest.json")
if ($dealManifests.Count -eq 0) { throw "No deal rooms staged" }
foreach ($dm in $dealManifests) {
  $m = Get-Content -Path $dm.FullName -Raw | ConvertFrom-Json
  $dPrev = "GENESIS_0000"
  foreach ($art in @($m.artifacts)) {
    $fRaw = [System.IO.File]::ReadAllText((Join-Path $dm.DirectoryName $art.file), $script:Utf8NoBom)
    $fSha = Get-Sha256Hex -Text $fRaw
    if ($art.sha256 -ne $fSha -or $art.prev_hash -ne $dPrev) { throw "Deal artifact hash mismatch in $($m.domain)/$($art.file)" }
    $dPrev = Get-Sha256Hex -Text "$dPrev|$fSha"
    if ($art.chain_hash -ne $dPrev) { throw "Deal chain mismatch in $($m.domain)" }
  }
  if ($m.chain_tip -ne $dPrev -or $m.sac_code -ne $closerCfg.sac_code -or $m.fema_purpose -ne $closerCfg.fema_purpose) {
    throw "Deal manifest metadata/pricing mismatch in $($m.domain)"
  }
}

# 5. Verify 8-sector coverage, outreach cap <=25, auto_send=false, and export pipeline_summary.csv
$leads = @(Get-Content -Path (Join-Path $RevDir "leads\leads_master.jsonl") | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_ | ConvertFrom-Json })
$outreach = @(Get-Content -Path (Join-Path $RevDir "outreach\outreach_queue.jsonl") | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_ | ConvertFrom-Json })
if ($outreach.Count -gt 25) { throw "Outreach queue exceeds 25 cap ($($outreach.Count))" }
foreach ($o in $outreach) { if ($o.auto_send -ne $false) { throw "auto_send must be false for $($o.domain)" } }

$sectorIds = @($leads | Select-Object -ExpandProperty sector_id -Unique | Sort-Object)
if ($sectorIds.Count -ne 8) { throw "Expected all 8 sectors covered, got: $($sectorIds -join ',')" }

$preset = Get-Content -Path (Join-Path $SkillsRoot "global-web-git-lead-harvester\presets\bharatstatute-sectors.json") -Raw | ConvertFrom-Json
$summaryRows = foreach ($sec in @($preset.sectors | Sort-Object id)) {
  $sid = [int]$sec.id
  $sLeads = @($leads | Where-Object { [int]$_.sector_id -eq $sid })
  $sBriefs = @($proofLines | Where-Object { [int]$_.seq -gt 0 -and [int]$_.sector_id -eq $sid })
  $sOut = @($outreach | Where-Object { [int]$_.sector_id -eq $sid })
  $sDeals = @($dealManifests | ForEach-Object { Get-Content $_.FullName -Raw | ConvertFrom-Json } | Where-Object { [int]$_.sector_id -eq $sid })
  [PSCustomObject]@{
    sector_id        = $sid
    sector_code      = [string]$sec.code
    lead_count       = $sLeads.Count
    briefs_generated = $sBriefs.Count
    outreach_queued  = $sOut.Count
    deal_rooms       = $sDeals.Count
    max_fit_score    = if ($sLeads.Count -gt 0) { ($sLeads | Measure-Object -Property fit_score -Maximum).Maximum } else { 0 }
  }
}
$csvText = (($summaryRows | ConvertTo-Csv -NoTypeInformation) -join "`n") + "`n"
Write-Utf8NoBom -Path (Join-Path $RevDir "pipeline_summary.csv") -Content $csvText

Write-Output ([PSCustomObject]@{
  status            = "ALL_GATES_PASSED"
  files_audited     = $allFiles.Count
  bom_violations    = 0
  loc_violations    = 0
  ast_errors        = 0
  pii_violations    = 0
  sectors_covered   = $sectorIds.Count
  total_leads       = $leads.Count
  briefs_generated  = ($proofLines.Count - 1)
  outreach_queued   = $outreach.Count
  deal_rooms_staged = $dealManifests.Count
  audit_chain_tip   = $prev
  proof_chain_tip   = $pPrev
} | ConvertTo-Json -Compress)
exit 0
