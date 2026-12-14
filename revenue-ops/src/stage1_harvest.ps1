param(
  [int[]]$Sectors = @(1, 2, 3, 4, 5, 6, 7, 8),
  [int]$BatchSize = 5,
  [switch]$UsePoolC
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$SrcDir = $PSScriptRoot
$RevDir = Split-Path -Parent $SrcDir
$SkillsRoot = Join-Path $env:USERPROFILE ".gemini\antigravity\skills"
$PresetPath = Join-Path $SkillsRoot "global-web-git-lead-harvester\presets\bharatstatute-sectors.json"

. (Join-Path $SrcDir "lib_common.ps1")
. (Join-Path $SrcDir "stage1_tracks.ps1")

if ($BatchSize -gt 25) { $BatchSize = 25 }

foreach ($sub in @("leads", "briefs", "outreach", "deals")) {
  $p = Join-Path $RevDir $sub
  if (-not (Test-Path $p)) { [void](New-Item -ItemType Directory -Path $p -Force) }
}

$ChainPath = Join-Path $RevDir "audit_chain.jsonl"
$MasterPath = Join-Path $RevDir "leads\leads_master.jsonl"
$SeedsPath = Join-Path $RevDir "leads\web_dork_seeds.json"

$genesisObj = [PSCustomObject]@{
  seq            = 0
  event          = "GENESIS_ANCHOR"
  prev_hash      = "GENESIS_0000"
  payload_sha256 = (Get-Sha256Hex -Text "GENESIS_0000")
  chain_hash     = "GENESIS_0000"
  utc            = [DateTime]::UtcNow.ToString("o")
}
Write-Utf8NoBom -Path $ChainPath -Content (($genesisObj | ConvertTo-Json -Compress) + "`n")
Write-Utf8NoBom -Path $MasterPath -Content ""

$preset = Get-Content -Path $PresetPath -Raw | ConvertFrom-Json
$sectorMap = @{}
foreach ($sec in @($preset.sectors)) { $sectorMap[[int]$sec.id] = $sec }

$seedsMap = @{}
if (Test-Path $SeedsPath) {
  $rawSeeds = Get-Content -Path $SeedsPath -Raw | ConvertFrom-Json
  foreach ($prop in $rawSeeds.PSObject.Properties) { $seedsMap[$prop.Name] = @($prop.Value) }
}

function Merge-LeadRecords {
  param([Parameter(Mandatory)]$Existing, [Parameter(Mandatory)]$Incoming)
  $sources = @(@($Existing.sources) + @($Incoming.sources) | Select-Object -Unique)
  $paths = @(@($Existing.policy_touchpoints_checked) + @($Incoming.policy_touchpoints_checked) | Select-Object -Unique)
  $urls = @(@($Existing.observed_urls) + @($Incoming.observed_urls) | Select-Object -Unique)
  $signals = @(@($Existing.repo_signals) + @($Incoming.repo_signals) | Select-Object -Unique)
  $gaps = @(@($Existing.gap_codes) + @($Incoming.gap_codes) | Select-Object -Unique)
  $mails = @(@($Existing.role_mailboxes) + @($Incoming.role_mailboxes) | Select-Object -Unique)
  $bonus = if ($sources.Count -gt 1) { 15 } else { 0 }
  $score = [Math]::Min(100, [Math]::Max([int]$Existing.fit_score, [int]$Incoming.fit_score) + $bonus)
  $org = if ($Incoming.sources -contains "track_b_github" -and -not [string]::IsNullOrWhiteSpace($Incoming.org_name)) { $Incoming.org_name } else { $Existing.org_name }
  $tag = if ($Existing.pool_c_tag -notlike "GIT_*") { $Existing.pool_c_tag } else { $Incoming.pool_c_tag }
  return [PSCustomObject]@{
    org_name                   = [string]$org
    domain                     = [string]$Existing.domain
    sector_id                  = [int]$Existing.sector_id
    sector_code                = [string]$Existing.sector_code
    sources                    = $sources
    policy_touchpoints_checked = $paths
    observed_urls              = $urls
    repo_signals               = $signals
    gap_codes                  = $gaps
    role_mailboxes             = $mails
    fit_score                  = [int]$score
    pool_c_tag                 = [string]$tag
    diagnostic_url             = "https://statute.srigenmedia.com/#diagnostic?domain=$($Existing.domain)&sector=$($Existing.sector_id)"
  }
}

$masterByDomain = @{}
foreach ($sid in $Sectors) {
  if (-not $sectorMap.ContainsKey($sid)) { continue }
  $sec = $sectorMap[$sid]
  $seedList = if ($seedsMap.ContainsKey("$sid")) { @($seedsMap["$sid"]) } else { @() }

  $jobA = Start-Job -ScriptBlock {
    param($dir, $secObj, $seeds, $bs, $useC)
    Set-StrictMode -Version Latest
    . (Join-Path $dir "lib_common.ps1")
    . (Join-Path $dir "stage1_tracks.ps1")
    Invoke-TrackAWebScan -SectorObj $secObj -SeedDomains $seeds -BatchSize $bs -UsePoolC:$useC
  } -ArgumentList $SrcDir, $sec, $seedList, $BatchSize, ([bool]$UsePoolC)

  $jobB = Start-Job -ScriptBlock {
    param($dir, $secObj, $bs)
    Set-StrictMode -Version Latest
    . (Join-Path $dir "lib_common.ps1")
    . (Join-Path $dir "stage1_tracks.ps1")
    Invoke-TrackBGitHarvest -SectorObj $secObj -BatchSize $bs
  } -ArgumentList $SrcDir, $sec, $BatchSize

  [void](Wait-Job -Job $jobA, $jobB -Timeout 90)
  $resA = @(Receive-Job -Job $jobA -ErrorAction SilentlyContinue)
  $resB = @(Receive-Job -Job $jobB -ErrorAction SilentlyContinue)
  Remove-Job -Job $jobA, $jobB -Force -ErrorAction SilentlyContinue

  $sectorByDomain = @{}
  foreach ($rec in @($resA + $resB)) {
    if ($null -eq $rec) { continue }
    $d = [string](Get-PropVal -Obj $rec -Name "domain" -Default "")
    if ([string]::IsNullOrWhiteSpace($d)) { continue }
    if (-not $sectorByDomain.ContainsKey($d)) {
      $rec | Add-Member -NotePropertyName diagnostic_url -NotePropertyValue "https://statute.srigenmedia.com/#diagnostic?domain=$d&sector=$sid" -Force
      $sectorByDomain[$d] = $rec
    } else {
      $sectorByDomain[$d] = Merge-LeadRecords -Existing $sectorByDomain[$d] -Incoming $rec
    }
  }

  $newGitDomains = @($resB | Where-Object { $_ -and $_.domain -and ($seedList -notcontains $_.domain) } | Select-Object -ExpandProperty domain -First 3)
  if ($newGitDomains.Count -gt 0) {
    $enrich = @(Invoke-TrackAWebScan -SectorObj $sec -SeedDomains $newGitDomains -BatchSize 3 -UsePoolC:$UsePoolC)
    foreach ($er in $enrich) {
      if ($er -and $sectorByDomain.ContainsKey($er.domain)) {
        $sectorByDomain[$er.domain] = Merge-LeadRecords -Existing $sectorByDomain[$er.domain] -Incoming $er
      }
    }
  }

  $cleanBatch = New-Object 'System.Collections.Generic.List[object]'
  foreach ($lead in $sectorByDomain.Values) {
    $jsonLine = $lead | ConvertTo-Json -Compress -Depth 4
    if (Test-ContainsPii -Text $jsonLine) { continue }
    [void]$cleanBatch.Add($lead)
    if (-not $masterByDomain.ContainsKey($lead.domain)) {
      $masterByDomain[$lead.domain] = $lead
    } elseif ($lead.fit_score -gt $masterByDomain[$lead.domain].fit_score) {
      $masterByDomain[$lead.domain] = Merge-LeadRecords -Existing $lead -Incoming $masterByDomain[$lead.domain]
    }
  }

  $batchPayload = ($cleanBatch | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 4 }) -join "`n"
  [void](Append-AuditChainEntry -ChainPath $ChainPath -EventName "STAGE1_SECTOR_BATCH" -Meta @{ sector_id = $sid; lead_count = $cleanBatch.Count } -PayloadText $batchPayload)
}

$sortedMaster = @($masterByDomain.Values | Sort-Object @{Expression = "sector_id"; Ascending = $true}, @{Expression = "fit_score"; Descending = $true}, @{Expression = "domain"; Ascending = $true})
$masterLines = New-Object 'System.Collections.Generic.List[string]'
foreach ($m in $sortedMaster) {
  $line = $m | ConvertTo-Json -Compress -Depth 4
  if (-not (Test-ContainsPii -Text $line)) { [void]$masterLines.Add($line) }
}
$masterContent = if ($masterLines.Count -gt 0) { ($masterLines -join "`n") + "`n" } else { "" }
Write-Utf8NoBom -Path $MasterPath -Content $masterContent
$tip = Append-AuditChainEntry -ChainPath $ChainPath -EventName "STAGE1_MASTER" -Meta @{ total_leads = $masterLines.Count; sectors_covered = @($sortedMaster | Select-Object -ExpandProperty sector_id -Unique).Count } -PayloadText $masterContent

Write-Output ([PSCustomObject]@{ stage = 1; total_leads = $masterLines.Count; sectors_covered = @($sortedMaster | Select-Object -ExpandProperty sector_id -Unique).Count; chain_tip = $tip } | ConvertTo-Json -Compress)
