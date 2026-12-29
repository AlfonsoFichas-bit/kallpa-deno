import { useCallback, useEffect, useState } from "preact/hooks";
import { shippingApi } from "../lib/api/endpoints.ts";
import { type DeliveryZone, PICKUP_ZONE_ID } from "../lib/api/types.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import {
  activeCurrencySignal,
  capabilitiesSignal,
  effectiveStoreIdSignal,
  storeSwitchVersionSignal,
} from "../lib/auth/session.ts";
import { formatMoney, normalizeNonNegativeDecimalInput } from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import { TextField } from "../components/Input.tsx";
import { Modal } from "../components/Modal.tsx";
import {
  EmptyState,
  ErrorState,
  FeedbackBanner,
  LoadingSkeleton,
  PermissionNotice,
} from "../components/States.tsx";
import { IconPlus, IconRefresh, IconTrash } from "../components/Icons.tsx";

export default function ShippingView() {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const currency = activeCurrencySignal.value;
  const capabilities = capabilitiesSignal.value;
  const canManage = Boolean(capabilities?.canManageShipping);

  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [feedback, setFeedback] = useState<
    {
      tone: "success" | "danger";
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [zoneName, setZoneName] = useState("");
  const [zonePrice, setZonePrice] = useState("");
  const [zoneEta, setZoneEta] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<DeliveryZone | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    if (!effectiveStoreId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setZones([]);

    shippingApi
      .listZones(controller.signal)
      .then(setZones)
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

  const handleCreateZone = async (e: Event) => {
    e.preventDefault();
    if (!canManage || creating) return;
    setCreateError(null);

    const trimmedName = zoneName.trim();
    if (!trimmedName) {
      setCreateError("Ingresa el nombre de la zona de envío.");
      return;
    }

    const normalizedPrice = normalizeNonNegativeDecimalInput(
      zonePrice.trim() || "0",
    );
    if (!normalizedPrice) {
      setCreateError(
        "La tarifa debe ser un monto >= 0 usando punto decimal (ej. 15.00).",
      );
      return;
    }

    setCreating(true);
    try {
      const created = await shippingApi.createZone({
        name: trimmedName,
        price: normalizedPrice,
        estimated_time: zoneEta.trim() || undefined,
      });
      setCreateOpen(false);
      setZoneName("");
      setZonePrice("");
      setZoneEta("");
      setFeedback({
        tone: "success",
        message:
          `Zona "${created.name}" creada y habilitada para el asistente.`,
        requestId: null,
      });
      reload();
    } catch (err) {
      setCreateError(getDisplayErrorMessage(err).message);
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.id === PICKUP_ZONE_ID || !canManage) {
      return;
    }
    setDeleting(true);
    setFeedback(null);
    try {
      await shippingApi.deleteZone(deleteTarget.id);
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      setFeedback({
        tone: "success",
        message: `Zona "${removedName}" eliminada correctamente.`,
        requestId: null,
      });
      reload();
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      setDeleteTarget(null);
      setFeedback({
        tone: "danger",
        message: display.message,
        requestId: display.requestId,
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div class="space-y-6">
      {!canManage && (
        <PermissionNotice message="Como agente de ventas puedes asignar zonas existentes a los pedidos, pero solo un propietario o superadministrador puede crear o eliminar zonas de envío." />
      )}

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          requestId={feedback.requestId}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-ink-muted">
          La modalidad{" "}
          <span class="font-medium text-ink">Recojo en tienda</span>{" "}
          siempre está disponible y no se edita ni elimina.
        </p>
        <div class="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={reload}>
            <span class="inline-flex items-center gap-1.5">
              <IconRefresh class="size-4" />
              <span>Actualizar</span>
            </span>
          </Button>
          {canManage && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              <span class="inline-flex items-center gap-1.5">
                <IconPlus class="size-4" />
                <span>Nueva zona</span>
              </span>
            </Button>
          )}
        </div>
      </div>

      {loading
        ? <LoadingSkeleton rows={4} label="Cargando zonas de envío..." />
        : error
        ? (
          <ErrorState
            message={error.message}
            requestId={error.requestId}
            onRetry={reload}
          />
        )
        : zones.length === 0
        ? (
          <EmptyState
            title="Sin zonas de envío"
            description="Crea tus zonas de cobertura y tarifas para que el asistente de Telegram calcule el envío automáticamente."
            actionLabel={canManage ? "Crear primera zona" : undefined}
            onAction={canManage ? () => setCreateOpen(true) : undefined}
          />
        )
        : (
          <div class="bg-surface border border-border rounded-panel overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-border bg-canvas text-xs font-medium text-ink-muted">
                    <th class="py-3 px-5">Zona / Modalidad</th>
                    <th class="py-3 px-4">Tiempo estimado</th>
                    <th class="py-3 px-4 text-right">Tarifa</th>
                    {canManage && (
                      <th class="py-3 px-5 text-right">
                        Acciones
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody class="divide-y divide-border text-sm">
                  {zones.map((zone) => {
                    const isVirtualPickup = zone.id === PICKUP_ZONE_ID;
                    return (
                      <tr key={zone.id}>
                        <td class="py-3.5 px-5">
                          <p class="font-medium text-ink">{zone.name}</p>
                          <p class="text-xs text-ink-subtle font-mono">
                            {isVirtualPickup
                              ? "Modalidad fija del sistema (ID -1)"
                              : `Zona #${zone.id}`}
                          </p>
                        </td>
                        <td class="py-3.5 px-4 text-ink-muted">
                          {zone.estimated_time ?? "Sin especificar"}
                        </td>
                        <td class="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-ink whitespace-nowrap">
                          {formatMoney(zone.price, currency)}
                        </td>
                        {canManage && (
                          <td class="py-3.5 px-5 text-right whitespace-nowrap">
                            {isVirtualPickup
                              ? (
                                <span class="text-xs text-ink-subtle">
                                  Solo lectura
                                </span>
                              )
                              : (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDeleteTarget(zone)}
                                  ariaLabel={`Eliminar zona ${zone.name}`}
                                >
                                  <span class="inline-flex items-center gap-1.5 text-danger">
                                    <IconTrash class="size-4" />
                                    <span>Eliminar</span>
                                  </span>
                                </Button>
                              )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

      {/* Create Zone Modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Nueva zona de envío"
        description="El asistente de Telegram podrá ofrecer y asignar esta tarifa a pedidos nuevos."
      >
        <form onSubmit={handleCreateZone} class="space-y-4">
          {createError && (
            <FeedbackBanner
              tone="danger"
              message={createError}
              onDismiss={() => setCreateError(null)}
            />
          )}

          <TextField
            id="zone-name"
            label="Nombre de la zona"
            required
            placeholder="Ej. Zona Sur / Sopocachi"
            value={zoneName}
            disabled={creating}
            onInput={setZoneName}
          />

          <TextField
            id="zone-price"
            label={`Tarifa de envío (${currency})`}
            inputMode="decimal"
            mono
            required
            placeholder="15.00"
            value={zonePrice}
            disabled={creating}
            onInput={setZonePrice}
            helperText="Usa punto decimal o 0 para envío gratuito."
          />

          <TextField
            id="zone-eta"
            label="Tiempo estimado (opcional)"
            placeholder="Ej. 30-45 min"
            value={zoneEta}
            disabled={creating}
            onInput={setZoneEta}
          />

          <div class="flex items-center justify-end gap-3 pt-2 border-t border-border">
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
              loadingText="Guardando..."
            >
              Crear zona
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Eliminar zona de envío"
        description="Esta acción quitará la zona de las opciones activas de la tienda."
      >
        <div class="space-y-5">
          <p class="text-sm text-ink leading-relaxed">
            ¿Confirmas eliminar la zona{" "}
            <span class="font-semibold">{deleteTarget?.name}</span> (
            <span class="font-mono tabular-nums">
              {deleteTarget ? formatMoney(deleteTarget.price, currency) : ""}
            </span>
            )?
          </p>
          <div class="flex items-center justify-end gap-3 pt-2 border-t border-border">
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              loadingText="Eliminando..."
              onClick={handleConfirmDelete}
            >
              Eliminar zona
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
