import { convertMinor, parseDayKey, startOfDay } from "./money";
import type { AppState, CurrencyCode, PlannedSpend } from "./types";

const CURRENCIES = new Set<string>([
  "USD", "EUR", "UAH", "CAD", "PLN", "GBP", "CZK", "SEK", "DKK", "NOK", "HUF", "RON", "BGN", "CHF", "RSD", "ISK", "BAM", "ALL", "MKD", "MDL",
]);

function clip(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function whole(value: unknown) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.round(n));
}

function currencyOf(value: unknown, fallback: CurrencyCode): CurrencyCode {
  return typeof value === "string" && CURRENCIES.has(value) ? (value as CurrencyCode) : fallback;
}

export function sanitizePlannedSpend(raw: unknown, fallbackCurrency: CurrencyCode): PlannedSpend | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<PlannedSpend>;
  const id = clip(row.id, 80);
  const title = clip(row.title, 80);
  const dateKey = clip(row.dateKey, 16);
  if (!id || !title || !parseDayKey(dateKey)) return null;
  const paid = row.status === "paid";
  return {
    id,
    title,
    amountMinor: whole(row.amountMinor),
    currency: currencyOf(row.currency, fallbackCurrency),
    dateKey,
    status: paid ? "paid" : "planned",
    paidAmountMinor: paid ? whole(row.paidAmountMinor ?? row.amountMinor) : null,
    paidAt: paid && typeof row.paidAt === "string" && Number.isFinite(Date.parse(row.paidAt)) ? row.paidAt : paid ? new Date().toISOString() : null,
    createdAt: typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) ? row.createdAt : new Date().toISOString(),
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
    if (row.status === "paid") fact += convertMinor(row.paidAmountMinor ?? row.amountMinor, row.currency, currency);
    else plan += convertMinor(row.amountMinor, row.currency, currency);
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
