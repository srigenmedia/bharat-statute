import process from "node:process";

export const DEFAULT_MCP_URL = "https://statute.srigenmedia.com/mcp";

export function sanitizeDiagnosticText(text, apiKey = "") {
  let out = String(text ?? "")
    .replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/\bAuthorization\s*:\s*[^\r\n]+/gi, "Authorization: [REDACTED]");
  const trimmedKey = String(apiKey || "").trim();
  if (trimmedKey.length >= 4) {
    out = out.split(trimmedKey).join("[REDACTED]");
  }
  return out;
}

function parseRetryAfterMs(headerVal, fallbackMs, maxRetryDelayMs) {
  if (!headerVal) return Math.min(fallbackMs, maxRetryDelayMs);
  const seconds = Number(String(headerVal).trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1000), maxRetryDelayMs);
  }
  return Math.min(fallbackMs, maxRetryDelayMs);
}

function parseJsonOrSse(rawText) {
  const trimmed = String(rawText ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    const lines = trimmed.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i].trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function makeErrorOutcome(id, code, message, faultCode, retriesAttempted, data = {}) {
  return {
    retries_attempted: retriesAttempted,
    fault_code: faultCode,
    response: {
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message, data: { fault_code: faultCode, retries_attempted: retriesAttempted, ...data } },
    },
  };
}

export function createBridgeClient(options = {}) {
  const url = options.url || DEFAULT_MCP_URL;
  const apiKey = String(options.apiKey || "").trim();
  const fetchFn = options.fetchFn || globalThis.fetch;
  const sleepFn = options.sleepFn || ((ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms)));
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 2000;
  const baseDelayMs = Number.isFinite(options.baseDelayMs) && options.baseDelayMs >= 0 ? options.baseDelayMs : 20;
  const maxRetryDelayMs = Number.isFinite(options.maxRetryDelayMs) && options.maxRetryDelayMs >= 0 ? options.maxRetryDelayMs : 5000;
  const maxRetries = Math.min(Number.isFinite(options.maxRetries) && options.maxRetries >= 0 ? options.maxRetries : 2, 2);
  const logErr = options.logErr || ((line) => process.stderr.write(`${sanitizeDiagnosticText(line, apiKey)}\n`));

  async function sendJsonRpc(req) {
    const headers = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
    };
    let retriesAttempted = 0;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller = new globalThis.AbortController();
      const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchFn(url, { method: "POST", headers, body: JSON.stringify(req), signal: controller.signal });
        globalThis.clearTimeout(timer);

        if (res.status === 429) {
          if (attempt < maxRetries) {
            retriesAttempted += 1;
            const delay = parseRetryAfterMs(res.headers.get("retry-after"), baseDelayMs * (2 ** attempt), maxRetryDelayMs);
            await sleepFn(delay);
            continue;
          }
          logErr("[bharat-statute-mcp] HTTP 429 rate limited after retries.");
          return makeErrorOutcome(req.id, -32029, "RATE_LIMITED", "ERR-01", retriesAttempted, { status: 429 });
        }

        if (res.status >= 500) {
          if (attempt < maxRetries) {
            retriesAttempted += 1;
            await sleepFn(Math.min(baseDelayMs * (2 ** attempt), maxRetryDelayMs));
            continue;
          }
          logErr(`[bharat-statute-mcp] Upstream HTTP ${res.status} persisted after ${retriesAttempted} retries.`);
          return makeErrorOutcome(req.id, -32050, "UPSTREAM_ERROR", "ERR-02", retriesAttempted, { status: res.status });
        }

        if (res.status === 401) {
          logErr("[bharat-statute-mcp] HTTP 401 Unauthorized. Obtain BHARAT_STATUTE_API_KEY at https://statute.srigenmedia.com");
          return makeErrorOutcome(req.id, -32001, "UNAUTHORIZED", "AUTH-401", retriesAttempted, {
            status: 401,
            action_url: "https://statute.srigenmedia.com",
          });
        }

        if (res.status === 402) {
          logErr("[bharat-statute-mcp] HTTP 402 Quota exhausted. Top up at https://statute.srigenmedia.com/#pricing");
          return makeErrorOutcome(req.id, -32002, "PAYMENT_REQUIRED", "PAY-402", retriesAttempted, {
            status: 402,
            overage_portal_url: "https://statute.srigenmedia.com/#pricing",
          });
        }

        const rawText = await res.text();
        if (res.status === 202 || res.status === 204) {
          return { response: null, retries_attempted: retriesAttempted };
        }
        const parsed = parseJsonOrSse(rawText);
        if (!parsed || parsed.jsonrpc !== "2.0") {
          logErr("[bharat-statute-mcp] Malformed or truncated upstream JSON-RPC response.");
          return makeErrorOutcome(req.id, -32700, "MALFORMED_JSON_RESPONSE", "ERR-02", retriesAttempted, { status: res.status });
        }
        return { response: parsed, retries_attempted: retriesAttempted };
      } catch (err) {
        globalThis.clearTimeout(timer);
        const isAbort = controller.signal.aborted || (err instanceof Error && err.name === "AbortError");
        if (isAbort) {
          logErr(`[bharat-statute-mcp] Request timed out after ${timeoutMs}ms.`);
          return makeErrorOutcome(req.id, -32008, "DEADLINE_EXCEEDED", "ERR-03", retriesAttempted, { timeout_ms: timeoutMs });
        }
        if (attempt < maxRetries) {
          retriesAttempted += 1;
          await sleepFn(Math.min(baseDelayMs * (2 ** attempt), maxRetryDelayMs));
          continue;
        }
        const safeMsg = sanitizeDiagnosticText(err instanceof Error ? err.message : "Transport error", apiKey);
        logErr(`[bharat-statute-mcp] Transport failure: ${safeMsg}`);
        return makeErrorOutcome(req.id, -32050, "TRANSPORT_FAILURE", "ERR-02", retriesAttempted, { detail: safeMsg });
      }
    }

    return makeErrorOutcome(req.id, -32050, "UPSTREAM_ERROR", "ERR-02", retriesAttempted);
  }

  return Object.freeze({ sendJsonRpc });
}
