import { useMemo, useState } from "react";
import { useCart } from "@/lib/ekonomka/context";
import { dayKey, formatMoney, fromMinor, parseAmountMinor, parseDayKey } from "@/lib/ekonomka/money";
import {
  INCOME_CATEGORIES,
  expectedDateKey,
  addActualIncome,
  addExpectedIncome,
  amountsHidden,
  duplicateActualIncome,
  duplicateExpectedIncome,
  guessIncomeCategory,
  incomeReconciliation,
  incomesInRange,
  rangeForSpan,
  realizeExpectedIncome,
  removeActualIncome,
  removeExpectedIncome,
  updateActualIncome,
  updateExpectedIncome,
  type IncomeSpan,
} from "@/lib/ekonomka/income";
import { useT } from "@/lib/ekonomka/i18n";
import type { IncomeBudgetLink } from "@/lib/ekonomka/types";
import { BackButton, Field, PageHeader, btnPrimary, btnSecondary, chipOff, chipOn, fieldClass } from "./ui";

function categoryLabel(id: string, custom: string | null, t: (key: string) => string) {
  if (custom) return custom;
  const key = `inc.cat.${id}`;
  const label = t(key);
  return label === key ? id : label;
}

export function IncomeView() {
  const { state, update } = useCart();
  const t = useT();
  const today = dayKey(new Date());
  const [span, setSpan] = useState<IncomeSpan>("month");
  const [customStart, setCustomStart] = useState(today);
  const [customEnd, setCustomEnd] = useState(today);
  const [kind, setKind] = useState<"actual" | "expected">("actual");
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState("");
  const [categoryId, setCategoryId] = useState("other");
  const [customCategory, setCustomCategory] = useState("");
  const [dateKey, setDateKey] = useState(today);
  const [dayHint, setDayHint] = useState("");
  const [link, setLink] = useState<IncomeBudgetLink>("none");
  const [error, setError] = useState("");
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [editId, setEditId] = useState<string | null>(null);
  const [finalDates, setFinalDates] = useState<Record<string, string>>({});
  const hide = amountsHidden(state);
  const range = useMemo(() => rangeForSpan(span, today, customStart, customEnd), [span, today, customStart, customEnd]);
  const recon = incomeReconciliation(state, range);
  const rows = incomesInRange(state, range);
  const currency = state.settings.currency;

  function money(minor: number, id: string) {
    if (hide && !revealed[id]) {
      return (
        <button type="button" className="text-sm font-bold text-muted" onClick={() => setRevealed((current) => ({ ...current, [id]: true }))}>
          {t("inc.hidden")}
        </button>
      );
    }
    return <span className="font-sans tabular-nums">{formatMoney(fromMinor(minor, currency), currency)}</span>;
  }

  function onSource(value: string) {
    setSource(value);
    if (!customCategory) setCategoryId(guessIncomeCategory(value));
  }

  function save() {
    const minor = parseAmountMinor(amount, currency);
    if (minor == null) {
      setError(t("inc.badAmount"));
      return;
    }
    const category = customCategory.trim() ? "other" : categoryId;
    const custom = customCategory.trim() || null;
    if (kind === "actual") {
      if (!parseDayKey(dateKey)) {
        setError(t("inc.badDate"));
        return;
      }
      update((current) =>
        editId
          ? updateActualIncome(current, editId, { amountMinor: minor, dateKey, categoryId: category, customCategory: custom, source, note: source, budgetLink: link })
          : addActualIncome(current, { amountMinor: minor, currency, dateKey, categoryId: category, customCategory: custom, source, note: source, budgetLink: link }),
      );
    } else {
      const monthKey = dateKey.slice(0, 7);
      const hint = dayHint.trim() ? Number(dayHint) : null;
      update((current) =>
        editId
          ? updateExpectedIncome(current, editId, { amountMinor: minor, monthKey, dayHint: hint, categoryId: category, customCategory: custom, source, note: source, budgetLink: link })
          : addExpectedIncome(current, { amountMinor: minor, currency, monthKey, dayHint: hint, categoryId: category, customCategory: custom, source, note: source, budgetLink: link }),
      );
    }
    setAmount("");
    setSource("");
    setCustomCategory("");
    setEditId(null);
    setError("");
  }

  return (
    <div className="grid gap-3 px-4 pb-8">
      <BackButton fallback="/" label={t("nav.home")} />
      <PageHeader title={t("inc.title")} />
      <p className="text-sm text-muted">{t("inc.lead")}</p>
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {(["month", "quarter", "year", "custom"] as const).map((id) => (
          <button key={id} type="button" className={span === id ? chipOn : chipOff} onClick={() => setSpan(id)}>
            {t(`inc.${id}`)}
          </button>
        ))}
      </div>
      {span === "custom" ? (
        <div className="grid grid-cols-2 gap-2">
          <input className={fieldClass} value={customStart} onChange={(event) => setCustomStart(event.target.value)} aria-label={t("inc.date")} />
          <input className={fieldClass} value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} aria-label={t("inc.date")} />
        </div>
      ) : null}
      <section className="grid gap-1 rounded-card bg-card p-3 text-sm shadow-card">
        <p className="flex justify-between gap-3"><span>{t("inc.expected")}</span>{money(recon.expectedMinor, "expected")}</p>
        <p className="flex justify-between gap-3"><span>{t("inc.actual")}</span>{money(recon.actualMinor, "actual")}</p>
        <p className="flex justify-between gap-3 text-muted"><span>{t("inc.diff")}</span>{money(recon.diffMinor, "diff")}</p>
        <p className="text-muted">{t("inc.fulfill")}: {recon.fulfillment == null ? "—" : `${recon.fulfillment}%`}</p>
      </section>
      <section className="grid gap-2 rounded-card bg-card p-3 shadow-card">
        <div className="flex gap-2">
          <button type="button" className={kind === "actual" ? chipOn : chipOff} onClick={() => setKind("actual")}>{t("inc.fact")}</button>
          <button type="button" className={kind === "expected" ? chipOn : chipOff} onClick={() => setKind("expected")}>{t("inc.plan")}</button>
        </div>
        <Field label={t("inc.amount")}>
          <input className={fieldClass} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </Field>
        <Field label={t("inc.source")}>
          <input className={fieldClass} value={source} onChange={(event) => onSource(event.target.value)} />
        </Field>
        <Field label={t("inc.category")}>
          <select className={fieldClass} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            {INCOME_CATEGORIES.map((id) => <option key={id} value={id}>{t(`inc.cat.${id}`)}</option>)}
          </select>
        </Field>
        <Field label={t("inc.customCat")}>
          <input className={fieldClass} value={customCategory} onChange={(event) => setCustomCategory(event.target.value)} />
        </Field>
        <Field label={t("inc.date")}>
          <input className={fieldClass} type="date" value={dateKey} onChange={(event) => setDateKey(event.target.value)} />
        </Field>
        <Field label={t("inc.date")}>
          <input className={fieldClass} value={dateKey} onChange={(event) => setDateKey(event.target.value)} placeholder="YYYY-MM-DD" />
        </Field>
        {kind === "expected" ? (
          <Field label={t("inc.dayHint")}>
            <input className={fieldClass} inputMode="numeric" value={dayHint} onChange={(event) => setDayHint(event.target.value)} />
          </Field>
        ) : null}
        <Field label={t("inc.link")}>
          <select className={fieldClass} value={link} onChange={(event) => setLink(event.target.value === "allocated" ? "allocated" : "none")}>
            <option value="none">{t("inc.none")}</option>
            <option value="allocated">{t("inc.allocated")}</option>
          </select>
        </Field>
        {error ? <p className="text-sm font-bold">{error}</p> : null}
        <button type="button" className={btnPrimary} onClick={save}>{t("inc.save")}</button>
      </section>
      <section className="grid gap-2">
        <h2 className="font-display text-xl">{t("inc.plan")}</h2>
        {rows.openExpected.length === 0 ? <p className="text-sm text-muted">{t("inc.empty")}</p> : null}
        {rows.openExpected.map((row) => {
          const finalDate = finalDates[row.id] ?? expectedDateKey(row) ?? today;
          return (
          <article key={row.id} className="grid gap-2 rounded-card bg-card p-3 shadow-card">
            <p className="flex justify-between gap-3 text-sm font-bold"><span className="min-w-0 break-words">{row.source || categoryLabel(row.categoryId, row.customCategory, t)}</span>{money(row.amountMinor, row.id)}</p>
            <p className="text-sm text-muted">{row.monthKey}{row.dayHint ? ` · ${row.dayHint}` : ""} · {row.budgetLink === "allocated" ? t("inc.allocated") : t("inc.none")}</p>
            <div className="grid gap-2">
              <input className={fieldClass} type="date" value={finalDate} onChange={(event) => setFinalDates((current) => ({ ...current, [row.id]: event.target.value }))} aria-label={t("inc.finalDate")} />
              <input className={fieldClass} value={finalDate} onChange={(event) => setFinalDates((current) => ({ ...current, [row.id]: event.target.value }))} placeholder="YYYY-MM-DD" aria-label={t("inc.finalDate")} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} onClick={() => update((current) => realizeExpectedIncome(current, row.id, finalDate))}>{t("inc.realize")}</button>
              <button type="button" className="tap" onClick={() => { setKind("expected"); setEditId(row.id); setAmount(String(fromMinor(row.amountMinor, currency))); setSource(row.source); setDateKey(`${row.monthKey}-01`); setDayHint(row.dayHint ? String(row.dayHint) : ""); }}>{t("inc.edit")}</button>
              <button type="button" className="tap" onClick={() => update((current) => duplicateExpectedIncome(current, row.id))}>{t("inc.copy")}</button>
              <button type="button" className="tap" onClick={() => update((current) => removeExpectedIncome(current, row.id))}>{t("inc.delete")}</button>
            </div>
          </article>
          );
        })}
      </section>
      <section className="grid gap-2">
        <h2 className="font-display text-xl">{t("inc.fact")}</h2>
        {rows.actual.length === 0 ? <p className="text-sm text-muted">{t("inc.empty")}</p> : null}
        {rows.actual.map((row) => (
          <article key={row.id} className="grid gap-2 rounded-card bg-card p-3 shadow-card">
            <p className="flex justify-between gap-3 text-sm font-bold"><span className="min-w-0 break-words">{row.source || categoryLabel(row.categoryId, row.customCategory, t)}</span>{money(row.amountMinor, row.id)}</p>
            <p className="text-sm text-muted">{row.dateKey} · {categoryLabel(row.categoryId, row.customCategory, t)} · {row.budgetLink === "allocated" ? t("inc.allocated") : t("inc.none")}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="tap" onClick={() => { setKind("actual"); setEditId(row.id); setAmount(String(fromMinor(row.amountMinor, currency))); setSource(row.source); setDateKey(row.dateKey); }}>{t("inc.edit")}</button>
              <button type="button" className="tap" onClick={() => update((current) => duplicateActualIncome(current, row.id))}>{t("inc.copy")}</button>
              <button type="button" className="tap" onClick={() => update((current) => removeActualIncome(current, row.id))}>{t("inc.delete")}</button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
