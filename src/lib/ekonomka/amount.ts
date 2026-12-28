import { round2 } from "./ids";
import type { Unit } from "./types";

export const QTY_UNITS: Unit[] = ["pcs", "l", "ml", "kg", "g", "pack", "oz", "lb"];

function roundQty(value: number) {
  if (!Number.isFinite(value) || value <= 0) return null;
  const next = Math.round(value * 1000) / 1000;
  return next > 0 ? next : null;
}

function scalePrice(price: number | null | undefined, fromQty: number, toQty: number) {
  if (price == null || !Number.isFinite(price)) return price ?? null;
  if (!(fromQty > 0) || !(toQty > 0)) return price;
  const next = price * (fromQty / toQty);
  return Number.isFinite(next) ? next : price;
}

/** Changes measure and keeps the line total. Compatible units also convert quantity. */
export function retargetMeasure(
  input: { quantity: number; unit: Unit; paidUnit?: number | null; regularUnit?: number | null },
  nextUnit: Unit,
) {
  const quantity = Number.isFinite(input.quantity) && input.quantity > 0 ? input.quantity : 1;
  if (input.unit === nextUnit) {
    return { quantity, unit: nextUnit, paidUnit: input.paidUnit ?? null, regularUnit: input.regularUnit ?? null, converted: false };
  }
  const convertedQty = combineQty(quantity, input.unit, nextUnit);
  if (convertedQty == null) {
    return { quantity, unit: nextUnit, paidUnit: input.paidUnit ?? null, regularUnit: input.regularUnit ?? null, converted: false };
  }
  return {
    quantity: convertedQty,
    unit: nextUnit,
    paidUnit: scalePrice(input.paidUnit, quantity, convertedQty),
    regularUnit: scalePrice(input.regularUnit, quantity, convertedQty),
    converted: true,
  };
}

/** Converts a quantity into another unit of the same measure. Different measures stay separate. */
export function combineQty(quantity: number, from: Unit, into: Unit) {
  const factor = from === into ? 1
    : from === "l" && into === "ml" ? 1000
    : from === "ml" && into === "l" ? 0.001
    : from === "kg" && into === "g" ? 1000
    : from === "g" && into === "kg" ? 0.001
    : from === "lb" && into === "oz" ? 16
    : from === "oz" && into === "lb" ? 1 / 16
    : null;
  if (factor == null) return null;
  return roundQty(quantity * factor);
}

const UNIT_TOKEN =
  "мл|ml|кг|kg|гр|г|g|л|l|литра|литров|литр|litres|liters|litre|liter|упаковка|упаковки|упак|уп|pack|штуки|штук|шт|pcs|pc";

function unitFromToken(token: string): Unit {
  const key = token.toLowerCase();
  if (key === "мл" || key === "ml") return "ml";
  if (key === "кг" || key === "kg") return "kg";
  if (key === "г" || key === "гр" || key === "g") return "g";
  if (key === "л" || key === "l" || key.startsWith("литр") || key.startsWith("lit")) return "l";
  if (key === "уп" || key.startsWith("упак") || key === "pack") return "pack";
  return "pcs";
}

/** Pulls a trailing or leading amount out of a name, for example "Milk 2 l". */
export function parseNamedAmount(raw: string): { name: string; quantity: number; unit: Unit } | null {
  const text = raw.trim().replace(/,/g, ".");
  if (!text) return null;
  const end = new RegExp(`^(.*?)\\s+(\\d+(?:\\.\\d+)?)\\s*(${UNIT_TOKEN})\\s*$`, "i");
  const start = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${UNIT_TOKEN})\\s+(.+)$`, "i");
  const tail = end.exec(text);
  const head = tail ? null : start.exec(text);
  const hit = tail ?? head;
  if (!hit) return null;
  const quantity = Number(tail ? hit[2] : hit[1]);
  const token = tail ? hit[3] : hit[2];
  const name = (tail ? hit[1] : hit[3])?.trim() ?? "";
  if (!name || !Number.isFinite(quantity) || quantity <= 0) return null;
  return { name, quantity: round2(quantity), unit: unitFromToken(token ?? "") };
}

export function inferUnit(name: string): Unit {
  const text = name.toLowerCase();
  if (/молок|milk|молоч|вода|water|сік|сок|juice|омыв|омив|washer|кефір|кефир|kefir|сливк|вершк|cream|олія|масло|oil|айран|ayran|ряжен|ряжа/.test(text)) return "l";
  if (/яйц|яйк|egg|упак|підгуз|подгуз|diaper|порош|стиральн|detergent/.test(text)) return "pack";
  if (/картоп|potato|м'яс|мяс|meat|сир|сыр|cheese|цукор|сахар|sugar|борошн|мук|flour|яблук|яблок|apple|банан|banana|курк|куриц|chicken/.test(text)) return "kg";
  return "pcs";
}

/** Splits a dictated phrase into separate item lines. */
export function splitSpokenItems(raw: string): string[] {
  return raw
    .split(/\s*(?:,|;|\n|\s+и\s+|\s+та\s+|\s+and\s+|\s+und\s+|\s+et\s+)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 1);
}

export function stepFor(unit: Unit) {
  if (unit === "l" || unit === "kg" || unit === "lb") return 0.5;
  if (unit === "ml" || unit === "g" || unit === "oz") return 50;
  return 1;
}

export function bumpQty(quantity: number, unit: Unit, dir: 1 | -1) {
  const current = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
  const next = round2(current + dir * stepFor(unit));
  return next > 0 ? next : current;
}
