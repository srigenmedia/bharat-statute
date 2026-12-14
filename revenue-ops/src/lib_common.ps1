Set-StrictMode -Version Latest
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$script:Utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$script:RolePrefixRegex = '^(dpo|compliance|legal|security|contact|partners)$'
$script:BlockedHosts = @(
  'github.com', 'github.io', 'gist.github.com', 'linkedin.com', 'twitter.com', 'x.com',
  'youtube.com', 'youtu.be', 'medium.com', 'npmjs.com', 'pypi.org', 'vercel.app',
  'netlify.app', 'herokuapp.com', 'pages.dev', 'workers.dev', 'wikipedia.org',
  'gov.in', 'nic.in', 'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
  'protonmail.com', 'icloud.com', 'localhost', 'example.com', 'example.org', '127.0.0.1'
)

function Write-Utf8NoBom {
  param([Parameter(Mandatory)][string]$Path, [AllowEmptyString()][string]$Content = "")
  $dir = Split-Path -Parent $Path
  if ($dir -and -not (Test-Path $dir)) { [void](New-Item -ItemType Directory -Path $dir -Force) }
  [System.IO.File]::WriteAllText($Path, $Content, $script:Utf8NoBom)
}

function Append-Utf8NoBom {
  param([Parameter(Mandatory)][string]$Path, [Parameter(Mandatory)][string]$Line)
  $dir = Split-Path -Parent $Path
  if ($dir -and -not (Test-Path $dir)) { [void](New-Item -ItemType Directory -Path $dir -Force) }
  [System.IO.File]::AppendAllText($Path, ($Line + "`n"), $script:Utf8NoBom)
}

function Get-PropVal {
  param($Obj, [Parameter(Mandatory)][string]$Name, $Default = $null)
  if ($null -eq $Obj) { return $Default }
  $prop = $Obj.PSObject.Properties[$Name]
  if ($null -eq $prop) { return $Default }
  return $prop.Value
}

function Get-Sha256Hex {
  param([Parameter(Mandatory)][string]$Text)
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $bytes = $script:Utf8NoBom.GetBytes($Text)
    $hash = $sha.ComputeHash($bytes)
    return ([BitConverter]::ToString($hash) -replace '-', '').ToLowerInvariant()
  } finally {
    $sha.Dispose()
  }
}

function Get-CanonicalDomain {
  param([AllowNull()][string]$RawUrl)
  if ([string]::IsNullOrWhiteSpace($RawUrl)) { return $null }
  $candidate = $RawUrl.Trim()
  if ($candidate -notmatch '^[a-zA-Z][a-zA-Z0-9+\-.]*://') { $candidate = "https://$candidate" }
  $uri = $null
  if (-not [Uri]::TryCreate($candidate, [UriKind]::Absolute, [ref]$uri)) { return $null }
  $hostName = $uri.Host.ToLowerInvariant().TrimEnd('.')
  if ($hostName.StartsWith('www.')) { $hostName = $hostName.Substring(4) }
  if ($hostName -notmatch '^[a-z0-9]([a-z0-9\-]{0,61}[a-z0-9])?(\.[a-z0-9\-]{2,})+$') { return $null }
  foreach ($blocked in $script:BlockedHosts) {
    if ($hostName -eq $blocked -or $hostName.EndsWith(".$blocked")) { return $null }
  }
  return $hostName
}

function Select-RoleMailboxes {
  param([AllowNull()][string]$Text, [AllowNull()][string]$FilterDomain = "")
  $found = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
  if ([string]::IsNullOrWhiteSpace($Text)) { return @() }
  $matches = [regex]::Matches($Text, '\b([a-zA-Z0-9._%+\-]{1,64})@([a-zA-Z0-9.\-]+\.[a-zA-Z]{2,24})\b')
  foreach ($m in $matches) {
    $local = $m.Groups[1].Value.ToLowerInvariant()
    $dom = $m.Groups[2].Value.ToLowerInvariant()
    if ($local -notmatch $script:RolePrefixRegex) { continue }
    $canon = Get-CanonicalDomain -RawUrl $dom
    if (-not $canon) { continue }
    if (-not [string]::IsNullOrWhiteSpace($FilterDomain)) {
      if ($canon -ne $FilterDomain -and -not $canon.EndsWith(".$FilterDomain")) { continue }
    }
    [void]$found.Add("$local@$canon")
  }
  return @($found | Sort-Object)
}

function Test-ContainsPii {
  param([AllowNull()][string]$Text)
  if ([string]::IsNullOrWhiteSpace($Text)) { return $false }
  if ($Text -match '\+91[\s\-]?[6-9]\d{9}') { return $true }
  if ($Text -match '(?<![a-fA-F0-9])[6-9]\d{9}(?![a-fA-F0-9])') { return $true }
  if ($Text -cmatch '\b[A-Z]{5}[0-9]{4}[A-Z]\b') { return $true }
  if ($Text -match '(?<![a-fA-F0-9])[2-9]\d{3}[\s\-]\d{4}[\s\-]\d{4}(?![a-fA-F0-9])') { return $true }
  if ($Text -match '(?<![a-fA-F0-9])\d{11,18}(?![a-fA-F0-9])') { return $true }
  $emailMatches = [regex]::Matches($Text, '\b([a-zA-Z0-9._%+\-]+)@([a-zA-Z0-9.\-]+\.[a-zA-Z]{2,24})\b')
  foreach ($m in $emailMatches) {
    $local = $m.Groups[1].Value.ToLowerInvariant()
    $dom = $m.Groups[2].Value.ToLowerInvariant()
    if ($local -notmatch $script:RolePrefixRegex) { return $true }
    if (-not (Get-CanonicalDomain -RawUrl $dom)) { return $true }
  }
  return $false
}

function Get-GitHubTokenInMemory {
  if (-not [string]::IsNullOrWhiteSpace($env:GITHUB_TOKEN)) { return $env:GITHUB_TOKEN.Trim() }
  if (-not [string]::IsNullOrWhiteSpace($env:GH_TOKEN)) { return $env:GH_TOKEN.Trim() }
  try {
    $tok = (& gh auth token 2>$null)
    if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($tok)) { return ($tok | Out-String).Trim() }
  } catch { }
  return ""
}

function Invoke-HttpWithBackoff {
  param([Parameter(Mandatory)][string]$Uri, [hashtable]$Headers = @{}, [int]$TimeoutSec = 10, [int]$MaxRetries = 4)
  for ($attempt = 0; $attempt -le $MaxRetries; $attempt++) {
    try {
      $resp = Invoke-WebRequest -Uri $Uri -Headers $Headers -TimeoutSec $TimeoutSec -UseBasicParsing -MaximumRedirection 3
      return [PSCustomObject]@{ StatusCode = [int]$resp.StatusCode; Body = [string]$resp.Content; Headers = $resp.Headers; Error = $null }
    } catch [System.Net.WebException] {
      $webResp = $_.Exception.Response
      $code = if ($webResp) { [int]$webResp.StatusCode } else { 0 }
      $hdrs = @{}
      if ($webResp) { foreach ($k in $webResp.Headers.AllKeys) { $hdrs[$k.ToLowerInvariant()] = $webResp.Headers[$k] } }
      if (($code -eq 429 -or $code -eq 403) -and $attempt -lt $MaxRetries) {
        $delaySec = [Math]::Min(32, [int][Math]::Pow(2, $attempt + 1))
        if ($hdrs.ContainsKey('retry-after') -and ($hdrs['retry-after'] -match '^\d+$')) {
          $delaySec = [Math]::Min(35, [Math]::Max(2, [int]$hdrs['retry-after']))
        } elseif ($hdrs.ContainsKey('x-ratelimit-remaining') -and $hdrs['x-ratelimit-remaining'] -eq '0' -and $hdrs.ContainsKey('x-ratelimit-reset')) {
          $delaySec = [Math]::Min(35, [Math]::Max(2, [int]([int64]$hdrs['x-ratelimit-reset'] - [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + 1)))
        }
        Start-Sleep -Seconds $delaySec
        continue
      }
      return [PSCustomObject]@{ StatusCode = $code; Body = ""; Headers = $hdrs; Error = $_.Exception.Message }
    } catch {
      if ($attempt -lt $MaxRetries) { Start-Sleep -Seconds 2; continue }
      return [PSCustomObject]@{ StatusCode = 0; Body = ""; Headers = @{}; Error = $_.Exception.Message }
    }
  }
}

function Invoke-PoolCOllama {
  param([Parameter(Mandatory)][string]$Prompt, [string]$Fallback = "POOL_C_FALLBACK")
  $payload = ([PSCustomObject]@{ model = "llama3.2:3b"; stream = $false; prompt = $Prompt } | ConvertTo-Json -Compress)
  try {
    $resp = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/generate" -Method Post -ContentType "application/json" -Body $payload -TimeoutSec 6
    $txt = Get-PropVal -Obj $resp -Name "response" -Default ""
    if (-not [string]::IsNullOrWhiteSpace([string]$txt)) { return (([string]$txt).Trim() -replace '\s+', ' ') }
  } catch { }
  return $Fallback
}

function Append-AuditChainEntry {
  param([Parameter(Mandatory)][string]$ChainPath, [Parameter(Mandatory)][string]$EventName, [hashtable]$Meta = @{}, [AllowEmptyString()][string]$PayloadText = "")
  $lines = @(Get-Content -Path $ChainPath | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
  $last = $lines[$lines.Count - 1] | ConvertFrom-Json
  $seq = [int]$last.seq + 1
  $prevHash = [string]$last.chain_hash
  $payloadSha = Get-Sha256Hex -Text $PayloadText
  $chainHash = Get-Sha256Hex -Text "$prevHash|$payloadSha"
  $obj = [ordered]@{ seq = $seq; event = $EventName; prev_hash = $prevHash; payload_sha256 = $payloadSha; chain_hash = $chainHash; utc = [DateTime]::UtcNow.ToString("o") }
  foreach ($k in $Meta.Keys) { $obj[$k] = $Meta[$k] }
  Append-Utf8NoBom -Path $ChainPath -Line (([PSCustomObject]$obj) | ConvertTo-Json -Compress -Depth 4)
  return $chainHash
}
