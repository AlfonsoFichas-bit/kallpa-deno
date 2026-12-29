import { DEFAULT_API_BASE_URL } from "../api/config.ts";

export const REFRESH_COOKIE_NAME = "kallpa_rt";
const REFRESH_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days per docs/API.md

export function getServerApiBaseUrl(): string {
  const fromEnv = Deno.env.get("API_BASE_URL") ??
    Deno.env.get("VITE_API_BASE_URL") ??
    DEFAULT_API_BASE_URL;
  return fromEnv.trim().replace(/\/+$/, "") || DEFAULT_API_BASE_URL;
}

export function isSecureRequest(req: Request): boolean {
  const appEnv = Deno.env.get("APP_ENV") ?? Deno.env.get("DENO_ENV") ?? "";
  if (appEnv.toLowerCase() === "production") {
    return true;
  }
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function readRefreshCookie(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const name = pair.slice(0, idx).trim();
    if (name === REFRESH_COOKIE_NAME) {
      const value = pair.slice(idx + 1).trim();
      if (!value) return null;
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

export function buildRefreshCookieHeader(token: string, req: Request): string {
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/api/auth",
    "SameSite=Lax",
    `Max-Age=${REFRESH_MAX_AGE_SECONDS}`,
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearRefreshCookieHeader(req: Request): string {
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    "HttpOnly",
    "Path=/api/auth",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/**
 * Validates Origin and Sec-Fetch-Site headers on cookie-bearing auth mutations
 * to mitigate CSRF attacks.
 */
export function verifySameOriginCsrf(req: Request): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "same-site" &&
    secFetchSite !== "none"
  ) {
    return false;
  }

  const origin = req.headers.get("origin");
  if (!origin) {
    // Allow non-browser or same-origin requests without Origin header when Sec-Fetch-Site didn't reject
    return true;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const forwardedHost = req.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    .trim()
    .toLowerCase();
  const hostHeader = req.headers.get("host")?.trim().toLowerCase();
  let reqHost = "";
  try {
    reqHost = new URL(req.url).host.toLowerCase();
  } catch {
    reqHost = "";
  }

  return (
    originHost === forwardedHost ||
    originHost === hostHeader ||
    originHost === reqHost
  );
}

export function buildSecurityHeaders(
  apiBaseUrl: string,
): Record<string, string> {
  let apiOrigin = DEFAULT_API_BASE_URL;
  try {
    apiOrigin = new URL(apiBaseUrl).origin;
  } catch {
    apiOrigin = DEFAULT_API_BASE_URL;
  }

  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: http: data:",
    "font-src 'self'",
    `connect-src 'self' ${apiOrigin}`,
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

  return {
    "Content-Security-Policy": csp,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
}
