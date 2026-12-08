import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { activeDeals, budgetSnapshot, dealScore, dealToBase, inPantry, listItemName, productLabel, suggestPrice } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { fromCents, lineCents, normalizeName, round2 } from "@/lib/ekonomka/ids";
import { addToList, checkAll, removeListItem, toggleChecked, updateListItem } from "@/lib/ekonomka/mutate";
import { formatMoney, parseDecimal } from "@/lib/ekonomka/money";
import { forecastFor, purchasesOf } from "@/lib/ekonomka/predict";
import { categoryForLine, readRecent, rememberQuick, type QuickItem } from "@/lib/ekonomka/quick-catalog";
import { getCartEditor, getCartPane, setCartPane, setDealsView, subscribeCartEditor, subscribeCartPane, takeCartEditor } from "@/lib/ekonomka/nav";
import { useT } from "@/lib/ekonomka/i18n";
import type { AppState, ListItem, Product, Unit } from "@/lib/ekonomka/types";
import { useSheet } from "./sheet-context";
import { CatalogSheet } from "./catalog-sheet";
import { CouponMatches } from "./coupons";
import { DealsView } from "./deals-view";
import { StockPanel } from "./stock-panel";
import { PageHeader, StoreMark, buzz } from "./ui";

const LINE_UNITS: Unit[] = ["pcs", "kg", "l", "g"];

function sameName(left?: string, right?: string) {
  if (!left || !right) return false;
  return normalizeName(left) === normalizeName(right);
}

function listed(state: AppState, product: Product, t: (key: string) => string) {
  const label = productLabel(product, t);
  return state.list.some((item) => {
    if (item.productId === product.id) return true;
    if (product.catalogId && (item.catalogId === product.catalogId || item.productId === product.catalogId)) return true;
    return sameName(item.customName, product.name) || sameName(item.customName, label) || sameName(item.catalogId, product.catalogId) || sameName(listItemName(state, item, t), label);
  });
}

function lowStock(state: AppState, now: number) {
  return state.products.filter((product) => {
    if (!inPantry(state, product)) return false;
    const forecast = forecastFor(state, product.id, now);
    return Boolean(forecast && (forecast.status === "running_low" || forecast.status === "empty"));
  });
}

export function ListView() {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const pane = useSyncExternalStore(subscribeCartPane, getCartPane, getCartPane);
  const stockOpen = pane === "stock";
  const dealsPane = pane === "deals";
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const editorTick = useSyncExternalStore(subscribeCartEditor, getCartEditor, () => 0);
  const [view, setView] = useState<"all" | "category" | "store">("all");
  const [dealsOpen, setDealsOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => readRecent());
  useEffect(() => {
    if (!takeCartEditor()) return;
    setCartPane("list");
    setBasketOpen(true);
  }, [editorTick]);
  const now = Date.now();
  const snap = budgetSnapshot(state, now);
  const cartCents = state.list.reduce((sum, item) => sum + (item.priceUnset ? 0 : lineCents(item.paidUnit, item.quantity)), 0);
  const cart = fromCents(cartCents);
  const empty = state.list.length === 0;
  const unset = state.list.filter((item) => item.priceUnset).length;
  const linked = state.list.find((item) => item.targetStoreId && state.loyaltyCards.some((entry) => entry.storeId === item.targetStoreId));
  const store = state.stores.find((item) => item.id === linked?.targetStoreId);
  const card = linked ? state.loyaltyCards.find((item) => item.storeId === linked.targetStoreId) : undefined;
  const deals = useMemo(
    () =>
      activeDeals(state, now)
        .map((deal) => ({ deal, score: dealScore(state, deal, now) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 4),
    [state, now],
  );
  const low = useMemo(() => lowStock(state, now), [state, now]);
  const readyToAdd = low.filter((product) => !listed(state, product, t));
  const quantities = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of state.list) {
      const key = item.catalogId ?? item.productId;
      if (!key) continue;
      map[key] = (map[key] ?? 0) + item.quantity;
    }
    return map;
  }, [state.list]);
  const groups = useMemo(() => {
    if (view === "all") return [{ key: "all", label: "", items: state.list }];
    const map = new Map<string, ListItem[]>();
    for (const item of state.list) {
      const product = item.productId ? state.products.find((entry) => entry.id === item.productId) : undefined;
      const key = view === "store" ? (item.targetStoreId ?? "") : categoryForLine(item, product?.categoryId);
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return [...map.entries()].map(([key, items]) => ({
      key: key || "any",
      label: view === "store"
        ? (state.stores.find((entry) => entry.id === key)?.name ?? t("common.any"))
        : (t(`cat.${key}`) === `cat.${key}` ? key : t(`cat.${key}`)),
      items,
    }));
  }, [state, t, view]);

  function addProduct(productId: string, reason: "manual" | "prediction" | "discount", paid?: number, regular?: number | null, storeId?: string) {
    const product = state.products.find((entry) => entry.id === productId);
    const suggestion = suggestPrice(state, productId);
    const price = paid ?? suggestion.paid;
    const known = price > 0;
    update((current) =>
      addToList(current, {
        productId,
        quantity: 1,
        paidUnit: known ? price : 0,
        priceUnset: !known,
        regularUnit: regular === undefined ? suggestion.regular : regular,
        storeId,
        reason,
        unit: product?.unit,
        categoryId: categoryForLine({ productId }, product?.categoryId),
      }),
    );
    buzz();
    toast(t("list.added"));
  }

  function addQuick(item: QuickItem) {
    rememberQuick(item.id);
    setRecent(readRecent());
    const suggestion = item.productId ? suggestPrice(state, item.productId) : { paid: 0, regular: null };
    const known = suggestion.paid > 0;
    update((current) =>
      addToList(current, {
        catalogId: item.id,
        productId: item.productId,
        quantity: 1,
        paidUnit: known ? suggestion.paid : 0,
        priceUnset: !known,
        regularUnit: suggestion.regular,
        reason: "manual",
        unit: item.unit,
        categoryId: item.categoryId,
      }),
    );
    buzz();
  }

  function addCustom(name: string) {
    update((current) =>
      addToList(current, {
        customName: name,
        quantity: 1,
        paidUnit: 0,
        priceUnset: true,
        reason: "manual",
        unit: "pcs",
        categoryId: "pantry",
      }),
    );
    buzz();
  }

  function fillFromStock() {
    const moment = Date.now();
    const missing = lowStock(state, moment).filter((product) => !listed(state, product, t));
    if (!missing.length) {
      const waiting = lowStock(state, moment);
      if (waiting.length) {
        setCartPane("list");
        setBasketOpen(true);
        toast(t("list.already", { name: productLabel(waiting[0]!, t) }));
        return;
      }
      toast(t("list.fillNone"));
      return;
    }
    const names = missing.map((product) => productLabel(product, t));
    update((current) => {
      let next = current;
      for (const product of missing) {
        if (listed(next, product, t)) continue;
        const fresh = next.products.find((entry) => entry.id === product.id) ?? product;
        const history = purchasesOf(next, fresh.id);
        const last = history[history.length - 1];
        const suggestion = suggestPrice(next, fresh.id);
        const known = suggestion.paid > 0;
        next = addToList(next, {
          productId: fresh.id,
          catalogId: fresh.catalogId,
          quantity: last && last.qty > 0 ? round2(last.qty) : 1,
          paidUnit: known ? suggestion.paid : 0,
          priceUnset: !known,
          regularUnit: suggestion.regular,
          storeId: last?.storeId || undefined,
          reason: "prediction",
          unit: fresh.unit,
          categoryId: categoryForLine({ productId: fresh.id, catalogId: fresh.catalogId }, fresh.categoryId),
        });
      }
      return next;
    });
    setCartPane("list");
    setBasketOpen(true);
    buzz();
    toast(names.length === 1 ? t("list.filledOne", { name: names[0]! }) : t("list.filled", { count: names.length }));
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-full gap-3 overflow-x-hidden px-4 pt-4 pb-36 sm:px-6 md:px-8">
      {dealsPane ? (
        <>
          <button type="button" className="h-10 w-fit text-base font-bold text-primary" onClick={() => setCartPane("list")}>
            {t("common.back")}
          </button>
          <DealsView embedded />
        </>
      ) : stockOpen ? (
        <>
          <button type="button" className="h-10 w-fit text-base font-bold text-primary" onClick={() => setCartPane("list")}>
            {t("common.back")}
          </button>
          <h1 className="font-display text-xl leading-tight sm:text-2xl">{t("wallet.pantry")}</h1>
          <StockPanel />
        </>
      ) : basketOpen ? (
        <>
          <button type="button" className="h-10 w-fit text-base font-bold text-primary" onClick={() => setBasketOpen(false)}>
            {t("common.back")}
          </button>
          <div className="flex items-start justify-between gap-3">
            <h1 className="min-w-0 font-display text-xl leading-tight sm:text-2xl">{t("list.now")}</h1>
            <span className="grid min-h-8 min-w-8 shrink-0 place-items-center rounded-full bg-primary px-2 text-base font-bold text-paper tabular-nums">{state.list.length}</span>
          </div>
          <section className={`rounded-card p-4 ${snap.available < 0 ? "bg-alert-soft text-alert" : "bg-primary-soft"}`}>
            <p className="text-base font-bold">{t("list.cartAmount", { amount: formatMoney(cart, state.settings.currency) })}</p>
            {unset > 0 ? <p className="text-base">{t("list.unsetCount", { count: unset })}</p> : null}
            <p className="font-display text-3xl">
              {snap.available < 0
                ? t("list.overBy", { amount: formatMoney(Math.abs(snap.available), state.settings.currency) })
                : cartCents === 0
                  ? t("home.freeAmount", { amount: formatMoney(snap.available, state.settings.currency) })
                  : t("list.leftAfter", { amount: formatMoney(snap.available, state.settings.currency) })}
            </p>
          </section>
          {card && store ? (
            <button type="button" className="flex items-center gap-3 rounded-card bg-card p-3 text-left shadow-card" onClick={() => open({ id: "card", cardId: card.id })}>
              <StoreMark name={store.name} tone={store.tone} />
              <span>
                <span className="block text-sm font-bold text-muted">{t("deals.loyalty")}</span>
                <span className="font-bold">{store.name}</span>
              </span>
            </button>
          ) : null}
          <CouponMatches storeIds={[...new Set(state.list.map((item) => item.targetStoreId).filter((id): id is string => Boolean(id)))]} />
          {state.list.length ? (
            <div className="flex flex-wrap items-center gap-2">
              {(["all", "category", "store"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  className={`h-10 shrink-0 rounded-full px-3 text-base font-bold ${view === id ? "bg-ink text-paper" : "bg-card text-ink"}`}
                >
                  {t(id === "all" ? "list.viewAll" : id === "category" ? "list.viewCategory" : "list.viewStore")}
                </button>
              ))}
            </div>
          ) : <p className="rounded-card bg-card p-4 text-base font-bold">{t("list.empty")}</p>}
        </>
      ) : (
        <>
          <PageHeader title={t("nav.cart")} />
          <div className="grid grid-cols-2 items-stretch gap-2">
            <button type="button" className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-3 py-2 text-center text-sm font-bold leading-tight text-paper" onClick={() => setCatalogOpen(true)}>
              {t("list.addItem")}
            </button>
            <button type="button" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-card px-2 py-2 text-center text-sm font-bold leading-tight text-ink" onClick={fillFromStock}>
              <span className="min-w-0">{t("list.fillStock")}</span>
              {readyToAdd.length > 0 ? <span className="grid min-h-6 min-w-6 shrink-0 place-items-center rounded-full bg-alert px-1.5 text-xs font-bold text-paper tabular-nums">{readyToAdd.length}</span> : null}
            </button>
          </div>
          <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 rounded-full bg-ink px-4 text-left text-base font-bold leading-tight text-paper" onClick={() => { setCartPane("list"); setBasketOpen(true); }}>
            <span className="min-w-0">{t("list.now")}</span>
            <span className="grid min-w-7 shrink-0 place-items-center rounded-full bg-paper px-2 text-sm text-ink tabular-nums">{state.list.length}</span>
          </button>
          <button type="button" className="flex min-h-12 w-full items-center justify-center rounded-full bg-card px-4 text-base font-bold text-ink" onClick={() => { setBasketOpen(false); setCartPane("stock"); }}>
            {t("wallet.pantry")}
          </button>
          <button type="button" className="flex min-h-12 w-full items-center justify-center rounded-full bg-card px-4 text-base font-bold text-ink" onClick={() => { setBasketOpen(false); setDealsView("list"); setCartPane("deals"); }}>
            {t("nav.deals")}
          </button>
          {empty ? <p className="rounded-card bg-card p-4 text-base font-bold">{t("list.empty")}</p> : null}
        </>
      )}
      {basketOpen ? <div className="grid gap-3">
        {groups.map((group) => (
          <section key={group.key} className="grid gap-2">
            {group.label ? <h2 className="px-1 text-sm font-bold text-muted">{group.label}</h2> : null}
            <ul className="grid gap-2">
              {group.items.map((item) => {
                const product = item.productId ? state.products.find((entry) => entry.id === item.productId) : undefined;
                const lineUnit = item.unit ?? product?.unit ?? "pcs";
                const categoryId = categoryForLine(item, product?.categoryId);
                const quickLabel = t(`quick.cat.${categoryId}`);
                const baseLabel = t(`cat.${categoryId}`);
                const category = quickLabel !== `quick.cat.${categoryId}` ? quickLabel : baseLabel !== `cat.${categoryId}` ? baseLabel : categoryId;
                const cents = item.priceUnset || !Number.isFinite(item.paidUnit) ? 0 : lineCents(item.paidUnit, item.quantity);
                const title = listItemName(state, item, t);
                const units = LINE_UNITS.includes(lineUnit) ? LINE_UNITS : [lineUnit, ...LINE_UNITS];
                return (
                  <li key={item.id} className="min-w-0 rounded-2xl bg-card px-2 py-2 shadow-card">
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        aria-label={item.checked ? t("list.inBasket") : t("list.notInBasket")}
                        aria-pressed={item.checked}
                        onClick={() => update((current) => toggleChecked(current, item.id))}
                        className={`grid size-7 shrink-0 place-items-center rounded-md border border-line ${item.checked ? "bg-primary text-paper" : "bg-paper"}`}
                      >
                        {item.checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
                      </button>
                      {product ? (
                        <Link to="/pantry/$productId" params={{ productId: product.id }} className="min-w-0 flex-1 truncate font-bold">
                          {title}
                        </Link>
                      ) : (
                        <p className="min-w-0 flex-1 truncate font-bold">{title}</p>
                      )}
                      <span className="max-w-[42%] shrink truncate rounded-full bg-paper px-2 py-0.5 text-sm text-muted">{category}</span>
                      <span className={`shrink-0 text-right text-sm font-bold tabular-nums ${item.priceUnset ? "text-muted" : ""}`}>
                        {item.priceUnset ? t("list.noPrice") : formatMoney(fromCents(cents), state.settings.currency)}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem_4.25rem] items-center gap-1">
                      <button
                        type="button"
                        className="h-11 rounded-xl border border-line bg-paper text-base font-bold"
                        aria-label={t("list.qty")}
                        onClick={() => {
                          const step = lineUnit === "pcs" ? 1 : 0.5;
                          const next = round2(item.quantity - step);
                          if (next > 0) update((current) => updateListItem(current, item.id, { quantity: next }));
                        }}
                      >
                        −
                      </button>
                      <QtyField quantity={item.quantity} onCommit={(quantity) => update((current) => updateListItem(current, item.id, { quantity }))} />
                      <button
                        type="button"
                        className="h-11 rounded-xl border border-line bg-paper text-base font-bold"
                        aria-label={t("list.qty")}
                        onClick={() => {
                          const step = lineUnit === "pcs" ? 1 : 0.5;
                          update((current) => updateListItem(current, item.id, { quantity: round2(item.quantity + step) }));
                        }}
                      >
                        +
                      </button>
                      <select
                        aria-label={t(`unit.${lineUnit}`)}
                        className="h-11 w-full min-w-0 rounded-xl border border-line bg-paper px-1 text-base"
                        value={lineUnit}
                        onChange={(event) => update((current) => updateListItem(current, item.id, { unit: event.target.value as Unit }))}
                      >
                        {units.map((unit) => (
                          <option key={unit} value={unit}>
                            {t(`unit.${unit}`)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_2.75rem] items-center gap-1">
                      <PriceField
                        amount={item.paidUnit}
                        unset={item.priceUnset}
                        onCommit={(price) =>
                          update((current) =>
                            updateListItem(current, item.id, price == null ? { paidUnit: 0, priceUnset: true } : { paidUnit: price, priceUnset: false }),
                          )
                        }
                      />
                      <select
                        aria-label={t("common.shop")}
                        className="h-11 w-full min-w-0 truncate rounded-xl border border-line bg-paper px-2 text-base"
                        value={item.targetStoreId ?? ""}
                        onChange={(event) => update((current) => updateListItem(current, item.id, { targetStoreId: event.target.value || undefined }))}
                      >
                        <option value="">{t("common.any")}</option>
                        {state.stores.filter((storeItem) => storeItem.preferred || !storeItem.system || storeItem.region === state.settings.region).slice(0, 16).map((storeItem) => (
                          <option key={storeItem.id} value={storeItem.id}>
                            {storeItem.name}
                          </option>
                        ))}
                      </select>
                      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl text-muted" aria-label={t("common.remove")} onClick={() => update((current) => removeListItem(current, item.id))}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div> : null}
      {!stockOpen && !dealsPane && !basketOpen && deals.length ? (
        <section className="grid gap-2">
          <button type="button" className="flex h-11 items-center justify-between rounded-card bg-card px-3 font-bold" onClick={() => setDealsOpen((open) => !open)} aria-expanded={dealsOpen}>
            <span className="truncate">{t("list.deals")} · {deals.length}</span>
            <ChevronDown className={`size-4 shrink-0 text-muted ${dealsOpen ? "rotate-180" : ""}`} />
          </button>
          {dealsOpen
            ? deals.map(({ deal }) => {
                const shop = state.stores.find((entry) => entry.id === deal.storeId);
                const prices = dealToBase(deal, state.settings.currency);
                const title = t(`item.${deal.productId}`) === `item.${deal.productId}` ? deal.title : t(`item.${deal.productId}`);
                return (
                  <article key={deal.id} className="flex items-center gap-3 rounded-2xl bg-card px-3 py-2 shadow-card">
                    <StoreMark name={shop?.name ?? t("common.shop")} tone={shop?.tone ?? "teal"} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{title}</p>
                      <p className="truncate text-sm text-muted">{shop?.name}</p>
                    </div>
                    <button
                      type="button"
                      className="h-9 shrink-0 rounded-full bg-accent px-3 text-sm font-bold text-paper"
                      onClick={() => addProduct(deal.productId, "discount", prices.promo, prices.regular, deal.storeId)}
                    >
                      {formatMoney(prices.promo, state.settings.currency)}
                    </button>
                  </article>
                );
              })
            : null}
        </section>
      ) : null}
      {basketOpen && !stockOpen && !dealsPane && state.list.length ? (
        <div className="sticky bottom-2 z-10 grid grid-cols-2 items-stretch gap-2">
          <button type="button" className="inline-flex min-h-12 w-full min-w-0 items-center justify-center rounded-full bg-card px-3 py-2 text-center text-sm font-bold leading-tight shadow-card" onClick={() => update((current) => checkAll(current, !current.list.every((item) => item.checked)))}>
            {state.list.every((item) => item.checked) ? t("list.uncheckAll") : t("list.checkAll")}
          </button>
          <button
            type="button"
            className="inline-flex min-h-12 w-full min-w-0 items-center justify-center rounded-full bg-primary px-3 py-2 text-center text-sm font-bold leading-tight text-paper shadow-card disabled:opacity-50"
            disabled={!state.list.some((item) => item.checked)}
            onClick={() => open({ id: "checkout" })}
          >
            {t("list.finish")}
          </button>
        </div>
      ) : null}
      <CatalogSheet
        open={catalogOpen}
        recent={recent}
        quantities={quantities}
        itemCount={state.list.length}
        onClose={() => setCatalogOpen(false)}
        onAdd={addQuick}
        onCustom={addCustom}
        onBasket={() => {
          setCatalogOpen(false);
          setCartPane("list");
          setBasketOpen(true);
        }}
      />
    </main>
  );
}

function QtyField({ quantity, onCommit }: { quantity: number; onCommit: (quantity: number) => void }) {
  const [raw, setRaw] = useState(String(quantity));
  useEffect(() => {
    setRaw(String(quantity));
  }, [quantity]);
  return (
    <input
      className="h-11 w-full min-w-0 rounded-xl border border-line bg-paper px-2 text-base tabular-nums"
      inputMode="decimal"
      value={raw}
      onChange={(event) => setRaw(event.target.value)}
      onBlur={() => {
        const parsed = parseDecimal(raw);
        if (parsed == null || parsed <= 0) {
          setRaw(String(quantity));
          return;
        }
        onCommit(parsed);
      }}
    />
  );
}

function PriceField({ amount, unset, onCommit }: { amount: number; unset?: boolean; onCommit: (price: number | null) => void }) {
  const [raw, setRaw] = useState(unset ? "" : String(amount));
  useEffect(() => {
    setRaw(unset ? "" : String(amount));
  }, [amount, unset]);
  return (
    <input
      className="h-11 w-full min-w-0 rounded-xl border border-line bg-paper px-2 text-base tabular-nums"
      inputMode="decimal"
      step="0.01"
      min="0"
      value={raw}
      placeholder="—"
      onChange={(event) => setRaw(event.target.value)}
      onBlur={() => {
        if (!raw.trim()) {
          onCommit(null);
          return;
        }
        const parsed = parseDecimal(raw);
        if (parsed == null) return;
        onCommit(parsed);
      }}
    />
  );
}
