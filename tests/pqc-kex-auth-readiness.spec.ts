import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GOOGLE_JWKS_URL, verifyGoogleOidcToken } from "../edge/src/auth/googleOidc.js";

const CLIENT_ID = "881404917699-1ebhr621t0068i9uqj19tdd0g935936s.apps.googleusercontent.com";
const NOW_EPOCH_SEC = 1_796_000_000;
const TEXT_ENCODER = new TextEncoder();

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? TEXT_ENCODER.encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signEs384Jwt(
  header: Record<string, unknown>,
  claims: Record<string, unknown>,
  privateKey: CryptoKey,
): Promise<string> {
  const hSeg = toBase64Url(JSON.stringify(header));
  const pSeg = toBase64Url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-384" },
    privateKey,
    TEXT_ENCODER.encode(`${hSeg}.${pSeg}`),
  );
  return `${hSeg}.${pSeg}.${toBase64Url(new Uint8Array(sig))}`;
}

describe("BharatStatute PQC KEX & Auth Readiness", () => {
  it("pins docker/mcp-bridge/Dockerfile to node:24- (OpenSSL 3.5+ native TLS 1.3 X25519MLKEM768)", () => {
    const dockerfile = readFileSync(resolve(process.cwd(), "docker/mcp-bridge/Dockerfile"), "utf8");
    expect(dockerfile).toMatch(/^FROM\s+node:24-/m);
  });

  it("verifies a native WebCrypto P-384 (ES384) OIDC JWT and rejects a tampered signature", async () => {
    const pair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-384" },
      true,
      ["sign", "verify"],
    );
    const pubJwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as Record<string, unknown>;
    const fetchFn = async (url: string): Promise<Response> => {
      expect(url).toBe(GOOGLE_JWKS_URL);
      return new Response(
        JSON.stringify({ keys: [{ ...pubJwk, kid: "p384-kid-1", use: "sig", alg: "ES384" }] }),
        { status: 200, headers: { "content-type": "application/json", "cache-control": "max-age=300" } },
      );
    };

    const validJwt = await signEs384Jwt(
      { alg: "ES384", kid: "p384-kid-1", typ: "JWT" },
      {
        iss: "https://accounts.google.com",
        aud: CLIENT_ID,
        exp: NOW_EPOCH_SEC + 3600,
        email: "Security@Firm.in",
        email_verified: true,
      },
      pair.privateKey,
    );

    const okRes = await verifyGoogleOidcToken(validJwt, CLIENT_ID, NOW_EPOCH_SEC, fetchFn);
    expect(okRes).toEqual({ ok: true, email: "security@firm.in" });

    const [hSeg, pSeg, sSeg] = validJwt.split(".");
    const tamperedSig = `${sSeg?.slice(0, -1) ?? ""}${sSeg?.endsWith("A") ? "B" : "A"}`;
    const tamperedRes = await verifyGoogleOidcToken(`${hSeg}.${pSeg}.${tamperedSig}`, CLIENT_ID, NOW_EPOCH_SEC, fetchFn);
    expect(tamperedRes).toEqual({ ok: false, error: "INVALID_GOOGLE_TOKEN" });
  });
});
