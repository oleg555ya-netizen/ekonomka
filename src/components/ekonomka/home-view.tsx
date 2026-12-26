import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Settings, CalendarDays, ChevronDown } from "lucide-react";
import { AccountChip } from "./account-chip";
import { toast } from "sonner";
import { activeDeals, budgetSnapshot, dealScore, dealToBase, inPantry, nearby, onShoppingList, productLabel, storesOnMap, suggestPrice } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { round2, toCents } from "@/lib/ekonomka/ids";
import { acceptRollover, addToList, declineRollover } from "@/lib/ekonomka/mutate";
import { formatDate, formatMoney, formatNearbyDistance, formatRadius, prefersMetricDistance } from "@/lib/ekonomka/money";
import { forecastFor, purchasesOf } from "@/lib/ekonomka/predict";
import { dealsCountText, getLanguage, useT } from "@/lib/ekonomka/i18n";
import { canUse } from "@/lib/ekonomka/upgrade";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { areaKey, nearestByChain } from "@/lib/ekonomka/catalog";
import { armRadar, setCartPane, setDealsView, setWalletTab } from "@/lib/ekonomka/nav";
import { useSheet } from "./sheet-context";
import { BrandMark } from "./brand-mark";
import { Cash, StoreMark, buzz } from "./ui";

function cheaperForHousehold(state: Parameters<typeof suggestPrice>[0], deal: Parameters<typeof dealToBase>[0]) {
  const prices = dealToBase(deal, state.settings.currency);
  const currency = state.settings.currency;
  const promo = toCents(prices.promo, currency);
  const regular = toCents(prices.regular, currency);
  if (promo <= 0 || promo >= regular) return false;
  const last = suggestPrice(state, deal.productId);
  if (last.paid > 0) return promo < toCents(last.paid, currency);
  const product = state.products.find((item) => item.id === deal.productId);
  if (!product?.categoryId) return false;
  return state.products.some((item) => item.id !== deal.productId && item.categoryId === product.categoryId && purchasesOf(state, item.id).length > 0);
}

function soonOut(product: { depletedAt: string | null }, forecast: ReturnType<typeof forecastFor>) {
  if (product.depletedAt) return false;
  if (!forecast || forecast.coldStart || forecast.status === "insufficient" || forecast.status === "untracked") return false;
  return forecast.status === "running_low";
}

function finishedOut(product: { depletedAt: string | null }, forecast: ReturnType<typeof forecastFor>) {
  if (product.depletedAt) return true;
  if (!forecast || forecast.coldStart || forecast.status === "insufficient" || forecast.status === "untracked") return false;
  return forecast.status === "empty";
}

function CartBox({ label, onAdd }: { label: string; onAdd: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={false} aria-label={label} onClick={onAdd} className="grid size-11 shrink-0 place-items-center">
      <span aria-hidden="true" className="size-6 rounded-md border-2 border-primary bg-card" />
    </button>
  );
}

function Ribbon({
  title,
  count,
  open,
  controlsId,
  aside,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  controlsId: string;
  aside?: ReactNode;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="relative inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full border border-primary bg-primary-soft px-10 text-center text-sm leading-snug font-bold text-ink"
          aria-expanded={open}
          aria-controls={controlsId}
          onClick={onToggle}
        >
          <span className="min-w-0 text-center break-words">{title}{count ? ` (${count})` : ""}</span>
          <ChevronDown aria-hidden="true" className={`absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {aside}
      </div>
      <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div id={controlsId} className="overflow-hidden" inert={open ? undefined : true} aria-hidden={!open}>
          <div className="pt-2">{children}</div>
        </div>
      </div>
    </div>
  );
}

function StockLine({
  item,
  finished,
  onAdd,
}: {
  item: { product: { id: string; unit: string; categoryId: string; name: string; catalogId?: string }; forecast: ReturnType<typeof forecastFor> };
  finished: boolean;
  onAdd: () => void;
}) {
  const { state } = useCart();
  const { open } = useSheet();
  const t = useT();
  const { product, forecast } = item;
  const last = purchasesOf(state, product.id).at(-1);
  const unit = t(`unit.${product.unit}`);
  const ratio = forecast?.ratio;
  const left = finished
    ? 0
    : last && last.qty > 0 && Number.isFinite(ratio)
      ? round2(Math.max(0, last.qty * (1 - Math.min(Math.max(ratio ?? 0, 0), 1))))
      : null;
  const when = t(Math.max(0, forecast?.daysLeft ?? 0) === 0 ? "home.daysLeftNone" : Math.max(0, forecast?.daysLeft ?? 0) === 1 ? "home.dayLeftShort" : "home.daysLeftShort", { count: Math.max(0, forecast?.daysLeft ?? 0) });
  const detail = left != null && (finished || left > 0) ? `${left} ${unit}` : when;
  const name = productLabel(product, t);
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-line bg-card px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="break-words font-bold">{name}</p>
        <p className="break-words text-sm leading-snug text-muted">{detail}</p>
        {product.categoryId === "pet" && !canUse(state, "petForecast") ? (
          <button type="button" className="tap mt-1" onClick={() => open({ id: "pro" })}>
            {t("pro.forecast")}
          </button>
        ) : null}
      </div>
      <CartBox label={`${t("common.add")} ${name}`} onAdd={onAdd} />
    </li>
  );
}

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
  const [lowOpen, setLowOpen] = useState(false);
  const [finishedOpen, setFinishedOpen] = useState(false);
  const [openStore, setOpenStore] = useState<string | null>(null);
  const now = useMemo(() => Date.now(), [state]);
  const snap = budgetSnapshot(state, now);
  const hasOwnStock = state.products.some((product) => inPantry(state, product));
  const inCart = (productId: string) => onShoppingList(state, productId);
  const watched = useMemo(
    () =>
      state.products
        .filter((product) => inPantry(state, product))
        .map((product) => ({ product, forecast: forecastFor(state, product.id, now) })),
    [state, now],
  );
  const low = useMemo(
    () =>
      watched
        .filter((item) => soonOut(item.product, item.forecast) && !inCart(item.product.id))
        .sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0)),
    [watched, state],
  );
  const finished = useMemo(
    () =>
      watched
        .filter((item) => finishedOut(item.product, item.forecast) && !inCart(item.product.id))
        .sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0)),
    [watched, state],
  );
  const lowWaiting = useMemo(
    () => watched.some((item) => soonOut(item.product, item.forecast) && inCart(item.product.id)),
    [watched, state],
  );
  const finishedAllPlanned = useMemo(() => {
    const all = watched.filter((item) => finishedOut(item.product, item.forecast));
    return all.length > 0 && all.every((item) => inCart(item.product.id));
  }, [watched, state]);
  const finishedShared = useMemo(
    () => watched.filter((item) => finishedOut(item.product, item.forecast) && inCart(item.product.id)).length,
    [watched, state],
  );
  const deals = useMemo(
    () =>
      activeDeals(state, now)
        .filter((deal) => cheaperForHousehold(state, deal))
        .map((deal) => ({ deal, score: dealScore(state, deal, now), placed: onShoppingList(state, deal.productId) }))
        .sort((a, b) => Number(a.placed) - Number(b.placed) || b.score - a.score)
        .slice(0, 4),
    [state, now],
  );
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
  const near = useMemo(() => {
    const deals = activeDeals(state, now);
    return nearestByChain(
      nearby(state, state.settings.radiusMeters / 1000).filter(({ store }) => deals.some((deal) => deal.storeId === store.id)),
      (row) => row.store.name,
    ).slice(0, 8);
  }, [state, now]);
  const placedStores = useMemo(() => storesOnMap(state), [state]);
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
          <BrandMark />
          <h1 className="min-w-0 font-display text-2xl leading-tight sm:text-3xl">{t("home.today")}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <AccountChip />
          <Link to="/settings" aria-label={t("common.settings")} className="grid size-11 shrink-0 place-items-center rounded-full border border-primary bg-primary-soft text-ink">
            <Settings className="size-5" />
          </Link>
        </div>
      </div>
      <div className="flex w-full min-w-0 flex-wrap gap-2">
        <button type="button" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary-soft px-4 text-center text-sm font-bold text-ink" onClick={() => open({ id: "currency" })}>
          {state.settings.currency}
          <ChevronDown className="size-4 text-muted" aria-hidden />
        </button>
        <button type="button" className="inline-flex min-h-11 min-w-0 flex-1 basis-40 items-center justify-center gap-2 rounded-full border border-primary bg-primary-soft px-4 text-center text-sm font-bold text-ink" onClick={() => open({ id: "calendar" })}>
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
            <button type="button" className="inline-flex h-11 w-full items-center justify-center rounded-full bg-ink text-center font-bold text-paper" onClick={() => update(acceptRollover)}>
              {t("home.carry")}
            </button>
            <button type="button" className="inline-flex h-11 w-full items-center justify-center rounded-full border border-primary bg-primary-soft text-center font-bold text-ink" onClick={() => update(declineRollover)}>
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
        <div className="mt-3 grid gap-3 text-sm">
          <Link to="/pantry" className="block min-h-11" onClick={() => setWalletTab("banks")}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-bold text-pretty text-muted">{t("home.spentHint")}</span>
              <span className="shrink-0 font-sans font-bold tabular-nums">{formatMoney(snap.spent, state.settings.currency)}</span>
            </span>
            <Meter amount={snap.spent} total={snap.total} tone="ink" />
          </Link>
          <Link to="/list" className="block min-h-11" onClick={() => setCartPane("list")}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-bold text-pretty text-muted">{t("home.cartHint")}</span>
              <span className="shrink-0 font-sans font-bold tabular-nums">{formatMoney(snap.cart, state.settings.currency)}</span>
            </span>
            <Meter amount={snap.cart} total={snap.total} tone="accent" />
          </Link>
        </div>
        <p className="mt-3 flex flex-wrap items-baseline gap-x-1.5 text-sm leading-snug">
          <span>{t(snap.daysLeft === 1 ? "home.dayLeftShort" : "home.daysLeftShort", { count: snap.daysLeft })}</span>
          <span aria-hidden="true" className="text-muted">·</span>
          <span>{t("home.perDay", { amount: formatMoney(snap.daily, state.settings.currency) })}</span>
        </p>
        {snap.back > 0 ? (
          <p className="mt-2 text-sm font-bold text-primary">{t("home.returnMoney")} · {formatMoney(snap.back, state.settings.currency)}</p>
        ) : null}
      </section>
      <section className="rounded-card bg-primary-soft p-4">
        <p className="text-sm font-bold text-primary">{t("home.savedTitle")}</p>
        <p className="font-display text-3xl">{formatMoney(snap.saved + state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
        <p className="text-sm text-muted">{t("home.closed")} {formatMoney(state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
      </section>
      </div>

      <div className="grid min-w-0 max-w-full grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="grid min-w-0 gap-2">
        <Ribbon
          title={t("home.runningLow")}
          count={low.length}
          open={lowOpen}
          controlsId="home-running-low"
          aside={<Link to="/list" className="tap shrink-0" onClick={() => setCartPane("stock")}>{t("home.pantry")}</Link>}
          onToggle={() => setLowOpen((value) => !value)}
        >
          {low.length === 0 ? (
            <p className="max-w-full text-sm leading-snug text-pretty text-muted">
              {t(!hasOwnStock ? "home.emptyStock" : needsHistory ? "status.insufficient" : lowWaiting ? "home.lowInCart" : "home.nothingLow")}
            </p>
          ) : (
            <ul className="grid gap-2">
              {low.map((item) => (
                <StockLine key={item.product.id} item={item} finished={false} onAdd={() => addProduct(item.product.id, "prediction")} />
              ))}
            </ul>
          )}
        </Ribbon>
        {finished.length || finishedAllPlanned ? (
          <Ribbon
            title={t("status.empty")}
            count={finished.length}
            open={finishedOpen}
            controlsId="home-finished"
            onToggle={() => setFinishedOpen((value) => !value)}
          >
            {finishedShared > 0 && !finishedAllPlanned ? <p className="max-w-full text-sm leading-snug text-pretty text-muted">{t("home.alreadyShared", { count: finishedShared })}</p> : null}
            {finished.length === 0 ? (
              finishedAllPlanned ? <p className="max-w-full text-sm leading-snug text-pretty text-muted">{t("home.finishedInCart")}</p> : null
            ) : (
              <ul className="grid gap-2">
                {finished.map((item) => (
                  <StockLine key={item.product.id} item={item} finished onAdd={() => addProduct(item.product.id, "prediction")} />
                ))}
              </ul>
            )}
          </Ribbon>
        ) : null}
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">{t("home.dealsForYou")}</h2>
          <Link to="/deals" className="tap" onClick={() => setDealsView("list")}>
            {t("common.all")}
          </Link>
        </div>
        <div className="grid min-w-0 max-w-full grid-cols-1 gap-2 md:grid-cols-2">
          {deals.map(({ deal, placed }) => {
            const store = placedStores.find((item) => item.id === deal.storeId);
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
                  className={placed ? "inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-center text-sm font-bold text-ink" : "inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-accent px-3 text-center text-sm font-bold text-paper"}
                  aria-pressed={placed}
                  disabled={placed}
                  onClick={() => addProduct(deal.productId, "discount", deal.storeId, prices.promo, prices.regular)}
                >
                  {placed ? t("deals.addedBtn") : t("common.add")}
                </button>
              </article>
            );
          })}
        </div>
      </section>
      </div>

      <section className="rounded-card bg-card p-4 shadow-card">
        <Link
          to="/deals"
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-primary bg-primary-soft px-4 text-center text-sm leading-snug font-bold text-ink"
          onClick={() => armRadar(true)}
        >
          <RadarIcon />
          <span className="min-w-0 break-words">{t("deals.radar")}</span>
        </Link>
        <p className="mt-2 text-center text-sm leading-snug font-bold text-pretty">
          {t("home.radarNote", {
            distance: formatRadius(state.settings.radiusMeters, state.settings.distanceUnit, !prefersMetricDistance(state.settings)),
          })}
        </p>
        <ul className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {near.length === 0 ? <li className="text-sm text-muted">{t("home.widen")}</li> : null}
          {near.map(({ store, km }) => {
            const dir = areaKey(store.address);
            const count = dealCount(store.id);
            const open = openStore === store.id;
            const rows = activeDeals(state, now).filter((deal) => deal.storeId === store.id);
            return (
              <li key={store.id} className="grid gap-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block break-words font-bold">{store.name}</span>
                    {dir ? <span className="block text-sm text-muted">{t(`deals.dir.${dir}`)}</span> : null}
                  </span>
                  <button
                    type="button"
                    className="inline-flex min-h-11 shrink-0 items-center text-right text-sm font-bold text-primary"
                    aria-expanded={open}
                    onClick={() => setOpenStore(open ? null : store.id)}
                  >
                    {formatNearbyDistance(km, prefersMetricDistance(state.settings))} · {dealsCountText(count, getLanguage())}
                  </button>
                </div>
                {open ? (
                  <ul className="grid gap-1 pb-1">
                    {rows.map((deal) => {
                      const prices = dealToBase(deal, state.settings.currency);
                      const labelKey = `item.${deal.productId}`;
                      const label = t(labelKey) === labelKey ? deal.title : t(labelKey);
                      return (
                        <li key={deal.id} className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="min-w-0 break-words">{label}</span>
                          <span className="shrink-0 font-bold tabular-nums">
                            <Cash amount={prices.promo} />
                            {prices.regular > prices.promo ? <span className="ml-1 font-normal text-muted line-through"><Cash amount={prices.regular} /></span> : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}

function Meter({ amount, total, tone }: { amount: number; total: number; tone: "ink" | "accent" }) {
  const width = total > 0 ? Math.min(100, Math.max(0, (amount / total) * 100)) : 0;
  return (
    <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-line" aria-hidden>
      <span className={`block h-full rounded-full ${tone === "ink" ? "bg-ink" : "bg-accent"}`} style={{ width: `${width}%` }} />
    </span>
  );
}

function RadarIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <path d="M12 12 L17.2 8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
