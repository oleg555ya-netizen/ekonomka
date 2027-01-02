import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { dayKey, formatDayKeyLocal, formatMoney, fromMinor, parseAmountMinor, parseDayKey } from "@/lib/ekonomka/money";
import { addPlannedSpend, deletePlannedSpend, updatePlannedSpend } from "@/lib/ekonomka/mutate";
import { nextRepeatDate, plannedAutoPay, repeatIntervalOf } from "@/lib/ekonomka/planned";
import { getLanguage, useT } from "@/lib/ekonomka/i18n";
import type { RepeatInterval } from "@/lib/ekonomka/types";
import { categoryName } from "@/lib/ekonomka/categories";
import { rememberSpendCategory, suggestSpendCategory } from "@/lib/ekonomka/spend-category";
import { CategoryPicker } from "./category-picker";
import { useSheet } from "./sheet-context";
import { SheetFrame, btnPrimary, btnSecondary, buzz, chipOff, chipOn, fieldClass } from "./ui";

const REPEAT_CHIPS: { id: RepeatInterval; key: string }[] = [
  { id: "none", key: "home.repeatOnce" },
  { id: "monthly", key: "home.repeatMonth" },
  { id: "quarterly", key: "home.repeatQuarter" },
  { id: "yearly", key: "home.repeatYear" },
];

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
  const [categoryManual, setCategoryManual] = useState(Boolean(existing));
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [autoPay, setAutoPay] = useState(plannedAutoPay(existing ?? {}));
  const [repeatInterval, setRepeatInterval] = useState<RepeatInterval>(repeatIntervalOf(existing?.repeatInterval));
  const interval = autoPay ? repeatInterval : "none";
  const following = nextRepeatDate(day, day, interval);
  const preview = parseAmountMinor(amount, state.settings.currency);
  const editing = Boolean(existing);

  const canSave = useMemo(() => Boolean(title.trim() && parseDayKey(day)), [title, day]);
  useEffect(() => {
    if (categoryManual) return;
    const guessed = suggestSpendCategory(title);
    if (guessed) setCategoryId(guessed);
  }, [title, categoryManual]);

  function save(event: FormEvent) {
    event.preventDefault();
    const name = title.trim();
    const minor = amount.trim() ? parseAmountMinor(amount, state.settings.currency) : null;
    if (!name || !parseDayKey(day) || (amount.trim() && (minor == null || minor <= 0))) {
      toast(t("cal.needSpend"));
      return;
    }
    if (categoryManual) rememberSpendCategory(name, categoryId);
    if (existing) {
      update((current) =>
        updatePlannedSpend(current, existing.id, {
          title: name,
          amountMinor: minor,
          dateKey: day,
          categoryId,
          autoDebit: autoPay,
          autoPay,
          repeatInterval: interval,
          nextDueDate: existing.dateKey === day ? existing.nextDueDate ?? day : day,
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
          autoDebit: autoPay,
          autoPay,
          repeatInterval: interval,
          nextDueDate: day,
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
          <button
            type="button"
            className="inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-full border border-line bg-card px-3 text-left text-sm font-bold text-ink"
            aria-expanded={categoryOpen}
            aria-label={t("home.spendCategory")}
            onClick={() => setCategoryOpen((open) => !open)}
          >
            <span className="min-w-0 break-words">{t("home.spendCategory")} · {categoryName(state, categoryId, t)}</span>
          </button>
          {categoryOpen ? (
            <CategoryPicker
              value={categoryId}
              onChange={(id) => {
                setCategoryManual(true);
                setCategoryId(id);
                setCategoryOpen(false);
              }}
            />
          ) : null}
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
          <input type="checkbox" className="size-5 accent-primary" checked={autoPay} onChange={(event) => setAutoPay(event.target.checked)} />
        </label>
        {autoPay ? (
          <div className="grid gap-2">
            <div className="grid grid-cols-4 gap-1">
              {REPEAT_CHIPS.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={`${repeatInterval === chip.id ? chipOn : chipOff} min-h-11 w-full px-1 text-sm`}
                  aria-pressed={repeatInterval === chip.id}
                  onClick={() => setRepeatInterval(chip.id)}
                >
                  {t(chip.key)}
                </button>
              ))}
            </div>
            <p className="text-sm font-bold text-muted">
              {following ? t("home.repeatNext", { date: formatDayKeyLocal(following, getLanguage(), state.settings.region, state.settings.country) }) : t("home.repeatNone")}
            </p>
          </div>
        ) : null}
        <button type="submit" className={btnPrimary} disabled={!canSave}>{t("home.applySpend")}</button>
        {editing ? (
          <button type="button" className={btnSecondary} onClick={remove}>{t("common.remove")}</button>
        ) : null}
      </form>
    </SheetFrame>
  );
}
