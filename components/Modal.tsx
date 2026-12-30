import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { IconClose } from "./Icons.tsx";

export interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  size?: "md" | "lg";
  children: ComponentChildren;
}

const SIZE_MAP = {
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export function Modal({
  open,
  title,
  description,
  onClose,
  size = "md",
  children,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    if (typeof document !== "undefined") {
      triggerRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    globalThis.addEventListener("keydown", onKeyDown);
    panelRef.current?.focus();

    return () => {
      globalThis.removeEventListener("keydown", onKeyDown);
      triggerRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        class={`w-full ${
          SIZE_MAP[size]
        } bg-surface border border-border rounded-panel p-6 my-auto space-y-5 focus:outline-none max-h-[90vh] overflow-y-auto`}
      >
        <div class="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div class="space-y-1 min-w-0">
            <h2
              id="modal-title"
              class="text-lg font-semibold text-ink tracking-tight"
            >
              {title}
            </h2>
            {description && (
              <p class="text-sm text-ink-muted leading-relaxed">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo"
            class="inline-flex items-center justify-center size-11 rounded-control text-ink-muted hover:text-ink hover:bg-surface-subtle shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
          >
            <IconClose class="size-5" />
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
}
