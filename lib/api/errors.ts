export interface ApiErrorOptions {
  status: number;
  rawMessage: string;
  userMessage?: string;
  requestId?: string | null;
  retryAfterSeconds?: number | null;
  isNetworkError?: boolean;
  isTimeout?: boolean;
  isAbort?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly rawMessage: string;
  readonly userMessage: string;
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;
  readonly isAbort: boolean;

  constructor(options: ApiErrorOptions) {
    const resolvedMessage = options.userMessage ??
      translateApiError(
        options.status,
        options.rawMessage,
        options.retryAfterSeconds ?? null,
      );
    super(resolvedMessage);
    this.name = "ApiError";
    this.status = options.status;
    this.rawMessage = options.rawMessage;
    this.userMessage = resolvedMessage;
    this.requestId = options.requestId ?? null;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
    this.isNetworkError = options.isNetworkError ?? false;
    this.isTimeout = options.isTimeout ?? false;
    this.isAbort = options.isAbort ?? false;
  }
}

export interface InsufficientStockDetail {
  variantId: number | null;
  requested: number | null;
  available: number | null;
}

export function parseInsufficientStockDetail(
  rawMessage: string,
): InsufficientStockDetail | null {
  const lower = rawMessage.toLowerCase();
  if (!lower.includes("insufficient stock")) {
    return null;
  }
  const match = rawMessage.match(
    /variant\s+(\d+):\s*requested\s+(\d+),\s*available\s+(\d+)/i,
  );
  if (match) {
    return {
      variantId: Number(match[1]),
      requested: Number(match[2]),
      available: Number(match[3]),
    };
  }
  return { variantId: null, requested: null, available: null };
}

export function translateApiError(
  status: number,
  rawMessage: string,
  retryAfterSeconds: number | null = null,
): string {
  const normalized = rawMessage.trim().toLowerCase();

  if (status === 429 || normalized === "rate limit exceeded") {
    if (retryAfterSeconds && retryAfterSeconds > 0) {
      return `Demasiadas solicitudes seguidas. Espera ${retryAfterSeconds} segundos antes de volver a intentar.`;
    }
    return "Demasiadas solicitudes en poco tiempo. Espera unos segundos y vuelve a intentar.";
  }

  if (status >= 500) {
    return "Ocurrió un problema en el servidor de Kallpa. Intenta nuevamente en unos momentos.";
  }

  if (status === 401) {
    if (normalized === "invalid credentials") {
      return "Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.";
    }
    return "Tu sesión expiró o no es válida. Inicia sesión nuevamente.";
  }

  if (status === 403) {
    if (normalized === "insufficient role") {
      return "Tu rol actual no tiene permisos para realizar esta acción administrativa.";
    }
    if (
      normalized === "forbidden to access another store" ||
      normalized === "forbidden to access this store" ||
      normalized === "forbidden to modify this store"
    ) {
      return "No tienes permisos para acceder o modificar otra tienda.";
    }
    return "No tienes permisos suficientes para completar esta operación.";
  }

  if (status === 409) {
    const stockDetail = parseInsufficientStockDetail(rawMessage);
    if (stockDetail) {
      if (
        stockDetail.variantId !== null &&
        stockDetail.requested !== null &&
        stockDetail.available !== null
      ) {
        return `Stock insuficiente en la variante #${stockDetail.variantId}: solicitaste ${stockDetail.requested} y solo hay ${stockDetail.available} disponibles.`;
      }
      return "No hay stock suficiente para completar la operación. Se actualizó el inventario disponible.";
    }
    return "Conflicto con el estado actual del recurso. Actualiza los datos e intenta nuevamente.";
  }

  if (status === 404) {
    if (normalized.includes("customer")) {
      return "No se encontró el cliente en la tienda seleccionada.";
    }
    if (normalized.includes("product")) {
      return "No se encontró el producto en el catálogo de esta tienda.";
    }
    if (normalized.includes("variant")) {
      return "No se encontró la variante solicitada en esta tienda.";
    }
    if (normalized.includes("order")) {
      return "No se encontró el pedido solicitado.";
    }
    if (normalized.includes("notification")) {
      return "La notificación ya no existe o no pertenece a esta tienda.";
    }
    if (normalized.includes("delivery zone")) {
      return "La zona de envío no existe o está inactiva.";
    }
    if (normalized.includes("store")) {
      return "No se encontró ninguna tienda con ese identificador.";
    }
    return "El recurso solicitado no fue encontrado.";
  }

  if (status === 400) {
    if (normalized === "invalid status transition") {
      return "El estado del pedido cambió recientemente y esta transición ya no es válida. Actualizamos el pedido para mostrarte su estado real.";
    }
    if (normalized === "delivery zone not found or inactive") {
      return "La zona de envío elegida no está disponible o se encuentra inactiva.";
    }
    if (normalized.includes("store context required")) {
      return "Debes seleccionar una tienda válida antes de consultar o editar datos.";
    }
    if (
      normalized === "invalid store id" || normalized === "invalid x-store-id"
    ) {
      return "El identificador de tienda debe ser un número entero mayor a cero.";
    }
    if (
      normalized === "validation failed" ||
      normalized === "invalid request" ||
      normalized === "invalid request payload"
    ) {
      return "Revisa los datos ingresados: hay campos obligatorios faltantes o con formato inválido.";
    }
    return "La solicitud contiene datos inválidos. Revisa los campos e intenta nuevamente.";
  }

  return "No se pudo completar la operación. Verifica los datos e intenta nuevamente.";
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function getDisplayErrorMessage(error: unknown): {
  message: string;
  requestId: string | null;
  isNetworkError: boolean;
  status: number | null;
} {
  if (isApiError(error)) {
    return {
      message: error.userMessage,
      requestId: error.requestId,
      isNetworkError: error.isNetworkError || error.isTimeout,
      status: error.status,
    };
  }
  return {
    message:
      "Ocurrió un error inesperado al procesar la respuesta. Intenta nuevamente.",
    requestId: null,
    isNetworkError: false,
    status: null,
  };
}
