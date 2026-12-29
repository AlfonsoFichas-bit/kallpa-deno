const DECIMAL_PATTERN = /^(-)?(\d+)(?:\.(\d+))?$/;

/**
 * Converts a decimal string from the API (e.g. "220", "180.5", "1250.00")
 * into exact integer minor units (cents) as BigInt, avoiding float precision bugs.
 */
export function parseDecimalToCents(value: string): bigint {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return 0n;
  }
  const match = trimmed.match(DECIMAL_PATTERN);
  if (!match) {
    throw new Error(`Monto decimal inválido: "${value}"`);
  }
  const negative = match[1] === "-";
  const whole = BigInt(match[2]);
  const fracRaw = match[3] ?? "";

  // Round half-up if API ever returns > 2 fractional digits, pad if < 2
  let fracCents: bigint;
  if (fracRaw.length === 0) {
    fracCents = 0n;
  } else if (fracRaw.length === 1) {
    fracCents = BigInt(fracRaw) * 10n;
  } else if (fracRaw.length === 2) {
    fracCents = BigInt(fracRaw);
  } else {
    const firstTwo = BigInt(fracRaw.slice(0, 2));
    const thirdDigit = Number(fracRaw[2]);
    fracCents = thirdDigit >= 5 ? firstTwo + 1n : firstTwo;
  }

  const total = whole * 100n + fracCents;
  return negative ? -total : total;
}

/**
 * Formats integer cents back into a canonical dot-decimal API string ("220.50").
 */
export function centsToApiDecimal(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function addCents(a: bigint, b: bigint): bigint {
  return a + b;
}

export function multiplyCentsByQuantity(
  unitCents: bigint,
  quantity: number,
): bigint {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error(`Cantidad inválida: ${quantity}`);
  }
  return unitCents * BigInt(quantity);
}

/**
 * Validates and normalizes a user-entered non-negative decimal string for API requests.
 * Rejects decimal commas per AGENTS.md and returns a canonical string like "220.50".
 */
export function normalizeNonNegativeDecimalInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.includes(",")) {
    return null;
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const cents = parseDecimalToCents(trimmed);
  if (cents < 0n) {
    return null;
  }
  return centsToApiDecimal(cents);
}

/**
 * Formats a decimal string for display using Intl.NumberFormat and the store currency.
 * Preserves exact cent precision by splitting whole and fractional parts via BigInt.
 */
export function formatMoney(
  decimalString: string,
  currency = "BOB",
  locale = "es-BO",
): string {
  const normalizedCurrency = currency.trim().toUpperCase() || "BOB";
  let cents: bigint;
  try {
    cents = parseDecimalToCents(decimalString);
  } catch {
    return `${normalizedCurrency} ${decimalString}`;
  }

  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const frac = Number(abs % 100n);

  // Use Intl.NumberFormat safely for values within safe integer range;
  // fallback cleanly for extraordinarily large BigInts.
  if (abs <= BigInt(Number.MAX_SAFE_INTEGER)) {
    const numericExact = Number(whole) + frac / 100;
    const signed = negative ? -numericExact : numericExact;
    try {
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency: normalizedCurrency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(signed);
    } catch {
      return `${normalizedCurrency} ${centsToApiDecimal(cents)}`;
    }
  }
  return `${normalizedCurrency} ${centsToApiDecimal(cents)}`;
}

export function formatDateTime(isoUtc: string, locale = "es-BO"): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return isoUtc;
  }
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatShortDate(isoUtc: string, locale = "es-BO"): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return isoUtc;
  }
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * Validates external URLs for images/QR previews to prevent javascript:/data: XSS.
 */
export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.length === 0) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
