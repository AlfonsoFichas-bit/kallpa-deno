import type { CustomClaims, UserRole } from "../api/types.ts";
import { isUserRole } from "../api/guards.ts";

function decodeBase64UrlToUtf8(segment: string): string | null {
  try {
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Decodes the JWT payload from an access_token in base64url without calling /v1/auth/me.
 * Validates type === "access", role enum, store_id shape, and numeric exp.
 * Claims are strictly for UI presentation/navigation; backend enforces real authorization.
 */
export function decodeAccessToken(token: string): CustomClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const decoded = decodeBase64UrlToUtf8(parts[1]);
  if (!decoded) {
    return null;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(decoded);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const payload = raw as Record<string, unknown>;

  if (payload.type !== "access") {
    return null;
  }
  if (!isUserRole(payload.role)) {
    return null;
  }
  if (
    typeof payload.user_id !== "number" ||
    !Number.isInteger(payload.user_id) ||
    payload.user_id <= 0
  ) {
    return null;
  }
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
    return null;
  }

  let storeId: number | null = null;
  if (payload.role === "superadmin") {
    if (payload.store_id !== null && payload.store_id !== undefined) {
      return null;
    }
    storeId = null;
  } else {
    if (
      typeof payload.store_id !== "number" ||
      !Number.isInteger(payload.store_id) ||
      payload.store_id <= 0
    ) {
      return null;
    }
    storeId = payload.store_id;
  }

  return {
    user_id: payload.user_id,
    store_id: storeId,
    role: payload.role,
    type: "access",
    sub: typeof payload.sub === "string"
      ? payload.sub
      : String(payload.user_id),
    iat: typeof payload.iat === "number" ? payload.iat : 0,
    nbf: typeof payload.nbf === "number" ? payload.nbf : 0,
    exp: payload.exp,
  };
}

export function isClaimsExpired(
  claims: CustomClaims,
  skewSeconds = 15,
  nowMs = Date.now(),
): boolean {
  return claims.exp * 1000 <= nowMs + skewSeconds * 1000;
}

export interface RoleCapabilities {
  isSuperAdmin: boolean;
  canManageCatalog: boolean;
  canManageStock: boolean;
  canManageShipping: boolean;
  canManageStore: boolean;
  canViewBotTokenPreview: boolean;
}

export function getRoleCapabilities(role: UserRole): RoleCapabilities {
  const isAdminOrOwner = role === "superadmin" || role === "store_owner";
  return {
    isSuperAdmin: role === "superadmin",
    canManageCatalog: isAdminOrOwner,
    canManageStock: isAdminOrOwner,
    canManageShipping: isAdminOrOwner,
    canManageStore: isAdminOrOwner,
    canViewBotTokenPreview: isAdminOrOwner,
  };
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case "superadmin":
      return "Superadministrador";
    case "store_owner":
      return "Propietario";
    case "sales_agent":
      return "Agente de ventas";
  }
}
