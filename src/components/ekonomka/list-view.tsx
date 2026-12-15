import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Check, Trash2 } from "lucide-react";
import { listItemName, suggestPrice } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { round2 } from "@/lib/ekonomka/ids";
import { addToList, removeListItem, toggleChecked, updateListItem } from "@/lib/ekonomka/mutate";
import { catalogCategory, categoryName } from "@/lib/ekonomka/categories";
import { guessGroup, isPlannedReturn, matchQuickName, sectionOf, stopFor, LIST_STOPS } from "@/lib/ekonomka/quick-catalog";
import { getCartEditor, getCartPane, setCartPane, subscribeCartEditor, subscribeCartPane, takeCartEditor } from "@/lib/ekonomka/nav";
import { useT } from "@/lib/ekonomka/i18n";
import type { ListItem, ListParty } from "@/lib/ekonomka/types";
import { StockPanel } from "./stock-panel";
import { BrandMark } from "./brand-mark";
import { CategoryPicker } from "./category-picker";
import { TalkButton, UnitSwitch, buzz, chipOff, chipOn } from "./ui";

function trimQty(value: number) {
  const rounded = round2(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function listBucket(item: ListItem) {
  if (isPlannedReturn(item)) return item.categoryId === "deposit" ? "deposit" : "return";
  if (item.categoryId?.startsWith("c_")) return item.categoryId;
  return catalogCategory(item.categoryId);
}

export function ListView() {
  const { state, update } = useCart();
  const t = useT();
  const pane = useSyncExternalStore(subscribeCartPane, getCartPane, getCartPane);
  const stockOpen = pane === "stock";
  const editorTick = useSyncExternalStore(subscribeCartEditor, getCartEditor, () => 0);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    if (!takeCartEditor()) return;
    setCartPane("list");
  }, [editorTick]);
  const buckets = useMemo(() => {
    const map = new Map<string, ListItem[]>();
    for (const item of state.list) {
      const id = listBucket(item);
      map.set(id, [...(map.get(id) ?? []), item]);
    }
    return map;
  }, [state.list]);
  const visibleItems = openId ? (buckets.get(openId) ?? []) : [];
  const openLabel = openId === "return" ? t("home.returnMoney") : openId === "deposit" ? t("home.returnBottles") : openId ? (visibleItems.find((item) => item.categoryLabel)?.categoryLabel || categoryName(state, openId, t)) : "";
  const moneyBack = buckets.get("return") ?? [];
  const bottles = buckets.get("deposit") ?? [];

  function addCustom(name: string) {
    const hit = matchQuickName(name);
    if (hit) {
      const suggestion = hit.productId ? suggestPrice(state, hit.productId) : { paid: 0, regular: null as number | null };
      const known = suggestion.paid > 0;
      update((current) =>
        addToList(current, {
          catalogId: hit.id,
          productId: hit.productId,
          quantity: 1,
          paidUnit: known ? suggestion.paid : 0,
          priceUnset: !known,
          regularUnit: suggestion.regular,
          reason: "manual",
          unit: hit.unit,
          categoryId: catalogCategory(hit.categoryId),
        }),
      );
      buzz();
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
        categoryId: catalogCategory(group),
      }),
    );
    buzz();
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-full gap-3 overflow-x-hidden px-4 pt-4 pb-36 sm:px-6 md:px-8">
      {stockOpen ? (
        <>
          <BrandMark />
          <button type="button" className="tap w-fit" onClick={() => setCartPane("list")}>{t("common.back")}</button>
          <h1 className="font-display text-xl leading-tight sm:text-2xl">{t("wallet.pantry")}</h1>
          <StockPanel />
        </>
      ) : (
        <>
          <div className="flex min-w-0 items-center justify-between gap-3">
            <div className="min-w-0">
              <BrandMark />
              <h1 className="min-w-0 font-display text-3xl leading-none">{t("nav.cart")}</h1>
            </div>
            <TalkButton onText={addCustom} />
          </div>
          <CategoryPicker value={openId ?? ""} onChange={(id) => setOpenId((current) => (current === id ? null : id))} />
          {moneyBack.length || bottles.length ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {moneyBack.length ? (
                <button type="button" className={`${openId === "return" ? chipOn : chipOff} w-full whitespace-normal`} onClick={() => setOpenId((current) => (current === "return" ? null : "return"))}>{t("home.returnMoney")}</button>
              ) : null}
              {bottles.length ? (
                <button type="button" className={`${openId === "deposit" ? chipOn : chipOff} w-full whitespace-normal`} onClick={() => setOpenId((current) => (current === "deposit" ? null : "deposit"))}>{t("home.returnBottles")}</button>
              ) : null}
            </div>
          ) : null}
          {state.list.length === 0 ? <p className="rounded-card bg-card p-4 text-base font-bold">{t("list.empty")}</p> : null}
          {openId ? (
          <div className="grid gap-3">
            {[{ key: openId, label: openLabel, items: visibleItems }].map((group) => (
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
                          {isPlannedReturn(item) ? null : <span className="mt-1 inline-flex max-w-full rounded-full bg-primary-soft px-2 py-1 text-xs leading-snug font-bold text-ink">{sectionLabel === sectionKey ? section : sectionLabel}</span>}
                          {shop ? <p className="mt-1 text-sm leading-snug font-bold break-words text-ink">{shop.name}</p> : null}
                          <div className="mt-2 flex items-center gap-1">
                            <button type="button" className="grid size-11 place-items-center rounded-xl border border-line bg-paper text-lg font-bold" aria-label={t("list.qty")} onClick={() => { const next = round2(item.quantity - step); if (next > 0) update((current) => updateListItem(current, item.id, { quantity: next })); }}>−</button>
                            <span className="min-w-16 flex-1 text-center text-base font-bold tabular-nums">{trimQty(item.quantity)} {t(`unit.${lineUnit}`)}</span>
                            <button type="button" className="grid size-11 place-items-center rounded-xl border border-line bg-paper text-lg font-bold" aria-label={t("list.qty")} onClick={() => update((current) => updateListItem(current, item.id, { quantity: round2(item.quantity + step) }))}>+</button>
                            <button type="button" className="grid size-11 place-items-center rounded-xl border border-line bg-paper text-ink active:bg-primary-soft" aria-label={t("common.remove")} onClick={() => update((current) => removeListItem(current, item.id))}><Trash2 className="size-4" /></button>
                          </div>
                          {isPlannedReturn(item) ? null : (
                          <div className="mt-2">
                            <UnitSwitch value={lineUnit} onChange={(unit) => update((current) => updateListItem(current, item.id, { unit }))} />
                          </div>
                          )}
                          <label className="mt-2 grid gap-1 text-sm font-bold">
                            {t("list.price")}
                            <input
                              inputMode="decimal"
                              className="h-11 w-full rounded-full border border-line bg-paper px-3 font-bold"
                              aria-label={t("list.price")}
                              value={item.priceUnset ? "" : String(item.paidUnit)}
                              onChange={(event) => {
                                const raw = event.target.value.trim().replace(",", ".");
                                if (!raw) {
                                  update((current) => updateListItem(current, item.id, { paidUnit: 0, priceUnset: true }));
                                  return;
                                }
                                const next = Number(raw);
                                if (!Number.isFinite(next) || next < 0) return;
                                update((current) => updateListItem(current, item.id, { paidUnit: round2(next), priceUnset: false }));
                              }}
                            />
                          </label>
                          <div className="mt-2 grid grid-cols-3 gap-1">
                            {(["home", "wife", "mom"] as ListParty[]).map((party) => (
                              <button
                                key={party}
                                type="button"
                                className={`${item.party === party ? chipOn : chipOff} w-full px-1 text-sm!`}
                                onClick={() => update((current) => updateListItem(current, item.id, { party }))}
                              >
                                {t(`list.party.${party}`)}
                              </button>
                            ))}
                          </div>
                          {isPlannedReturn(item) ? null : (
                          <div className="mt-2 grid grid-cols-2 gap-1">
                            {LIST_STOPS.map((stop) => (
                              <button
                                key={stop}
                                type="button"
                                className={`${stopFor(item) === stop ? chipOn : chipOff} w-full px-1 text-sm! whitespace-normal`}
                                onClick={() => update((current) => updateListItem(current, item.id, { stop }))}
                              >
                                {t(`list.stop.${stop}`)}
                              </button>
                            ))}
                          </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {group.items.length === 0 ? <p className="rounded-card bg-card p-4 text-base font-bold">{t("list.catEmpty")}</p> : null}
              </section>
            ))}
          </div>
          ) : null}
        </>
      )}
    </main>
  );
}
