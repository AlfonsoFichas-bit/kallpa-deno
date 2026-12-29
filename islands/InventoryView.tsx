import { useCallback, useEffect, useState } from "preact/hooks";
import { inventoryApi } from "../lib/api/endpoints.ts";
import type {
  Product,
  ProductStatus,
  ProductVariant,
} from "../lib/api/types.ts";
import { getDisplayErrorMessage, isApiError } from "../lib/api/errors.ts";
import {
  activeCurrencySignal,
  capabilitiesSignal,
  effectiveStoreIdSignal,
  storeSwitchVersionSignal,
} from "../lib/auth/session.ts";
import {
  addCents,
  centsToApiDecimal,
  formatDateTime,
  formatMoney,
  isSafeHttpUrl,
  normalizeNonNegativeDecimalInput,
  parseDecimalToCents,
} from "../lib/money.ts";
import { Button } from "../components/Button.tsx";
import { SelectField, TextAreaField, TextField } from "../components/Input.tsx";
import { Modal } from "../components/Modal.tsx";
import { ProductStatusLabel } from "../components/StatusLabel.tsx";
import {
  EmptyState,
  ErrorState,
  FeedbackBanner,
  LoadingSkeleton,
  PermissionNotice,
} from "../components/States.tsx";
import {
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
} from "../components/Icons.tsx";

interface VariantDraft {
  sku: string;
  size: string;
  color: string;
  additional_price: string;
  stock_quantity: string;
}

const EMPTY_VARIANT: VariantDraft = {
  sku: "",
  size: "",
  color: "",
  additional_price: "0.00",
  stock_quantity: "0",
};

export default function InventoryView() {
  const effectiveStoreId = effectiveStoreIdSignal.value;
  const switchVersion = storeSwitchVersionSignal.value;
  const currency = activeCurrencySignal.value;
  const capabilities = capabilitiesSignal.value;
  const canManage = Boolean(capabilities?.canManageCatalog);

  const [tab, setTab] = useState<"catalog" | "low-stock">("catalog");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProductStatus | "all">(
    "all",
  );
  const [thresholdInput, setThresholdInput] = useState("5");
  const [appliedThreshold, setAppliedThreshold] = useState(5);

  const [products, setProducts] = useState<Product[]>([]);
  const [lowStock, setLowStock] = useState<ProductVariant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<
    {
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [feedback, setFeedback] = useState<
    {
      tone: "success" | "danger" | "warning";
      message: string;
      requestId: string | null;
    } | null
  >(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create product modal
  const [createOpen, setCreateOpen] = useState(false);
  const [prodName, setProdName] = useState("");
  const [prodDescription, setProdDescription] = useState("");
  const [prodCategory, setProdCategory] = useState("");
  const [prodBasePrice, setProdBasePrice] = useState("");
  const [prodImageUrl, setProdImageUrl] = useState("");
  const [prodStatus, setProdStatus] = useState<ProductStatus>("active");
  const [prodVariants, setProdVariants] = useState<VariantDraft[]>([
    { ...EMPTY_VARIANT },
  ]);
  const [creatingProd, setCreatingProd] = useState(false);
  const [createProdError, setCreateProdError] = useState<string | null>(null);

  // Product detail modal (GET /v1/products/:id)
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Stock adjustment modal (POST /v1/stock-movements & PATCH /v1/variants/:id/stock)
  const [stockTarget, setStockTarget] = useState<
    {
      variant: ProductVariant;
      productName: string;
    } | null
  >(null);
  const [stockMode, setStockMode] = useState<"relative" | "absolute">(
    "relative",
  );
  const [deltaInput, setDeltaInput] = useState("");
  const [absoluteInput, setAbsoluteInput] = useState("");
  const [savingStock, setSavingStock] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    if (!effectiveStoreId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    if (tab === "catalog") {
      setProducts([]);
      inventoryApi
        .listProducts(
          { search: appliedSearch, status: statusFilter },
          controller.signal,
        )
        .then(setProducts)
        .catch((err) => {
          if (isApiError(err) && err.isAbort) return;
          const display = getDisplayErrorMessage(err);
          setError({ message: display.message, requestId: display.requestId });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else {
      setLowStock([]);
      inventoryApi
        .listLowStock(appliedThreshold, controller.signal)
        .then(setLowStock)
        .catch((err) => {
          if (isApiError(err) && err.isAbort) return;
          const display = getDisplayErrorMessage(err);
          setError({ message: display.message, requestId: display.requestId });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }

    return () => controller.abort();
  }, [
    effectiveStoreId,
    switchVersion,
    tab,
    appliedSearch,
    statusFilter,
    appliedThreshold,
    reloadTick,
  ]);

  const openProductDetail = async (id: number) => {
    setDetailLoading(true);
    setDetailProduct(null);
    try {
      const fresh = await inventoryApi.getProduct(id);
      setDetailProduct(fresh);
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      setFeedback({
        tone: "danger",
        message: display.message,
        requestId: display.requestId,
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleProduct = async (product: Product) => {
    if (!canManage || togglingId !== null) return;
    setTogglingId(product.id);
    setFeedback(null);
    try {
      await inventoryApi.toggleProduct(product.id);
      const nextLabel = product.status === "active" ? "inactivo" : "activo";
      setFeedback({
        tone: "success",
        message: `"${product.name}" ahora está ${nextLabel}.`,
        requestId: null,
      });
      reload();
      if (detailProduct?.id === product.id) {
        inventoryApi.getProduct(product.id).then(setDetailProduct).catch(
          () => {},
        );
      }
    } catch (err) {
      const display = getDisplayErrorMessage(err);
      setFeedback({
        tone: "danger",
        message: display.message,
        requestId: display.requestId,
      });
    } finally {
      setTogglingId(null);
    }
  };

  const openStockModal = (variant: ProductVariant, productName: string) => {
    setStockTarget({ variant, productName });
    setStockMode("relative");
    setDeltaInput("");
    setAbsoluteInput(String(variant.stock_quantity));
    setStockError(null);
  };

  const handleSaveStock = async (e: Event) => {
    e.preventDefault();
    if (!stockTarget || savingStock || !canManage) return;
    setStockError(null);

    setSavingStock(true);
    try {
      if (stockMode === "relative") {
        const delta = Number(deltaInput.trim());
        if (!Number.isInteger(delta) || delta === 0) {
          setStockError(
            "El ajuste relativo debe ser un número entero distinto de 0 (positivo para ingreso, negativo para salida).",
          );
          setSavingStock(false);
          return;
        }
        await inventoryApi.createStockMovement({
          variant_id: stockTarget.variant.id,
          delta,
        });
        setFeedback({
          tone: "success",
          message: `Movimiento de stock (${
            delta > 0 ? `+${delta}` : delta
          }) aplicado correctamente.`,
          requestId: null,
        });
      } else {
        const qty = Number(absoluteInput.trim());
        if (!Number.isInteger(qty) || qty < 0) {
          setStockError(
            "El stock absoluto debe ser un número entero mayor o igual a 0.",
          );
          setSavingStock(false);
          return;
        }
        const updated = await inventoryApi.setVariantStock(
          stockTarget.variant.id,
          qty,
        );
        setFeedback({
          tone: "success",
          message:
            `Stock fijado exactamente en ${updated.stock_quantity} unidades.`,
          requestId: null,
        });
      }
      const affectedProductId = stockTarget.variant.product_id;
      setStockTarget(null);
      reload();
      if (detailProduct?.id === affectedProductId) {
        inventoryApi.getProduct(affectedProductId).then(setDetailProduct).catch(
          () => {},
        );
      }
    } catch (err) {
      setStockError(getDisplayErrorMessage(err).message);
    } finally {
      setSavingStock(false);
    }
  };

  const handleCreateProduct = async (e: Event) => {
    e.preventDefault();
    if (!canManage || creatingProd) return;
    setCreateProdError(null);

    const trimmedName = prodName.trim();
    if (!trimmedName) {
      setCreateProdError("El nombre del producto es obligatorio.");
      return;
    }

    const normalizedBase = normalizeNonNegativeDecimalInput(
      prodBasePrice.trim() || "0",
    );
    if (!normalizedBase) {
      setCreateProdError(
        "El precio base debe ser un monto válido mayor o igual a 0 usando punto decimal (ej. 220.50).",
      );
      return;
    }

    const trimmedImg = prodImageUrl.trim();
    if (trimmedImg.length > 0 && !isSafeHttpUrl(trimmedImg)) {
      setCreateProdError(
        "La URL de imagen debe comenzar con https:// o http://.",
      );
      return;
    }

    const preparedVariants = [];
    for (let i = 0; i < prodVariants.length; i++) {
      const v = prodVariants[i];
      const addPrice = normalizeNonNegativeDecimalInput(
        v.additional_price.trim() || "0",
      );
      if (!addPrice) {
        setCreateProdError(
          `El precio adicional de la variante #${
            i + 1
          } debe usar punto decimal y ser >= 0.`,
        );
        return;
      }
      const stockQty = Number(v.stock_quantity.trim() || "0");
      if (!Number.isInteger(stockQty) || stockQty < 0) {
        setCreateProdError(
          `El stock de la variante #${i + 1} debe ser un entero >= 0.`,
        );
        return;
      }
      preparedVariants.push({
        sku: v.sku.trim() || undefined,
        size: v.size.trim() || undefined,
        color: v.color.trim() || undefined,
        additional_price: addPrice,
        stock_quantity: stockQty,
      });
    }

    setCreatingProd(true);
    try {
      const created = await inventoryApi.createProduct({
        name: trimmedName,
        description: prodDescription.trim() || undefined,
        category: prodCategory.trim() || undefined,
        base_price: normalizedBase,
        status: prodStatus,
        image_url: trimmedImg || undefined,
        variants: preparedVariants.length > 0 ? preparedVariants : undefined,
      });
      setCreateOpen(false);
      setProdName("");
      setProdDescription("");
      setProdCategory("");
      setProdBasePrice("");
      setProdImageUrl("");
      setProdStatus("active");
      setProdVariants([{ ...EMPTY_VARIANT }]);
      setFeedback({
        tone: "success",
        message: `Producto "${created.name}" creado en el catálogo.`,
        requestId: null,
      });
      setTab("catalog");
      reload();
    } catch (err) {
      setCreateProdError(getDisplayErrorMessage(err).message);
    } finally {
      setCreatingProd(false);
    }
  };

  return (
    <div class="space-y-6">
      {!canManage && (
        <PermissionNotice message="Tu rol de agente de ventas tiene acceso de solo lectura al catálogo y al inventario. Solo un propietario o superadministrador puede crear productos, cambiar estado o ajustar stock." />
      )}

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          requestId={feedback.requestId}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Tabs + primary action */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Vistas de inventario"
          class="inline-flex items-center gap-1 p-1 bg-surface border border-border rounded-control self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "catalog"}
            onClick={() => setTab("catalog")}
            class={`min-h-10 px-4 py-1.5 rounded-control text-sm font-medium cursor-pointer transition-colors ${
              tab === "catalog"
                ? "bg-ink text-white"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Catálogo completo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "low-stock"}
            onClick={() => setTab("low-stock")}
            class={`min-h-10 px-4 py-1.5 rounded-control text-sm font-medium cursor-pointer transition-colors ${
              tab === "low-stock"
                ? "bg-ink text-white"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Alertas de stock bajo
          </button>
        </div>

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
                setCreateProdError(null);
                setCreateOpen(true);
              }}
            >
              <span class="inline-flex items-center gap-1.5">
                <IconPlus class="size-4" />
                <span>Nuevo producto</span>
              </span>
            </Button>
          )}
        </div>
      </div>

      {/* Filters bar */}
      {tab === "catalog"
        ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedSearch(searchInput.trim());
            }}
            class="bg-surface border border-border rounded-panel p-4 flex flex-col md:flex-row items-stretch md:items-end gap-3"
          >
            <div class="flex-1">
              <TextField
                id="inventory-search"
                label="Buscar en nombre, descripción o categoría"
                type="search"
                placeholder="Ej. Chompa alpaca, abrigos..."
                value={searchInput}
                onInput={setSearchInput}
              />
            </div>
            <div class="w-full md:w-48">
              <SelectField
                id="inventory-status-filter"
                label="Visibilidad"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as ProductStatus | "all")}
              >
                <option value="all">Todos (activos e inactivos)</option>
                <option value="active">Solo activos</option>
                <option value="inactive">Solo inactivos</option>
              </SelectField>
            </div>
            <Button type="submit" variant="secondary">
              <span class="inline-flex items-center gap-1.5">
                <IconSearch class="size-4" />
                <span>Buscar</span>
              </span>
            </Button>
          </form>
        )
        : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number(thresholdInput.trim());
              setAppliedThreshold(
                Number.isInteger(parsed) && parsed >= 0 ? parsed : 5,
              );
            }}
            class="bg-surface border border-border rounded-panel p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div class="w-full sm:w-56">
              <TextField
                id="low-stock-threshold"
                label="Umbral mínimo de unidades"
                type="number"
                min="0"
                step="1"
                mono
                value={thresholdInput}
                onInput={setThresholdInput}
                helperText="Muestra variantes activas con stock menor a este valor"
              />
            </div>
            <Button type="submit" variant="secondary">
              Aplicar umbral
            </Button>
          </form>
        )}

      {/* Content */}
      {loading
        ? <LoadingSkeleton rows={5} label="Cargando inventario..." />
        : error
        ? (
          <ErrorState
            message={error.message}
            requestId={error.requestId}
            onRetry={reload}
          />
        )
        : tab === "catalog"
        ? products.length === 0
          ? (
            <EmptyState
              title="No se encontraron productos"
              description={appliedSearch
                ? `No hay coincidencias para "${appliedSearch}".`
                : "Agrega productos con sus variantes para que el asistente IA de Telegram pueda ofrecerlos y venderlos."}
              actionLabel={canManage ? "Agregar primer producto" : undefined}
              onAction={canManage ? () => setCreateOpen(true) : undefined}
            />
          )
          : (
            <div class="space-y-4">
              {products.map((product) => {
                const variants = product.variants ?? [];
                const totalStock = variants.reduce(
                  (sum, v) => sum + v.stock_quantity,
                  0,
                );
                const baseCents = parseDecimalToCents(product.base_price);

                return (
                  <article
                    key={product.id}
                    class="bg-surface border border-border rounded-panel overflow-hidden"
                  >
                    <div class="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border">
                      <div class="flex items-start gap-4 min-w-0">
                        {isSafeHttpUrl(product.image_url) && (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            width="64"
                            height="64"
                            referrerPolicy="no-referrer"
                            class="size-16 rounded-control object-cover border border-border shrink-0 bg-canvas"
                          />
                        )}
                        <div class="space-y-1 min-w-0">
                          <div class="flex flex-wrap items-center gap-3">
                            <h2 class="text-base font-semibold text-ink">
                              {product.name}
                            </h2>
                            <ProductStatusLabel status={product.status} />
                          </div>
                          <p class="text-xs text-ink-muted">
                            {product.category ?? "Sin categoría"} · Precio base:
                            {" "}
                            <span class="font-mono font-semibold text-ink tabular-nums">
                              {formatMoney(product.base_price, currency)}
                            </span>{" "}
                            · Stock total:{" "}
                            <span class="font-mono font-semibold text-ink tabular-nums">
                              {totalStock} u.
                            </span>
                          </p>
                          {product.description && (
                            <p class="text-sm text-ink-muted leading-relaxed">
                              {product.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div class="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openProductDetail(product.id)}
                        >
                          Ver ficha
                        </Button>
                        {canManage && (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={togglingId === product.id}
                            onClick={() => handleToggleProduct(product)}
                          >
                            {product.status === "active"
                              ? "Desactivar"
                              : "Activar"}
                          </Button>
                        )}
                      </div>
                    </div>

                    {variants.length === 0
                      ? (
                        <p class="px-5 py-4 text-xs text-ink-subtle">
                          Este producto no tiene variantes registradas.
                        </p>
                      )
                      : (
                        <div class="overflow-x-auto">
                          <table class="w-full text-left border-collapse">
                            <thead>
                              <tr class="border-b border-border bg-canvas text-xs font-medium text-ink-muted">
                                <th class="py-2.5 px-5">Variante / SKU</th>
                                <th class="py-2.5 px-4 text-right">
                                  Precio final
                                </th>
                                <th class="py-2.5 px-4 text-right">Stock</th>
                                {canManage && (
                                  <th class="py-2.5 px-5 text-right">
                                    Control de inventario
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody class="divide-y divide-border text-sm">
                              {variants.map((variant) => {
                                const finalCents = addCents(
                                  baseCents,
                                  parseDecimalToCents(variant.additional_price),
                                );
                                const attrs = [variant.size, variant.color]
                                  .filter(Boolean)
                                  .join(" · ");
                                return (
                                  <tr key={variant.id}>
                                    <td class="py-3 px-5">
                                      <p class="font-medium text-ink">
                                        {attrs || `Variante #${variant.id}`}
                                      </p>
                                      {variant.sku && (
                                        <p class="text-xs font-mono text-ink-subtle">
                                          SKU: {variant.sku}
                                        </p>
                                      )}
                                    </td>
                                    <td class="py-3 px-4 text-right font-mono tabular-nums text-ink whitespace-nowrap">
                                      {formatMoney(
                                        centsToApiDecimal(finalCents),
                                        currency,
                                      )}
                                    </td>
                                    <td
                                      class={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                                        variant.stock_quantity === 0
                                          ? "text-danger"
                                          : variant.stock_quantity < 5
                                          ? "text-warning"
                                          : "text-ink"
                                      }`}
                                    >
                                      {variant.stock_quantity} u.
                                    </td>
                                    {canManage && (
                                      <td class="py-3 px-5 text-right whitespace-nowrap">
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          onClick={() =>
                                            openStockModal(
                                              variant,
                                              product.name,
                                            )}
                                        >
                                          Ajustar stock
                                        </Button>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                  </article>
                );
              })}
            </div>
          )
        : lowStock.length === 0
        ? (
          <EmptyState
            title="Sin alertas de stock bajo"
            description={`No existen variantes de productos activos con menos de ${appliedThreshold} unidades disponibles.`}
          />
        )
        : (
          <div class="bg-surface border border-border rounded-panel overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-border bg-canvas text-xs font-medium text-ink-muted">
                    <th class="py-3 px-5">Producto</th>
                    <th class="py-3 px-4">Variante / SKU</th>
                    <th class="py-3 px-4 text-right">Stock actual</th>
                    {canManage && <th class="py-3 px-5 text-right">Acción</th>}
                  </tr>
                </thead>
                <tbody class="divide-y divide-border text-sm">
                  {lowStock.map((variant) => {
                    const pName = variant.product?.name ??
                      `Producto #${variant.product_id}`;
                    const attrs = [variant.size, variant.color, variant.sku]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <tr key={variant.id}>
                        <td class="py-3.5 px-5 font-medium text-ink">
                          {pName}
                        </td>
                        <td class="py-3.5 px-4 text-ink-muted">
                          {attrs || `Variante #${variant.id}`}
                        </td>
                        <td
                          class={`py-3.5 px-4 text-right font-mono font-semibold tabular-nums ${
                            variant.stock_quantity === 0
                              ? "text-danger"
                              : "text-warning"
                          }`}
                        >
                          {variant.stock_quantity} u.
                        </td>
                        {canManage && (
                          <td class="py-3.5 px-5 text-right whitespace-nowrap">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => openStockModal(variant, pName)}
                            >
                              Reponer stock
                            </Button>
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

      {/* Product Detail Modal */}
      <Modal
        open={detailLoading || detailProduct !== null}
        onClose={() => setDetailProduct(null)}
        title={detailProduct
          ? detailProduct.name
          : "Cargando detalle del producto..."}
        size="lg"
      >
        {detailLoading || !detailProduct
          ? <LoadingSkeleton rows={3} label="Consultando producto..." />
          : (
            <div class="space-y-4 text-sm">
              <div class="flex flex-wrap items-center gap-3">
                <ProductStatusLabel status={detailProduct.status} />
                <span class="text-xs text-ink-subtle font-mono">
                  ID #{detailProduct.id} · Actualizado{" "}
                  {formatDateTime(detailProduct.updated_at)}
                </span>
              </div>
              {detailProduct.description && (
                <p class="text-ink-muted leading-relaxed">
                  {detailProduct.description}
                </p>
              )}
              <dl class="grid grid-cols-2 gap-4 bg-canvas border border-border rounded-control p-4">
                <div>
                  <dt class="text-xs text-ink-muted">Precio base</dt>
                  <dd class="font-mono font-semibold tabular-nums text-ink">
                    {formatMoney(detailProduct.base_price, currency)}
                  </dd>
                </div>
                <div>
                  <dt class="text-xs text-ink-muted">Categoría</dt>
                  <dd class="font-medium text-ink">
                    {detailProduct.category ?? "Sin categoría"}
                  </dd>
                </div>
              </dl>
              <div class="space-y-2">
                <h3 class="text-xs font-semibold text-ink">
                  Variantes ({detailProduct.variants?.length ?? 0})
                </h3>
                {!detailProduct.variants || detailProduct.variants.length === 0
                  ? (
                    <p class="text-xs text-ink-subtle">
                      Sin variantes registradas.
                    </p>
                  )
                  : (
                    <ul class="divide-y divide-border border border-border rounded-control">
                      {detailProduct.variants.map((v) => (
                        <li
                          key={v.id}
                          class="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p class="font-medium text-ink">
                              {[v.size, v.color].filter(Boolean).join(" · ") ||
                                `Variante #${v.id}`}
                            </p>
                            <p class="text-xs text-ink-subtle font-mono">
                              SKU: {v.sku ?? "—"} · Extra:{" "}
                              {formatMoney(v.additional_price, currency)}
                            </p>
                          </div>
                          <span class="font-mono font-semibold tabular-nums">
                            {v.stock_quantity} u.
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            </div>
          )}
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal
        open={stockTarget !== null}
        onClose={() => !savingStock && setStockTarget(null)}
        title="Ajustar inventario de variante"
        description={stockTarget
          ? `${stockTarget.productName} · Stock actual: ${stockTarget.variant.stock_quantity} unidades`
          : undefined}
      >
        <form onSubmit={handleSaveStock} class="space-y-5">
          {stockError && (
            <FeedbackBanner
              tone="danger"
              message={stockError}
              onDismiss={() => setStockError(null)}
            />
          )}

          <div
            role="radiogroup"
            aria-label="Tipo de ajuste de stock"
            class="grid grid-cols-2 gap-2"
          >
            <button
              type="button"
              onClick={() => {
                setStockMode("relative");
                setStockError(null);
              }}
              class={`min-h-11 px-3 py-2 rounded-control border text-sm font-medium cursor-pointer transition-colors ${
                stockMode === "relative"
                  ? "bg-accent-soft border-accent text-accent"
                  : "bg-surface border-border-strong text-ink-muted hover:text-ink"
              }`}
            >
              Movimiento (+ / -)
            </button>
            <button
              type="button"
              onClick={() => {
                setStockMode("absolute");
                setStockError(null);
              }}
              class={`min-h-11 px-3 py-2 rounded-control border text-sm font-medium cursor-pointer transition-colors ${
                stockMode === "absolute"
                  ? "bg-accent-soft border-accent text-accent"
                  : "bg-surface border-border-strong text-ink-muted hover:text-ink"
              }`}
            >
              Fijar conteo exacto
            </button>
          </div>

          {stockMode === "relative"
            ? (
              <TextField
                id="stock-delta-input"
                label="Variación de stock (delta)"
                type="number"
                step="1"
                mono
                required
                placeholder="Ej. 10 para ingresar o -3 para merma"
                value={deltaInput}
                disabled={savingStock}
                onInput={setDeltaInput}
                helperText="Usa un entero positivo para sumar ingreso o negativo para descontar salida."
              />
            )
            : (
              <TextField
                id="stock-absolute-input"
                label="Cantidad total disponible"
                type="number"
                min="0"
                step="1"
                mono
                required
                placeholder="Ej. 0 para marcar agotado"
                value={absoluteInput}
                disabled={savingStock}
                onInput={setAbsoluteInput}
                helperText="Reemplaza el conteo exacto de la variante (permite 0)."
              />
            )}

          <div class="flex items-center justify-end gap-3 pt-2 border-t border-border">
            <Button
              variant="secondary"
              disabled={savingStock}
              onClick={() => setStockTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={savingStock}
              loadingText="Guardando..."
            >
              Guardar stock
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Product Modal */}
      <Modal
        open={createOpen}
        onClose={() => !creatingProd && setCreateOpen(false)}
        title="Nuevo producto en catálogo"
        description="Los precios usan punto decimal (ej. 220.50). El asistente de Telegram consultará inmediatamente este producto si está activo."
        size="lg"
      >
        <form onSubmit={handleCreateProduct} class="space-y-5">
          {createProdError && (
            <FeedbackBanner
              tone="danger"
              message={createProdError}
              onDismiss={() => setCreateProdError(null)}
            />
          )}

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              id="prod-name"
              label="Nombre del producto"
              required
              placeholder="Ej. Chompa Alpaca Premium"
              value={prodName}
              disabled={creatingProd}
              onInput={setProdName}
            />
            <TextField
              id="prod-category"
              label="Categoría (opcional)"
              placeholder="Ej. Abrigos"
              value={prodCategory}
              disabled={creatingProd}
              onInput={setProdCategory}
            />
          </div>

          <TextAreaField
            id="prod-description"
            label="Descripción (opcional)"
            rows={2}
            placeholder="Material, características y detalles que usará el asistente IA..."
            value={prodDescription}
            disabled={creatingProd}
            onInput={setProdDescription}
          />

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <TextField
              id="prod-base-price"
              label={`Precio base (${currency})`}
              inputMode="decimal"
              mono
              required
              placeholder="220.00"
              value={prodBasePrice}
              disabled={creatingProd}
              onInput={setProdBasePrice}
            />
            <SelectField
              id="prod-status"
              label="Estado inicial"
              value={prodStatus}
              disabled={creatingProd}
              onChange={(v) => setProdStatus(v as ProductStatus)}
            >
              <option value="active">Activo (visible a la IA)</option>
              <option value="inactive">Inactivo (oculto)</option>
            </SelectField>
            <TextField
              id="prod-image-url"
              label="URL de imagen (opcional)"
              type="url"
              placeholder="https://..."
              value={prodImageUrl}
              disabled={creatingProd}
              onInput={setProdImageUrl}
            />
          </div>

          <div class="space-y-3 pt-2 border-t border-border">
            <div class="flex items-center justify-between gap-2">
              <p class="text-sm font-medium text-ink">Variantes</p>
              <Button
                variant="secondary"
                size="sm"
                disabled={creatingProd}
                onClick={() =>
                  setProdVariants((prev) => [...prev, { ...EMPTY_VARIANT }])}
              >
                <span class="inline-flex items-center gap-1">
                  <IconPlus class="size-4" />
                  <span>Agregar variante</span>
                </span>
              </Button>
            </div>

            {prodVariants.map((v, idx) => (
              <div
                key={idx}
                class="bg-canvas border border-border rounded-control p-3.5 space-y-3"
              >
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold text-ink-muted">
                    Variante #{idx + 1}
                  </span>
                  {prodVariants.length > 1 && (
                    <button
                      type="button"
                      disabled={creatingProd}
                      onClick={() =>
                        setProdVariants((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )}
                      aria-label={`Quitar variante ${idx + 1}`}
                      class="inline-flex items-center justify-center size-9 rounded-control text-ink-muted hover:text-danger cursor-pointer"
                    >
                      <IconTrash class="size-4" />
                    </button>
                  )}
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <TextField
                    id={`var-sku-${idx}`}
                    label="SKU"
                    placeholder="CHOM-M"
                    mono
                    value={v.sku}
                    disabled={creatingProd}
                    onInput={(val) =>
                      setProdVariants((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, sku: val } : item
                        )
                      )}
                  />
                  <TextField
                    id={`var-size-${idx}`}
                    label="Talla"
                    placeholder="M"
                    value={v.size}
                    disabled={creatingProd}
                    onInput={(val) =>
                      setProdVariants((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, size: val } : item
                        )
                      )}
                  />
                  <TextField
                    id={`var-color-${idx}`}
                    label="Color"
                    placeholder="Gris"
                    value={v.color}
                    disabled={creatingProd}
                    onInput={(val) =>
                      setProdVariants((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, color: val } : item
                        )
                      )}
                  />
                  <TextField
                    id={`var-extra-${idx}`}
                    label="Extra"
                    inputMode="decimal"
                    mono
                    placeholder="0.00"
                    value={v.additional_price}
                    disabled={creatingProd}
                    onInput={(val) =>
                      setProdVariants((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, additional_price: val } : item
                        )
                      )}
                  />
                  <TextField
                    id={`var-stock-${idx}`}
                    label="Stock"
                    type="number"
                    min="0"
                    step="1"
                    mono
                    value={v.stock_quantity}
                    disabled={creatingProd}
                    onInput={(val) =>
                      setProdVariants((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, stock_quantity: val } : item
                        )
                      )}
                  />
                </div>
              </div>
            ))}
          </div>

          <div class="flex items-center justify-end gap-3 pt-2 border-t border-border">
            <Button
              variant="secondary"
              disabled={creatingProd}
              onClick={() => setCreateOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={creatingProd}
              loadingText="Guardando..."
            >
              Crear producto
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
