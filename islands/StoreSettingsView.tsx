import { useCallback, useEffect, useState } from "preact/hooks";
import { storesApi } from "../lib/api/endpoints.ts";
import type { StoreResponse } from "../lib/api/types.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import {
  capabilitiesSignal,
  effectiveStoreIdSignal,
  setActiveStoreProfile,
  storeSwitchVersionSignal,
} from "../lib/auth/session.ts";
import {
  buildStorePatchPayload,
  type StoreFormDraft,
  storeToDraft,
} from "../lib/forms.ts";
import { formatDateTime, isSafeHttpUrl } from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import { TextAreaField, TextField } from "../components/Input.tsx";
import {
  ErrorState,
  FeedbackBanner,
  LoadingSkeleton,
  PermissionNotice,
} from "../components/States.tsx";
import { IconQr, IconRefresh } from "../components/Icons.tsx";

export default function StoreSettingsView() {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const capabilities = capabilitiesSignal.value;
  const canManage = Boolean(capabilities?.canManageStore);
  const canViewTokenPreview = Boolean(capabilities?.canViewBotTokenPreview);

  const [store, setStore] = useState<StoreResponse | null>(null);
  const [draft, setDraft] = useState<StoreFormDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<
    {
      tone: "success" | "danger" | "neutral";
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [qrPreviewFailed, setQrPreviewFailed] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    if (!effectiveStoreId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setStore(null);
    setDraft(null);
    setQrPreviewFailed(false);

    storesApi
      .getById(effectiveStoreId, controller.signal)
      .then((data) => {
        setStore(data);
        setDraft(storeToDraft(data));
        setActiveStoreProfile(data);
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
  }, [effectiveStoreId, switchVersion, reloadTick]);

  const handleSave = async (e: Event) => {
    e.preventDefault();
    if (!store || !draft || !canManage || saving) return;
    setFeedback(null);

    const { payload, error: validationError } = buildStorePatchPayload(
      store,
      draft,
    );
    if (validationError) {
      setFeedback({
        tone: "danger",
        message: validationError,
        requestId: null,
      });
      return;
    }

    if (Object.keys(payload).length === 0) {
      setFeedback({
        tone: "neutral",
        message: "No se detectaron cambios pendientes para guardar.",
        requestId: null,
      });
      return;
    }

    setSaving(true);
    try {
      const updated = await storesApi.update(store.id, payload);
      setStore(updated);
      setDraft(storeToDraft(updated));
      setActiveStoreProfile(updated);
      setQrPreviewFailed(false);
      setFeedback({
        tone: "success",
        message: "Configuración de la tienda y del bot guardada correctamente.",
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
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <LoadingSkeleton rows={6} label="Cargando configuración de tienda..." />
    );
  }

  if (error || !store || !draft) {
    return (
      <ErrorState
        message={error?.message ?? "No se pudo cargar la configuración."}
        requestId={error?.requestId}
        onRetry={reload}
      />
    );
  }

  const safeQrPreview = !draft.clear_qr_image_url &&
      isSafeHttpUrl(draft.qr_image_url)
    ? draft.qr_image_url
    : null;

  return (
    <div class="space-y-6">
      {!canManage && (
        <PermissionNotice message="Tu rol de agente de ventas tiene vista de solo lectura sobre la tienda y no recibe vista previa del token del bot de Telegram." />
      )}

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          requestId={feedback.requestId}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-subtle font-mono">
        <span>
          Tienda #{store.id} · slug: {store.slug} · Actualizada:{" "}
          {formatDateTime(store.updated_at)}
        </span>
        <Button variant="secondary" size="sm" onClick={reload}>
          <span class="inline-flex items-center gap-1.5">
            <IconRefresh class="size-4" />
            <span>Recargar</span>
          </span>
        </Button>
      </div>

      <form onSubmit={handleSave} class="space-y-6">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* General + AI Prompt */}
          <section class="lg:col-span-7 bg-surface border border-border rounded-panel p-5 sm:p-6 space-y-5">
            <div class="border-b border-border pb-3 space-y-1">
              <h2 class="text-base font-semibold text-ink">
                Identidad comercial y comportamiento de la IA
              </h2>
              <p class="text-xs text-ink-muted">
                Solo se envían a la API los campos que modifiques. Dejar un
                campo sin cambios conserva su valor actual.
              </p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div class="sm:col-span-2">
                <TextField
                  id="store-name"
                  label="Nombre comercial"
                  required
                  value={draft.name}
                  disabled={!canManage || saving}
                  onInput={(v) => setDraft((d) => (d ? { ...d, name: v } : d))}
                />
              </div>
              <TextField
                id="store-currency"
                label="Moneda (ISO 3)"
                mono
                maxLength={3}
                placeholder="BOB"
                value={draft.currency}
                disabled={!canManage || saving}
                onInput={(v) =>
                  setDraft((
                    d,
                  ) => (d ? { ...d, currency: v.toUpperCase() } : d))}
                helperText="Exactamente 3 letras (ej. BOB, USD)"
              />
            </div>

            <TextAreaField
              id="store-system-prompt"
              label="Instrucciones del asistente de ventas (system_prompt)"
              rows={6}
              placeholder="Ej. Eres el vendedor oficial de nuestra tienda. Saluda con amabilidad, recomienda tallas según el catálogo disponible y confirma siempre la zona de entrega antes de cerrar el pedido."
              value={draft.system_prompt}
              disabled={!canManage || saving}
              onInput={(v) =>
                setDraft((d) => (d ? { ...d, system_prompt: v } : d))}
              helperText="Guía el tono, políticas de venta y estilo de respuesta del asistente en Telegram."
            />

            <label class="flex items-center gap-3 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.is_active}
                disabled={!canManage || saving}
                onChange={(e) => {
                  const checked = (e.currentTarget as HTMLInputElement).checked;
                  setDraft((d) => (d ? { ...d, is_active: checked } : d));
                }}
                class="size-5 rounded accent-accent cursor-pointer disabled:cursor-not-allowed"
              />
              <span class="text-sm text-ink font-medium">
                Tienda activa (habilitada para atender pedidos y bot)
              </span>
            </label>
          </section>

          {/* Telegram Bot & QR */}
          <section class="lg:col-span-5 bg-surface border border-border rounded-panel p-5 sm:p-6 space-y-5">
            <div class="border-b border-border pb-3 space-y-1">
              <h2 class="text-base font-semibold text-ink">
                Bot de Telegram y cobro por QR
              </h2>
              <p class="text-xs text-ink-muted">
                El token del bot nunca se muestra en texto plano una vez
                guardado.
              </p>
            </div>

            <div class="bg-canvas border border-border rounded-control p-3.5 text-xs space-y-1">
              <p class="font-medium text-ink">
                Estado del bot:{" "}
                <span
                  class={store.has_bot_token ? "text-success" : "text-warning"}
                >
                  {store.has_bot_token ? "Token configurado" : "Sin token"}
                </span>
              </p>
              {canViewTokenPreview && store.bot_token_preview && (
                <p class="font-mono text-ink-muted">
                  Vista enmascarada: {store.bot_token_preview}
                </p>
              )}
            </div>

            {canManage && (
              <div class="space-y-3">
                <TextField
                  id="store-bot-token"
                  type="password"
                  label="Nuevo token del bot de Telegram (opcional)"
                  placeholder="Dejar vacío para conservar el actual"
                  value={draft.bot_token}
                  disabled={saving || draft.clear_bot_token}
                  onInput={(v) =>
                    setDraft((d) => (d ? { ...d, bot_token: v } : d))}
                />

                {store.has_bot_token && (
                  <label class="flex items-center gap-2.5 text-xs text-danger cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.clear_bot_token}
                      disabled={saving}
                      onChange={(e) => {
                        const checked = (e.currentTarget as HTMLInputElement)
                          .checked;
                        setDraft((d) =>
                          d
                            ? {
                              ...d,
                              clear_bot_token: checked,
                              bot_token: checked ? "" : d.bot_token,
                            }
                            : d
                        );
                      }}
                      class="size-4 accent-danger"
                    />
                    <span class="font-medium">
                      Eliminar token del bot al guardar
                    </span>
                  </label>
                )}
              </div>
            )}

            <div class="pt-2 border-t border-border space-y-3">
              <TextField
                id="store-owner-tg-id"
                label="Telegram ID del propietario (alertas de venta)"
                type="number"
                mono
                placeholder="Ej. 999111222"
                value={draft.owner_telegram_id}
                disabled={!canManage || saving || draft.clear_owner_telegram_id}
                onInput={(v) =>
                  setDraft((d) => (d ? { ...d, owner_telegram_id: v } : d))}
                helperText="Recibe notificación automática por Telegram cuando se confirma un pago."
              />

              {canManage && store.owner_telegram_id !== null && (
                <label class="flex items-center gap-2.5 text-xs text-ink-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.clear_owner_telegram_id}
                    disabled={saving}
                    onChange={(e) => {
                      const checked = (e.currentTarget as HTMLInputElement)
                        .checked;
                      setDraft((d) =>
                        d ? { ...d, clear_owner_telegram_id: checked } : d
                      );
                    }}
                    class="size-4 accent-accent"
                  />
                  <span>Quitar ID de alertas al guardar</span>
                </label>
              )}
            </div>

            <div class="pt-2 border-t border-border space-y-3">
              <TextField
                id="store-qr-url"
                label="URL de imagen QR de cobro"
                type="url"
                placeholder="https://cdn.tutienda.bo/qr.png"
                value={draft.qr_image_url}
                disabled={!canManage || saving || draft.clear_qr_image_url}
                onInput={(v) => {
                  setQrPreviewFailed(false);
                  setDraft((d) => (d ? { ...d, qr_image_url: v } : d));
                }}
              />

              {canManage && store.qr_image_url !== null && (
                <label class="flex items-center gap-2.5 text-xs text-ink-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.clear_qr_image_url}
                    disabled={saving}
                    onChange={(e) => {
                      const checked = (e.currentTarget as HTMLInputElement)
                        .checked;
                      setDraft((d) =>
                        d ? { ...d, clear_qr_image_url: checked } : d
                      );
                    }}
                    class="size-4 accent-accent"
                  />
                  <span>Limpiar imagen QR al guardar</span>
                </label>
              )}

              {safeQrPreview && (
                <div class="space-y-1.5 pt-1">
                  <p class="text-xs font-medium text-ink-muted inline-flex items-center gap-1.5">
                    <IconQr class="size-4" />
                    <span>Vista previa del QR</span>
                  </p>
                  {!qrPreviewFailed
                    ? (
                      <img
                        src={safeQrPreview}
                        alt={`Código QR de ${store.name}`}
                        width="160"
                        height="160"
                        referrerPolicy="no-referrer"
                        onError={() => setQrPreviewFailed(true)}
                        class="size-40 rounded-control border border-border bg-surface object-contain p-2"
                      />
                    )
                    : (
                      <p class="text-xs text-ink-subtle">
                        No se pudo cargar la vista previa de esta URL.
                      </p>
                    )}
                </div>
              )}
            </div>
          </section>
        </div>

        {canManage && (
          <div class="flex items-center justify-end gap-3">
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setDraft(storeToDraft(store));
                setFeedback(null);
              }}
            >
              Descartar cambios
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              loadingText="Guardando configuración..."
            >
              Guardar configuración
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
