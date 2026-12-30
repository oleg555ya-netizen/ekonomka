import { normalizeName } from "./ids";
import { purchasesOf } from "./predict";
import type { AppState, Measure, Unit } from "./types";

const UNITS = new Set<Unit>(["pcs", "pack", "kg", "g", "l", "ml", "oz", "lb"]);

export function asStockUnit(value?: string | null): Unit | undefined {
  if (value && UNITS.has(value as Unit)) return value as Unit;
  return undefined;
}

export function measureOfUnit(unit: Unit): Measure {
  if (unit === "kg" || unit === "g" || unit === "lb" || unit === "oz") return "mass";
  if (unit === "l" || unit === "ml") return "volume";
  return "count";
}

function plannedLine(state: AppState, product: { id: string; name: string; catalogId?: string }) {
  return state.list.find((item) => {
    if (item.separate) return false;
    if (item.productId && item.productId === product.id) return true;
    if (product.catalogId && item.catalogId && item.catalogId === product.catalogId) return true;
    const plannedName = item.customName ? normalizeName(item.customName) : "";
    const stockName = product.name ? normalizeName(product.name) : "";
    return Boolean(plannedName && stockName && plannedName === stockName);
  });
}

type StockUnitRef = {
  id: string;
  name: string;
  unit: string;
  catalogId?: string;
};

/** Last purchased unit for this product. Receipt unit wins over the stored product unit. */
export function stockFactUnit(state: AppState, product: Pick<StockUnitRef, "id" | "unit">): Unit {
  const last = purchasesOf(state, product.id).at(-1);
  return asStockUnit(last?.unit) ?? asStockUnit(product.unit) ?? "pcs";
}

/** Unit chosen on the planned cart line for this product, if the line is still open. */
export function plannedUnitForProduct(state: AppState, product: Pick<StockUnitRef, "id" | "catalogId" | "name">): Unit | undefined {
  return asStockUnit(plannedLine(state, product)?.unit);
}

/**
 * Unit shown on a stock card.
 * An open cart line keeps the unit the user picked in the plan.
 * After purchase, the receipt unit is the fact.
 */
export function stockDisplayUnit(state: AppState, product: StockUnitRef): Unit {
  return plannedUnitForProduct(state, product) ?? stockFactUnit(state, product);
}
