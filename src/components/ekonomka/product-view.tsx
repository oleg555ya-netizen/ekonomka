import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { priceBadges, priceBook, productLabel, suggestPrice, unitPrice } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { isInCart } from "@/lib/ekonomka/cart";
import { markFinished, markPlenty, mergeProducts, setTracked } from "@/lib/ekonomka/mutate";
import { toMinor } from "@/lib/ekonomka/money";
import { formatFullDate, formatMoney } from "@/lib/ekonomka/money";
import { forecastFor } from "@/lib/ekonomka/predict";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { stockDisplayUnit, stockFactUnit } from "@/lib/ekonomka/stock-unit";
import { dayWord, useT } from "@/lib/ekonomka/i18n";
import { setCartPane } from "@/lib/ekonomka/nav";
import { canUse } from "@/lib/ekonomka/upgrade";
import { BrandMark } from "./brand-mark";
import { BackButton, StatusPill, btnPrimary, btnSecondary } from "./ui";
import { useAddToCart } from "./use-add-to-cart";
import { useSheet } from "./sheet-context";

export function ProductView({ productId }: { productId: string }) {
  const t = useT();
  const { state, update } = useCart();
  const addPlanned = useAddToCart();
  const { open } = useSheet();
  const now = useMemo(() => Date.now(), [state]);
  const product = state.products.find((item) => item.id === productId);
  const [mergeId, setMergeId] = useState("");
  if (!product) {
    return (
      <main className="px-4 pt-6">
        <BrandMark />
        <p className="mt-2 font-bold">{t("product.gone")}</p>
        <BackButton fallback="/list" label={t("product.back")} onIntent={() => setCartPane("stock")} />
      </main>
    );
  }
  const forecast = forecastFor(state, product.id, now);
  const points = priceBook(state, product.id);
  const last = points[points.length - 1];
  const per = last ? unitPrice(last.paidBase, product, state.settings.unitSystem) : null;
  const badges = last ? priceBadges(state, product.id, now, last.paidBase, state.settings.currency) : { best: false, pricey: false };
  const chart = points.map((point) => ({
    label: formatFullDate(point.at, state.settings.region),
    price: Math.round(point.paidBase * 100) / 100,
  }));
  const others = state.products.filter((item) => item.id !== product.id);

  return (
    <main className="mx-auto grid w-full gap-4 overflow-x-hidden px-4 pt-4 pb-32 sm:px-6 md:px-8 lg:grid-cols-2">
      <BrandMark className="lg:col-span-2" />
      <BackButton fallback="/list" label={t("product.back")} className="lg:col-span-2" onIntent={() => setCartPane("stock")} />
      <div>
        <p className="text-sm font-bold tracking-wide text-muted uppercase">{product.brand}</p>
        <h1 className="font-display text-4xl leading-none">{productLabel(product, t)}</h1>
      </div>
      {forecast ? <StatusPill status={forecast.status} /> : null}
      <p className="text-sm text-muted">
        {forecast?.coldStart
          ? t("product.cold")
          : forecast
            ? t("product.used", {
                pct: Math.round(forecast.ratio * 100),
                days: Math.max(0, forecast.daysLeft),
                dayword: dayWord(forecast.daysLeft, t),
              })
            : ""}
      </p>
      {per ? (
        <p className="font-bold">
          {t("product.lastUnit", { price: formatMoney(per.value, state.settings.currency), per: t(`unit.${per.per}`) })}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {badges.best ? <span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-bold text-primary">{t("deals.best")}</span> : null}
        {badges.pricey ? <span className="rounded-full bg-alert-soft px-3 py-1 text-sm font-bold text-alert">{t("product.pricey")}</span> : null}
      </div>
      <section className="rounded-card bg-card p-3 shadow-card">
        <h2 className="font-display text-2xl">{t("product.book")}</h2>
        {chart.length < 2 ? (
          <p className="mt-2 text-sm text-muted">{t("product.needMore")}</p>
        ) : !canUse(state, "priceHistory") ? (
          <button type="button" className="tap mt-3" onClick={() => open({ id: "pro" })}>
            {t("pro.history")}
          </button>
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart}>
                <CartesianGrid stroke="var(--color-line)" vertical={false} />
                <XAxis dataKey="label" hide />
                <YAxis hide />
                <Tooltip formatter={(value) => formatMoney(Number(value), state.settings.currency)} />
                <Line type="monotone" dataKey="price" stroke="var(--color-primary)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {canUse(state, "priceHistory") && points.length ? (
          <ul className="mt-3 grid gap-2">
            {[...points].reverse().map((point) => {
              const shop = state.stores.find((store) => store.id === point.storeId)?.name;
              return (
                <li key={`${point.storeId}-${point.at}`} className="flex min-w-0 items-start justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="block break-words font-bold">{shop ?? t("common.shop")}</span>
                    <span className="text-muted">{formatFullDate(point.at, state.settings.region)}</span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums">{formatMoney(point.paidBase, state.settings.currency)}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
      <div className="grid grid-cols-2 gap-2">
        {isInCart(state, { productId: product.id, unit: stockDisplayUnit(state, product) }, true, true) ? (
          <Link to="/list" className={btnPrimary} onClick={() => setCartPane("list")}>{t("home.openCart")}</Link>
        ) : (
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              const suggestion = suggestPrice(state, product.id);
              const paidMinor = Number.isFinite(suggestion.paid) && suggestion.paid > 0 ? toMinor(suggestion.paid, state.settings.currency) : null;
              const regularMinor = suggestion.regular != null && Number.isFinite(suggestion.regular) && suggestion.regular > 0 ? toMinor(suggestion.regular, state.settings.currency) : null;
              addPlanned({
                productId: product.id,
                quantity: 1,
                paidMinor,
                priceUnset: paidMinor == null,
                regularMinor,
                reason: forecast?.status === "empty" || forecast?.status === "running_low" ? "prediction" : "manual",
                unit: stockFactUnit(state, product),
                categoryId: categoryForLine({ productId: product.id }, product.categoryId),
              }, t("product.added"));
            }}
          >
            {t("product.add")}
          </button>
        )}
        <button type="button" className={btnSecondary} onClick={() => update((current) => setTracked(current, product.id, !product.tracked))}>
          {product.tracked ? t("product.stop") : t("product.track")}
        </button>
        <button type="button" className={btnSecondary} onClick={() => update((current) => markPlenty(current, product.id))}>
          {t("product.plenty")}
        </button>
        <button type="button" className={btnSecondary} onClick={() => update((current) => markFinished(current, product.id, Date.now()))}>
          {t("product.finished")}
        </button>
      </div>
      {others.length ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!mergeId) return;
            update((current) => mergeProducts(current, product.id, mergeId));
            toast(t("product.merged"));
          }}
        >
          <label className="grid gap-1 text-sm font-semibold">
            {t("product.mergeLabel")}
            <select className="h-12 rounded-2xl border border-line bg-card px-3" value={mergeId} onChange={(event) => setMergeId(event.target.value)}>
              <option value="">{t("product.choose")}</option>
              {others.map((item) => (
                <option key={item.id} value={item.id}>
                  {productLabel(item, t)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={btnSecondary}>
            {t("product.merge")}
          </button>
        </form>
      ) : null}
    </main>
  );
}
