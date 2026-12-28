import { minorDigits } from "./money";
import type { CurrencyCode } from "./types";

export function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export function normalizeName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function toCents(value: number, currency?: CurrencyCode) {
  if (!Number.isFinite(value)) return 0;
  const digits = currency ? minorDigits(currency) : 2;
  return Math.round(value * 10 ** digits);
}

export function fromCents(cents: number, currency?: CurrencyCode) {
  if (!Number.isFinite(cents)) return 0;
  const digits = currency ? minorDigits(currency) : 2;
  return Math.round(cents) / 10 ** digits;
}

export function round2(value: number, currency?: CurrencyCode) {
  return fromCents(toCents(value, currency), currency);
}

export function lineCents(unit: number, quantity: number, currency?: CurrencyCode) {
  if (!Number.isFinite(unit) || !Number.isFinite(quantity)) return 0;
  const digits = currency ? minorDigits(currency) : 2;
  return Math.round(unit * quantity * 10 ** digits);
}
