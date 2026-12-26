import { activeLocale, getLanguage, translate } from "./i18n";
import type { CurrencyCode, DistanceUnit, LatLng, Receipt, RegionCode } from "./types";

const PER_USD: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  UAH: 41.5,
  CAD: 1.39,
  PLN: 3.95,
  GBP: 0.78,
  CZK: 23.2,
  SEK: 10.5,
  DKK: 6.9,
  NOK: 10.8,
  HUF: 370,
  RON: 4.6,
  BGN: 1.8,
  CHF: 0.88,
  RSD: 108,
  ISK: 137,
  BAM: 1.8,
  ALL: 93,
  MKD: 56,
  MDL: 17.5,
};

const MINOR_DIGITS: Partial<Record<CurrencyCode, number>> = {
  HUF: 0,
  ISK: 0,
};

export function minorDigits(currency: CurrencyCode) {
  return MINOR_DIGITS[currency] ?? 2;
}

export function toMinor(amount: number, currency: CurrencyCode) {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 10 ** minorDigits(currency));
}

export function fromMinor(minor: number, currency: CurrencyCode) {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 10 ** minorDigits(currency);
}

/** Convert an integer minor amount into another currency, still as whole minor units. */
export function convertMinor(minor: number, from: CurrencyCode, to: CurrencyCode) {
  if (!Number.isFinite(minor)) return 0;
  if (from === to) return Math.round(minor);
  return toMinor(toBase(fromMinor(minor, from), from, to), to);
}

/** Fixed euro adoption rate: 1 EUR = 1.95583 BGN. Result is whole euro cents. */
export function levToEuro(amount: number) {
  if (!Number.isFinite(amount)) return 0;
  const levCents = Math.round(amount * 100);
  const euroCents = Math.round((levCents * 100000) / 195583);
  return euroCents / 100;
}

export function toUsd(amount: number, currency: CurrencyCode) {
  const rate = PER_USD[currency];
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || rate === 0) return 0;
  return amount / rate;
}

export function fromUsd(amount: number, currency: CurrencyCode) {
  const rate = PER_USD[currency];
  if (!Number.isFinite(amount) || !Number.isFinite(rate)) return 0;
  return amount * rate;
}

export function toBase(amount: number, currency: CurrencyCode, base: CurrencyCode) {
  if (currency === base) return amount;
  return fromUsd(toUsd(amount, currency), base);
}

export function rateBetween(from: CurrencyCode, to: CurrencyCode) {
  if (from === to) return 1;
  return toBase(1, from, to);
}

export function receiptAmountToBase(amount: number, receipt: Pick<Receipt, "currency" | "baseCurrency" | "exchangeRateToBase">, base: CurrencyCode) {
  if (receipt.baseCurrency === base) return amount * receipt.exchangeRateToBase;
  return toBase(amount, receipt.currency, base);
}

export function formatMoney(value: number, currency: CurrencyCode) {
  const amount = Number.isFinite(value) ? value : 0;
  const digits = minorDigits(currency);
  return new Intl.NumberFormat(activeLocale(), {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}

export function formatDate(value: Date | string | number, _region?: RegionCode) {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat(activeLocale(), {
    day: "numeric",
    month: "short",
  }).format(date);
}

export function formatFullDate(value: Date | string | number, _region?: RegionCode) {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat(activeLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatDecimal(value: number, digits: number) {
  return value.toLocaleString(activeLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatDistance(km: number, imperial: boolean, unit: DistanceUnit = "auto") {
  const label = (key: string) => translate(getLanguage(), key);
  const resolved = unit === "auto" ? (imperial ? "mi" : "km") : unit;
  if (resolved === "yd") return `${Math.round(km * 1093.6133).toLocaleString(activeLocale())} ${label("unit.yd")}`;
  if (resolved === "m") return `${Math.round(km * 1000).toLocaleString(activeLocale())} ${label("unit.m")}`;
  if (resolved === "mi") {
    const miles = km * 0.621371;
    if (unit === "auto" && miles < 0.2) return `${Math.round(miles * 1760)} ${label("unit.yd")}`;
    return `${formatDecimal(miles, 1)} ${label("unit.mi")}`;
  }
  if (unit === "auto" && km < 1) return `${Math.round(km * 1000)} ${label("unit.m")}`;
  return `${formatDecimal(km, 1)} ${label("unit.km")}`;
}

export function prefersMetricDistance(settings: {
  unitSystem: "METRIC" | "IMPERIAL";
  distanceUnit: DistanceUnit;
  currency: string;
  region: string;
}) {
  if (settings.distanceUnit === "mi" || settings.distanceUnit === "yd") return false;
  if (settings.distanceUnit === "km" || settings.distanceUnit === "m") return true;
  return settings.unitSystem !== "IMPERIAL";
}

export function formatNearbyDistance(km: number, metric: boolean) {
  const label = translate(getLanguage(), metric ? "unit.km" : "unit.mi");
  const value = metric ? km : km * 0.621371;
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  const text = value < 10 ? formatDecimal(rounded, 1) : String(rounded);
  return `${text} ${label}`;
}

export function formatRadius(meters: number, unit: DistanceUnit, imperial: boolean) {
  const label = (key: string) => translate(getLanguage(), key);
  const safe = Number.isFinite(meters) && meters > 0 ? meters : 10_000;
  const resolved = unit === "auto" ? (imperial ? "mi" : "km") : unit;
  if (resolved === "yd") return `${Math.round(safe * 1.0936133).toLocaleString(activeLocale())} ${label("unit.yd")}`;
  if (resolved === "mi") return `${formatDecimal(safe / 1609.344, 2)} ${label("unit.mi")}`;
  if (resolved === "m") return `${Math.round(safe).toLocaleString(activeLocale())} ${label("unit.m")}`;
  const km = safe / 1000;
  const text = Number.isInteger(km) ? km.toLocaleString(activeLocale()) : formatDecimal(km, 1);
  return `${text} ${label("unit.km")}`;
}

export function daysInMonth(year: number, monthIndex: number) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export type BudgetSpan = 1 | 3 | 6 | 12 | "custom";

export function dayKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDayKey(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
  if (date.getFullYear() !== year || date.getMonth() !== (month ?? 1) - 1 || date.getDate() !== day) return null;
  return date;
}

export function addMonthsOnStartDay(start: Date, months: number, startDay: number) {
  const target = new Date(start.getFullYear(), start.getMonth() + months, 1);
  const day = Math.min(Math.max(1, Math.round(startDay) || 1), daysInMonth(target.getFullYear(), target.getMonth()));
  return new Date(target.getFullYear(), target.getMonth(), day);
}

export function parseDecimal(raw: string) {
  const trimmed = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (!trimmed) return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100) / 100;
}

function onBudgetStartDay(date: Date, startDay: number) {
  return date.getDate() === Math.min(startDay, daysInMonth(date.getFullYear(), date.getMonth()));
}

export function periodContaining(now: Date, startDay: number) {
  const day = Math.min(31, Math.max(1, Math.round(startDay) || 1));
  const today = startOfDay(now);
  const year = today.getFullYear();
  const month = today.getMonth();
  const thisStart = new Date(year, month, Math.min(day, daysInMonth(year, month)));
  let start = thisStart;
  if (today.getTime() < thisStart.getTime()) {
    const prevMonth = month === 0 ? 11 : month - 1;
    const prevYear = month === 0 ? year - 1 : year;
    start = new Date(prevYear, prevMonth, Math.min(day, daysInMonth(prevYear, prevMonth)));
  }
  const nextMonthIndex = start.getMonth() + 1;
  const nextYear = start.getFullYear() + (nextMonthIndex > 11 ? 1 : 0);
  const nextMonth = nextMonthIndex % 12;
  const nextStart = new Date(nextYear, nextMonth, Math.min(day, daysInMonth(nextYear, nextMonth)));
  const end = new Date(nextStart);
  end.setDate(end.getDate() - 1);
  return { start, end: startOfDay(end) };
}

export function resolveBudgetWindow(input: {
  now: Date;
  startDay: number;
  span: BudgetSpan;
  anchor: string | null;
  rangeEnd: string | null;
}) {
  const startDay = input.startDay || 1;
  const span = input.span === 3 || input.span === 6 || input.span === 12 || input.span === "custom" ? input.span : 1;
  const monthAt = (date: Date) => {
    const month = periodContaining(date, startDay);
    return Math.max(1, daysInclusive(month.start, month.end));
  };
  if (span === "custom") {
    const start = parseDayKey(input.anchor) ?? periodContaining(input.now, startDay).start;
    const end = parseDayKey(input.rangeEnd);
    if (end && end >= start) {
      const days = daysInclusive(start, end);
      return { start, end, factor: days / monthAt(start) };
    }
    const month = periodContaining(input.now, startDay);
    return { ...month, factor: 1 };
  }
  const anchored = parseDayKey(input.anchor);
  let start = anchored && onBudgetStartDay(anchored, startDay) ? anchored : periodContaining(input.now, startDay).start;
  const endFor = (from: Date) => {
    const next = addMonthsOnStartDay(from, span, startDay);
    const end = new Date(next);
    end.setDate(end.getDate() - 1);
    return startOfDay(end);
  };
  let end = endFor(start);
  let guard = 0;
  const today = startOfDay(input.now).getTime();
  while (today > end.getTime() && guard < 36) {
    start = addMonthsOnStartDay(start, span, startDay);
    end = endFor(start);
    guard += 1;
  }
  while (today < start.getTime() && guard < 48) {
    start = addMonthsOnStartDay(start, -span, startDay);
    end = endFor(start);
    guard += 1;
  }
  return { start, end, factor: span };
}

export function daysInclusive(from: Date, to: Date) {
  const ms = startOfDay(to).getTime() - startOfDay(from).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

export function inPeriod(iso: string, start: Date, end: Date) {
  const time = new Date(iso).getTime();
  const endExclusive = new Date(end);
  endExclusive.setDate(endExclusive.getDate() + 1);
  return time >= start.getTime() && time < endExclusive.getTime();
}

export function haversineKm(a: LatLng, b: LatLng) {
  const earth = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earth * Math.asin(Math.min(1, Math.sqrt(h)));
}
