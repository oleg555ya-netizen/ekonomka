import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Settings, CalendarDays, ChevronDown } from "lucide-react";
import { AccountChip } from "./account-chip";
import { toast } from "sonner";
import { activeDeals, budgetSnapshot, dealScore, dealToBase, inPantry, nearby, onShoppingList, productLabel, suggestPrice } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { round2 } from "@/lib/ekonomka/ids";
import { acceptRollover, addToList, declineRollover } from "@/lib/ekonomka/mutate";
import { formatDate, formatMoney, formatNearbyDistance, prefersMetricDistance } from "@/lib/ekonomka/money";
import { forecastFor, purchasesOf } from "@/lib/ekonomka/predict";
import { getLanguage, localizeCity, useT } from "@/lib/ekonomka/i18n";
import { canUse } from "@/lib/ekonomka/upgrade";
import { displayCity } from "@/lib/ekonomka/catalog";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { armRadar, setCartPane, setDealsView } from "@/lib/ekonomka/nav";
import { useSheet } from "./sheet-context";
import { Cash, StatusPill, StoreMark, buzz } from "./ui";

function periodLabel(span: 1 | 3 | 6 | 12 | "custom", daysTotal: number) {
  if (span === "custom") return "cal.span.custom";
  const bounds = { 1: [28, 31], 3: [89, 92], 6: [181, 184], 12: [365, 366] } as const;
  const [min, max] = bounds[span];
  if (daysTotal < min || daysTotal > max) return "cal.span.custom";
  return `cal.span.${span}`;
}

export function HomeView() {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const now = useMemo(() => Date.now(), [state]);
  const snap = budgetSnapshot(state, now);
  const scale = Math.max(snap.total, snap.spent + snap.cart, 1);
  const hasOwnStock = state.products.some((product) => inPantry(state, product));
  const inCart = (productId: string) => onShoppingList(state, productId);
  const due = (product: { id: string; depletedAt: string | null }, forecast: ReturnType<typeof forecastFor>) => {
    if (product.depletedAt) return true;
    if (!forecast || forecast.coldStart || forecast.status === "insufficient" || forecast.status === "untracked") return false;
    return forecast.status === "running_low" || forecast.status === "empty";
  };
  const low = useMemo(
    () =>
      state.products
        .filter((product) => inPantry(state, product))
        .map((product) => ({ product, forecast: forecastFor(state, product.id, now) }))
        .filter((item) => due(item.product, item.forecast))
        .filter((item) => !inCart(item.product.id))
        .sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0)),
    [state, now],
  );
  const lowWaiting = useMemo(
    () =>
      state.products.some((product) => {
        if (!inPantry(state, product) || !inCart(product.id)) return false;
        const forecast = forecastFor(state, product.id, now);
        return due(product, forecast);
      }),
    [state, now],
  );
  const deals = useMemo(
    () =>
      activeDeals(state, now)
        .filter((deal) => !onShoppingList(state, deal.productId))
        .map((deal) => ({ deal, score: dealScore(state, deal, now) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 4),
    [state, now],
  );
  const dealsWaiting = useMemo(() => activeDeals(state, now).some((deal) => onShoppingList(state, deal.productId)), [state, now]);
  const needsHistory = useMemo(
    () =>
      hasOwnStock &&
      low.length === 0 &&
      !lowWaiting &&
      state.products.some((product) => {
        if (!inPantry(state, product) || product.depletedAt) return false;
        const forecast = forecastFor(state, product.id, now);
        return Boolean(forecast && (forecast.coldStart || forecast.status === "insufficient"));
      }),
    [state, now, hasOwnStock, low.length, lowWaiting],
  );
  const near = useMemo(() => nearby(state, state.settings.radiusMeters / 1000).slice(0, 3), [state]);
  const dealCount = (storeId: string) => activeDeals(state, now).filter((deal) => deal.storeId === storeId).length;

  function addProduct(productId: string, reason: "prediction" | "discount", storeId?: string, paid?: number, regular?: number | null) {
    const product = state.products.find((entry) => entry.id === productId);
    const suggestion = suggestPrice(state, productId);
    const last = reason === "prediction" ? purchasesOf(state, productId).at(-1) : undefined;
    const price = Number.isFinite(paid ?? suggestion.paid) ? (paid ?? suggestion.paid) : 0;
    const known = price > 0;
    update((current) =>
      addToList(current, {
        productId,
        catalogId: product?.catalogId,
        quantity: last && last.qty > 0 ? round2(last.qty) : 1,
        paidUnit: known ? price : 0,
        priceUnset: paid == null && !known,
        regularUnit: regular === undefined ? suggestion.regular : regular,
        storeId: storeId ?? last?.storeId,
        reason,
        unit: product?.unit,
        categoryId: categoryForLine({ productId, catalogId: product?.catalogId }, product?.categoryId),
      }),
    );
    buzz();
    const name = product ? productLabel(product, t) : "";
    toast(name ? t("list.filledOne", { name }) : t("home.added"));
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-full gap-4 overflow-x-hidden px-4 pt-3 pb-28 sm:px-6 md:px-8 md:pt-4">
      <header className="grid gap-2">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-wide text-primary uppercase">Ekonomka</p>
          <h1 className="font-display text-2xl leading-tight sm:text-3xl">{t("home.today")}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <AccountChip />
          <Link to="/settings" aria-label={t("common.settings")} className="grid size-11 shrink-0 place-items-center rounded-full border border-primary bg-primary-soft text-ink">
            <Settings className="size-5" />
          </Link>
        </div>
      </div>
      <div className="flex w-full min-w-0 flex-wrap gap-2">
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary bg-primary-soft px-4 text-sm font-bold text-ink" onClick={() => open({ id: "currency" })}>
          {state.settings.currency}
          <ChevronDown className="size-4 text-muted" aria-hidden />
        </button>
        <button type="button" className="inline-flex min-h-11 min-w-0 flex-1 basis-40 items-center gap-2 rounded-full border border-primary bg-primary-soft px-4 text-left text-sm font-bold text-ink" onClick={() => open({ id: "calendar" })}>
          <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="min-w-0 break-words">{formatDate(snap.start, state.settings.region)} – {formatDate(snap.end, state.settings.region)}</span>
          <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      </div>
      </header>

      {state.settings.rolloverPending && state.settings.rolloverOffer > 0 ? (
        <section className="rounded-card bg-accent-soft p-4">
          <p className="font-bold">{t("home.lastLeft", { amount: formatMoney(state.settings.rolloverOffer, state.settings.currency) })}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="h-11 rounded-full bg-ink font-bold text-paper" onClick={() => update(acceptRollover)}>
              {t("home.carry")}
            </button>
            <button type="button" className="h-11 rounded-full border border-primary bg-primary-soft font-bold text-ink" onClick={() => update(declineRollover)}>
              {t("home.fresh")}
            </button>
          </div>
        </section>
      ) : null}

      {snap.daysLeft === 1 ? (
        <section className="rounded-card bg-card p-4 shadow-card">
          <p className="font-bold">{t("home.closes")}</p>
          <p className="text-sm text-muted">
            {t("home.budgetAria", {
              total: formatMoney(snap.total, state.settings.currency),
              spent: formatMoney(snap.spent, state.settings.currency),
              saved: formatMoney(snap.saved, state.settings.currency),
            })}
          </p>
        </section>
      ) : null}

      <div className="grid min-w-0 max-w-full grid-cols-1 gap-4 md:grid-cols-2">
      <section className="min-w-0 rounded-card bg-card p-4 shadow-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-muted">{t("home.live")}</p>
            <button type="button" className="max-w-full text-left font-display text-3xl leading-none break-words" onClick={() => open({ id: "budget" })}>
              {formatMoney(snap.total, state.settings.currency)}
            </button>
            <p className="mt-1 text-sm font-bold text-muted">{t(periodLabel(state.settings.budgetSpan ?? 1, snap.daysTotal))}</p>
          </div>
          <p className={`max-w-full text-right text-sm font-bold break-words ${snap.available < 0 ? "text-alert" : "text-primary"}`}>
            {snap.available < 0
              ? t("home.overBy", { amount: formatMoney(Math.abs(snap.available), state.settings.currency) })
              : t("home.freeAmount", { amount: formatMoney(snap.available, state.settings.currency) })}
          </p>
        </div>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-line">
          <span className="bg-ink" style={{ width: `${(snap.spent / scale) * 100}%` }} />
          <span className="bg-accent" style={{ width: `${(snap.cart / scale) * 100}%` }} />
        </div>
        <div className="mt-3 grid gap-2 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 font-bold text-pretty text-muted">{t("home.spentHint")}</p>
            <p className="shrink-0 font-sans font-bold tabular-nums">{formatMoney(snap.spent, state.settings.currency)}</p>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 font-bold text-pretty text-muted">{t("home.cartHint")}</p>
            <p className="shrink-0 font-sans font-bold tabular-nums">{formatMoney(snap.cart, state.settings.currency)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-snug">
          <span className="block">{t(snap.daysLeft === 1 ? "home.dayLeftShort" : "home.daysLeftShort", { count: snap.daysLeft })}</span>
          <span className="block">{t("home.perDay", { amount: formatMoney(snap.daily, state.settings.currency) })}</span>
        </p>
      </section>

      <section className="rounded-card bg-primary-soft p-4">
        <p className="text-sm font-bold text-primary">{t("home.savedTitle")}</p>
        <p className="font-display text-3xl">{formatMoney(snap.saved + state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
        <p className="text-sm text-muted">{t("home.closed")} {formatMoney(state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
      </section>
      </div>

      <div className="grid min-w-0 max-w-full grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">{t("home.runningLow")}</h2>
          <Link to="/list" className="tap" onClick={() => setCartPane("stock")}>
            {t("home.pantry")}
          </Link>
        </div>
        <div className="flex w-full min-w-0 max-w-full gap-2 overflow-x-auto pb-1 md:grid md:grid-cols-2 md:overflow-visible lg:grid-cols-3">
          {hasOwnStock ? null : <p className="text-sm text-muted">{t("home.emptyStock")}</p>}
          {hasOwnStock && low.length === 0 ? <p className="text-sm text-pretty text-muted">{t(needsHistory ? "status.insufficient" : lowWaiting ? "home.lowInCart" : "home.nothingLow")}</p> : null}
          {low.map(({ product, forecast }) => (
            <article key={product.id} className="w-40 shrink-0 rounded-card bg-card px-3 py-2 shadow-card md:w-auto">
              <Link to="/pantry/$productId" params={{ productId: product.id }} className="font-bold text-primary underline decoration-primary underline-offset-2">
                {productLabel(product, t)}
              </Link>
              <div className="mt-1">
                {product.categoryId === "pet" && !canUse(state, "petForecast") ? (
                  <button type="button" className="tap mt-1" onClick={() => open({ id: "pro" })}>
                    {t("pro.forecast")}
                  </button>
                ) : (
                  <StatusPill status={forecast!.status} />
                )}
              </div>
              <p className="mt-1 text-sm text-muted">
                {t(Math.max(0, forecast!.daysLeft) === 0 ? "home.daysLeftNone" : Math.max(0, forecast!.daysLeft) === 1 ? "home.dayLeftShort" : "home.daysLeftShort", { count: Math.max(0, forecast!.daysLeft) })}
              </p>
              <button type="button" className="mt-2 h-9 rounded-full bg-primary px-3 text-sm font-bold text-paper" onClick={() => addProduct(product.id, "prediction")}>
                {t("common.add")}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">{t("home.dealsForYou")}</h2>
          <Link to="/list" className="tap" onClick={() => { setCartPane("deals"); setDealsView("list"); }}>
            {t("common.all")}
          </Link>
        </div>
        <div className="grid min-w-0 max-w-full grid-cols-1 gap-2 md:grid-cols-2">
          {deals.length === 0 && dealsWaiting ? <p className="text-sm text-muted">{t("home.alreadyCart")}</p> : null}
          {deals.map(({ deal }) => {
            const store = state.stores.find((item) => item.id === deal.storeId);
            const prices = dealToBase(deal, state.settings.currency);
            return (
              <article key={deal.id} className="flex items-center gap-3 rounded-card bg-card p-3 shadow-card">
                <StoreMark name={store?.name ?? t("common.shop")} tone="mist" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{t(`item.${deal.productId}`) === `item.${deal.productId}` ? deal.title : t(`item.${deal.productId}`)}</p>
                  <p className="break-words text-sm font-bold text-ink">{store?.name ?? t("common.shop")}</p>
                  <p className="text-sm text-muted">
                    <Cash amount={prices.promo} /> <span className="line-through"><Cash amount={prices.regular} /></span>
                    {deal.sponsored ? ` · ${t("common.ad")}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-accent px-3 text-sm font-bold text-paper"
                  onClick={() => addProduct(deal.productId, "discount", deal.storeId, prices.promo, prices.regular)}
                >
                  {t("common.add")}
                </button>
              </article>
            );
          })}
        </div>
      </section>
      </div>

      <section className="rounded-card bg-card p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">{t("home.dealsNearby")}</h2>
          <Link to="/list" className="tap" onClick={() => { setCartPane("deals"); armRadar(); }}>
            {t("deals.radar")}
          </Link>
        </div>
        <p className="text-sm text-muted">
          {t("home.within", {
            distance: formatNearbyDistance(state.settings.radiusMeters / 1000, prefersMetricDistance(state.settings)),
            place: localizeCity(displayCity(
              state.settings.country,
              state.settings.lastFix?.country === state.settings.country ? state.settings.lastFix.placeName || state.settings.placeName : state.settings.placeName,
              state.settings.anchor ?? (state.settings.lastFix?.country === state.settings.country ? state.settings.lastFix : null),
            ), getLanguage()),
          })}
        </p>
        <ul className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {near.length === 0 ? <li className="text-sm text-muted">{t("home.widen")}</li> : null}
          {near.map(({ store, km }) => (
            <li key={store.id} className="flex items-start justify-between gap-2">
              <span className="min-w-0 break-words font-bold">{store.name}</span>
              <span className="shrink-0 text-sm text-muted">
                {formatNearbyDistance(km, prefersMetricDistance(state.settings))} · {t("home.dealsCount", { count: dealCount(store.id) })}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
