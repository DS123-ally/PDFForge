const STATIC_ROUTES = new Set([
  "/",
  "/about",
  "/offline",
  "/privacy",
  "/tools",
  "/workspace",
]);

export function safeMetricsUrl(rawUrl: string, origin: string): string | null {
  try {
    const url = new URL(rawUrl, origin);
    if (url.origin !== origin) return null;

    const path = url.pathname.replace(/\/$/, "") || "/";
    let safePath: string;
    if (STATIC_ROUTES.has(path)) safePath = path;
    else if (/^\/tools\/[a-z-]+$/.test(path)) safePath = "/tools/[tool]";
    else if (/^\/compare\/[a-z-]+$/.test(path)) safePath = "/compare/[product]";
    else if (/^\/for\/[a-z-]+$/.test(path)) safePath = "/for/[audience]";
    else return null;

    return new URL(safePath, origin).toString();
  } catch {
    return null;
  }
}

export function safePageView<
  T extends { type: "pageview" | "event"; url: string },
>(event: T, origin: string): T | null {
  if (event.type !== "pageview") return null;
  const url = safeMetricsUrl(event.url, origin);
  return url ? { ...event, url } : null;
}

export function safeWebVital<
  T extends { type: "vital"; url: string; route?: string },
>(event: T, origin: string): T | null {
  const url = safeMetricsUrl(event.url, origin);
  return url ? { ...event, url, route: new URL(url).pathname } : null;
}
