import { useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { useT } from "@/lib/ekonomka/i18n";
import { addLedgerEntry, addToCart } from "@/lib/ekonomka/mutate";
import { parseDecimal, toMinor } from "@/lib/ekonomka/money";
import { categoryIconName, categoryName, customCategories } from "@/lib/ekonomka/categories";
import { SPEND_IDS, SPEND_SUBS, type SpendId } from "@/lib/ekonomka/types";
import type { VoiceDraft } from "@/lib/ekonomka/voice";
import { canUse } from "@/lib/ekonomka/upgrade";
import { useSheet } from "./sheet-context";
import { SheetFrame, btnPrimary, chipOff, chipOn, fieldClass } from "./ui";
import { CategoryMark } from "./category-mark";

const EMPTY: VoiceDraft = { kind: "expense", amount: null, categoryId: "groceries", note: "", item: "" };

export function LedgerSheet() {
  const { state, update, replace } = useCart();
  const { close, open } = useSheet();
  const t = useT();
  const [draft, setDraft] = useState<VoiceDraft>(EMPTY);
  const [showTax, setShowTax] = useState(false);
  const [tax, setTax] = useState("");
  const [amountText, setAmountText] = useState("");
  const subs = SPEND_SUBS.filter((item) => item.parentId === draft.categoryId);

  function save() {
    if (draft.kind === "item") {
      if (!draft.item.trim()) return;
      const before = state;
      update((current) => addToCart(current, {
        customName: draft.item.trim(),
        quantity: 1,
        paidMinor: draft.amount == null ? null : toMinor(draft.amount, current.settings.currency),
        priceUnset: draft.amount == null,
        regularMinor: null,
        reason: "manual",
      }));
      toast(t("list.added"), { action: { label: t("home.undo"), onClick: () => replace(before) } });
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
    <SheetFrame title={t("money.title")} onClose={close}>
      <p className="mb-3 text-sm text-muted">{t("money.optional")}</p>
      <div className="mt-3 grid grid-cols-4 gap-1">
        {(["expense", "refund", "income", "item"] as const).map((kind) => (
          <button key={kind} type="button" aria-pressed={draft.kind === kind} className={`${draft.kind === kind ? chipOn : chipOff} w-full px-1 whitespace-normal`} onClick={() => setDraft({ ...draft, kind })}>
            {t(kind === "item" ? "list.addItem" : `money.${kind}`)}
          </button>
        ))}
      </div>
      {draft.kind === "item" ? (
        <input className={`${fieldClass} mt-3`} value={draft.item} placeholder={t("list.itemName")} onChange={(event) => setDraft({ ...draft, item: event.target.value })} />
      ) : (
        <label className="mt-3 grid gap-1 text-sm font-semibold">
          <span className="inline-flex items-center gap-2"><CategoryMark name={categoryIconName(draft.categoryId ?? "groceries", state.settings.customCategories)} />{t("money.category")}</span>
          <select
            className={fieldClass}
            value={draft.categoryId ?? "groceries"}
            disabled={draft.kind === "income"}
            onChange={(event) => setDraft({ ...draft, categoryId: event.target.value as SpendId })}
          >
            {[...SPEND_IDS, ...customCategories(state).map((item) => item.id)].filter((id) => state.settings.spendVisible[id] !== false).map((id) => (
              <option key={id} value={id}>
                {categoryName(state, id, t)}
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
            className="tap mt-2 w-fit"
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
