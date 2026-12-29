import { useCallback, useEffect, useState } from "preact/hooks";
import {
  notificationsApi,
  ordersApi,
  shippingApi,
} from "../lib/api/endpoints.ts";
import {
  type DeliveryZone,
  getValidNextOrderStatuses,
  isTerminalOrderStatus,
  type Order,
  ORDER_STATUS_LABELS,
  type OrderStatus,
  PAYMENT_METHOD_LABELS,
  PICKUP_ZONE_ID,
} from "../lib/api/types.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import {
  activeCurrencySignal,
  capabilitiesSignal,
  effectiveStoreIdSignal,
  selectedStoreIdSignal,
  storeSwitchVersionSignal,
  unreadNotificationsCountSignal,
} from "../lib/auth/session.ts";
import { formatDateTime, formatMoney, isSafeHttpUrl } from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import { SelectField, TextField } from "../components/Input.tsx";
import { OrderStatusLabel } from "../components/StatusLabel.tsx";
import {
  ErrorState,
  FeedbackBanner,
  LoadingSkeleton,
} from "../components/States.tsx";
import { IconArrowLeft, IconRefresh } from "../components/Icons.tsx";

interface OrderDetailViewProps {
  orderId: number;
}

export default function OrderDetailView({ orderId }: OrderDetailViewProps) {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const currency = activeCurrencySignal.value;
  const capabilities = capabilitiesSignal.value;

  const [order, setOrder] = useState<Order | null>(null);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
      status: number | null;
    } | null
  >(null);

  // Status transition state
  const [pendingConfirmStatus, setPendingConfirmStatus] = useState<
    OrderStatus | null
  >(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Shipping assignment form state
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    String(PICKUP_ZONE_ID),
  );
  const [shippingAddress, setShippingAddress] = useState<string>("");
  const [savingShipping, setSavingShipping] = useState(false);

  const [feedback, setFeedback] = useState<
    {
      tone: "success" | "danger" | "warning";
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [reloadTick, setReloadTick] = useState(0);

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

    Promise.all([
      ordersApi.getById(orderId, controller.signal),
      shippingApi.listZones(controller.signal),
    ])
      .then(([ord, zoneList]) => {
        setOrder(ord);
        setZones(zoneList);
        if (ord.delivery_zone_id !== null) {
          setSelectedZoneId(String(ord.delivery_zone_id));
        } else {
          setSelectedZoneId(String(PICKUP_ZONE_ID));
        }
        setShippingAddress(ord.shipping_address ?? "");
      })
      .catch((err) => {
        if (isApiError(err) && err.isAbort) return;
        const display = getDisplayErrorMessage(err);
        setError({
          message: display.message,
          requestId: display.requestId,
          status: display.status,
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [orderId, effectiveStoreId, switchVersion, reloadTick]);

  const executeStatusTransition = async (nextStatus: OrderStatus) => {
    if (!order || updatingStatus) return;
    setUpdatingStatus(true);
    setFeedback(null);
    setPendingConfirmStatus(null);

    try {
      await ordersApi.updateStatus(order.id, nextStatus);
      const refreshed = await ordersApi.getById(order.id);
      setOrder(refreshed);

      // Per AGENTS.md: after paid, cancelled, or returned, refresh notifications badge too
      if (
        nextStatus === "paid" ||
        nextStatus === "cancelled" ||
        nextStatus === "returned"
      ) {
        notificationsApi
          .list(true)
          .then((list) => {
            unreadNotificationsCountSignal.value = list.length;
          })
          .catch(() => {});
      }

      setFeedback({
        tone: "success",
        message: `Estado actualizado a "${ORDER_STATUS_LABELS[nextStatus]}".`,
        requestId: null,
      });
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      setFeedback({
        tone: "danger",
        message: display.message,
        requestId: display.requestId,
      });
      // On 400 invalid status transition, immediately re-fetch true order state
      if (isApiError(err) && err.status === 400) {
        ordersApi.getById(order.id).then(setOrder).catch(() => {});
      }
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAssignShipping = async (e: Event) => {
    e.preventDefault();
    if (!order || savingShipping) return;

    const zoneId = Number(selectedZoneId);
    if (!Number.isInteger(zoneId) || zoneId === 0) {
      setFeedback({
        tone: "danger",
        message: "Selecciona una zona de envío válida.",
        requestId: null,
      });
      return;
    }

    setSavingShipping(true);
    setFeedback(null);
    try {
      const trimmedAddress = shippingAddress.trim();
      await ordersApi.assignShipping(order.id, {
        zone_id: zoneId,
        shipping_address: trimmedAddress.length > 0
          ? trimmedAddress
          : undefined,
      });
      // Always re-fetch order to show recalculated delivery_cost and total
      const refreshed = await ordersApi.getById(order.id);
      setOrder(refreshed);
      setShippingAddress(refreshed.shipping_address ?? "");
      setFeedback({
        tone: "success",
        message: "Modalidad de envío asignada y total recalculado.",
        requestId: null,
      });
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      setFeedback({
        tone: "danger",
        message: display.message,
        requestId: display.requestId,
      });
    } finally {
      setSavingShipping(false);
    }
  };

  if (loading) {
    return (
      <LoadingSkeleton rows={6} label={`Cargando pedido #${orderId}...`} />
    );
  }

  if (error || !order) {
    return (
      <ErrorState
        title={error?.status === 404
          ? `Pedido #${orderId} no encontrado`
          : "No se pudo cargar el pedido"}
        message={error?.message ?? "El pedido no existe en esta tienda."}
        requestId={error?.requestId}
        onRetry={error?.status === 404 ? undefined : reload}
        backHref={buildHref("/orders")}
        backLabel="Volver a pedidos"
      />
    );
  }

  const nextStatuses = getValidNextOrderStatuses(order.status);
  const isTerminal = isTerminalOrderStatus(order.status);

  return (
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <a
          href={buildHref("/orders")}
          class="inline-flex items-center gap-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors"
        >
          <IconArrowLeft class="size-4" />
          <span>Volver al listado de pedidos</span>
        </a>
        <Button variant="secondary" size="sm" onClick={reload}>
          <span class="inline-flex items-center gap-1.5">
            <IconRefresh class="size-4" />
            <span>Actualizar</span>
          </span>
        </Button>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          requestId={feedback.requestId}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Order header summary */}
      <section class="bg-surface border border-border rounded-panel p-5 sm:p-6 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-3">
              <h2 class="font-display text-xl font-bold text-ink font-mono">
                Pedido #{order.id}
              </h2>
              <OrderStatusLabel status={order.status} />
            </div>
            <p class="text-xs text-ink-subtle font-mono">
              Creado: {formatDateTime(order.created_at)} · Actualizado:{" "}
              {formatDateTime(order.updated_at)}
            </p>
          </div>
          <div class="text-left sm:text-right">
            <p class="text-xs text-ink-muted">Total actual</p>
            <p class="font-mono text-2xl font-bold tabular-nums text-ink">
              {formatMoney(order.total, currency)}
            </p>
          </div>
        </div>

        {/* Status transitions */}
        <div class="pt-4 border-t border-border space-y-3">
          <p class="text-sm font-medium text-ink">
            Transiciones disponibles de estado
          </p>
          {isTerminal
            ? (
              <p class="text-sm text-ink-muted">
                Este pedido se encuentra en estado final (
                {ORDER_STATUS_LABELS[order.status]}) y no admite nuevas
                transiciones.
              </p>
            )
            : (
              <div class="flex flex-wrap items-center gap-2.5">
                {nextStatuses.map((targetStatus) => {
                  const isDestructive = targetStatus === "cancelled" ||
                    targetStatus === "returned";
                  return (
                    <Button
                      key={targetStatus}
                      variant={isDestructive
                        ? "danger"
                        : targetStatus === "paid" ||
                            targetStatus === "delivered"
                        ? "primary"
                        : "secondary"}
                      size="sm"
                      loading={updatingStatus}
                      onClick={() => {
                        if (isDestructive) {
                          setPendingConfirmStatus(targetStatus);
                        } else {
                          executeStatusTransition(targetStatus);
                        }
                      }}
                    >
                      Pasar a {ORDER_STATUS_LABELS[targetStatus]}
                    </Button>
                  );
                })}
              </div>
            )}

          {pendingConfirmStatus && (
            <div
              role="alert"
              class="bg-danger-soft border border-border-strong rounded-control p-4 space-y-3"
            >
              <p class="text-sm font-medium text-danger">
                ¿Confirmas marcar el pedido #{order.id} como{" "}
                {ORDER_STATUS_LABELS[pendingConfirmStatus]}?
              </p>
              <p class="text-xs text-ink-muted leading-relaxed">
                La API restaurará automáticamente el stock de todas las
                variantes y, si el pedido ya había sido cobrado, revertirá el
                monto del LTV del cliente.
              </p>
              <div class="flex items-center gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  loading={updatingStatus}
                  loadingText="Aplicando..."
                  onClick={() => executeStatusTransition(pendingConfirmStatus)}
                >
                  Confirmar{" "}
                  {ORDER_STATUS_LABELS[pendingConfirmStatus].toLowerCase()}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={updatingStatus}
                  onClick={() => setPendingConfirmStatus(null)}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Order lines & totals */}
        <section class="lg:col-span-7 bg-surface border border-border rounded-panel overflow-hidden">
          <div class="px-5 py-4 border-b border-border">
            <h3 class="text-base font-semibold text-ink">Detalle de ítems</h3>
          </div>

          {!order.items || order.items.length === 0
            ? (
              <p class="p-5 text-sm text-ink-muted">
                No se incluyeron líneas de detalle en esta respuesta del pedido.
              </p>
            )
            : (
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-border bg-canvas text-xs font-medium text-ink-muted">
                      <th class="py-3 px-5">Producto</th>
                      <th class="py-3 px-4 text-right">Cant.</th>
                      <th class="py-3 px-4 text-right">Precio u.</th>
                      <th class="py-3 px-5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border text-sm">
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td class="py-3.5 px-5">
                          <p class="font-medium text-ink">
                            {item.product_name ??
                              `Variante #${item.product_variant_id ?? item.id}`}
                          </p>
                          {item.variant_name && (
                            <p class="text-xs text-ink-subtle">
                              {item.variant_name}
                            </p>
                          )}
                        </td>
                        <td class="py-3.5 px-4 text-right font-mono tabular-nums text-ink">
                          {item.quantity}
                        </td>
                        <td class="py-3.5 px-4 text-right font-mono tabular-nums text-ink-muted">
                          {formatMoney(item.unit_price, currency)}
                        </td>
                        <td class="py-3.5 px-5 text-right font-mono font-semibold tabular-nums text-ink">
                          {formatMoney(item.total_line, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

          <dl class="border-t border-border bg-canvas px-5 py-4 space-y-2 text-sm">
            <div class="flex items-center justify-between">
              <dt class="text-ink-muted">Subtotal</dt>
              <dd class="font-mono tabular-nums text-ink">
                {formatMoney(order.subtotal, currency)}
              </dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-ink-muted">Costo de envío</dt>
              <dd class="font-mono tabular-nums text-ink">
                {formatMoney(order.delivery_cost, currency)}
              </dd>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-border font-semibold">
              <dt class="text-ink">Total del pedido</dt>
              <dd class="font-mono text-base tabular-nums text-ink">
                {formatMoney(order.total, currency)}
              </dd>
            </div>
          </dl>
        </section>

        {/* Right column: Customer, payment, shipping assignment */}
        <div class="lg:col-span-5 space-y-6">
          <section class="bg-surface border border-border rounded-panel p-5 space-y-3">
            <h3 class="text-base font-semibold text-ink">Cliente y pago</h3>
            <dl class="space-y-2 text-sm">
              <div class="flex justify-between gap-3">
                <dt class="text-ink-muted">Cliente</dt>
                <dd class="text-ink font-medium text-right">
                  {order.customer?.full_name ||
                    order.customer?.telegram_identity?.first_name ||
                    `Cliente #${order.customer_id}`}
                </dd>
              </div>
              {order.customer?.telegram_identity?.username && (
                <div class="flex justify-between gap-3">
                  <dt class="text-ink-muted">Telegram</dt>
                  <dd class="font-mono text-ink text-right">
                    @{order.customer.telegram_identity.username}
                  </dd>
                </div>
              )}
              {order.customer?.phone && (
                <div class="flex justify-between gap-3">
                  <dt class="text-ink-muted">Teléfono</dt>
                  <dd class="font-mono text-ink text-right">
                    {order.customer.phone}
                  </dd>
                </div>
              )}
              <div class="flex justify-between gap-3">
                <dt class="text-ink-muted">Método de pago</dt>
                <dd class="text-ink text-right">
                  {order.payment_method
                    ? PAYMENT_METHOD_LABELS[order.payment_method]
                    : "Sin especificar"}
                </dd>
              </div>
              {order.payment_proof_url && (
                <div class="pt-2 border-t border-border space-y-1">
                  <dt class="text-xs font-medium text-ink-muted">
                    Comprobante de pago
                  </dt>
                  <dd class="text-xs font-mono break-all text-ink">
                    {isSafeHttpUrl(order.payment_proof_url)
                      ? (
                        <a
                          href={order.payment_proof_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="text-accent hover:underline"
                        >
                          {order.payment_proof_url}
                        </a>
                      )
                      : order.payment_proof_url}
                  </dd>
                </div>
              )}
              {order.notes && (
                <div class="pt-2 border-t border-border space-y-1">
                  <dt class="text-xs font-medium text-ink-muted">Notas</dt>
                  <dd class="text-sm text-ink">{order.notes}</dd>
                </div>
              )}
            </dl>
          </section>

          <section class="bg-surface border border-border rounded-panel p-5 space-y-4">
            <div class="space-y-1">
              <h3 class="text-base font-semibold text-ink">
                Modalidad y zona de envío
              </h3>
              <p class="text-xs text-ink-muted">
                Asigna recojo en tienda o una zona activa para recalcular el
                envío y total del pedido.
              </p>
            </div>

            <form onSubmit={handleAssignShipping} class="space-y-4">
              <SelectField
                id="order-shipping-zone"
                label="Zona de entrega"
                value={selectedZoneId}
                disabled={savingShipping || isTerminal}
                onChange={setSelectedZoneId}
              >
                {zones.map((zone) => (
                  <option key={zone.id} value={String(zone.id)}>
                    {zone.name} — {formatMoney(zone.price, currency)}
                    {zone.estimated_time ? ` (${zone.estimated_time})` : ""}
                  </option>
                ))}
              </SelectField>

              <TextField
                id="order-shipping-address"
                label="Dirección de entrega (opcional)"
                placeholder={selectedZoneId === String(PICKUP_ZONE_ID)
                  ? "Recojo en Tienda"
                  : order.customer?.address ?? "Av. Arce #2140, Sopocachi"}
                value={shippingAddress}
                disabled={savingShipping || isTerminal}
                onInput={setShippingAddress}
                helperText="Si se omite en envío a domicilio, se usa la dirección guardada del cliente."
              />

              <Button
                type="submit"
                variant="primary"
                loading={savingShipping}
                loadingText="Guardando envío..."
                disabled={isTerminal}
                class="w-full"
              >
                Guardar envío y recalcular
              </Button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
