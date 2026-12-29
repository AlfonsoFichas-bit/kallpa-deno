import {
  CHAT_INTENT_LABELS,
  type ChatIntent,
  CUSTOMER_STATUS_LABELS,
  type CustomerStatus,
  NOTIFICATION_TYPE_LABELS,
  type NotificationType,
  ORDER_STATUS_LABELS,
  type OrderStatus,
  PRODUCT_STATUS_LABELS,
  type ProductStatus,
} from "../lib/api/types.ts";
import { IconAlert, IconCheck, IconClock } from "./Icons.tsx";

type SemanticTone = "neutral" | "success" | "warning" | "danger" | "accent";

const TONE_TEXT_CLASSES: Record<SemanticTone, string> = {
  neutral: "text-ink-muted",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  accent: "text-accent",
};

const ORDER_STATUS_TONES: Record<OrderStatus, SemanticTone> = {
  draft: "neutral",
  pending_payment: "warning",
  paid: "accent",
  processing: "accent",
  shipped: "accent",
  delivered: "success",
  cancelled: "danger",
  returned: "danger",
};

function ToneGlyph({ tone }: { tone: SemanticTone }) {
  if (tone === "success" || tone === "accent") {
    return <IconCheck class="size-3.5 shrink-0" />;
  }
  if (tone === "danger") {
    return <IconAlert class="size-3.5 shrink-0" />;
  }
  return <IconClock class="size-3.5 shrink-0" />;
}

/**
 * Unboxed semantic status label (icon + explicit text, zero pill capsules)
 * ensuring color is never the sole indicator of state.
 */
export function OrderStatusLabel({ status }: { status: OrderStatus }) {
  const tone = ORDER_STATUS_TONES[status];
  return (
    <span
      class={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
        TONE_TEXT_CLASSES[tone]
      }`}
    >
      <ToneGlyph tone={tone} />
      <span>{ORDER_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function CustomerStatusLabel({ status }: { status: CustomerStatus }) {
  const tone: SemanticTone = status === "active" ? "success" : "neutral";
  return (
    <span
      class={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
        TONE_TEXT_CLASSES[tone]
      }`}
    >
      <ToneGlyph tone={tone} />
      <span>{CUSTOMER_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function ProductStatusLabel({ status }: { status: ProductStatus }) {
  const tone: SemanticTone = status === "active" ? "success" : "neutral";
  return (
    <span
      class={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
        TONE_TEXT_CLASSES[tone]
      }`}
    >
      <ToneGlyph tone={tone} />
      <span>{PRODUCT_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function NotificationTypeLabel({ type }: { type: NotificationType }) {
  const tone: SemanticTone = type === "sale"
    ? "success"
    : type === "stock_low"
    ? "warning"
    : "danger";
  return (
    <span
      class={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
        TONE_TEXT_CLASSES[tone]
      }`}
    >
      <ToneGlyph tone={tone} />
      <span>{NOTIFICATION_TYPE_LABELS[type]}</span>
    </span>
  );
}

export function ChatIntentLabel({ intent }: { intent: ChatIntent }) {
  const tone: SemanticTone = intent === "confirm_order"
    ? "success"
    : intent === "order_failed"
    ? "danger"
    : intent === "request_qr" || intent === "assign_zone" ||
        intent === "assign_shipping"
    ? "accent"
    : "neutral";
  return (
    <span
      class={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
        TONE_TEXT_CLASSES[tone]
      }`}
    >
      <ToneGlyph tone={tone} />
      <span>{CHAT_INTENT_LABELS[intent]}</span>
    </span>
  );
}
