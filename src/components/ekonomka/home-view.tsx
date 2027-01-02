import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Settings, CalendarDays, Check, ChevronDown, ChevronRight } from "lucide-react";
import { AccountChip } from "./account-chip";
import { toast } from "sonner";
import { budgetSnapshot, inPantry, isStockProduct, nearby, productLabel, storesOnMap, suggestPrice } from "@/lib/ekonomka/analytics";
import { isInCart } from "@/lib/ekonomka/cart";
import { runningLowItems, stockBudgetAlertCount } from "@/lib/ekonomka/running-low";
import { stockDisplayUnit, stockFactUnit } from "@/lib/ekonomka/stock-unit";
import { radarScopeOf, readRadarPool, visibleRadarOffers, type RadarOffer } from "@/lib/ekonomka/deal-cards";
import { radiusMetersOf } from "@/lib/ekonomka/upgrade";
import { useCart } from "@/lib/ekonomka/context";
import { round2, toCents } from "@/lib/ekonomka/ids";
import { acceptRollover, applyDueAutoDebits, completePlannedSpendWithoutDebit, declineRollover, deletePlannedSpend, hideRunningLow, markPlannedSpendPaid, postponePlannedSpend, postponeRunningLow, removeProductFromCart, skipPlannedSpendInstance, unmarkPlannedSpendPaid } from "@/lib/ekonomka/mutate";
import { convertMinor, dayKey, formatDate, formatMoney, formatNearbyDistance, formatRadius, fromMinor, parseDayKey, prefersMetricDistance, startOfDay, toMinor } from "@/lib/ekonomka/money";
import { plannedAmountMinor, plannedRepeats, plannedSpendWindowMinor, todayRadar } from "@/lib/ekonomka/planned";
import { formatMinor, periodMandatoryMinor, reminderOccurrences, upcomingOccurrences } from "@/lib/ekonomka/recurring";
import { forecastFor, purchasesOf } from "@/lib/ekonomka/predict";
import { countForm, dealsCountText, getLanguage, useT } from "@/lib/ekonomka/i18n";
import { canUse } from "@/lib/ekonomka/upgrade";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { areaKey, chainKey, nearestByChain } from "@/lib/ekonomka/catalog";
import { armRadar, setCartPane, setDealsView, setWalletTab } from "@/lib/ekonomka/nav";
import { useSheet } from "./sheet-context";
import { BrandMark } from "./brand-mark";
import { RecurringIcsButton, RecurringLine } from "./recurring-actions";
import { Cash, StoreMark } from "./ui";
import { useAddToCart } from "./use-add-to-cart";

function CartBox({ label, planned, onToggle }: { label: string; planned: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={planned}
      aria-label={label}
      data-low-check={planned ? "on" : "off"}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle();
      }}
      className="relative z-10 grid size-11 shrink-0 place-items-center"
    >
      <span
        aria-hidden="true"
        className={`grid size-6 place-items-center rounded-md border-2 ${planned ? "border-primary bg-primary text-paper" : "border-primary bg-card text-transparent"}`}
      >
        <Check className="size-4" strokeWidth={3} />
      </span>
    </button>
  );
}

const STOCK_PILL =
  "inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-full border border-primary bg-primary-soft px-2 py-1 text-center text-sm leading-none font-bold whitespace-normal text-ink";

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
      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] items-stretch gap-2">
        <button
          type="button"
          className={STOCK_PILL}
          aria-expanded={open}
          aria-controls={controlsId}
          onClick={onToggle}
        >
          <span className="min-w-0 text-center">{title}{count ? ` (${count})` : ""}</span>
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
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
  planned,
  onToggle,
  onHide,
  onPostpone,
}: {
  item: { product: { id: string; unit: string; categoryId: string; name: string; catalogId?: string; depletedAt?: string | null }; forecast: ReturnType<typeof forecastFor> };
  planned: boolean;
  onToggle: () => void;
  onHide: () => void;
  onPostpone: () => void;
}) {
  const { state } = useCart();
  const { open } = useSheet();
  const t = useT();
  const { product, forecast } = item;
  const last = purchasesOf(state, product.id).at(-1);
  const unit = t(`unit.${stockDisplayUnit(state, product)}`);
  const ratio = forecast?.ratio;
  const left = last && last.qty > 0 && Number.isFinite(ratio)
    ? round2(Math.max(0, last.qty * (1 - Math.min(Math.max(ratio ?? 0, 0), 1))))
    : null;
  const when = t(Math.max(0, forecast?.daysLeft ?? 0) === 0 ? "home.daysLeftNone" : Math.max(0, forecast?.daysLeft ?? 0) === 1 ? "home.dayLeftShort" : "home.daysLeftShort", { count: Math.max(0, forecast?.daysLeft ?? 0) });
  const detail = left != null && left > 0 ? `${left} ${unit}` : when;
  const name = productLabel(product, t);
  return (
    <li className="grid min-w-0 gap-2 rounded-2xl border border-line bg-card px-3 py-2">
      <div className="flex min-w-0 items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="min-w-0 break-words font-bold">{name}</p>
          <p className="min-w-0 break-words text-sm leading-snug text-muted">{detail}</p>
          {planned ? <p className="min-w-0 break-words text-sm font-bold text-primary">{t(product.depletedAt || forecast?.status === "empty" ? "home.finishedInCart" : "home.lowInCart")}</p> : null}
          {product.categoryId === "pet" && !canUse(state, "petForecast") ? (
            <button type="button" className="tap mt-1" onClick={() => open({ id: "pro" })}>
              {t("pro.forecast")}
            </button>
          ) : null}
        </div>
        <CartBox
          label={planned ? t("home.unselectLow", { name }) : t("home.selectLow", { name })}
          planned={planned}
          onToggle={onToggle}
        />
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <button type="button" className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-full border border-primary bg-primary-soft px-2 text-center text-sm font-bold leading-tight text-ink" onClick={onHide}>
          {t("home.hideLowHide")}
        </button>
        <button type="button" className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-full border border-primary bg-paper px-2 text-center text-sm font-bold leading-tight text-ink" onClick={onPostpone}>
          {t("home.hideLowPostpone")}
        </button>
      </div>
    </li>
  );
}

function SpendRadarLine({
  spend,
  dueKey,
  overdue,
  soonDays,
  onEdit,
  onScan,
}: {
  spend: { id: string; title: string; amountMinor: number | null; currency: Parameters<typeof formatMoney>[1]; dateKey: string; status: string; autoDebited?: boolean; needsCheck?: boolean; repeatInterval?: "none" | "monthly" | "quarterly" | "yearly"; instances?: { autoDebited?: boolean; status?: string }[] };
  dueKey: string;
  overdue: boolean;
  soonDays: number | null;
  onEdit: () => void;
  onScan: () => void;
}) {
  const { state, update } = useCart();
  const t = useT();
  const [move, setMove] = useState(false);
  const [nextDate, setNextDate] = useState(dueKey);
  const amount = plannedAmountMinor(spend as Parameters<typeof plannedAmountMinor>[0]);
  const repeating = plannedRepeats(spend);
  const paid = !repeating && spend.status === "paid";
  const lastInstance = spend.instances?.at(-1);
  const undoAuto = Boolean(spend.autoDebited) || Boolean(lastInstance?.status === "paid" && lastInstance.autoDebited);
  const day = parseDayKey(dueKey);
  const when = spend.needsCheck
    ? t("home.needsCheck")
    : paid
      ? t("bill.paid")
      : overdue
        ? t("home.overdueSpend")
        : soonDays === 0
          ? t("home.dueToday")
          : soonDays != null
            ? t("home.dueInDays", { count: soonDays })
            : day
              ? formatDate(day, state.settings.region)
              : dueKey;
  return (
    <div className="grid min-w-0 gap-2 rounded-2xl border border-line bg-paper px-3 py-2">
      <button type="button" className="flex min-w-0 items-baseline justify-between gap-3 text-left" onClick={onEdit}>
        <span className="min-w-0">
          <span className="block font-bold break-words">{spend.title}</span>
          <span className={`block text-sm ${overdue ? "font-bold text-alert" : "text-muted"}`}>
            {when}
            {repeating ? ` · ${t(`bill.interval.${spend.repeatInterval === "quarterly" ? "quarterly" : spend.repeatInterval === "yearly" ? "yearly" : "monthly"}`)}` : ""}
          </span>
        </span>
        <span className="shrink-0 text-sm font-bold tabular-nums">
          {amount == null ? t("home.amountUnset") : formatMoney(fromMinor(amount, state.settings.currency), state.settings.currency)}
        </span>
      </button>
      {undoAuto ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink"
          onClick={() => {
            update((current) => unmarkPlannedSpendPaid(current, spend.id));
            toast(t("home.autoDebitUndone"));
          }}
        >
          {t("home.undoAutoDebit")}
        </button>
      ) : null}
      {!paid ? (
        <div className="grid grid-cols-2 gap-2">
          {amount == null ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-3 text-sm font-bold text-paper"
              onClick={onEdit}
            >
              {t("home.enterAmount")}
            </button>
          ) : (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-3 text-sm font-bold text-paper"
              onClick={() => {
                update((current) => markPlannedSpendPaid(current, spend.id));
                toast(t("cal.spendPaid"));
              }}
            >
              {t("bill.markPaid")}
            </button>
          )}
          <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink" onClick={onScan}>
            {t("home.scanReceipt")}
          </button>
          {amount == null ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink"
              onClick={() => {
                update((current) => completePlannedSpendWithoutDebit(current, spend.id));
                toast(t("home.doneNoDebit"));
              }}
            >
              {t("home.markDone")}
            </button>
          ) : null}
          <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink" onClick={() => setMove((value) => !value)}>
            {t("bill.postponeShort")}
          </button>
          {repeating ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink"
              onClick={() => {
                update((current) => skipPlannedSpendInstance(current, spend.id));
                toast(t("bill.skipped"));
              }}
            >
              {t("bill.skip")}
            </button>
          ) : null}
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-card px-3 text-sm font-bold text-ink"
            onClick={() => {
              update((current) => deletePlannedSpend(current, spend.id));
              toast(t("home.spendDeleted"));
            }}
          >
            {t("common.remove")}
          </button>
        </div>
      ) : null}
      {move && !paid ? (
        <div className="grid gap-2">
          <input className="h-11 rounded-full border border-line bg-card px-3 font-bold" type="date" value={nextDate} onChange={(event) => setNextDate(event.target.value)} />
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink"
            onClick={() => {
              update((current) => postponePlannedSpend(current, spend.id, nextDate));
              setMove(false);
            }}
          >
            {t("bill.postponeShort")}
          </button>
        </div>
      ) : null}
    </div>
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
  const { state, update, replace } = useCart();
  const addPlanned = useAddToCart();
  const { open } = useSheet();
  const t = useT();
  const [lowOpen, setLowOpen] = useState(false);
  const [openStore, setOpenStore] = useState<string | null>(null);
  const now = useMemo(() => Date.now(), [state]);
  const snap = budgetSnapshot(state, now);
  const upcoming = upcomingOccurrences(state, new Date(now), 7);
  const reminders = reminderOccurrences(state, new Date(now));
  const mandatory = periodMandatoryMinor(state, snap.start, snap.end, state.settings.currency, true);
  const plannedSpends = plannedSpendWindowMinor(state, snap.start, snap.end, state.settings.currency);
  const hasOwnStock = state.products.some((product) => inPantry(state, product) && isStockProduct(state, product));
  const inCart = (product: { id: string; unit: string; catalogId?: string; name: string }) => isInCart(state, { productId: product.id, unit: stockDisplayUnit(state, product) }, true, true);
  const low = useMemo(() => runningLowItems(state, now), [state, now]);
  const [poolCards, setPoolCards] = useState(() => readRadarPool(state.settings.country));
  useEffect(() => {
    setPoolCards(readRadarPool(state.settings.country));
  }, [state.settings.country]);
  const radarScope = radarScopeOf(state);
  const poolOffers = useMemo(() => visibleRadarOffers(state, now, poolCards, radarScope), [state, now, poolCards, radarScope]);
  const openOffers = useMemo(
    () => poolOffers.filter((offer) => !isInCart(state, { productId: offer.productId, storeId: offer.storeId, storeName: offer.storeName, unit: offer.unit }, false, true)).sort((a, b) => a.promoCents - b.promoCents),
    [poolOffers, state],
  );
  const deals = useMemo(() => openOffers.slice(0, 4), [openOffers]);
  const needsHistory = useMemo(
    () =>
      hasOwnStock &&
      low.length === 0 &&
      state.products.some((product) => {
        if (!inPantry(state, product) || !isStockProduct(state, product) || product.depletedAt) return false;
        const forecast = forecastFor(state, product.id, now);
        return Boolean(forecast && (forecast.coldStart || forecast.status === "insufficient"));
      }),
    [state, now, hasOwnStock, low.length],
  );
  const radiusKm = radiusMetersOf(state.settings.radiusMeters) / 1000;
  const near = useMemo(() => {
    return nearestByChain(
      nearby(state, radiusKm).filter(({ store }) => openOffers.some((offer) => offer.storeId === store.id || chainKey(offer.storeName) === chainKey(store.name))),
      (row) => row.store.name,
    ).slice(0, 8);
  }, [state, radiusKm, openOffers]);
  const placedStores = useMemo(() => storesOnMap(state), [state]);
  const offersForStore = (store: { id: string; name: string }) =>
    openOffers.filter((offer) => offer.storeId === store.id || chainKey(offer.storeName) === chainKey(store.name));
  const dealCount = (store: { id: string; name: string }) => offersForStore(store).length;
  const stockAlert = stockBudgetAlertCount(state, now);
  const radar = todayRadar(state, now, undefined, stockAlert);
  const [radarOpen, setRadarOpen] = useState(false);
  const dueMinor = mandatory.due + plannedSpends.plan;
  const usedMinor = toCents(snap.spent, state.settings.currency) + toCents(snap.cart, state.settings.currency) + dueMinor;
  useEffect(() => {
    update((current) => applyDueAutoDebits(current, Date.now()));
  }, []);
  const budgetPressure = snap.available < 0 || (toCents(snap.total, state.settings.currency) > 0 && usedMinor * 100 >= toCents(snap.total, state.settings.currency) * 85);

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
      unit: stockFactUnit(state, product),
      categoryId: categoryForLine({ productId, catalogId: product.catalogId }, product.categoryId),
    }, name ? t("list.filledOne", { name }) : t("home.added"));
  }

  function addDeal(offer: RadarOffer) {
    if (isInCart(state, { productId: offer.productId, storeId: offer.storeId, storeName: offer.storeName, unit: offer.unit }, false, true)) {
      toast(t("home.alreadyCart"));
      return;
    }
    const money = state.settings.currency;
    const paidMinor = convertMinor(Math.round(offer.promoCents), offer.currency, money);
    const regularMinor = convertMinor(Math.round(offer.regularCents), offer.currency, money);
    const named = t(`item.${offer.productId}`);
    addPlanned({
      productId: offer.productId,
      storeId: offer.storeId,
      storeName: offer.storeName,
      unit: offer.unit,
      quantity: 1,
      paidMinor,
      priceUnset: paidMinor <= 0,
      regularMinor: regularMinor > 0 ? regularMinor : null,
      customName: named !== `item.${offer.productId}` ? named : undefined,
      reason: "discount",
      categoryId: categoryForLine({ productId: offer.productId }, state.products.find((entry) => entry.id === offer.productId)?.categoryId),
    });
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-full gap-4 overflow-x-hidden px-4 pt-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 md:px-8 md:pt-4">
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
            <Meter amount={snap.spent} total={snap.total} currency={state.settings.currency} tone="ink" label={t("home.meterPct", { pct: meterPct(snap.spent, snap.total, state.settings.currency) })} />
          </Link>
          <Link to="/list" className="block min-h-11" onClick={() => setCartPane("list")}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-bold text-pretty text-muted">{t("home.cartHint")}</span>
              <span className="shrink-0 font-sans font-bold tabular-nums">{formatMoney(snap.cart, state.settings.currency)}</span>
            </span>
            <Meter amount={snap.cart} total={snap.total} currency={state.settings.currency} tone="accent" label={t("home.meterPct", { pct: meterPct(snap.cart, snap.total, state.settings.currency) })} />
          </Link>
          <div className="min-h-11" data-budget-bills="">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-bold text-pretty text-muted">{t("home.freeBills")}</span>
              <span className="shrink-0 font-sans font-bold tabular-nums">{formatMoney(formatMinor(dueMinor, state.settings.currency), state.settings.currency)}</span>
            </span>
            <Meter amount={formatMinor(dueMinor, state.settings.currency)} total={snap.total} currency={state.settings.currency} tone="primary" label={t("home.meterPct", { pct: meterPct(formatMinor(dueMinor, state.settings.currency), snap.total, state.settings.currency) })} />
            <p className="mt-1 text-sm leading-snug text-muted">{t("home.freeBillsHint")}</p>
          </div>
        </div>
        <p className={`mt-3 flex flex-wrap items-baseline gap-x-1.5 text-sm leading-snug ${snap.available < 0 ? "text-alert" : ""}`}>
          <span>{t(snap.daysLeft === 1 ? "home.dayLeftShort" : "home.daysLeftShort", { count: snap.daysLeft })}</span>
          <span aria-hidden="true" className="text-muted">·</span>
          <span>{t("home.dailyLimit", { amount: formatMoney(snap.daily, state.settings.currency) })}</span>
        </p>
        {snap.back > 0 ? (
          <ul className="mt-3 grid gap-1 text-sm">
            <li className="flex items-baseline justify-between gap-3">
              <span className="text-muted">{t("home.returnMoney")}</span>
              <span className="font-bold tabular-nums">{formatMoney(snap.back, state.settings.currency)}</span>
            </li>
          </ul>
        ) : null}
        <p className="mt-2 flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-primary-soft px-3 py-2 text-sm" data-budget-forecast="">
          <span className="flex min-w-0 items-center gap-2 font-bold text-primary">
            <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
            <span className="min-w-0 break-words">{t("home.forecastRemain")}</span>
          </span>
          <span className="shrink-0 font-bold tabular-nums text-primary">{formatMoney(snap.forecastRemain, state.settings.currency)}</span>
        </p>
        <p className="mt-1 text-sm leading-snug text-muted">{t("home.forecastHint")}</p>
        {budgetPressure ? (
          <p className={`mt-2 text-sm font-bold ${snap.available < 0 ? "text-alert" : "text-ink"}`}>
            {snap.available < 0 ? t("home.budgetOver") : t("home.budgetTight")}
          </p>
        ) : null}
        {snap.back > 0 ? (
          <p className="mt-2 text-sm font-bold text-primary">{t("home.returnMoney")} · {formatMoney(snap.back, state.settings.currency)}</p>
        ) : null}
        {mandatory.total > 0 ? (
          <div className="mt-2 grid gap-1">
            <p className="text-sm font-bold text-ink">
              {t("bill.budgetLine")} · {t("bill.factShort")} {formatMoney(formatMinor(mandatory.paid, state.settings.currency), state.settings.currency)} · {t("bill.planShort")} {formatMoney(formatMinor(mandatory.due, state.settings.currency), state.settings.currency)}
            </p>
            <p className="text-sm leading-snug text-muted">{t("home.mandatoryHint")}</p>
          </div>
        ) : null}
      </section>
      <section className="rounded-card bg-primary-soft p-4">
        <p className="text-sm font-bold text-primary">{t("home.savedTitle")}</p>
        <p className="font-display text-3xl">{formatMoney(snap.saved + state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
        {toCents(state.settings.closedNetSavingsAmount, state.settings.currency) !== 0 ? (
          <p className="text-sm text-muted">{t("home.closed")} {formatMoney(state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
        ) : null}
      </section>
      </div>

      {reminders.length > 0 && state.settings.notify ? (
        <section className="rounded-card bg-accent-soft p-4">
          <p className="font-bold">{t("bill.remindBanner", { count: reminders.length })}</p>
          <p className="mt-1 text-sm text-muted">{reminders.map((row) => row.payment.title).join(" · ")}</p>
        </section>
      ) : null}

      <section className="grid min-w-0 gap-2 rounded-card bg-card p-4 shadow-card">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">{t("home.hintsTitle")}</h2>
          <button
            type="button"
            className="inline-flex min-h-11 max-w-full items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-center text-sm font-bold text-ink"
            onClick={() => open({ id: "spend", date: dayKey(startOfDay(new Date(now))) })}
          >
            {t("home.planShort")}
          </button>
        </div>
        {radar.cartBlocker > 0 ? (
          <p className="min-w-0 text-sm font-bold break-words">{t(`home.hintNoPrice.${countForm(radar.cartBlocker, getLanguage())}`, { count: radar.cartBlocker })}</p>
        ) : null}
        {radar.clear ? <p className="text-sm text-muted">{t("home.radarClear")}</p> : null}
        {(radarOpen ? todayRadar(state, now, 99, stockAlert).rows : radar.rows).map((item) =>
          item.kind === "bill" ? (
            <RecurringLine key={item.id} row={item.row} showSeries />
          ) : (
            <SpendRadarLine
              key={item.id}
              spend={item.spend}
              dueKey={item.dueKey}
              overdue={item.overdue}
              soonDays={item.soonDays}
              onEdit={() => open({ id: "spend", date: item.spend.dateKey, spendId: item.spend.id })}
              onScan={() => open({ id: "purchase" })}
            />
          ),
        )}
        {radar.hidden > 0 && !radarOpen ? (
          <button type="button" className="min-h-11 text-left text-sm font-bold text-primary" onClick={() => setRadarOpen(true)}>
            {t("home.radarMore", { count: radar.hidden })}
          </button>
        ) : null}
        {radar.stockAlert > 0 ? (
          <Link
            to="/list"
            className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-2xl border border-line bg-paper px-3 py-2"
            onClick={() => setCartPane("stock")}
          >
            <span className="min-w-0">
              <span className="block text-sm font-bold break-words">{t(`home.stockAlert.${countForm(radar.stockAlert, getLanguage())}`, { count: radar.stockAlert })}</span>
              <span className="mt-0.5 block text-sm leading-snug text-muted break-words">{t("home.stockAlertHint")}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
          </Link>
        ) : null}
      </section>

      {upcoming.length > 0 ? (
        <section className="grid gap-2 rounded-card bg-card p-4 shadow-card">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl">{t("bill.upcoming")}</h2>
            <RecurringIcsButton rows={upcoming} />
          </div>
          {upcoming.map((row) => (
            <RecurringLine key={`${row.payment.id}-${row.periodKey}`} row={row} />
          ))}
        </section>
      ) : null}

      <div className="grid min-w-0 max-w-full grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="grid min-w-0 gap-2">
        <Ribbon
          title={t("home.runningLow")}
          count={low.length}
          open={lowOpen}
          controlsId="home-running-low"
          aside={<Link to="/list" className={STOCK_PILL} onClick={() => setCartPane("stock")}><span className="min-w-0 text-center">{t("home.pantry")}</span><ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" /></Link>}
          onToggle={() => setLowOpen((value) => !value)}
        >
          {low.length === 0 ? (
            <p className="max-w-full text-sm leading-snug text-pretty text-muted">
              {t(!hasOwnStock ? "home.emptyStock" : needsHistory ? "status.insufficient" : "home.nothingLow")}
            </p>
          ) : (
            <ul className="grid gap-2">
              {low.map((item) => (
                <StockLine
                  key={item.product.id}
                  item={item}
                  planned={inCart(item.product)}
                  onToggle={() => {
                    if (inCart(item.product)) {
                      const before = state;
                      update((current) => removeProductFromCart(current, item.product.id));
                      toast(t("home.unselectLow", { name: productLabel(item.product, t) }), {
                        action: { label: t("home.undo"), onClick: () => replace(before) },
                      });
                      return;
                    }
                    addProduct(item.product.id);
                  }}
                  onHide={() => {
                    const before = state;
                    update((current) => hideRunningLow(current, item.product.id));
                    toast(t("home.hiddenLow"), {
                      action: { label: t("home.undo"), onClick: () => replace(before) },
                    });
                  }}
                  onPostpone={() => {
                    const before = state;
                    update((current) => postponeRunningLow(current, item.product.id));
                    toast(t("home.postponedLow"), {
                      action: { label: t("home.undo"), onClick: () => replace(before) },
                    });
                  }}
                />
              ))}
            </ul>
          )}
        </Ribbon>
        <p className="text-sm leading-snug text-muted">{t("home.runningLowHint")}</p>
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">{t("home.dealsForYou")}</h2>
          <Link to="/deals" className="tap" onClick={() => setDealsView("list")}>
            {t("common.all")}
          </Link>
        </div>
        <div className="grid min-w-0 max-w-full grid-cols-1 gap-2 md:grid-cols-2">
          {deals.length === 0 ? (
            <p className="text-sm leading-snug text-pretty text-muted md:col-span-2">{t(poolOffers.length ? "home.dealsInCart" : "deals.noneDeals")}</p>
          ) : null}
          {deals.map((offer) => {
            const store = placedStores.find((item) => item.id === offer.storeId);
            const money = state.settings.currency;
            const promoMinor = convertMinor(Math.round(offer.promoCents), offer.currency, money);
            const regularMinor = convertMinor(Math.round(offer.regularCents), offer.currency, money);
            const promo = fromMinor(promoMinor, money);
            const regular = fromMinor(regularMinor, money);
            const labelKey = `item.${offer.productId}`;
            return (
              <article key={offer.id} className="flex items-center gap-3 rounded-card bg-card p-3 shadow-card">
                <StoreMark name={store?.name ?? offer.storeName ?? t("common.shop")} tone="mist" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{t(labelKey) === labelKey ? offer.productId : t(labelKey)}</p>
                  <p className="break-words text-sm font-bold text-ink">{store?.name ?? offer.storeName ?? t("common.shop")}</p>
                  <p className="text-sm text-muted">
                    <Cash amount={promo} /> <span className="line-through"><Cash amount={regular} /></span>
                  </p>
                </div>
                <button
                  type="button"
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-accent px-3 text-center text-sm font-bold text-paper"
                  onClick={() => addDeal(offer)}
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
            const rows = offersForStore(store);
            const count = dealCount(store);
            const open = openStore === store.id;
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
                    {rows.map((offer) => {
                      const promo = fromMinor(convertMinor(offer.promoCents, offer.currency, state.settings.currency), state.settings.currency);
                      const regular = fromMinor(convertMinor(offer.regularCents, offer.currency, state.settings.currency), state.settings.currency);
                      const labelKey = `item.${offer.productId}`;
                      const label = t(labelKey) === labelKey ? offer.productId : t(labelKey);
                      return (
                        <li key={offer.id} className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="min-w-0 break-words">{label}</span>
                          <span className="shrink-0 font-bold tabular-nums">
                            <Cash amount={promo} />
                            {regular > promo ? <span className="ml-1 font-normal text-muted line-through"><Cash amount={regular} /></span> : null}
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

function meterPct(amount: number, total: number, currency: Parameters<typeof toCents>[1]) {
  const totalMinor = toCents(total, currency);
  const amountMinor = toCents(amount, currency);
  if (totalMinor <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((amountMinor * 100) / totalMinor)));
}

function Meter({ amount, total, currency, tone, label }: { amount: number; total: number; currency: Parameters<typeof toCents>[1]; tone: "ink" | "accent" | "primary"; label: string }) {
  const width = meterPct(amount, total, currency);
  const fill = tone === "ink" ? "bg-ink" : tone === "accent" ? "bg-accent" : "bg-primary";
  return (
    <span className="mt-1.5 grid gap-1">
      <span className="block h-2 overflow-hidden rounded-full bg-line" aria-hidden>
        <span className={`block h-full rounded-full ${fill}`} style={{ width: `${width}%` }} />
      </span>
      <span className="text-xs font-bold text-muted">{label}</span>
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
