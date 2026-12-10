export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

export type GoogleOidcFetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type GoogleOidcResult =
  | { readonly ok: true; readonly email: string }
  | { readonly ok: false; readonly error: "INVALID_GOOGLE_TOKEN" | "GOOGLE_TOKEN_UNVERIFIED" };

type GoogleJwk = {
  readonly kid?: unknown;
  readonly kty?: unknown;
  readonly use?: unknown;
  readonly alg?: unknown;
  readonly n?: unknown;
  readonly e?: unknown;
  readonly crv?: unknown;
  readonly x?: unknown;
  readonly y?: unknown;
};

type SupportedAlg = "RS256" | "ES384";

type MatchedJwk =
  | { readonly alg: "RS256"; readonly n: string; readonly e: string }
  | { readonly alg: "ES384"; readonly x: string; readonly y: string };

type JwksCacheEntry = {
  readonly keys: readonly GoogleJwk[];
  readonly expiresAtSec: number;
};

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VALID_ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);
const DEFAULT_JWKS_TTL_SEC = 300;
const MAX_JWKS_TTL_SEC = 86400;
const CLOCK_SKEW_SEC = 60;

const jwksCache = new WeakMap<GoogleOidcFetchLike, JwksCacheEntry>();

function decodeBase64Url(segment: string): Uint8Array | null {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function parseJsonRecord(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(TEXT_DECODER.decode(bytes));
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function parseCacheTtlSeconds(cacheControl: string | null): number {
  if (!cacheControl) return DEFAULT_JWKS_TTL_SEC;
  if (/\b(?:no-store|no-cache)\b/i.test(cacheControl)) return 0;
  const match = /\bmax-age=(\d+)\b/i.exec(cacheControl);
  if (!match?.[1]) return DEFAULT_JWKS_TTL_SEC;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, MAX_JWKS_TTL_SEC);
}

function parseSupportedAlg(alg: unknown): SupportedAlg | null {
  // pqc-waiver(2026-12-07..2027-06-30): Google OIDC JWKS upstream currently issues RS256
  if (alg === "RS256" || alg === "ES384") return alg;
  return null;
}

function findMatchingJwk(keys: readonly GoogleJwk[], kid: string, alg: SupportedAlg): MatchedJwk | null {
  for (const key of keys) {
    if (key.kid !== kid || (key.use !== undefined && key.use !== "sig")) continue;
    if (
      alg === "RS256" &&
      key.kty === "RSA" &&
      (key.alg === undefined || key.alg === "RS256") &&
      typeof key.n === "string" &&
      key.n.length > 0 &&
      typeof key.e === "string" &&
      key.e.length > 0
    ) {
      return { alg: "RS256", n: key.n, e: key.e };
    }
    if (
      alg === "ES384" &&
      key.kty === "EC" &&
      key.crv === "P-384" &&
      (key.alg === undefined || key.alg === "ES384") &&
      typeof key.x === "string" &&
      key.x.length > 0 &&
      typeof key.y === "string" &&
      key.y.length > 0
    ) {
      return { alg: "ES384", x: key.x, y: key.y };
    }
  }
  return null;
}

async function fetchGoogleJwks(
  fetchFn: GoogleOidcFetchLike,
  nowEpochSec: number,
): Promise<readonly GoogleJwk[] | null> {
  let res: Response;
  try {
    res = await fetchFn(GOOGLE_JWKS_URL, { method: "GET" });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  let parsed: unknown;
  try {
    parsed = await res.json();
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const rawKeys = (parsed as { readonly keys?: unknown }).keys;
  if (!Array.isArray(rawKeys)) return null;
  const keys = rawKeys.filter(
    (item): item is GoogleJwk => item !== null && typeof item === "object" && !Array.isArray(item),
  );
  const ttlSec = parseCacheTtlSeconds(res.headers.get("cache-control"));
  if (ttlSec > 0) {
    jwksCache.set(fetchFn, { keys, expiresAtSec: nowEpochSec + ttlSec });
  } else {
    jwksCache.delete(fetchFn);
  }
  return keys;
}

async function resolveSigningJwk(
  kid: string,
  alg: SupportedAlg,
  nowEpochSec: number,
  fetchFn: GoogleOidcFetchLike,
): Promise<MatchedJwk | null> {
  const cached = jwksCache.get(fetchFn);
  if (cached && nowEpochSec < cached.expiresAtSec) {
    const hit = findMatchingJwk(cached.keys, kid, alg);
    if (hit) return hit;
  }
  const freshKeys = await fetchGoogleJwks(fetchFn, nowEpochSec);
  return freshKeys ? findMatchingJwk(freshKeys, kid, alg) : null;
}

async function verifyJwkSignature(jwk: MatchedJwk, sigBytes: Uint8Array, signingInputBytes: Uint8Array): Promise<boolean> {
  const sig = Uint8Array.from(sigBytes);
  const msg = Uint8Array.from(signingInputBytes);
  if (jwk.alg === "RS256") {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sig, msg);
  }
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-384", x: jwk.x, y: jwk.y, ext: true },
    { name: "ECDSA", namedCurve: "P-384" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-384" }, key, sig, msg);
}

function isValidEmail(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

export async function verifyGoogleOidcToken(
  idToken: string,
  expectedClientId: string,
  nowEpochSec: number,
  fetchFn: GoogleOidcFetchLike,
): Promise<GoogleOidcResult> {
  const parts = idToken.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return { ok: false, error: "INVALID_GOOGLE_TOKEN" };
  }
  const [hSeg, pSeg, sSeg] = parts;
  const [headerBytes, payloadBytes, sigBytes] = [
    decodeBase64Url(hSeg),
    decodeBase64Url(pSeg),
    decodeBase64Url(sSeg),
  ];
  if (!headerBytes || !payloadBytes || !sigBytes) {
    return { ok: false, error: "INVALID_GOOGLE_TOKEN" };
  }
  const [header, claims] = [parseJsonRecord(headerBytes), parseJsonRecord(payloadBytes)];
  const alg = header ? parseSupportedAlg(header.alg) : null;
  if (!header || !claims || !alg || typeof header.kid !== "string" || header.kid.length === 0) {
    return { ok: false, error: "INVALID_GOOGLE_TOKEN" };
  }

  const jwk = await resolveSigningJwk(header.kid, alg, nowEpochSec, fetchFn);
  if (!jwk) {
    return { ok: false, error: "INVALID_GOOGLE_TOKEN" };
  }

  let signatureValid = false;
  try {
    signatureValid = await verifyJwkSignature(jwk, sigBytes, TEXT_ENCODER.encode(`${hSeg}.${pSeg}`));
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) {
    return { ok: false, error: "INVALID_GOOGLE_TOKEN" };
  }

  const issValid = typeof claims.iss === "string" && VALID_ISSUERS.has(claims.iss);
  const audValid = claims.aud === expectedClientId;
  const expValid = typeof claims.exp === "number" && Number.isFinite(claims.exp) && claims.exp > nowEpochSec;
  const nbfValid = claims.nbf === undefined || (typeof claims.nbf === "number" && Number.isFinite(claims.nbf) && claims.nbf <= nowEpochSec + CLOCK_SKEW_SEC);
  const emailVerified = claims.email_verified === true;

  if (!issValid || !audValid || !expValid || !nbfValid || !emailVerified || !isValidEmail(claims.email)) {
    return { ok: false, error: "GOOGLE_TOKEN_UNVERIFIED" };
  }
  return { ok: true, email: claims.email.trim().toLowerCase() };
}
