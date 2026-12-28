import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { inPantry, isStockProduct, productLabel, suggestPrice } from "@/lib/ekonomka/analytics";
import { isInCart } from "@/lib/ekonomka/cart";
import { useCart } from "@/lib/ekonomka/context";
import { useT } from "@/lib/ekonomka/i18n";
import { toMinor } from "@/lib/ekonomka/money";
import { forecastFor, purchasesOf } from "@/lib/ekonomka/predict";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { canUse } from "@/lib/ekonomka/upgrade";
import type { StockStatus } from "@/lib/ekonomka/types";
import { shownQty } from "./qty-pill";
import { StatusPill, StoreMark, chipOff, chipOn } from "./ui";
import { useAddToCart } from "./use-add-to-cart";

function stockStatus(product: { depletedAt: string | null }, forecast: { status: StockStatus } | null | undefined): StockStatus | "empty" {
  if (product.depletedAt) return "empty";
  return forecast?.status ?? "untracked";
}

export function StockPanel() {
  const { state } = useCart();
  const addPlanned = useAddToCart();
  const now = useMemo(() => Date.now(), [state]);
  const [filter, setFilter] = useState<"all" | StockStatus>("all");
  const [query, setQuery] = useState("");
  const t = useT();
  const catalog = state.products
    .filter((product) => isStockProduct(state, product) && inPantry(state, product))
    .map((product) => ({ product, forecast: forecastFor(state, product.id, now) }))
    .filter(({ product }) => {
      const label = productLabel(product, t);
      if (query && !label.toLowerCase().includes(query.toLowerCase()) && !product.name.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  const rows = catalog
    .filter(({ product, forecast }) => filter === "all" || stockStatus(product, forecast) === filter)
    .sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0));
  const counts = {
    all: catalog.length,
    running_low: catalog.filter(({ product, forecast }) => stockStatus(product, forecast) === "running_low").length,
    empty: catalog.filter(({ product, forecast }) => stockStatus(product, forecast) === "empty").length,
    in_stock: catalog.filter(({ product, forecast }) => stockStatus(product, forecast) === "in_stock").length,
    untracked: catalog.filter(({ product, forecast }) => stockStatus(product, forecast) === "untracked").length,
  };
  function addProduct(productId: string) {
    const product = state.products.find((entry) => entry.id === productId);
    if (!product || isInCart(state, { productId, unit: product.unit }, true)) return;
    const suggestion = suggestPrice(state, productId);
    const last = purchasesOf(state, productId).at(-1);
    const currency = state.settings.currency;
    const paidMinor = Number.isFinite(suggestion.paid) && suggestion.paid > 0 ? toMinor(suggestion.paid, currency) : null;
    const regularMinor = suggestion.regular != null && Number.isFinite(suggestion.regular) && suggestion.regular > 0 ? toMinor(suggestion.regular, currency) : null;
    const name = productLabel(product, t);
    addPlanned({
      productId,
      catalogId: product.catalogId,
      quantity: last && last.qty > 0 ? last.qty : 1,
      paidMinor,
      priceUnset: paidMinor == null,
      regularMinor,
      storeId: last?.storeId,
      reason: "prediction",
      unit: product.unit,
      categoryId: categoryForLine({ productId, catalogId: product.catalogId }, product.categoryId),
    }, name ? t("list.filledOne", { name }) : t("home.added"));
  }
  return (
    <section className="grid gap-3">
      <input className="h-12 rounded-2xl border border-line bg-card px-3 text-base" placeholder={t("wallet.search")} value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="flex min-w-0 flex-wrap gap-2">
        {(["all", "running_low", "empty", "in_stock", "untracked"] as const).map((item) => (
          <button key={item} type="button" className={`${filter === item ? chipOn : chipOff} whitespace-nowrap`} aria-pressed={filter === item} onClick={() => setFilter(item)}>
            {item === "all" ? t("common.all") : item === "running_low" ? t("wallet.running") : item === "empty" ? t("wallet.buy") : item === "in_stock" ? t("wallet.inStock") : t("wallet.off")} ({counts[item]})
          </button>
        ))}
      </div>
      <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ product, forecast }) => {
          const name = productLabel(product, t);
          const status = stockStatus(product, forecast);
          const canPlan = status === "empty" || status === "running_low";
          const planned = isInCart(state, { productId: product.id, unit: product.unit }, true);
          const last = purchasesOf(state, product.id).at(-1);
          const left = forecast?.status === "empty" || product.depletedAt
            ? 0
            : last && last.qty > 0 && Number.isFinite(forecast?.ratio)
              ? Math.max(0, last.qty * (1 - Math.min(Math.max(forecast?.ratio ?? 0, 0), 1)))
              : null;
          const meta = left != null && (forecast?.status === "empty" || product.depletedAt || left > 0)
            ? `${shownQty(left)} ${t(`unit.${product.unit}`)}`
            : t("wallet.purchases", { count: forecast?.purchaseCount ?? 0 });
          return (
            <li key={product.id} className="grid min-h-20 min-w-0 gap-2 rounded-card bg-card p-3 shadow-card">
              <Link to="/pantry/$productId" params={{ productId: product.id }} className="flex min-w-0 items-start gap-3">
                <StoreMark name={name} tone="mist" product />
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="block min-w-0 break-words font-bold leading-snug">{name}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    {forecast && product.categoryId === "pet" && !canUse(state, "petForecast") ? (
                      <span className="text-sm font-bold text-primary">{t("pro.locked")}</span>
                    ) : (
                      <StatusPill status={status === "empty" ? "empty" : forecast?.status ?? "untracked"} />
                    )}
                    <span className="min-w-0 break-words text-sm leading-snug text-muted">{meta}</span>
                  </span>
                </span>
              </Link>
              {canPlan && !planned ? (
                <button type="button" className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-accent px-3 text-sm font-bold text-paper" onClick={() => addProduct(product.id)}>
                  {t("list.addLine")}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {rows.length === 0 ? <p className="text-sm text-muted">{t("wallet.emptyFilter")}</p> : null}
    </section>
  );
}
