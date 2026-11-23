# BharatStatute Checkpoint State

- **Package**: `com.srigenmedia/bharat-statute`
- **Canonical URL**: `https://statute.srigenmedia.com`
- **Rulepack Version**: `2026.11.23-dpdp2025-fema2026`
- **Current Branch**: `feat/week1-statute-core-and-pr-gate`

## Milestones

- [x] **Week 1 — Statutory Core, Hexagonal MCP Adapter & 9-Fault PR Gate**
  - Hexagonal domain modules (`dpdpObligations`, `breachDeadlines`, `consentNotice`, `exportEdfGst`)
  - Strict MCP catalog (`readOnlyHint: true`), input/zero-PII guard, JSON-RPC 2.0 adapter, injectable transport client
  - Golden statutory suite (`5` tests) + 9-fault `mcp-pr-gate.spec.ts` (`2` tests) emitting `eval-report.json` (`pass: true`)
  - `npm run typecheck`, `npm run lint` (`0` errors), and `npm test` (`7/7` passed)
- [ ] **Week 2 — HTTP/SSE Edge Transport, OAuth/JWT Scope Middleware & Rulepack Signing**
  - Stateless Worker adapter wired to `AuthPort`, `AuditPort`, `ApprovalPort`
  - Signed rulepack manifest & deterministic replay verification
- [ ] **Week 3 — Glama/Registry Packaging, Read-Only Observability & Final Release Gate**
  - Registry metadata validation & production telemetry schemas
  - Final security/BOLA/PII-zero audit prior to release

## Safety & Release Flags

- `deploy_executed: false`
- `pushed_to_origin: false`
- `npm_published: false`
- `registry_published: false`
