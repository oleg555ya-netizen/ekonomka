import { useMemo } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { receiptPaid } from "@/lib/ekonomka/analytics";
import { convertMinor, formatFullDate, formatMoney, fromMinor, parseDayKey, receiptAmountToBase, startOfDay } from "@/lib/ekonomka/money";
import { markPlannedSpendPaid, unmarkPlannedSpendPaid } from "@/lib/ekonomka/mutate";
import { occurrencesBetween } from "@/lib/ekonomka/recurring";
import { useT } from "@/lib/ekonomka/i18n";
import { RecurringIcsButton, RecurringLine } from "./recurring-actions";
import { useSheet } from "./sheet-context";
import { SheetFrame, btnPrimary, btnSecondary } from "./ui";

function prettyDay(key: string, region: Parameters<typeof formatFullDate>[1]) {
  const date = parseDayKey(key);
  return date ? formatFullDate(date, region) : key;
}

export function DaySheet({ date }: { date: string }) {
  const { state, update } = useCart();
  const { close, open } = useSheet();
  const t = useT();
  const day = parseDayKey(date) ?? startOfDay(new Date());
  const bills = useMemo(() => {
    const from = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 40);
    const to = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 40);
    return occurrencesBetween(state, from, to).filter((row) => row.dueKey === date);
  }, [state, date, day]);
  const receipts = state.receipts.filter((receipt) => {
    const stamp = startOfDay(new Date(receipt.purchasedAt));
    return stamp.getFullYear() === day.getFullYear() && stamp.getMonth() === day.getMonth() && stamp.getDate() === day.getDate();
  });
  const spends = (state.plannedSpends ?? []).filter((row) => {
    const due = row.nextDueDate || row.dateKey;
    return due === date || (row.instances ?? []).some((item) => item.dateKey === date && item.status === "paid") || (!row.nextDueDate && row.dateKey === date);
  });
  const empty = bills.length === 0 && receipts.length === 0 && spends.length === 0;

  return (
    <SheetFrame title={prettyDay(date, state.settings.region)} onClose={close}>
      <div className="grid gap-3">
        {empty ? <p className="text-sm text-muted">{t("cal.dayEmpty")}</p> : null}
        {receipts.length ? (
          <ul className="grid gap-2">
            {receipts.map((receipt) => {
              const store = state.stores.find((item) => item.id === receipt.storeId);
              return (
                <li key={receipt.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block font-bold break-words">{store?.name ?? t("common.shop")}</span>
                    <span className="text-muted">{t("cal.receiptFact")}</span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums">{formatMoney(receiptAmountToBase(receiptPaid(receipt), receipt, state.settings.currency), state.settings.currency)}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
        {spends.length ? (
          <ul className="grid gap-2">
            {spends.map((row) => {
              const instance = (row.instances ?? []).find((item) => item.dateKey === date && item.status === "paid");
              const paid = row.status === "paid" || Boolean(instance);
              const rawMinor = paid ? (instance?.paidAmountMinor ?? row.paidAmountMinor ?? row.amountMinor) : row.amountMinor;
              const minor = rawMinor == null ? null : convertMinor(rawMinor, row.currency, state.settings.currency);
              return (
                <li key={row.id} className="grid gap-2 rounded-2xl border border-line bg-card px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-bold break-words">{row.title}</span>
                      <span className="text-muted">{paid ? t("bill.paid") : t("cal.plannedSpend")}</span>
                    </span>
                    <span className="shrink-0 font-bold tabular-nums">{minor == null ? t("home.amountUnset") : formatMoney(fromMinor(minor, state.settings.currency), state.settings.currency)}</span>
                  </div>
                  {paid ? (
                    <button
                      type="button"
                      className="min-h-11 text-sm font-bold text-muted"
                      onClick={() => {
                        update((current) => unmarkPlannedSpendPaid(current, row.id));
                        toast(t("cal.spendUndone"));
                      }}
                    >
                      {t("bill.undoPaid")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-3 text-sm font-bold text-paper"
                      onClick={() => {
                        if (row.amountMinor == null) {
                          open({ id: "spend", date, spendId: row.id });
                          return;
                        }
                        update((current) => markPlannedSpendPaid(current, row.id));
                        toast(t("cal.spendPaid"));
                      }}
                    >
                      {t("bill.markPaid")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
        {bills.length ? (
          <div className="grid gap-2">
            <p className="text-sm font-bold text-muted">{t("bill.calendarDue")}</p>
            {bills.map((row) => (
              <RecurringLine key={`${row.payment.id}-${row.periodKey}`} row={row} />
            ))}
            <RecurringIcsButton rows={bills} />
          </div>
        ) : null}
        <div className="grid gap-2">
          <button type="button" className={btnPrimary} onClick={() => open({ id: "bill", date })}>
            {t("cal.planPay")}
          </button>
          <button type="button" className={btnSecondary} onClick={() => open({ id: "spend", date })}>
            {t("cal.planSpend")}
          </button>
        </div>
      </div>
    </SheetFrame>
  );
}
