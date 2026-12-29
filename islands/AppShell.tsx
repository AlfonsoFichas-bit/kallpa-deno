import type { ComponentChildren, JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { setClientApiBaseUrl } from "../lib/api/config.ts";
import { notificationsApi, storesApi } from "../lib/api/endpoints.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import { getRoleLabel } from "../lib/auth/jwt.ts";
import {
  activeStoreSignal,
  capabilitiesSignal,
  claimsSignal,
  effectiveStoreIdSignal,
  ensureValidAccessToken,
  logoutSession,
  selectedStoreIdSignal,
  selectSuperadminStore,
  sessionStatusSignal,
  setActiveStoreProfile,
  storeHistorySignal,
  unreadNotificationsCountSignal,
} from "../lib/auth/session.ts";
import { Button } from "../components/Button.tsx";
import {
  IconBell,
  IconChat,
  IconClose,
  IconCustomers,
  IconDashboard,
  IconInventory,
  IconLogout,
  IconMenu,
  IconOrders,
  IconShipping,
  IconStore,
  KallpaMark,
} from "../components/Icons.tsx";
import {
  FeedbackBanner,
  LoadingSkeleton,
  StoreContextRequiredState,
} from "../components/States.tsx";

export interface AppShellProps {
  apiBaseUrl: string;
  currentPath: string;
  pageTitle: string;
  pageSubtitle?: string;
  initialStoreId?: number | null;
  primaryActionLabel?: string;
  primaryActionHref?: string;
  requireStoreSelected?: boolean;
  children: ComponentChildren;
}

interface NavItem {
  href: string;
  label: string;
  matchPrefix?: string;
  icon: () => JSX.Element;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Resumen", icon: () => <IconDashboard /> },
  { href: "/chat", label: "Chats IA", icon: () => <IconChat /> },
  {
    href: "/orders",
    label: "Pedidos",
    matchPrefix: "/orders",
    icon: () => <IconOrders />,
  },
  { href: "/inventory", label: "Inventario", icon: () => <IconInventory /> },
  { href: "/customers", label: "Clientes", icon: () => <IconCustomers /> },
  { href: "/shipping", label: "Envíos", icon: () => <IconShipping /> },
  {
    href: "/notifications",
    label: "Notificaciones",
    icon: () => <IconBell />,
  },
  { href: "/store", label: "Tienda y Bot", icon: () => <IconStore /> },
];

export default function AppShell({
  apiBaseUrl,
  currentPath,
  pageTitle,
  pageSubtitle,
  initialStoreId = null,
  primaryActionLabel,
  primaryActionHref,
  requireStoreSelected = true,
  children,
}: AppShellProps) {
  setClientApiBaseUrl(apiBaseUrl);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [storeInput, setStoreInput] = useState(
    initialStoreId ? String(initialStoreId) : "",
  );
  const [storeLoading, setStoreLoading] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const storeInputRef = useRef<HTMLInputElement>(null);

  const sessionStatus = sessionStatusSignal.value;
  const claims = claimsSignal.value;
  const capabilities = capabilitiesSignal.value;
  const activeStore = activeStoreSignal.value;
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const storeHistory = storeHistorySignal.value;
  const unreadCount = unreadNotificationsCountSignal.value;

  // Monitor browser online/offline state
  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsOffline(!navigator.onLine);
    }
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    globalThis.addEventListener("offline", onOffline);
    globalThis.addEventListener("online", onOnline);
    return () => {
      globalThis.removeEventListener("offline", onOffline);
      globalThis.removeEventListener("online", onOnline);
    };
  }, []);

  // Close mobile nav with Escape
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileNavOpen(false);
      }
    };
    globalThis.addEventListener("keydown", onKeyDown);
    return () => globalThis.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen]);

  // Bootstrap session via single-flight refresh on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const token = await ensureValidAccessToken();
      if (!active) return;
      if (!token) {
        const encoded = encodeURIComponent(
          typeof globalThis.location !== "undefined"
            ? `${globalThis.location.pathname}${globalThis.location.search}`
            : currentPath,
        );
        globalThis.location.assign(`/login?next=${encoded}`);
        return;
      }

      const currentClaims = claimsSignal.value;
      if (!currentClaims) return;

      // Resolve store profile on load
      if (currentClaims.role !== "superadmin" && currentClaims.store_id) {
        try {
          const store = await storesApi.getById(currentClaims.store_id);
          if (active) setActiveStoreProfile(store);
        } catch {
          // Non-fatal: store details will show default currency BOB
        }
      } else if (
        currentClaims.role === "superadmin" &&
        initialStoreId &&
        initialStoreId > 0 &&
        selectedStoreIdSignal.value !== initialStoreId
      ) {
        setStoreLoading(true);
        try {
          const store = await storesApi.getById(initialStoreId);
          if (active) {
            selectSuperadminStore(store);
            setStoreInput(String(store.id));
          }
        } catch (err) {
          if (active) {
            setStoreError(getDisplayErrorMessage(err).message);
          }
        } finally {
          if (active) setStoreLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [currentPath, initialStoreId]);

  // Load real unread notifications count whenever store context is ready
  useEffect(() => {
    if (sessionStatus !== "authenticated" || !effectiveStoreId) return;
    const controller = new AbortController();
    notificationsApi
      .list(true, controller.signal)
      .then((list) => {
        unreadNotificationsCountSignal.value = list.length;
      })
      .catch(() => {
        // Keep silent in sidebar badge; full screen handles explicit error state
      });
    return () => controller.abort();
  }, [sessionStatus, effectiveStoreId]);

  const buildNavHref = (href: string): string => {
    if (capabilities?.isSuperAdmin && selectedStoreIdSignal.value) {
      return `${href}?store=${selectedStoreIdSignal.value}`;
    }
    return href;
  };

  const handleLoadSuperadminStore = async (rawId: string) => {
    setStoreError(null);
    const parsed = Number(rawId.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setStoreError("Ingresa un ID de tienda entero mayor a cero.");
      return;
    }

    setStoreLoading(true);
    try {
      const store = await storesApi.getById(parsed);
      selectSuperadminStore(store);
      setStoreInput(String(store.id));
      if (typeof globalThis.history !== "undefined") {
        const url = new URL(globalThis.location.href);
        url.searchParams.set("store", String(store.id));
        globalThis.history.replaceState({}, "", url.toString());
      }
    } catch (err) {
      if (isApiError(err) && err.isAbort) return;
      setStoreError(getDisplayErrorMessage(err).message);
    } finally {
      setStoreLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await logoutSession();
    globalThis.location.assign("/login");
  };

  const isActiveLink = (item: NavItem): boolean => {
    if (item.href === "/") return currentPath === "/";
    if (item.matchPrefix) return currentPath.startsWith(item.matchPrefix);
    return currentPath === item.href;
  };

  const navContent = (
    <div class="flex flex-col h-full">
      <div class="h-16 px-5 flex items-center justify-between border-b border-border shrink-0">
        <a
          href={buildNavHref("/")}
          class="inline-flex items-center gap-2.5 text-ink font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-accent rounded"
        >
          <KallpaMark class="size-7 shrink-0" />
          <span>Kallpa</span>
        </a>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Cerrar menú de navegación"
          class="lg:hidden inline-flex items-center justify-center size-11 rounded-control text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
        >
          <IconClose class="size-5" />
        </button>
      </div>

      <nav
        aria-label="Navegación principal"
        class="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        {NAV_ITEMS.map((item) => {
          const active = isActiveLink(item);
          const showUnread = item.href === "/notifications" && unreadCount > 0;
          return (
            <a
              key={item.href}
              href={buildNavHref(item.href)}
              aria-current={active ? "page" : undefined}
              class={`flex items-center justify-between gap-3 min-h-11 px-3 py-2 rounded-control text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                active
                  ? "bg-accent-soft text-accent font-semibold"
                  : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
              }`}
            >
              <span class="inline-flex items-center gap-3 min-w-0">
                <span class={active ? "text-accent" : "text-ink-subtle"}>
                  {item.icon()}
                </span>
                <span class="truncate">{item.label}</span>
              </span>
              {showUnread && (
                <span
                  aria-label={`${unreadCount} sin leer`}
                  class="text-xs font-mono font-semibold tabular-nums text-accent"
                >
                  {unreadCount}
                </span>
              )}
            </a>
          );
        })}
      </nav>

      <div class="border-t border-border p-4 space-y-3 shrink-0">
        {claims && (
          <div class="space-y-0.5 text-xs">
            <p class="font-semibold text-ink truncate">
              {activeStore
                ? activeStore.name
                : effectiveStoreId
                ? `Tienda #${effectiveStoreId}`
                : "Sin tienda seleccionada"}
            </p>
            <p class="text-ink-muted flex items-center gap-1.5 flex-wrap">
              <span>{getRoleLabel(claims.role)}</span>
              <span aria-hidden="true">·</span>
              <span class="font-mono tabular-nums">ID {claims.user_id}</span>
            </p>
          </div>
        )}
        <Button
          variant="secondary"
          size="sm"
          loading={loggingOut}
          loadingText="Saliendo..."
          onClick={handleLogout}
          class="w-full"
        >
          <span class="inline-flex items-center gap-2">
            <IconLogout class="size-4" />
            <span>Cerrar sesión</span>
          </span>
        </Button>
      </div>
    </div>
  );

  return (
    <div class="min-h-screen bg-canvas flex">
      {/* Desktop fixed sidebar */}
      <aside class="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-surface border-r border-border z-20">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div
          class="fixed inset-0 z-40 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menú principal"
        >
          <div
            class="fixed inset-0 bg-ink/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside class="relative w-72 max-w-[85vw] bg-surface border-r border-border z-50 flex flex-col">
            {navContent}
          </aside>
        </div>
      )}

      <div class="flex-1 lg:pl-64 min-w-0 flex flex-col">
        {/* Top bar */}
        <header class="sticky top-0 z-10 bg-surface/95 backdrop-blur-xs border-b border-border">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div class="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Abrir menú de navegación"
                class="lg:hidden inline-flex items-center justify-center size-11 -ml-2 rounded-control text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer shrink-0"
              >
                <IconMenu class="size-5" />
              </button>
              <div class="min-w-0">
                <p class="text-xs text-ink-subtle truncate">
                  {activeStore
                    ? `${activeStore.name} · ${activeStore.currency}`
                    : effectiveStoreId
                    ? `Tienda #${effectiveStoreId}`
                    : "Kallpa"}
                </p>
                <h1 class="font-display text-base sm:text-lg font-bold tracking-tight text-ink truncate">
                  {pageTitle}
                </h1>
              </div>
            </div>

            <div class="flex items-center gap-3 shrink-0">
              {capabilities?.isSuperAdmin && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleLoadSuperadminStore(storeInput);
                  }}
                  class="hidden sm:flex items-center gap-2"
                >
                  <label for="superadmin-store-id" class="sr-only">
                    ID de tienda activa
                  </label>
                  <input
                    ref={storeInputRef}
                    id="superadmin-store-id"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="ID tienda"
                    value={storeInput}
                    onInput={(e) =>
                      setStoreInput(
                        (e.currentTarget as HTMLInputElement).value,
                      )}
                    class="w-28 min-h-11 rounded-control border border-border-strong px-3 py-1.5 text-sm font-mono tabular-nums bg-surface text-ink focus-visible:outline-2 focus-visible:outline-accent"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    loading={storeLoading}
                    loadingText="..."
                  >
                    Cargar tienda
                  </Button>
                </form>
              )}

              {primaryActionLabel && primaryActionHref && (
                <a
                  href={buildNavHref(primaryActionHref)}
                  class="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-control bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {primaryActionLabel}
                </a>
              )}
            </div>
          </div>

          {/* Superadmin mobile/quick switcher bar */}
          {capabilities?.isSuperAdmin && (
            <div class="border-t border-border bg-canvas px-4 sm:px-6 lg:px-8 py-2.5">
              <div class="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleLoadSuperadminStore(storeInput);
                  }}
                  class="flex sm:hidden items-center gap-2 w-full"
                >
                  <label for="superadmin-store-id-mobile" class="sr-only">
                    ID de tienda activa
                  </label>
                  <input
                    id="superadmin-store-id-mobile"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="ID tienda"
                    value={storeInput}
                    onInput={(e) =>
                      setStoreInput(
                        (e.currentTarget as HTMLInputElement).value,
                      )}
                    class="flex-1 min-h-11 rounded-control border border-border-strong px-3 py-1.5 text-sm font-mono tabular-nums bg-surface text-ink"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    loading={storeLoading}
                  >
                    Cargar
                  </Button>
                </form>

                {storeHistory.length > 0 && (
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-ink-subtle font-medium">
                      Tiendas recientes:
                    </span>
                    {storeHistory.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          handleLoadSuperadminStore(String(item.id))}
                        class={`min-h-8 px-2.5 py-1 rounded-control text-xs font-medium cursor-pointer transition-colors ${
                          selectedStoreIdSignal.value === item.id
                            ? "bg-accent text-white"
                            : "bg-surface border border-border text-ink-muted hover:text-ink"
                        }`}
                      >
                        #{item.id} {item.name}
                      </button>
                    ))}
                  </div>
                )}

                {storeError && (
                  <p role="alert" class="text-danger font-medium">
                    {storeError}
                  </p>
                )}
              </div>
            </div>
          )}
        </header>

        <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          {isOffline && (
            <FeedbackBanner
              tone="warning"
              message="Sin conexión a internet. Las acciones contra la API estarán pausadas hasta recuperar conexión."
            />
          )}

          {pageSubtitle && (
            <p class="text-sm text-ink-muted max-w-3xl leading-relaxed -mt-2">
              {pageSubtitle}
            </p>
          )}

          {sessionStatus === "booting"
            ? (
              <LoadingSkeleton
                rows={5}
                label="Verificando sesión y contexto de tienda..."
              />
            )
            : sessionStatus === "unauthenticated"
            ? (
              <LoadingSkeleton
                rows={2}
                label="Redirigiendo a inicio de sesión..."
              />
            )
            : requireStoreSelected && !effectiveStoreId
            ? (
              <StoreContextRequiredState
                onFocusSelector={() => storeInputRef.current?.focus()}
              />
            )
            : children}
        </main>
      </div>
    </div>
  );
}
