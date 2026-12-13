import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { inPantry, listItemName, productLabel, suggestPrice } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { normalizeName, round2 } from "@/lib/ekonomka/ids";
import { addToList, removeListItem, toggleChecked, updateListItem } from "@/lib/ekonomka/mutate";
import { forecastFor, purchasesOf } from "@/lib/ekonomka/predict";
import { QUICK_GROUPS, categoryForLine, guessGroup, matchQuickName, readRecent, rememberQuick, sectionOf, type QuickItem } from "@/lib/ekonomka/quick-catalog";
import { getCartEditor, getCartPane, setCartPane, subscribeCartEditor, subscribeCartPane, takeCartEditor } from "@/lib/ekonomka/nav";
import { useT } from "@/lib/ekonomka/i18n";
import type { AppState, ListItem, Product } from "@/lib/ekonomka/types";
import { useSheet } from "./sheet-context";
import { CatalogSheet } from "./catalog-sheet";
import { DealsView } from "./deals-view";
import { StockPanel } from "./stock-panel";
import { TalkButton, UnitSwitch, buzz, chipOff, chipOn } from "./ui";
import type { Unit } from "@/lib/ekonomka/types";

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

function trimQty(value: number) {
  const rounded = round2(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function ListView() {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const pane = useSyncExternalStore(subscribeCartPane, getCartPane, getCartPane);
  const stockOpen = pane === "stock";
  const dealsPane = pane === "deals";
  const [catalogOpen, setCatalogOpen] = useState(false);
  const editorTick = useSyncExternalStore(subscribeCartEditor, getCartEditor, () => 0);
  const [grouped, setGrouped] = useState(true);
  const [recent, setRecent] = useState<string[]>(() => readRecent());
  useEffect(() => {
    if (!takeCartEditor()) return;
    setCartPane("list");
  }, [editorTick]);
  const now = Date.now();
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
    if (!grouped) return [{ key: "all", label: "", items: state.list }];
    const map = new Map<string, ListItem[]>();
    for (const item of state.list) {
      const key = sectionOf(item, listItemName(state, item, t));
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    const order = QUICK_GROUPS as readonly string[];
    return [...map.entries()]
      .sort((left, right) => order.indexOf(left[0]) - order.indexOf(right[0]))
      .map(([key, items]) => {
        const labelKey = `quick.cat.${key}`;
        const label = t(labelKey);
        return { key, label: label === labelKey ? key : label, items };
      });
  }, [grouped, state, t]);

  function addQuick(item: QuickItem, unit?: Unit) {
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
        unit: unit ?? item.unit,
        categoryId: item.categoryId,
      }),
    );
    buzz();
  }

  function addCustom(name: string) {
    const hit = matchQuickName(name);
    if (hit) {
      addQuick(hit);
      return;
    }
    const group = guessGroup(name);
    update((current) =>
      addToList(current, {
        customName: name,
        quantity: 1,
        paidUnit: 0,
        priceUnset: true,
        reason: "manual",
        unit: "pcs",
        categoryId: group,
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
    buzz();
    toast(names.length === 1 ? t("list.filledOne", { name: names[0]! }) : t("list.filled", { count: names.length }));
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-full gap-3 overflow-x-hidden px-4 pt-4 pb-36 sm:px-6 md:px-8">
      {dealsPane ? (
        <>
          <button type="button" className="tap w-fit" onClick={() => setCartPane("list")}>{t("common.back")}</button>
          <DealsView embedded />
        </>
      ) : stockOpen ? (
        <>
          <button type="button" className="tap w-fit" onClick={() => setCartPane("list")}>{t("common.back")}</button>
          <h1 className="font-display text-xl leading-tight sm:text-2xl">{t("wallet.pantry")}</h1>
          <StockPanel />
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-3xl leading-none">{t("nav.cart")}</h1>
            <TalkButton onText={addCustom} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={`${chipOff} w-full gap-1`} onClick={fillFromStock}>
              <span className="min-w-0">{t("list.fillStock")}</span>
              {readyToAdd.length > 0 ? <span className="grid min-h-6 min-w-6 shrink-0 place-items-center rounded-full bg-alert px-1.5 text-xs font-bold text-paper tabular-nums">{readyToAdd.length}</span> : null}
            </button>
            <button type="button" className={`${chipOff} w-full`} onClick={() => setCatalogOpen(true)}>
              {t("list.frequent")}
            </button>
            <button type="button" className={`${grouped ? chipOn : chipOff} w-full`} onClick={() => setGrouped(true)}>
              {t("list.bySections")}
            </button>
            <button type="button" className={`${grouped ? chipOff : chipOn} w-full`} onClick={() => setGrouped(false)}>
              {t("list.viewAll")}
            </button>
          </div>
          <button
            type="button"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-3 text-center text-base leading-tight font-bold text-paper"
            onClick={() => {
              if (!state.list.some((item) => item.checked)) {
                toast(t("list.pickBought"));
                return;
              }
              open({ id: "checkout" });
            }}
          >
            {t("list.toStore")}
          </button>
          {state.list.length === 0 ? <p className="rounded-card bg-card p-4 text-base font-bold">{t("list.empty")}</p> : null}
          <div className="grid gap-3">
            {groups.map((group) => (
              <section key={group.key} className="grid gap-2">
                {group.label ? <h2 className="px-1 text-base font-bold text-muted">{group.label}</h2> : null}
                <ul className="grid gap-2">
                  {group.items.map((item) => {
                    const product = item.productId ? state.products.find((entry) => entry.id === item.productId) : undefined;
                    const lineUnit = item.unit ?? product?.unit ?? "pcs";
                    const title = listItemName(state, item, t);
                    const section = sectionOf(item, title);
                    const sectionKey = `quick.cat.${section}`;
                    const sectionLabel = t(sectionKey);
                    const step = lineUnit === "g" || lineUnit === "ml" ? 50 : lineUnit === "kg" || lineUnit === "l" || lineUnit === "lb" ? 0.5 : 1;
                    const shop = item.targetStoreId ? state.stores.find((store) => store.id === item.targetStoreId) : undefined;
                    return (
                      <li key={item.id} className="flex min-w-0 items-start gap-2 rounded-2xl bg-card p-2 shadow-card">
                        <button
                          type="button"
                          aria-label={item.checked ? t("list.inBasket") : t("list.notInBasket")}
                          aria-pressed={item.checked}
                          onClick={() => update((current) => toggleChecked(current, item.id))}
                          className={`grid size-11 shrink-0 place-items-center rounded-xl border border-line ${item.checked ? "bg-primary text-paper" : "bg-paper"}`}
                        >
                          {item.checked ? <Check className="size-5" strokeWidth={3} /> : null}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="text-lg leading-tight font-bold break-words">{title}</p>
                          <span className="mt-1 inline-flex max-w-full rounded-full bg-primary-soft px-2 py-1 text-xs leading-snug font-bold text-ink">{sectionLabel === sectionKey ? section : sectionLabel}</span>
                          {shop ? <p className="mt-1 text-sm leading-snug font-bold break-words text-ink">{shop.name}</p> : null}
                          <div className="mt-2 flex items-center gap-1">
                            <button type="button" className="grid size-11 place-items-center rounded-xl border border-line bg-paper text-lg font-bold" aria-label={t("list.qty")} onClick={() => { const next = round2(item.quantity - step); if (next > 0) update((current) => updateListItem(current, item.id, { quantity: next })); }}>−</button>
                            <span className="min-w-16 flex-1 text-center text-base font-bold tabular-nums">{trimQty(item.quantity)} {t(`unit.${lineUnit}`)}</span>
                            <button type="button" className="grid size-11 place-items-center rounded-xl border border-line bg-paper text-lg font-bold" aria-label={t("list.qty")} onClick={() => update((current) => updateListItem(current, item.id, { quantity: round2(item.quantity + step) }))}>+</button>
                            <button type="button" className="grid size-11 place-items-center rounded-xl border border-line bg-paper text-ink active:bg-primary-soft" aria-label={t("common.remove")} onClick={() => update((current) => removeListItem(current, item.id))}><Trash2 className="size-4" /></button>
                          </div>
                          <div className="mt-2">
                            <UnitSwitch value={lineUnit} onChange={(unit) => update((current) => updateListItem(current, item.id, { unit }))} />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
      <CatalogSheet
        open={catalogOpen}
        recent={recent}
        quantities={quantities}
        itemCount={state.list.length}
        onClose={() => setCatalogOpen(false)}
        onAdd={addQuick}
        onCustom={addCustom}
        onBasket={() => { setCatalogOpen(false); setCartPane("list"); }}
      />
    </main>
  );
}
