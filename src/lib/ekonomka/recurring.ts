import { uid } from "./ids";
import { convertMinor, dayKey, daysInMonth, fromMinor, parseDayKey, startOfDay } from "./money";
import type {
  AppState,
  BillCategory,
  CurrencyCode,
  RecurringCustomMode,
  RecurringFact,
  RecurringFactStatus,
  RecurringInterval,
  RecurringKind,
  RecurringPayment,
  RecurringStatus,
} from "./types";

const KINDS = new Set<RecurringKind>(["rent", "utilities", "loan", "insurance", "subscription", "custom"]);
const INTERVALS = new Set<RecurringInterval>(["once", "monthly", "quarterly", "yearly", "custom_days", "custom"]);
const CUSTOM_MODES = new Set<RecurringCustomMode>(["days", "range"]);
const STATUSES = new Set<RecurringStatus>(["active", "paused", "archived"]);
const FACTS = new Set<RecurringFactStatus>(["paid", "skipped", "postponed"]);
const CURRENCIES = new Set<string>([
  "USD", "EUR", "UAH", "CAD", "PLN", "GBP", "CZK", "SEK", "DKK", "NOK", "HUF", "RON", "BGN", "CHF", "RSD", "ISK", "BAM", "ALL", "MKD", "MDL",
]);

export type RecurringOccurrence = {
  payment: RecurringPayment;
  periodKey: string;
  dueKey: string;
  amountMinor: number;
  currency: CurrencyCode;
  paid: boolean;
  skipped: boolean;
  postponed: boolean;
  checkBeforeCharge: boolean;
  estimated: boolean;
};

function clip(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function whole(value: unknown, fallback = 0) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.round(n));
}

function currencyOf(value: unknown, fallback: CurrencyCode): CurrencyCode {
  return typeof value === "string" && CURRENCIES.has(value) ? (value as CurrencyCode) : fallback;
}

export function sanitizeRecurringPayment(raw: unknown, fallbackCurrency: CurrencyCode): RecurringPayment | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<RecurringPayment>;
  const id = clip(row.id, 80);
  const title = clip(row.title, 80);
  if (!id || !title) return null;
  const kind = KINDS.has(row.kind as RecurringKind) ? (row.kind as RecurringKind) : "rent";
  const interval = INTERVALS.has(row.interval as RecurringInterval) ? (row.interval as RecurringInterval) : "monthly";
  const status = STATUSES.has(row.status as RecurringStatus) ? (row.status as RecurringStatus) : "active";
  const anchor = parseDayKey(typeof row.anchorDate === "string" ? row.anchorDate : "") ?? startOfDay(new Date());
  const dayOfMonth = Math.min(31, Math.max(1, whole(row.dayOfMonth, anchor.getDate()) || anchor.getDate()));
  const intervalDays = Math.min(366, Math.max(1, whole(row.intervalDays, 30) || 30));
  const remaining = row.remainingPayments == null ? null : whole(row.remainingPayments, 0);
  const endDate = parseDayKey(typeof row.endDate === "string" ? row.endDate : "") ? String(row.endDate) : null;
  const customMode = interval === "custom" && CUSTOM_MODES.has(row.customMode as RecurringCustomMode) ? (row.customMode as RecurringCustomMode) : interval === "custom" ? "days" : null;
  const estimate = row.estimateMinor == null ? null : whole(row.estimateMinor, 0);
  return {
    id,
    title,
    kind,
    amountMinor: whole(row.amountMinor, 0),
    isVariableAmount: row.isVariableAmount === true,
    estimateMinor: row.isVariableAmount === true && estimate != null && estimate > 0 ? estimate : null,
    currency: currencyOf(row.currency, fallbackCurrency),
    interval,
    dayOfMonth,
    anchorDate: dayKey(anchor),
    intervalDays,
    customMode,
    customKindId: kind === "custom" ? clip(row.customKindId, 80) || null : null,
    kindLabel: kind === "custom" ? clip(row.kindLabel, 40) || null : null,
    walletCardId: clip(row.walletCardId, 80) || null,
    bankId: clip(row.bankId, 80) || null,
    remindDaysBefore: Math.min(30, Math.max(0, whole(row.remindDaysBefore, 3))),
    checkBeforeCharge: row.checkBeforeCharge === true || (row.checkBeforeCharge !== false && kind === "subscription"),
    remainingPayments: remaining,
    endDate: interval === "once" ? dayKey(anchor) : endDate,
    status,
    createdAt: typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) ? row.createdAt : new Date().toISOString(),
  };
}

export function sanitizeBillCategories(raw: unknown): BillCategory[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Partial<BillCategory>;
    const id = clip(row.id, 80);
    const name = clip(row.name, 40);
    if (!id || !name || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name, hidden: row.hidden === true }];
  }).slice(0, 24);
}

export function sanitizeRecurringFact(raw: unknown, fallbackCurrency: CurrencyCode): RecurringFact | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<RecurringFact>;
  const id = clip(row.id, 80);
  const paymentId = clip(row.paymentId, 80);
  const periodKey = clip(row.periodKey, 16);
  if (!id || !paymentId || !/^\d{4}-\d{2}-\d{2}$/.test(periodKey)) return null;
  const status = FACTS.has(row.status as RecurringFactStatus) ? (row.status as RecurringFactStatus) : "paid";
  const postponedTo = parseDayKey(typeof row.postponedTo === "string" ? row.postponedTo : "") ? String(row.postponedTo) : null;
  return {
    id,
    paymentId,
    periodKey,
    amountMinor: whole(row.amountMinor, 0),
    currency: currencyOf(row.currency, fallbackCurrency),
    paidAt: typeof row.paidAt === "string" && Number.isFinite(Date.parse(row.paidAt)) ? row.paidAt : new Date().toISOString(),
    status,
    postponedTo: status === "postponed" ? postponedTo : null,
  };
}

export function sanitizeRecurringState(input: AppState): Pick<AppState, "recurringPayments" | "recurringFacts" | "billCategories"> {
  const currency = input.settings.currency;
  const payments = (Array.isArray(input.recurringPayments) ? input.recurringPayments : [])
    .map((row) => sanitizeRecurringPayment(row, currency))
    .filter((row): row is RecurringPayment => Boolean(row))
    .slice(0, 80);
  const ids = new Set(payments.map((row) => row.id));
  const facts = (Array.isArray(input.recurringFacts) ? input.recurringFacts : [])
    .map((row) => sanitizeRecurringFact(row, currency))
    .filter((row): row is RecurringFact => row != null && ids.has(row.paymentId))
    .slice(0, 800);
  return { recurringPayments: payments, recurringFacts: facts, billCategories: sanitizeBillCategories(input.billCategories) };
}

export function billKindLabel(state: AppState, payment: RecurringPayment, t: (key: string) => string) {
  if (payment.kind !== "custom") return t(`bill.kind.${payment.kind}`);
  const saved = (state.billCategories ?? []).find((row) => row.id === payment.customKindId);
  return saved?.name || payment.kindLabel || t("bill.kind.custom");
}

function plannedMinor(payment: RecurringPayment) {
  if (payment.isVariableAmount) return payment.estimateMinor && payment.estimateMinor > 0 ? payment.estimateMinor : 0;
  return payment.amountMinor;
}

function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function onMonthDay(year: number, month: number, day: number) {
  return new Date(year, month, Math.min(Math.max(1, day), daysInMonth(year, month)));
}

function factOf(facts: RecurringFact[], paymentId: string, periodKey: string) {
  return facts.find((row) => row.paymentId === paymentId && row.periodKey === periodKey) ?? null;
}

function paidCount(facts: RecurringFact[], paymentId: string) {
  return facts.filter((row) => row.paymentId === paymentId && row.status === "paid").length;
}

function closed(payment: RecurringPayment, facts: RecurringFact[]) {
  if (payment.status !== "active") return true;
  if (payment.remainingPayments != null && paidCount(facts, payment.id) >= payment.remainingPayments) return true;
  return false;
}

function usesDayStep(payment: RecurringPayment) {
  return payment.interval === "custom_days" || (payment.interval === "custom" && payment.customMode !== "range");
}

function* scheduledDates(payment: RecurringPayment, from: Date, to: Date) {
  const anchor = parseDayKey(payment.anchorDate) ?? from;
  const end = payment.endDate ? parseDayKey(payment.endDate) : null;
  const start = startOfDay(from);
  const stop = startOfDay(to);
  if (payment.interval === "once") {
    const date = startOfDay(anchor);
    if (date >= start && date <= stop && (!end || date <= end)) yield date;
    return;
  }
  if (usesDayStep(payment)) {
    let cursor = startOfDay(anchor);
    let guard = 0;
    while (cursor < start && guard < 400) {
      cursor = addDays(cursor, payment.intervalDays);
      guard += 1;
    }
    while (cursor <= stop && guard < 800) {
      if (cursor >= start && (!end || cursor <= end) && cursor >= startOfDay(anchor)) yield cursor;
      cursor = addDays(cursor, payment.intervalDays);
      guard += 1;
    }
    return;
  }
  const step = payment.interval === "yearly" ? 12 : payment.interval === "quarterly" ? 3 : 1;
  let year = anchor.getFullYear();
  let month = anchor.getMonth();
  let guard = 0;
  while (guard < 240) {
    const date = payment.interval === "monthly" || (payment.interval === "custom" && payment.customMode === "range")
      ? onMonthDay(year, month, payment.dayOfMonth)
      : onMonthDay(year, month, anchor.getDate());
    if (date > stop) break;
    if (date >= start && date >= startOfDay(anchor) && (!end || date <= end)) yield date;
    month += step;
    while (month > 11) {
      month -= 12;
      year += 1;
    }
    guard += 1;
  }
}

export function previewChargeKeys(payment: RecurringPayment, from: Date, count = 3) {
  const start = startOfDay(from);
  const stop = addDays(start, 800);
  const keys: string[] = [];
  for (const date of scheduledDates(payment, start, stop)) {
    keys.push(dayKey(date));
    if (keys.length >= count) break;
  }
  return keys;
}

export function occurrencesBetween(state: AppState, from: Date, to: Date): RecurringOccurrence[] {
  const payments = state.recurringPayments ?? [];
  const facts = state.recurringFacts ?? [];
  const rows: RecurringOccurrence[] = [];
  for (const payment of payments) {
    const done = closed(payment, facts);
    for (const date of scheduledDates(payment, from, to)) {
      const periodKey = dayKey(date);
      const fact = factOf(facts, payment.id, periodKey);
      if (done && (!fact || fact.status !== "paid")) continue;
      if (payment.status !== "active" && (!fact || fact.status !== "paid")) continue;
      if (fact?.status === "skipped") continue;
      const dueKey = fact?.status === "postponed" && fact.postponedTo ? fact.postponedTo : periodKey;
      const due = parseDayKey(dueKey);
      if (!due || due < startOfDay(from) || due > startOfDay(to)) continue;
      rows.push({
        payment,
        periodKey,
        dueKey,
        amountMinor: fact?.status === "paid" ? fact.amountMinor : plannedMinor(payment),
        currency: fact?.status === "paid" ? fact.currency : payment.currency,
        paid: fact?.status === "paid",
        skipped: false,
        postponed: fact?.status === "postponed",
        checkBeforeCharge: payment.checkBeforeCharge,
        estimated: fact?.status !== "paid" && payment.isVariableAmount && (payment.estimateMinor ?? 0) > 0,
      });
    }
    for (const fact of facts) {
      if (fact.paymentId !== payment.id || fact.status !== "postponed" || !fact.postponedTo) continue;
      if (rows.some((row) => row.payment.id === payment.id && row.periodKey === fact.periodKey)) continue;
      const due = parseDayKey(fact.postponedTo);
      if (!due || due < startOfDay(from) || due > startOfDay(to)) continue;
      rows.push({
        payment,
        periodKey: fact.periodKey,
        dueKey: fact.postponedTo,
        amountMinor: plannedMinor(payment),
        currency: payment.currency,
        paid: false,
        skipped: false,
        postponed: true,
        checkBeforeCharge: payment.checkBeforeCharge,
        estimated: payment.isVariableAmount && (payment.estimateMinor ?? 0) > 0,
      });
    }
  }
  return rows.sort((a, b) => a.dueKey.localeCompare(b.dueKey) || a.payment.title.localeCompare(b.payment.title));
}

export function upcomingOccurrences(state: AppState, now: Date, days: number) {
  const start = startOfDay(now);
  const end = addDays(start, Math.max(0, days));
  return occurrencesBetween(state, addDays(start, -60), end).filter((row) => !row.paid && row.dueKey <= dayKey(end));
}

export function reminderOccurrences(state: AppState, now: Date) {
  const today = dayKey(startOfDay(now));
  return upcomingOccurrences(state, now, 30).filter((row) => {
    const due = parseDayKey(row.dueKey);
    if (!due) return false;
    const remindFrom = addDays(due, -row.payment.remindDaysBefore);
    return today >= dayKey(remindFrom);
  });
}

export function occurrenceMinorIn(row: RecurringOccurrence, currency: CurrencyCode) {
  return convertMinor(row.amountMinor, row.currency, currency);
}

export function periodMandatoryMinor(state: AppState, start: Date, end: Date, currency: CurrencyCode, includeSubscriptions: boolean) {
  let due = 0;
  let paid = 0;
  for (const row of occurrencesBetween(state, start, end)) {
    if (!includeSubscriptions && row.payment.kind === "subscription") continue;
    const minor = occurrenceMinorIn(row, currency);
    if (row.paid) paid += minor;
    else due += minor;
  }
  return { due, paid, total: due + paid };
}

export function formatMinor(minor: number, currency: CurrencyCode) {
  return fromMinor(Number.isFinite(minor) ? Math.round(minor) : 0, currency);
}

export function newRecurringPayment(input: Omit<RecurringPayment, "id" | "createdAt">): RecurringPayment {
  return { ...input, id: uid("bill"), createdAt: new Date().toISOString() };
}

export function icsForOccurrences(rows: RecurringOccurrence[], titleOf: (row: RecurringOccurrence) => string) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const events = rows.filter((row) => !row.paid).map((row) => {
    const day = row.dueKey.replaceAll("-", "");
    const summary = titleOf(row).replace(/[\\;,]/g, " ");
    return [
      "BEGIN:VEVENT",
      `UID:${row.payment.id}-${row.periodKey}@ekonomka`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`,
      `SUMMARY:${summary}`,
      "END:VEVENT",
    ].join("\r\n");
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ekonomka//Bills//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
}

export function downloadIcs(filename: string, body: string) {
  const blob = new Blob([body], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
