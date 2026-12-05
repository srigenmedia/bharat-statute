#!/usr/bin/env node
// Shared Zero-Simulation, Secret-Fallback & Brand-Firewall Static Gate (<=120 LOC)
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const REPO_NAME = path.basename(ROOT).toLowerCase();
const IS_B2B_REPO = ["bharatstatute", "craftci", "kavachkya", "sovereignroute"].includes(REPO_NAME);
const SCAN_DIRS = ["src", "edge", "backend", "web", "frontend", "packages"];
const SKIP_RE = /[\\/](node_modules|dist|build|\.git|\.wrangler|tests|test|__tests__|__mocks__|coverage|fixtures|scripts|docs)[\\/]/i;
const TEST_FILE_RE = /\.(spec|test|d)\.(ts|tsx|js|jsx|mjs|cjs)$/i;
const EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs)$/i;

const RULES = [
  { id: "MOCK_AWS_CREDS", re: /MOCK_AKIA_DRYRUN|mock_secret_dryrun/i },
  { id: "PROD_TURNSTILE_BYPASS", re: /cleanToken\s*===\s*["']pass["']|cleanToken\.startsWith\(\s*["']test_["']\s*\)/ },
  { id: "HARDCODED_DEV_SECRET", re: /kavach-kya-dev-webhook-hmac-secret|0123456789abcdef0123456789abcdef|vashishta_default_shared_secret|sovereign-route-audit-export/i },
  { id: "FAKE_KYC_OR_ACCOUNT", re: /"ABCDE1234F"|'ABCDE1234F'|acc_vashishta_acharya_hold/ },
  { id: "FAKE_SAVINGS_DEFAULT", re: /DEFAULT_BASELINE_USD\s*=\s*20000|DEFAULT_ACTUAL_USD\s*=\s*8950/ },
  { id: "HARDCODED_UI_ENTRIES", re: /\bconst\s+INITIAL_ENTRIES\b|Simulate\s+\{s\}/ },
  { id: "HARDCODED_BADGE_96", re: /generateCraftBadgeSvg\([^)]*,\s*96\s*\)/ },
  { id: "UNSETTERED_RECEIPTS_STATE", re: /const\s+\[\s*receipts\s*\]\s*=\s*useState/ },
  { id: "LOCALSTORAGE_RAW_JWT", re: /localStorage\.setItem\([^)]*(vashishta_auth_token|vashishta_wallet_session_token|raw_jwt)/i },
  { id: "SILENT_RAG_FALLBACK_OK", re: /ok:\s*true,\s*source:\s*["']DETERMINISTIC_FALLBACK["']/ },
];

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (SKIP_RE.test(full + path.sep)) continue;
    if (ent.isDirectory()) walk(full, out);
    else if (EXT_RE.test(ent.name) && !TEST_FILE_RE.test(ent.name)) out.push(full);
  }
}

const files = [];
for (const d of SCAN_DIRS) walk(path.join(ROOT, d), files);

const violations = [];
for (const file of files) {
  const rel = path.relative(ROOT, file);
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const rule of RULES) {
      if (rule.re.test(line)) {
        violations.push(`${rule.id} | ${rel}:L${idx + 1} | ${line.trim().slice(0, 120)}`);
      }
    }
    if (IS_B2B_REPO && /(vashishta|kundli)\.srigenmedia\.com/i.test(line)) {
      violations.push(`B2B_BRAND_LEAK | ${rel}:L${idx + 1} | ${line.trim().slice(0, 120)}`);
    }
  });
}

if (violations.length > 0) {
  console.error(`ZERO-SIM GATE FAILED (${violations.length} violation(s) in ${REPO_NAME}):`);
  for (const v of violations) console.error("  - " + v);
  process.exit(1);
}
console.log(`ZERO-SIM GATE PASS: ${files.length} production files scanned in ${REPO_NAME} (0 violations).`);
