import { uid } from "./ids";
import { parseDayKey } from "./money";
import type { ActualIncome, AppState, CurrencyCode, ExpectedIncome, IncomeBudgetLink } from "./types";

export const INCOME_CATEGORIES = ["salary", "advance", "freelance", "benefit", "gift", "refund", "other"] as const;

export type IncomeSpan = "month" | "quarter" | "year" | "custom";

export function monthKeyOf(dateKey: string) {
  return dateKey.slice(0, 7);
}

export function daysInMonthKey(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return 0;
  return new Date(year, month, 0).getDate();
}

/** Keep an orienting day inside its own month. February 31 becomes 28 or 29, never the next month. */
export function clampDayHint(monthKey: string, day: number | null | undefined) {
  if (day == null || !Number.isFinite(day)) return null;
  const last = daysInMonthKey(monthKey);
  if (last <= 0) return null;
  const rounded = Math.round(day);
  if (rounded < 1) return 1;
  return Math.min(rounded, last);
}

export function expectedDateKey(row: ExpectedIncome) {
  const day = clampDayHint(row.monthKey, row.dayHint ?? daysInMonthKey(row.monthKey));
  if (!day) return null;
  return `${row.monthKey}-${String(day).padStart(2, "0")}`;
}

export function guessIncomeCategory(text: string) {
  const value = text.toLowerCase();
  if (/возврат|refund|повернен/.test(value)) return "refund";
  if (/аванс|advance/.test(value)) return "advance";
  if (/фриланс|freelance|гонорар/.test(value)) return "freelance";
  if (/пособ|benefit|дотац/.test(value)) return "benefit";
  if (/подар|gift/.test(value)) return "gift";
  if (/зарплат|salary|оклад|payroll|gehalt|wynagrod|salaire|sueldo|stipendio|výplat|salaris/.test(value)) return "salary";
  return "other";
}

function linkOf(value: unknown): IncomeBudgetLink {
  return value === "allocated" ? "allocated" : "none";
}

function minorOf(value: unknown) {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) return null;
  return amount;
}

function textOf(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function sanitizeActualIncome(raw: unknown, fallbackCurrency: CurrencyCode): ActualIncome | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const dateKey = typeof row.dateKey === "string" ? row.dateKey : "";
  if (!parseDayKey(dateKey)) return null;
  const amountMinor = minorOf(row.amountMinor);
  if (amountMinor == null) return null;
  const id = textOf(row.id) || uid("inc");
  const now = new Date().toISOString();
  return {
    id,
    amountMinor,
    currency: typeof row.currency === "string" ? (row.currency as CurrencyCode) : fallbackCurrency,
    dateKey,
    categoryId: textOf(row.categoryId) || "other",
    customCategory: textOf(row.customCategory) || null,
    source: textOf(row.source),
    note: textOf(row.note),
    budgetLink: linkOf(row.budgetLink),
    createdAt: textOf(row.createdAt) || now,
    updatedAt: textOf(row.updatedAt) || now,
  };
}

export function sanitizeExpectedIncome(raw: unknown, fallbackCurrency: CurrencyCode): ExpectedIncome | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const monthKey = typeof row.monthKey === "string" ? row.monthKey : "";
  if (!/^\d{4}-\d{2}$/.test(monthKey) || daysInMonthKey(monthKey) <= 0) return null;
  const amountMinor = minorOf(row.amountMinor);
  if (amountMinor == null) return null;
  const hint = row.dayHint == null || row.dayHint === "" ? null : Number(row.dayHint);
  const id = textOf(row.id) || uid("exp");
  const now = new Date().toISOString();
  return {
    id,
    amountMinor,
    currency: typeof row.currency === "string" ? (row.currency as CurrencyCode) : fallbackCurrency,
    monthKey,
    dayHint: clampDayHint(monthKey, hint),
    categoryId: textOf(row.categoryId) || "other",
    customCategory: textOf(row.customCategory) || null,
    source: textOf(row.source),
    note: textOf(row.note),
    budgetLink: linkOf(row.budgetLink),
    realized: row.realized === true,
    createdAt: textOf(row.createdAt) || now,
    updatedAt: textOf(row.updatedAt) || now,
  };
}

function dedupe<T extends { id: string }>(rows: T[]) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export function sanitizeActualIncomes(raw: unknown, currency: CurrencyCode) {
  if (!Array.isArray(raw)) return [];
  return dedupe(raw.map((row) => sanitizeActualIncome(row, currency)).filter((row): row is ActualIncome => Boolean(row)));
}

export function sanitizeExpectedIncomes(raw: unknown, currency: CurrencyCode) {
  if (!Array.isArray(raw)) return [];
  return dedupe(raw.map((row) => sanitizeExpectedIncome(row, currency)).filter((row): row is ExpectedIncome => Boolean(row)));
}

export function mergeIncomeRows<T extends { id: string }>(local: T[], incoming: T[]) {
  const map = new Map(local.map((row) => [row.id, row]));
  for (const row of incoming) {
    if (!map.has(row.id)) map.set(row.id, row);
  }
  return [...map.values()];
}

export type IncomeRange = { start: string; end: string };

export function rangeForSpan(span: IncomeSpan, anchor: string, customStart: string, customEnd: string): IncomeRange {
  const date = parseDayKey(anchor) ?? new Date();
  const year = date.getFullYear();
  const month = date.getMonth();
  if (span === "custom" && parseDayKey(customStart) && parseDayKey(customEnd)) {
    return customStart <= customEnd ? { start: customStart, end: customEnd } : { start: customEnd, end: customStart };
  }
  if (span === "year") return { start: `${year}-01-01`, end: `${year}-12-31` };
  if (span === "quarter") {
    const startMonth = Math.floor(month / 3) * 3;
    const start = new Date(year, startMonth, 1);
    const end = new Date(year, startMonth + 3, 0);
    const key = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
    return { start: key(start), end: key(end) };
  }
  const last = new Date(year, month + 1, 0).getDate();
  const mm = String(month + 1).padStart(2, "0");
  return { start: `${year}-${mm}-01`, end: `${year}-${mm}-${String(last).padStart(2, "0")}` };
}

function inRange(dateKey: string, range: IncomeRange) {
  return dateKey >= range.start && dateKey <= range.end;
}

export function incomesInRange(state: AppState, range: IncomeRange) {
  const actual = (state.actualIncomes ?? []).filter((row) => inRange(row.dateKey, range));
  const expected = (state.expectedIncomes ?? []).filter((row) => {
    const dateKey = expectedDateKey(row);
    return dateKey ? inRange(dateKey, range) : row.monthKey >= range.start.slice(0, 7) && row.monthKey <= range.end.slice(0, 7);
  });
  return { actual, expected, openExpected: expected.filter((row) => !row.realized) };
}

export function sumMinor(rows: { amountMinor: number; currency: CurrencyCode }[], currency: CurrencyCode) {
  return rows.filter((row) => row.currency === currency).reduce((sum, row) => sum + row.amountMinor, 0);
}

export function incomeReconciliation(state: AppState, range: IncomeRange) {
  const currency = state.settings.currency;
  const { actual, expected } = incomesInRange(state, range);
  const actualMinor = sumMinor(actual, currency);
  const expectedMinor = sumMinor(expected, currency);
  const allocatedMinor = sumMinor(actual.filter((row) => row.budgetLink === "allocated"), currency);
  const fulfillment = expectedMinor > 0 ? Math.round((actualMinor * 100) / expectedMinor) : null;
  return { actualMinor, expectedMinor, allocatedMinor, diffMinor: actualMinor - expectedMinor, fulfillment };
}

export function addActualIncome(state: AppState, input: Omit<ActualIncome, "id" | "createdAt" | "updatedAt">): AppState {
  const row = sanitizeActualIncome({ ...input, id: uid("inc") }, state.settings.currency);
  if (!row) return state;
  return { ...state, actualIncomes: [...(state.actualIncomes ?? []), row] };
}

export function addExpectedIncome(state: AppState, input: Omit<ExpectedIncome, "id" | "createdAt" | "updatedAt" | "realized"> & { realized?: boolean }): AppState {
  const row = sanitizeExpectedIncome({ ...input, id: uid("exp") }, state.settings.currency);
  if (!row) return state;
  return { ...state, expectedIncomes: [...(state.expectedIncomes ?? []), row] };
}

export function updateActualIncome(state: AppState, id: string, patch: Partial<ActualIncome>): AppState {
  return {
    ...state,
    actualIncomes: (state.actualIncomes ?? []).map((row) => {
      if (row.id !== id) return row;
      return sanitizeActualIncome({ ...row, ...patch, id, updatedAt: new Date().toISOString() }, state.settings.currency) ?? row;
    }),
  };
}

export function updateExpectedIncome(state: AppState, id: string, patch: Partial<ExpectedIncome>): AppState {
  return {
    ...state,
    expectedIncomes: (state.expectedIncomes ?? []).map((row) => {
      if (row.id !== id) return row;
      return sanitizeExpectedIncome({ ...row, ...patch, id, updatedAt: new Date().toISOString() }, state.settings.currency) ?? row;
    }),
  };
}

export function removeActualIncome(state: AppState, id: string): AppState {
  return { ...state, actualIncomes: (state.actualIncomes ?? []).filter((row) => row.id !== id) };
}

export function removeExpectedIncome(state: AppState, id: string): AppState {
  return { ...state, expectedIncomes: (state.expectedIncomes ?? []).filter((row) => row.id !== id) };
}

export function duplicateActualIncome(state: AppState, id: string): AppState {
  const row = (state.actualIncomes ?? []).find((item) => item.id === id);
  if (!row) return state;
  return addActualIncome(state, row);
}

export function duplicateExpectedIncome(state: AppState, id: string): AppState {
  const row = (state.expectedIncomes ?? []).find((item) => item.id === id);
  if (!row) return state;
  return addExpectedIncome(state, { ...row, realized: false });
}

/** Record the fact on the chosen credit date and keep the plan row for Plan vs Fact. Budget totals stay untouched. */
export function realizeExpectedIncome(state: AppState, id: string, dateKey: string): AppState {
  const row = (state.expectedIncomes ?? []).find((item) => item.id === id);
  if (!row || row.realized || !parseDayKey(dateKey)) return state;
  const next = addActualIncome(state, {
    amountMinor: row.amountMinor,
    currency: row.currency,
    dateKey,
    categoryId: row.categoryId,
    customCategory: row.customCategory,
    source: row.source,
    note: row.note,
    budgetLink: row.budgetLink,
  });
  return updateExpectedIncome(next, id, { realized: true });
}

export function amountsHidden(state: AppState) {
  return state.settings.consents?.dataProcessing === false || state.settings.householdView === true;
}
