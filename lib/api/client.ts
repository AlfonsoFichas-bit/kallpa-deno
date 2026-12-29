import { getClientApiBaseUrl } from "./config.ts";
import { ApiError } from "./errors.ts";
import {
  accessTokenSignal,
  claimsSignal,
  clearSessionState,
  ensureValidAccessToken,
  refreshSession,
  selectedStoreIdSignal,
} from "../auth/session.ts";

export interface ApiRequestOptions<T> {
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  /**
   * True for all store-scoped /v1/* endpoints.
   * False ONLY for /v1/stores/:id (takes ID from path; never sends X-Store-ID).
   */
  requiresStoreContext?: boolean;
  /** Sent ONLY on POST /v1/orders per AGENTS.md */
  idempotencyKey?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  parser: (data: unknown) => T;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_AUTO_RETRY_AFTER_SECONDS = 5;

let httpFetchImpl: typeof fetch = (...args) => fetch(...args);
let onUnauthorizedRedirect: (() => void) | null = null;

export function setHttpFetchForTesting(fn: typeof fetch): void {
  httpFetchImpl = fn;
}

export function resetHttpFetchForTesting(): void {
  httpFetchImpl = (...args) => fetch(...args);
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedRedirect = handler;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): string {
  const base = getClientApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${base}${normalizedPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

function parseRetryAfterSeconds(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const numeric = Number(headerValue.trim());
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.ceil(numeric);
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
    return diffSec > 0 ? diffSec : 1;
  }
  return null;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function readErrorPayload(
  res: Response,
): Promise<{ message: string; requestId: string | null }> {
  const requestId = res.headers.get("x-request-id");
  try {
    const json: unknown = await res.json();
    if (
      typeof json === "object" &&
      json !== null &&
      "message" in json &&
      typeof (json as { message: unknown }).message === "string"
    ) {
      return { message: (json as { message: string }).message, requestId };
    }
  } catch {
    // Fallback to HTTP status text
  }
  return { message: res.statusText || `HTTP ${res.status}`, requestId };
}

function handleSessionExpired(): void {
  clearSessionState();
  if (onUnauthorizedRedirect) {
    onUnauthorizedRedirect();
  } else if (
    typeof globalThis.location !== "undefined" &&
    globalThis.location.pathname !== "/login"
  ) {
    globalThis.location.assign("/login");
  }
}

export async function apiRequest<T>(options: ApiRequestOptions<T>): Promise<T> {
  const requiresStoreContext = options.requiresStoreContext ?? true;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const token = await ensureValidAccessToken();
  const claims = claimsSignal.value;
  if (!token || !claims) {
    handleSessionExpired();
    throw new ApiError({
      status: 401,
      rawMessage: "missing authorization header",
    });
  }

  // Enforce strict multi-tenant rules BEFORE dispatching any request
  let storeHeaderValue: string | null = null;
  if (requiresStoreContext) {
    if (claims.role === "superadmin") {
      const storeId = selectedStoreIdSignal.value;
      if (
        storeId === null ||
        !Number.isInteger(storeId) ||
        storeId <= 0
      ) {
        throw new ApiError({
          status: 400,
          rawMessage:
            "store context required: provide X-Store-ID header or store_id query parameter",
          userMessage:
            "Selecciona una tienda válida en el selector superior antes de consultar datos.",
        });
      }
      storeHeaderValue = String(storeId);
    }
    // For store_owner and sales_agent: NEVER attach X-Store-ID or ?store_id=
  }

  const url = buildUrl(options.path, options.query);

  const executeAttempt = async (
    bearerToken: string,
    hasRetriedAuth: boolean,
    hasRetriedRateLimit: boolean,
  ): Promise<T> => {
    const headers = new Headers();
    headers.set("Accept", "application/json");
    headers.set("Authorization", `Bearer ${bearerToken}`);

    if (storeHeaderValue !== null) {
      headers.set("X-Store-ID", storeHeaderValue);
    }

    let serializedBody: string | undefined;
    if (options.body !== undefined) {
      headers.set("Content-Type", "application/json");
      serializedBody = JSON.stringify(options.body);
    }

    if (
      options.idempotencyKey &&
      options.method === "POST" &&
      options.path === "/v1/orders"
    ) {
      headers.set("Idempotency-Key", options.idempotencyKey);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onExternalAbort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) {
        clearTimeout(timeoutId);
        throw new ApiError({
          status: 0,
          rawMessage: "aborted",
          userMessage: "La solicitud fue cancelada.",
          isAbort: true,
        });
      }
      options.signal.addEventListener("abort", onExternalAbort, { once: true });
    }

    let response: Response;
    try {
      response = await httpFetchImpl(url, {
        method: options.method,
        headers,
        body: serializedBody,
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener("abort", onExternalAbort);

      if (timedOut) {
        throw new ApiError({
          status: 0,
          rawMessage: "request timeout",
          userMessage:
            "La API tardó demasiado en responder. Verifica la conexión e intenta nuevamente.",
          isTimeout: true,
        });
      }
      if (
        options.signal?.aborted ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        throw new ApiError({
          status: 0,
          rawMessage: "aborted",
          userMessage: "La solicitud fue cancelada.",
          isAbort: true,
        });
      }
      throw new ApiError({
        status: 0,
        rawMessage: "network error",
        userMessage:
          `No se pudo conectar con la API de Kallpa (${getClientApiBaseUrl()}). Verifica que el servidor esté en ejecución y CORS habilitado.`,
        isNetworkError: true,
      });
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener("abort", onExternalAbort);
    }

    // Handle 401: single-flight refresh once, retry original request once
    if (response.status === 401) {
      if (!hasRetriedAuth) {
        const refreshedToken = await refreshSession();
        if (refreshedToken) {
          return await executeAttempt(
            refreshedToken,
            true,
            hasRetriedRateLimit,
          );
        }
      }
      handleSessionExpired();
      const { message, requestId } = await readErrorPayload(response);
      throw new ApiError({
        status: 401,
        rawMessage: message,
        requestId,
      });
    }

    // Handle 429: respect Retry-After with bounded backoff (max 1 automatic retry)
    if (response.status === 429) {
      const retryAfterSec = parseRetryAfterSeconds(
        response.headers.get("retry-after"),
      );
      if (
        !hasRetriedRateLimit &&
        retryAfterSec !== null &&
        retryAfterSec <= MAX_AUTO_RETRY_AFTER_SECONDS
      ) {
        await sleepWithAbort(retryAfterSec * 1000, options.signal);
        const currentToken = accessTokenSignal.value ?? bearerToken;
        return await executeAttempt(currentToken, hasRetriedAuth, true);
      }
      const { message, requestId } = await readErrorPayload(response);
      throw new ApiError({
        status: 429,
        rawMessage: message,
        requestId,
        retryAfterSeconds: retryAfterSec,
      });
    }

    if (!response.ok) {
      const { message, requestId } = await readErrorPayload(response);
      throw new ApiError({
        status: response.status,
        rawMessage: message,
        requestId,
      });
    }

    const requestId = response.headers.get("x-request-id");
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new ApiError({
        status: response.status,
        rawMessage: "invalid json response",
        userMessage:
          "La API devolvió una respuesta ilegible. Intenta nuevamente.",
        requestId,
      });
    }

    try {
      return options.parser(data);
    } catch (parseErr) {
      const detail = parseErr instanceof Error
        ? parseErr.message
        : "schema mismatch";
      throw new ApiError({
        status: response.status,
        rawMessage: detail,
        userMessage:
          "La respuesta de la API no coincide con el contrato esperado. Revisa la versión del servidor.",
        requestId,
      });
    }
  };

  return await executeAttempt(token, false, false);
}
