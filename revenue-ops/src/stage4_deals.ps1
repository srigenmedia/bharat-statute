Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$SrcDir = $PSScriptRoot
$RevDir = Split-Path -Parent $SrcDir
$SkillsRoot = Join-Path $env:USERPROFILE ".gemini\antigravity\skills"
$CfgPath = Join-Path $SkillsRoot "global-b2b-procurement-closer\config.json"

. (Join-Path $SrcDir "lib_common.ps1")

$cfg = Get-Content -Path $CfgPath -Raw | ConvertFrom-Json
$LeadsPath = Join-Path $RevDir "leads\leads_master.jsonl"
$DealsRoot = Join-Path $RevDir "deals"
$AuditChainPath = Join-Path $RevDir "audit_chain.jsonl"

$leads = @(Get-Content -Path $LeadsPath | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_ | ConvertFrom-Json })
$topProspects = @($leads | Where-Object { [int]$_.fit_score -ge 85 } | Sort-Object @{Expression = "fit_score"; Descending = $true}, @{Expression = "domain"; Ascending = $true} | Select-Object -First 5)

$dealRooms = @()
foreach ($lead in $topProspects) {
  $domain = [string]$lead.domain
  $scode = [string]$lead.sector_code
  $currency = if ($scode -eq "GCC_EXPORT" -or $domain -match '\.(io|ai)$') { "USD" } else { "INR" }
  $tier = if ($currency -eq "USD" -or $scode -in @("GCC_EXPORT", "BFSI", "VC_PORTFOLIO")) { "enterprise_gcc" } else { "pilot_30d" }
  $dealDir = Join-Path $DealsRoot $domain
  if (-not (Test-Path $dealDir)) { [void](New-Item -ItemType Directory -Path $dealDir -Force) }

  $pSub = [int]$cfg.tiers.pilot_30d.inr; $pUsd = [int]$cfg.tiers.pilot_30d.usd
  $fSub = [int]$cfg.tiers.fiduciary_core.inr_mo; $fUsd = [int]$cfg.tiers.fiduciary_core.usd_mo
  $eSub = [int]$cfg.tiers.enterprise_gcc.inr_mo; $eUsd = [int]$cfg.tiers.enterprise_gcc.usd_mo

  if ($currency -eq "INR") {
    $sub = if ($tier -eq "enterprise_gcc") { $eSub } else { $pSub }
    $tax = [Math]::Round($sub * 0.18, 2)
    $tot = $sub + $tax
    $taxLine = "18% IGST/CGST+SGST (SAC $($cfg.sac_code))"
    $settle = "NEFT / Corporate PO / Razorpay Hosted Link | Entity PAN: [INSERT_VERIFIED_ENTITY_FIELD] | GSTIN: [INSERT_VERIFIED_ENTITY_FIELD] | Bank A/C & IFSC: [INSERT_VERIFIED_ENTITY_FIELD]"
  } else {
    $sub = if ($tier -eq "enterprise_gcc") { $eUsd } else { $pUsd }
    $tax = 0
    $tot = $sub
    $taxLine = "0% Export LUT (FEMA Purpose Code $($cfg.fema_purpose) — Export of Software Services)"
    $settle = "PayPal Hosted Subscription / SWIFT Wire | LUT ARN: [INSERT_VERIFIED_ENTITY_FIELD] | IEC / Bank SWIFT: [INSERT_VERIFIED_ENTITY_FIELD]"
  }

  $invMd = @"
# Pro-Forma Invoice — BharatStatute ($domain)

- **Issuer**: $($cfg.entity) (`contact@srigenmedia.com`)
- **Buyer Domain**: $domain ($scode)
- **Currency**: $currency | **Selected Tier**: ``$tier``
- **Tax Regime**: $taxLine

## Server-Authoritative Pricing Schedule
| Tier | INR Subtotal (+18% GST, SAC $($cfg.sac_code)) | USD Export (0% LUT, FEMA $($cfg.fema_purpose)) |
| :--- | :--- | :--- |
| ``pilot_30d`` | INR 25,000 | USD 300 |
| ``fiduciary_core`` | INR 14,999 / mo | USD 179 / mo |
| ``enterprise_gcc`` | INR 32,999 / mo | USD 399 / mo |

## Invoice Summary
- **Subtotal**: $currency $sub
- **Tax**: $currency $tax
- **Total Payable**: $currency $tot
- **Settlement**: $settle
"@

  $infoMd = @"
# InfoSec & Vendor Due Diligence Sheet — BharatStatute

- **Prospect**: $domain | **Vendor Desk**: `security@srigenmedia.com`
- **Runtime Edge**: Stateless Cloudflare Workers APAC edge + D1 ACID billing ledger
- **Transport & Headers**: TLS 1.3, strict CSP (`default-src 'none'` on MCP apps), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`
- **Authentication**: Verified Google OIDC RS256 JWKS + RFC 8707 OAuth 2.1 Bearer audience binding
- **Zero-PII Guarantee**: No personal mobile numbers, Aadhaar/PAN, or personal mailboxes persisted in statutory evaluation logs
- **Auditability**: Offline-verifiable `GENESIS_0000` SHA-256 hash chain receipts across all determinations and billing events
- **Entity Tax / Bank Slot**: [INSERT_VERIFIED_ENTITY_FIELD]
"@

  $sowMd = @"
# Pilot-to-Annual SOW & Mutual DPA Checklist — $domain

- **Target Start**: Immediate upon Pro-Forma settlement | **Pilot Window**: 30 Calendar Days
- **Diagnostic Baseline**: $($lead.diagnostic_url)

## 30-Day Pilot Deliverables
1. Complete deterministic remediation blueprint for observed gaps (`$($lead.gap_codes -join ', ')`).
2. 22-language Scheduled VIII notice parity check & DPDP Rules 2025 Rule 3 consent audit.
3. CERT-In 6h / DPBI 72h incident clock playbook + MeitY G.S.R. 120(E) / FEMA EDF verification.
4. **100% Commercial Credit**: Full pilot fee (INR 25,000 / USD 300) credited 100% toward annual `fiduciary_core` or `enterprise_gcc` conversion.

## Mutual NDA & DPA Checklist
- [ ] Confirm Data Fiduciary / Data Processor roles under DPDP Act 2023 Sec 8
- [ ] Verify role-only contact routing (`dpo@$domain`, `compliance@srigenmedia.com`)
- [ ] Attach verified entity GSTIN / PAN / Bank details: [INSERT_VERIFIED_ENTITY_FIELD]
"@

  $invPath = Join-Path $dealDir "proforma-invoice.md"
  $infoPath = Join-Path $dealDir "infosec-vendor-sheet.md"
  $sowPath = Join-Path $dealDir "pilot-sow-dpa-checklist.md"
  Write-Utf8NoBom -Path $invPath -Content ($invMd + "`n")
  Write-Utf8NoBom -Path $infoPath -Content ($infoMd + "`n")
  Write-Utf8NoBom -Path $sowPath -Content ($sowMd + "`n")

  $prev = "GENESIS_0000"
  $artHashes = @()
  foreach ($tuple in @(@("proforma-invoice.md", $invMd + "`n"), @("infosec-vendor-sheet.md", $infoMd + "`n"), @("pilot-sow-dpa-checklist.md", $sowMd + "`n"))) {
    $fSha = Get-Sha256Hex -Text $tuple[1]
    $cSha = Get-Sha256Hex -Text "$prev|$fSha"
    $artHashes += [PSCustomObject]@{ file = $tuple[0]; prev_hash = $prev; sha256 = $fSha; chain_hash = $cSha }
    $prev = $cSha
  }

  $manifest = [PSCustomObject]@{
    schema_version = "1.0.0"
    anchor         = "GENESIS_0000"
    domain         = $domain
    sector_id      = [int]$lead.sector_id
    sector_code    = $scode
    currency       = $currency
    tier           = $tier
    subtotal       = $sub
    tax_amount     = $tax
    total_payable  = $tot
    sac_code       = [string]$cfg.sac_code
    fema_purpose   = [string]$cfg.fema_purpose
    artifacts      = $artHashes
    chain_tip      = $prev
    utc            = [DateTime]::UtcNow.ToString("o")
  }
  $manifestJson = ($manifest | ConvertTo-Json -Depth 5) + "`n"
  Write-Utf8NoBom -Path (Join-Path $dealDir "deal_manifest.json") -Content $manifestJson
  $dealRooms += [PSCustomObject]@{ domain = $domain; currency = $currency; tier = $tier; total = $tot; chain_tip = $prev }
}

$auditTip = Append-AuditChainEntry -ChainPath $AuditChainPath -EventName "STAGE4_DEALS" -Meta @{ deal_rooms_staged = $dealRooms.Count } -PayloadText (($dealRooms | ConvertTo-Json -Compress -Depth 4))
Write-Output ([PSCustomObject]@{ stage = 4; deal_rooms_staged = $dealRooms.Count; audit_tip = $auditTip } | ConvertTo-Json -Compress)
