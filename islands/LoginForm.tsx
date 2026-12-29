import { useState } from "preact/hooks";
import { Button } from "../components/Button.tsx";
import { TextField } from "../components/Input.tsx";
import { FeedbackBanner } from "../components/States.tsx";
import { KallpaMark } from "../components/Icons.tsx";
import { loginWithCredentials } from "../lib/auth/session.ts";
import { getDisplayErrorMessage } from "../lib/api/errors.ts";

interface LoginFormProps {
  apiBaseUrl: string;
  nextPath: string;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeNextPath(path: string): string {
  if (
    !path || !path.startsWith("/") || path.startsWith("//") || path === "/login"
  ) {
    return "/";
  }
  return path;
}

export default function LoginForm({ apiBaseUrl, nextPath }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setEmailError(null);
    setPasswordError(null);
    setSubmitError(null);
    setRequestId(null);

    const trimmedEmail = email.trim();
    let hasError = false;
    if (!trimmedEmail) {
      setEmailError("Ingresa tu correo electrónico.");
      hasError = true;
    } else if (!SIMPLE_EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError("Ingresa un correo electrónico válido.");
      hasError = true;
    }

    if (!password) {
      setPasswordError("Ingresa tu contraseña.");
      hasError = true;
    }

    if (hasError) return;

    setSubmitting(true);
    try {
      await loginWithCredentials(trimmedEmail, password);
      const target = sanitizeNextPath(nextPath);
      globalThis.location.assign(target);
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      if (display.status === 502) {
        setSubmitError(
          `No se pudo contactar con la API de Kallpa en ${apiBaseUrl}. Verifica que tu backend esté ejecutándose.`,
        );
      } else {
        setSubmitError(display.message);
      }
      setRequestId(display.requestId);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="min-h-screen bg-canvas flex flex-col lg:flex-row">
      <aside class="lg:w-[44%] bg-surface border-b lg:border-b-0 lg:border-r border-border px-6 py-10 lg:px-14 lg:py-16 flex flex-col justify-between gap-10">
        <div class="space-y-8 max-w-md">
          <div class="flex items-center gap-3">
            <KallpaMark class="size-8 shrink-0" />
            <span class="font-display text-xl font-bold tracking-tight text-ink">
              Kallpa
            </span>
          </div>

          <div class="space-y-4">
            <h1 class="font-display text-3xl lg:text-4xl font-bold tracking-tight text-ink leading-tight text-balance">
              Control operativo para tu asistente de ventas en Telegram
            </h1>
            <p class="text-base text-ink-muted leading-relaxed">
              Supervisa las conversaciones de la IA, valida pagos, gestiona el
              stock real de tus variantes y coordina zonas de envío desde una
              sola mesa de trabajo.
            </p>
          </div>

          <dl class="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-border">
            <div class="space-y-1">
              <dt class="text-xs font-semibold text-ink">
                Pedidos e inventario en vivo
              </dt>
              <dd class="text-sm text-ink-muted leading-relaxed">
                Cada venta del bot descuenta stock al instante y genera alertas
                antes de agotarse.
              </dd>
            </div>
            <div class="space-y-1">
              <dt class="text-xs font-semibold text-ink">
                Sesión y roles protegidos
              </dt>
              <dd class="text-sm text-ink-muted leading-relaxed">
                Accesos separados para propietarios, agentes de ventas y
                administración multi-tienda.
              </dd>
            </div>
          </dl>
        </div>

        <p class="text-xs text-ink-subtle font-mono">
          API configurada: {apiBaseUrl}
        </p>
      </aside>

      <main class="flex-1 flex items-center justify-center px-6 py-12 lg:px-16">
        <div class="w-full max-w-md bg-surface border border-border rounded-panel p-6 sm:p-8 space-y-6">
          <div class="space-y-1.5">
            <h2 class="font-display text-2xl font-bold tracking-tight text-ink">
              Iniciar sesión
            </h2>
            <p class="text-sm text-ink-muted">
              Usa tus credenciales de operador registradas en Kallpa.
            </p>
          </div>

          {submitError && (
            <FeedbackBanner
              tone="danger"
              message={submitError}
              requestId={requestId}
              onDismiss={() => setSubmitError(null)}
            />
          )}

          <form onSubmit={handleSubmit} noValidate class="space-y-5">
            <TextField
              id="login-email"
              name="email"
              type="email"
              label="Correo electrónico"
              placeholder="operador@tutienda.bo"
              autoComplete="email"
              required
              value={email}
              error={emailError}
              disabled={submitting}
              onInput={(v) => {
                setEmail(v);
                if (emailError) setEmailError(null);
              }}
            />

            <TextField
              id="login-password"
              name="password"
              type="password"
              label="Contraseña"
              placeholder="Ingresa tu contraseña"
              autoComplete="current-password"
              required
              value={password}
              error={passwordError}
              disabled={submitting}
              onInput={(v) => {
                setPassword(v);
                if (passwordError) setPasswordError(null);
              }}
            />

            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              loadingText="Verificando credenciales..."
              class="w-full"
            >
              Entrar al panel
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
