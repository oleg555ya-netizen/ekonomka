export type Unit =
  | "g"
  | "kg"
  | "oz"
  | "lb"
  | "ml"
  | "l"
  | "fl_oz_us"
  | "pt_us"
  | "qt_us"
  | "gal_us"
  | "fl_oz_uk"
  | "pt_uk"
  | "gal_uk"
  | "pcs"
  | "pack"
  | "pair"
  | "set"
  | "roll"
  | "sheet"
  | "ct"
  | "mm"
  | "cm"
  | "m"
  | "m2"
  | "in"
  | "ft"
  | "sq_ft"
  | "month"
  | "year"
  | "visit"
  | "session"
  | "hour"
  | "kwh"
  | "gb";

export type Measure = "mass" | "volume" | "count" | "length" | "area" | "service";
export type UnitMarket = "EU" | "US" | "UK";

export const UNIT_CODES: Unit[] = [
  "g",
  "kg",
  "oz",
  "lb",
  "ml",
  "l",
  "fl_oz_us",
  "pt_us",
  "qt_us",
  "gal_us",
  "fl_oz_uk",
  "pt_uk",
  "gal_uk",
  "pcs",
  "pack",
  "pair",
  "set",
  "roll",
  "sheet",
  "ct",
  "mm",
  "cm",
  "m",
  "m2",
  "in",
  "ft",
  "sq_ft",
  "month",
  "year",
  "visit",
  "session",
  "hour",
  "kwh",
  "gb",
];

export const UNIT_SET = new Set<Unit>(UNIT_CODES);
export const SHOP_UNITS: Unit[] = UNIT_CODES;

const MEASURE: Record<Unit, Measure> = {
  g: "mass",
  kg: "mass",
  oz: "mass",
  lb: "mass",
  ml: "volume",
  l: "volume",
  fl_oz_us: "volume",
  pt_us: "volume",
  qt_us: "volume",
  gal_us: "volume",
  fl_oz_uk: "volume",
  pt_uk: "volume",
  gal_uk: "volume",
  pcs: "count",
  pack: "count",
  pair: "count",
  set: "count",
  roll: "count",
  sheet: "count",
  ct: "count",
  mm: "length",
  cm: "length",
  m: "length",
  in: "length",
  ft: "length",
  m2: "area",
  sq_ft: "area",
  month: "service",
  year: "service",
  visit: "service",
  session: "service",
  hour: "service",
  kwh: "service",
  gb: "service",
};

/** Quantity of the canonical base unit: g, ml, mm, m². Count and service stay unconverted. */
const TO_BASE: Partial<Record<Unit, number>> = {
  g: 1,
  kg: 1000,
  oz: 28.349523125,
  lb: 453.59237,
  ml: 1,
  l: 1000,
  fl_oz_us: 29.5735295625,
  pt_us: 473.176473,
  qt_us: 946.352946,
  gal_us: 3785.411784,
  fl_oz_uk: 28.4130625,
  pt_uk: 568.26125,
  gal_uk: 4546.09,
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
  m2: 1,
  sq_ft: 0.09290304,
};

const STEP: Record<Unit, number> = {
  g: 50,
  kg: 0.5,
  oz: 1,
  lb: 0.5,
  ml: 50,
  l: 0.5,
  fl_oz_us: 1,
  pt_us: 0.5,
  qt_us: 0.5,
  gal_us: 0.25,
  fl_oz_uk: 1,
  pt_uk: 0.5,
  gal_uk: 0.25,
  pcs: 1,
  pack: 1,
  pair: 1,
  set: 1,
  roll: 1,
  sheet: 1,
  ct: 1,
  mm: 1,
  cm: 1,
  m: 0.5,
  m2: 0.5,
  in: 1,
  ft: 0.5,
  sq_ft: 1,
  month: 1,
  year: 1,
  visit: 1,
  session: 1,
  hour: 0.5,
  kwh: 1,
  gb: 1,
};

const MARKET_ORDER: Record<UnitMarket, Unit[]> = {
  EU: [
    "pcs", "pack", "kg", "g", "l", "ml", "pair", "set", "roll", "sheet", "ct",
    "mm", "cm", "m", "m2", "month", "year", "visit", "session", "hour", "kwh", "gb",
    "oz", "lb", "fl_oz_us", "pt_us", "qt_us", "gal_us", "fl_oz_uk", "pt_uk", "gal_uk", "in", "ft", "sq_ft",
  ],
  US: [
    "pcs", "pack", "lb", "oz", "gal_us", "fl_oz_us", "qt_us", "pt_us", "kg", "g", "l", "ml",
    "pair", "set", "roll", "sheet", "ct", "in", "ft", "sq_ft", "mm", "cm", "m", "m2",
    "month", "year", "visit", "session", "hour", "kwh", "gb",
    "fl_oz_uk", "pt_uk", "gal_uk",
  ],
  UK: [
    "pcs", "pack", "kg", "g", "l", "ml", "pt_uk", "fl_oz_uk", "gal_uk", "oz", "lb",
    "pair", "set", "roll", "sheet", "ct", "mm", "cm", "m", "m2", "in", "ft", "sq_ft",
    "month", "year", "visit", "session", "hour", "kwh", "gb",
    "fl_oz_us", "pt_us", "qt_us", "gal_us",
  ],
};

export function asUnit(value?: string | null): Unit | undefined {
  if (value && UNIT_SET.has(value as Unit)) return value as Unit;
  return undefined;
}

export function measureOfUnit(unit: Unit): Measure {
  return MEASURE[unit] ?? "count";
}

export function unitMarketOf(country?: string | null, region?: string | null): UnitMarket {
  const code = (country ?? "").trim().toUpperCase();
  if (code === "US") return "US";
  if (code === "GB" || code === "UK") return "UK";
  if ((region ?? "").trim().toUpperCase() === "US" && !code) return "US";
  return "EU";
}

/** Full selector list. Region only changes order; every unit stays available. */
export const CORE_UNITS: Unit[] = ["pcs", "pack", "kg", "g", "l", "ml"];

const REGION_LAYER: Record<UnitMarket, Unit[]> = {
  EU: [],
  US: ["oz", "lb", "fl_oz_us", "pt_us", "qt_us", "gal_us"],
  UK: ["oz", "lb", "fl_oz_uk", "pt_uk", "gal_uk"],
};

const HOUSEHOLD_PACKS: Unit[] = ["roll", "set"];

function householdChemicals(categoryId?: string | null) {
  const id = (categoryId ?? "").trim().toLowerCase();
  return id === "household_chemicals" || id === "home" || id === "household" || id === "paper" || id === "housewares";
}

/** First screen: core + regional layer + category packs. Rare units stay behind «Все меры». */
export function unitsForPicker(market: UnitMarket, categoryId?: string | null, current?: Unit | string | null) {
  const primary: Unit[] = [];
  const seen = new Set<Unit>();
  const push = (unit: Unit) => {
    if (seen.has(unit)) return;
    seen.add(unit);
    primary.push(unit);
  };
  for (const unit of CORE_UNITS) push(unit);
  for (const unit of REGION_LAYER[market] ?? REGION_LAYER.EU) push(unit);
  if (householdChemicals(categoryId)) {
    for (const unit of HOUSEHOLD_PACKS) push(unit);
  }
  const more = unitsForMarket(market, current).filter((unit) => !seen.has(unit));
  return { primary, more };
}

export function unitsForMarket(market: UnitMarket, current?: Unit | string | null): Unit[] {
  const ordered = MARKET_ORDER[market] ?? MARKET_ORDER.EU;
  const seen = new Set<Unit>();
  const next: Unit[] = [];
  const selected = asUnit(current);
  if (selected) {
    next.push(selected);
    seen.add(selected);
  }
  for (const unit of ordered) {
    if (seen.has(unit)) continue;
    next.push(unit);
    seen.add(unit);
  }
  for (const unit of UNIT_CODES) {
    if (seen.has(unit)) continue;
    next.push(unit);
    seen.add(unit);
  }
  return next;
}

export function roundQty(value: number) {
  if (!Number.isFinite(value) || value <= 0) return null;
  const next = Math.round(value * 1_000_000) / 1_000_000;
  return next > 0 ? next : null;
}

export function convertQty(quantity: number, from: Unit, into: Unit) {
  if (from === into) return roundQty(quantity);
  if (measureOfUnit(from) !== measureOfUnit(into)) return null;
  const fromBase = TO_BASE[from];
  const intoBase = TO_BASE[into];
  if (fromBase == null || intoBase == null) return null;
  return roundQty((quantity * fromBase) / intoBase);
}

export function stepForUnit(unit: Unit) {
  return STEP[unit] ?? 1;
}

export function qtyToKg(quantity: number, unit: Unit) {
  const converted = convertQty(quantity, unit, "kg");
  return converted;
}

export function qtyToLiters(quantity: number, unit: Unit) {
  return convertQty(quantity, unit, "l");
}
