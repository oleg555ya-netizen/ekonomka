import { isStockProduct, inPantry } from "./analytics";
import { itemKey } from "./cart";
import { forecastFor, purchasesOf } from "./predict";
import { stockFactUnit } from "./stock-unit";
import type { AppState, Forecast, Product } from "./types";

export function lastPurchaseAt(state: AppState, productId: string) {
  return purchasesOf(state, productId).at(-1)?.at ?? null;
}

/** Hidden only until a later receipt starts the next stock cycle. */
export function isLowHidden(product: Pick<Product, "lowHiddenAt">, lastAt: number | null) {
  if (!product.lowHiddenAt) return false;
  const hidden = Date.parse(product.lowHiddenAt);
  if (!Number.isFinite(hidden)) return false;
  if (lastAt != null && lastAt > hidden) return false;
  return true;
}

/** Postponed reminders stay out of «Заканчивается» until the chosen time. */
export function isLowPostponed(product: Pick<Product, "lowPostponedUntil">, now: number) {
  if (!product.lowPostponedUntil) return false;
  const until = Date.parse(product.lowPostponedUntil);
  return Number.isFinite(until) && until > now;
}

export function isLowSuppressed(product: Pick<Product, "lowHiddenAt" | "lowPostponedUntil">, lastAt: number | null, now: number) {
  return isLowHidden(product, lastAt) || isLowPostponed(product, now);
}

export function needsRestock(product: Pick<Product, "depletedAt">, forecast: Forecast | null) {
  if (product.depletedAt) return true;
  if (!forecast || forecast.coldStart || forecast.status === "insufficient" || forecast.status === "untracked") return false;
  return forecast.status === "running_low" || forecast.status === "empty";
}

/** Cart itemKey without a store. Name and unit collapse duplicate pantry cards. */
export function stockIdentityKey(state: AppState, product: Product) {
  return itemKey(state, {
    catalogId: product.catalogId,
    customName: product.name,
    unit: stockFactUnit(state, product),
  });
}

function keepStockRow(
  current: { product: Product; forecast: Forecast | null },
  next: { product: Product; forecast: Forecast | null },
) {
  const currentBuys = current.forecast?.purchaseCount ?? 0;
  const nextBuys = next.forecast?.purchaseCount ?? 0;
  if (nextBuys !== currentBuys) return nextBuys > currentBuys;
  return (next.forecast?.ratio ?? 0) > (current.forecast?.ratio ?? 0);
}

/** One card per itemKey. Home and Stock both read this list. */
export function stockCatalog(state: AppState, now: number) {
  const byKey = new Map<string, { product: Product; forecast: Forecast | null }>();
  for (const product of state.products) {
    if (product.stockRemoved || !inPantry(state, product) || !isStockProduct(state, product)) continue;
    const row = { product, forecast: forecastFor(state, product.id, now) };
    const key = stockIdentityKey(state, product);
    const prev = byKey.get(key);
    if (!prev || keepStockRow(prev, row)) byKey.set(key, row);
  }
  return [...byKey.values()].sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0));
}

/** Shared «Заканчивается» set for Home and Stock. Cart membership does not remove a row. */
export function runningLowItems(state: AppState, now: number) {
  return stockCatalog(state, now).filter(
    (item) => needsRestock(item.product, item.forecast) && !isLowSuppressed(item.product, lastPurchaseAt(state, item.product.id), now),
  );
}

/** Remaining stock at or below 20% (consumed at least 80%). */
export const STOCK_REMAINING_ALERT = 0.2;

export function stockRemainingRatio(item: { product: Pick<Product, "depletedAt">; forecast: Forecast | null }) {
  if (item.product.depletedAt) return 0;
  const forecast = item.forecast;
  if (!forecast || forecast.status === "insufficient" || forecast.status === "untracked") return null;
  if (!Number.isFinite(forecast.ratio)) return null;
  return Math.max(0, 1 - forecast.ratio);
}

/** Aggregated Home budget-task signal. Does not list individual stock cards. */
export function stockBudgetAlertCount(state: AppState, now: number) {
  return stockCatalog(state, now).filter((item) => {
    if (isLowHidden(item.product, lastPurchaseAt(state, item.product.id))) return false;
    const remaining = stockRemainingRatio(item);
    return remaining != null && remaining <= STOCK_REMAINING_ALERT;
  }).length;
}
