import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { dayKey, formatDayKeyLocal, formatFullDate, formatMoney, fromMinor, parseAmountMinor, parseDayKey, parseLocalDayKey } from "@/lib/ekonomka/money";
import { addBillCategory, addRecurringPayment, hideBillCategory, removeBillCategory } from "@/lib/ekonomka/mutate";
import { previewChargeKeys } from "@/lib/ekonomka/recurring";
import { getLanguage, useT } from "@/lib/ekonomka/i18n";
import type { RecurringCustomMode, RecurringInterval, RecurringKind, RecurringPayment } from "@/lib/ekonomka/types";
import { HybridDateField } from "./hybrid-date";
import { useSheet } from "./sheet-context";
import { SheetFrame, btnPrimary, btnSecondary, buzz, chipOff, chipOn, fieldClass } from "./ui";

const KINDS: RecurringKind[] = ["rent", "utilities", "loan", "insurance", "subscription"];
const INTERVALS: RecurringInterval[] = ["once", "monthly", "quarterly", "yearly", "custom_days", "custom"];

export function RecurringSheet({ date }: { date?: string }) {
  const { state, update } = useCart();
  const { close } = useSheet();
  const t = useT();
  const language = state.settings.language || getLanguage();
  const start = date && parseDayKey(date) ? date : dayKey(new Date());
  const startDate = parseDayKey(start) ?? new Date();
  const [kind, setKind] = useState<RecurringKind>("rent");
  const [customKindId, setCustomKindId] = useState<string | null>(null);
  const [title, setTitle] = useState(t("bill.kind.rent"));
  const [amount, setAmount] = useState("");
  const [estimate, setEstimate] = useState("");
  const [variable, setVariable] = useState(false);
  const [interval, setInterval] = useState<RecurringInterval>("monthly");
  const [customMode, setCustomMode] = useState<RecurringCustomMode>("days");
  const [dayOfMonth, setDayOfMonth] = useState(String(startDate.getDate()));
  const [advancedDay, setAdvancedDay] = useState(false);
  const [anchorDate, setAnchorDate] = useState(start);
  const [anchorRaw, setAnchorRaw] = useState(() => formatDayKeyLocal(start, language, state.settings.region, state.settings.country));
  const [rangeEnd, setRangeEnd] = useState("");
  const [rangeEndRaw, setRangeEndRaw] = useState("");
  const [intervalDays, setIntervalDays] = useState("30");
  const [cardId, setCardId] = useState("");
  const [remind, setRemind] = useState("3");
  const [remaining, setRemaining] = useState("");
  const [check, setCheck] = useState(false);
  const [ownOpen, setOwnOpen] = useState(false);
  const [ownName, setOwnName] = useState("");
  const [hiddenOpen, setHiddenOpen] = useState(false);

  const categories = state.billCategories ?? [];
  const visibleCustom = categories.filter((row) => !row.hidden);
  const hiddenCustom = categories.filter((row) => row.hidden);
  const selectedCustom = categories.find((row) => row.id === customKindId) ?? null;

  function pickKind(next: RecurringKind) {
    setKind(next);
    setCustomKindId(null);
    setTitle(t(`bill.kind.${next}`));
    setVariable(next === "utilities");
    setCheck(next === "subscription");
  }

  function pickCustom(id: string, name: string) {
    setKind("custom");
    setCustomKindId(id);
    setTitle(name);
    setVariable(false);
    setCheck(false);
  }

  function applyAnchor(next: string | null, raw: string) {
    setAnchorRaw(raw);
    if (!next) return;
    setAnchorDate(next);
    const parsed = parseDayKey(next);
    if (parsed && !advancedDay) setDayOfMonth(String(parsed.getDate()));
  }

  const draft = useMemo<RecurringPayment>(() => {
    const parsed = parseDayKey(anchorDate) ?? startDate;
    const day = advancedDay ? Math.min(31, Math.max(1, Math.round(Number(dayOfMonth)) || parsed.getDate())) : parsed.getDate();
    const every = Math.min(366, Math.max(1, Math.round(Number(intervalDays)) || 30));
    return {
      id: "draft",
      title: title.trim() || "draft",
      kind,
      amountMinor: 0,
      isVariableAmount: variable,
      estimateMinor: null,
      currency: state.settings.currency,
      interval,
      dayOfMonth: day,
      anchorDate,
      intervalDays: every,
      customMode: interval === "custom" ? customMode : null,
      customKindId,
      kindLabel: selectedCustom?.name ?? null,
      walletCardId: null,
      bankId: null,
      remindDaysBefore: 3,
      checkBeforeCharge: false,
      remainingPayments: null,
      endDate: interval === "once" ? anchorDate : interval === "custom" && customMode === "range" ? (parseDayKey(rangeEnd) ? rangeEnd : null) : null,
      status: "active",
      createdAt: new Date().toISOString(),
    };
  }, [advancedDay, anchorDate, customKindId, customMode, dayOfMonth, interval, intervalDays, kind, rangeEnd, selectedCustom?.name, startDate, state.settings.currency, title, variable]);

  const nextDates = parseDayKey(anchorDate) ? previewChargeKeys(draft, parseDayKey(anchorDate) ?? new Date(), 3) : [];

  function save(event: FormEvent) {
    event.preventDefault();
    const name = title.trim();
    if (!name) {
      toast(t("bill.needTitle"));
      return;
    }
    if (kind === "custom" && !customKindId) {
      toast(t("bill.needCategory"));
      return;
    }
    const typedAnchor = parseLocalDayKey(anchorRaw, language, state.settings.region, state.settings.country);
    if (!typedAnchor) {
      toast(t("bill.needDate"));
      return;
    }
    if (interval === "custom" && customMode === "range") {
      const end = parseLocalDayKey(rangeEndRaw, language, state.settings.region, state.settings.country);
      const from = parseDayKey(typedAnchor);
      const to = end ? parseDayKey(end) : null;
      if (!end || !from || !to || to < from) {
        toast(t("bill.needRange"));
        return;
      }
    }
    const minor = variable ? 0 : parseAmountMinor(amount, state.settings.currency);
    if (!variable && (minor == null || minor <= 0)) {
      toast(t("bill.needAmount"));
      return;
    }
    const estimateMinor = variable && estimate.trim() ? parseAmountMinor(estimate, state.settings.currency) : null;
    if (variable && estimate.trim() && (estimateMinor == null || estimateMinor <= 0)) {
      toast(t("bill.needEstimate"));
      return;
    }
    const parsed = parseDayKey(typedAnchor)!;
    const day = advancedDay ? Math.min(31, Math.max(1, Math.round(Number(dayOfMonth)) || parsed.getDate())) : parsed.getDate();
    const savedEnd = interval === "custom" && customMode === "range"
      ? parseLocalDayKey(rangeEndRaw, language, state.settings.region, state.settings.country)
      : null;
    const every = Math.min(366, Math.max(1, Math.round(Number(intervalDays)) || 30));
    const remindDays = Math.min(30, Math.max(0, Math.round(Number(remind)) || 0));
    const left = remaining.trim() ? Math.max(1, Math.round(Number(remaining)) || 0) : null;
    update((current) =>
      addRecurringPayment(current, {
        title: name,
        kind,
        amountMinor: minor ?? 0,
        isVariableAmount: variable,
        estimateMinor: estimateMinor && estimateMinor > 0 ? estimateMinor : null,
        currency: current.settings.currency,
        interval,
        dayOfMonth: day,
        anchorDate: typedAnchor,
        intervalDays: every,
        customMode: interval === "custom" ? customMode : null,
        customKindId: kind === "custom" ? customKindId : null,
        kindLabel: kind === "custom" ? selectedCustom?.name ?? name : null,
        walletCardId: cardId || null,
        bankId: cardId || null,
        remindDaysBefore: remindDays,
        checkBeforeCharge: kind === "subscription" ? check : false,
        remainingPayments: kind === "loan" ? left : null,
        endDate: interval === "once" ? typedAnchor : savedEnd,
        status: "active",
      }),
    );
    buzz();
    toast(t("bill.saved"));
    close();
  }

  return (
    <SheetFrame title={t("bill.add")} onClose={close}>
      <form className="grid gap-3 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.75rem))]" onSubmit={save}>
        <div className="flex flex-wrap gap-1.5">
          {KINDS.map((id) => (
            <button key={id} type="button" className={kind === id ? chipOn : chipOff} onClick={() => pickKind(id)}>
              {t(`bill.kind.${id}`)}
            </button>
          ))}
          {visibleCustom.map((row) => (
            <button key={row.id} type="button" className={customKindId === row.id ? chipOn : chipOff} onClick={() => pickCustom(row.id, row.name)}>
              {row.name}
            </button>
          ))}
          <button type="button" className={chipOff} onClick={() => setOwnOpen((value) => !value)}>
            {t("bill.ownCategory")}
          </button>
        </div>
        {ownOpen ? (
          <div className="grid gap-2 rounded-2xl border border-line bg-card p-3">
            <label className="grid gap-1 text-sm font-bold">
              {t("bill.categoryName")}
              <input className={fieldClass} value={ownName} onChange={(event) => setOwnName(event.target.value)} />
            </label>
            <button
              type="button"
              className={btnSecondary}
              onClick={() => {
                const name = ownName.trim();
                if (!name) {
                  toast(t("bill.needCategory"));
                  return;
                }
                const next = addBillCategory(state, name);
                update(() => next);
                const created = (next.billCategories ?? []).find((row) => row.name.toLowerCase() === name.toLowerCase());
                if (created) pickCustom(created.id, created.name);
                setOwnName("");
                setOwnOpen(false);
                toast(t("bill.categorySaved"));
              }}
            >
              {t("bill.addCategory")}
            </button>
          </div>
        ) : null}
        {selectedCustom ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 text-sm font-bold text-muted"
              onClick={() => {
                update((current) => hideBillCategory(current, selectedCustom.id, true));
                pickKind("rent");
                toast(t("bill.categoryHidden"));
              }}
            >
              {t("bill.hideCategory")}
            </button>
            <button
              type="button"
              className="min-h-11 text-sm font-bold text-alert"
              onClick={() => {
                update((current) => removeBillCategory(current, selectedCustom.id));
                pickKind("rent");
                toast(t("bill.categoryDeleted"));
              }}
            >
              {t("bill.deleteCategory")}
            </button>
          </div>
        ) : null}
        {hiddenCustom.length ? (
          <div className="grid gap-2">
            <button type="button" className="min-h-11 text-left text-sm font-bold text-primary" onClick={() => setHiddenOpen((value) => !value)}>
              {t("bill.hiddenCategories")}
            </button>
            {hiddenOpen
              ? hiddenCustom.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words text-sm font-bold">{row.name}</span>
                    <button
                      type="button"
                      className="min-h-11 shrink-0 text-sm font-bold text-primary"
                      onClick={() => {
                        update((current) => hideBillCategory(current, row.id, false));
                        toast(t("bill.categoryRestored"));
                      }}
                    >
                      {t("bill.restoreCategory")}
                    </button>
                  </div>
                ))
              : null}
          </div>
        ) : null}
        <label className="grid gap-1 text-sm font-bold">
          {t("bill.title")}
          <input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={variable} onChange={(event) => setVariable(event.target.checked)} />
          {t("bill.variable")}
        </label>
        {variable ? (
          <div className="grid gap-2">
            <p className="text-sm text-muted">{t("bill.variableHint")}</p>
            <label className="grid gap-1 text-sm font-bold">
              {t("bill.estimate")}
              <input className={fieldClass} inputMode="decimal" value={estimate} onChange={(event) => setEstimate(event.target.value)} />
            </label>
            <p className="text-sm text-muted">{t("bill.estimateHint")}</p>
          </div>
        ) : (
          <label className="grid gap-1 text-sm font-bold">
            {t("bill.amount")}
            <input className={fieldClass} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </label>
        )}
        <label className="grid gap-1 text-sm font-bold">
          {t("bill.period")}
          <select className={fieldClass} value={interval} onChange={(event) => setInterval(event.target.value as RecurringInterval)}>
            {INTERVALS.map((id) => (
              <option key={id} value={id}>{t(`bill.interval.${id}`)}</option>
            ))}
          </select>
        </label>
        {interval === "custom_days" || (interval === "custom" && customMode === "days") ? (
          <label className="grid gap-1 text-sm font-bold">
            {t("bill.everyDays")}
            <input className={fieldClass} inputMode="numeric" value={intervalDays} onChange={(event) => setIntervalDays(event.target.value)} />
          </label>
        ) : null}
        {interval === "custom" ? (
          <div className="grid gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={customMode === "days" ? chipOn : chipOff} onClick={() => setCustomMode("days")}>
                {t("bill.customDays")}
              </button>
              <button type="button" className={customMode === "range" ? chipOn : chipOff} onClick={() => setCustomMode("range")}>
                {t("bill.customRange")}
              </button>
            </div>
            {customMode === "range" ? (
              <HybridDateField
                label={t("bill.rangeTo")}
                value={rangeEnd}
                language={language}
                region={state.settings.region}
                country={state.settings.country}
                onChange={(next, raw) => {
                  setRangeEndRaw(raw);
                  setRangeEnd(next ?? "");
                }}
              />
            ) : null}
          </div>
        ) : null}
        <HybridDateField
          label={interval === "custom" && customMode === "range" ? t("bill.rangeFrom") : t("bill.anchor")}
          value={anchorDate}
          language={language}
          region={state.settings.region}
          country={state.settings.country}
          onChange={applyAnchor}
        />
        {interval === "monthly" || (interval === "custom" && customMode === "range") ? (
          <div className="grid gap-2">
            <button type="button" className="min-h-11 text-left text-sm font-bold text-primary" onClick={() => setAdvancedDay((value) => !value)}>
              {t("bill.advanced")}
            </button>
            {advancedDay ? (
              <label className="grid gap-1 text-sm font-bold">
                {t("bill.day")}
                <input
                  className={fieldClass}
                  inputMode="numeric"
                  value={dayOfMonth}
                  onChange={(event) => setDayOfMonth(event.target.value)}
                />
              </label>
            ) : (
              <p className="text-sm text-muted">{t("bill.dayAuto", { day: String(parseDayKey(anchorDate)?.getDate() ?? dayOfMonth) })}</p>
            )}
          </div>
        ) : null}
        {nextDates.length ? (
          <p className="text-sm text-muted">
            {t("bill.nextDates")}: {nextDates.map((key) => {
              const parsed = parseDayKey(key);
              return parsed ? formatFullDate(parsed, state.settings.region) : key;
            }).join(" · ")}
          </p>
        ) : null}
        <label className="grid gap-1 text-sm font-bold">
          {t("bill.card")}
          <select className={fieldClass} value={cardId} onChange={(event) => setCardId(event.target.value)}>
            <option value="">{t("bill.noCard")}</option>
            {state.bankCards.map((card) => (
              <option key={card.id} value={card.id}>{card.alias}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          {t("bill.remind")}
          <input className={fieldClass} inputMode="numeric" value={remind} onChange={(event) => setRemind(event.target.value)} />
        </label>
        {kind === "loan" ? (
          <label className="grid gap-1 text-sm font-bold">
            {t("bill.remaining")}
            <input className={fieldClass} inputMode="numeric" value={remaining} placeholder={t("bill.remainingHint")} onChange={(event) => setRemaining(event.target.value)} />
          </label>
        ) : null}
        {kind === "subscription" ? (
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={check} onChange={(event) => setCheck(event.target.checked)} />
            {t("bill.check")}
          </label>
        ) : null}
        {!variable && parseAmountMinor(amount, state.settings.currency) != null ? (
          <p className="text-sm font-bold text-muted">{formatMoney(fromMinor(parseAmountMinor(amount, state.settings.currency) ?? 0, state.settings.currency), state.settings.currency)}</p>
        ) : null}
        {variable && parseAmountMinor(estimate, state.settings.currency) != null ? (
          <p className="text-sm font-bold text-muted">{t("bill.estimateShort")}: {formatMoney(fromMinor(parseAmountMinor(estimate, state.settings.currency) ?? 0, state.settings.currency), state.settings.currency)}</p>
        ) : null}
        <button type="submit" className={btnPrimary}>{t("common.save")}</button>
      </form>
    </SheetFrame>
  );
}
