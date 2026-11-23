import { type CanonicalValue } from "../domain/types.js";
import { type JsonRpcRequest, type JsonRpcResponse } from "./serverAdapter.js";

export type TransportHttpResponse = {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  text(): Promise<string>;
};

export type FetchLike = (
  url: string,
  init: {
    readonly method: "POST";
    readonly headers: { readonly "content-type": "application/json" };
    readonly body: string;
    readonly signal: AbortSignal;
  },
) => Promise<TransportHttpResponse>;

export type SleepLike = (ms: number) => Promise<void>;

export type TransportOptions = {
  readonly url: string;
  readonly fetchFn: FetchLike;
  readonly sleepFn: SleepLike;
  readonly timeoutMs?: number;
  readonly baseDelayMs?: number;
  readonly maxRetries?: number;
};

export type TransportOutcome = {
  readonly response: JsonRpcResponse;
  readonly retries_attempted: number;
  readonly fault_code?: "ERR-01" | "ERR-02" | "ERR-03";
};

function parseRetryAfterMs(headerVal: string | null, fallbackMs: number): number {
  if (!headerVal) return fallbackMs;
  const seconds = Number(headerVal.trim());
  return Number.isFinite(seconds) && seconds >= 0 ? Math.min(seconds * 1000, 100) : fallbackMs;
}

function isRecordValue(val: unknown): val is { readonly [key: string]: CanonicalValue } {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function buildTransportError(
  id: JsonRpcRequest["id"],
  code: number,
  message: string,
  faultCode: "ERR-01" | "ERR-02" | "ERR-03",
  retriesAttempted: number,
  detail: string,
): TransportOutcome {
  return {
    retries_attempted: retriesAttempted,
    fault_code: faultCode,
    response: {
      jsonrpc: "2.0",
      id,
      error: {
        code,
        message,
        data: { fault_code: faultCode, retries_attempted: retriesAttempted, detail },
      },
    },
  };
}

export async function sendJsonRpcWithRetry(
  req: JsonRpcRequest,
  opts: TransportOptions,
): Promise<TransportOutcome> {
  const timeoutMs = opts.timeoutMs ?? 2000;
  const baseDelayMs = opts.baseDelayMs ?? 15;
  const maxRetries = Math.min(opts.maxRetries ?? 2, 2);
  let retriesAttempted = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const httpResp = await opts.fetchFn(opts.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(req),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (httpResp.status === 429) {
        if (attempt < maxRetries) {
          retriesAttempted += 1;
          await opts.sleepFn(parseRetryAfterMs(httpResp.headers.get("retry-after"), baseDelayMs * (attempt + 1)));
          continue;
        }
        return buildTransportError(req.id, -32029, "RATE_LIMITED", "ERR-01", retriesAttempted, "HTTP 429 persisted after retry cap.");
      }

      if (httpResp.status >= 500) {
        if (attempt < maxRetries) {
          retriesAttempted += 1;
          await opts.sleepFn(baseDelayMs * (attempt + 1));
          continue;
        }
        return buildTransportError(req.id, -32050, "UPSTREAM_ERROR", "ERR-02", retriesAttempted, `HTTP ${httpResp.status} persisted after retry cap.`);
      }

      const rawText = await httpResp.text();
      try {
        const parsed: unknown = JSON.parse(rawText);
        if (!isRecordValue(parsed) || parsed["jsonrpc"] !== "2.0") {
          return buildTransportError(req.id, -32700, "MALFORMED_JSON_RESPONSE", "ERR-02", retriesAttempted, "Response missing valid JSON-RPC 2.0 envelope.");
        }
        return { response: parsed as unknown as JsonRpcResponse, retries_attempted: retriesAttempted };
      } catch {
        return buildTransportError(req.id, -32700, "MALFORMED_JSON_RESPONSE", "ERR-02", retriesAttempted, "Failed to parse truncated or malformed JSON response.");
      }
    } catch (err) {
      clearTimeout(timer);
      const isAbort = controller.signal.aborted || (err instanceof Error && err.name === "AbortError");
      if (isAbort) {
        return buildTransportError(req.id, -32008, "DEADLINE_EXCEEDED", "ERR-03", retriesAttempted, `Request aborted after ${timeoutMs}ms timeout.`);
      }
      if (attempt < maxRetries) {
        retriesAttempted += 1;
        await opts.sleepFn(baseDelayMs * (attempt + 1));
        continue;
      }
      const msg = err instanceof Error ? err.message : "Transport error";
      return buildTransportError(req.id, -32050, "TRANSPORT_FAILURE", "ERR-02", retriesAttempted, msg);
    }
  }

  return buildTransportError(req.id, -32050, "UPSTREAM_ERROR", "ERR-02", retriesAttempted, "Retry loop exhausted.");
}
