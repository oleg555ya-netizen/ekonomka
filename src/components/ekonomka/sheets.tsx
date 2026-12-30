import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeftRight, CalendarClock, Camera, Keyboard, Landmark, ScanBarcode, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { inferUnit, retargetMeasure } from "@/lib/ekonomka/amount";
import { CURRENCIES } from "@/lib/ekonomka/catalog";
import { useCart } from "@/lib/ekonomka/context";
import { budgetSnapshot, listItemName, productLabel, suggestPrice } from "@/lib/ekonomka/analytics";
import { fromCents, lineCents, normalizeName, round2, toCents } from "@/lib/ekonomka/ids";
import { dayKey, formatMoney, parseDecimal, rateBetween, toMinor } from "@/lib/ekonomka/money";
import {
  BARCODE_FORMATS,
  PAY_NETWORKS,
  addBank,
  addLoyalty,
  addStore,
  atCardLimit,
  addToCart,
  checkout,
  updateListItem,
  closePlannedSpendWithReceipt,
  commitPurchase,
  convertCurrency,
  matchPlannedItem,
  productByBarcode,
  setBudget,
} from "@/lib/ekonomka/mutate";
import { SPEND_IDS, type BarcodeFormat, type CurrencyCode, type Measure, type PayNetwork, type StoreCategory, type Tone, type Unit } from "@/lib/ekonomka/types";
import { catalogCategory } from "@/lib/ekonomka/categories";
import { CategoryPicker } from "./category-picker";
import { CouponMatches } from "./coupons";
import { PeriodPanel } from "./calendar";
import { BarcodeSvg, displayCode } from "./barcode";
import { useSheet, type PurchasePrefill } from "./sheet-context";
import { QtyPill } from "./qty-pill";
import { RecurringSheet } from "./recurring-sheet";
import { DaySheet } from "./day-sheet";
import { SpendPlanSheet } from "./spend-plan-sheet";
import { SheetFrame, btnPrimary, btnSecondary, buzz, fieldClass, sheetPanel, toneClass } from "./ui";
import { SubscriptionPanel } from "./subscription-panel";
import { isPlannedReturn, matchQuickName } from "@/lib/ekonomka/quick-catalog";
import { asStockUnit, measureOfUnit } from "@/lib/ekonomka/stock-unit";
import { matchPlannedSpendForReceipt } from "@/lib/ekonomka/planned";
import { detectCode, detectCodeFile, parseReceiptQr, type ScanHit } from "@/lib/ekonomka/coupon-scan";
import { canUse, recordScan } from "@/lib/ekonomka/upgrade";
import { LedgerSheet } from "./ledger-sheet";
import { useT, activeLocale } from "@/lib/ekonomka/i18n";

type Line = {
  key: string;
  name: string;
  categoryId: string;
  quantity: string;
  unit: Unit;
  measure: Measure;
  volume: string;
  paid: string;
  regular: string;
  promo: boolean;
  barcode?: string;
  productId?: string;
  unitTouched?: boolean;
};

function makeLine(seed?: Partial<Line>): Line {
  return {
    key: Math.random().toString(36).slice(2, 8),
    name: "",
    categoryId: "pantry",
    quantity: "1",
    unit: "pcs",
    measure: "count",
    volume: "1",
    paid: "",
    regular: "",
    promo: false,
    ...seed,
  };
}

export function Sheets() {
  const { sheet, close } = useSheet();
  if (!sheet) return null;
  if (sheet.id === "menu") return <MenuSheet onClose={close} />;
  if (sheet.id === "plan") return <PlanSheet onClose={close} />;
  if (sheet.id === "purchase") return <PurchaseSheet key={sheet.prefill?.barcode ?? sheet.prefill?.storeName ?? sheet.prefill?.productId ?? "new"} prefill={sheet.prefill} />;
  if (sheet.id === "scan") return <ScanSheet />;
  if (sheet.id === "loyalty") return <LoyaltySheet />;
  if (sheet.id === "bank") return <BankSheet />;
  if (sheet.id === "card") return <CardStage cardId={sheet.cardId} />;
  if (sheet.id === "budget") return <BudgetSheet />;
  if (sheet.id === "currency") return <CurrencySheet />;
  if (sheet.id === "calendar") return <CalendarSheet />;
  if (sheet.id === "store") return <StoreSheet />;
  if (sheet.id === "checkout") return <CheckoutSheet />;
  if (sheet.id === "money") return <LedgerSheet />;
  if (sheet.id === "bill") return <RecurringSheet date={sheet.date} />;
  if (sheet.id === "day") return <DaySheet date={sheet.date} />;
  if (sheet.id === "spend") return <SpendPlanSheet date={sheet.date} spendId={sheet.spendId} />;
  return <ProSheet />;
}

function MenuSheet({ onClose }: { onClose: () => void }) {
  const { open } = useSheet();
  const t = useT();
  const actions = [
    { label: t("sheet.toList"), icon: ShoppingCart, sheet: { id: "plan" as const } },
    { label: t("sheet.scanBarcode"), icon: ScanBarcode, sheet: { id: "scan" as const } },
    { label: t("sheet.enterPurchase"), icon: Keyboard, sheet: { id: "purchase" as const } },
    { label: t("sheet.addLoyalty"), icon: Camera, sheet: { id: "loyalty" as const } },
    { label: t("sheet.addBank"), icon: Landmark, sheet: { id: "bank" as const } },
    { label: t("money.title"), icon: ArrowLeftRight, sheet: { id: "money" as const } },
    { label: t("bill.add"), icon: CalendarClock, sheet: { id: "bill" as const } },
  ];
  return (
    <SheetFrame title={t("sheet.add")} onClose={onClose}>
      <div className="grid gap-1.5">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-primary bg-primary-soft px-3 py-1.5 text-center text-sm font-bold leading-snug text-ink active:brightness-95"
            onClick={() => open(action.sheet)}
          >
            <action.icon className="size-4 shrink-0" /> {action.label}
          </button>
        ))}
      </div>
    </SheetFrame>
  );
}

function PlanSheet({ onClose }: { onClose: () => void }) {
  const { state, update, replace } = useCart();
  const t = useT();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [categoryId, setCategoryId] = useState("groceries");
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState<Unit>("pcs");
  const [unitTouched, setUnitTouched] = useState(false);

  function save(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title) {
      toast(t("cat.needName"));
      return;
    }
    const paid = price.trim() === "" ? null : parseDecimal(price);
    const custom = state.settings.customCategories?.find((item) => item.id === categoryId);
    const before = state;
    update((current) =>
      addToCart(current, {
        customName: title,
        quantity,
        paidMinor: paid == null ? null : toMinor(paid, current.settings.currency),
        priceUnset: paid == null,
        reason: "manual",
        unit: unitTouched ? unit : inferUnit(title),
        categoryId,
        categoryLabel: custom?.name,
      }),
    );
    buzz();
    toast(t("home.added"), { action: { label: t("home.undo"), onClick: () => replace(before) } });
    onClose();
  }

  return (
    <SheetFrame title={t("sheet.toList")} onClose={onClose}>
      <form className="grid gap-3" onSubmit={save}>
        <input
          className={fieldClass}
          placeholder={t("sheet.name")}
          value={name}
          onChange={(event) => {
            const next = event.target.value;
            setName(next);
            if (!unitTouched) setUnit(inferUnit(next));
          }}
        />
        <QtyPill
          quantity={quantity}
          unit={unit}
          categoryId={categoryId}
          onChange={(next) => {
            if (next.unit !== unit) {
              setUnitTouched(true);
              const paid = price.trim() === "" ? null : parseDecimal(price);
              const scaled = retargetMeasure({ quantity, unit, paidUnit: paid }, next.unit);
              if (paid != null && scaled.paidUnit != null && Number.isFinite(scaled.paidUnit)) {
                setPrice(String(scaled.paidUnit).replace(".", ","));
              }
            }
            setQuantity(next.quantity);
            setUnit(next.unit);
          }}
        />
        <input className={fieldClass} inputMode="decimal" placeholder={t("sheet.paid")} value={price} onChange={(event) => setPrice(event.target.value)} />
        <CategoryPicker value={categoryId} onChange={setCategoryId} />
        <button type="submit" className={btnPrimary}>{t("common.add")}</button>
      </form>
    </SheetFrame>
  );
}

function PurchaseSheet({ prefill }: { prefill?: PurchasePrefill }) {
  const { state, update } = useCart();
  const { close, open } = useSheet();
  const t = useT();
  const matched = prefill?.productId
    ? state.products.find((product) => product.id === prefill.productId)
    : prefill?.barcode
      ? productByBarcode(state, prefill.barcode)
      : undefined;
  const planned = matched
    ? matchPlannedItem(state.list, { productId: matched.id, catalogId: matched.catalogId, customName: matched.name })
    : undefined;
  const plannedUnit = asStockUnit(planned?.unit) ?? matched?.unit;
  const suggested = matched ? suggestPrice(state, matched.id) : { paid: 0, regular: null as number | null };
  const namedStore = prefill?.storeName
    ? state.stores.find((store) => store.name.trim().toLowerCase() === prefill.storeName!.trim().toLowerCase())
    : undefined;
  const [storeId, setStoreId] = useState(namedStore?.id ?? state.stores.find((store) => store.preferred)?.id ?? state.stores[0]?.id ?? "");
  const [when, setWhen] = useState(() => dayKey(new Date()));
  const [cardId, setCardId] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(state.settings.currency);
  const [rate, setRate] = useState("1");
  const [tax, setTax] = useState("0");
  const [matchAsk, setMatchAsk] = useState<{ spendId: string; title: string } | null>(null);
  const [lines, setLines] = useState<Line[]>(() => {
    if (prefill?.lines?.length) {
      return prefill.lines.map((line) => makeLine({ name: line.name, quantity: line.quantity || "1", paid: line.paid, barcode: line.barcode }));
    }
    return [
      makeLine(
        matched
          ? {
              name: matched.name,
              categoryId: matched.categoryId,
              unit: plannedUnit ?? matched.unit,
              measure: plannedUnit ? measureOfUnit(plannedUnit) : matched.measure,
              volume: String(matched.unitVolume),
              paid: suggested.paid ? String(suggested.paid) : "",
              regular: suggested.regular ? String(suggested.regular) : "",
              promo: Boolean(suggested.regular && suggested.regular > suggested.paid),
              barcode: matched.barcode,
              productId: matched.id,
            }
          : { name: prefill?.name ?? "", barcode: prefill?.barcode },
      ),
    ];
  });

  function save(event: FormEvent) {
    event.preventDefault();
    if (!storeId) {
      toast(t("sheet.needShop"));
      return;
    }
    const parsed = lines
      .map((line) => ({
        name: line.name.trim(),
        categoryId: line.categoryId,
        quantity: Number(line.quantity.replace(",", ".")),
        unit: line.unit,
        unitTouched: line.unitTouched,
        measure: line.measure,
        unitVolume: Number(line.volume.replace(",", ".")) || 1,
        paidUnit: parseDecimal(line.paid) ?? 0,
        regularUnit: line.regular.trim() === "" ? null : parseDecimal(line.regular),
        promo: line.promo,
        barcode: line.barcode,
        productId: line.productId,
      }))
      .filter((line) => line.name && line.quantity > 0);
    if (!parsed.length) {
      toast(t("sheet.needItem"));
      return;
    }
    if (prefill?.barcode && !canUse(state, "ocr")) {
      toast(t("pro.quota"));
      open({ id: "pro" });
      return;
    }
    const fx = currency === state.settings.currency ? 1 : parseDecimal(rate) || rateBetween(currency, state.settings.currency);
    update((current) => {
      const used = new Set<string>();
      const lines = parsed.map((line) => {
        const wanted = normalizeName(line.name);
        const hit = current.list.find((item) => {
          if (used.has(item.id) || isPlannedReturn(item)) return false;
          if (line.productId && item.productId === line.productId) return true;
          const custom = item.customName ? normalizeName(item.customName) : "";
          if (custom && wanted && custom === wanted) return true;
          const product = item.productId ? current.products.find((entry) => entry.id === item.productId) : undefined;
          const label = product ? normalizeName(product.name) : "";
          return Boolean(label && wanted && label === wanted);
        });
        if (!hit) return line;
        used.add(hit.id);
        const unit = line.unitTouched
          ? (asStockUnit(line.unit) ?? asStockUnit(hit.unit) ?? line.unit)
          : (asStockUnit(hit.unit) ?? asStockUnit(line.unit) ?? line.unit);
        return {
          ...line,
          unit,
          measure: measureOfUnit(unit),
          party: hit.party,
          categoryId: line.categoryId && line.categoryId !== "pantry" ? line.categoryId : hit.categoryId || line.categoryId,
        };
      });
      const saved = commitPurchase(current, {
        storeId,
        bankCardId: cardId || null,
        purchasedAt: new Date(`${when}T12:00:00`).toISOString(),
        currency,
        exchangeRateToBase: fx,
        taxAmount: parseDecimal(tax) ?? 0,
        lines,
      });
      const scanned = prefill?.barcode ? recordScan(saved) : saved;
      if (!used.size) return scanned;
      return { ...scanned, list: scanned.list.filter((item) => !used.has(item.id)) };
    });
    buzz();
    toast(t("sheet.savedPurchase"));
    const draft = {
      id: "draft",
      storeId,
      bankCardId: cardId || null,
      purchasedAt: new Date(`${when}T12:00:00`).toISOString(),
      currency,
      baseCurrency: state.settings.currency,
      exchangeRateToBase: fx,
      taxAmount: parseDecimal(tax) ?? 0,
      items: parsed.map((line, index) => ({
        id: `draft-${index}`,
        productId: line.productId ?? "",
        quantity: line.quantity,
        unitVolume: line.unitVolume,
        regularUnit: line.regularUnit,
        paidUnit: line.paidUnit,
        saved: 0,
        promo: line.promo,
      })),
    };
    const match = matchPlannedSpendForReceipt(
      {
        ...state,
        products: [
          ...state.products,
          ...parsed.filter((line) => line.name).map((line, index) => ({
            id: line.productId || `draft-name-${index}`,
            name: line.name,
            normalizedName: normalizeName(line.name),
            categoryId: line.categoryId || "pantry",
            unit: line.unit,
            measure: line.measure,
            unitVolume: line.unitVolume,
            tracked: false,
            cycleBias: 0,
            depletedAt: null,
          })),
        ],
      },
      {
        ...draft,
        items: draft.items.map((item, index) => ({
          ...item,
          productId: parsed[index]?.productId || `draft-name-${index}`,
        })),
      },
    );
    if (match) {
      setMatchAsk({ spendId: match.id, title: match.title });
      return;
    }
    close();
  }

  if (matchAsk) {
    return (
      <SheetFrame title={t("sheet.newPurchase")} onClose={close}>
        <div className="grid gap-3">
          <p className="text-sm font-bold break-words">{t("home.receiptMatch", { name: matchAsk.title })}</p>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              update((current) => {
                const receipt = current.receipts.at(-1);
                return receipt ? closePlannedSpendWithReceipt(current, matchAsk.spendId, receipt.id) : current;
              });
              close();
            }}
          >
            {t("home.closeWithReceipt")}
          </button>
          <button type="button" className={btnSecondary} onClick={close}>{t("home.keepPlan")}</button>
        </div>
      </SheetFrame>
    );
  }

  return (
    <SheetFrame title={t("sheet.newPurchase")} onClose={close}>
      <form className="grid gap-3" onSubmit={save}>
        <label className="grid gap-1 text-sm font-semibold">
          {t("sheet.shop")}
          <select className={fieldClass} value={storeId} onChange={(event) => setStoreId(event.target.value)}>
            {state.stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {t("sheet.date")}
          <input className={fieldClass} type="date" value={when} onChange={(event) => setWhen(event.target.value)} required />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {t("sheet.paidWith")}
          <select className={fieldClass} value={cardId} onChange={(event) => setCardId(event.target.value)}>
            <option value="">{t("sheet.noCard")}</option>
            {state.bankCards.map((card) => (
              <option key={card.id} value={card.id}>
                {card.alias} · {card.lastFour}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-1 text-sm font-semibold">
            {t("sheet.currency")}
            <select
              className={fieldClass}
              value={currency}
              onChange={(event) => {
                const next = event.target.value as CurrencyCode;
                setCurrency(next);
                setRate(String(rateBetween(next, state.settings.currency)));
              }}
            >
              {CURRENCIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {t("sheet.tax")}
            <input className={fieldClass} inputMode="decimal" value={tax} onChange={(event) => setTax(event.target.value)} />
          </label>
        </div>
        {currency !== state.settings.currency ? (
          <label className="grid gap-1 text-sm font-semibold">
            {t("sheet.rateTo", { code: state.settings.currency })}
            <input className={fieldClass} inputMode="decimal" value={rate} onChange={(event) => setRate(event.target.value)} />
          </label>
        ) : null}
        {lines.map((line, index) => (
          <fieldset key={line.key} className="grid gap-2 rounded-card bg-card p-3">
            <legend className="px-1 text-sm font-bold">{t("sheet.item", { n: index + 1 })}</legend>
            <input
              className={fieldClass}
              placeholder={t("sheet.name")}
              value={line.name}
              list="product-names"
              onChange={(event) => patch(setLines, line.key, { name: event.target.value })}
              onBlur={(event) => {
                const quick = matchQuickName(event.target.value);
                if (!quick) return;
                const next: Partial<Line> = { categoryId: catalogCategory(quick.categoryId) };
                if (!line.unitTouched) {
                  next.unit = quick.unit;
                  next.measure = measureOfUnit(quick.unit);
                }
                patch(setLines, line.key, next);
              }}
            />
            <QtyPill
              quantity={Number(line.quantity.replace(",", ".")) || 1}
              unit={line.unit}
              categoryId={line.categoryId}
              onChange={(next) => {
                const measure = measureOfUnit(next.unit);
                const paid = parseDecimal(line.paid);
                const regular = line.regular.trim() === "" ? null : parseDecimal(line.regular);
                const scaled = next.unit === line.unit
                  ? null
                  : retargetMeasure({ quantity: Number(line.quantity.replace(",", ".")) || 1, unit: line.unit, paidUnit: paid, regularUnit: regular }, next.unit);
                patch(setLines, line.key, {
                  quantity: String(next.quantity),
                  unit: next.unit,
                  unitTouched: next.unit !== line.unit ? true : line.unitTouched,
                  measure,
                  ...(scaled?.converted && scaled.paidUnit != null ? { paid: String(scaled.paidUnit).replace(".", ",") } : {}),
                  ...(scaled?.converted && scaled.regularUnit != null ? { regular: String(scaled.regularUnit).replace(".", ",") } : {}),
                });
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <input className={fieldClass} inputMode="decimal" aria-label={t("sheet.pricePaid")} placeholder={t("sheet.paid")} value={line.paid} onChange={(event) => patch(setLines, line.key, { paid: event.target.value })} />
              <input className={fieldClass} inputMode="decimal" aria-label={t("sheet.regularPrice")} placeholder={t("sheet.regular")} value={line.regular} onChange={(event) => patch(setLines, line.key, { regular: event.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select className={fieldClass} value={catalogCategory(line.categoryId)} onChange={(event) => patch(setLines, line.key, { categoryId: event.target.value })}>
                {SPEND_IDS.map((id) => (
                  <option key={id} value={id}>{t(`cat.${id}`)}</option>
                ))}
                {(state.settings.customCategories ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <input className={fieldClass} inputMode="decimal" aria-label={t("sheet.pack")} value={line.volume} onChange={(event) => patch(setLines, line.key, { volume: event.target.value })} />
            </div>
            <button type="button" className="h-11 rounded-full bg-paper text-sm font-bold" onClick={() => patch(setLines, line.key, { promo: !line.promo })}>
              {line.promo ? t("sheet.promoOn") : t("sheet.promoOff")}
            </button>
          </fieldset>
        ))}
        <datalist id="product-names">
          {state.products.map((product) => (
            <option key={product.id} value={product.name} label={productLabel(product, t)} />
          ))}
        </datalist>
        <button type="button" className={btnSecondary} onClick={() => setLines((current) => [...current, makeLine()])}>
          {t("sheet.addItem")}
        </button>
        <button type="submit" className={btnPrimary}>
          {t("sheet.savePurchase")}
        </button>
      </form>
    </SheetFrame>
  );
}

function patch(setLines: (recipe: (lines: Line[]) => Line[]) => void, key: string, partial: Partial<Line>) {
  setLines((lines) => lines.map((line) => (line.key === key ? { ...line, ...partial } : line)));
}

function ScanSheet() {
  const { state } = useCart();
  const { close, open } = useSheet();
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const [found, setFound] = useState<ScanHit | null>(null);
  const [manual, setManual] = useState("");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    let busy = false;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setLive(true);
        timer = window.setInterval(() => {
          if (!videoRef.current || busy || stopped) return;
          busy = true;
          void detectCode(videoRef.current)
            .then((hit) => {
              if (hit && !stopped) setFound(hit);
            })
            .catch(() => undefined)
            .finally(() => {
              busy = false;
            });
        }, 800);
      } catch {
        setLive(false);
      }
    })();
    return () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const receipt = found?.kind === "qr" ? parseReceiptQr(found.text) : null;
  const code = manual || (receipt?.items.length ? "" : receipt?.productCode || (receipt ? "" : found?.text ?? ""));
  const product = code ? productByBarcode(state, code) : undefined;

  return (
    <SheetFrame title={t("sheet.scanTitle")} onClose={close}>
      <div className="overflow-hidden rounded-card bg-ink">
        <video ref={videoRef} className={`h-48 w-full object-cover ${live ? "" : "hidden"}`} muted playsInline />
        {live ? null : <p className="p-4 text-sm text-paper">{t("sheet.cameraOff")}</p>}
      </div>
      <label className="mt-3 grid gap-1 text-sm font-semibold">
        {t("sheet.typeCode")}
        <input className={fieldClass} value={manual} onChange={(event) => setManual(event.target.value)} placeholder={t("sheet.barcode")} />
      </label>
      <label className="mt-3 grid gap-1 text-sm font-semibold">
        {t("sheet.photo")}
        <input
          className={fieldClass}
          type="file"
          accept="image/*"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void detectCodeFile(file).then((hit) => {
              if (hit) setFound(hit);
              else toast(t("sheet.photoNone"));
            }).catch(() => toast(t("sheet.photoNone")));
          }}
        />
      </label>
      <p className="mt-3 text-sm font-bold">{t("sheet.samples")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {state.products.slice(0, 6).map((item) => (
          <button key={item.id} type="button" className="min-h-11 rounded-full border border-line bg-card px-3 text-sm font-bold text-ink active:bg-primary-soft" onClick={() => { setFound(null); setManual(item.barcode ?? item.id); }}>
            {productLabel(item, t)}
          </button>
        ))}
      </div>
      {receipt && (receipt.items.length > 0 || receipt.storeName || receipt.total) ? (
        <div className="mt-4 rounded-card bg-card p-3">
          <p className="font-bold">{t("sheet.qrReceipt")}</p>
          {receipt.storeName ? <p className="text-sm text-muted">{receipt.storeName}</p> : null}
          {receipt.total ? <p className="text-sm text-muted">{receipt.total}</p> : null}
          {receipt.items.length ? <p className="text-sm text-muted">{receipt.items.map((item) => item.name).join(", ")}</p> : null}
          <div className="mt-3 grid gap-2">
            <button
              type="button"
              className={btnPrimary}
              onClick={() => open({
                id: "purchase",
                prefill: {
                  storeName: receipt.storeName,
                  lines: receipt.items.length
                    ? receipt.items.map((item) => ({ name: item.name, quantity: item.quantity, paid: item.price, barcode: item.barcode }))
                    : [{ name: t("sheet.receiptTotal"), quantity: "1", paid: receipt.total, barcode: receipt.productCode }],
                },
              })}
            >
              {t("sheet.receipt")}
            </button>
          </div>
        </div>
      ) : code ? (
        <div className="mt-4 rounded-card bg-card p-3">
          <p className="font-bold">{product ? productLabel(product, t) : t("sheet.newProduct")}</p>
          <p className="text-sm text-muted">{code}</p>
          <div className="mt-3 grid gap-2">
            <button
              type="button"
              className={btnPrimary}
              onClick={() => open({ id: "purchase", prefill: { barcode: code, productId: product?.id, name: product?.name } })}
            >
              {t("sheet.receipt")}
            </button>
          </div>
        </div>
      ) : null}
    </SheetFrame>
  );
}

function LoyaltySheet() {
  const { state, update } = useCart();
  const { close, open } = useSheet();
  const t = useT();
  const [storeId, setStoreId] = useState(state.stores.find((store) => store.preferred)?.id ?? "");
  const [custom, setCustom] = useState("");
  const [number, setNumber] = useState("");
  const [format, setFormat] = useState<BarcodeFormat>("EAN13");
  const [tone, setTone] = useState<Tone>("navy");
  const [notes, setNotes] = useState("");

  function save(event: FormEvent) {
    event.preventDefault();
    if (!number.trim()) {
      toast(t("sheet.needNumber"));
      return;
    }
    if (atCardLimit(state, "loyalty")) {
      open({ id: "pro" });
      return;
    }
    update((current) =>
      addLoyalty(current, {
        storeId: storeId || null,
        customStoreName: custom.trim() || null,
        number: number.trim(),
        format,
        tone,
        notes,
      }),
    );
    toast(t("sheet.cardSaved"));
    close();
  }

  return (
    <SheetFrame title={t("sheet.loyaltyTitle")} onClose={close}>
      <form className="grid gap-3" onSubmit={save}>
        <label className="grid gap-1 text-sm font-semibold">
          {t("sheet.shop")}
          <select className={fieldClass} value={storeId} onChange={(event) => setStoreId(event.target.value)}>
            <option value="">{t("common.other")}</option>
            {state.stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>
        {storeId ? null : <input className={fieldClass} placeholder={t("sheet.shopName")} value={custom} onChange={(event) => setCustom(event.target.value)} />}
        <label className="grid gap-1 text-sm font-semibold">
          {t("sheet.number")}
          <input className={fieldClass} value={number} onChange={(event) => setNumber(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {t("sheet.format")}
          <select className={fieldClass} value={format} onChange={(event) => setFormat(event.target.value as BarcodeFormat)}>
            {BARCODE_FORMATS.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <TonePicker value={tone} onChange={setTone} />
        <input className={fieldClass} placeholder={t("sheet.note")} value={notes} onChange={(event) => setNotes(event.target.value)} />
        <p className="text-sm text-muted">{t("sheet.loyaltyLimit")}</p>
        <button className={btnPrimary} type="submit">
          {t("sheet.saveCard")}
        </button>
      </form>
    </SheetFrame>
  );
}

function BankSheet() {
  const { state, update } = useCart();
  const { close, open } = useSheet();
  const t = useT();
  const [alias, setAlias] = useState("");
  const [bank, setBank] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [network, setNetwork] = useState<PayNetwork>("VISA");
  const [currency, setCurrency] = useState<CurrencyCode>(state.settings.currency);
  const [tone, setTone] = useState<Tone>("teal");

  function save(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{4}$/.test(lastFour)) {
      toast(t("sheet.needLast4"));
      return;
    }
    if (atCardLimit(state, "bank")) {
      open({ id: "pro" });
      return;
    }
    update((current) =>
      addBank(current, {
        alias: alias.trim() || t("wallet.cards"),
        bankName: bank.trim() || t("sheet.bank"),
        lastFour,
        network,
        currency,
        tone,
      }),
    );
    toast(t("sheet.bankSaved"));
    close();
  }

  return (
    <SheetFrame title={t("sheet.bankTitle")} onClose={close}>
      <form className="grid gap-3" onSubmit={save}>
        <p className="text-sm text-muted">{t("sheet.bankHint")}</p>
        <input className={fieldClass} placeholder={t("sheet.nickname")} value={alias} onChange={(event) => setAlias(event.target.value)} required />
        <input className={fieldClass} placeholder={t("sheet.bank")} value={bank} onChange={(event) => setBank(event.target.value)} required />
        <input className={fieldClass} inputMode="numeric" maxLength={4} placeholder={t("sheet.last4")} value={lastFour} onChange={(event) => setLastFour(event.target.value.replace(/\D/g, "").slice(0, 4))} required />
        <select className={fieldClass} value={network} onChange={(event) => setNetwork(event.target.value as PayNetwork)}>
          {PAY_NETWORKS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select className={fieldClass} value={currency} onChange={(event) => setCurrency(event.target.value as CurrencyCode)}>
          {CURRENCIES.map((item) => (
            <option key={item.id} value={item.id}>
              {new Intl.DisplayNames(activeLocale(), { type: "currency" }).of(item.id) ?? item.id}
            </option>
          ))}
        </select>
        <TonePicker value={tone} onChange={setTone} />
        <button className={btnPrimary} type="submit">
          {t("sheet.saveCard")}
        </button>
      </form>
    </SheetFrame>
  );
}

function CardStage({ cardId }: { cardId: string }) {
  const { state } = useCart();
  const { close } = useSheet();
  const t = useT();
  const card = state.loyaltyCards.find((item) => item.id === cardId);
  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined;
    const nav = navigator as Navigator & { wakeLock?: { request: (kind: "screen") => Promise<{ release: () => Promise<void> }> } };
    void nav.wakeLock?.request("screen").then((held) => {
      lock = held;
    }).catch(() => undefined);
    return () => {
      void lock?.release();
    };
  }, []);
  if (!card) return null;
  const store = card.storeId ? state.stores.find((item) => item.id === card.storeId) : undefined;
  const title = store?.name ?? card.customStoreName ?? t("sheet.loyaltyTitle");
  const shown = displayCode(card.format, card.number);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-scan pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-ink">
      <div className="flex items-center justify-between px-4 pt-4">
        <p className="font-bold">{title}</p>
        <button type="button" className="h-11 rounded-full bg-ink px-4 font-bold text-paper" onClick={close}>
          {t("sheet.done")}
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center px-4">
        <BarcodeSvg value={card.number} format={card.format} tall />
        <p className="mt-4 text-center text-2xl font-bold tracking-wide">{shown}</p>
        <p className="mt-2 max-w-xs text-center text-sm text-muted">{t("sheet.holdScanner")}</p>
      </div>
    </div>
  );
}

function BudgetSheet() {
  const { state, update } = useCart();
  const { close } = useSheet();
  const t = useT();
  const [raw, setRaw] = useState(String(Math.round(state.settings.monthlyBudget)));
  function press(key: string) {
    setRaw((prev) => {
      if (key === "⌫") return prev.slice(0, -1) || "0";
      if (key === "." && prev.includes(".")) return prev;
      if (prev.replace(".", "").length > 8) return prev;
      if (prev === "0" && key !== ".") return key;
      return prev + key;
    });
  }
  return (
    <SheetFrame title={t("sheet.budgetTitle")} onClose={close}>
      <p className="font-display text-5xl">{formatMoney(Number(raw) || 0, state.settings.currency)}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((key) => (
          <button key={key} type="button" className="h-14 rounded-2xl border border-line bg-card text-xl font-bold text-ink active:bg-primary-soft" onClick={() => press(key)}>
            {key}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`${btnPrimary} mt-3`}
        onClick={() => {
          update((current) => setBudget(current, Number(raw) || 0));
          toast(t("sheet.budgetSaved"));
          close();
        }}
      >
        {t("sheet.saveBudget")}
      </button>
    </SheetFrame>
  );
}

function CurrencySheet() {
  const { state, update } = useCart();
  const { close } = useSheet();
  const t = useT();
  return (
    <SheetFrame title={t("sheet.currencyTitle")} onClose={close}>
      <p className="mb-3 text-sm text-muted">{t("sheet.currencyHint")}</p>
      <div className="grid gap-2">
        {CURRENCIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === state.settings.currency ? btnPrimary : btnSecondary}
            onClick={() => {
              update((current) => convertCurrency(current, item.id, true));
              toast(t("sheet.currencyNow", { code: item.id }));
              close();
            }}
          >
            {item.id} · {new Intl.DisplayNames(activeLocale(), { type: "currency" }).of(item.id) ?? item.id}
          </button>
        ))}
      </div>
    </SheetFrame>
  );
}

function CalendarSheet() {
  const { close } = useSheet();
  const t = useT();
  return (
    <SheetFrame title={t("sheet.periodTitle")} onClose={close}>
      <PeriodPanel editable />
    </SheetFrame>
  );
}

function StoreSheet() {
  const { update } = useCart();
  const { close } = useSheet();
  const t = useT();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<StoreCategory>("market");
  const [tone, setTone] = useState<Tone>("sand");
  const [address, setAddress] = useState("");
  return (
    <SheetFrame title={t("sheet.yourShop")} onClose={close}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          update((current) => addStore(current, { name, category, tone, address }));
          toast(t("sheet.addedShop", { name: name.trim() }));
          close();
        }}
      >
        <input className={fieldClass} placeholder={t("sheet.name")} value={name} onChange={(event) => setName(event.target.value)} required />
        <select className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value as StoreCategory)}>
          {(["grocery", "drugstore", "home", "online", "bakery", "market", "other"] as StoreCategory[]).map((item) => (
            <option key={item} value={item}>
              {t(`storeCat.${item}`)}
            </option>
          ))}
        </select>
        <input className={fieldClass} placeholder={t("sheet.address")} value={address} onChange={(event) => setAddress(event.target.value)} />
        <TonePicker value={tone} onChange={setTone} />
        <button className={btnPrimary} type="submit">
          {t("sheet.saveShop")}
        </button>
      </form>
    </SheetFrame>
  );
}

function unitCentsForTotal(totalCents: number, quantities: number[]) {
  const qty = quantities.map((value) => (Number.isFinite(value) && value > 0 ? value : 1));
  if (!qty.length || totalCents <= 0) return qty.map(() => 0);
  const weights = qty.map((value) => Math.max(1, Math.round(value * 1000)));
  const weightSum = weights.reduce((sum, value) => sum + value, 0);
  const shares: number[] = [];
  let used = 0;
  weights.forEach((weight, index) => {
    if (index === weights.length - 1) shares.push(Math.max(0, totalCents - used));
    else {
      const share = Math.floor((totalCents * weight) / weightSum);
      shares.push(share);
      used += share;
    }
  });
  const units = shares.map((share, index) => Math.max(0, Math.round(share / qty[index]!)));
  const sum = () => units.reduce((acc, unit, index) => acc + Math.round(unit * qty[index]!), 0);
  let drift = totalCents - sum();
  let guard = 0;
  const last = units.length - 1;
  while (drift !== 0 && guard < 4000) {
    const step = drift > 0 ? 1 : -1;
    const next = units[last]! + step;
    if (next < 0) break;
    units[last] = next;
    const nextDrift = totalCents - sum();
    if (Math.abs(nextDrift) >= Math.abs(drift)) {
      units[last] = next - step;
      break;
    }
    drift = nextDrift;
    guard += 1;
  }
  return units;
}

function CheckoutSheet() {
  const { state, update } = useCart();
  const { close } = useSheet();
  const t = useT();
  const checked = state.list.filter((item) => item.checked);
  const [storeId, setStoreId] = useState(checked.find((item) => item.targetStoreId)?.targetStoreId ?? state.stores.find((store) => store.preferred)?.id ?? state.stores[0]?.id ?? "");
  const [cardId, setCardId] = useState(state.bankCards[0]?.id ?? "");
  const [taxRate, setTaxRate] = useState(state.settings.region === "US" || state.settings.region === "CA" ? "8.25" : "0");
  const [receiptTotal, setReceiptTotal] = useState("");
  const snap = budgetSnapshot(state, Date.now());
  const lineTotal = (item: { priceUnset?: boolean; paidUnit: number; quantity: number }) =>
    item.priceUnset || !Number.isFinite(item.paidUnit) || !Number.isFinite(item.quantity) ? 0 : lineCents(item.paidUnit, item.quantity, state.settings.currency);
  const subtotal = fromCents(checked.reduce((sum, item) => sum + lineTotal(item), 0), state.settings.currency);
  const taxPct = parseDecimal(taxRate) ?? 0;
  const tax = round2(subtotal * (Math.max(0, taxPct) / 100));
  const after = round2(snap.available - tax);
  if (!checked.length) {
    return (
      <SheetFrame title={t("sheet.checkout")} onClose={close}>
        <p>{t("sheet.nothingChecked")}</p>
        <button type="button" className={`${btnPrimary} mt-4`} onClick={close}>
          {t("sheet.backCart")}
        </button>
      </SheetFrame>
    );
  }
  return (
    <SheetFrame title={t("sheet.checkout")} onClose={close}>
      <label className="grid gap-1 text-sm font-semibold">
        {t("sheet.shop")}
        <select className={fieldClass} value={storeId} onChange={(event) => setStoreId(event.target.value)}>
          {state.stores.map((store) => (
            <option key={store.id} value={store.id}>
              {store.name}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3">
        <CouponMatches storeIds={storeId ? [storeId] : []} />
      </div>
      <label className="mt-3 grid gap-1 text-sm font-semibold">
        {t("sheet.bankCard")}
        <select className={fieldClass} value={cardId} onChange={(event) => setCardId(event.target.value)}>
          <option value="">{t("sheet.noCard")}</option>
          {state.bankCards.map((card) => (
            <option key={card.id} value={card.id}>
              {card.alias} ···· {card.lastFour}
            </option>
          ))}
        </select>
      </label>
      <ul className="mt-3 grid gap-2">
        {checked.map((item) => {
          const lineStoreId = item.targetStoreId || storeId;
          const lineStore = state.stores.find((store) => store.id === lineStoreId);
          const ownStore = Boolean(item.targetStoreId && item.targetStoreId !== storeId);
          return (
          <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-2">
            <span className="min-w-0">
              <span className="block break-words text-base font-bold">{listItemName(state, item, t)}</span>
              {ownStore && lineStore ? <span className="mt-0.5 block break-words text-sm font-bold text-muted">{lineStore.name}</span> : null}
            </span>
            <input
              className={fieldClass}
              inputMode="decimal"
              aria-label={t("sheet.linePrice")}
              placeholder={t("sheet.linePrice")}
              defaultValue={item.priceUnset ? "" : String(item.paidUnit)}
              onBlur={(event) => {
                const parsed = parseDecimal(event.target.value);
                update((current) => updateListItem(current, item.id, parsed == null ? { paidUnit: 0, priceUnset: true } : { paidUnit: parsed, priceUnset: false }));
              }}
            />
          </li>
          );
        })}
      </ul>
      <label className="mt-3 grid gap-1 text-sm font-semibold">
        {t("sheet.receiptTotal")}
        <input
          className={fieldClass}
          inputMode="decimal"
          value={receiptTotal}
          placeholder="0"
          onChange={(event) => setReceiptTotal(event.target.value)}
          onBlur={() => {
            const parsed = parseDecimal(receiptTotal);
            if (parsed == null || parsed <= 0) return;
            const cents = unitCentsForTotal(toCents(parsed, state.settings.currency), checked.map((item) => item.quantity));
            update((current) => {
              let next = current;
              checked.forEach((item, index) => {
                next = updateListItem(next, item.id, { paidUnit: fromCents(cents[index] ?? 0, current.settings.currency), priceUnset: false });
              });
              return next;
            });
          }}
        />
      </label>
      <label className="mt-3 grid gap-1 text-sm font-semibold">
        {t("sheet.salesTax")}
        <input className={fieldClass} inputMode="decimal" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} />
      </label>
      <div className={`mt-4 rounded-card p-3 ${after < 0 ? "bg-alert-soft text-alert" : "bg-primary-soft text-ink"}`}>
        <p className="text-sm font-bold">{t("list.cartAmount", { amount: formatMoney(subtotal, state.settings.currency) })}</p>
        <p className="text-sm">{t("sheet.tax")} {formatMoney(tax, state.settings.currency)}</p>
        <p className="mt-1 font-bold">{after < 0 ? t("list.overBy", { amount: formatMoney(Math.abs(after), state.settings.currency) }) : t("list.leftAfter", { amount: formatMoney(after, state.settings.currency) })}</p>
      </div>
      <button
        type="button"
        className={`${btnPrimary} mt-4`}
        onClick={() => {
          if (!storeId) return;
          update((current) => checkout(current, { storeId, bankCardId: cardId || null, taxRate: taxPct / 100 }));
          buzz();
          toast(t("sheet.checkedOut"));
          close();
        }}
      >
        {t("sheet.pay")}
      </button>
    </SheetFrame>
  );
}

function ProSheet() {
  const { close } = useSheet();
  const t = useT();
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 md:items-center" onClick={close} role="presentation">
      <div className={sheetPanel} onClick={(event) => event.stopPropagation()}>
        <SubscriptionPanel />
        <button type="button" className="tap mt-3" onClick={close}>
          {t("common.close")}
        </button>
      </div>
    </div>
  );
}

function TonePicker({ value, onChange }: { value: Tone; onChange: (tone: Tone) => void }) {
  const t = useT();
  const tones: Tone[] = ["navy", "teal", "persimmon", "sand", "mist"];
  return (
    <div className="flex gap-2">
      {tones.map((tone) => (
        <button key={tone} type="button" aria-label={t(`tone.${tone}`)} onClick={() => onChange(tone)} className={`size-11 rounded-full ${toneClass(tone)} ${value === tone ? "ring-2 ring-ink ring-offset-2" : ""}`} />
      ))}
    </div>
  );
}
