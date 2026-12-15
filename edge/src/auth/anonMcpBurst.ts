type BurstWindow = { count: number; resetAtMs: number };

const ANON_BUCKETS_10S = new Map<string, BurstWindow>();
const ANON_BUCKETS_60S = new Map<string, BurstWindow>();

function consumeWindow(buckets: Map<string, BurstWindow>, key: string, limit: number, windowMs: number, now: number): number | null {
  const cur = buckets.get(key);
  if (!cur || now >= cur.resetAtMs) {
    buckets.set(key, { count: 1, resetAtMs: now + windowMs });
    return null;
  }
  if (cur.count >= limit) return Math.max(1, Math.ceil((cur.resetAtMs - now) / 1000));
  cur.count += 1;
  return null;
}

export async function checkAnonymousMcpBurst(
  request: Request,
  maxPer10s = 15,
  maxPerMin = 40,
): Promise<{ readonly allowed: boolean; readonly retryAfterSec: number }> {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mcp:${ip}`));
  const ipKey = Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
  const now = Date.now();
  const retry10 = consumeWindow(ANON_BUCKETS_10S, ipKey, maxPer10s, 10_000, now);
  if (retry10 !== null) return { allowed: false, retryAfterSec: retry10 };
  const retry60 = consumeWindow(ANON_BUCKETS_60S, ipKey, maxPerMin, 60_000, now);
  if (retry60 !== null) return { allowed: false, retryAfterSec: retry60 };
  return { allowed: true, retryAfterSec: 0 };
}

export async function allowAnonymousMcpBurst(request: Request, maxRpm = 20): Promise<boolean> {
  const res = await checkAnonymousMcpBurst(request, maxRpm, maxRpm);
  return res.allowed;
}

export function rateLimited429Response(retryAfterSec: number): Response {
  return new Response(
    JSON.stringify({ error: "RATE_LIMITED", detail: "Anonymous MCP burst cap exceeded.", retry_after_sec: retryAfterSec }),
    {
      status: 429,
      headers: { "content-type": "application/json; charset=utf-8", "retry-after": String(retryAfterSec) },
    },
  );
}

export function resetAnonymousMcpBurstForTests(): void {
  ANON_BUCKETS_10S.clear();
  ANON_BUCKETS_60S.clear();
}
