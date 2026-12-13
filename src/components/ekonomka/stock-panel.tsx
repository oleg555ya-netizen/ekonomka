import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { productLabel } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { useT } from "@/lib/ekonomka/i18n";
import { forecastFor } from "@/lib/ekonomka/predict";
import { canUse } from "@/lib/ekonomka/upgrade";
import type { StockStatus } from "@/lib/ekonomka/types";
import { StatusPill, StoreMark, chipOff, chipOn } from "./ui";

export function StockPanel() {
  const { state } = useCart();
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
      return forecast?.status === filter;
    })
    .sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0));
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
        {rows.map(({ product, forecast }) => (
          <li key={product.id}>
            <Link to="/pantry/$productId" params={{ productId: product.id }} className="flex items-center gap-3 rounded-card bg-card p-3 shadow-card">
              <StoreMark name={productLabel(product, t)} tone="mist" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{productLabel(product, t)}</span>
                <span className="block text-sm leading-snug text-muted">{forecast?.coldStart || forecast?.status === "insufficient" ? t("status.insufficient") : t("wallet.purchases", { count: forecast?.purchaseCount ?? 0 })}</span>
              </span>
              {forecast && product.categoryId === "pet" && !canUse(state, "petForecast") ? (
                <span className="text-sm font-bold text-primary">{t("pro.locked")}</span>
              ) : forecast ? (
                <StatusPill status={forecast.status} />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p className="text-sm text-muted">{t("wallet.emptyFilter")}</p> : null}
    </section>
  );
}
