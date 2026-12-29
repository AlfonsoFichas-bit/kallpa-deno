import type {
  Customer,
  StoreResponse,
  UpdateCustomerRequest,
  UpdateStoreRequest,
} from "./api/types.ts";

export interface CustomerFormDraft {
  full_name: string;
  phone: string;
  email: string;
  address: string;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function customerToDraft(customer: Customer): CustomerFormDraft {
  return {
    full_name: customer.full_name ?? "",
    phone: customer.phone ?? "",
    email: customer.email ?? "",
    address: customer.address ?? "",
  };
}

/**
 * Builds a minimal PATCH /v1/customers/:id payload following docs/API.md & AGENTS.md:
 * - Only sends fields that actually changed.
 * - Sending "" overwrites full_name, phone, or address.
 * - Never sends "" for email (omits if unchanged or cleared, validates format when provided).
 */
export function buildCustomerPatchPayload(
  original: Customer,
  draft: CustomerFormDraft,
): { payload: UpdateCustomerRequest; error: string | null } {
  const payload: UpdateCustomerRequest = {};

  const nextName = draft.full_name.trim();
  const prevName = (original.full_name ?? "").trim();
  if (nextName !== prevName) {
    payload.full_name = nextName;
  }

  const nextPhone = draft.phone.trim();
  const prevPhone = (original.phone ?? "").trim();
  if (nextPhone !== prevPhone) {
    payload.phone = nextPhone;
  }

  const nextAddress = draft.address.trim();
  const prevAddress = (original.address ?? "").trim();
  if (nextAddress !== prevAddress) {
    payload.address = nextAddress;
  }

  const nextEmail = draft.email.trim();
  const prevEmail = (original.email ?? "").trim();
  if (nextEmail !== prevEmail) {
    if (nextEmail.length === 0) {
      // Per AGENTS.md: never send "" in email; omit to avoid validation failure.
      return {
        payload,
        error:
          "El correo electrónico no puede enviarse vacío. Conserva el valor actual o ingresa un correo válido.",
      };
    }
    if (!SIMPLE_EMAIL_PATTERN.test(nextEmail)) {
      return {
        payload,
        error: "Ingresa un formato de correo electrónico válido.",
      };
    }
    payload.email = nextEmail;
  }

  return { payload, error: null };
}

export interface StoreFormDraft {
  name: string;
  currency: string;
  bot_token: string;
  clear_bot_token: boolean;
  qr_image_url: string;
  clear_qr_image_url: boolean;
  owner_telegram_id: string;
  clear_owner_telegram_id: boolean;
  system_prompt: string;
  is_active: boolean;
}

export function extractSystemPrompt(
  settings: Record<string, unknown> | null,
): string {
  if (!settings) return "";
  const raw = settings.system_prompt;
  return typeof raw === "string" ? raw : "";
}

export function storeToDraft(store: StoreResponse): StoreFormDraft {
  return {
    name: store.name,
    currency: store.currency,
    bot_token: "",
    clear_bot_token: false,
    qr_image_url: store.qr_image_url ?? "",
    clear_qr_image_url: false,
    owner_telegram_id: store.owner_telegram_id !== null
      ? String(store.owner_telegram_id)
      : "",
    clear_owner_telegram_id: false,
    system_prompt: extractSystemPrompt(store.settings),
    is_active: store.is_active,
  };
}

/**
 * Builds a minimal PATCH /v1/stores/:id payload respecting docs/API.md clearing rules:
 * - name: ignored if empty, so only sent when non-empty and changed.
 * - currency: exact 3-letter uppercase code.
 * - bot_token: "" deletes token; omitted keeps current token.
 * - qr_image_url: "" clears to null; omitted keeps current URL.
 * - owner_telegram_id: 0 clears to null; omitted keeps current ID.
 * - settings: merges updated system_prompt while preserving other existing keys.
 */
export function buildStorePatchPayload(
  original: StoreResponse,
  draft: StoreFormDraft,
): { payload: UpdateStoreRequest; error: string | null } {
  const payload: UpdateStoreRequest = {};

  const nextName = draft.name.trim();
  if (nextName.length > 0 && nextName !== original.name) {
    payload.name = nextName;
  }

  const nextCurrency = draft.currency.trim().toUpperCase();
  if (nextCurrency !== original.currency.toUpperCase()) {
    if (!/^[A-Z]{3}$/.test(nextCurrency)) {
      return {
        payload,
        error:
          "El código de moneda debe tener exactamente 3 letras (por ejemplo, BOB o USD).",
      };
    }
    payload.currency = nextCurrency;
  }

  if (draft.clear_bot_token) {
    if (original.has_bot_token) {
      payload.bot_token = "";
    }
  } else if (draft.bot_token.trim().length > 0) {
    payload.bot_token = draft.bot_token.trim();
  }

  if (draft.clear_qr_image_url) {
    if (original.qr_image_url !== null) {
      payload.qr_image_url = "";
    }
  } else {
    const nextQr = draft.qr_image_url.trim();
    const prevQr = (original.qr_image_url ?? "").trim();
    if (nextQr !== prevQr) {
      if (nextQr.length === 0) {
        payload.qr_image_url = "";
      } else {
        try {
          const parsed = new URL(nextQr);
          if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
            return {
              payload,
              error:
                "La URL del código QR debe comenzar con https:// o http://.",
            };
          }
          payload.qr_image_url = nextQr;
        } catch {
          return {
            payload,
            error: "Ingresa una URL válida para la imagen QR de cobro.",
          };
        }
      }
    }
  }

  if (draft.clear_owner_telegram_id) {
    if (original.owner_telegram_id !== null) {
      payload.owner_telegram_id = 0;
    }
  } else {
    const rawTg = draft.owner_telegram_id.trim();
    const prevTg = original.owner_telegram_id !== null
      ? String(original.owner_telegram_id)
      : "";
    if (rawTg !== prevTg) {
      if (rawTg.length === 0) {
        if (original.owner_telegram_id !== null) {
          payload.owner_telegram_id = 0;
        }
      } else {
        const parsedId = Number(rawTg);
        if (!Number.isInteger(parsedId) || parsedId <= 0) {
          return {
            payload,
            error:
              "El ID de Telegram del propietario debe ser un número entero positivo.",
          };
        }
        payload.owner_telegram_id = parsedId;
      }
    }
  }

  const prevPrompt = extractSystemPrompt(original.settings);
  const nextPrompt = draft.system_prompt;
  if (nextPrompt !== prevPrompt) {
    const baseSettings: Record<string, unknown> = original.settings
      ? { ...original.settings }
      : {};
    if (nextPrompt.trim().length === 0) {
      delete baseSettings.system_prompt;
    } else {
      baseSettings.system_prompt = nextPrompt;
    }
    payload.settings = baseSettings;
  }

  if (draft.is_active !== original.is_active) {
    payload.is_active = draft.is_active;
  }

  return { payload, error: null };
}
