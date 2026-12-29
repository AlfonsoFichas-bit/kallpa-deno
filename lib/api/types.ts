export type UserRole = "superadmin" | "store_owner" | "sales_agent";

export type OrderStatus =
  | "draft"
  | "pending_payment"
  | "paid"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned";

export type NotificationType = "sale" | "alert" | "stock_low";

export type CustomerStatus = "lead" | "active";

export type ProductStatus = "active" | "inactive";

export type PaymentMethod = "qr_transfer" | "cash_on_delivery" | "card_link";

export type ChatIntent =
  | "chat"
  | "confirm_order"
  | "order_failed"
  | "assign_zone"
  | "assign_shipping"
  | "request_qr"
  | "update_memory"
  | "add_to_cart"
  | "unknown";

export interface CustomClaims {
  user_id: number;
  store_id: number | null;
  role: UserRole;
  type: "access";
  sub: string;
  iat: number;
  nbf: number;
  exp: number;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
}

export interface TelegramIdentity {
  telegram_id: number;
  first_name: string | null;
  username: string | null;
  language_code: string | null;
  created_at: string;
}

export interface Customer {
  id: number;
  store_id: number;
  telegram_id: number | null;
  phone: string | null;
  email: string | null;
  full_name: string | null;
  address: string | null;
  ltv: string;
  status: CustomerStatus;
  created_at: string;
  telegram_identity?: TelegramIdentity;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  sku: string | null;
  size: string | null;
  color: string | null;
  additional_price: string;
  stock_quantity: number;
  created_at: string;
  product?: Product;
}

export interface Product {
  id: number;
  store_id: number;
  name: string;
  description: string | null;
  base_price: string;
  category: string | null;
  status: ProductStatus;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  variants?: ProductVariant[];
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_variant_id: number | null;
  product_name: string | null;
  variant_name: string | null;
  quantity: number;
  unit_price: string;
  total_line: string;
}

export interface Order {
  id: number;
  store_id: number;
  customer_id: number;
  status: OrderStatus;
  payment_method: PaymentMethod | null;
  subtotal: string;
  delivery_cost: string;
  total: string;
  delivery_zone_id: number | null;
  shipping_address: string | null;
  payment_proof_url: string | null;
  notes: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
  customer?: Customer;
}

export interface DeliveryZone {
  id: number;
  store_id: number;
  name: string;
  price: string;
  estimated_time: string | null;
  is_active: boolean;
}

export interface StoreResponse {
  id: number;
  name: string;
  slug: string;
  has_bot_token: boolean;
  bot_token_preview?: string;
  currency: string;
  qr_image_url: string | null;
  owner_telegram_id: number | null;
  settings: Record<string, unknown> | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: number;
  store_id: number;
  order_id: number | null;
  type: NotificationType;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface MetricsResponse {
  total_income: string;
  sales_today: string;
  pending_orders: number;
  low_stock_count: number;
}

export interface MessageResponse {
  reply: string;
  intent: ChatIntent;
  order_id?: number;
  requires_confirmation: boolean;
  qr_url?: string;
}

export interface SimpleMessageResponse {
  message: string;
}

// Request payloads matching docs/API.md

export interface LoginRequest {
  email: string;
  password: string;
}

export interface SendMessageRequest {
  store_id: number;
  chat_id: string;
  telegram_user_id: number;
  user_name: string;
  message: string;
}

export interface CreateCustomerRequest {
  telegram_id: number;
  name: string;
}

export interface UpdateCustomerRequest {
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}

export interface CreateProductVariantInput {
  sku?: string;
  size?: string;
  color?: string;
  additional_price: string;
  stock_quantity: number;
}

export interface CreateProductRequest {
  name: string;
  description?: string;
  base_price: string;
  category?: string;
  status?: ProductStatus;
  image_url?: string;
  variants?: CreateProductVariantInput[];
}

export interface StockMovementRequest {
  variant_id: number;
  delta: number;
}

export interface UpdateVariantStockRequest {
  stock_quantity: number;
}

export interface CreateOrderItemInput {
  product_variant_id: number;
  quantity: number;
}

export interface CreateOrderRequest {
  customer_id: number;
  items: CreateOrderItemInput[];
}

export interface UpdateOrderStatusRequest {
  status: OrderStatus;
}

export interface AssignShippingRequest {
  zone_id: number;
  shipping_address?: string;
}

export interface CreateDeliveryZoneRequest {
  name: string;
  price: string;
  estimated_time?: string;
}

export interface UpdateStoreRequest {
  name?: string;
  bot_token?: string;
  currency?: string;
  qr_image_url?: string;
  owner_telegram_id?: number;
  settings?: Record<string, unknown>;
  is_active?: boolean;
}

// Strict OrderStatus state machine from docs/API.md
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  draft: ["pending_payment", "paid", "cancelled"],
  pending_payment: ["paid", "cancelled"],
  paid: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: [],
  cancelled: [],
  returned: [],
};

export const ALL_ORDER_STATUSES: readonly OrderStatus[] = [
  "draft",
  "pending_payment",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
];

export function getValidNextOrderStatuses(
  current: OrderStatus,
): readonly OrderStatus[] {
  return ORDER_TRANSITIONS[current];
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return ORDER_TRANSITIONS[status].length === 0;
}

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: "Borrador",
  pending_payment: "Pendiente de pago",
  paid: "Pagado",
  processing: "En preparación",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado",
  returned: "Devuelto",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  qr_transfer: "Transferencia QR",
  cash_on_delivery: "Pago contra entrega",
  card_link: "Enlace con tarjeta",
};

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  sale: "Venta confirmada",
  alert: "Alerta operativa",
  stock_low: "Stock bajo",
};

export const CUSTOMER_STATUS_LABELS: Record<CustomerStatus, string> = {
  lead: "Prospecto",
  active: "Cliente activo",
};

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  active: "Activo",
  inactive: "Inactivo",
};

export const CHAT_INTENT_LABELS: Record<ChatIntent, string> = {
  chat: "Conversación",
  confirm_order: "Pedido creado por IA",
  order_failed: "Pedido no concretado",
  assign_zone: "Zona asignada",
  assign_shipping: "Envío asignado",
  request_qr: "QR de cobro enviado",
  update_memory: "Contexto actualizado",
  add_to_cart: "Intención de carrito",
  unknown: "Sin intención específica",
};

export const PICKUP_ZONE_ID = -1;
