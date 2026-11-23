export declare const DEFAULT_MCP_URL: string;

export declare function sanitizeDiagnosticText(text: string, apiKey?: string): string;

export type BridgeFetchResponse = {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  text(): Promise<string>;
};

export type BridgeFetchLike = (
  url: string,
  init: {
    readonly method: "POST";
    readonly headers: Readonly<Record<string, string>>;
    readonly body: string;
    readonly signal: AbortSignal;
  },
) => Promise<BridgeFetchResponse>;

export type BridgeOptions = {
  readonly url?: string;
  readonly apiKey?: string;
  readonly fetchFn?: BridgeFetchLike;
  readonly sleepFn?: (ms: number) => Promise<void>;
  readonly timeoutMs?: number;
  readonly baseDelayMs?: number;
  readonly maxRetryDelayMs?: number;
  readonly maxRetries?: number;
  readonly logErr?: (line: string) => void;
};

export type BridgeOutcome = {
  readonly retries_attempted: number;
  readonly fault_code?: string;
  readonly response: {
    readonly jsonrpc: "2.0";
    readonly id: string | number | null;
    readonly result?: unknown;
    readonly error?: { readonly code: number; readonly message: string; readonly data?: Record<string, unknown> };
  } | null;
};

export declare function createBridgeClient(options?: BridgeOptions): {
  readonly sendJsonRpc: (req: { readonly jsonrpc: "2.0"; readonly id?: string | number | null; readonly method: string; readonly params?: unknown }) => Promise<BridgeOutcome>;
};
