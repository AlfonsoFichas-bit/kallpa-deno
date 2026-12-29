import type { ComponentChildren } from "preact";

interface BaseFieldProps {
  id: string;
  label: string;
  name?: string;
  helperText?: string;
  error?: string | null;
  required?: boolean;
  disabled?: boolean;
  srOnlyLabel?: boolean;
}

export interface TextFieldProps extends BaseFieldProps {
  type?: "text" | "email" | "password" | "number" | "url" | "search" | "tel";
  value: string;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: "text" | "decimal" | "numeric" | "email" | "url" | "tel";
  min?: string | number;
  step?: string | number;
  maxLength?: number;
  mono?: boolean;
  onInput: (value: string) => void;
}

export function TextField({
  id,
  label,
  name,
  type = "text",
  value,
  placeholder,
  autoComplete,
  inputMode,
  min,
  step,
  maxLength,
  mono = false,
  helperText,
  error,
  required = false,
  disabled = false,
  srOnlyLabel = false,
  onInput,
}: TextFieldProps) {
  const describedByIds: string[] = [];
  if (helperText) describedByIds.push(`${id}-help`);
  if (error) describedByIds.push(`${id}-error`);

  return (
    <div class="flex flex-col gap-1.5">
      <label
        for={id}
        class={srOnlyLabel ? "sr-only" : "text-sm font-medium text-ink"}
      >
        {label}
        {required && (
          <span class="text-danger ml-0.5" aria-hidden="true">*</span>
        )}
      </label>
      <input
        id={id}
        name={name ?? id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        min={min}
        step={step}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={describedByIds.length > 0
          ? describedByIds.join(" ")
          : undefined}
        onInput={(e) => onInput((e.currentTarget as HTMLInputElement).value)}
        class={`w-full min-h-11 rounded-control border px-3.5 py-2 text-sm text-ink placeholder:text-ink-subtle bg-surface transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed ${
          mono ? "font-mono tabular-nums" : "font-sans"
        } ${
          error
            ? "border-danger bg-danger-soft"
            : "border-border-strong hover:border-ink-subtle"
        }`}
      />
      {helperText && !error && (
        <p id={`${id}-help`} class="text-xs text-ink-muted leading-relaxed">
          {helperText}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          class="text-xs font-medium text-danger leading-relaxed"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export interface TextAreaFieldProps extends BaseFieldProps {
  value: string;
  placeholder?: string;
  rows?: number;
  onInput: (value: string) => void;
}

export function TextAreaField({
  id,
  label,
  name,
  value,
  placeholder,
  rows = 4,
  helperText,
  error,
  required = false,
  disabled = false,
  onInput,
}: TextAreaFieldProps) {
  const describedByIds: string[] = [];
  if (helperText) describedByIds.push(`${id}-help`);
  if (error) describedByIds.push(`${id}-error`);

  return (
    <div class="flex flex-col gap-1.5">
      <label for={id} class="text-sm font-medium text-ink">
        {label}
        {required && (
          <span class="text-danger ml-0.5" aria-hidden="true">*</span>
        )}
      </label>
      <textarea
        id={id}
        name={name ?? id}
        value={value}
        placeholder={placeholder}
        rows={rows}
        required={required}
        disabled={disabled}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={describedByIds.length > 0
          ? describedByIds.join(" ")
          : undefined}
        onInput={(e) => onInput((e.currentTarget as HTMLTextAreaElement).value)}
        class={`w-full rounded-control border px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle bg-surface leading-relaxed transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed ${
          error
            ? "border-danger bg-danger-soft"
            : "border-border-strong hover:border-ink-subtle"
        }`}
      />
      {helperText && !error && (
        <p id={`${id}-help`} class="text-xs text-ink-muted leading-relaxed">
          {helperText}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          class="text-xs font-medium text-danger leading-relaxed"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export interface SelectFieldProps extends BaseFieldProps {
  value: string;
  onChange: (value: string) => void;
  children: ComponentChildren;
}

export function SelectField({
  id,
  label,
  name,
  value,
  helperText,
  error,
  required = false,
  disabled = false,
  srOnlyLabel = false,
  onChange,
  children,
}: SelectFieldProps) {
  const describedByIds: string[] = [];
  if (helperText) describedByIds.push(`${id}-help`);
  if (error) describedByIds.push(`${id}-error`);

  return (
    <div class="flex flex-col gap-1.5">
      <label
        for={id}
        class={srOnlyLabel ? "sr-only" : "text-sm font-medium text-ink"}
      >
        {label}
        {required && (
          <span class="text-danger ml-0.5" aria-hidden="true">*</span>
        )}
      </label>
      <select
        id={id}
        name={name ?? id}
        value={value}
        required={required}
        disabled={disabled}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={describedByIds.length > 0
          ? describedByIds.join(" ")
          : undefined}
        onChange={(e) => onChange((e.currentTarget as HTMLSelectElement).value)}
        class={`w-full min-h-11 rounded-control border px-3.5 py-2 text-sm text-ink bg-surface transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed ${
          error
            ? "border-danger bg-danger-soft"
            : "border-border-strong hover:border-ink-subtle"
        }`}
      >
        {children}
      </select>
      {helperText && !error && (
        <p id={`${id}-help`} class="text-xs text-ink-muted leading-relaxed">
          {helperText}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          class="text-xs font-medium text-danger leading-relaxed"
        >
          {error}
        </p>
      )}
    </div>
  );
}
