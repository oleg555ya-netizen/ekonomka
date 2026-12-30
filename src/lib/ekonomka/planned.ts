import { normalizeName } from "./ids";
import { convertMinor, dayKey, parseDayKey, receiptAmountToBase, startOfDay, toMinor } from "./money";
import { upcomingOccurrences, type RecurringOccurrence } from "./recurring";
import type { AppState, CurrencyCode, PlannedSpend, Receipt } from "./types";

const CURRENCIES = new Set<string>([
  "USD", "EUR", "UAH", "CAD", "PLN", "GBP", "CZK", "SEK", "DKK", "NOK", "HUF", "RON", "BGN", "CHF", "RSD", "ISK", "BAM", "ALL", "MKD", "MDL",
]);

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

function currencyOf(value: unknown, fallback: CurrencyCode): CurrencyCode {
  return typeof value === "string" && CURRENCIES.has(value) ? (value as CurrencyCode) : fallback;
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
  const paid = row.status === "paid";
  const amountMinor = optionalMinor(row.amountMinor);
  return {
    id,
    title,
    amountMinor,
    currency: currencyOf(row.currency, fallbackCurrency),
    dateKey,
    status: paid ? "paid" : "planned",
    paidAmountMinor: paid ? optionalMinor(row.paidAmountMinor ?? row.amountMinor) : null,
    paidAt: paid && typeof row.paidAt === "string" && Number.isFinite(Date.parse(row.paidAt)) ? row.paidAt : paid ? new Date().toISOString() : null,
    createdAt: typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) ? row.createdAt : new Date().toISOString(),
    categoryId: clip(row.categoryId, 40) || undefined,
    autoDebit: Boolean(row.autoDebit),
    autoDebited: paid ? Boolean(row.autoDebited) : false,
    needsCheck: !paid && Boolean(row.needsCheck),
    receiptId: paid && typeof row.receiptId === "string" && row.receiptId ? clip(row.receiptId, 80) : null,
  };
}

export function plannedSpendWindowMinor(state: AppState, start: Date, end: Date, currency: CurrencyCode) {
  const from = startOfDay(start).getTime();
  const to = startOfDay(end).getTime();
  let plan = 0;
  let fact = 0;
  for (const row of state.plannedSpends ?? []) {
    const day = parseDayKey(row.dateKey);
    if (!day || day.getTime() < from || day.getTime() > to) continue;
    if (row.status === "paid") {
      if (row.receiptId) continue;
      const paid = row.paidAmountMinor ?? plannedAmountMinor(row);
      if (paid == null) continue;
      fact += convertMinor(paid, row.currency, currency);
      continue;
    }
    const amount = plannedAmountMinor(row);
    if (amount == null) continue;
    plan += convertMinor(amount, row.currency, currency);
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
    .filter((row) => row.status !== "paid" && row.dateKey <= until)
    .map((row) => ({
      kind: "spend" as const,
      id: row.id,
      dueKey: row.dateKey,
      overdue: row.dateKey < today,
      title: row.title,
      spend: row,
    }));
  const paidAuto = (state.plannedSpends ?? [])
    .filter((row) => row.status === "paid" && row.autoDebited && row.dateKey <= today)
    .map((row) => ({
      kind: "spend" as const,
      id: row.id,
      dueKey: row.dateKey,
      overdue: false,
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
    if (spend.status === "paid") continue;
    const title = normalizeName(spend.title);
    if (!title) continue;
    let score = 0;
    if (names.some((name) => name.includes(title) || title.includes(name))) score += 4;
    if (store && (store.includes(title) || title.includes(store))) score += 2;
    if (spend.dateKey <= date) score += 1;
    const amount = plannedAmountMinor(spend);
    if (amount != null && total > 0) {
      const planned = convertMinor(amount, spend.currency, state.settings.currency);
      const gap = Math.abs(planned - total);
      if (gap === 0) score += 3;
      else if (gap * 5 <= Math.max(planned, total)) score += 1;
    }
    if (score < 3) continue;
    if (!best || score > best.score) best = { spend, score };
  }
  return best?.spend ?? null;
}
