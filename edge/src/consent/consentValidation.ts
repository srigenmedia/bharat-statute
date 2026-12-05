import { validateToolInputAgainstSchema } from "../../../src/mcp/inputGuard.js";
import { type ToolInputSchema } from "../../../src/mcp/toolCatalog.js";
import { CONSENT_LANG_CODES, isConsentLangCode } from "./consentLanguages.js";

export type PurposeItem = {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly required?: boolean;
};

export type SiteRow = {
  readonly site_id: string;
  readonly tenant_id: string;
  readonly site_name: string;
  readonly allowed_origins_json: string;
  readonly grievance_email: string;
  readonly dpo_url: string;
  readonly notice_version: string;
  readonly purposes_json: string;
  readonly default_lang: string;
  readonly enabled_langs_json: string;
  readonly tier_id: string;
  readonly monthly_receipt_limit: number;
  readonly show_badge: number;
  readonly created_at: string;
  readonly updated_at: string;
  readonly current_month_receipts?: number;
};

export type ReceiptRow = {
  readonly receipt_id: string;
  readonly site_id: string;
  readonly token_sha256: string;
  readonly action: string;
  readonly notice_version: string;
  readonly language: string;
  readonly purposes_json: string;
  readonly receipt_sha256: string;
  readonly created_at: string;
};

export const SITE_ID_RE = /^pk_dpdp_live_[0-9a-f]{24}$/;
export const RCPT_ID_RE = /^rcpt_dpdp_[0-9a-f]{20}$/;
export const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;

const SAFE_STR: ToolInputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["v"],
  properties: { v: { type: "string", description: "Safe string" } },
};

const DEFAULT_PURPOSES: readonly PurposeItem[] = [
  { id: "essential", label: "Essential Service Security", description: "Required for session integrity and fraud prevention.", required: true },
  { id: "analytics", label: "Product Analytics", description: "Helps improve reliability without cross-site tracking.", required: false },
  { id: "communications", label: "Service Updates", description: "Transactional and product updates you opt into.", required: false },
];

export const safeText = (v: unknown): boolean =>
  typeof v === "string" && v.trim().length > 0 && validateToolInputAgainstSchema({ v: v.trim() }, SAFE_STR).ok;

export const csvCell = (v: string): string => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

export function normalizeOrigins(raw: unknown): readonly string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 10) return null;
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") return null;
    try {
      const u = new URL(item.trim());
      if (u.protocol !== "https:") return null;
      out.push(u.origin);
    } catch { return null; }
  }
  return Array.from(new Set(out));
}

export function normalizePurposes(raw: unknown): readonly PurposeItem[] | null {
  if (raw === undefined) return DEFAULT_PURPOSES;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 12) return null;
  const out: PurposeItem[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") return null;
    const r = p as Record<string, unknown>;
    if (typeof r.id !== "string" || !/^[a-z0-9_-]{1,32}$/.test(r.id) || !safeText(r.label)) return null;
    out.push({ id: r.id, label: (r.label as string).trim(), description: safeText(r.description) ? (r.description as string).trim() : "", required: Boolean(r.required) });
  }
  return out;
}

export function normalizeLangs(raw: unknown): readonly string[] {
  if (raw === "all") return CONSENT_LANG_CODES;
  if (!Array.isArray(raw) || raw.length === 0) return ["en", "hi"];
  const valid = raw.filter((l): l is string => isConsentLangCode(l)).map((l) => l.trim().toLowerCase());
  return valid.length > 0 ? Array.from(new Set(valid)) : ["en", "hi"];
}
