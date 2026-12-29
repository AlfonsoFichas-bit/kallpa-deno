import { useCallback, useEffect, useState } from "preact/hooks";
import {
  dashboardApi,
  inventoryApi,
  notificationsApi,
  ordersApi,
} from "../lib/api/endpoints.ts";
import type {
  MetricsResponse,
  Notification,
  Order,
  ProductVariant,
} from "../lib/api/types.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import {
  activeCurrencySignal,
  activeStoreSignal,
  capabilitiesSignal,
  effectiveStoreIdSignal,
  selectedStoreIdSignal,
  storeSwitchVersionSignal,
  unreadNotificationsCountSignal,
} from "../lib/auth/session.ts";
import { formatDateTime, formatMoney } from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import {
  NotificationTypeLabel,
  OrderStatusLabel,
} from "../components/StatusLabel.tsx";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "../components/States.tsx";
import { IconBot, IconRefresh } from "../components/Icons.tsx";

export default function DashboardView() {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const currency = activeCurrencySignal.value;
  const activeStore = activeStoreSignal.value;
  const capabilities = capabilitiesSignal.value;

  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [lowStock, setLowStock] = useState<ProductVariant[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [reloadTick, setReloadTick] = useState(0);

  const buildHref = (path: string) =>
    capabilities?.isSuperAdmin && selectedStoreIdSignal.value
      ? `${path}?store=${selectedStoreIdSignal.value}`
      : path;

  const triggerReload = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!effectiveStoreId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setMetrics(null);
    setRecentOrders([]);
    setLowStock([]);
    setUnreadNotifs([]);

    Promise.all([
      dashboardApi.getMetrics(controller.signal),
      ordersApi.list("all", controller.signal),
      inventoryApi.listLowStock(5, controller.signal),
      notificationsApi.list(true, controller.signal),
    ])
      .then(([m, orders, low, notifs]) => {
        setMetrics(m);
        setRecentOrders(orders.slice(0, 6));
        setLowStock(low.slice(0, 6));
        setUnreadNotifs(notifs.slice(0, 5));
        unreadNotificationsCountSignal.value = notifs.length;
      })
      .catch((err) => {
        if (isApiError(err) && err.isAbort) return;
        const display = getDisplayErrorMessage(err);
        setError({ message: display.message, requestId: display.requestId });
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [effectiveStoreId, switchVersion, reloadTick]);

  if (loading) {
    return (
      <div class="space-y-6">
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              class="h-28 bg-surface border border-border rounded-panel p-5 motion-safe:animate-pulse"
            />
          ))}
        </div>
        <LoadingSkeleton rows={5} label="Cargando resumen comercial..." />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="No se pudo cargar el tablero operativo"
        message={error.message}
        requestId={error.requestId}
        onRetry={triggerReload}
      />
    );
  }

  return (
    <div class="space-y-8">
      {/* KPI strip */}
      <section aria-label="Indicadores principales" class="space-y-3">
        <div class="flex items-center justify-between gap-4">
          <h2 class="text-sm font-semibold text-ink">
            Salud comercial de la tienda
          </h2>
          <Button variant="ghost" size="sm" onClick={triggerReload}>
            <span class="inline-flex items-center gap-1.5">
              <IconRefresh class="size-4" />
              <span>Actualizar</span>
            </span>
          </Button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <article class="bg-surface border border-border rounded-panel p-5 space-y-1.5">
            <p class="text-xs font-medium text-ink-muted">
              Ingresos históricos
            </p>
            <p class="font-mono text-2xl font-bold tabular-nums text-ink tracking-tight">
              {metrics ? formatMoney(metrics.total_income, currency) : "—"}
            </p>
            <p class="text-xs text-ink-subtle">
              Pedidos pagados, en preparación, enviados y entregados
            </p>
          </article>

          <article class="bg-surface border border-border rounded-panel p-5 space-y-1.5">
            <p class="text-xs font-medium text-ink-muted">
              Ventas de hoy (UTC)
            </p>
            <p class="font-mono text-2xl font-bold tabular-nums text-accent tracking-tight">
              {metrics ? formatMoney(metrics.sales_today, currency) : "—"}
            </p>
            <p class="text-xs text-ink-subtle">
              Corte diario calculado desde las 00:00 UTC
            </p>
          </article>

          <article class="bg-surface border border-border rounded-panel p-5 space-y-1.5">
            <p class="text-xs font-medium text-ink-muted">
              Pendientes de despacho
            </p>
            <p class="font-mono text-2xl font-bold tabular-nums text-ink tracking-tight">
              {metrics ? metrics.pending_orders : 0}
            </p>
            <p class="text-xs text-ink-subtle">
              En estado pagado o en preparación
            </p>
          </article>

          <article class="bg-surface border border-border rounded-panel p-5 space-y-1.5">
            <p class="text-xs font-medium text-ink-muted">
              Variantes con stock bajo
            </p>
            <p
              class={`font-mono text-2xl font-bold tabular-nums tracking-tight ${
                (metrics?.low_stock_count ?? 0) > 0
                  ? "text-warning"
                  : "text-ink"
              }`}
            >
              {metrics ? metrics.low_stock_count : 0}
            </p>
            <p class="text-xs text-ink-subtle">
              Productos activos con menos de 5 unidades
            </p>
          </article>
        </div>
      </section>

      {/* AI Assistant operational bar */}
      <section
        aria-label="Estado del asistente en Telegram"
        class="bg-surface border border-border rounded-panel p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-ink">
            Asistente de ventas IA en Telegram
          </h2>
          <p class="text-sm text-ink-muted leading-relaxed">
            {activeStore
              ? activeStore.has_bot_token
                ? `Bot activo para ${activeStore.name}. Moneda operativa: ${activeStore.currency}. Prueba conversaciones y valida pedidos generados por la IA.`
                : `Aún no hay un token de bot configurado para ${activeStore.name}. Configúralo en Tienda y Bot para atender por Telegram.`
              : "Prueba el comportamiento del asistente conversacional, su creación automática de pedidos y el envío de QR de cobro."}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-3 shrink-0">
          <a
            href={buildHref("/chat")}
            class="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2 rounded-control bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors whitespace-nowrap"
          >
            <IconBot class="size-4" />
            <span>Abrir consola de chat IA</span>
          </a>
          <a
            href={buildHref("/store")}
            class="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-control border border-border-strong bg-surface text-sm font-medium text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap"
          >
            Configurar bot y QR
          </a>
        </div>
      </section>

      {/* Main operational columns */}
      <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Recent orders */}
        <section
          aria-label="Pedidos recientes"
          class="xl:col-span-2 bg-surface border border-border rounded-panel overflow-hidden"
        >
          <div class="px-5 py-4 border-b border-border flex items-center justify-between gap-4">
            <h2 class="text-base font-semibold text-ink">Pedidos recientes</h2>
            <a
              href={buildHref("/orders")}
              class="text-sm font-medium text-accent hover:underline underline-offset-2 whitespace-nowrap"
            >
              Ver todos
            </a>
          </div>

          {recentOrders.length === 0
            ? (
              <div class="p-6">
                <EmptyState
                  title="Todavía no hay pedidos registrados"
                  description="Los pedidos que genere tu asistente de Telegram o los que crees manualmente aparecerán aquí."
                  actionLabel="Ir a pedidos"
                  onAction={() =>
                    globalThis.location.assign(buildHref("/orders"))}
                />
              </div>
            )
            : (
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-border bg-canvas text-xs font-medium text-ink-muted">
                      <th class="py-3 px-5">Pedido</th>
                      <th class="py-3 px-4">Cliente</th>
                      <th class="py-3 px-4">Estado</th>
                      <th class="py-3 px-5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border text-sm">
                    {recentOrders.map((order) => (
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
                          <p class="font-medium text-ink truncate max-w-[200px]">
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
                        <td class="py-3.5 px-5 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-ink">
                          {formatMoney(order.total, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </section>

        {/* Right column: Low stock + Unread notifications */}
        <div class="space-y-6">
          <section
            aria-label="Alertas de stock bajo"
            class="bg-surface border border-border rounded-panel overflow-hidden"
          >
            <div class="px-5 py-4 border-b border-border flex items-center justify-between gap-4">
              <h2 class="text-base font-semibold text-ink">Stock bajo</h2>
              <a
                href={buildHref("/inventory")}
                class="text-sm font-medium text-accent hover:underline underline-offset-2 whitespace-nowrap"
              >
                Ajustar stock
              </a>
            </div>
            {lowStock.length === 0
              ? (
                <p class="px-5 py-6 text-sm text-ink-muted">
                  Todas las variantes activas tienen 5 o más unidades
                  disponibles.
                </p>
              )
              : (
                <ul class="divide-y divide-border">
                  {lowStock.map((variant) => {
                    const variantSpec = [
                      variant.size,
                      variant.color,
                      variant.sku,
                    ].filter(Boolean).join(" · ");
                    return (
                      <li
                        key={variant.id}
                        class="px-5 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div class="min-w-0">
                          <p class="text-sm font-medium text-ink truncate">
                            {variant.product?.name ??
                              `Producto #${variant.product_id}`}
                          </p>
                          <p class="text-xs text-ink-subtle truncate">
                            {variantSpec || `Variante #${variant.id}`}
                          </p>
                        </div>
                        <span
                          class={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                            variant.stock_quantity === 0
                              ? "text-danger"
                              : "text-warning"
                          }`}
                        >
                          {variant.stock_quantity} u.
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
          </section>

          <section
            aria-label="Notificaciones sin leer"
            class="bg-surface border border-border rounded-panel overflow-hidden"
          >
            <div class="px-5 py-4 border-b border-border flex items-center justify-between gap-4">
              <h2 class="text-base font-semibold text-ink">Sin leer</h2>
              <a
                href={buildHref("/notifications")}
                class="text-sm font-medium text-accent hover:underline underline-offset-2 whitespace-nowrap"
              >
                Ver bandeja
              </a>
            </div>
            {unreadNotifs.length === 0
              ? (
                <p class="px-5 py-6 text-sm text-ink-muted">
                  No tienes notificaciones pendientes por revisar.
                </p>
              )
              : (
                <ul class="divide-y divide-border">
                  {unreadNotifs.map((n) => (
                    <li key={n.id} class="px-5 py-3.5 space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <NotificationTypeLabel type={n.type} />
                        <span class="text-xs text-ink-subtle font-mono">
                          {formatDateTime(n.created_at)}
                        </span>
                      </div>
                      <p class="text-sm text-ink leading-relaxed">
                        {n.message}
                      </p>
                      {n.order_id !== null && (
                        <a
                          href={buildHref(`/orders/${n.order_id}`)}
                          class="inline-block text-xs font-medium text-accent hover:underline underline-offset-2"
                        >
                          Revisar pedido #{n.order_id}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
          </section>
        </div>
      </div>
    </div>
  );
}
