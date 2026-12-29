import { useCallback, useEffect, useState } from "preact/hooks";
import { customersApi, inventoryApi, ordersApi } from "../lib/api/endpoints.ts";
import {
  ALL_ORDER_STATUSES,
  type Customer,
  type Order,
  ORDER_STATUS_LABELS,
  type OrderStatus,
  type Product,
  type ProductVariant,
} from "../lib/api/types.ts";
import {
  getDisplayErrorMessage,
  isApiError,
  parseInsufficientStockDetail,
} from "../lib/api/errors.ts";
import {
  activeCurrencySignal,
  capabilitiesSignal,
  effectiveStoreIdSignal,
  selectedStoreIdSignal,
  storeSwitchVersionSignal,
} from "../lib/auth/session.ts";
import {
  addCents,
  centsToApiDecimal,
  formatDateTime,
  formatMoney,
  multiplyCentsByQuantity,
  parseDecimalToCents,
} from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import { SelectField } from "../components/Input.tsx";
import { Modal } from "../components/Modal.tsx";
import { OrderStatusLabel } from "../components/StatusLabel.tsx";
import {
  EmptyState,
  ErrorState,
  FeedbackBanner,
  LoadingSkeleton,
} from "../components/States.tsx";
import { IconPlus, IconRefresh, IconTrash } from "../components/Icons.tsx";

interface DraftOrderLine {
  variantId: number;
  quantity: number;
}

interface FlatVariantOption {
  variant: ProductVariant;
  productName: string;
  unitPriceCents: bigint;
  label: string;
}

function flattenActiveVariants(products: Product[]): FlatVariantOption[] {
  const result: FlatVariantOption[] = [];
  for (const product of products) {
    if (product.status !== "active" || !product.variants) continue;
    const baseCents = parseDecimalToCents(product.base_price);
    for (const variant of product.variants) {
      const addCentsVal = parseDecimalToCents(variant.additional_price);
      const unitPriceCents = addCents(baseCents, addCentsVal);
      const detail = [variant.size, variant.color, variant.sku]
        .filter(Boolean)
        .join(" / ");
      result.push({
        variant,
        productName: product.name,
        unitPriceCents,
        label: detail
          ? `${product.name} — ${detail}`
          : `${product.name} (Variante #${variant.id})`,
      });
    }
  }
  return result;
}

export default function OrdersView() {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const currency = activeCurrencySignal.value;
  const capabilities = capabilitiesSignal.value;

  const [statusFilter, setStatusFilter] = useState<OrderStatus | "all">("all");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create order modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [variantOptions, setVariantOptions] = useState<FlatVariantOption[]>([]);
  const [modalLoading, setModalLoading] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [lines, setLines] = useState<DraftOrderLine[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<
    {
      message: string;
      requestId: string | null;
      conflictVariantId: number | null;
    } | null
  >(null);

  const buildHref = (path: string) =>
    capabilities?.isSuperAdmin && selectedStoreIdSignal.value
      ? `${path}?store=${selectedStoreIdSignal.value}`
      : path;

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    if (!effectiveStoreId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setOrders([]);

    ordersApi
      .list(statusFilter, controller.signal)
      .then((list) => setOrders(list))
      .catch((err) => {
        if (isApiError(err) && err.isAbort) return;
        const display = getDisplayErrorMessage(err);
        setError({ message: display.message, requestId: display.requestId });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [effectiveStoreId, switchVersion, statusFilter, reloadTick]);

  const loadCreateDependencies = async () => {
    setModalLoading(true);
    try {
      const [custList, prodList] = await Promise.all([
        customersApi.list("all"),
        inventoryApi.listProducts({ status: "active" }),
      ]);
      setCustomers(custList);
      const flat = flattenActiveVariants(prodList);
      setVariantOptions(flat);
      if (custList.length > 0 && !selectedCustomerId) {
        setSelectedCustomerId(String(custList[0].id));
      }
      if (flat.length > 0 && lines.length === 0) {
        const firstAvailable = flat.find((v) => v.variant.stock_quantity > 0) ??
          flat[0];
        setLines([{ variantId: firstAvailable.variant.id, quantity: 1 }]);
      }
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      setCreateError({
        message: display.message,
        requestId: display.requestId,
        conflictVariantId: null,
      });
    } finally {
      setModalLoading(false);
    }
  };

  const openCreateModal = () => {
    // Generate ONE Idempotency-Key per checkout intent (reused on retries)
    setIdempotencyKey(crypto.randomUUID());
    setCreateError(null);
    setLines([]);
    setSelectedCustomerId("");
    setCreateOpen(true);
    loadCreateDependencies();
  };

  const addLine = () => {
    if (variantOptions.length === 0) return;
    const unused = variantOptions.find(
      (opt) => !lines.some((l) => l.variantId === opt.variant.id),
    );
    const chosen = unused ?? variantOptions[0];
    setLines((
      prev,
    ) => [...prev, { variantId: chosen.variant.id, quantity: 1 }]);
  };

  const updateLine = (index: number, patch: Partial<DraftOrderLine>) => {
    setLines((prev) =>
      prev.map((line, idx) => (idx === index ? { ...line, ...patch } : line))
    );
  };

  const removeLine = (index: number) => {
    setLines((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Exact integer-cent preview subtotal
  let previewSubtotalCents = 0n;
  for (const line of lines) {
    const opt = variantOptions.find((v) => v.variant.id === line.variantId);
    if (opt && Number.isInteger(line.quantity) && line.quantity > 0) {
      previewSubtotalCents = addCents(
        previewSubtotalCents,
        multiplyCentsByQuantity(opt.unitPriceCents, line.quantity),
      );
    }
  }

  const handleCreateOrder = async (e: Event) => {
    e.preventDefault();
    if (creating) return;
    setCreateError(null);

    const customerId = Number(selectedCustomerId);
    if (!Number.isInteger(customerId) || customerId <= 0) {
      setCreateError({
        message: "Selecciona un cliente para el pedido.",
        requestId: null,
        conflictVariantId: null,
      });
      return;
    }

    if (lines.length === 0) {
      setCreateError({
        message: "Agrega al menos un producto con variante al pedido.",
        requestId: null,
        conflictVariantId: null,
      });
      return;
    }

    for (const line of lines) {
      if (!Number.isInteger(line.quantity) || line.quantity < 1) {
        setCreateError({
          message:
            "Todas las cantidades deben ser enteros mayores o iguales a 1.",
          requestId: null,
          conflictVariantId: null,
        });
        return;
      }
    }

    setCreating(true);
    try {
      const created = await ordersApi.create(
        {
          customer_id: customerId,
          items: lines.map((l) => ({
            product_variant_id: l.variantId,
            quantity: l.quantity,
          })),
        },
        idempotencyKey,
      );
      setCreateOpen(false);
      globalThis.location.assign(buildHref(`/orders/${created.id}`));
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      let conflictVariantId: number | null = null;
      if (isApiError(err) && err.status === 409) {
        const detail = parseInsufficientStockDetail(err.rawMessage);
        conflictVariantId = detail?.variantId ?? null;
        // Refresh real stock while preserving customer and line selections
        inventoryApi
          .listProducts({ status: "active" })
          .then((prodList) =>
            setVariantOptions(flattenActiveVariants(prodList))
          )
          .catch(() => {});
      }
      setCreateError({
        message: display.message,
        requestId: display.requestId,
        conflictVariantId,
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div class="space-y-6">
      {/* Toolbar & segmented status filters */}
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filtrar pedidos por estado"
          class="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === "all"}
            onClick={() => setStatusFilter("all")}
            class={`min-h-10 px-3 py-1.5 rounded-control text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              statusFilter === "all"
                ? "bg-ink text-white"
                : "bg-surface border border-border text-ink-muted hover:text-ink"
            }`}
          >
            Todos
          </button>
          {ALL_ORDER_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              role="tab"
              aria-selected={statusFilter === st}
              onClick={() => setStatusFilter(st)}
              class={`min-h-10 px-3 py-1.5 rounded-control text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                statusFilter === st
                  ? "bg-ink text-white"
                  : "bg-surface border border-border text-ink-muted hover:text-ink"
              }`}
            >
              {ORDER_STATUS_LABELS[st]}
            </button>
          ))}
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <Button variant="secondary" size="sm" onClick={reload}>
            <span class="inline-flex items-center gap-1.5">
              <IconRefresh class="size-4" />
              <span>Actualizar</span>
            </span>
          </Button>
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <span class="inline-flex items-center gap-1.5">
              <IconPlus class="size-4" />
              <span>Nuevo pedido</span>
            </span>
          </Button>
        </div>
      </div>

      {loading
        ? <LoadingSkeleton rows={6} label="Cargando pedidos..." />
        : error
        ? (
          <ErrorState
            message={error.message}
            requestId={error.requestId}
            onRetry={reload}
          />
        )
        : orders.length === 0
        ? (
          <EmptyState
            title="No hay pedidos con este filtro"
            description={statusFilter === "all"
              ? "Crea un pedido manual o conversa con el asistente de Telegram para generar el primero."
              : `No existen pedidos actualmente en estado "${
                ORDER_STATUS_LABELS[statusFilter]
              }".`}
            actionLabel={statusFilter === "all"
              ? "Crear primer pedido"
              : "Ver todos los pedidos"}
            onAction={() =>
              statusFilter === "all"
                ? openCreateModal()
                : setStatusFilter("all")}
          />
        )
        : (
          <div class="bg-surface border border-border rounded-panel overflow-hidden">
            {/* Desktop table */}
            <div class="hidden md:block overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-border bg-canvas text-xs font-medium text-ink-muted">
                    <th class="py-3 px-5">Pedido</th>
                    <th class="py-3 px-4">Cliente</th>
                    <th class="py-3 px-4">Estado</th>
                    <th class="py-3 px-4">Ítems</th>
                    <th class="py-3 px-4">Entrega</th>
                    <th class="py-3 px-5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border text-sm">
                  {orders.map((order) => (
                    <tr
                      key={order.id}
                      class="hover:bg-canvas/70 transition-colors"
                    >
                      <td class="py-3.5 px-5 whitespace-nowrap">
                        <a
                          href={buildHref(`/orders/${order.id}`)}
                          class="font-mono font-semibold text-accent hover:underline underline-offset-2"
                        >
                          #{order.id}
                        </a>
                        <p class="text-xs text-ink-subtle font-mono">
                          {formatDateTime(order.created_at)}
                        </p>
                      </td>
                      <td class="py-3.5 px-4">
                        <p class="font-medium text-ink">
                          {order.customer?.full_name ||
                            order.customer?.telegram_identity?.first_name ||
                            `Cliente #${order.customer_id}`}
                        </p>
                        {order.customer?.telegram_identity?.username && (
                          <p class="text-xs text-ink-subtle font-mono">
                            @{order.customer.telegram_identity.username}
                          </p>
                        )}
                      </td>
                      <td class="py-3.5 px-4 whitespace-nowrap">
                        <OrderStatusLabel status={order.status} />
                      </td>
                      <td class="py-3.5 px-4 font-mono tabular-nums text-ink-muted">
                        {order.items
                          ? `${
                            order.items.reduce((acc, i) => acc + i.quantity, 0)
                          } u.`
                          : "—"}
                      </td>
                      <td class="py-3.5 px-4 text-xs text-ink-muted max-w-[220px] truncate">
                        {order.shipping_address ?? "Sin asignar"}
                      </td>
                      <td class="py-3.5 px-5 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-ink">
                        {formatMoney(order.total, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked list */}
            <ul class="md:hidden divide-y divide-border">
              {orders.map((order) => (
                <li key={order.id} class="p-4 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <a
                      href={buildHref(`/orders/${order.id}`)}
                      class="font-mono font-semibold text-accent hover:underline"
                    >
                      Pedido #{order.id}
                    </a>
                    <OrderStatusLabel status={order.status} />
                  </div>
                  <div class="flex items-center justify-between gap-2 text-sm">
                    <span class="text-ink font-medium truncate">
                      {order.customer?.full_name ||
                        `Cliente #${order.customer_id}`}
                    </span>
                    <span class="font-mono font-semibold tabular-nums text-ink shrink-0">
                      {formatMoney(order.total, currency)}
                    </span>
                  </div>
                  <p class="text-xs text-ink-subtle font-mono">
                    {formatDateTime(order.created_at)} ·{" "}
                    {order.shipping_address ?? "Envío sin asignar"}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

      {/* Create order modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Crear pedido manual"
        description="El pedido nace en estado Borrador y descuenta el stock inmediatamente. Se envía con clave de idempotencia única para evitar duplicados."
        size="lg"
      >
        {modalLoading
          ? (
            <LoadingSkeleton
              rows={3}
              label="Cargando clientes y variantes..."
            />
          )
          : (
            <form onSubmit={handleCreateOrder} class="space-y-5">
              {createError && (
                <FeedbackBanner
                  tone="danger"
                  message={createError.message}
                  requestId={createError.requestId}
                  onDismiss={() => setCreateError(null)}
                />
              )}

              {customers.length === 0
                ? (
                  <FeedbackBanner
                    tone="warning"
                    message="Aún no tienes clientes registrados en esta tienda. Registra un cliente primero en la sección Clientes."
                  />
                )
                : (
                  <SelectField
                    id="order-customer-select"
                    label="Cliente"
                    required
                    value={selectedCustomerId}
                    disabled={creating}
                    onChange={setSelectedCustomerId}
                  >
                    <option value="">Selecciona un cliente</option>
                    {customers.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.full_name || c.telegram_identity?.first_name ||
                          `Cliente #${c.id}`} {c.phone ? `· ${c.phone}` : ""}
                      </option>
                    ))}
                  </SelectField>
                )}

              <div class="space-y-3">
                <div class="flex items-center justify-between gap-3">
                  <p class="text-sm font-medium text-ink">
                    Variantes del pedido
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={creating || variantOptions.length === 0}
                    onClick={addLine}
                  >
                    <span class="inline-flex items-center gap-1">
                      <IconPlus class="size-4" />
                      <span>Agregar ítem</span>
                    </span>
                  </Button>
                </div>

                {variantOptions.length === 0
                  ? (
                    <FeedbackBanner
                      tone="warning"
                      message="No hay productos activos con variantes disponibles en el catálogo."
                    />
                  )
                  : (
                    <div class="space-y-3">
                      {lines.map((line, idx) => {
                        const isConflict =
                          createError?.conflictVariantId === line.variantId;
                        const currentOpt = variantOptions.find(
                          (o) => o.variant.id === line.variantId,
                        );
                        return (
                          <div
                            key={idx}
                            class={`grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 rounded-control border ${
                              isConflict
                                ? "border-danger bg-danger-soft"
                                : "border-border bg-canvas"
                            }`}
                          >
                            <div class="sm:col-span-8">
                              <label
                                for={`order-line-var-${idx}`}
                                class="block text-xs font-medium text-ink-muted mb-1"
                              >
                                Producto / Variante
                              </label>
                              <select
                                id={`order-line-var-${idx}`}
                                value={String(line.variantId)}
                                disabled={creating}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    variantId: Number(
                                      (e.currentTarget as HTMLSelectElement)
                                        .value,
                                    ),
                                  })}
                                class="w-full min-h-11 rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                              >
                                {variantOptions.map((opt) => (
                                  <option
                                    key={opt.variant.id}
                                    value={String(opt.variant.id)}
                                  >
                                    {opt.label} — {formatMoney(
                                      centsToApiDecimal(opt.unitPriceCents),
                                      currency,
                                    )} (Stock: {opt.variant.stock_quantity})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div class="sm:col-span-3">
                              <label
                                for={`order-line-qty-${idx}`}
                                class="block text-xs font-medium text-ink-muted mb-1"
                              >
                                Cantidad
                              </label>
                              <input
                                id={`order-line-qty-${idx}`}
                                type="number"
                                min="1"
                                step="1"
                                value={String(line.quantity)}
                                disabled={creating}
                                onInput={(e) =>
                                  updateLine(idx, {
                                    quantity: Number(
                                      (e.currentTarget as HTMLInputElement)
                                        .value,
                                    ),
                                  })}
                                class="w-full min-h-11 rounded-control border border-border-strong bg-surface px-3 py-2 text-sm font-mono tabular-nums text-ink"
                              />
                              {currentOpt && (
                                <p class="text-xs text-ink-subtle font-mono mt-1">
                                  Disponible:{" "}
                                  {currentOpt.variant.stock_quantity}
                                </p>
                              )}
                            </div>

                            <div class="sm:col-span-1 flex items-end justify-end">
                              <button
                                type="button"
                                disabled={creating || lines.length <= 1}
                                onClick={() => removeLine(idx)}
                                aria-label="Quitar ítem"
                                class="inline-flex items-center justify-center size-11 rounded-control text-ink-muted hover:text-danger hover:bg-surface disabled:opacity-40 cursor-pointer"
                              >
                                <IconTrash class="size-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
              </div>

              <div class="border-t border-border pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div class="space-y-0.5">
                  <p class="text-xs text-ink-muted">
                    Subtotal estimado (envío se asigna luego)
                  </p>
                  <p class="font-mono text-lg font-bold tabular-nums text-ink">
                    {formatMoney(
                      centsToApiDecimal(previewSubtotalCents),
                      currency,
                    )}
                  </p>
                </div>
                <div class="flex items-center gap-3">
                  <Button
                    variant="secondary"
                    disabled={creating}
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={creating}
                    loadingText="Creando pedido..."
                    disabled={customers.length === 0 ||
                      variantOptions.length === 0 || lines.length === 0}
                  >
                    Confirmar pedido
                  </Button>
                </div>
              </div>
            </form>
          )}
      </Modal>
    </div>
  );
}
