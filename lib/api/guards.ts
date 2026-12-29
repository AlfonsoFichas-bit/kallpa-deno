import type {
  ChatIntent,
  Customer,
  CustomerStatus,
  DeliveryZone,
  MessageResponse,
  MetricsResponse,
  Notification,
  NotificationType,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductStatus,
  ProductVariant,
  SimpleMessageResponse,
  StoreResponse,
  TelegramIdentity,
  UserRole,
} from "./types.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || isNumber(value);
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

const VALID_ROLES = new Set<string>([
  "superadmin",
  "store_owner",
  "sales_agent",
]);
const VALID_ORDER_STATUSES = new Set<string>([
  "draft",
  "pending_payment",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
]);
const VALID_PAYMENT_METHODS = new Set<string>([
  "qr_transfer",
  "cash_on_delivery",
  "card_link",
]);
const VALID_CUSTOMER_STATUSES = new Set<string>(["lead", "active"]);
const VALID_PRODUCT_STATUSES = new Set<string>(["active", "inactive"]);
const VALID_NOTIFICATION_TYPES = new Set<string>([
  "sale",
  "alert",
  "stock_low",
]);
const VALID_CHAT_INTENTS = new Set<string>([
  "chat",
  "confirm_order",
  "order_failed",
  "assign_zone",
  "assign_shipping",
  "request_qr",
  "update_memory",
  "add_to_cart",
  "unknown",
]);

export function isUserRole(value: unknown): value is UserRole {
  return isString(value) && VALID_ROLES.has(value);
}

export function isOrderStatus(value: unknown): value is OrderStatus {
  return isString(value) && VALID_ORDER_STATUSES.has(value);
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return isString(value) && VALID_PAYMENT_METHODS.has(value);
}

export function isCustomerStatus(value: unknown): value is CustomerStatus {
  return isString(value) && VALID_CUSTOMER_STATUSES.has(value);
}

export function isProductStatus(value: unknown): value is ProductStatus {
  return isString(value) && VALID_PRODUCT_STATUSES.has(value);
}

export function isNotificationType(value: unknown): value is NotificationType {
  return isString(value) && VALID_NOTIFICATION_TYPES.has(value);
}

export function isChatIntent(value: unknown): value is ChatIntent {
  return isString(value) && VALID_CHAT_INTENTS.has(value);
}

export function parseTelegramIdentity(value: unknown): TelegramIdentity {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: telegram_identity no es un objeto.");
  }
  if (
    !isNumber(value.telegram_id) ||
    !isNullableString(value.first_name) ||
    !isNullableString(value.username) ||
    !isNullableString(value.language_code) ||
    !isString(value.created_at)
  ) {
    throw new Error("Respuesta inválida en telegram_identity.");
  }
  return {
    telegram_id: value.telegram_id,
    first_name: value.first_name,
    username: value.username,
    language_code: value.language_code,
    created_at: value.created_at,
  };
}

export function parseCustomer(value: unknown): Customer {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: cliente no es un objeto.");
  }
  if (
    !isNumber(value.id) ||
    !isNumber(value.store_id) ||
    !isNullableNumber(value.telegram_id) ||
    !isNullableString(value.phone) ||
    !isNullableString(value.email) ||
    !isNullableString(value.full_name) ||
    !isNullableString(value.address) ||
    !isString(value.ltv) ||
    !isCustomerStatus(value.status) ||
    !isString(value.created_at)
  ) {
    throw new Error("Respuesta inválida en modelo Customer.");
  }
  const customer: Customer = {
    id: value.id,
    store_id: value.store_id,
    telegram_id: value.telegram_id,
    phone: value.phone,
    email: value.email,
    full_name: value.full_name,
    address: value.address,
    ltv: value.ltv,
    status: value.status,
    created_at: value.created_at,
  };
  if (value.telegram_identity !== undefined) {
    customer.telegram_identity = parseTelegramIdentity(value.telegram_identity);
  }
  return customer;
}

export function parseProductVariant(value: unknown): ProductVariant {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: variante no es un objeto.");
  }
  if (
    !isNumber(value.id) ||
    !isNumber(value.product_id) ||
    !isNullableString(value.sku) ||
    !isNullableString(value.size) ||
    !isNullableString(value.color) ||
    !isString(value.additional_price) ||
    !isNumber(value.stock_quantity) ||
    !isString(value.created_at)
  ) {
    throw new Error("Respuesta inválida en modelo ProductVariant.");
  }
  const variant: ProductVariant = {
    id: value.id,
    product_id: value.product_id,
    sku: value.sku,
    size: value.size,
    color: value.color,
    additional_price: value.additional_price,
    stock_quantity: value.stock_quantity,
    created_at: value.created_at,
  };
  if (value.product !== undefined) {
    variant.product = parseProduct(value.product);
  }
  return variant;
}

export function parseProduct(value: unknown): Product {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: producto no es un objeto.");
  }
  if (
    !isNumber(value.id) ||
    !isNumber(value.store_id) ||
    !isString(value.name) ||
    !isNullableString(value.description) ||
    !isString(value.base_price) ||
    !isNullableString(value.category) ||
    !isProductStatus(value.status) ||
    !isNullableString(value.image_url) ||
    !isString(value.created_at) ||
    !isString(value.updated_at)
  ) {
    throw new Error("Respuesta inválida en modelo Product.");
  }
  const product: Product = {
    id: value.id,
    store_id: value.store_id,
    name: value.name,
    description: value.description,
    base_price: value.base_price,
    category: value.category,
    status: value.status,
    image_url: value.image_url,
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
  if (value.variants !== undefined) {
    if (!Array.isArray(value.variants)) {
      throw new Error("Respuesta inválida: Product.variants no es arreglo.");
    }
    product.variants = value.variants.map(parseProductVariant);
  }
  return product;
}

export function parseOrderItem(value: unknown): OrderItem {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: línea de pedido no es un objeto.");
  }
  if (
    !isNumber(value.id) ||
    !isNumber(value.order_id) ||
    !isNullableNumber(value.product_variant_id) ||
    !isNullableString(value.product_name) ||
    !isNullableString(value.variant_name) ||
    !isNumber(value.quantity) ||
    !isString(value.unit_price) ||
    !isString(value.total_line)
  ) {
    throw new Error("Respuesta inválida en modelo OrderItem.");
  }
  return {
    id: value.id,
    order_id: value.order_id,
    product_variant_id: value.product_variant_id,
    product_name: value.product_name,
    variant_name: value.variant_name,
    quantity: value.quantity,
    unit_price: value.unit_price,
    total_line: value.total_line,
  };
}

export function parseOrder(value: unknown): Order {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: pedido no es un objeto.");
  }
  const paymentMethod = value.payment_method;
  if (
    !isNumber(value.id) ||
    !isNumber(value.store_id) ||
    !isNumber(value.customer_id) ||
    !isOrderStatus(value.status) ||
    !(paymentMethod === null || isPaymentMethod(paymentMethod)) ||
    !isString(value.subtotal) ||
    !isString(value.delivery_cost) ||
    !isString(value.total) ||
    !isNullableNumber(value.delivery_zone_id) ||
    !isNullableString(value.shipping_address) ||
    !isNullableString(value.payment_proof_url) ||
    !isNullableString(value.notes) ||
    !isNullableString(value.idempotency_key) ||
    !isString(value.created_at) ||
    !isString(value.updated_at)
  ) {
    throw new Error("Respuesta inválida en modelo Order.");
  }
  const order: Order = {
    id: value.id,
    store_id: value.store_id,
    customer_id: value.customer_id,
    status: value.status,
    payment_method: paymentMethod,
    subtotal: value.subtotal,
    delivery_cost: value.delivery_cost,
    total: value.total,
    delivery_zone_id: value.delivery_zone_id,
    shipping_address: value.shipping_address,
    payment_proof_url: value.payment_proof_url,
    notes: value.notes,
    idempotency_key: value.idempotency_key,
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
  if (value.items !== undefined) {
    if (!Array.isArray(value.items)) {
      throw new Error("Respuesta inválida: Order.items no es arreglo.");
    }
    order.items = value.items.map(parseOrderItem);
  }
  if (value.customer !== undefined) {
    order.customer = parseCustomer(value.customer);
  }
  return order;
}

export function parseDeliveryZone(value: unknown): DeliveryZone {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: zona de envío no es un objeto.");
  }
  if (
    !isNumber(value.id) ||
    !isNumber(value.store_id) ||
    !isString(value.name) ||
    !isString(value.price) ||
    !isNullableString(value.estimated_time) ||
    !isBoolean(value.is_active)
  ) {
    throw new Error("Respuesta inválida en modelo DeliveryZone.");
  }
  return {
    id: value.id,
    store_id: value.store_id,
    name: value.name,
    price: value.price,
    estimated_time: value.estimated_time,
    is_active: value.is_active,
  };
}

export function parseStoreResponse(value: unknown): StoreResponse {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: tienda no es un objeto.");
  }
  const settings = value.settings;
  if (
    !isNumber(value.id) ||
    !isString(value.name) ||
    !isString(value.slug) ||
    !isBoolean(value.has_bot_token) ||
    !isString(value.currency) ||
    !isNullableString(value.qr_image_url) ||
    !isNullableNumber(value.owner_telegram_id) ||
    !(settings === null || isRecord(settings)) ||
    !isBoolean(value.is_active) ||
    !isString(value.created_at) ||
    !isString(value.updated_at)
  ) {
    throw new Error("Respuesta inválida en modelo StoreResponse.");
  }
  const store: StoreResponse = {
    id: value.id,
    name: value.name,
    slug: value.slug,
    has_bot_token: value.has_bot_token,
    currency: value.currency,
    qr_image_url: value.qr_image_url,
    owner_telegram_id: value.owner_telegram_id,
    settings,
    is_active: value.is_active,
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
  if (value.bot_token_preview !== undefined) {
    if (!isString(value.bot_token_preview)) {
      throw new Error("Respuesta inválida: bot_token_preview no es texto.");
    }
    store.bot_token_preview = value.bot_token_preview;
  }
  return store;
}

export function parseNotification(value: unknown): Notification {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: notificación no es un objeto.");
  }
  if (
    !isNumber(value.id) ||
    !isNumber(value.store_id) ||
    !isNullableNumber(value.order_id) ||
    !isNotificationType(value.type) ||
    !isString(value.message) ||
    !isBoolean(value.is_read) ||
    !isString(value.created_at)
  ) {
    throw new Error("Respuesta inválida en modelo Notification.");
  }
  return {
    id: value.id,
    store_id: value.store_id,
    order_id: value.order_id,
    type: value.type,
    message: value.message,
    is_read: value.is_read,
    created_at: value.created_at,
  };
}

export function parseMetricsResponse(value: unknown): MetricsResponse {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: métricas no es un objeto.");
  }
  if (
    !isString(value.total_income) ||
    !isString(value.sales_today) ||
    !isNumber(value.pending_orders) ||
    !isNumber(value.low_stock_count)
  ) {
    throw new Error("Respuesta inválida en modelo MetricsResponse.");
  }
  return {
    total_income: value.total_income,
    sales_today: value.sales_today,
    pending_orders: value.pending_orders,
    low_stock_count: value.low_stock_count,
  };
}

export function parseMessageResponse(value: unknown): MessageResponse {
  if (!isRecord(value)) {
    throw new Error("Respuesta inválida: mensaje de chat no es un objeto.");
  }
  if (
    !isString(value.reply) ||
    !isChatIntent(value.intent) ||
    !isBoolean(value.requires_confirmation)
  ) {
    throw new Error("Respuesta inválida en modelo MessageResponse.");
  }
  const msg: MessageResponse = {
    reply: value.reply,
    intent: value.intent,
    requires_confirmation: value.requires_confirmation,
  };
  if (value.order_id !== undefined) {
    if (!isNumber(value.order_id)) {
      throw new Error("Respuesta inválida: MessageResponse.order_id.");
    }
    msg.order_id = value.order_id;
  }
  if (value.qr_url !== undefined) {
    if (!isString(value.qr_url)) {
      throw new Error("Respuesta inválida: MessageResponse.qr_url.");
    }
    msg.qr_url = value.qr_url;
  }
  return msg;
}

export function parseSimpleMessage(value: unknown): SimpleMessageResponse {
  if (!isRecord(value) || !isString(value.message)) {
    throw new Error(
      "Respuesta inválida: se esperaba un mensaje de confirmación.",
    );
  }
  return { message: value.message };
}

export function parseArray<T>(
  value: unknown,
  itemParser: (item: unknown) => T,
): T[] {
  if (!Array.isArray(value)) {
    throw new Error("Respuesta inválida: se esperaba una lista.");
  }
  return value.map(itemParser);
}
