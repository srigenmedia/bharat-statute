import { type JsonRpcRequest } from "../../../src/mcp/serverAdapter.js";

export const SUPPORTED_MCP_VERSIONS: ReadonlySet<string> = new Set([
  "2026-07-28",
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
]);

const TEXT_ENCODER = new TextEncoder();
const FORBIDDEN_QUERY_TOKEN_KEYS: ReadonlySet<string> = new Set([
  "access_token",
  "token",
  "api_key",
  "apikey",
  "bearer",
  "jwt",
  "auth",
]);

function jsonError(body: unknown, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...(extraHeaders ?? {}) },
  });
}

function measureJsonDepth(root: unknown, maxDepth: number): number {
  const stack: Array<{ readonly val: unknown; readonly depth: number }> = [{ val: root, depth: 0 }];
  let highest = 0;
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || cur.val === null || typeof cur.val !== "object") continue;
    const nextDepth = cur.depth + 1;
    if (nextDepth > highest) highest = nextDepth;
    if (highest > maxDepth) return highest;
    if (Array.isArray(cur.val)) {
      for (const item of cur.val) stack.push({ val: item, depth: nextDepth });
    } else {
      for (const item of Object.values(cur.val as Record<string, unknown>)) {
        stack.push({ val: item, depth: nextDepth });
      }
    }
  }
  return highest;
}

export function validateMcpTransportHeaders(request: Request, allowedOrigin: string): Response | null {
  const reqUrl = new URL(request.url);
  for (const key of reqUrl.searchParams.keys()) {
    if (FORBIDDEN_QUERY_TOKEN_KEYS.has(key.toLowerCase())) {
      return jsonError(
        { error: "TOKEN_IN_QUERY_FORBIDDEN", detail: "Credentials must be sent in the Authorization header, never in URI query parameters." },
        401,
        { "www-authenticate": `Bearer resource_metadata="${allowedOrigin}/.well-known/oauth-protected-resource", error="invalid_request"` },
      );
    }
  }
  const reqOrigin = request.headers.get("origin");
  if (reqOrigin !== null && reqOrigin !== allowedOrigin) {
    return jsonError({ error: "FORBIDDEN_ORIGIN", detail: "Origin header is not on the MCP allow-list." }, 403);
  }
  const protoHdr = request.headers.get("mcp-protocol-version")?.trim();
  if (protoHdr && !SUPPORTED_MCP_VERSIONS.has(protoHdr)) {
    return jsonError({ error: "UNSUPPORTED_PROTOCOL_VERSION", supported: [...SUPPORTED_MCP_VERSIONS] }, 400);
  }
  const contentLenRaw = request.headers.get("content-length");
  if (contentLenRaw) {
    const contentLen = Number(contentLenRaw);
    if (Number.isFinite(contentLen) && contentLen > 65536) {
      return jsonError({ error: "PAYLOAD_TOO_LARGE", max_bytes: 65536 }, 413);
    }
  }
  return null;
}

export async function parseBoundedJsonRpc(
  request: Request,
  maxBytes = 65536,
  maxDepth = 16,
): Promise<{ readonly ok: true; readonly rpcReq: JsonRpcRequest } | { readonly ok: false; readonly response: Response }> {
  const raw = await request.text();
  if (TEXT_ENCODER.encode(raw).byteLength > maxBytes) {
    return { ok: false, response: jsonError({ error: "PAYLOAD_TOO_LARGE", max_bytes: maxBytes }, 413) };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, response: jsonError({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "PARSE_ERROR" } }, 400) };
  }
  if (measureJsonDepth(parsed, maxDepth) > maxDepth) {
    return { ok: false, response: jsonError({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "MAX_DEPTH_EXCEEDED" } }, 400) };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || typeof (parsed as Record<string, unknown>).method !== "string") {
    return { ok: false, response: jsonError({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "INVALID_REQUEST" } }, 400) };
  }
  return { ok: true, rpcReq: parsed as JsonRpcRequest };
}
