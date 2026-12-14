#Requires -Version 5.1
$ErrorActionPreference = "Stop"

$repoRoot  = "E:\BharatStatute"
$utf8NoBom = New-Object System.Text.UTF8Encoding $false
$skipDirs  = @(".git", "node_modules", "dist", "build", ".wrangler")

if (-not (Test-Path $repoRoot)) {
    throw "Repo not found: $repoRoot"
}

# 1. Safe breadth-first scan (skips heavy/build dirs)
$hits = New-Object System.Collections.Generic.List[string]
$queue = New-Object System.Collections.Generic.Queue[string]
$queue.Enqueue($repoRoot)

while ($queue.Count -gt 0) {
    $curr = $queue.Dequeue()
    foreach ($d in (Get-ChildItem -Path $curr -Directory -ErrorAction SilentlyContinue)) {
        if ($skipDirs -notcontains $d.Name) { $queue.Enqueue($d.FullName) }
    }
    foreach ($f in (Get-ChildItem -Path $curr -File -Include *.ts,*.js,*.mjs -ErrorAction SilentlyContinue)) {
        if (Select-String -Path $f.FullName -Pattern "prompts/list" -Quiet -ErrorAction SilentlyContinue) {
            $hits.Add($f.FullName)
        }
    }
}

if ($hits.Count -eq 0) {
    throw "No file containing 'prompts/list' found under $repoRoot"
}

# 2. Patch allowlist in matching file(s)
foreach ($file in $hits) {
    $text = [System.IO.File]::ReadAllText($file, $utf8NoBom)
    $updated = $text

    if ($updated -notmatch "notifications/initialized") {
        $updated = [regex]::Replace(
            $updated,
            '(["''])prompts/list\1',
            '$0, $1notifications/initialized$1, $1resources/templates/list$1, $1ping$1',
            1
        )
    } elseif ($updated -notmatch "resources/templates/list") {
        $updated = [regex]::Replace(
            $updated,
            '(["''])prompts/list\1',
            '$0, $1resources/templates/list$1',
            1
        )
    }

    if ($updated -ne $text) {
        Copy-Item -Path $file -Destination "$file.bak" -Force
        [System.IO.File]::WriteAllText($file, $updated, $utf8NoBom)
        Write-Host "[PATCHED] $file (backup: $file.bak)" -ForegroundColor Green
    } else {
        Write-Host "[UNCHANGED] $file (already contains discovery methods)" -ForegroundColor Yellow
    }

    # Check if explicit handler cases exist for the two new methods
    if ($updated -notmatch "case\s+['""]resources/templates/list['""]|===?\s*['""]resources/templates/list['""]") {
        Write-Host "  [NOTE] Verify your JSON-RPC switch/router in this file handles:" -ForegroundColor Cyan
        Write-Host "    - notifications/initialized -> return new Response(null, { status: 202 });" -ForegroundColor Gray
        Write-Host "    - resources/templates/list  -> return { jsonrpc: '2.0', id, result: { resourceTemplates: [] } };" -ForegroundColor Gray
    }
}

Write-Host "`nNext: deploy BharatStatute (e.g. 'cd E:\BharatStatute; npx wrangler deploy'), then run the probe below:" -ForegroundColor Cyan
Write-Host @'
foreach ($m in @("notifications/initialized", "resources/templates/list", "ping")) {
    $b = @{ jsonrpc = "2.0"; id = 2; method = $m; params = @{} } | ConvertTo-Json -Compress
    try {
        $r = Invoke-WebRequest -Uri "https://statute.srigenmedia.com/mcp" -Method Post -Body $b -ContentType "application/json" -Headers @{ Accept = "application/json, text/event-stream" } -UseBasicParsing
        Write-Host "POST $m : HTTP $($r.StatusCode)" -ForegroundColor Green
    } catch {
        $c = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode.value__ } else { -1 }
        Write-Host "POST $m : HTTP $c" -ForegroundColor Red
    }
}
'@