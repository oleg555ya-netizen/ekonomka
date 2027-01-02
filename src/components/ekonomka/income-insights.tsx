import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useCart } from "@/lib/ekonomka/context";
import { dayKey, formatMoney, fromMinor } from "@/lib/ekonomka/money";
import { amountsHidden, incomeReconciliation, incomesInRange, monthKeyOf, rangeForSpan } from "@/lib/ekonomka/income";
import { budgetSnapshot } from "@/lib/ekonomka/analytics";
import { useT } from "@/lib/ekonomka/i18n";

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  const width = max > 0 ? Math.round((value * 100) / max) : 0;
  return (
    <div className="grid gap-1">
      <p className="text-sm text-muted">{label}</p>
      <div className="h-2 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

export function IncomeReconcileLine() {
  const { state } = useCart();
  const t = useT();
  const [revealed, setRevealed] = useState(false);
  const today = dayKey(new Date());
  const month = rangeForSpan("month", today, today, today);
  const recon = incomeReconciliation(state, month);
  const hide = amountsHidden(state) && !revealed;
  const currency = state.settings.currency;
  const spent = budgetSnapshot(state, Date.now()).spent;
  function show(minor: number) {
    if (hide) {
      return (
        <button type="button" className="font-bold text-muted" onClick={() => setRevealed(true)}>
          {t("inc.hidden")}
        </button>
      );
    }
    return <span className="font-sans tabular-nums">{formatMoney(fromMinor(minor, currency), currency)}</span>;
  }
  return (
    <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted">
      <span>{t("inc.reconcile")}</span>
      <span className="flex flex-wrap gap-2">
        {show(recon.actualMinor)}
        {show(recon.allocatedMinor)}
        <span className="font-sans tabular-nums">{hide ? t("inc.hidden") : formatMoney(spent, currency)}</span>
      </span>
    </p>
  );
}

export function IncomeInsights() {
  const { state } = useCart();
  const t = useT();
  const [revealed, setRevealed] = useState(false);
  const today = dayKey(new Date());
  const year = rangeForSpan("year", today, today, today);
  const month = rangeForSpan("month", today, today, today);
  const recon = incomeReconciliation(state, month);
  const yearRows = incomesInRange(state, year);
  const hide = amountsHidden(state) && !revealed;
  const currency = state.settings.currency;
  const spent = budgetSnapshot(state, Date.now()).spent;
  const months = Array.from({ length: 12 }, (_, index) => `${today.slice(0, 4)}-${String(index + 1).padStart(2, "0")}`);
  const planMax = Math.max(1, ...months.map((key) => yearRows.expected.filter((row) => row.monthKey === key && row.currency === currency).reduce((sum, row) => sum + row.amountMinor, 0)));
  const cats = new Map<string, number>();
  let refunds = 0;
  for (const row of yearRows.actual) {
    if (row.currency !== currency) continue;
    if (row.categoryId === "refund") refunds += row.amountMinor;
    else cats.set(row.customCategory || row.categoryId, (cats.get(row.customCategory || row.categoryId) ?? 0) + row.amountMinor);
  }
  const catMax = Math.max(1, ...cats.values(), refunds);

  function show(minor: number) {
    if (hide) {
      return (
        <button type="button" className="font-bold text-muted" onClick={() => setRevealed(true)}>
          {t("inc.hidden")}
        </button>
      );
    }
    return <span className="font-sans tabular-nums">{formatMoney(fromMinor(minor, currency), currency)}</span>;
  }

  return (
    <section className="grid gap-3 rounded-card bg-card p-3 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl">{t("inc.title")}</h2>
        <Link to="/income" className="tap">{t("inc.open")}</Link>
      </div>
      <p className="text-sm text-muted">{t("inc.planFact")}</p>
      <div className="grid gap-2">
        {months.map((key) => {
          const plan = yearRows.expected.filter((row) => row.monthKey === key && row.currency === currency).reduce((sum, row) => sum + row.amountMinor, 0);
          const fact = yearRows.actual.filter((row) => monthKeyOf(row.dateKey) === key && row.currency === currency).reduce((sum, row) => sum + row.amountMinor, 0);
          if (!plan && !fact) return null;
          return (
            <div key={key} className="grid gap-1">
              <p className="text-sm font-bold">{key}</p>
              <Bar label={t("inc.plan")} value={plan} max={Math.max(planMax, fact, 1)} />
              <Bar label={t("inc.fact")} value={fact} max={Math.max(planMax, fact, 1)} />
            </div>
          );
        })}
      </div>
      <p className="text-sm text-muted">{t("inc.flow")}</p>
      <Bar label={t("inc.actual")} value={recon.actualMinor} max={Math.max(recon.actualMinor, recon.expectedMinor, 1)} />
      <p className="text-sm text-muted">{t("inc.byCat")}</p>
      {[...cats.entries()].map(([id, value]) => (
        <Bar key={id} label={id.startsWith("inc.") ? id : t(`inc.cat.${id}`) === `inc.cat.${id}` ? id : t(`inc.cat.${id}`)} value={value} max={catMax} />
      ))}
      {refunds ? <Bar label={t("inc.refunds")} value={refunds} max={catMax} /> : null}
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted">
        <span>{t("inc.reconcile")}</span>
        <span className="flex flex-wrap gap-2">
          {show(recon.actualMinor)}
          {show(recon.allocatedMinor)}
          <span className="font-sans tabular-nums">{hide ? t("inc.hidden") : formatMoney(spent, currency)}</span>
        </span>
      </p>
    </section>
  );
}
