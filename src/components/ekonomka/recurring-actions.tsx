import { useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { formatFullDate, formatMoney, parseAmountMinor, parseDayKey } from "@/lib/ekonomka/money";
import { markRecurringPaid, postponeRecurring, postponeRecurringTo, rescheduleRecurring, skipRecurringCycle, unmarkRecurringPaid } from "@/lib/ekonomka/mutate";
import { billKindLabel, downloadIcs, formatMinor, icsForOccurrences, occurrenceMinorIn, type RecurringOccurrence } from "@/lib/ekonomka/recurring";
import { useT } from "@/lib/ekonomka/i18n";
import { btnSecondary, chipOff, fieldClass } from "./ui";

export function RecurringAmount({ row }: { row: RecurringOccurrence }) {
  const { state } = useCart();
  const t = useT();
  if (row.payment.isVariableAmount && !row.paid && !row.estimated) return <span className="text-sm font-bold text-muted">{t("bill.variableShort")}</span>;
  const money = formatMoney(formatMinor(occurrenceMinorIn(row, state.settings.currency), state.settings.currency), state.settings.currency);
  if (row.estimated && !row.paid) {
    return <span className="font-sans font-bold tabular-nums text-muted">{t("bill.estimateShort")} {money}</span>;
  }
  return <span className="font-sans font-bold tabular-nums">{money}</span>;
}

export function RecurringActions({ row }: { row: RecurringOccurrence }) {
  const { state, update } = useCart();
  const t = useT();
  const [amount, setAmount] = useState("");
  const [moveOpen, setMoveOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [moveDate, setMoveDate] = useState(row.dueKey);
  const [changeDate, setChangeDate] = useState(row.dueKey);
  if (row.paid) {
    return (
      <div className="grid gap-2">
        <p className="text-sm font-bold text-primary">{t("bill.paid")}</p>
        <button
          type="button"
          className="min-h-11 text-sm font-bold text-muted"
          onClick={() => {
            update((current) => unmarkRecurringPaid(current, row.payment.id, row.periodKey));
            toast(t("bill.undone"));
          }}
        >
          {t("bill.undoPaid")}
        </button>
      </div>
    );
  }

  function postponeDays(days: number) {
    update((current) => postponeRecurring(current, row.payment.id, row.periodKey, days));
    toast(t("bill.postponed"));
    setMoveOpen(false);
  }

  function postponeTo(dateKey: string) {
    if (!parseDayKey(dateKey)) return;
    update((current) => postponeRecurringTo(current, row.payment.id, row.periodKey, dateKey));
    const next = parseDayKey(dateKey);
    toast(next ? `${t("bill.postponedShort")} · ${formatFullDate(next, state.settings.region)}` : t("bill.postponed"));
    setMoveOpen(false);
  }

  function changeTo(dateKey: string) {
    if (!parseDayKey(dateKey)) return;
    update((current) => rescheduleRecurring(current, row.payment.id, row.periodKey, dateKey));
    toast(t("bill.dateChanged"));
    setChangeOpen(false);
  }

  return (
    <div className="grid gap-2">
      {row.payment.isVariableAmount ? (
        <input className={fieldClass} inputMode="decimal" value={amount} placeholder={t("bill.amount")} onChange={(event) => setAmount(event.target.value)} />
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-3 text-sm font-bold text-paper"
          onClick={() => {
            const minor = row.payment.isVariableAmount ? parseAmountMinor(amount, state.settings.currency) : row.payment.amountMinor;
            if (minor == null || minor <= 0) {
              toast(t("bill.needAmount"));
              return;
            }
            update((current) => markRecurringPaid(current, row.payment.id, row.periodKey, minor));
            toast(t("bill.markedPaid"));
          }}
        >
          {t("bill.markPaid")}
        </button>
        <button type="button" className={btnSecondary} onClick={() => { setMoveOpen((value) => !value); setChangeOpen(false); }}>
          {t("bill.postponeShort")}
        </button>
      </div>
      {moveOpen ? (
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={chipOff} onClick={() => postponeDays(1)}>{t("bill.plus1")}</button>
            <button type="button" className={chipOff} onClick={() => postponeDays(3)}>{t("bill.plus3")}</button>
            <button type="button" className={chipOff} onClick={() => postponeDays(7)}>{t("bill.plus7")}</button>
          </div>
          <label className="grid gap-1 text-sm font-bold">
            {t("bill.pickDate")}
            <input className={fieldClass} type="date" value={moveDate} onChange={(event) => setMoveDate(event.target.value)} />
          </label>
          <button type="button" className={btnSecondary} onClick={() => postponeTo(moveDate)}>{t("bill.postponeShort")}</button>
        </div>
      ) : null}
      <button type="button" className="min-h-11 text-sm font-bold text-primary" onClick={() => { setChangeOpen((value) => !value); setMoveOpen(false); }}>
        {t("bill.changeDate")}
      </button>
      {changeOpen ? (
        <div className="grid gap-2">
          <label className="grid gap-1 text-sm font-bold">
            {t("bill.pickDate")}
            <input className={fieldClass} type="date" value={changeDate} onChange={(event) => setChangeDate(event.target.value)} />
          </label>
          <button type="button" className={btnSecondary} onClick={() => changeTo(changeDate)}>{t("common.save")}</button>
        </div>
      ) : null}
      <button
        type="button"
        className="min-h-11 text-sm font-bold text-muted"
        onClick={() => {
          update((current) => skipRecurringCycle(current, row.payment.id, row.periodKey));
          toast(t("bill.skipped"));
        }}
      >
        {t("bill.skip")}
      </button>
    </div>
  );
}

export function RecurringIcsButton({ rows }: { rows: RecurringOccurrence[] }) {
  const t = useT();
  if (!rows.some((row) => !row.paid)) return null;
  return (
    <button
      type="button"
      className="min-h-11 text-sm font-bold text-primary"
      onClick={() => {
        downloadIcs("ekonomka-bills.ics", icsForOccurrences(rows, (row) => row.payment.title));
        toast(t("bill.icsSaved"));
      }}
    >
      {t("bill.ics")}
    </button>
  );
}

export function RecurringLine({ row, showSeries = false }: { row: RecurringOccurrence; showSeries?: boolean }) {
  const { state } = useCart();
  const t = useT();
  const series = showSeries && row.payment.interval !== "once" ? t(`bill.interval.${row.payment.interval}`) : "";
  return (
    <div className="grid gap-2 rounded-2xl border border-line bg-paper px-3 py-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold break-words">{row.payment.title}</p>
          <p className="text-sm text-muted">
            {billKindLabel(state, row.payment, t)}
            {series ? ` · ${series}` : ""}
            {row.checkBeforeCharge ? ` · ${t("bill.checkShort")}` : ""}
            {row.postponed ? ` · ${t("bill.postponedShort")}` : ""}
          </p>
        </div>
        <RecurringAmount row={row} />
      </div>
      <RecurringActions row={row} />
    </div>
  );
}
