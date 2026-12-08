import { useRef, useState } from "react";
import { Mic } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { activeLocale, useT } from "@/lib/ekonomka/i18n";
import { addLedgerEntry, addToList } from "@/lib/ekonomka/mutate";
import { parseDecimal } from "@/lib/ekonomka/money";
import { SPEND_IDS, SPEND_SUBS, type SpendId } from "@/lib/ekonomka/types";
import { listenOnce, parseVoice, type VoiceDraft } from "@/lib/ekonomka/voice";
import { canUse } from "@/lib/ekonomka/upgrade";
import { useSheet } from "./sheet-context";
import { SheetFrame, btnPrimary, btnSecondary, fieldClass } from "./ui";

const EMPTY: VoiceDraft = { kind: "expense", amount: null, categoryId: "groceries", note: "", item: "" };

export function LedgerSheet({ voice = false }: { voice?: boolean }) {
  const { state, update } = useCart();
  const { close, open } = useSheet();
  const t = useT();
  const [draft, setDraft] = useState<VoiceDraft>(EMPTY);
  const [showTax, setShowTax] = useState(false);
  const [tax, setTax] = useState("");
  const [amountText, setAmountText] = useState("");
  const [listening, setListening] = useState(false);
  const session = useRef<{ stop: () => void } | null>(null);
  const subs = SPEND_SUBS.filter((item) => item.parentId === draft.categoryId);

  function apply(text: string) {
    const next = parseVoice(text);
    setDraft({ ...next, categoryId: next.categoryId ?? (next.kind === "income" ? null : "groceries") });
    setAmountText(next.amount == null ? "" : String(next.amount));
  }

  function hold() {
    const heard = listenOnce(
      activeLocale(),
      (text) => apply(text),
      () => setListening(false),
    );
    if (!heard) {
      toast(t("voice.unsupported"));
      return;
    }
    session.current = heard;
    setListening(true);
  }

  function release() {
    session.current?.stop();
    session.current = null;
    setListening(false);
  }

  function save() {
    if (draft.kind === "item") {
      if (!draft.item.trim()) return;
      update((current) => addToList(current, { customName: draft.item.trim(), quantity: 1, paidUnit: draft.amount ?? 1, regularUnit: null, reason: "manual" }));
      toast(t("list.added"));
      close();
      return;
    }
    const amount = parseDecimal(amountText) ?? 0;
    if (amount <= 0) return;
    update((current) =>
      addLedgerEntry(current, {
        entryType: draft.kind === "income" ? "INCOME" : draft.kind === "refund" ? "REFUND" : "EXPENSE",
        netAmount: amount,
        taxReservedAmount: showTax ? parseDecimal(tax) ?? 0 : 0,
        categoryId: draft.kind === "income" ? null : draft.categoryId,
        subcategoryId: subs[0]?.id ?? null,
        note: draft.note,
        allocations: draft.kind === "income" ? [{ target: "budget", amount }] : [],
      }),
    );
    close();
  }

  return (
    <SheetFrame title={voice ? t("voice.heard") : t("money.title")} onClose={close}>
      <p className="mb-3 text-sm text-muted">{t("money.optional")}</p>
      <button
        type="button"
        className={btnSecondary}
        onPointerDown={hold}
        onPointerUp={release}
        onPointerLeave={release}
      >
        <Mic className="size-4" /> {listening ? t("voice.listening") : t("voice.hold")}
      </button>
      {draft.note ? <p className="mt-2 text-sm font-bold">{t("voice.heard")}: {draft.note}</p> : null}
      <div className="mt-3 grid grid-cols-4 gap-1">
        {(["expense", "refund", "income", "item"] as const).map((kind) => (
          <button key={kind} type="button" className={`h-10 rounded-full text-sm font-bold ${draft.kind === kind ? "bg-ink text-paper" : "bg-card"}`} onClick={() => setDraft({ ...draft, kind })}>
            {t(kind === "item" ? "list.addItem" : `money.${kind}`)}
          </button>
        ))}
      </div>
      {draft.kind === "item" ? (
        <input className={`${fieldClass} mt-3`} value={draft.item} placeholder={t("list.itemName")} onChange={(event) => setDraft({ ...draft, item: event.target.value })} />
      ) : (
        <label className="mt-3 grid gap-1 text-sm font-semibold">
          {t("money.category")}
          <select
            className={fieldClass}
            value={draft.categoryId ?? "groceries"}
            disabled={draft.kind === "income"}
            onChange={(event) => setDraft({ ...draft, categoryId: event.target.value as SpendId })}
          >
            {SPEND_IDS.filter((id) => state.settings.spendVisible[id] !== false).map((id) => (
              <option key={id} value={id}>
                {t(`spend.${id}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="mt-3 grid gap-1 text-sm font-semibold">
        {t("money.net")}
        <input className={fieldClass} inputMode="decimal" value={amountText} placeholder="0" onChange={(event) => setAmountText(event.target.value)} />
      </label>
      {draft.kind === "income" ? (
        <>
          <button
            type="button"
            className="mt-2 text-sm font-bold text-primary"
            onClick={() => {
              if (!canUse(state, "taxIncome")) {
                open({ id: "pro" });
                return;
              }
              setShowTax((value) => !value);
            }}
          >
            {t("money.showTax")}
          </button>
          {showTax ? (
            <input className={`${fieldClass} mt-2`} inputMode="decimal" placeholder={t("money.tax")} value={tax} onChange={(event) => setTax(event.target.value)} />
          ) : null}
        </>
      ) : null}
      <input className={`${fieldClass} mt-3`} placeholder={t("money.note")} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
      <button type="button" className={`${btnPrimary} mt-3`} onClick={save}>
        {t("money.confirm")}
      </button>
    </SheetFrame>
  );
}
