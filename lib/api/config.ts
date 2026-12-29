export const DEFAULT_API_BASE_URL = "http://localhost:8080";

let runtimeApiBaseUrlOverride: string | null = null;

function sanitizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/**
 * Allows setting the API base URL provided by the server shell (or tests)
 * in a single centralized module without duplicating URLs in components.
 */
export function setClientApiBaseUrl(url: string | null): void {
  runtimeApiBaseUrlOverride = url ? sanitizeBaseUrl(url) : null;
}

export function getClientApiBaseUrl(): string {
  if (runtimeApiBaseUrlOverride) {
    return runtimeApiBaseUrlOverride;
  }
  const metaEnv = (import.meta as { env?: Record<string, string | undefined> })
    .env;
  const viteUrl = metaEnv?.VITE_API_BASE_URL;
  if (viteUrl && viteUrl.trim().length > 0) {
    return sanitizeBaseUrl(viteUrl);
  }
  return DEFAULT_API_BASE_URL;
}
