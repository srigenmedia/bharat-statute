const PUBLIC_SITEMAP_PATHS = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/docs", changefreq: "weekly", priority: "0.8" },
  { path: "/diagnostic", changefreq: "weekly", priority: "0.8" },
  { path: "/pqc", changefreq: "weekly", priority: "0.7" },
  { path: "/security", changefreq: "monthly", priority: "0.6" },
  { path: "/terms", changefreq: "monthly", priority: "0.5" },
  { path: "/privacy", changefreq: "monthly", priority: "0.5" },
  { path: "/refund", changefreq: "monthly", priority: "0.5" },
  { path: "/contact", changefreq: "monthly", priority: "0.5" },
] as const;

const SITEMAP_LASTMOD = "2026-12-15";
export const STATUTE_HSTS = "max-age=63072000; includeSubDomains; preload";
export const STATUTE_PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=()";

export function renderSecurityTxtResponse(origin: string): Response {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const body = [
    "Contact: mailto:security@srigenmedia.com",
    "Contact: mailto:dpo@srigenmedia.com",
    "Expires: 2027-12-31T23:59:59.000Z",
    "Preferred-Languages: en, hi",
    `Canonical: ${cleanOrigin}/.well-known/security.txt`,
    `Policy: ${cleanOrigin}/security`,
    "",
  ].join("\n");
  return new Response(body, { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
}

export function renderRobotsResponse(origin: string): Response {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const body = ["User-agent: *", "Allow: /", "Disallow: /api/", "", `Sitemap: ${cleanOrigin}/sitemap.xml`, ""].join("\n");
  return new Response(body, { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

export function renderSitemapResponse(origin: string): Response {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const urls = PUBLIC_SITEMAP_PATHS.map((entry) => {
    const loc = `${cleanOrigin}${entry.path}`;
    return `  <url><loc>${loc}</loc><lastmod>${SITEMAP_LASTMOD}</lastmod><changefreq>${entry.changefreq}</changefreq><priority>${entry.priority}</priority></url>`;
  });
  const xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, "</urlset>", ""].join("\n");
  return new Response(xml, { status: 200, headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

export function handleStatuteSeoRoute(pathname: string, origin: string): Response | null {
  if (pathname === "/robots.txt") return renderRobotsResponse(origin);
  if (pathname === "/sitemap.xml") return renderSitemapResponse(origin);
  if (pathname === "/.well-known/security.txt") return renderSecurityTxtResponse(origin);
  return null;
}
