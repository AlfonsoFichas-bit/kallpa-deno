import type { ComponentChildren } from "preact";
import { Button } from "./Button.tsx";
import { IconAlert, IconCheck, IconLock, IconRefresh } from "./Icons.tsx";

export function LoadingSkeleton({
  rows = 4,
  label = "Cargando información...",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      class="bg-surface border border-border rounded-panel p-5 space-y-3"
    >
      <p class="text-xs font-medium text-ink-muted">{label}</p>
      <div class="space-y-2.5">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            class="h-10 rounded-control bg-surface-subtle motion-safe:animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div class="bg-surface border border-border rounded-panel px-6 py-10 text-center flex flex-col items-center gap-3">
      <h2 class="text-base font-semibold text-ink">{title}</h2>
      <p class="text-sm text-ink-muted max-w-md leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <div class="pt-2">
          <Button variant="primary" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title = "No se pudo cargar la información",
  message,
  requestId,
  onRetry,
  backHref,
  backLabel = "Volver al inicio",
}: {
  title?: string;
  message: string;
  requestId?: string | null;
  onRetry?: () => void;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div
      role="alert"
      class="bg-surface border border-border rounded-panel p-6 flex flex-col gap-4"
    >
      <div class="flex items-start gap-3">
        <span class="text-danger mt-0.5">
          <IconAlert class="size-5 shrink-0" />
        </span>
        <div class="space-y-1.5 min-w-0">
          <h2 class="text-base font-semibold text-ink">{title}</h2>
          <p class="text-sm text-ink-muted leading-relaxed">{message}</p>
          {requestId && (
            <p class="text-xs text-ink-subtle font-mono">
              Referencia de soporte: {requestId}
            </p>
          )}
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        {onRetry && (
          <Button variant="primary" onClick={onRetry}>
            <span class="inline-flex items-center gap-1.5">
              <IconRefresh class="size-4" />
              <span>Reintentar</span>
            </span>
          </Button>
        )}
        {backHref && (
          <a
            href={backHref}
            class="inline-flex items-center justify-center min-h-11 px-4 py-2 text-sm font-medium text-ink border border-border-strong rounded-control bg-surface hover:bg-surface-subtle transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {backLabel}
          </a>
        )}
      </div>
    </div>
  );
}

export type BannerTone = "success" | "warning" | "danger" | "neutral";

const BANNER_STYLES: Record<BannerTone, string> = {
  success: "bg-success-soft border-accent-border text-success",
  warning: "bg-warning-soft border-border-strong text-warning",
  danger: "bg-danger-soft border-border-strong text-danger",
  neutral: "bg-surface-subtle border-border text-ink-muted",
};

export function FeedbackBanner({
  tone,
  message,
  requestId,
  onDismiss,
}: {
  tone: BannerTone;
  message: string;
  requestId?: string | null;
  onDismiss?: () => void;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      aria-live={tone === "danger" ? "assertive" : "polite"}
      class={`border rounded-control px-4 py-3 flex items-start justify-between gap-3 text-sm ${
        BANNER_STYLES[tone]
      }`}
    >
      <div class="flex items-start gap-2.5 min-w-0">
        {tone === "success"
          ? <IconCheck class="size-4 mt-0.5 shrink-0" />
          : <IconAlert class="size-4 mt-0.5 shrink-0" />}
        <div class="space-y-0.5 min-w-0">
          <p class="font-medium leading-relaxed">{message}</p>
          {requestId && (
            <p class="text-xs font-mono opacity-80">
              Referencia: {requestId}
            </p>
          )}
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          class="text-xs font-semibold underline underline-offset-2 shrink-0 min-h-8 px-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent rounded"
        >
          Cerrar
        </button>
      )}
    </div>
  );
}

export function PermissionNotice({
  message,
  children,
}: {
  message: string;
  children?: ComponentChildren;
}) {
  return (
    <div class="bg-surface-subtle border border-border rounded-control px-4 py-3 flex items-start gap-2.5 text-sm text-ink-muted">
      <IconLock class="size-4 mt-0.5 shrink-0 text-ink-subtle" />
      <div class="space-y-1">
        <p class="leading-relaxed">{message}</p>
        {children}
      </div>
    </div>
  );
}

export function StoreContextRequiredState({
  onFocusSelector,
}: {
  onFocusSelector?: () => void;
}) {
  return (
    <div class="bg-surface border border-border rounded-panel p-8 text-center flex flex-col items-center gap-3">
      <h2 class="text-lg font-semibold text-ink">
        Selecciona una tienda para continuar
      </h2>
      <p class="text-sm text-ink-muted max-w-lg leading-relaxed">
        Tu cuenta tiene rol de superadministrador sin tienda fija. Ingresa un ID
        de tienda válido en el selector superior para cargar métricas, chats,
        pedidos e inventario de esa tienda.
      </p>
      {onFocusSelector && (
        <div class="pt-2">
          <Button variant="primary" onClick={onFocusSelector}>
            Ir al selector de tienda
          </Button>
        </div>
      )}
    </div>
  );
}
