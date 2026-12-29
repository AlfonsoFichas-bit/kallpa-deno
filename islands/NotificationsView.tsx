import { useCallback, useEffect, useState } from "preact/hooks";
import { notificationsApi } from "../lib/api/endpoints.ts";
import type { Notification } from "../lib/api/types.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import {
  capabilitiesSignal,
  effectiveStoreIdSignal,
  selectedStoreIdSignal,
  storeSwitchVersionSignal,
  unreadNotificationsCountSignal,
} from "../lib/auth/session.ts";
import { formatDateTime } from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import { NotificationTypeLabel } from "../components/StatusLabel.tsx";
import {
  EmptyState,
  ErrorState,
  FeedbackBanner,
  LoadingSkeleton,
} from "../components/States.tsx";
import { IconCheck, IconRefresh } from "../components/Icons.tsx";

export default function NotificationsView() {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const capabilities = capabilitiesSignal.value;

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [markingId, setMarkingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<
    {
      tone: "success" | "danger";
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
    setItems([]);

    notificationsApi
      .list(unreadOnly, controller.signal)
      .then((list) => {
        setItems(list);
        if (unreadOnly) {
          unreadNotificationsCountSignal.value = list.length;
        } else {
          unreadNotificationsCountSignal.value = list.filter((n) =>
            !n.is_read
          ).length;
        }
      })
      .catch((err) => {
        if (isApiError(err) && err.isAbort) return;
        const display = getDisplayErrorMessage(err);
        setError({ message: display.message, requestId: display.requestId });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [effectiveStoreId, switchVersion, unreadOnly, reloadTick]);

  const handleMarkRead = async (notification: Notification) => {
    if (notification.is_read || markingId !== null) return;
    setMarkingId(notification.id);
    setFeedback(null);
    try {
      await notificationsApi.markRead(notification.id);
      setItems((prev) =>
        unreadOnly
          ? prev.filter((item) => item.id !== notification.id)
          : prev.map((item) =>
            item.id === notification.id ? { ...item, is_read: true } : item
          )
      );
      unreadNotificationsCountSignal.value = Math.max(
        0,
        unreadNotificationsCountSignal.value - 1,
      );
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      setFeedback({
        tone: "danger",
        message: display.message,
        requestId: display.requestId,
      });
    } finally {
      setMarkingId(null);
    }
  };

  return (
    <div class="space-y-6">
      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          requestId={feedback.requestId}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div class="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filtrar notificaciones"
          class="inline-flex items-center gap-1 p-1 bg-surface border border-border rounded-control"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!unreadOnly}
            onClick={() => setUnreadOnly(false)}
            class={`min-h-10 px-3.5 py-1.5 rounded-control text-sm font-medium cursor-pointer transition-colors ${
              !unreadOnly
                ? "bg-ink text-white"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Todas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={unreadOnly}
            onClick={() => setUnreadOnly(true)}
            class={`min-h-10 px-3.5 py-1.5 rounded-control text-sm font-medium cursor-pointer transition-colors ${
              unreadOnly ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
            }`}
          >
            Solo sin leer
          </button>
        </div>

        <Button variant="secondary" size="sm" onClick={reload}>
          <span class="inline-flex items-center gap-1.5">
            <IconRefresh class="size-4" />
            <span>Actualizar</span>
          </span>
        </Button>
      </div>

      {loading
        ? <LoadingSkeleton rows={5} label="Cargando notificaciones..." />
        : error
        ? (
          <ErrorState
            message={error.message}
            requestId={error.requestId}
            onRetry={reload}
          />
        )
        : items.length === 0
        ? (
          <EmptyState
            title={unreadOnly
              ? "Estás al día"
              : "No hay notificaciones registradas"}
            description={unreadOnly
              ? "Todas las alertas de ventas y stock bajo ya fueron marcadas como leídas."
              : "Cuando se confirme un pago por Telegram o baje el stock de una variante, verás el aviso aquí."}
            actionLabel={unreadOnly ? "Ver todas" : undefined}
            onAction={unreadOnly ? () => setUnreadOnly(false) : undefined}
          />
        )
        : (
          <ul class="bg-surface border border-border rounded-panel divide-y divide-border overflow-hidden">
            {items.map((item) => (
              <li
                key={item.id}
                class={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  item.is_read ? "bg-surface" : "bg-accent-soft/45"
                }`}
              >
                <div class="space-y-1.5 min-w-0">
                  <div class="flex flex-wrap items-center gap-2.5 text-xs">
                    <NotificationTypeLabel type={item.type} />
                    <span aria-hidden="true" class="text-ink-subtle">·</span>
                    <span class="font-mono text-ink-subtle">
                      {formatDateTime(item.created_at)}
                    </span>
                    <span aria-hidden="true" class="text-ink-subtle">·</span>
                    <span class="font-medium text-ink-muted">
                      {item.is_read ? "Leída" : "Sin leer"}
                    </span>
                  </div>
                  <p class="text-sm text-ink leading-relaxed">{item.message}</p>
                  {item.order_id !== null && (
                    <a
                      href={buildHref(`/orders/${item.order_id}`)}
                      class="inline-block text-xs font-semibold text-accent hover:underline underline-offset-2"
                    >
                      Abrir pedido #{item.order_id}
                    </a>
                  )}
                </div>

                {!item.is_read && (
                  <div class="shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={markingId === item.id}
                      loadingText="Marcando..."
                      onClick={() => handleMarkRead(item)}
                    >
                      <span class="inline-flex items-center gap-1.5">
                        <IconCheck class="size-4" />
                        <span>Marcar leída</span>
                      </span>
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
