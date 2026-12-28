import { isStockProduct, inPantry } from "./analytics";
import { forecastFor, purchasesOf } from "./predict";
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

export function needsRestock(product: Pick<Product, "depletedAt">, forecast: Forecast | null) {
  if (product.depletedAt) return true;
  if (!forecast || forecast.coldStart || forecast.status === "insufficient" || forecast.status === "untracked") return false;
  return forecast.status === "running_low" || forecast.status === "empty";
}

export function runningLowItems(state: AppState, now: number) {
  return state.products
    .filter((product) => inPantry(state, product) && isStockProduct(state, product))
    .map((product) => ({ product, forecast: forecastFor(state, product.id, now) }))
    .filter((item) => needsRestock(item.product, item.forecast) && !isLowHidden(item.product, lastPurchaseAt(state, item.product.id)))
    .sort((a, b) => (b.forecast?.ratio ?? 0) - (a.forecast?.ratio ?? 0));
}
