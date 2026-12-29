import { useCallback, useEffect, useState } from "preact/hooks";
import { customersApi } from "../lib/api/endpoints.ts";
import type { Customer } from "../lib/api/types.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import {
  activeCurrencySignal,
  effectiveStoreIdSignal,
  storeSwitchVersionSignal,
} from "../lib/auth/session.ts";
import {
  buildCustomerPatchPayload,
  type CustomerFormDraft,
  customerToDraft,
} from "../lib/forms.ts";
import { formatDateTime, formatMoney } from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import { TextField } from "../components/Input.tsx";
import { Modal } from "../components/Modal.tsx";
import { CustomerStatusLabel } from "../components/StatusLabel.tsx";
import {
  EmptyState,
  ErrorState,
  FeedbackBanner,
  LoadingSkeleton,
} from "../components/States.tsx";
import { IconPlus, IconRefresh } from "../components/Icons.tsx";

export default function CustomersView() {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const currency = activeCurrencySignal.value;

  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "lead">(
    "all",
  );
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [feedback, setFeedback] = useState<
    {
      tone: "success" | "danger" | "neutral";
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create/Sync Telegram customer modal (POST /v1/customers)
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncTelegramId, setSyncTelegramId] = useState("");
  const [syncName, setSyncName] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Detail & Partial Edit modal (GET + PATCH /v1/customers/:id)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [draft, setDraft] = useState<CustomerFormDraft>({
    full_name: "",
    phone: "",
    email: "",
    address: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    if (!effectiveStoreId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setCustomers([]);

    customersApi
      .list(statusFilter, controller.signal)
      .then(setCustomers)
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

  const handleSyncCustomer = async (e: Event) => {
    e.preventDefault();
    if (syncing) return;
    setSyncError(null);

    const tgId = Number(syncTelegramId.trim());
    if (!Number.isInteger(tgId) || tgId === 0) {
      setSyncError(
        "El ID de Telegram debe ser un número entero distinto de 0.",
      );
      return;
    }
    const trimmedName = syncName.trim();
    if (!trimmedName) {
      setSyncError("El nombre del cliente es obligatorio.");
      return;
    }

    setSyncing(true);
    try {
      const saved = await customersApi.createOrSync({
        telegram_id: tgId,
        name: trimmedName,
      });
      setSyncOpen(false);
      setSyncTelegramId("");
      setSyncName("");
      setFeedback({
        tone: "success",
        message: `Cliente "${
          saved.full_name ?? trimmedName
        }" sincronizado correctamente (ID #${saved.id}).`,
        requestId: null,
      });
      reload();
    } catch (err) {
      setSyncError(getDisplayErrorMessage(err).message);
    } finally {
      setSyncing(false);
    }
  };

  const openEditModal = async (customerId: number) => {
    setEditError(null);
    setLoadingDetail(true);
    setEditingCustomer(null);
    try {
      const fresh = await customersApi.getById(customerId);
      setEditingCustomer(fresh);
      setDraft(customerToDraft(fresh));
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      setFeedback({
        tone: "danger",
        message: display.message,
        requestId: display.requestId,
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveCustomerEdit = async (e: Event) => {
    e.preventDefault();
    if (!editingCustomer || savingEdit) return;
    setEditError(null);

    const { payload, error: validationErr } = buildCustomerPatchPayload(
      editingCustomer,
      draft,
    );
    if (validationErr) {
      setEditError(validationErr);
      return;
    }
    if (Object.keys(payload).length === 0) {
      setEditingCustomer(null);
      setFeedback({
        tone: "neutral",
        message: "No hubo cambios pendientes para guardar.",
        requestId: null,
      });
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await customersApi.update(editingCustomer.id, payload);
      setEditingCustomer(null);
      setFeedback({
        tone: "success",
        message: `Datos de "${
          updated.full_name || `Cliente #${updated.id}`
        }" actualizados.`,
        requestId: null,
      });
      reload();
    } catch (err) {
      setEditError(getDisplayErrorMessage(err).message);
    } finally {
      setSavingEdit(false);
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

      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filtrar clientes"
          class="inline-flex items-center gap-1 p-1 bg-surface border border-border rounded-control self-start"
        >
          {(
            [
              ["all", "Todos"],
              ["active", "Clientes activos"],
              ["lead", "Prospectos"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={statusFilter === value}
              onClick={() => setStatusFilter(value)}
              class={`min-h-10 px-3.5 py-1.5 rounded-control text-sm font-medium whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === value
                  ? "bg-ink text-white"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div class="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={reload}>
            <span class="inline-flex items-center gap-1.5">
              <IconRefresh class="size-4" />
              <span>Actualizar</span>
            </span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setSyncError(null);
              setSyncOpen(true);
            }}
          >
            <span class="inline-flex items-center gap-1.5">
              <IconPlus class="size-4" />
              <span>Registrar cliente</span>
            </span>
          </Button>
        </div>
      </div>

      {loading
        ? (
          <LoadingSkeleton
            rows={6}
            label="Cargando directorio de clientes..."
          />
        )
        : error
        ? (
          <ErrorState
            message={error.message}
            requestId={error.requestId}
            onRetry={reload}
          />
        )
        : customers.length === 0
        ? (
          <EmptyState
            title="No hay clientes en esta vista"
            description="Cuando alguien converse con tu bot de Telegram o registres un cliente manualmente, aparecerá ordenado por valor acumulado (LTV)."
            actionLabel="Registrar primer cliente"
            onAction={() => setSyncOpen(true)}
          />
        )
        : (
          <div class="bg-surface border border-border rounded-panel overflow-hidden">
            <div class="hidden md:block overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-border bg-canvas text-xs font-medium text-ink-muted">
                    <th class="py-3 px-5">Cliente</th>
                    <th class="py-3 px-4">Telegram</th>
                    <th class="py-3 px-4">Contacto</th>
                    <th class="py-3 px-4">Estado</th>
                    <th class="py-3 px-4 text-right">LTV acumulado</th>
                    <th class="py-3 px-5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border text-sm">
                  {customers.map((customer) => (
                    <tr
                      key={customer.id}
                      class="hover:bg-canvas/70 transition-colors"
                    >
                      <td class="py-3.5 px-5">
                        <p class="font-medium text-ink">
                          {customer.full_name ||
                            customer.telegram_identity?.first_name ||
                            `Cliente #${customer.id}`}
                        </p>
                        <p class="text-xs text-ink-subtle font-mono">
                          ID #{customer.id} ·{" "}
                          {formatDateTime(customer.created_at)}
                        </p>
                      </td>
                      <td class="py-3.5 px-4 text-xs font-mono text-ink-muted">
                        {customer.telegram_identity?.username
                          ? `@${customer.telegram_identity.username}`
                          : customer.telegram_id !== null
                          ? `TG ${customer.telegram_id}`
                          : "Sin vínculo"}
                      </td>
                      <td class="py-3.5 px-4 text-xs text-ink-muted space-y-0.5">
                        <p>{customer.phone ?? "Sin teléfono"}</p>
                        <p class="truncate max-w-[200px]">
                          {customer.email ?? "Sin correo"}
                        </p>
                      </td>
                      <td class="py-3.5 px-4 whitespace-nowrap">
                        <CustomerStatusLabel status={customer.status} />
                      </td>
                      <td class="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-ink whitespace-nowrap">
                        {formatMoney(customer.ltv, currency)}
                      </td>
                      <td class="py-3.5 px-5 text-right whitespace-nowrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(customer.id)}
                        >
                          Ver / editar
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul class="md:hidden divide-y divide-border">
              {customers.map((customer) => (
                <li key={customer.id} class="p-4 space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <p class="font-medium text-ink truncate">
                      {customer.full_name ||
                        customer.telegram_identity?.first_name ||
                        `Cliente #${customer.id}`}
                    </p>
                    <CustomerStatusLabel status={customer.status} />
                  </div>
                  <div class="flex items-center justify-between gap-2 text-xs text-ink-muted">
                    <span class="font-mono">
                      {customer.telegram_identity?.username
                        ? `@${customer.telegram_identity.username}`
                        : customer.telegram_id !== null
                        ? `TG ${customer.telegram_id}`
                        : "Sin Telegram"}
                    </span>
                    <span class="font-mono font-semibold text-sm text-ink tabular-nums">
                      LTV: {formatMoney(customer.ltv, currency)}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    class="w-full"
                    onClick={() =>
                      openEditModal(customer.id)}
                  >
                    Ver y editar contacto
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

      {/* Create / Sync Telegram Customer Modal */}
      <Modal
        open={syncOpen}
        onClose={() => !syncing && setSyncOpen(false)}
        title="Registrar o sincronizar cliente"
        description="Si el ID de Telegram ya existe en esta tienda, se sincroniza sin sobrescribir un nombre personalizado previo."
      >
        <form onSubmit={handleSyncCustomer} class="space-y-4">
          {syncError && (
            <FeedbackBanner
              tone="danger"
              message={syncError}
              onDismiss={() => setSyncError(null)}
            />
          )}

          <TextField
            id="sync-telegram-id"
            label="ID de Telegram"
            type="number"
            mono
            required
            placeholder="Ej. 123456789"
            value={syncTelegramId}
            disabled={syncing}
            onInput={setSyncTelegramId}
          />

          <TextField
            id="sync-customer-name"
            label="Nombre del cliente"
            required
            placeholder="Ej. María Mamani"
            value={syncName}
            disabled={syncing}
            onInput={setSyncName}
          />

          <div class="flex items-center justify-end gap-3 pt-2 border-t border-border">
            <Button
              variant="secondary"
              disabled={syncing}
              onClick={() => setSyncOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={syncing}
              loadingText="Sincronizando..."
            >
              Guardar cliente
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Customer Modal */}
      <Modal
        open={loadingDetail || editingCustomer !== null}
        onClose={() => !savingEdit && setEditingCustomer(null)}
        title={editingCustomer
          ? editingCustomer.full_name || `Cliente #${editingCustomer.id}`
          : "Cargando ficha..."}
        description="Solo se enviarán a la API los campos que realmente modifiques."
      >
        {loadingDetail || !editingCustomer
          ? <LoadingSkeleton rows={3} label="Cargando ficha del cliente..." />
          : (
            <form onSubmit={handleSaveCustomerEdit} class="space-y-4">
              {editError && (
                <FeedbackBanner
                  tone="danger"
                  message={editError}
                  onDismiss={() => setEditError(null)}
                />
              )}

              <dl class="grid grid-cols-2 gap-3 bg-canvas border border-border rounded-control p-3.5 text-xs">
                <div>
                  <dt class="text-ink-muted">Estado comercial</dt>
                  <dd class="mt-1">
                    <CustomerStatusLabel status={editingCustomer.status} />
                  </dd>
                </div>
                <div>
                  <dt class="text-ink-muted">LTV acumulado</dt>
                  <dd class="mt-1 font-mono font-semibold text-sm text-ink tabular-nums">
                    {formatMoney(editingCustomer.ltv, currency)}
                  </dd>
                </div>
                {editingCustomer.telegram_identity && (
                  <div class="col-span-2 pt-2 border-t border-border">
                    <dt class="text-ink-muted">Identidad Telegram</dt>
                    <dd class="mt-0.5 font-mono text-ink">
                      ID {editingCustomer.telegram_identity.telegram_id}
                      {editingCustomer.telegram_identity.username
                        ? ` · @${editingCustomer.telegram_identity.username}`
                        : ""}
                      {editingCustomer.telegram_identity.first_name
                        ? ` · ${editingCustomer.telegram_identity.first_name}`
                        : ""}
                      {editingCustomer.telegram_identity.language_code
                        ? ` (${editingCustomer.telegram_identity.language_code})`
                        : ""}
                    </dd>
                  </div>
                )}
              </dl>

              <TextField
                id="edit-cust-name"
                label="Nombre completo"
                value={draft.full_name}
                disabled={savingEdit}
                onInput={(v) => setDraft((d) => ({ ...d, full_name: v }))}
              />

              <TextField
                id="edit-cust-phone"
                label="Teléfono"
                type="tel"
                mono
                value={draft.phone}
                disabled={savingEdit}
                onInput={(v) => setDraft((d) => ({ ...d, phone: v }))}
              />

              <TextField
                id="edit-cust-email"
                label="Correo electrónico"
                type="email"
                value={draft.email}
                disabled={savingEdit}
                onInput={(v) => setDraft((d) => ({ ...d, email: v }))}
                helperText="Déjalo sin cambios si no deseas actualizar el correo."
              />

              <TextField
                id="edit-cust-address"
                label="Dirección habitual de entrega"
                value={draft.address}
                disabled={savingEdit}
                onInput={(v) => setDraft((d) => ({ ...d, address: v }))}
              />

              <div class="flex items-center justify-end gap-3 pt-2 border-t border-border">
                <Button
                  variant="secondary"
                  disabled={savingEdit}
                  onClick={() => setEditingCustomer(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={savingEdit}
                  loadingText="Guardando..."
                >
                  Guardar cambios
                </Button>
              </div>
            </form>
          )}
      </Modal>
    </div>
  );
}
