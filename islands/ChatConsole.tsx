import { useEffect, useRef, useState } from "preact/hooks";
import { chatApi, customersApi } from "../lib/api/endpoints.ts";
import type { Customer, MessageResponse } from "../lib/api/types.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import {
  capabilitiesSignal,
  effectiveStoreIdSignal,
  selectedStoreIdSignal,
  storeSwitchVersionSignal,
} from "../lib/auth/session.ts";
import { isSafeHttpUrl } from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import { SelectField, TextField } from "../components/Input.tsx";
import { ChatIntentLabel } from "../components/StatusLabel.tsx";
import { FeedbackBanner } from "../components/States.tsx";
import { IconAlert, IconQr, IconSend } from "../components/Icons.tsx";

interface ChatTurn {
  id: string;
  sender: "customer" | "assistant";
  text: string;
  timestamp: string;
  response?: MessageResponse;
}

const QUICK_PROMPTS = [
  "Hola, ¿qué productos tienen disponibles hoy?",
  "Quiero hacer un pedido y saber el costo de envío",
  "Envíame el código QR para pagar mi pedido",
];

function nowTimeLabel(): string {
  return new Intl.DateTimeFormat("es-BO", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

export default function ChatConsole() {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const capabilities = capabilitiesSignal.value;

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [chatId, setChatId] = useState("sim-telegram-1");
  const [telegramUserId, setTelegramUserId] = useState("10001");
  const [userName, setUserName] = useState("Cliente Prueba");
  const [messageInput, setMessageInput] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [failedQrIds, setFailedQrIds] = useState<Record<string, boolean>>({});

  const endRef = useRef<HTMLDivElement>(null);

  const buildHref = (path: string) =>
    capabilities?.isSuperAdmin && selectedStoreIdSignal.value
      ? `${path}?store=${selectedStoreIdSignal.value}`
      : path;

  // Reset conversation and reload customers on store switch
  useEffect(() => {
    if (!effectiveStoreId) return;
    const controller = new AbortController();
    setTurns([]);
    setError(null);
    setSelectedCustomerId("");

    customersApi
      .list("all", controller.signal)
      .then((list) => {
        setCustomers(list);
      })
      .catch(() => {
        // Non-blocking: operator can still enter Telegram ID manually
      });

    return () => controller.abort();
  }, [effectiveStoreId, switchVersion]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns]);

  const handleSelectCustomer = (value: string) => {
    setSelectedCustomerId(value);
    if (!value) return;
    const found = customers.find((c) => String(c.id) === value);
    if (!found) return;
    const tgId = found.telegram_id ?? found.id;
    setTelegramUserId(String(tgId));
    setChatId(`tg-${tgId}`);
    setUserName(
      found.full_name ||
        found.telegram_identity?.first_name ||
        found.telegram_identity?.username ||
        `Cliente ${found.id}`,
    );
  };

  const sendMessage = async (textOverride?: string) => {
    const trimmedMessage = (textOverride ?? messageInput).trim();
    if (!trimmedMessage || !effectiveStoreId) return;

    const trimmedChatId = chatId.trim();
    const parsedTgId = Number(telegramUserId.trim());
    const trimmedUser = userName.trim();

    if (!trimmedChatId) {
      setError({
        message: "Ingresa un Chat ID para identificar la conversación.",
        requestId: null,
      });
      return;
    }
    if (!Number.isInteger(parsedTgId) || parsedTgId === 0) {
      setError({
        message:
          "El ID de usuario de Telegram debe ser un número entero distinto de 0.",
        requestId: null,
      });
      return;
    }
    if (!trimmedUser) {
      setError({
        message: "Ingresa el nombre visible del cliente en Telegram.",
        requestId: null,
      });
      return;
    }

    setError(null);
    const outgoingId = crypto.randomUUID();
    setTurns((prev) => [
      ...prev,
      {
        id: outgoingId,
        sender: "customer",
        text: trimmedMessage,
        timestamp: nowTimeLabel(),
      },
    ]);
    if (!textOverride) {
      setMessageInput("");
    }

    setSending(true);
    try {
      // Per docs/API.md: store_id != 0 required in body; API enforces ResolveStoreID
      const response = await chatApi.sendMessage({
        store_id: effectiveStoreId,
        chat_id: trimmedChatId,
        telegram_user_id: parsedTgId,
        user_name: trimmedUser,
        message: trimmedMessage,
      });

      setTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "assistant",
          text: response.reply,
          timestamp: nowTimeLabel(),
          response,
        },
      ]);
    } catch (err) {
      if (isApiError(err) && err.isAbort) return;
      const display = getDisplayErrorMessage(err);
      setError({ message: display.message, requestId: display.requestId });
      // Preserve message so user can retry without retyping
      setMessageInput(trimmedMessage);
    } finally {
      setSending(false);
    }
  };

  return (
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Session context controls */}
      <section
        aria-label="Contexto de conversación Telegram"
        class="lg:col-span-4 bg-surface border border-border rounded-panel p-5 space-y-4"
      >
        <div class="space-y-1 border-b border-border pb-3">
          <h2 class="text-base font-semibold text-ink">
            Sesión de prueba Telegram
          </h2>
          <p class="text-xs text-ink-muted leading-relaxed">
            Envía mensajes reales al motor de IA de tu tienda para verificar
            respuestas, detección de stock, creación de pedidos y QR.
          </p>
        </div>

        <SelectField
          id="chat-customer-preset"
          label="Cargar cliente existente (opcional)"
          value={selectedCustomerId}
          onChange={handleSelectCustomer}
        >
          <option value="">Ingresar datos manualmente</option>
          {customers.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.full_name || c.telegram_identity?.first_name ||
                `Cliente #${c.id}`}{" "}
              {c.telegram_id ? `(TG ${c.telegram_id})` : ""}
            </option>
          ))}
        </SelectField>

        <TextField
          id="chat-user-name"
          label="Nombre del cliente"
          required
          value={userName}
          disabled={sending}
          onInput={setUserName}
        />

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <TextField
            id="chat-telegram-user-id"
            label="Telegram User ID"
            type="number"
            mono
            required
            value={telegramUserId}
            disabled={sending}
            onInput={setTelegramUserId}
            helperText="Entero distinto de 0"
          />

          <TextField
            id="chat-thread-id"
            label="Chat ID"
            mono
            required
            value={chatId}
            disabled={sending}
            onInput={setChatId}
            helperText="Identifica el hilo de memoria de la IA"
          />
        </div>

        <div class="pt-2 border-t border-border space-y-2">
          <p class="text-xs font-medium text-ink-muted">
            Mensajes rápidos de verificación
          </p>
          <div class="flex flex-col gap-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(prompt)}
                class="text-left text-xs text-ink bg-canvas hover:bg-surface-subtle border border-border rounded-control px-3 py-2.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {turns.length > 0 && (
          <div class="pt-2 border-t border-border">
            <Button
              variant="secondary"
              size="sm"
              class="w-full"
              onClick={() => {
                setTurns([]);
                setError(null);
              }}
            >
              Limpiar historial visible
            </Button>
          </div>
        )}
      </section>

      {/* Right column: Live AI conversation panel */}
      <section
        aria-label="Conversación con asistente IA"
        class="lg:col-span-8 bg-surface border border-border rounded-panel flex flex-col min-h-[540px] max-h-[78vh]"
      >
        <div class="px-5 py-4 border-b border-border flex items-center justify-between gap-4 shrink-0">
          <div class="min-w-0">
            <h2 class="text-base font-semibold text-ink truncate">
              {userName || "Conversación"}
            </h2>
            <p class="text-xs text-ink-subtle font-mono truncate">
              chat_id: {chatId || "—"} · telegram_user_id:{" "}
              {telegramUserId || "—"}
            </p>
          </div>
          <a
            href={buildHref("/store")}
            class="text-xs font-medium text-accent hover:underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            Editar prompt del asistente
          </a>
        </div>

        <div class="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {error && (
            <FeedbackBanner
              tone="danger"
              message={error.message}
              requestId={error.requestId}
              onDismiss={() => setError(null)}
            />
          )}

          {turns.length === 0
            ? (
              <div class="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-4 gap-3">
                <h3 class="text-base font-semibold text-ink">
                  Consola lista para conversar con tu IA de ventas
                </h3>
                <p class="text-sm text-ink-muted max-w-md leading-relaxed">
                  Escribe como lo haría un cliente en Telegram. Verás la
                  respuesta exacta del asistente, la intención detectada, el
                  pedido creado o cualquier advertencia de stock.
                </p>
              </div>
            )
            : (
              turns.map((turn) => {
                const isAssistant = turn.sender === "assistant";
                const resp = turn.response;
                const isOrderFailed = resp?.intent === "order_failed";
                const safeQr = resp?.qr_url && isSafeHttpUrl(resp.qr_url)
                  ? resp.qr_url
                  : null;

                return (
                  <article
                    key={turn.id}
                    class={`flex flex-col gap-1.5 ${
                      isAssistant ? "items-start" : "items-end"
                    }`}
                  >
                    <div
                      class={`max-w-[90%] sm:max-w-[80%] rounded-panel px-4 py-3 text-sm leading-relaxed space-y-3 border ${
                        isAssistant
                          ? isOrderFailed
                            ? "bg-danger-soft border-border-strong text-ink"
                            : "bg-canvas border-border text-ink"
                          : "bg-accent text-white border-accent"
                      }`}
                    >
                      {isAssistant && resp && (
                        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/80">
                          <ChatIntentLabel intent={resp.intent} />
                          {resp.requires_confirmation && (
                            <span class="text-xs font-medium text-warning">
                              Requiere confirmación
                            </span>
                          )}
                        </div>
                      )}

                      <p class="whitespace-pre-wrap break-words">{turn.text}</p>

                      {isOrderFailed && (
                        <div class="flex items-start gap-2 text-xs text-danger pt-1">
                          <IconAlert class="size-4 shrink-0 mt-0.5" />
                          <span>
                            El asistente intentó confirmar un pedido pero no
                            pudo completarlo (por ejemplo, falta de stock o
                            variante inválida). Revisa el inventario.
                          </span>
                        </div>
                      )}

                      {isAssistant && resp?.order_id !== undefined && (
                        <div class="pt-2 border-t border-border/80 flex items-center justify-between gap-3">
                          <span class="text-xs text-ink-muted font-mono">
                            Pedido vinculado: #{resp.order_id}
                          </span>
                          <a
                            href={buildHref(`/orders/${resp.order_id}`)}
                            class="text-xs font-semibold text-accent hover:underline underline-offset-2 whitespace-nowrap"
                          >
                            Ver detalle del pedido
                          </a>
                        </div>
                      )}

                      {isAssistant && safeQr && (
                        <div class="pt-2 border-t border-border/80 space-y-2">
                          <p class="text-xs font-medium text-ink-muted inline-flex items-center gap-1.5">
                            <IconQr class="size-4" />
                            <span>Código QR de cobro enviado al cliente</span>
                          </p>
                          {!failedQrIds[turn.id]
                            ? (
                              <img
                                src={safeQr}
                                alt="Código QR de pago de la tienda"
                                width="180"
                                height="180"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedQrIds((prev) => ({
                                    ...prev,
                                    [turn.id]: true,
                                  }))}
                                class="size-44 rounded-control border border-border bg-surface object-contain p-2"
                              />
                            )
                            : (
                              <p class="text-xs text-ink-subtle">
                                No se pudo previsualizar la imagen QR.
                              </p>
                            )}
                          <a
                            href={safeQr}
                            target="_blank"
                            rel="noopener noreferrer"
                            class="block text-xs font-mono text-accent hover:underline truncate"
                          >
                            {safeQr}
                          </a>
                        </div>
                      )}
                    </div>

                    <span class="text-xs text-ink-subtle font-mono px-1">
                      {isAssistant ? "Asistente IA" : userName} ·{" "}
                      {turn.timestamp}
                    </span>
                  </article>
                );
              })
            )}

          {sending && (
            <div
              role="status"
              aria-live="polite"
              class="text-xs text-ink-muted font-medium px-2"
            >
              El asistente está analizando catálogo y stock...
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          class="border-t border-border p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3 shrink-0 bg-surface rounded-b-panel"
        >
          <div class="flex-1">
            <label for="chat-message-input" class="sr-only">
              Mensaje para el asistente
            </label>
            <input
              id="chat-message-input"
              type="text"
              placeholder="Escribe un mensaje como cliente de Telegram..."
              value={messageInput}
              disabled={sending}
              onInput={(e) =>
                setMessageInput((e.currentTarget as HTMLInputElement).value)}
              class="w-full min-h-11 rounded-control border border-border-strong px-3.5 py-2 text-sm text-ink placeholder:text-ink-subtle bg-surface focus-visible:outline-2 focus-visible:outline-accent disabled:bg-surface-subtle"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            loading={sending}
            loadingText="Enviando..."
            disabled={!messageInput.trim()}
          >
            <span class="inline-flex items-center gap-1.5">
              <IconSend class="size-4" />
              <span>Enviar</span>
            </span>
          </Button>
        </form>
      </section>
    </div>
  );
}
