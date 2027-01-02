import { normalizeName } from "./ids";
import { dayKey, daysInMonth, parseDayKey, receiptAmountToBase, startOfDay, toMinor } from "./money";
import { upcomingOccurrences, type RecurringOccurrence } from "./recurring";
import type { AppState, CurrencyCode, PlannedSpend, PlannedSpendInstance, Receipt, RepeatInterval } from "./types";

const REPEAT_INTERVALS = new Set<RepeatInterval>(["none", "monthly", "quarterly", "yearly"]);

export function repeatIntervalOf(value: unknown): RepeatInterval {
  return REPEAT_INTERVALS.has(value as RepeatInterval) ? (value as RepeatInterval) : "none";
}

export function plannedAutoPay(row: Pick<PlannedSpend, "autoPay" | "autoDebit">) {
  return Boolean(row.autoPay ?? row.autoDebit);
}

export function plannedRepeats(row: Pick<PlannedSpend, "repeatInterval">) {
  return repeatIntervalOf(row.repeatInterval) !== "none";
}

export function plannedDueKey(row: Pick<PlannedSpend, "dateKey" | "nextDueDate">) {
  return row.nextDueDate && parseDayKey(row.nextDueDate) ? row.nextDueDate : row.dateKey;
}

function repeatMonths(interval: RepeatInterval) {
  if (interval === "monthly") return 1;
  if (interval === "quarterly") return 3;
  if (interval === "yearly") return 12;
  return 0;
}

/** Next date after `fromKey`, keeping the anchor day and clamping to the last day of the target month. */
export function nextRepeatDate(anchorKey: string, fromKey: string, interval: RepeatInterval) {
  const months = repeatMonths(interval);
  const anchor = parseDayKey(anchorKey);
  const from = parseDayKey(fromKey);
  if (!months || !anchor || !from) return null;
  const target = new Date(from.getFullYear(), from.getMonth() + months, 1);
  const day = Math.min(anchor.getDate(), daysInMonth(target.getFullYear(), target.getMonth()));
  return dayKey(new Date(target.getFullYear(), target.getMonth(), day));
}

export function plannedInstanceOn(row: PlannedSpend, dateKey: string) {
  return (row.instances ?? []).find((item) => item.dateKey === dateKey) ?? null;
}

export function plannedDayDiff(fromKey: string, toKey: string) {
  const from = parseDayKey(fromKey);
  const to = parseDayKey(toKey);
  if (!from || !to) return null;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function plannedSpendNotice(row: PlannedSpend, today: string) {
  const dueKey = plannedDueKey(row);
  const confirmed = Boolean(plannedInstanceOn(row, dueKey));
  const seriesPaid = !plannedRepeats(row) && row.status === "paid";
  const diff = plannedDayDiff(today, dueKey);
  const overdue = !seriesPaid && !confirmed && dueKey < today;
  const soonDays = !overdue && !seriesPaid && !confirmed && diff != null && diff >= 0 && diff <= 3 ? diff : null;
  return { dueKey, overdue, soonDays };
}

function sanitizeInstance(raw: unknown): PlannedSpendInstance | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<PlannedSpendInstance>;
  const dateKey = clip(row.dateKey, 16);
  if (!parseDayKey(dateKey) || (row.status !== "paid" && row.status !== "skipped")) return null;
  const paid = row.status === "paid";
  return {
    dateKey,
    status: paid ? "paid" : "skipped",
    paidAmountMinor: paid ? optionalMinor(row.paidAmountMinor) : null,
    paidAt: paid && typeof row.paidAt === "string" && Number.isFinite(Date.parse(row.paidAt)) ? row.paidAt : paid ? new Date().toISOString() : null,
    autoDebited: paid ? Boolean(row.autoDebited) : false,
    receiptId: paid && typeof row.receiptId === "string" && row.receiptId ? clip(row.receiptId, 80) : null,
  };
}

export const TODAY_RADAR_LIMIT = 3;

function clip(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function whole(value: unknown) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.round(n));
}

function optionalMinor(value: unknown) {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.max(0, Math.round(n));
}

export function plannedAmountMinor(row: PlannedSpend) {
  return row.amountMinor != null && row.amountMinor > 0 ? row.amountMinor : null;
}

export function sanitizePlannedSpend(raw: unknown, fallbackCurrency: CurrencyCode): PlannedSpend | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<PlannedSpend>;
  const id = clip(row.id, 80);
  const title = clip(row.title, 80);
  const dateKey = clip(row.dateKey, 16);
  if (!id || !title || !parseDayKey(dateKey)) return null;
  const repeatInterval = repeatIntervalOf(row.repeatInterval);
  const repeats = repeatInterval !== "none";
  const paid = !repeats && row.status === "paid";
  const amountMinor = optionalMinor(row.amountMinor);
  const autoPay = Boolean(row.autoPay ?? row.autoDebit);
  const nextDueDate = parseDayKey(clip(row.nextDueDate, 16)) ? clip(row.nextDueDate, 16) : dateKey;
  const instances = Array.isArray(row.instances)
    ? row.instances.map(sanitizeInstance).filter((item): item is PlannedSpendInstance => Boolean(item)).slice(0, 48)
    : [];
  return {
    id,
    title,
    amountMinor,
    currency: fallbackCurrency,
    dateKey,
    status: paid ? "paid" : "planned",
    paidAmountMinor: paid ? optionalMinor(row.paidAmountMinor ?? row.amountMinor) : null,
    paidAt: paid && typeof row.paidAt === "string" && Number.isFinite(Date.parse(row.paidAt)) ? row.paidAt : paid ? new Date().toISOString() : null,
    createdAt: typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) ? row.createdAt : new Date().toISOString(),
    categoryId: clip(row.categoryId, 40) || undefined,
    autoDebit: autoPay,
    autoPay,
    autoDebited: paid ? Boolean(row.autoDebited) : false,
    needsCheck: !paid && Boolean(row.needsCheck),
    receiptId: paid && typeof row.receiptId === "string" && row.receiptId ? clip(row.receiptId, 80) : null,
    repeatInterval,
    nextDueDate: repeats ? nextDueDate : dateKey,
    instances: repeats ? instances : [],
  };
}

export function plannedSpendWindowMinor(state: AppState, start: Date, end: Date, currency: CurrencyCode) {
  const from = startOfDay(start).getTime();
  const to = startOfDay(end).getTime();
  let plan = 0;
  let fact = 0;
  for (const row of state.plannedSpends ?? []) {
    if (plannedRepeats(row)) {
      for (const instance of row.instances ?? []) {
        const day = parseDayKey(instance.dateKey);
        if (!day || day.getTime() < from || day.getTime() > to || instance.status !== "paid" || instance.receiptId) continue;
        const paid = instance.paidAmountMinor ?? plannedAmountMinor(row);
        if (paid == null) continue;
        fact += paid;
      }
      const due = plannedDueKey(row);
      const day = parseDayKey(due);
      if (!day || day.getTime() < from || day.getTime() > to || plannedInstanceOn(row, due)) continue;
      const amount = plannedAmountMinor(row);
      if (amount == null) continue;
      plan += amount;
      continue;
    }
    const day = parseDayKey(row.dateKey);
    if (!day || day.getTime() < from || day.getTime() > to) continue;
    if (row.status === "paid") {
      if (row.receiptId) continue;
      const paid = row.paidAmountMinor ?? plannedAmountMinor(row);
      if (paid == null) continue;
      fact += paid;
      continue;
    }
    const amount = plannedAmountMinor(row);
    if (amount == null) continue;
    plan += amount;
  }
  return { plan, fact };
}

export function sanitizePlannedSpends(input: AppState): PlannedSpend[] {
  const currency = input.settings.currency;
  return (Array.isArray(input.plannedSpends) ? input.plannedSpends : [])
    .map((row) => sanitizePlannedSpend(row, currency))
    .filter((row): row is PlannedSpend => Boolean(row))
    .slice(0, 200);
}

export function unsetCartCount(state: AppState) {
  return state.list.filter((item) => item.priceUnset && !item.leaveOut && !item.held).length;
}

export type TodayRadarBill = {
  kind: "bill";
  id: string;
  dueKey: string;
  overdue: boolean;
  title: string;
  row: RecurringOccurrence;
};

export type TodayRadarSpend = {
  kind: "spend";
  id: string;
  dueKey: string;
  overdue: boolean;
  soonDays: number | null;
  title: string;
  spend: PlannedSpend;
};

export type TodayRadar = {
  cartBlocker: number;
  stockAlert: number;
  rows: Array<TodayRadarBill | TodayRadarSpend>;
  hidden: number;
  clear: boolean;
};

function horizonKey(now: Date, days: number) {
  const next = startOfDay(now);
  next.setDate(next.getDate() + days);
  return dayKey(next);
}

export function todayRadar(state: AppState, now = Date.now(), limit = TODAY_RADAR_LIMIT, stockAlert = 0): TodayRadar {
  const today = dayKey(startOfDay(new Date(now)));
  const until = horizonKey(new Date(now), 7);
  const bills = upcomingOccurrences(state, new Date(now), 7)
    .filter((row) => !row.paid && row.dueKey <= until)
    .map((row) => ({
      kind: "bill" as const,
      id: `${row.payment.id}:${row.periodKey}`,
      dueKey: row.dueKey,
      overdue: row.dueKey < today,
      title: row.payment.title,
      row,
    }));
  const spends = (state.plannedSpends ?? [])
    .filter((row) => {
      if (!plannedRepeats(row) && row.status === "paid") return false;
      const notice = plannedSpendNotice(row, today);
      return notice.dueKey <= until && !plannedInstanceOn(row, notice.dueKey);
    })
    .map((row) => {
      const notice = plannedSpendNotice(row, today);
      return {
        kind: "spend" as const,
        id: row.id,
        dueKey: notice.dueKey,
        overdue: notice.overdue,
        soonDays: notice.soonDays,
        title: row.title,
        spend: row,
      };
    });
  const paidAuto = (state.plannedSpends ?? [])
    .filter((row) => {
      if (!plannedRepeats(row)) return row.status === "paid" && row.autoDebited && row.dateKey <= today;
      return (row.instances ?? []).some((item) => item.status === "paid" && item.autoDebited && item.dateKey <= today);
    })
    .filter((row) => !spends.some((item) => item.id === row.id))
    .map((row) => ({
      kind: "spend" as const,
      id: row.id,
      dueKey: plannedRepeats(row) ? plannedDueKey(row) : row.dateKey,
      overdue: false,
      soonDays: null,
      title: row.title,
      spend: row,
    }));
  const rows = [...bills, ...spends, ...paidAuto].sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    if (a.dueKey !== b.dueKey) return a.dueKey < b.dueKey ? -1 : 1;
    return a.title.localeCompare(b.title);
  });
  const cartBlocker = unsetCartCount(state);
  const stock = Math.max(0, Math.round(stockAlert) || 0);
  return {
    cartBlocker,
    stockAlert: stock,
    rows: rows.slice(0, Math.max(0, limit)),
    hidden: Math.max(0, rows.length - Math.max(0, limit)),
    clear: cartBlocker === 0 && rows.length === 0 && stock === 0,
  };
}

function receiptPaidMinor(receipt: Receipt) {
  return receipt.items.reduce((sum, item) => sum + item.paidUnit * item.quantity, 0) + receipt.taxAmount;
}

export function receiptMinorIn(receipt: Receipt, currency: CurrencyCode) {
  return toMinor(receiptAmountToBase(receiptPaidMinor(receipt), receipt, currency), currency);
}

export function matchPlannedSpendForReceipt(state: AppState, receipt: Receipt): PlannedSpend | null {
  const date = dayKey(startOfDay(new Date(receipt.purchasedAt)));
  const names = receipt.items.map((item) => {
    const product = state.products.find((row) => row.id === item.productId);
    return normalizeName(product?.name ?? "");
  }).filter(Boolean);
  const store = normalizeName(state.stores.find((row) => row.id === receipt.storeId)?.name ?? "");
  const total = receiptMinorIn(receipt, state.settings.currency);
  let best: { spend: PlannedSpend; score: number } | null = null;
  for (const spend of state.plannedSpends ?? []) {
    if (!plannedRepeats(spend) && spend.status === "paid") continue;
    const title = normalizeName(spend.title);
    if (!title) continue;
    let score = 0;
    if (names.some((name) => name.includes(title) || title.includes(name))) score += 4;
    if (store && (store.includes(title) || title.includes(store))) score += 2;
    if (plannedDueKey(spend) <= date) score += 1;
    const amount = plannedAmountMinor(spend);
    if (amount != null && total > 0) {
      const planned = amount;
      const gap = Math.abs(planned - total);
      if (gap === 0) score += 3;
      else if (gap * 5 <= Math.max(planned, total)) score += 1;
    }
    if (score < 3) continue;
    if (!best || score > best.score) best = { spend, score };
  }
  return best?.spend ?? null;
}
