const ANON_BUCKETS = new Map<string, { count: number; resetAtMs: number }>();

export async function allowAnonymousMcpBurst(request: Request, maxRpm = 20): Promise<boolean> {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mcp:${ip}`));
  const ipKey = Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
  const now = Date.now();
  const cur = ANON_BUCKETS.get(ipKey);
  if (!cur || now >= cur.resetAtMs) {
    ANON_BUCKETS.set(ipKey, { count: 1, resetAtMs: now + 60_000 });
    return true;
  }
  if (cur.count >= maxRpm) return false;
  cur.count += 1;
  return true;
}