import type { ComponentChildren } from "preact";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

export interface ButtonProps {
  id?: string;
  type?: "button" | "submit" | "reset";
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  loadingText?: string;
  onClick?: () => void;
  title?: string;
  ariaLabel?: string;
  class?: string;
  children?: ComponentChildren;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-white border border-accent hover:bg-accent-hover disabled:bg-border-strong disabled:border-border-strong disabled:text-ink-muted",
  secondary:
    "bg-surface text-ink border border-border-strong hover:bg-surface-subtle disabled:bg-surface-subtle disabled:text-ink-subtle",
  ghost:
    "bg-transparent text-ink-muted border border-transparent hover:bg-surface-subtle hover:text-ink disabled:text-ink-subtle",
  danger:
    "bg-danger text-white border border-danger hover:opacity-90 disabled:bg-border-strong disabled:border-border-strong disabled:text-ink-muted",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-3.5 py-2 text-sm gap-1.5",
  md: "min-h-11 px-4 py-2.5 text-sm gap-2",
};

export function Button({
  id,
  type = "button",
  variant = "secondary",
  size = "md",
  disabled = false,
  loading = false,
  loadingText,
  onClick,
  title,
  ariaLabel,
  class: extraClass = "",
  children,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <button
      id={id}
      type={type}
      disabled={isDisabled}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      class={`inline-flex items-center justify-center rounded-control font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        VARIANT_CLASSES[variant]
      } ${SIZE_CLASSES[size]} ${extraClass}`}
    >
      {loading && (
        <span
          aria-hidden="true"
          class="size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
        />
      )}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  );
}
