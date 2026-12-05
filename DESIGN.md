# BharatStatute Design System (`DESIGN.md`)

- **Stitch Project:** `projects/745379055079598350` (BharatStatute Light M3 · `assets/269b8a30ab864d838647670f7bb04ee4`)
- **Stitch Reference Screen:** `projects/745379055079598350/screens/e2f7a3e8435a4764878aa7838a728f37`
- **Target Domain:** `https://statute.srigenmedia.com`

## 1. Color Tokens (Clean Light Material Design 3 · WCAG AAA)
| Role | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#f8fafd` | Primary light tonal workspace canvas |
| `--surface-card` | `#ffffff` | Elevated statutory cards, tables, modals |
| `--border-hairline` | `#d3dce6` | 1px crisp card & table dividers (`8px`–`16px` radius) |
| `--text-primary` | `#1f1f1f` | High-contrast body & legal copy |
| `--text-secondary` | `#424654` | Form helper text, metadata captions |
| `--primary-blue` | `#0b57d0` | Primary CTAs (`Export Board A4 PDF`), active tab |
| `--status-compliant` | `#137333` | Verified statutory compliance & SHA-256 `VERIFIED` badge |
| `--status-critical` | `#b3261e` | Critical statutory gap & penalty ceiling alert |

## 2. Typography & Zero-Clutter Institutional Clarity
- **UI & Headings:** `Plus Jakarta Sans` (`14px` body, `18px–28px` headings, zero neon gradients or glassmorphism)
- **Statutory Mono:** `JetBrains Mono` (`tabular-nums`) strictly for Gazette citations (`G.S.R. 846(E)`, `S.O. 5458(E)`), rulepack versions, penalty figures, and `determination_sha256` receipts.

## 3. Real-World DPO & CA Workbench Rules
- **Zero CLI/JSON Jargon for Non-Tech Buyers:** Structured M3 toggles, sector selectors (`RBI` / `SEBI` / `IRDAI`), one-click A4 Print-to-PDF and formula-safe UTF-8-BOM CSV export, plus offline `SHA-256` receipt verification.
- **Responsive Grid:** `40% / 60%` two-pane desktop workbench (`>=1024px`), single-column stack `<768px`, `>=48px` tap targets.
