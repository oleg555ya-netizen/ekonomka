import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { useT } from "@/lib/ekonomka/i18n";
import { dayKey } from "@/lib/ekonomka/money";
import { detectCode, matchStoreId, parseCouponText, readCouponImage, type CouponDraft, type ScanKind } from "@/lib/ekonomka/coupon-scan";
import { addCoupon, couponIsActive, couponsForStore, removeCoupon, setCouponUsed } from "@/lib/ekonomka/mutate";
import type { BarcodeFormat, Coupon } from "@/lib/ekonomka/types";
import { BarcodeSvg } from "./barcode";
import { buzz } from "./ui";

async function copyCode(code: string, copied: string) {
  try {
    await navigator.clipboard.writeText(code);
    toast(copied);
  } catch {
    toast(code);
  }
}

export function CouponMatches({ storeIds }: { storeIds: string[] }) {
  const { state } = useCart();
  const t = useT();
  const today = dayKey(new Date());
  const groups = storeIds
    .map((id) => ({ id, name: state.stores.find((store) => store.id === id)?.name ?? "", coupons: couponsForStore(state, id, today) }))
    .filter((group) => group.coupons.length > 0);
  if (!groups.length) return null;
  return (
    <section className="grid gap-2">
      {groups.map((group) => (
        <div key={group.id} className="rounded-card bg-card p-3 shadow-card">
          <p className="text-sm font-bold text-muted">{t("coupon.forStore", { store: group.name })}</p>
          <ul className="mt-2 grid gap-2">
            {group.coupons.map((coupon) => (
              <li key={coupon.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-bold">{coupon.code}</span>
                  {coupon.codeKind ? <span className="block text-sm font-bold text-primary">{t(coupon.codeKind === "barcode" ? "coupon.kindBarcode" : "coupon.kindQr")}</span> : null}
                  <span className="block truncate text-sm text-muted">{coupon.discount}</span>
                </span>
                <button type="button" className="h-11 shrink-0 rounded-full bg-primary px-3 text-sm font-bold text-paper" onClick={() => void copyCode(coupon.code, t("coupon.copied"))}>
                  {t("coupon.copy")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function presentFormat(coupon: Coupon): BarcodeFormat {
  if (coupon.codeKind !== "barcode") return "QR";
  const digits = coupon.code.replace(/\D/g, "");
  if (digits.length === 8) return "EAN8";
  if (digits.length === 12 || digits.length === 13) return "EAN13";
  return "CODE128";
}

function statusOf(coupon: Coupon, today: string) {
  if (coupon.used) return "used" as const;
  if (coupon.expiresAt && coupon.expiresAt < today) return "expired" as const;
  return "active" as const;
}

export function CouponsPanel() {
  const { state, update } = useCart();
  const t = useT();
  const today = dayKey(new Date());
  const [open, setOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [reading, setReading] = useState(false);
  const [presentId, setPresentId] = useState<string | null>(null);
  const [storeId, setStoreId] = useState(state.stores[0]?.id ?? "other");
  const [storeName, setStoreName] = useState("");
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [notes, setNotes] = useState("");
  const [codeKind, setCodeKind] = useState<ScanKind | "">("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const coupons = state.coupons ?? [];
  const present = coupons.find((coupon) => coupon.id === presentId) ?? null;
  const field = "h-11 w-full min-w-0 rounded-xl border border-line bg-paper px-3 text-base";
  const storeNames = state.stores.map((store) => store.name);

  function applyDraft(draft: CouponDraft) {
    const matched = matchStoreId(state, draft.storeName);
    setStoreId(matched ?? (draft.storeName ? "other" : (state.stores[0]?.id ?? "other")));
    setStoreName(matched ? "" : draft.storeName);
    setCode(draft.code);
    setDiscount(draft.discount);
    setExpiresAt(draft.expiresAt);
    setNotes(draft.notes);
    setCodeKind(draft.codeKind ?? "");
    setOpen(true);
    setScanning(false);
    if (draft.code || draft.discount || draft.storeName) toast(t("coupon.scanned"));
    else toast(t("coupon.photoNone"));
  }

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
            const draft = parseCouponText(hit.text, storeNames);
            if (!draft.code) draft.code = hit.text.trim();
            draft.codeKind = hit.kind;
            applyDraft(draft);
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

  function save() {
    const other = storeId === "other";
    const store = other ? null : state.stores.find((item) => item.id === storeId);
    const name = other ? storeName.trim() : (store?.name ?? "");
    if (!name || !code.trim()) {
      toast(t("coupon.need"));
      return;
    }
    update((current) =>
      addCoupon(current, {
        storeId: store?.id ?? null,
        storeName: name,
        code,
        discount,
        expiresAt: expiresAt || null,
        notes,
        codeKind: codeKind || undefined,
      }),
    );
    setCode("");
    setDiscount("");
    setExpiresAt("");
    setNotes("");
    setCodeKind("");
    setStoreName("");
    setOpen(false);
    buzz();
  }

  return (
    <section className="grid gap-3">
      <div>
        <h2 className="font-display text-2xl leading-tight">{t("coupon.title")}</h2>
        <p className="mt-1 text-sm text-muted">{t("coupon.free")}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="h-12 rounded-full bg-ink text-base font-bold text-paper" onClick={() => setScanning((value) => !value)}>
          {scanning ? t("common.back") : t("coupon.scan")}
        </button>
        <label className="inline-flex h-12 cursor-pointer items-center justify-center rounded-full bg-card text-center text-base font-bold">
          {reading ? t("coupon.reading") : t("coupon.photo")}
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setReading(true);
              void readCouponImage(file, storeNames)
                .then((draft) => {
                  if (draft) applyDraft(draft);
                  else toast(t("coupon.photoNone"));
                })
                .catch(() => toast(t("coupon.photoNone")))
                .finally(() => setReading(false));
            }}
          />
        </label>
      </div>
      {scanning ? (
        <div className="overflow-hidden rounded-card bg-ink">
          <video ref={videoRef} className="h-52 w-full object-cover" muted playsInline />
        </div>
      ) : null}
      {present ? (
        <section className="grid justify-items-center gap-3 rounded-card bg-card p-4 shadow-card">
          <p className="text-sm font-bold text-muted">{present.storeName}</p>
          <p className="font-display text-3xl leading-none">{present.code}</p>
          {present.discount ? <p className="text-base font-bold">{present.discount}</p> : null}
          {present.codeKind ? <p className="text-sm font-bold text-primary">{t(present.codeKind === "barcode" ? "coupon.kindBarcode" : "coupon.kindQr")}</p> : null}
          <BarcodeSvg value={present.code} format={presentFormat(present)} tall />
          <button type="button" className="h-11 rounded-full bg-primary px-4 text-base font-bold text-paper" onClick={() => void copyCode(present.code, t("coupon.copied"))}>
            {t("coupon.copy")}
          </button>
          <button type="button" className="h-11 text-base font-bold text-primary" onClick={() => setPresentId(null)}>
            {t("common.back")}
          </button>
        </section>
      ) : null}
      {coupons.length === 0 ? <p className="rounded-card bg-card p-4 text-base">{t("coupon.empty")}</p> : null}
      <ul className="grid gap-2 md:grid-cols-2">
        {coupons.map((coupon) => {
          const status = statusOf(coupon, today);
          const active = couponIsActive(coupon, today);
          return (
            <li key={coupon.id} className={`grid gap-2 rounded-card bg-card p-3 shadow-card ${active ? "" : "opacity-70"}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-bold text-muted">{coupon.storeName}</p>
                <span className={`shrink-0 rounded-full px-2 py-1 text-sm font-bold ${status === "active" ? "bg-primary-soft text-primary" : "bg-paper text-muted"}`}>
                  {t(status === "used" ? "coupon.used" : status === "expired" ? "coupon.expired" : "coupon.active")}
                </span>
              </div>
              <p className="truncate font-display text-2xl leading-none">{coupon.code}</p>
              {coupon.codeKind ? <p className="text-sm font-bold text-primary">{t(coupon.codeKind === "barcode" ? "coupon.kindBarcode" : "coupon.kindQr")}</p> : null}
              {coupon.discount ? <p className="text-base font-bold">{coupon.discount}</p> : null}
              {coupon.expiresAt ? <p className="text-sm text-muted">{t("coupon.until", { date: coupon.expiresAt })}</p> : null}
              {coupon.notes ? <p className="text-sm text-muted">{coupon.notes}</p> : null}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="h-11 rounded-full bg-primary text-sm font-bold text-paper" onClick={() => void copyCode(coupon.code, t("coupon.copied"))}>
                  {t("coupon.copy")}
                </button>
                <button type="button" className="h-11 rounded-full bg-paper text-sm font-bold" onClick={() => setPresentId(coupon.id)}>
                  {t("coupon.show")}
                </button>
              </div>
              <button type="button" className="h-11 rounded-full bg-paper text-sm font-bold" onClick={() => update((current) => setCouponUsed(current, coupon.id, !coupon.used))}>
                {coupon.used ? t("coupon.markActive") : t("coupon.markUsed")}
              </button>
              <button type="button" className="h-11 rounded-full text-sm font-bold text-alert" onClick={() => update((current) => removeCoupon(current, coupon.id))}>
                {t("common.remove")}
              </button>
            </li>
          );
        })}
      </ul>
      {open ? (
        <form
          className="grid gap-2 rounded-card bg-card p-3"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label className="grid gap-1 text-sm font-semibold">
            {t("coupon.store")}
            <select className={field} value={storeId} onChange={(event) => setStoreId(event.target.value)}>
              {state.stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
              <option value="other">{t("coupon.otherStore")}</option>
            </select>
          </label>
          {storeId === "other" ? (
            <label className="grid gap-1 text-sm font-semibold">
              {t("coupon.storeName")}
              <input className={field} value={storeName} onChange={(event) => setStoreName(event.target.value)} />
            </label>
          ) : null}
          <label className="grid gap-1 text-sm font-semibold">
            {t("coupon.code")}
            <input className={field} value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {t("coupon.offer")}
            <input className={field} value={discount} placeholder={t("coupon.offerHint")} onChange={(event) => setDiscount(event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {t("coupon.expires")}
            <input className={field} type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {t("coupon.notes")}
            <input className={field} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
          <button type="submit" className="h-12 rounded-full bg-ink text-base font-bold text-paper">
            {t("coupon.save")}
          </button>
        </form>
      ) : (
        <button type="button" className="h-12 rounded-full bg-primary text-base font-bold text-paper" onClick={() => setOpen(true)}>
          {t("coupon.add")}
        </button>
      )}
    </section>
  );
}
