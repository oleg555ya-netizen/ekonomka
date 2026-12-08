import { useMemo } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Settings, CalendarDays, ChevronDown } from "lucide-react";
import { AccountChip } from "./account-chip";
import { toast } from "sonner";
import { activeDeals, budgetSnapshot, dealScore, dealToBase, inPantry, nearby, productLabel, suggestPrice } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { round2 } from "@/lib/ekonomka/ids";
import { acceptRollover, addToList, declineRollover } from "@/lib/ekonomka/mutate";
import { formatDate, formatMoney, formatNearbyDistance, prefersMetricDistance } from "@/lib/ekonomka/money";
import { forecastFor, purchasesOf } from "@/lib/ekonomka/predict";
import { useT } from "@/lib/ekonomka/i18n";
import { canUse } from "@/lib/ekonomka/upgrade";
import { nearbyPlaceName } from "@/lib/ekonomka/catalog";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { armRadar, openCartEditor, setCartPane, setDealsView } from "@/lib/ekonomka/nav";
import { useSheet } from "./sheet-context";
import { Cash, StatusPill, StoreMark, buzz } from "./ui";

export function HomeView() {
  const { state, update } = useCart();
  const navigate = useNavigate();
  const { open } = useSheet();
  const t = useT();
  const now = useMemo(() => Date.now(), [state]);
  const snap = budgetSnapshot(state, now);
  const scale = Math.max(snap.total, snap.spent + snap.cart, 1);
  const hasOwnStock = state.products.some((product) => inPantry(state, product));
  const inCart = (productId: string) => {
    const product = state.products.find((entry) => entry.id === productId);
    return state.list.some((item) => item.productId === productId || (product?.catalogId != null && item.catalogId === product.catalogId));
  };
  const low = useMemo(
    () =>
      state.products
        .filter((product) => inPantry(state, product))
        .map((product) => ({ product, forecast: forecastFor(state, product.id, now) }))
        .filter((item) => item.forecast && (item.forecast.status === "running_low" || item.forecast.status === "empty"))
        .filter((item) => !inCart(item.product.id))
        .sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0)),
    [state, now],
  );
  const lowWaiting = useMemo(
    () =>
      state.products.some((product) => {
        if (!inPantry(state, product) || !inCart(product.id)) return false;
        const forecast = forecastFor(state, product.id, now);
        return Boolean(forecast && (forecast.status === "running_low" || forecast.status === "empty"));
      }),
    [state, now],
  );
  const deals = useMemo(
    () =>
      activeDeals(state, now)
        .filter((deal) => !inCart(deal.productId))
        .map((deal) => ({ deal, score: dealScore(state, deal, now) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 4),
    [state, now],
  );
  const dealsWaiting = useMemo(() => activeDeals(state, now).some((deal) => inCart(deal.productId)), [state, now]);
  const near = useMemo(() => nearby(state, state.settings.radiusMeters / 1000).slice(0, 3), [state]);
  const dealCount = (storeId: string) => activeDeals(state, now).filter((deal) => deal.storeId === storeId).length;

  function addProduct(productId: string, reason: "prediction" | "discount", storeId?: string, paid?: number, regular?: number | null) {
    const product = state.products.find((entry) => entry.id === productId);
    const suggestion = suggestPrice(state, productId);
    const last = reason === "prediction" ? purchasesOf(state, productId).at(-1) : undefined;
    const price = paid ?? suggestion.paid;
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
    openCartEditor();
    void navigate({ to: "/list" });
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-full gap-4 overflow-x-hidden px-4 pt-4 pb-32 sm:px-6 md:px-8">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-wide text-primary uppercase">Ekonomka</p>
          <h1 className="font-display text-3xl leading-none">{t("home.today")}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <AccountChip />
          <Link to="/settings" aria-label={t("common.settings")} className="grid size-11 shrink-0 place-items-center rounded-full bg-card">
            <Settings className="size-5" />
          </Link>
        </div>
      </div>
      <div className="flex w-full min-w-0 flex-wrap gap-2">
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-card px-4 text-sm font-bold" onClick={() => open({ id: "currency" })}>
          {state.settings.currency}
          <ChevronDown className="size-4 text-muted" aria-hidden />
        </button>
        <button type="button" className="inline-flex min-h-11 min-w-0 flex-1 basis-40 items-center gap-2 rounded-full bg-card px-4 text-left text-sm font-bold" onClick={() => open({ id: "calendar" })}>
          <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="min-w-0 truncate">{formatDate(snap.start, state.settings.region)} – {formatDate(snap.end, state.settings.region)}</span>
          <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      </div>

      {state.settings.rolloverPending && state.settings.rolloverOffer > 0 ? (
        <section className="rounded-card bg-accent-soft p-4">
          <p className="font-bold">{t("home.lastLeft", { amount: formatMoney(state.settings.rolloverOffer, state.settings.currency) })}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="h-11 rounded-full bg-ink font-bold text-paper" onClick={() => update(acceptRollover)}>
              {t("home.carry")}
            </button>
            <button type="button" className="h-11 rounded-full bg-card font-bold" onClick={() => update(declineRollover)}>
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

      <div className="grid gap-4 md:grid-cols-2">
      <section className="min-w-0 rounded-card bg-card p-4 shadow-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-muted">{t("home.live")}</p>
            <button type="button" className="max-w-full text-left font-display text-3xl leading-none break-words" onClick={() => open({ id: "budget" })}>
              {formatMoney(snap.total, state.settings.currency)}
            </button>
            <p className="mt-1 text-sm font-bold text-muted">{t(`cal.span.${state.settings.budgetSpan ?? 1}`)}</p>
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
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div className="min-w-0">
            <p className="text-sm font-bold text-muted">{t("home.spentHint")}</p>
            <p className="font-sans font-bold tabular-nums">{formatMoney(snap.spent, state.settings.currency)}</p>
          </div>
          <div className="min-w-0 text-right">
            <p className="text-sm font-bold text-muted">{t("home.cartHint")}</p>
            <p className="font-sans font-bold tabular-nums">{formatMoney(snap.cart, state.settings.currency)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm">
          {t(snap.daysLeft === 1 ? "home.day" : "home.days", {
            count: snap.daysLeft,
            amount: formatMoney(snap.daily, state.settings.currency),
          })}
        </p>
      </section>

      <section className="rounded-card bg-primary-soft p-4">
        <p className="text-sm font-bold text-primary">{t("home.savedTitle")}</p>
        <p className="font-display text-3xl">{formatMoney(snap.saved + state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
        <p className="text-sm text-muted">{t("home.closed")} {formatMoney(state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
      </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
      <section className="min-w-0">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-2xl">{t("home.runningLow")}</h2>
          <Link to="/list" className="text-sm font-bold text-primary" onClick={() => setCartPane("stock")}>
            {t("home.pantry")}
          </Link>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 md:grid md:grid-cols-2 md:overflow-visible lg:grid-cols-3">
          {hasOwnStock ? null : <p className="text-sm text-muted">{t("home.emptyStock")}</p>}
          {hasOwnStock && low.length === 0 ? <p className="text-sm text-muted">{t(lowWaiting ? "home.alreadyCart" : "home.nothingLow")}</p> : null}
          {low.map(({ product, forecast }) => (
            <article key={product.id} className="w-40 shrink-0 rounded-card bg-card px-3 py-2 shadow-card md:w-auto">
              <Link to="/pantry/$productId" params={{ productId: product.id }} className="font-bold">
                {productLabel(product, t)}
              </Link>
              <div className="mt-1">
                {product.categoryId === "pet" && !canUse(state, "petForecast") ? (
                  <button type="button" className="text-sm font-bold text-primary" onClick={() => open({ id: "pro" })}>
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
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-2xl">{t("home.dealsForYou")}</h2>
          <Link to="/list" className="text-sm font-bold text-primary" onClick={() => { setCartPane("deals"); setDealsView("list"); }}>
            {t("common.all")}
          </Link>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          {deals.length === 0 && dealsWaiting ? <p className="text-sm text-muted">{t("home.alreadyCart")}</p> : null}
          {deals.map(({ deal }) => {
            const store = state.stores.find((item) => item.id === deal.storeId);
            const prices = dealToBase(deal, state.settings.currency);
            return (
              <article key={deal.id} className="flex items-center gap-3 rounded-card bg-card p-3 shadow-card">
                <StoreMark name={store?.name ?? t("common.shop")} tone={store?.tone ?? "teal"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{t(`item.${deal.productId}`) === `item.${deal.productId}` ? deal.title : t(`item.${deal.productId}`)}</p>
                  <p className="truncate text-sm font-bold text-ink">{store?.name ?? t("common.shop")}</p>
                  <p className="text-sm text-muted">
                    <Cash amount={prices.promo} /> <span className="line-through"><Cash amount={prices.regular} /></span>
                    {deal.sponsored ? ` · ${t("common.ad")}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="h-9 shrink-0 rounded-full bg-accent px-3 text-sm font-bold text-paper"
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
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl">{t("home.dealsNearby")}</h2>
          <Link to="/list" className="text-sm font-bold text-primary" onClick={() => { setCartPane("deals"); armRadar(); }}>
            {t("deals.radar")}
          </Link>
        </div>
        <p className="text-sm text-muted">
          {t("home.within", {
            distance: formatNearbyDistance(state.settings.radiusMeters / 1000, prefersMetricDistance(state.settings)),
            place: nearbyPlaceName(state.settings.country, state.settings.placeName, Boolean(state.settings.anchor)),
          })}
        </p>
        <ul className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {near.length === 0 ? <li className="text-sm text-muted">{t("home.widen")}</li> : null}
          {near.map(({ store, km }) => (
            <li key={store.id} className="flex items-center justify-between gap-2">
              <span className="font-bold">{store.name}</span>
              <span className="text-sm text-muted">
                {formatNearbyDistance(km, prefersMetricDistance(state.settings))} · {t("home.dealsCount", { count: dealCount(store.id) })}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
