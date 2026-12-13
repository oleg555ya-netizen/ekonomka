import { useMemo, useState } from "react";
import { useCart } from "@/lib/ekonomka/context";
import { setBudgetRange, setBudgetSpan, setRolloverEnabled, setStartDay } from "@/lib/ekonomka/mutate";
import { dayKey, daysInMonth, formatFullDate, formatMoney, inPeriod, receiptAmountToBase, resolveBudgetWindow, startOfDay } from "@/lib/ekonomka/money";
import { receiptPaid, receiptSaved } from "@/lib/ekonomka/analytics";
import { activeLocale, useT } from "@/lib/ekonomka/i18n";
import { chipOff, chipOn } from "./ui";

function prettyDay(key: string, region: Parameters<typeof formatFullDate>[1]) {
  const [year, month, day] = key.split("-").map(Number);
  return formatFullDate(new Date(year ?? 2026, (month ?? 1) - 1, day ?? 1), region);
}

function keyOf(date: Date) {
  return dayKey(date);
}

export function PeriodPanel({ editable = false }: { editable?: boolean }) {
  const { state, update } = useCart();
  const t = useT();
  const now = useMemo(() => new Date(), [state]);
  const [rangeEnd, setRangeEnd] = useState(false);
  const period = resolveBudgetWindow({
    now,
    startDay: state.settings.budgetStartDay || 1,
    span: state.settings.budgetSpan ?? 1,
    anchor: state.settings.budgetAnchor,
    rangeEnd: state.settings.budgetRangeEnd,
  });
  const [selected, setSelected] = useState(keyOf(startOfDay(now)));
  const sunday = state.settings.region === "US";
  const labels = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(2026, 0, (sunday ? 4 : 5) + index);
    return new Intl.DateTimeFormat(activeLocale(), { weekday: "narrow" }).format(date);
  });

  const marks = useMemo(() => {
    const map = new Map<string, { spent: number; saved: number }>();
    for (const receipt of state.receipts) {
      if (!inPeriod(receipt.purchasedAt, period.start, period.end)) continue;
      const day = keyOf(startOfDay(new Date(receipt.purchasedAt)));
      const prev = map.get(day) ?? { spent: 0, saved: 0 };
      prev.spent += receiptAmountToBase(receiptPaid(receipt), receipt, state.settings.currency);
      prev.saved += receiptAmountToBase(receiptSaved(receipt), receipt, state.settings.currency);
      map.set(day, prev);
    }
    return map;
  }, [state, period.start, period.end]);

  const months: { year: number; month: number }[] = [];
  const cursor = new Date(period.start.getFullYear(), period.start.getMonth(), 1);
  const last = new Date(period.end.getFullYear(), period.end.getMonth(), 1);
  while (cursor <= last && months.length < 14) {
    months.push({ year: cursor.getFullYear(), month: cursor.getMonth() });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  const dayReceipts = state.receipts.filter((receipt) => keyOf(startOfDay(new Date(receipt.purchasedAt))) === selected);

  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap gap-2">
        {([1, 3, 6, 12, "custom"] as const).map((span) => (
          <button
            key={span}
            type="button"
            className={state.settings.budgetSpan === span ? chipOn : chipOff}
            onClick={() => update((current) => setBudgetSpan(current, span))}
          >
            {t(`cal.span.${span}`)}
          </button>
        ))}
      </div>
      {state.settings.budgetSpan === "custom" ? (
        <div className="grid gap-2">
          <p className="text-sm text-muted">{t("cal.pickRange")}</p>
          <label className="grid gap-1 text-sm font-bold">
            {t("cal.rangeStart")}
            <input
              type="date"
              className="h-12 w-full rounded-2xl border border-line bg-paper px-3"
              value={state.settings.budgetAnchor ?? keyOf(period.start)}
              onChange={(event) => update((current) => setBudgetRange(current, event.target.value, current.settings.budgetRangeEnd || event.target.value))}
            />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            {t("cal.rangeEnd")}
            <input
              type="date"
              className="h-12 w-full rounded-2xl border border-line bg-paper px-3"
              value={state.settings.budgetRangeEnd ?? keyOf(period.end)}
              onChange={(event) => update((current) => setBudgetRange(current, current.settings.budgetAnchor || event.target.value, event.target.value))}
            />
          </label>
        </div>
      ) : null}
      {months.map((month) => (
        <Month
          key={`${month.year}-${month.month}`}
          year={month.year}
          month={month.month}
          sunday={sunday}
          labels={labels}
          period={period}
          marks={marks}
          selected={selected}
          onPick={(key) => {
            setSelected(key);
            if (state.settings.budgetSpan !== "custom") return;
            if (!rangeEnd || !state.settings.budgetAnchor) {
              update((current) => setBudgetRange(current, key, key));
              setRangeEnd(true);
              return;
            }
            update((current) => setBudgetRange(current, current.settings.budgetAnchor || key, key));
            setRangeEnd(false);
          }}
        />
      ))}
      <div className="rounded-card bg-card p-3 shadow-card">
        <p className="text-sm font-bold">{prettyDay(selected, state.settings.region)}</p>
        {dayReceipts.length === 0 ? <p className="mt-1 text-sm text-muted">{t("cal.noPurchases")}</p> : null}
        <ul className="mt-2 grid gap-2">
          {dayReceipts.map((receipt) => {
            const store = state.stores.find((item) => item.id === receipt.storeId);
            return (
              <li key={receipt.id} className="flex items-center justify-between text-sm">
                <span>{store?.name ?? t("common.shop")}</span>
                <span className="font-bold">{formatMoney(receiptAmountToBase(receiptPaid(receipt), receipt, state.settings.currency), state.settings.currency)}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {editable ? (
        <div className="grid gap-3">
          <p className="text-sm font-bold">{t("cal.periodStarts")}</p>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => update((current) => setStartDay(current, day))}
                className={`h-11 rounded-xl border text-sm font-bold ${day === state.settings.budgetStartDay ? "border-primary bg-primary text-paper" : "border-primary bg-primary-soft text-ink"}`}
              >
                {day}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">{t("cal.shortMonth")}</p>
          <button
            type="button"
            onClick={() => update((current) => setRolloverEnabled(current, !current.settings.rolloverEnabled))}
            className="flex min-h-12 items-center justify-between gap-2 rounded-2xl border border-primary bg-primary-soft px-3 text-left font-bold text-ink"
          >
            {t("cal.carry")}
            <span className={state.settings.rolloverEnabled ? "text-primary" : "text-muted"}>{state.settings.rolloverEnabled ? t("cal.on") : t("cal.off")}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Month({
  year,
  month,
  sunday,
  labels,
  period,
  marks,
  selected,
  onPick,
}: {
  year: number;
  month: number;
  sunday: boolean;
  labels: string[];
  period: { start: Date; end: Date };
  marks: Map<string, { spent: number; saved: number }>;
  selected: string;
  onPick: (key: string) => void;
}) {
  const first = new Date(year, month, 1);
  const lead = sunday ? first.getDay() : (first.getDay() + 6) % 7;
  const count = daysInMonth(year, month);
  const title = first.toLocaleDateString(activeLocale(), { month: "long", year: "numeric" });
  const cells = [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, index) => index + 1)];
  return (
    <div>
      <p className="mb-2 font-bold">{title}</p>
      <div className="grid grid-cols-7 gap-1 text-center text-sm font-bold text-muted">
        {labels.map((label, index) => (
          <span key={`${label}${index}`}>{label}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, index) => {
          if (!day) return <span key={`e${index}`} />;
          const date = new Date(year, month, day);
          const key = keyOf(date);
          const inside = date >= period.start && date <= period.end;
          const mark = marks.get(key);
          const edge = key === keyOf(period.start) || key === keyOf(period.end);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onPick(key)}
              className={`flex h-11 flex-col items-center justify-center rounded-xl text-sm font-bold ${
                selected === key ? "bg-ink text-paper" : inside ? "bg-primary-soft text-ink" : "bg-card text-muted"
              } ${edge && selected !== key ? "ring-1 ring-primary" : ""}`}
            >
              {day}
              {mark ? <span className={`mt-0.5 size-1.5 rounded-full ${mark.saved > 0 ? "bg-accent" : "bg-primary"}`} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
