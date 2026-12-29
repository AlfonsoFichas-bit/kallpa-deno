import { apiRequest } from "./client.ts";
import {
  parseArray,
  parseCustomer,
  parseDeliveryZone,
  parseMessageResponse,
  parseMetricsResponse,
  parseNotification,
  parseOrder,
  parseProduct,
  parseProductVariant,
  parseSimpleMessage,
  parseStoreResponse,
} from "./guards.ts";
import type {
  AssignShippingRequest,
  CreateCustomerRequest,
  CreateDeliveryZoneRequest,
  CreateOrderRequest,
  CreateProductRequest,
  Customer,
  DeliveryZone,
  MessageResponse,
  MetricsResponse,
  Notification,
  Order,
  OrderStatus,
  Product,
  ProductStatus,
  ProductVariant,
  SendMessageRequest,
  SimpleMessageResponse,
  StockMovementRequest,
  StoreResponse,
  UpdateCustomerRequest,
  UpdateStoreRequest,
} from "./types.ts";

export const dashboardApi = {
  getMetrics(signal?: AbortSignal): Promise<MetricsResponse> {
    return apiRequest({
      method: "GET",
      path: "/v1/dashboard/metrics",
      signal,
      parser: parseMetricsResponse,
    });
  },
};

export const ordersApi = {
  list(
    status?: OrderStatus | "all",
    signal?: AbortSignal,
  ): Promise<Order[]> {
    return apiRequest({
      method: "GET",
      path: "/v1/orders",
      query: status && status !== "all" ? { status } : undefined,
      signal,
      parser: (data) => parseArray(data, parseOrder),
    });
  },

  getById(id: number, signal?: AbortSignal): Promise<Order> {
    return apiRequest({
      method: "GET",
      path: `/v1/orders/${id}`,
      signal,
      parser: parseOrder,
    });
  },

  create(
    payload: CreateOrderRequest,
    idempotencyKey: string,
    signal?: AbortSignal,
  ): Promise<Order> {
    return apiRequest({
      method: "POST",
      path: "/v1/orders",
      body: payload,
      idempotencyKey,
      signal,
      parser: parseOrder,
    });
  },

  updateStatus(
    id: number,
    status: OrderStatus,
    signal?: AbortSignal,
  ): Promise<SimpleMessageResponse> {
    return apiRequest({
      method: "PATCH",
      path: `/v1/orders/${id}/status`,
      body: { status },
      signal,
      parser: parseSimpleMessage,
    });
  },

  assignShipping(
    id: number,
    payload: AssignShippingRequest,
    signal?: AbortSignal,
  ): Promise<SimpleMessageResponse> {
    return apiRequest({
      method: "POST",
      path: `/v1/orders/${id}/shipping`,
      body: payload,
      signal,
      parser: parseSimpleMessage,
    });
  },
};

export const inventoryApi = {
  listProducts(
    params?: { search?: string; status?: ProductStatus | "all" },
    signal?: AbortSignal,
  ): Promise<Product[]> {
    return apiRequest({
      method: "GET",
      path: "/v1/products",
      query: {
        search: params?.search?.trim() || undefined,
        status: params?.status ?? "all",
      },
      signal,
      parser: (data) => parseArray(data, parseProduct),
    });
  },

  getProduct(id: number, signal?: AbortSignal): Promise<Product> {
    return apiRequest({
      method: "GET",
      path: `/v1/products/${id}`,
      signal,
      parser: parseProduct,
    });
  },

  createProduct(
    payload: CreateProductRequest,
    signal?: AbortSignal,
  ): Promise<Product> {
    return apiRequest({
      method: "POST",
      path: "/v1/products",
      body: payload,
      signal,
      parser: parseProduct,
    });
  },

  toggleProduct(
    id: number,
    signal?: AbortSignal,
  ): Promise<SimpleMessageResponse> {
    return apiRequest({
      method: "PATCH",
      path: `/v1/products/${id}/toggle`,
      signal,
      parser: parseSimpleMessage,
    });
  },

  createStockMovement(
    payload: StockMovementRequest,
    signal?: AbortSignal,
  ): Promise<SimpleMessageResponse> {
    return apiRequest({
      method: "POST",
      path: "/v1/stock-movements",
      body: payload,
      signal,
      parser: parseSimpleMessage,
    });
  },

  setVariantStock(
    variantId: number,
    stockQuantity: number,
    signal?: AbortSignal,
  ): Promise<ProductVariant> {
    return apiRequest({
      method: "PATCH",
      path: `/v1/variants/${variantId}/stock`,
      body: { stock_quantity: stockQuantity },
      signal,
      parser: parseProductVariant,
    });
  },

  listLowStock(
    threshold = 5,
    signal?: AbortSignal,
  ): Promise<ProductVariant[]> {
    const safeThreshold = Number.isInteger(threshold) && threshold >= 0
      ? threshold
      : 5;
    return apiRequest({
      method: "GET",
      path: "/v1/variants/low-stock",
      query: { threshold: safeThreshold },
      signal,
      parser: (data) => parseArray(data, parseProductVariant),
    });
  },
};

export const customersApi = {
  list(
    status?: "all" | "lead" | "active",
    signal?: AbortSignal,
  ): Promise<Customer[]> {
    return apiRequest({
      method: "GET",
      path: "/v1/customers",
      query: status && status !== "all" ? { status } : undefined,
      signal,
      parser: (data) => parseArray(data, parseCustomer),
    });
  },

  getById(id: number, signal?: AbortSignal): Promise<Customer> {
    return apiRequest({
      method: "GET",
      path: `/v1/customers/${id}`,
      signal,
      parser: parseCustomer,
    });
  },

  createOrSync(
    payload: CreateCustomerRequest,
    signal?: AbortSignal,
  ): Promise<Customer> {
    return apiRequest({
      method: "POST",
      path: "/v1/customers",
      body: payload,
      signal,
      parser: parseCustomer,
    });
  },

  update(
    id: number,
    payload: UpdateCustomerRequest,
    signal?: AbortSignal,
  ): Promise<Customer> {
    return apiRequest({
      method: "PATCH",
      path: `/v1/customers/${id}`,
      body: payload,
      signal,
      parser: parseCustomer,
    });
  },
};

export const shippingApi = {
  listZones(signal?: AbortSignal): Promise<DeliveryZone[]> {
    return apiRequest({
      method: "GET",
      path: "/v1/delivery-zones",
      signal,
      parser: (data) => parseArray(data, parseDeliveryZone),
    });
  },

  createZone(
    payload: CreateDeliveryZoneRequest,
    signal?: AbortSignal,
  ): Promise<DeliveryZone> {
    return apiRequest({
      method: "POST",
      path: "/v1/delivery-zones",
      body: payload,
      signal,
      parser: parseDeliveryZone,
    });
  },

  deleteZone(
    id: number,
    signal?: AbortSignal,
  ): Promise<SimpleMessageResponse> {
    return apiRequest({
      method: "DELETE",
      path: `/v1/delivery-zones/${id}`,
      signal,
      parser: parseSimpleMessage,
    });
  },
};

export const notificationsApi = {
  list(unreadOnly = false, signal?: AbortSignal): Promise<Notification[]> {
    return apiRequest({
      method: "GET",
      path: "/v1/notifications",
      query: unreadOnly ? { unread: "true" } : undefined,
      signal,
      parser: (data) => parseArray(data, parseNotification),
    });
  },

  markRead(
    id: number,
    signal?: AbortSignal,
  ): Promise<SimpleMessageResponse> {
    return apiRequest({
      method: "PATCH",
      path: `/v1/notifications/${id}/read`,
      signal,
      parser: parseSimpleMessage,
    });
  },
};

export const storesApi = {
  /**
   * Per docs/API.md: GET /v1/stores/:id takes :id from URL and NEVER sends X-Store-ID.
   */
  getById(id: number, signal?: AbortSignal): Promise<StoreResponse> {
    return apiRequest({
      method: "GET",
      path: `/v1/stores/${id}`,
      requiresStoreContext: false,
      signal,
      parser: parseStoreResponse,
    });
  },

  /**
   * Per docs/API.md: PATCH /v1/stores/:id takes :id from URL and NEVER sends X-Store-ID.
   */
  update(
    id: number,
    payload: UpdateStoreRequest,
    signal?: AbortSignal,
  ): Promise<StoreResponse> {
    return apiRequest({
      method: "PATCH",
      path: `/v1/stores/${id}`,
      body: payload,
      requiresStoreContext: false,
      signal,
      parser: parseStoreResponse,
    });
  },
};

export const chatApi = {
  /**
   * Per docs/API.md: POST /v1/conversations/message requires store_id != 0 in body
   * and X-Store-ID for superadmin; AI WriteTimeout can be up to 45s.
   */
  sendMessage(
    payload: SendMessageRequest,
    signal?: AbortSignal,
  ): Promise<MessageResponse> {
    return apiRequest({
      method: "POST",
      path: "/v1/conversations/message",
      body: payload,
      timeoutMs: 45_000,
      signal,
      parser: parseMessageResponse,
    });
  },
};
