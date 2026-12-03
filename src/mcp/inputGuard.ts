import { type CanonicalValue } from "../domain/types.js";
import { type GuardErrorCode, type GuardFailure, type GuardFaultCode, type GuardOutcome } from "./guardTypes.js";
import { type JsonSchemaProperty, type ToolInputSchema } from "./toolCatalog.js";

const INJECTION_PATTERNS: readonly RegExp[] = [
  /\.\.\//, /\.\.\\/, /'\s*or\s*1\s*=\s*1/i, /;\s*drop\s+table/i, /<\s*script\b/i, /\bunion\s+select\b/i,
];

const PII_PATTERNS: readonly { readonly label: string; readonly regex: RegExp }[] = [
  { label: "email address", regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  { label: "12-digit Aadhaar number", regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/ },
  { label: "16-digit payment card", regex: /\b(?:\d{4}[\s-]?){3}\d{4}\b/ },
  { label: "10-char PAN identifier", regex: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/ },
  { label: "Indian phone number", regex: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/ },
];

export type PlainObject = { readonly [key: string]: CanonicalValue };

function fail(error_code: GuardErrorCode, fault_code: GuardFaultCode, message: string): GuardFailure {
  return { ok: false, error_code, fault_code, message };
}

function isPlainObject(val: CanonicalValue | undefined): val is PlainObject {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function scanStringForSecurity(field: string, text: string): GuardFailure | null {
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      return fail("INVALID_ARGUMENTS", "ARG-02", `Blocked suspicious injection payload in field '${field}'.`);
    }
  }
  for (const pii of PII_PATTERNS) {
    if (pii.regex.test(text)) {
      return fail("PII_DETECTED", "PII-01", `Zero-PII wire guard rejected ${pii.label} in field '${field}'.`);
    }
  }
  return null;
}

function validatePropertyValue(key: string, val: CanonicalValue, prop: JsonSchemaProperty): GuardFailure | null {
  if (prop.type === "string") {
    if (typeof val !== "string") return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}' must be a string.`);
    const secErr = scanStringForSecurity(key, val);
    if (secErr) return secErr;
    if (prop.enum && !prop.enum.includes(val)) {
      return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}' must be one of: ${prop.enum.join(", ")}.`);
    }
    if (prop.pattern && !new RegExp(prop.pattern).test(val)) {
      return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}' failed format pattern ${prop.pattern}.`);
    }
    return null;
  }
  if (prop.type === "boolean") {
    return typeof val === "boolean" ? null : fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}' must be a boolean.`);
  }
  if (prop.type === "integer") {
    if (typeof val !== "number" || !Number.isInteger(val)) {
      return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}' must be an integer.`);
    }
    if (prop.minimum !== undefined && val < prop.minimum) {
      return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}' must be >= ${prop.minimum}.`);
    }
    if (prop.maximum !== undefined && val > prop.maximum) {
      return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}' must be <= ${prop.maximum}.`);
    }
    return null;
  }
  if (prop.type === "array") {
    if (!Array.isArray(val)) return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}' must be an array of strings.`);
    for (let idx = 0; idx < val.length; idx += 1) {
      const item = val[idx];
      if (typeof item !== "string") return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}[${idx}]' must be a string.`);
      const secErr = scanStringForSecurity(`${key}[${idx}]`, item);
      if (secErr) return secErr;
      if (prop.items?.enum && !prop.items.enum.includes(item)) {
        return fail("INVALID_ARGUMENTS", "ARG-01", `Field '${key}[${idx}]' must be one of: ${prop.items.enum.join(", ")}.`);
      }
    }
  }
  return null;
}

export function validateToolInputAgainstSchema(
  rawArgs: CanonicalValue | undefined,
  schema: ToolInputSchema,
): GuardOutcome<PlainObject> {
  if (!isPlainObject(rawArgs)) {
    return fail("INVALID_ARGUMENTS", "ARG-01", "Tool arguments must be a JSON object.");
  }
  const allowedKeys = new Set(Object.keys(schema.properties));
  for (const providedKey of Object.keys(rawArgs)) {
    if (!allowedKeys.has(providedKey)) {
      return fail("INVALID_ARGUMENTS", "ARG-03", `Unexpected extra property '${providedKey}' rejected.`);
    }
  }
  for (const reqKey of schema.required) {
    if (rawArgs[reqKey] === undefined) {
      return fail("INVALID_ARGUMENTS", "ARG-01", `Missing required property '${reqKey}'.`);
    }
  }
  for (const [key, val] of Object.entries(rawArgs)) {
    const propSchema = schema.properties[key];
    if (!propSchema || val === undefined) continue;
    const err = validatePropertyValue(key, val, propSchema);
    if (err) return err;
  }
  return { ok: true, value: rawArgs };
}
