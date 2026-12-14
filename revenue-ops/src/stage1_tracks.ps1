function Invoke-TrackAWebScan {
  param(
    [Parameter(Mandatory)]$SectorObj,
    [string[]]$SeedDomains = @(),
    [int]$BatchSize = 5,
    [switch]$UsePoolC
  )
  $headers = @{ "User-Agent" = "BharatStatute-ResearchBot/1.0"; "Accept" = "text/html,application/xhtml+xml,application/javascript" }
  $touchpoints = @("/", "/privacy", "/privacy-policy", "/terms", "/security", "/consent.js")
  $results = @()
  $candidates = New-Object 'System.Collections.Generic.List[string]'
  foreach ($d in $SeedDomains) {
    $canon = Get-CanonicalDomain -RawUrl $d
    if ($canon -and -not $candidates.Contains($canon)) { [void]$candidates.Add($canon) }
    if ($candidates.Count -ge $BatchSize) { break }
  }

  foreach ($domain in $candidates) {
    $combinedText = New-Object System.Text.StringBuilder
    $checkedPaths = New-Object 'System.Collections.Generic.List[string]'
    $observedUrls = New-Object 'System.Collections.Generic.List[string]'
    $liveHits = 0
    $privacyText = ""

    foreach ($path in $touchpoints) {
      if ($path -eq "/privacy-policy" -and $checkedPaths.Contains("/privacy")) { continue }
      $url = "https://$domain$path"
      $res = Invoke-HttpWithBackoff -Uri $url -Headers $headers -TimeoutSec 5 -MaxRetries 0
      if ($res.StatusCode -ge 200 -and $res.StatusCode -lt 400 -and -not [string]::IsNullOrWhiteSpace($res.Body)) {
        $liveHits++
        [void]$checkedPaths.Add($path)
        [void]$observedUrls.Add($url)
        $sliceLen = [Math]::Min(120000, $res.Body.Length)
        $bodySlice = $res.Body.Substring(0, $sliceLen)
        [void]$combinedText.AppendLine($bodySlice)
        if ($path -like "*privacy*") { $privacyText += "`n$bodySlice" }
      } elseif ($path -eq "/" -and $res.StatusCode -eq 0) {
        break
      }
    }

    if ($liveHits -eq 0) { continue }
    $fullLower = ($combinedText.ToString() -replace '<[^>]+>', ' ').ToLowerInvariant()
    $privLower = ($privacyText -replace '<[^>]+>', ' ').ToLowerInvariant()
    $gapCodes = New-Object 'System.Collections.Generic.List[string]'

    $hasRule3 = ($privLower -match 'grievance\s+officer|data\s+protection\s+officer|dpo') -and
      ($privLower -match 'withdraw\s+consent|withdrawal|opt[\s\-]out|erasure|delete\s+your\s+data') -and
      ($privLower -match 'purpose|categories\s+of\s+(personal\s+)?data|data\s+we\s+collect')
    if (-not $hasRule3) { [void]$gapCodes.Add("MISSING_DPDP_RULE3_NOTICE") }

    $has22Lang = $privLower -match 'scheduled\s+viii|22\s+languages|select\s+language|language\s+selector|bhasha|hindi|tamil|telugu|kannada|bengali|marathi'
    if (-not $has22Lang) { [void]$gapCodes.Add("MISSING_22_LANG_PARITY") }

    $claimsAi = $fullLower -match 'generative\s+ai|synthetic\s+media|ai[\s\-]generated|\bllm\b|copilot|deepfake|foundation\s+model'
    $hasSgiLabel = $fullLower -match 'g\.s\.r\.?\s*120|synthetically\s+generated|3[\s\-]?hour\s+takedown|sgi\s+label'
    if (($claimsAi -or [int]$SectorObj.id -eq 5) -and -not $hasSgiLabel) {
      [void]$gapCodes.Add("MISSING_SGI_LABEL_DISCLOSURE")
    }

    $hasTracker = $fullLower -match 'googletagmanager|doubleclick|fbevents|connect\.facebook\.net|gtag\(|mixpanel|segment\.com|adservice'
    $hasParental = $fullLower -match 'verifiable\s+parental|guardian\s+consent|rule\s+10|parental\s+consent'
    if (([int]$SectorObj.id -in @(6, 7) -or ($fullLower -match '\bchildren\b|\bminors\b|\bstudents\b|\bpatient\b')) -and $hasTracker -and -not $hasParental) {
      [void]$gapCodes.Add("MINOR_TRACKER_RISK")
    }

    if ([int]$SectorObj.id -eq 4 -and ($fullLower -notmatch 'fema|p0802|rfd-11|\blut\b|edf')) {
      [void]$gapCodes.Add("MISSING_FEMA_LUT_DISCLOSURE")
    }

    $roleEmails = @(Select-RoleMailboxes -Text $combinedText.ToString() -FilterDomain $domain)
    $fitScore = [Math]::Min(90, 35 + ($gapCodes.Count * 15))
    $poolCTag = "RULEPACK:$($SectorObj.code)"
    if ($UsePoolC) {
      $prompt = "Classify DPDP/SGI/FEMA urgency (HIGH|MEDIUM) and one-line hook for domain=$domain sector=$($SectorObj.code) gaps=$($gapCodes -join ','). <=18 words."
      $poolCTag = Invoke-PoolCOllama -Prompt $prompt -Fallback $poolCTag
    }

    $results += [PSCustomObject]@{
      org_name                   = ($domain.Split('.')[0])
      domain                     = $domain
      sector_id                  = [int]$SectorObj.id
      sector_code                = [string]$SectorObj.code
      sources                    = @("track_a_web")
      policy_touchpoints_checked = @($checkedPaths)
      observed_urls              = @($observedUrls)
      repo_signals               = @()
      gap_codes                  = @($gapCodes)
      role_mailboxes             = @($roleEmails)
      fit_score                  = [int]$fitScore
      pool_c_tag                 = $poolCTag
    }
  }
  return @($results)
}

function Get-OrgDomainCached {
  param([string]$Login, [hashtable]$Headers, [hashtable]$Cache)
  if ($Cache.ContainsKey($Login)) { return $Cache[$Login] }
  $resp = Invoke-HttpWithBackoff -Uri "https://api.github.com/users/$Login" -Headers $Headers -TimeoutSec 10 -MaxRetries 3
  if ($resp.StatusCode -ne 200 -or [string]::IsNullOrWhiteSpace($resp.Body)) {
    $Cache[$Login] = $null
    return $null
  }
  try {
    $u = $resp.Body | ConvertFrom-Json
    $dom = Get-CanonicalDomain -RawUrl ([string](Get-PropVal -Obj $u -Name "blog" -Default ""))
    if (-not $dom) {
      $em = [string](Get-PropVal -Obj $u -Name "email" -Default "")
      if (-not [string]::IsNullOrWhiteSpace($em) -and $em.Contains('@')) {
        $dom = Get-CanonicalDomain -RawUrl ($em.Split('@')[1])
      }
    }
    $Cache[$Login] = $dom
    return $dom
  } catch {
    $Cache[$Login] = $null
    return $null
  }
}

function Get-RepoManifestText {
  param([string]$FullName, [hashtable]$Headers)
  $files = @("package.json", "requirements.txt", "wrangler.toml", "supabase/config.toml")
  $sb = New-Object System.Text.StringBuilder
  $foundFiles = New-Object 'System.Collections.Generic.List[string]'
  foreach ($f in $files) {
    $res = Invoke-HttpWithBackoff -Uri "https://api.github.com/repos/$FullName/contents/$f" -Headers $Headers -TimeoutSec 8 -MaxRetries 2
    if ($res.StatusCode -eq 200 -and -not [string]::IsNullOrWhiteSpace($res.Body)) {
      try {
        $obj = $res.Body | ConvertFrom-Json
        if ((Get-PropVal -Obj $obj -Name "encoding" -Default "") -eq "base64") {
          $b64 = ([string](Get-PropVal -Obj $obj -Name "content" -Default "")) -replace '\s', ''
          if (-not [string]::IsNullOrWhiteSpace($b64)) {
            [void]$sb.AppendLine([System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64)))
            [void]$foundFiles.Add($f)
          }
        }
      } catch { }
    }
  }
  return [PSCustomObject]@{ Text = $sb.ToString(); Files = @($foundFiles) }
}

function Invoke-TrackBGitHarvest {
  param([Parameter(Mandatory)]$SectorObj, [int]$BatchSize = 5)
  $token = Get-GitHubTokenInMemory
  $headers = @{ "User-Agent" = "BharatStatute-StackHarvester/1.0"; "Accept" = "application/vnd.github+json" }
  if (-not [string]::IsNullOrWhiteSpace($token)) { $headers["Authorization"] = "Bearer $token" }

  $orgCache = @{}
  $resultsByDomain = @{}
  $cutoffUtc = [DateTime]::UtcNow.AddDays(-90)

  $rawGit = [string]$SectorObj.git_dork
  $qStr = if ($rawGit -match '\bindia\b') { $rawGit } else { "$rawGit india" }
  $qRepo = [Uri]::EscapeDataString($qStr)
  $repoResp = Invoke-HttpWithBackoff -Uri "https://api.github.com/search/repositories?q=$qRepo&sort=updated&order=desc&per_page=$($BatchSize * 3)" -Headers $headers -TimeoutSec 12 -MaxRetries 4
  if ($repoResp.StatusCode -eq 200 -and -not [string]::IsNullOrWhiteSpace($repoResp.Body)) {
    $parsed = $repoResp.Body | ConvertFrom-Json
    foreach ($repo in @(Get-PropVal -Obj $parsed -Name "items" -Default @())) {
      if ($resultsByDomain.Count -ge $BatchSize) { break }
      $login = [string]$repo.owner.login
      $domain = Get-OrgDomainCached -Login $login -Headers $headers -Cache $orgCache
      if (-not $domain -or $resultsByDomain.ContainsKey($domain)) { continue }

      $manifest = Get-RepoManifestText -FullName ([string]$repo.full_name) -Headers $headers
      $topics = @(Get-PropVal -Obj $repo -Name "topics" -Default @()) -join ' '
      $desc = [string](Get-PropVal -Obj $repo -Name "description" -Default "")
      $signalText = ("$desc $topics $($manifest.Text)").ToLowerInvariant()
      $signals = New-Object 'System.Collections.Generic.List[string]'
      $gaps = New-Object 'System.Collections.Generic.List[string]'

      $pushedAt = $cutoffUtc.AddDays(-1)
      [void][DateTime]::TryParse([string](Get-PropVal -Obj $repo -Name "pushed_at" -Default ""), [ref]$pushedAt)
      $score = if ($pushedAt.ToUniversalTime() -ge $cutoffUtc) { [void]$signals.Add("active_90d_org"); 30 } else { 15 }

      if ($signalText -match 'supabase|firebase|mongodb|d1_databases|cloudflare-d1|prisma|postgres|\bpg\b') {
        $score += 25; [void]$signals.Add("db_rls_stack"); [void]$gaps.Add("PRELAUNCH_RLS_GATE")
      }
      if ($signalText -match 'openai|@google/genai|langchain|diffusers|anthropic|gemini|generative') {
        $score += 25; [void]$signals.Add("sgi_llm_sdk"); [void]$gaps.Add("MISSING_SGI_LABEL_DISCLOSURE")
      }
      if ($signalText -match 'razorpay|cashfree|stripe|paypal|paytm|phonepe') {
        $score += 20; [void]$signals.Add("payment_rail_edf"); [void]$gaps.Add("FEMA_UNIFIED_EDF_30D")
      }
      foreach ($mf in $manifest.Files) { [void]$signals.Add("manifest:$mf") }

      $resultsByDomain[$domain] = [PSCustomObject]@{
        org_name                   = $login
        domain                     = $domain
        sector_id                  = [int]$SectorObj.id
        sector_code                = [string]$SectorObj.code
        sources                    = @("track_b_github")
        policy_touchpoints_checked = @()
        observed_urls              = @([string]$repo.html_url)
        repo_signals               = @($signals | Select-Object -Unique)
        gap_codes                  = @($gaps | Select-Object -Unique)
        role_mailboxes             = @()
        fit_score                  = [Math]::Min(100, $score)
        pool_c_tag                 = "GIT_STACK:$($SectorObj.code)"
      }
    }
  }

  if ($resultsByDomain.Count -lt $BatchSize) {
    $qOrg = [Uri]::EscapeDataString("location:India type:org $($SectorObj.code.ToLowerInvariant().Split('_')[0])")
    $userResp = Invoke-HttpWithBackoff -Uri "https://api.github.com/search/users?q=$qOrg&per_page=8" -Headers $headers -TimeoutSec 12 -MaxRetries 3
    if ($userResp.StatusCode -eq 200 -and -not [string]::IsNullOrWhiteSpace($userResp.Body)) {
      $uParsed = $userResp.Body | ConvertFrom-Json
      foreach ($uItem in @(Get-PropVal -Obj $uParsed -Name "items" -Default @())) {
        if ($resultsByDomain.Count -ge $BatchSize) { break }
        $login = [string]$uItem.login
        $domain = Get-OrgDomainCached -Login $login -Headers $headers -Cache $orgCache
        if (-not $domain -or $resultsByDomain.ContainsKey($domain)) { continue }
        $resultsByDomain[$domain] = [PSCustomObject]@{
          org_name                   = $login
          domain                     = $domain
          sector_id                  = [int]$SectorObj.id
          sector_code                = [string]$SectorObj.code
          sources                    = @("track_b_github_org")
          policy_touchpoints_checked = @()
          observed_urls              = @([string]$uItem.html_url)
          repo_signals               = @("india_github_org")
          gap_codes                  = @("MISSING_DPDP_RULE3_NOTICE")
          role_mailboxes             = @()
          fit_score                  = 40
          pool_c_tag                 = "GIT_ORG:$($SectorObj.code)"
        }
      }
    }
  }
  return @($resultsByDomain.Values)
}
