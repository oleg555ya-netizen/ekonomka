import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { detectCode, detectCodeFile, parseReceiptQr } from "@/lib/ekonomka/coupon-scan";
import { useCart } from "@/lib/ekonomka/context";
import { useT } from "@/lib/ekonomka/i18n";
import { listItemName, productLabel } from "@/lib/ekonomka/analytics";
import { formatMoney, parseDecimal } from "@/lib/ekonomka/money";
import { addLedgerEntry, addToList, productByBarcode, toggleChecked } from "@/lib/ekonomka/mutate";
import { categoryIconName, categoryName } from "@/lib/ekonomka/categories";
import { SPEND_IDS, type SpendId, type Unit } from "@/lib/ekonomka/types";
import { useSheet } from "./sheet-context";
import { BrandMark } from "./brand-mark";
import { CategoryMark } from "./category-mark";
import { btnPrimary, fieldClass } from "./ui";

const UNITS: Unit[] = ["pcs", "kg", "g", "l"];

type Draft = {
  key: string;
  name: string;
  amount: string;
  qty: string;
  unit: Unit;
  date: string;
  note: string;
  vendor: string;
};

function today() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function blankDraft(vendor = ""): Draft {
  return { key: `d-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: "", amount: "", qty: "1", unit: "pcs", date: today(), note: "", vendor };
}

export function SpendPanel({ categoryId, onBack, onOpenCart }: { categoryId: SpendId; onBack: () => void; onOpenCart: () => void }) {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<SpendId>(categoryId);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [line, setLine] = useState<Draft>(() => blankDraft());
  const [scanning, setScanning] = useState(false);
  const groceries = category === "groceries";

  useEffect(() => {
    setCategory(categoryId);
    setDrafts([]);
    setLine(blankDraft());
    setScanning(false);
  }, [categoryId]);

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        timer = window.setInterval(() => {
          if (!videoRef.current) return;
          void detectCode(videoRef.current).then((hit) => {
            if (!hit || stopped) return;
            stopped = true;
            applyScan(hit.text);
            setScanning(false);
          }).catch(() => undefined);
        }, 700);
      } catch {
        if (!stopped) toast(t("coupon.cameraOff"));
        setScanning(false);
      }
    })();
    return () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [scanning]);

  function patch(partial: Partial<Draft>) {
    setLine((current) => ({ ...current, ...partial }));
  }

  function applyScan(text: string) {
    const receipt = parseReceiptQr(text);
    if (receipt && (receipt.storeName || receipt.total || receipt.items.length)) {
      const vendor = receipt.storeName;
      const mapped = receipt.items.length
        ? receipt.items.map((item) => ({ ...blankDraft(vendor), name: item.name || t("sheet.receiptTotal"), amount: item.price || "", qty: item.quantity || "1" }))
        : [{ ...blankDraft(vendor), name: vendor || t("sheet.receiptTotal"), amount: receipt.total, qty: "1" }];
      setDrafts((current) => [...current, ...mapped]);
      if (vendor) patch({ vendor });
      return;
    }
    const product = productByBarcode(state, text.trim());
    const label = product ? productLabel(product, t) : text.trim();
    if (!label) return;
    setDrafts((current) => [...current, { ...blankDraft(line.vendor), name: label, qty: "1", unit: product?.unit ?? "pcs" }]);
  }

  function pushCurrent() {
    if (!line.name.trim()) {
      toast(t("cart.billNeed"));
      return;
    }
    if (!groceries) {
      const amount = parseDecimal(line.amount);
      if (amount == null || amount <= 0) {
        toast(t("cart.billNeed"));
        return;
      }
    }
    setDrafts((current) => [...current, { ...line, key: blankDraft().key }]);
    setLine(blankDraft(line.vendor));
  }

  function saveGroceries(rows: Draft[]) {
    const ready = rows.filter((row) => row.name.trim());
    if (!ready.length) {
      toast(t("cart.billNeed"));
      return;
    }
    update((current) => {
      let next = current;
      for (const row of ready) {
        const price = parseDecimal(row.amount);
        const qty = parseDecimal(row.qty);
        const product = productByBarcode(next, row.name.trim());
        const store = next.stores.find((item) => row.vendor && item.name.toLowerCase() === row.vendor.trim().toLowerCase());
        next = addToList(next, {
          productId: product?.id,
          customName: product ? undefined : row.name.trim(),
          quantity: qty && qty > 0 ? qty : 1,
          paidUnit: price ?? 0,
          priceUnset: price == null,
          storeId: store?.id,
          reason: "manual",
          unit: row.unit,
          categoryId: product?.categoryId ?? "groceries",
        });
      }
      return next;
    });
    setDrafts([]);
    setLine(blankDraft());
    toast(t("cart.billPlan"));
  }

  function saveExpense(rows: Draft[]) {
    const ready = rows.filter((row) => row.name.trim());
    if (!ready.length) {
      toast(t("cart.billNeed"));
      return;
    }
    for (const row of ready) {
      const amount = parseDecimal(row.amount);
      if (amount == null || amount <= 0) {
        toast(t("cart.billNeed"));
        return;
      }
    }
    update((current) => {
      let next = current;
      for (const row of ready) {
        const amount = parseDecimal(row.amount) ?? 0;
        const note = [row.name.trim(), row.vendor.trim(), row.note.trim()].filter(Boolean).join(" · ");
        next = addLedgerEntry(next, {
          entryType: "EXPENSE",
          netAmount: amount,
          categoryId: category,
          note,
          createdAt: row.date ? new Date(`${row.date}T12:00:00`).toISOString() : undefined,
        });
      }
      return next;
    });
    setDrafts([]);
    setLine(blankDraft());
    toast(t("cart.billSaved"));
  }

  function confirm() {
    const rows = line.name.trim() ? [...drafts, line] : drafts;
    if (category === "groceries") saveGroceries(rows);
    else saveExpense(rows);
  }

  const draftCents = drafts.reduce((sum, row) => {
    const amount = parseDecimal(row.amount);
    return sum + (amount == null ? 0 : Math.round(amount * 100));
  }, 0);

  return (
    <section className="grid min-w-0 gap-3">
      <BrandMark />
      <button type="button" className="tap w-fit" onClick={onBack}>
        {t("common.back")}
      </button>
      <h1 className="flex items-center gap-2 font-display text-3xl"><CategoryMark name={categoryIconName(category, state.settings.customCategories)} className="size-7" />{categoryName(state, category, t)}</h1>
      <label className="grid gap-1 text-sm font-bold">
        <span className="inline-flex items-center gap-2"><CategoryMark name={categoryIconName(category, state.settings.customCategories)} />{t("money.category")}</span>
        <select className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value as SpendId)}>
          {SPEND_IDS.map((id) => (
            <option key={id} value={id}>{categoryName(state, id, t)}</option>
          ))}
        </select>
      </label>
      <p className="text-sm font-bold text-muted">{groceries ? t("cart.groceriesHint") : t("cart.billDraft")}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className={btnPrimary} onClick={() => setScanning((value) => !value)}>{t("cart.scanBill")}</button>
        <button type="button" className="inline-flex h-12 w-full items-center justify-center rounded-full border border-line bg-card px-4 font-bold text-ink shadow-card active:bg-primary-soft" onClick={() => fileRef.current?.click()}>
          {t("sheet.photo")}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void detectCodeFile(file).then((hit) => {
              if (!hit) {
                toast(t("coupon.photoNone"));
                return;
              }
              applyScan(hit.text);
            }).catch(() => toast(t("coupon.photoNone")));
          }}
        />
      </div>
      {scanning ? <video ref={videoRef} className="max-h-56 w-full rounded-card bg-ink object-cover" muted playsInline /> : null}
      <div className="grid gap-2">
        <input className={fieldClass} value={line.name} placeholder={t("cart.billName")} onChange={(event) => patch({ name: event.target.value })} />
        {groceries ? (
          <div className="grid grid-cols-3 gap-2">
            <input className={fieldClass} inputMode="decimal" value={line.qty} placeholder={t("cart.billQty")} onChange={(event) => patch({ qty: event.target.value })} />
            <select className={fieldClass} value={line.unit} onChange={(event) => patch({ unit: event.target.value as Unit })}>
              {UNITS.map((unit) => <option key={unit} value={unit}>{t(`unit.${unit}`)}</option>)}
            </select>
            <input className={fieldClass} inputMode="decimal" value={line.amount} placeholder={t("cart.billAmount")} onChange={(event) => patch({ amount: event.target.value })} />
          </div>
        ) : (
          <>
            <input className={fieldClass} inputMode="decimal" value={line.amount} placeholder={t("cart.billAmount")} onChange={(event) => patch({ amount: event.target.value })} />
            <input className={fieldClass} type="date" value={line.date} onChange={(event) => patch({ date: event.target.value })} />
            <input className={fieldClass} value={line.note} placeholder={t("cart.billNote")} onChange={(event) => patch({ note: event.target.value })} />
          </>
        )}
        <input className={fieldClass} value={line.vendor} placeholder={t("cart.billVendor")} onChange={(event) => patch({ vendor: event.target.value })} />
        <button type="button" className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-card px-4 font-bold text-ink shadow-card active:bg-primary-soft" onClick={pushCurrent}>
          {t("cart.billAdd")}
        </button>
      </div>
      {drafts.length ? (
        <ul className="grid gap-2">
          {drafts.map((row) => (
            <li key={row.key} className="grid gap-2 rounded-card bg-card p-3">
              <input className={fieldClass} value={row.name} onChange={(event) => setDrafts((current) => current.map((item) => item.key === row.key ? { ...item, name: event.target.value } : item))} />
              <input className={fieldClass} inputMode="decimal" value={row.amount} placeholder={t("cart.billAmount")} onChange={(event) => setDrafts((current) => current.map((item) => item.key === row.key ? { ...item, amount: event.target.value } : item))} />
            </li>
          ))}
        </ul>
      ) : null}
      {!groceries && drafts.length ? (
        <p className="text-sm font-bold text-muted">{t("cart.billDraft")} · {formatMoney(draftCents / 100, state.settings.currency)}</p>
      ) : null}
      <button type="button" className={btnPrimary} onClick={confirm}>
        {groceries ? t("list.addItem") : t("cart.billConfirm")}
      </button>
      {groceries ? (
        <div className="grid gap-2">
          <button type="button" className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-card px-4 font-bold text-ink shadow-card active:bg-primary-soft" onClick={onOpenCart}>
            {t("list.now")}
          </button>
          <ul className="grid gap-2">
            {state.list.map((item) => (
              <li key={item.id} className="flex items-center gap-2 rounded-card bg-card p-3">
                <input type="checkbox" className="size-5" checked={item.checked} onChange={() => update((current) => toggleChecked(current, item.id))} />
                <span className="min-w-0 flex-1 font-bold">{listItemName(state, item, t)}</span>
                <span className="text-sm">{item.priceUnset ? formatMoney(0, state.settings.currency) : formatMoney(item.paidUnit, state.settings.currency)}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={btnPrimary}
            disabled={!state.list.some((item) => item.checked)}
            onClick={() => open({ id: "checkout" })}
          >
            {t("list.finish")}
          </button>
        </div>
      ) : null}
    </section>
  );
}
