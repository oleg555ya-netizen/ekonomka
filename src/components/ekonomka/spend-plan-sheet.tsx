import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { dayKey, formatMoney, fromMinor, parseAmountMinor, parseDayKey } from "@/lib/ekonomka/money";
import { addPlannedSpend, deletePlannedSpend, updatePlannedSpend } from "@/lib/ekonomka/mutate";
import { useT } from "@/lib/ekonomka/i18n";
import { CategoryPicker } from "./category-picker";
import { useSheet } from "./sheet-context";
import { SheetFrame, btnPrimary, btnSecondary, buzz, fieldClass } from "./ui";

export function SpendPlanSheet({ date, spendId }: { date: string; spendId?: string }) {
  const { state, update } = useCart();
  const { close } = useSheet();
  const t = useT();
  const existing = spendId ? (state.plannedSpends ?? []).find((row) => row.id === spendId) : undefined;
  const [title, setTitle] = useState(existing?.title ?? "");
  const [amount, setAmount] = useState(
    existing?.amountMinor != null ? String(fromMinor(existing.amountMinor, state.settings.currency)).replace(".", ",") : "",
  );
  const [day, setDay] = useState(existing?.dateKey ?? (parseDayKey(date) ? date : dayKey(new Date())));
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? "health");
  const [autoDebit, setAutoDebit] = useState(Boolean(existing?.autoDebit));
  const preview = parseAmountMinor(amount, state.settings.currency);
  const editing = Boolean(existing);

  const canSave = useMemo(() => Boolean(title.trim() && parseDayKey(day)), [title, day]);

  function save(event: FormEvent) {
    event.preventDefault();
    const name = title.trim();
    const minor = amount.trim() ? parseAmountMinor(amount, state.settings.currency) : null;
    if (!name || !parseDayKey(day) || (amount.trim() && (minor == null || minor <= 0))) {
      toast(t("cal.needSpend"));
      return;
    }
    if (existing) {
      update((current) =>
        updatePlannedSpend(current, existing.id, {
          title: name,
          amountMinor: minor,
          dateKey: day,
          categoryId,
          autoDebit,
        }),
      );
    } else {
      update((current) =>
        addPlannedSpend(current, {
          title: name,
          amountMinor: minor,
          currency: current.settings.currency,
          dateKey: day,
          categoryId,
          autoDebit,
        }),
      );
    }
    buzz();
    toast(t("cal.spendSaved"));
    close();
  }

  function remove() {
    if (!existing) return;
    update((current) => deletePlannedSpend(current, existing.id));
    toast(t("home.spendDeleted"));
    close();
  }

  return (
    <SheetFrame title={t("cal.planSpend")} onClose={close}>
      <form className="grid gap-3" onSubmit={save}>
        <label className="grid gap-1 text-sm font-bold">
          {t("home.spendEvent")}
          <input className={fieldClass} value={title} placeholder={t("cal.spendTitle")} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <div className="grid gap-1">
          <p className="text-sm font-bold">{t("home.spendCategory")}</p>
          <CategoryPicker value={categoryId} onChange={setCategoryId} />
        </div>
        <label className="grid gap-1 text-sm font-bold">
          {t("bill.pickDate")}
          <input className={fieldClass} type="date" value={day} onChange={(event) => setDay(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          {t("home.spendAmount")}
          <input className={fieldClass} inputMode="decimal" value={amount} placeholder={t("home.spendAmountOptional")} onChange={(event) => setAmount(event.target.value)} />
        </label>
        {preview != null ? (
          <p className="text-sm font-bold text-muted">{formatMoney(fromMinor(preview, state.settings.currency), state.settings.currency)}</p>
        ) : (
          <p className="text-sm text-muted">{t("home.amountUnset")}</p>
        )}
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3">
          <span className="min-w-0 text-sm font-bold break-words">{t("home.autoDebit")}</span>
          <input type="checkbox" className="size-5 accent-primary" checked={autoDebit} onChange={(event) => setAutoDebit(event.target.checked)} />
        </label>
        <button type="submit" className={btnPrimary} disabled={!canSave}>{t("home.applySpend")}</button>
        {editing ? (
          <button type="button" className={btnSecondary} onClick={remove}>{t("common.remove")}</button>
        ) : null}
      </form>
    </SheetFrame>
  );
}
