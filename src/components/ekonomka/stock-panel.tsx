import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { productLabel, suggestPrice } from "@/lib/ekonomka/analytics";
import { isInCart } from "@/lib/ekonomka/cart";
import { useCart } from "@/lib/ekonomka/context";
import { useT } from "@/lib/ekonomka/i18n";
import { toMinor } from "@/lib/ekonomka/money";
import { removeStockProduct } from "@/lib/ekonomka/mutate";
import { purchasesOf } from "@/lib/ekonomka/predict";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { runningLowItems, stockCatalog } from "@/lib/ekonomka/running-low";
import { canUse } from "@/lib/ekonomka/upgrade";
import type { StockStatus } from "@/lib/ekonomka/types";
import { shownQty } from "./qty-pill";
import { ProductMark } from "./product-mark";
import { StatusPill, buzz } from "./ui";
import { useAddToCart } from "./use-add-to-cart";

const ADD_BUTTON =
  "inline-flex h-11 min-w-0 flex-1 items-center justify-center rounded-full bg-accent px-3 text-center text-sm font-bold text-paper";
const FILTER_BUTTON =
  "inline-flex h-11 w-full min-w-0 items-center justify-center whitespace-nowrap rounded-full border px-1 text-center text-xs font-bold leading-none";

function stockStatus(product: { depletedAt: string | null }, forecast: { status: StockStatus } | null | undefined): StockStatus | "empty" {
  if (product.depletedAt) return "empty";
  return forecast?.status ?? "untracked";
}

export function StockPanel() {
  const { state, update, replace } = useCart();
  const addPlanned = useAddToCart();
  const now = useMemo(() => Date.now(), [state]);
  const [filter, setFilter] = useState<"all" | StockStatus>("all");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  function applySearch(next = draft) {
    setQuery(next.trim());
  }
  const t = useT();
  const lowIds = useMemo(() => new Set(runningLowItems(state, now).map((item) => item.product.id)), [state, now]);
  const catalog = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return stockCatalog(state, now).filter(({ product }) => {
      if (!needle) return true;
      const label = productLabel(product, t);
      return label.toLowerCase().includes(needle) || product.name.toLowerCase().includes(needle);
    });
  }, [state, now, query, t]);
  const rows = catalog.filter(({ product, forecast }) => {
    if (filter === "all") return true;
    if (filter === "running_low") return lowIds.has(product.id);
    return stockStatus(product, forecast) === filter;
  });
  const counts = {
    all: catalog.length,
    running_low: catalog.filter((item) => lowIds.has(item.product.id)).length,
    empty: catalog.filter(({ product, forecast }) => stockStatus(product, forecast) === "empty").length,
    in_stock: catalog.filter(({ product, forecast }) => stockStatus(product, forecast) === "in_stock").length,
    untracked: catalog.filter(({ product, forecast }) => stockStatus(product, forecast) === "untracked").length,
  };
  function removeProduct(productId: string) {
    const before = state;
    update((current) => removeStockProduct(current, productId));
    buzz();
    toast(t("wallet.removedStock"), {
      action: { label: t("home.undo"), onClick: () => replace(before) },
    });
  }
  function addProduct(productId: string) {
    const product = state.products.find((entry) => entry.id === productId);
    if (!product) return;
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
    <section className="grid min-w-0 gap-3">
      <form
        className="flex min-w-0 items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          applySearch();
        }}
      >
        <input
          className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-card px-3 text-base"
          placeholder={t("wallet.search")}
          value={draft}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            if (!next.trim()) applySearch("");
          }}
        />
        <button
          type="submit"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-paper"
          aria-label={t("wallet.search")}
        >
          <Search className="size-5" aria-hidden />
        </button>
      </form>
      <div className="grid min-w-0 gap-2">
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1.25fr)_minmax(0,1.1fr)] gap-2">
          {(["all", "running_low", "empty"] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={`${FILTER_BUTTON} ${filter === item ? "border-primary bg-primary text-paper" : "border-primary bg-primary-soft text-ink"}`}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {item === "all" ? t("common.all") : item === "running_low" ? t("wallet.running") : t("wallet.buy")} ({counts[item]})
            </button>
          ))}
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2">
          {(["in_stock", "untracked"] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={`${FILTER_BUTTON} ${filter === item ? "border-primary bg-primary text-paper" : "border-primary bg-primary-soft text-ink"}`}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {item === "in_stock" ? t("wallet.inStock") : t("wallet.off")} ({counts[item]})
            </button>
          ))}
        </div>
      </div>
      <ul className="grid items-stretch gap-2 md:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ product, forecast }) => {
          const name = productLabel(product, t);
          const status = stockStatus(product, forecast);
          const planned = isInCart(state, { productId: product.id, unit: product.unit }, true, true);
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
            <li key={product.id} className="flex h-full min-h-20 min-w-0 flex-col gap-2 rounded-card bg-card p-3 shadow-card">
              <Link to="/pantry/$productId" params={{ productId: product.id }} className="flex min-w-0 items-start gap-3">
                <ProductMark product={product} name={name} />
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="block min-w-0 break-words font-bold leading-snug">{name}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    {forecast && product.categoryId === "pet" && !canUse(state, "petForecast") ? (
                      <span className="text-sm font-bold text-primary">{t("pro.locked")}</span>
                    ) : (
                      <StatusPill status={status === "empty" ? "empty" : forecast?.status ?? "untracked"} />
                    )}
                    {planned ? <span className="inline-flex rounded-full bg-primary-soft px-2.5 py-1 text-sm font-bold text-primary">{t("list.inCart")}</span> : null}
                    <span className="min-w-0 whitespace-nowrap text-sm leading-snug text-muted">{meta}</span>
                  </span>
                </span>
              </Link>
              <div className="mt-auto flex h-11 min-w-0 items-stretch gap-2">
                <button type="button" className={ADD_BUTTON} onClick={() => addProduct(product.id)}>
                  {t("list.addLine")}
                </button>
                <button
                  type="button"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-paper text-ink"
                  aria-label={`${t("common.remove")} ${name}`}
                  onClick={() => removeProduct(product.id)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length === 0 ? <p className="text-sm text-muted">{t("wallet.emptyFilter")}</p> : null}
    </section>
  );
}
