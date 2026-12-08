export function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export function normalizeName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function toCents(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

export function fromCents(cents: number) {
  if (!Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

export function round2(value: number) {
  return fromCents(toCents(value));
}

export function lineCents(unit: number, quantity: number) {
  if (!Number.isFinite(unit) || !Number.isFinite(quantity)) return 0;
  return Math.round(toCents(unit) * quantity);
}
