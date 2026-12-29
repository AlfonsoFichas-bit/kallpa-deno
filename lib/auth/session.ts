import { computed, signal } from "@preact/signals";
import type { CustomClaims, StoreResponse } from "../api/types.ts";
import { ApiError } from "../api/errors.ts";
import {
  decodeAccessToken,
  getRoleCapabilities,
  isClaimsExpired,
  type RoleCapabilities,
} from "./jwt.ts";

export type SessionStatus = "booting" | "authenticated" | "unauthenticated";

export interface StoreHistoryEntry {
  id: number;
  name: string;
  currency: string;
}

// Access token lives strictly in memory — never localStorage/sessionStorage.
export const accessTokenSignal = signal<string | null>(null);
export const claimsSignal = signal<CustomClaims | null>(null);
export const sessionStatusSignal = signal<SessionStatus>("booting");

// Multi-tenant store context
export const selectedStoreIdSignal = signal<number | null>(null);
export const activeStoreSignal = signal<StoreResponse | null>(null);
export const storeHistorySignal = signal<StoreHistoryEntry[]>([]);
export const storeSwitchVersionSignal = signal<number>(0);

// Cross-island UI badges (real data from API)
export const unreadNotificationsCountSignal = signal<number>(0);

export const effectiveStoreIdSignal = computed<number | null>(() => {
  const claims = claimsSignal.value;
  if (!claims) return null;
  if (claims.role === "superadmin") {
    return selectedStoreIdSignal.value;
  }
  return claims.store_id;
});

export const activeCurrencySignal = computed<string>(() => {
  return activeStoreSignal.value?.currency ?? "BOB";
});

export const capabilitiesSignal = computed<RoleCapabilities | null>(() => {
  const claims = claimsSignal.value;
  if (!claims) return null;
  return getRoleCapabilities(claims.role);
});

let inflightRefresh: Promise<string | null> | null = null;
let authFetchImpl: typeof fetch = (...args) => fetch(...args);

export function setAuthFetchForTesting(fn: typeof fetch): void {
  authFetchImpl = fn;
}

export function resetAuthFetchForTesting(): void {
  authFetchImpl = (...args) => fetch(...args);
}

export function applyAccessToken(token: string): CustomClaims | null {
  const claims = decodeAccessToken(token);
  if (!claims || isClaimsExpired(claims, 0)) {
    clearSessionState();
    return null;
  }
  const previousClaims = claimsSignal.value;
  accessTokenSignal.value = token;
  claimsSignal.value = claims;
  sessionStatusSignal.value = "authenticated";

  if (claims.role !== "superadmin") {
    selectedStoreIdSignal.value = claims.store_id;
  } else if (previousClaims && previousClaims.user_id !== claims.user_id) {
    selectedStoreIdSignal.value = null;
    activeStoreSignal.value = null;
  }

  return claims;
}

export function clearSessionState(): void {
  accessTokenSignal.value = null;
  claimsSignal.value = null;
  selectedStoreIdSignal.value = null;
  activeStoreSignal.value = null;
  storeHistorySignal.value = [];
  unreadNotificationsCountSignal.value = 0;
  sessionStatusSignal.value = "unauthenticated";
  storeSwitchVersionSignal.value += 1;
}

/**
 * Switches active store strictly for superadmin users, wiping all stale store
 * signals and bumping storeSwitchVersionSignal so islands immediately drop
 * previous store data and refetch.
 */
export function selectSuperadminStore(store: StoreResponse): void {
  const claims = claimsSignal.value;
  if (!claims || claims.role !== "superadmin") {
    return;
  }
  if (!Number.isInteger(store.id) || store.id <= 0) {
    return;
  }
  selectedStoreIdSignal.value = store.id;
  activeStoreSignal.value = store;
  unreadNotificationsCountSignal.value = 0;

  const existing = storeHistorySignal.value.filter((item) =>
    item.id !== store.id
  );
  storeHistorySignal.value = [
    { id: store.id, name: store.name, currency: store.currency },
    ...existing,
  ].slice(0, 8);

  storeSwitchVersionSignal.value += 1;
}

export function setActiveStoreProfile(store: StoreResponse): void {
  activeStoreSignal.value = store;
  const claims = claimsSignal.value;
  if (claims?.role === "superadmin") {
    const existing = storeHistorySignal.value.filter((item) =>
      item.id !== store.id
    );
    storeHistorySignal.value = [
      { id: store.id, name: store.name, currency: store.currency },
      ...existing,
    ].slice(0, 8);
  }
}

async function parseErrorBody(
  res: Response,
): Promise<{ message: string; requestId: string | null }> {
  const requestId = res.headers.get("x-request-id");
  try {
    const data: unknown = await res.json();
    if (
      typeof data === "object" &&
      data !== null &&
      "message" in data &&
      typeof (data as { message: unknown }).message === "string"
    ) {
      return { message: (data as { message: string }).message, requestId };
    }
  } catch {
    // non-JSON response
  }
  return { message: res.statusText || "request failed", requestId };
}

export async function loginWithCredentials(
  email: string,
  password: string,
): Promise<CustomClaims> {
  let res: Response;
  try {
    res = await authFetchImpl("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ email: email.trim(), password }),
    });
  } catch {
    throw new ApiError({
      status: 0,
      rawMessage: "network error",
      userMessage:
        "No se pudo conectar con el servidor. Verifica que la API de Kallpa esté encendida.",
      isNetworkError: true,
    });
  }

  if (!res.ok) {
    const { message, requestId } = await parseErrorBody(res);
    throw new ApiError({ status: res.status, rawMessage: message, requestId });
  }

  const body: unknown = await res.json();
  if (
    typeof body !== "object" ||
    body === null ||
    typeof (body as { access_token?: unknown }).access_token !== "string"
  ) {
    throw new ApiError({
      status: 500,
      rawMessage: "missing access_token",
      userMessage:
        "La respuesta de autenticación llegó incompleta. Intenta iniciar sesión nuevamente.",
    });
  }

  const claims = applyAccessToken(
    (body as { access_token: string }).access_token,
  );
  if (!claims) {
    throw new ApiError({
      status: 401,
      rawMessage: "invalid access token",
      userMessage: "El token de sesión recibido no es válido o ya expiró.",
    });
  }
  return claims;
}

/**
 * Single-flight refresh against Fresh server route /api/auth/refresh,
 * which rotates both tokens and updates the HttpOnly refresh cookie.
 */
export function refreshSession(): Promise<string | null> {
  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    try {
      const res = await authFetchImpl("/api/auth/refresh", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!res.ok) {
        clearSessionState();
        return null;
      }
      const body: unknown = await res.json();
      if (
        typeof body !== "object" ||
        body === null ||
        typeof (body as { access_token?: unknown }).access_token !== "string"
      ) {
        clearSessionState();
        return null;
      }
      const token = (body as { access_token: string }).access_token;
      const claims = applyAccessToken(token);
      return claims ? token : null;
    } catch {
      clearSessionState();
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

export async function ensureValidAccessToken(): Promise<string | null> {
  const token = accessTokenSignal.value;
  const claims = claimsSignal.value;
  if (token && claims && !isClaimsExpired(claims, 20)) {
    return token;
  }
  return await refreshSession();
}

export async function logoutSession(): Promise<void> {
  try {
    await authFetchImpl("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    // Always clear client memory state even if network failed
  } finally {
    clearSessionState();
  }
}
