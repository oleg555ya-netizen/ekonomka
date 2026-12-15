import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { onShoppingList, productLabel, suggestPrice } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { round2 } from "@/lib/ekonomka/ids";
import { useT } from "@/lib/ekonomka/i18n";
import { addToList } from "@/lib/ekonomka/mutate";
import { forecastFor, purchasesOf } from "@/lib/ekonomka/predict";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { canUse } from "@/lib/ekonomka/upgrade";
import type { StockStatus } from "@/lib/ekonomka/types";
import { StatusPill, StoreMark, buzz, chipOff, chipOn } from "./ui";

export function StockPanel() {
  const { state, update } = useCart();
  const now = useMemo(() => Date.now(), [state]);
  const [filter, setFilter] = useState<"all" | StockStatus>("all");
  const [query, setQuery] = useState("");
  const t = useT();
  const rows = state.products
    .map((product) => ({ product, forecast: forecastFor(state, product.id, now) }))
    .filter(({ product, forecast }) => {
      const label = productLabel(product, t);
      if (query && !label.toLowerCase().includes(query.toLowerCase()) && !product.name.toLowerCase().includes(query.toLowerCase())) return false;
      if (filter === "all") return true;
      if (product.depletedAt) return filter === "empty";
      return forecast?.status === filter;
    })
    .sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0));
  function addProduct(productId: string) {
    const product = state.products.find((entry) => entry.id === productId);
    const suggestion = suggestPrice(state, productId);
    const last = purchasesOf(state, productId).at(-1);
    const price = Number.isFinite(suggestion.paid) ? suggestion.paid : 0;
    const known = price > 0;
    update((current) =>
      addToList(current, {
        productId,
        catalogId: product?.catalogId,
        quantity: last && last.qty > 0 ? round2(last.qty) : 1,
        paidUnit: known ? price : 0,
        priceUnset: !known,
        regularUnit: suggestion.regular,
        storeId: last?.storeId,
        reason: "prediction",
        unit: product?.unit,
        categoryId: categoryForLine({ productId, catalogId: product?.catalogId }, product?.categoryId),
      }),
    );
    buzz();
    const name = product ? productLabel(product, t) : "";
    toast(name ? t("list.filledOne", { name }) : t("home.added"));
  }
  return (
    <section className="grid gap-3">
      <input className="h-12 rounded-2xl border border-line bg-card px-3 text-base" placeholder={t("wallet.search")} value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="flex gap-2 overflow-x-auto">
        {(["all", "running_low", "empty", "in_stock", "untracked"] as const).map((item) => (
          <button key={item} type="button" className={`${filter === item ? chipOn : chipOff} shrink-0`} aria-pressed={filter === item} onClick={() => setFilter(item)}>
            {item === "all" ? t("common.all") : item === "running_low" ? t("wallet.running") : item === "empty" ? t("wallet.buy") : item === "in_stock" ? t("wallet.inStock") : t("wallet.off")}
          </button>
        ))}
      </div>
      <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ product, forecast }) => {
          const name = productLabel(product, t);
          const canPlan = Boolean(product.depletedAt) || forecast?.status === "running_low" || forecast?.status === "empty";
          const planned = onShoppingList(state, product.id);
          const last = purchasesOf(state, product.id).at(-1);
          const left = forecast?.status === "empty" || product.depletedAt
            ? 0
            : last && last.qty > 0 && Number.isFinite(forecast?.ratio)
              ? round2(Math.max(0, last.qty * (1 - Math.min(Math.max(forecast?.ratio ?? 0, 0), 1))))
              : null;
          const meta = left != null && (forecast?.status === "empty" || product.depletedAt || left > 0)
            ? `${left} ${t(`unit.${product.unit}`)}`
            : t("wallet.purchases", { count: forecast?.purchaseCount ?? 0 });
          return (
            <li key={product.id} className="flex items-center gap-2 rounded-card bg-card p-3 shadow-card">
              <Link to="/pantry/$productId" params={{ productId: product.id }} className="flex min-w-0 flex-1 items-center gap-3">
                <StoreMark name={name} tone="mist" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-bold">{name}</span>
                  <span className="block break-words text-sm leading-snug text-muted">{meta}</span>
                </span>
                {forecast && product.categoryId === "pet" && !canUse(state, "petForecast") ? (
                  <span className="text-sm font-bold text-primary">{t("pro.locked")}</span>
                ) : forecast ? (
                  <StatusPill status={forecast.status} />
                ) : null}
              </Link>
              {canPlan && !planned ? (
                <button type="button" role="checkbox" aria-checked={false} aria-label={`${t("common.add")} ${name}`} onClick={() => addProduct(product.id)} className="grid size-11 shrink-0 place-items-center">
                  <span aria-hidden="true" className="size-6 rounded-md border-2 border-primary bg-card" />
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
