import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ListPlus, Mic, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { lineSaved, listItemName, packageStd, plannedCartCents, suggestPrice } from "@/lib/ekonomka/analytics";
import { inferUnit, parseNamedAmount, retargetMeasure, splitSpokenItems } from "@/lib/ekonomka/amount";
import { catalogCategory } from "@/lib/ekonomka/categories";
import { useCart } from "@/lib/ekonomka/context";
import { fromCents, lineCents, toCents } from "@/lib/ekonomka/ids";
import { activeLocale, useT } from "@/lib/ekonomka/i18n";
import { addMoreToLine, addToCart, matchPlannedItem, payCheckedCart, removeListItem, toggleChecked, updateListItem } from "@/lib/ekonomka/mutate";
import { formatMoney, fromMinor, parseAmountMinor, toMinor } from "@/lib/ekonomka/money";
import { getCartEditor, getCartPane, setCartPane, subscribeCartEditor, subscribeCartPane, takeCartEditor } from "@/lib/ekonomka/nav";
import { categoryForNamedLine, guessSpend, isPlannedReturn, isPlaceholderName, matchQuickName } from "@/lib/ekonomka/quick-catalog";
import type { ListItem, Product, Unit } from "@/lib/ekonomka/types";
import { asUnit } from "@/lib/ekonomka/units";
import { startDictation, type DictationFail } from "@/lib/ekonomka/voice";
import { StockPanel } from "./stock-panel";
import { BrandMark } from "./brand-mark";
import { QtyPill, shownQty } from "./qty-pill";
import { SheetFrame, btnPrimary, buzz } from "./ui";

const CART_TAB =
  "inline-flex min-h-12 w-full min-w-0 items-center justify-center gap-2 rounded-full border border-primary px-2 py-2 text-center text-sm leading-tight font-bold";

type VoiceLine = {
  key: string;
  name: string;
  quantity: number;
  unit: Unit;
  duplicate: boolean;
  catalogId?: string;
  productId?: string;
  categoryId?: string;
  paidUnit: number;
  priceUnset: boolean;
  regularUnit: number | null;
};

type DupOffer = VoiceLine & { lineId: string };

function failKey(reason: DictationFail) {
  if (reason === "denied") return "voice.denied";
  if (reason === "unsupported") return "voice.unsupported";
  if (reason === "insecure") return "voice.insecure";
  return "voice.failed";
}

export function ListView() {
  const { state, update, replace } = useCart();
  const t = useT();
  const pane = useSyncExternalStore(subscribeCartPane, getCartPane, getCartPane);
  const stockOpen = pane === "stock";
  const editorTick = useSyncExternalStore(subscribeCartEditor, getCartEditor, () => 0);
  const voice = useRef<{ stop: () => void } | null>(null);
  const paying = useRef(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState("");
  const [spoken, setSpoken] = useState("");
  const [drafts, setDrafts] = useState<VoiceLine[]>([]);
  const [dups, setDups] = useState<DupOffer[]>([]);

  useEffect(() => {
    if (!takeCartEditor()) return;
    setCartPane("list");
  }, [editorTick]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.isSecureContext === false) setVoiceHint(t("voice.insecure"));
  }, [t]);

  useEffect(() => () => {
    voice.current?.stop();
    voice.current = null;
  }, []);

  useEffect(() => {
    if (state.list.length === 0 || stockOpen || voiceOpen) {
      setDups([]);
      return;
    }
    setDups((current) => current.filter((offer) => state.list.some((item) => item.id === offer.lineId)));
  }, [state.list, stockOpen, voiceOpen]);

  useEffect(() => {
    paying.current = false;
  }, [state.list, state.receipts]);

  const currency = state.settings.currency;
  const planCents = useMemo(() => plannedCartCents(state.list, currency), [state.list, currency]);
  const planUnset = state.list.filter((item) => item.priceUnset && !isPlannedReturn(item) && !item.held && !item.leaveOut).length;
  const estimate = formatMoney(fromCents(Number.isFinite(planCents) ? planCents : 0, currency), currency);

  function priceOf(productId?: string) {
    if (!productId) return { paidUnit: 0, priceUnset: true, regularUnit: null as number | null };
    const suggestion = suggestPrice(state, productId);
    const paidMinor = Number.isFinite(suggestion.paid) && suggestion.paid > 0 ? toCents(suggestion.paid, currency) : 0;
    const regularMinor =
      suggestion.regular != null && Number.isFinite(suggestion.regular) && suggestion.regular > 0
        ? toCents(suggestion.regular, currency)
        : null;
    return {
      paidUnit: paidMinor > 0 ? fromCents(paidMinor, currency) : 0,
      priceUnset: paidMinor <= 0,
      regularUnit: regularMinor != null ? fromCents(regularMinor, currency) : null,
    };
  }

  function lineFrom(raw: string, quantity?: number, unit?: Unit): VoiceLine | null {
    const parsed = unit || quantity != null ? null : parseNamedAmount(raw);
    const name = (parsed?.name ?? raw).replace(/\s+/g, " ").trim();
    if (name.length < 2 || isPlaceholderName(name)) return null;
    const hit = matchQuickName(name);
    const nextUnit = unit ?? parsed?.unit ?? hit?.unit ?? inferUnit(name);
    const nextQty = quantity ?? parsed?.quantity ?? 1;
    const safeQty = Number.isFinite(nextQty) && nextQty > 0 ? nextQty : 1;
    const price = priceOf(hit?.productId);
    const key = hit?.id || hit?.productId || name.toLowerCase();
    const probe = {
      catalogId: hit?.id,
      productId: hit?.productId,
      customName: name,
      unit: nextUnit,
    };
    return {
      key,
      name,
      quantity: safeQty,
      unit: nextUnit,
      duplicate: Boolean(matchPlannedItem(state.list, probe, state)),
      catalogId: hit?.id,
      productId: hit?.productId,
      categoryId: catalogCategory(categoryForNamedLine({ catalogId: hit?.id, productId: hit?.productId, categoryId: hit?.categoryId, customName: name }, undefined, name) || guessSpend(name)),
      ...price,
    };
  }

  function previewFrom(text: string) {
    const seen = new Set<string>();
    const rows: VoiceLine[] = [];
    for (const part of splitSpokenItems(text)) {
      const row = lineFrom(part);
      if (!row || seen.has(row.key)) continue;
      seen.add(row.key);
      rows.push(row);
    }
    setDrafts(rows);
  }

  function stopVoice() {
    voice.current?.stop();
    voice.current = null;
    setListening(false);
  }

  function closeVoice() {
    stopVoice();
    setVoiceOpen(false);
    setSpoken("");
    setDrafts([]);
  }

  function openVoice() {
    setCartPane("list");
    setDups([]);
    setVoiceOpen(true);
    if (typeof window !== "undefined" && window.isSecureContext === false) setVoiceHint(t("voice.insecure"));
  }

  function toggleVoice() {
    if (voice.current) {
      stopVoice();
      return;
    }
    const heard = startDictation(
      activeLocale(),
      (text) => {
        const next = text.replace(/\s+/g, " ").trim();
        if (!next) return;
        setSpoken((current) => {
          const merged = current ? `${current}, ${next}` : next;
          previewFrom(merged);
          return merged;
        });
      },
      () => {
        voice.current = null;
        setListening(false);
      },
      (reason) => {
        const key = failKey(reason);
        setVoiceHint(t(key));
        toast(t(key));
      },
    );
    if (!heard) return;
    voice.current = heard;
    setListening(true);
    setVoiceHint("");
  }

  function addDrafts() {
    const fresh: VoiceLine[] = [];
    const pending: DupOffer[] = [];
    for (const row of drafts) {
      const match = matchPlannedItem(state.list, { catalogId: row.catalogId, productId: row.productId, customName: row.name, unit: row.unit }, state);
      if (match) pending.push({ ...row, duplicate: true, lineId: match.id });
      else fresh.push(row);
    }
    if (fresh.length) {
      const before = state;
      const currency = state.settings.currency;
      update((current) =>
        fresh.reduce(
          (next, row) =>
            addToCart(next, {
              catalogId: row.catalogId,
              productId: row.productId,
              customName: row.name,
              quantity: row.quantity,
              unit: row.unit,
              paidMinor: row.priceUnset ? null : toMinor(row.paidUnit, currency),
              priceUnset: row.priceUnset,
              regularMinor: row.regularUnit == null ? null : toMinor(row.regularUnit, currency),
              reason: "manual",
              categoryId: row.categoryId,
            }),
          current,
        ),
      );
      buzz();
      toast(t("list.quickAdded", { count: fresh.length }), {
        action: { label: t("home.undo"), onClick: () => replace(before) },
      });
    }
    if (!fresh.length && !pending.length) {
      toast(t("list.voiceNone"));
      return;
    }
    closeVoice();
    if (pending.length && (state.list.length > 0 || fresh.length > 0)) setDups(pending);
  }

  function dropDup() {
    setDups((current) => current.slice(1));
  }

  function addMoreDup() {
    const offer = dups[0];
    if (!offer) return;
    const line = state.list.find((item) => item.id === offer.lineId)
      ?? matchPlannedItem(state.list, { catalogId: offer.catalogId, productId: offer.productId, customName: offer.name, unit: offer.unit }, state);
    if (!line) {
      dropDup();
      return;
    }
    const next = addMoreToLine(state, line.id, offer.quantity, offer.unit);
    if (!next) {
      toast(t("list.unitClash"));
      return;
    }
    update(() => next);
    buzz();
    dropDup();
  }

  function addVarietyDup() {
    const offer = dups[0];
    if (!offer) return;
    const currency = state.settings.currency;
    update((current) =>
      addToCart(current, {
        catalogId: offer.catalogId,
        productId: offer.productId,
        customName: offer.name,
        quantity: offer.quantity,
        unit: offer.unit,
        paidMinor: offer.priceUnset ? null : toMinor(offer.paidUnit, currency),
        priceUnset: offer.priceUnset,
        regularMinor: offer.regularUnit == null ? null : toMinor(offer.regularUnit, currency),
        reason: "manual",
        categoryId: offer.categoryId,
        asSeparate: true,
      }),
    );
    buzz();
    dropDup();
  }

  function payCart() {
    if (paying.current) return;
    const payable = state.list.filter(
      (item) =>
        item.checked &&
        !item.leaveOut &&
        !item.priceUnset &&
        Number.isFinite(item.paidUnit) &&
        item.paidUnit >= 0 &&
        Number.isFinite(item.quantity) &&
        item.quantity > 0,
    );
    if (!payable.length) {
      const marked = state.list.some((item) => item.checked && !item.leaveOut);
      toast(marked ? t("list.payNeedPrice") : t("list.payNeedCheck"));
      return;
    }
    const before = state;
    paying.current = true;
    const next = payCheckedCart(state);
    if (next === state) {
      paying.current = false;
      toast(t("list.payNeedPrice"));
      return;
    }
    replace(next);
    buzz();
    const left = before.list.filter(
      (item) => item.checked && !item.leaveOut && (item.priceUnset || !Number.isFinite(item.paidUnit)),
    ).length;
    const paidCents = payable.reduce((sum, item) => sum + lineCents(item.paidUnit, item.quantity, currency), 0);
    const paidLabel = formatMoney(fromCents(Number.isFinite(paidCents) ? paidCents : 0, currency), currency);
    toast(left ? `${t("list.paidFact")} · ${paidLabel} · ${t("list.paidLeft", { count: left })}` : `${t("list.paidFact")} · ${paidLabel}`, {
      action: { label: t("list.undoPay"), onClick: () => replace(before) },
    });
  }

  const payReady = state.list.filter(
    (item) =>
      item.checked &&
      !item.leaveOut &&
      !item.priceUnset &&
      Number.isFinite(item.paidUnit) &&
      item.paidUnit >= 0 &&
      Number.isFinite(item.quantity) &&
      item.quantity > 0,
  );
  const payCents = payReady.reduce((sum, item) => sum + lineCents(item.paidUnit, item.quantity, currency), 0);
  function setLinePrice(id: string, raw: string) {
    const minor = parseAmountMinor(raw, currency);
    if (minor == null) return;
    update((current) => updateListItem(current, id, { paidUnit: fromMinor(minor, current.settings.currency), priceUnset: false }));
  }

  function linePack(product: Product | undefined) {
    if (!product || !Number.isFinite(product.unitVolume) || product.unitVolume <= 0) return null;
    const pack = packageStd(product);
    if (!Number.isFinite(pack.qty) || pack.qty <= 0) return null;
    const unit = pack.basis === "kg" ? "kg" : pack.basis === "l" ? "l" : (asUnit(product.unit) ?? "pcs");
    return `${t("sheet.pack")} · ${shownQty(pack.qty)} ${t(`unit.${unit}`)}`;
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-full gap-3 overflow-x-hidden px-4 pt-4 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-6 md:px-8">
      {stockOpen ? (
        <>
          <BrandMark />
          <button type="button" className="tap w-fit" onClick={() => setCartPane("list")}>{t("common.back")}</button>
          <h1 className="font-display text-xl leading-tight sm:text-2xl">{t("wallet.pantry")}</h1>
          <StockPanel />
        </>
      ) : (
        <>
          <div className="min-w-0">
            <BrandMark />
            <h1 className="min-w-0 font-display text-3xl leading-none">{t("nav.cart")}</h1>
          </div>
          <button
            type="button"
            aria-pressed={voiceOpen}
            className={`${CART_TAB} ${voiceOpen ? "bg-primary text-paper" : "bg-primary-soft text-ink"}`}
            onClick={openVoice}
          >
            <ListPlus className="size-5 shrink-0" aria-hidden />
            <span className="min-w-0 whitespace-normal">{t("list.assemble")}</span>
          </button>

          <section className="grid min-w-0 gap-3 rounded-card outline-none">
            <div className="rounded-card bg-card px-4 py-3 shadow-card">
              <p className="text-sm font-bold text-muted">{t("list.estimate")}</p>
              <p className="font-display text-3xl leading-tight tabular-nums">{estimate}</p>
              {planUnset > 0 ? <p className="mt-1 text-sm font-bold text-ink">{t("list.tripUnset", { count: planUnset })}</p> : null}
            </div>
            <Link to="/deals" className={`${CART_TAB} bg-primary-soft text-ink`}>
              {t("list.addDeals")}
            </Link>
            {dups.length > 0 && state.list.length > 0 && !stockOpen && !voiceOpen ? (
              <div className="grid gap-2 rounded-2xl border border-line bg-card px-3 py-2">
                <p className="text-sm leading-snug font-bold break-words">
                  {t("list.alreadyQty", {
                    name: dups[0].name,
                    qty: shownQty(state.list.find((item) => item.id === dups[0].lineId)?.quantity ?? dups[0].quantity),
                    unit: t(`unit.${state.list.find((item) => item.id === dups[0].lineId)?.unit ?? dups[0].unit}`),
                  })}
                </p>
                <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-1">
                  <button type="button" className="min-h-11 rounded-full border border-primary bg-primary px-2 text-xs leading-tight font-bold text-paper" onClick={addMoreDup}>
                    {t("list.addMore")}
                  </button>
                  <button type="button" className="min-h-11 rounded-full border border-primary bg-primary-soft px-2 text-xs leading-tight font-bold text-ink" onClick={addVarietyDup}>
                    {t("list.addVariety")}
                  </button>
                  <button type="button" className="min-h-11 rounded-full border border-line bg-paper px-2 text-xs leading-tight font-bold text-ink" onClick={dropDup}>
                    {t("common.close")}
                  </button>
                </div>
              </div>
            ) : null}
            {state.list.length === 0 ? (
              <p className="rounded-card bg-card p-4 text-base font-bold">{t("list.mineEmpty")}</p>
            ) : (
              <ul className="grid gap-2">
                {state.list.map((item) => {
                  const product = item.productId ? state.products.find((entry) => entry.id === item.productId) : undefined;
                  const lineUnit = item.unit ?? product?.unit ?? "pcs";
                  const title = listItemName(state, item, t);
                  if (isPlaceholderName(title) && !item.productId && !item.catalogId && isPlaceholderName(item.customName)) return null;
                  const deal = item.reason === "discount";
                  const priced = !item.priceUnset && Number.isFinite(item.paidUnit) && item.paidUnit >= 0 && Number.isFinite(item.quantity);
                  const lineAmount = priced ? fromCents(lineCents(item.paidUnit, item.quantity, currency), currency) : null;
                  const saved = priced ? lineSaved(item.paidUnit, item.regularUnit, item.quantity, currency) : 0;
                  const pack = linePack(product);
                  return (
                    <li
                      key={item.id}
                      className={`grid min-w-0 gap-1.5 rounded-2xl border border-line bg-card px-2.5 py-2 ${deal ? "border-accent" : ""}`}
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <p className="min-w-0 text-base leading-tight font-bold break-words">{title}</p>
                            {deal ? <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-paper">{t("list.dealMark")}</span> : null}
                          </div>
                          {pack ? <p className="mt-0.5 text-xs font-bold break-words text-muted">{pack}</p> : null}
                          {item.held ? <p className="mt-0.5 text-xs font-bold break-words text-muted">{t("list.held")}</p> : null}
                          {item.leaveOut ? <p className="mt-0.5 text-xs font-bold break-words text-muted">{t("list.leavePay")}</p> : null}
                        </div>
                        {lineAmount != null ? (
                          <span className="shrink-0 text-right">
                            <span className="block text-sm font-bold tabular-nums">{formatMoney(lineAmount, currency)}</span>
                            {saved > 0 ? <span className="block text-xs font-bold text-primary tabular-nums">{formatMoney(saved, currency)}</span> : null}
                          </span>
                        ) : item.priceUnset ? (
                          <input
                            className="h-11 w-[5.5rem] shrink-0 rounded-2xl border border-line bg-paper px-2 text-right text-sm font-bold tabular-nums"
                            inputMode="decimal"
                            aria-label={t("sheet.linePrice")}
                            placeholder={t("sheet.linePrice")}
                            onBlur={(event) => setLinePrice(item.id, event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") event.currentTarget.blur();
                            }}
                          />
                        ) : null}
                      </div>
                      <div className="flex min-w-0 flex-nowrap items-center gap-1">
                        {isPlannedReturn(item) ? (
                          <span className="min-w-0 flex-1 text-sm font-bold tabular-nums">{shownQty(item.quantity)} {t(`unit.${lineUnit}`)}</span>
                        ) : (
                          <QtyPill
                            quantity={item.quantity}
                            unit={lineUnit}
                            categoryId={item.categoryId}
                            onChange={(next) => update((current) => updateListItem(current, item.id, next))}
                          />
                        )}
                        <button
                          type="button"
                          aria-pressed={item.checked}
                          aria-label={item.checked ? t("list.confirmed") : t("list.markBought")}
                          onClick={() => update((current) => toggleChecked(current, item.id))}
                          className={`ml-auto grid size-11 shrink-0 place-items-center rounded-xl border ${item.checked ? "border-primary bg-primary text-paper" : "border-line bg-paper text-primary"}`}
                        >
                          <Check className="size-4" strokeWidth={3} />
                        </button>
                        <button
                          type="button"
                          className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-paper text-ink"
                          aria-label={t("common.remove")}
                          onClick={() => update((current) => removeListItem(current, item.id))}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                      <div className="flex min-w-0 flex-wrap gap-1">
                        <button
                          type="button"
                          aria-pressed={item.held === true}
                          className={`min-h-11 min-w-0 flex-1 rounded-full border px-2 text-xs leading-tight font-bold ${item.held ? "border-primary bg-primary-soft text-ink" : "border-line bg-paper text-ink"}`}
                          onClick={() => update((current) => updateListItem(current, item.id, { held: !item.held }))}
                        >
                          {item.held ? t("list.resume") : t("list.hold")}
                        </button>
                        <button
                          type="button"
                          aria-pressed={item.leaveOut === true}
                          className={`min-h-11 min-w-0 flex-1 rounded-full border px-2 text-xs leading-tight font-bold ${item.leaveOut ? "border-primary bg-primary-soft text-ink" : "border-line bg-paper text-ink"}`}
                          onClick={() => update((current) => updateListItem(current, item.id, { leaveOut: !item.leaveOut }))}
                        >
                          {item.leaveOut ? t("list.taking") : t("list.leavePay")}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {state.list.length > 0 ? (
              <div className="sticky bottom-0 z-10 grid gap-1 bg-paper pt-2 pb-1">
                <p className="text-center text-sm font-bold text-ink">
                  {t("list.payReady", { count: payReady.length, amount: formatMoney(fromCents(Number.isFinite(payCents) ? payCents : 0, currency), currency) })}
                </p>
                <button type="button" className={btnPrimary} onClick={payCart}>
                  {t("list.payGo")}
                </button>
              </div>
            ) : null}
          </section>
        </>
      )}

      {voiceOpen ? (
        <SheetFrame title={t("list.assemble")} onClose={closeVoice}>
          <div className="grid gap-3">
            <p className="text-sm leading-snug font-bold text-muted">{listening ? t("voice.listening") : t("list.voiceHint")}</p>
            {voiceHint ? <p className="text-sm leading-snug font-bold break-words text-ink">{voiceHint}</p> : null}
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-pressed={listening}
                aria-label={listening ? t("list.voiceStop") : t("list.voiceListen")}
                className={`grid size-14 shrink-0 place-items-center rounded-full border-2 text-paper shadow-card ${listening ? "border-alert bg-alert" : "border-primary bg-primary"}`}
                onClick={toggleVoice}
              >
                <Mic className="size-6" aria-hidden />
              </button>
              <p className="min-w-0 text-sm font-bold">{listening ? t("voice.listening") : t("list.voice")}</p>
            </div>
            <label className="grid gap-1 text-sm font-bold">
              {t("list.voiceManual")}
              <textarea
                className="min-h-24 w-full rounded-2xl border border-line bg-card px-3 py-2 font-bold"
                value={spoken}
                placeholder={t("sheet.name")}
                onChange={(event) => {
                  const next = event.target.value;
                  setSpoken(next);
                  previewFrom(next);
                }}
              />
            </label>
            <section className="grid gap-2">
              <h3 className="text-sm font-bold text-muted">{t("list.voicePreview")}</h3>
              {drafts.length === 0 ? (
                <p className="rounded-2xl bg-card px-3 py-3 text-sm font-bold">{t("list.voiceNone")}</p>
              ) : (
                <ul className="grid gap-2">
                  {drafts.map((row) => (
                    <li key={row.key} className="grid gap-2 rounded-2xl border border-line bg-card p-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <p className="min-w-0 text-base font-bold break-words">{row.name}</p>
                        {row.duplicate ? <span className="rounded-full bg-accent-soft px-2 py-1 text-xs font-bold text-ink">{t("list.voiceDup")}</span> : null}
                      </div>
                      <QtyPill
                        quantity={row.quantity}
                        unit={row.unit}
                        categoryId={row.categoryId}
                        onChange={(next) => setDrafts((current) => current.map((item) => {
                          if (item.key !== row.key) return item;
                          if (next.unit === item.unit) return { ...item, ...next };
                          const scaled = retargetMeasure({ quantity: item.quantity, unit: item.unit, paidUnit: item.paidUnit, regularUnit: item.regularUnit }, next.unit);
                          return {
                            ...item,
                            quantity: next.quantity,
                            unit: next.unit,
                            paidUnit: scaled.paidUnit ?? item.paidUnit,
                            regularUnit: scaled.regularUnit,
                          };
                        }))}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <button type="button" className={`${CART_TAB} bg-primary text-paper`} onClick={addDrafts}>
              {t("list.addLine")}
            </button>
          </div>
        </SheetFrame>
      ) : null}
    </main>
  );
}
