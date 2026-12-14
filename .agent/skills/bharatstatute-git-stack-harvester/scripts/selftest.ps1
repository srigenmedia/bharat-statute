param([switch]$SelfTest)
$ErrorActionPreference = "Stop"
$SkillDir = Split-Path -Parent $PSScriptRoot
$SkillMd = Join-Path $SkillDir "SKILL.md"
if (-not (Test-Path $SkillMd)) { throw "Missing SKILL.md in $SkillDir" }
$Lines = @(Get-Content -Path $SkillMd).Count
if ($Lines -gt 250) { throw "LOC violation: $SkillMd has $Lines lines (>250)" }
Write-Output "PASS: $(Split-Path -Leaf $SkillDir) ($Lines LOC)"
exit 0