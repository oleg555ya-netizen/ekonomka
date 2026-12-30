import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

register(
  `data:text/javascript,${encodeURIComponent(`
    export async function resolve(specifier, context, nextResolve) {
      try {
        return await nextResolve(specifier, context);
      } catch (error) {
        if (specifier.startsWith(".") && !/\\.[cm]?[jt]sx?$/.test(specifier)) {
          return nextResolve(specifier + ".ts", context);
        }
        throw error;
      }
    }
  `)}`,
  import.meta.url,
);

const amount = await import("../src/lib/ekonomka/amount.ts");
const ids = await import("../src/lib/ekonomka/ids.ts");
const seed = await import("../src/lib/ekonomka/seed.ts");
const mutate = await import("../src/lib/ekonomka/mutate.ts");
const cart = await import("../src/lib/ekonomka/cart.ts");
const low = await import("../src/lib/ekonomka/running-low.ts");
const stockUnit = await import("../src/lib/ekonomka/stock-unit.ts");
const units = await import("../src/lib/ekonomka/units.ts");

test("compatible unit change keeps the line total in minor units", () => {
  const next = amount.retargetMeasure({ quantity: 1.1, unit: "kg", paidUnit: 1.39, regularUnit: 1.59 }, "g");
  assert.equal(next.quantity, 1100);
  assert.equal(ids.lineCents(1.39, 1.1, "USD"), 153);
  assert.equal(ids.lineCents(next.paidUnit, next.quantity, "USD"), 153);
  assert.equal(ids.lineCents(next.regularUnit, next.quantity, "USD"), ids.lineCents(1.59, 1.1, "USD"));
  const huf = amount.retargetMeasure({ quantity: 2, unit: "l", paidUnit: 400, regularUnit: null }, "ml");
  assert.equal(huf.quantity, 2000);
  assert.equal(ids.lineCents(huf.paidUnit, huf.quantity, "HUF"), ids.lineCents(400, 2, "HUF"));
});

test("changing a cart unit does not create a second line or change fact receipts", () => {
  let state = seed.blankState();
  state = mutate.addToCart(state, { customName: "Bananas", quantity: 1.1, paidMinor: 139, reason: "manual", unit: "kg" });
  const receipts = state.receipts.length;
  const line = state.list[0];
  const before = ids.lineCents(line.paidUnit, line.quantity, state.settings.currency);
  state = mutate.updateListItem(state, line.id, { unit: "g", quantity: 1100 });
  assert.equal(state.list.length, 1);
  assert.equal(state.list[0].unit, "g");
  assert.equal(state.list[0].quantity, 1100);
  assert.equal(ids.lineCents(state.list[0].paidUnit, state.list[0].quantity, state.settings.currency), before);
  assert.equal(state.receipts.length, receipts);
  state = mutate.addToCart(state, { customName: "Bananas", quantity: 1, paidMinor: 139, reason: "manual", unit: "kg" });
  assert.equal(state.list.length, 1);
  assert.equal(state.list[0].unit, "g");
  assert.equal(cart.isInCart(state, { customName: "Bananas", unit: "kg" }, true, true), true);
});

function onlyStockRow(state) {
  const rows = low.stockCatalog(state, Date.now());
  assert.equal(rows.length, 1);
  return rows[0];
}

function payCartUnit(unit, name) {
  let state = seed.blankState();
  state = mutate.addToCart(state, { customName: name, quantity: unit === "pcs" ? 2 : 1.5, paidMinor: 250, reason: "manual", unit });
  assert.equal(state.list[0].unit, unit);
  const plannedProduct = {
    id: state.list[0].productId ?? "missing",
    catalogId: state.list[0].catalogId,
    name: state.list[0].customName ?? name,
    unit: "pcs",
  };
  assert.equal(stockUnit.plannedUnitForProduct(state, plannedProduct), unit);
  state = mutate.payPlannedCart(state);
  const row = onlyStockRow(state);
  assert.equal(state.list.length, 0);
  assert.equal(row.product.unit, unit);
  assert.equal(stockUnit.stockFactUnit(state, row.product), unit);
  assert.equal(stockUnit.stockDisplayUnit(state, row.product), unit);
  assert.equal(state.receipts.at(-1).items[0].unit, unit);
  const paid = ids.lineCents(state.receipts.at(-1).items[0].paidUnit, state.receipts.at(-1).items[0].quantity, state.settings.currency);
  assert.equal(Number.isInteger(paid), true);
  return state;
}

test("cart pcs stays pcs in stock after payment", () => {
  payCartUnit("pcs", "Яйца");
});

test("cart liters stay liters in stock after payment", () => {
  payCartUnit("l", "Молоко");
});

test("cart kilograms stay kilograms in stock after payment", () => {
  payCartUnit("kg", "Дыня");
});

test("changing the cart unit updates the stock card unit and keeps one itemKey", () => {
  let state = seed.blankState();
  state = mutate.addToCart(state, { customName: "Дыня", quantity: 1, paidMinor: 200, reason: "manual", unit: "pcs" });
  state = mutate.payPlannedCart(state);
  const first = onlyStockRow(state);
  assert.equal(first.product.unit, "pcs");
  state = mutate.addToCart(state, { productId: first.product.id, customName: "Дыня", quantity: 1.2, paidMinor: 200, reason: "manual", unit: "kg" });
  assert.equal(stockUnit.stockDisplayUnit(state, first.product), "kg");
  assert.equal(state.list.length, 1);
  state = mutate.payPlannedCart(state);
  const next = onlyStockRow(state);
  assert.equal(next.product.unit, "kg");
  assert.equal(stockUnit.stockDisplayUnit(state, next.product), "kg");
  assert.equal(state.receipts.length, 2);
});

test("purchase keeps the chosen pcs unit instead of the catalog liter", () => {
  let state = seed.blankState();
  state = mutate.commitPurchase(state, {
    storeId: state.stores[0].id,
    bankCardId: null,
    purchasedAt: new Date().toISOString(),
    currency: state.settings.currency,
    exchangeRateToBase: 1,
    taxAmount: 0,
    lines: [{ name: "Молоко", categoryId: "pantry", quantity: 1, unit: "pcs", measure: "count", unitVolume: 1, paidUnit: 2, regularUnit: null, promo: false }],
  });
  const row = low.stockCatalog(state, Date.now())[0];
  assert.equal(row.product.unit, "pcs");
  assert.equal(stockUnit.stockDisplayUnit(state, row.product), "pcs");
  assert.equal(state.receipts[0].items[0].unit, "pcs");
});

test("purchase liters and kilograms land on the same stock card unit", () => {
  let state = seed.blankState();
  state = mutate.commitPurchase(state, {
    storeId: state.stores[0].id,
    bankCardId: null,
    purchasedAt: new Date().toISOString(),
    currency: state.settings.currency,
    exchangeRateToBase: 1,
    taxAmount: 0,
    lines: [
      { name: "Кефир", categoryId: "dairy", quantity: 2, unit: "l", measure: "volume", unitVolume: 1, paidUnit: 1.5, regularUnit: null, promo: false },
      { name: "Бананы", categoryId: "produce", quantity: 0.8, unit: "kg", measure: "mass", unitVolume: 1, paidUnit: 1.4, regularUnit: null, promo: false },
    ],
  });
  const kefir = low.stockCatalog(state, Date.now()).find((row) => /кефир|kefir/i.test(row.product.name));
  const bananas = low.stockCatalog(state, Date.now()).find((row) => /банан|banana/i.test(row.product.name));
  assert.equal(stockUnit.stockDisplayUnit(state, kefir.product), "l");
  assert.equal(stockUnit.stockDisplayUnit(state, bananas.product), "kg");
  assert.equal(state.receipts[0].items.find((item) => item.productId === kefir.product.id).unit, "l");
  assert.equal(state.receipts[0].items.find((item) => item.productId === bananas.product.id).unit, "kg");
});

test("registry lists every unit group and keeps US and UK volume codes distinct", () => {
  const groups = {
    mass: ["g", "kg", "oz", "lb"],
    volume: ["ml", "l", "fl_oz_us", "pt_us", "qt_us", "gal_us", "fl_oz_uk", "pt_uk", "gal_uk"],
    count: ["pcs", "pack", "pair", "set", "roll", "sheet", "ct"],
    length: ["mm", "cm", "m", "in", "ft"],
    area: ["m2", "sq_ft"],
    service: ["month", "year", "visit", "session", "hour", "kwh", "gb"],
  };
  for (const [measure, codes] of Object.entries(groups)) {
    for (const code of codes) {
      assert.equal(units.UNIT_SET.has(code), true, code);
      assert.equal(units.measureOfUnit(code), measure, code);
    }
  }
  assert.equal(new Set(units.UNIT_CODES).size, units.UNIT_CODES.length);
  assert.equal(units.UNIT_CODES.length, Object.values(groups).flat().length);
  assert.notEqual("gal_us", "gal_uk");
  assert.notEqual("fl_oz_us", "fl_oz_uk");
  assert.notEqual("pt_us", "pt_uk");
  assert.equal(units.UNIT_SET.has("gal_us") && units.UNIT_SET.has("gal_uk"), true);
  assert.notEqual(units.convertQty(1, "gal_us", "l"), units.convertQty(1, "gal_uk", "l"));
  assert.notEqual(units.convertQty(1, "fl_oz_us", "ml"), units.convertQty(1, "fl_oz_uk", "ml"));
  assert.notEqual(units.convertQty(1, "pt_us", "ml"), units.convertQty(1, "pt_uk", "ml"));
  assert.equal(units.convertQty(1, "gal_us", "gal_uk") === 1, false);
});

test("DE, US and UK suggestion order keeps every unit and a manual choice", () => {
  assert.equal(units.unitMarketOf("DE", "EU"), "EU");
  assert.equal(units.unitMarketOf("US", "US"), "US");
  assert.equal(units.unitMarketOf("GB", "EU"), "UK");
  const de = units.unitsForMarket("EU", "pcs");
  const us = units.unitsForMarket("US", "pcs");
  const uk = units.unitsForMarket("UK", "pcs");
  for (const list of [de, us, uk]) {
    assert.equal(list.length, units.UNIT_CODES.length);
    assert.equal(new Set(list).size, units.UNIT_CODES.length);
  }
  assert.ok(de.indexOf("kg") < de.indexOf("lb"));
  assert.ok(de.indexOf("l") < de.indexOf("gal_us"));
  assert.ok(us.indexOf("lb") < us.indexOf("kg"));
  assert.ok(us.indexOf("gal_us") < us.indexOf("l"));
  assert.ok(uk.indexOf("pt_uk") < uk.indexOf("gal_us"));
  assert.ok(uk.indexOf("l") < uk.indexOf("gal_us"));
  const usManual = units.unitsForMarket("US", "l");
  assert.equal(usManual.includes("l"), true);
  assert.equal(usManual.includes("gal_us"), true);
  assert.equal(usManual[0], "l");
  const deManual = units.unitsForMarket("EU", "oz");
  assert.equal(deManual.includes("oz"), true);
  assert.equal(deManual.includes("kg"), true);
  assert.equal(deManual[0], "oz");
});

test("region change keeps the chosen cart, receipt and stock unit", () => {
  let state = seed.blankState();
  state = mutate.addToCart(state, { customName: "Молоко", quantity: 1.5, paidMinor: 180, reason: "manual", unit: "l" });
  state = mutate.payPlannedCart(state);
  const before = onlyStockRow(state);
  assert.equal(before.product.unit, "l");
  assert.equal(state.receipts.at(-1).items[0].unit, "l");
  state = mutate.chooseCountry(state, "US");
  assert.equal(state.settings.country, "US");
  const afterUs = onlyStockRow(state);
  assert.equal(afterUs.product.unit, "l");
  assert.equal(stockUnit.stockDisplayUnit(state, afterUs.product), "l");
  assert.equal(state.receipts.at(-1).items[0].unit, "l");
  state = mutate.addToCart(state, { productId: afterUs.product.id, customName: "Молоко", quantity: 1, paidMinor: 180, reason: "manual", unit: "l" });
  assert.equal(state.list[0].unit, "l");
  state = mutate.chooseCountry(state, "GB");
  assert.equal(state.settings.country, "GB");
  assert.equal(state.list[0].unit, "l");
  assert.equal(onlyStockRow(state).product.unit, "l");
  assert.equal(state.receipts.at(-1).items[0].unit, "l");
});

test("cart gallons stay gallons through purchase and stock", () => {
  payCartUnit("gal_us", "Сок");
  payCartUnit("gal_uk", "Сироп");
});

test("DE household chemicals keep a short first screen and hide rare units", () => {
  assert.equal(units.unitMarketOf("DE", "EU"), "EU");
  const picker = units.unitsForPicker("EU", "household_chemicals", "pcs");
  assert.deepEqual(picker.primary, ["pcs", "pack", "kg", "g", "l", "ml", "roll", "set"]);
  for (const unit of ["year", "visit", "hour", "m2", "month", "ct", "fl_oz_us", "gal_us", "gal_uk", "fl_oz_uk"]) {
    assert.equal(picker.primary.includes(unit), false, unit);
  }
  assert.equal(picker.more.includes("year"), true);
  assert.equal(picker.more.includes("visit"), true);
  assert.equal(picker.more.includes("hour"), true);
  assert.equal(picker.more.includes("m2"), true);
  assert.equal(picker.more.includes("gal_us"), true);
  assert.equal(picker.more.includes("gal_uk"), true);
});

test("all units stay available for an old rare measure without rewriting it", () => {
  const saved = units.asUnit("gal_us");
  assert.equal(saved, "gal_us");
  const picker = units.unitsForPicker("EU", "home", saved);
  assert.equal(picker.primary.includes("gal_us"), false);
  assert.equal(picker.more.includes("gal_us"), true);
  assert.equal(picker.more[0], "gal_us");
  let state = seed.blankState();
  state = mutate.addToCart(state, { customName: "Сок", quantity: 1, paidMinor: 250, reason: "manual", unit: "gal_us", categoryId: "home" });
  assert.equal(state.list[0].unit, "gal_us");
  assert.equal(state.list[0].paidUnit, 2.5);
});

test("switching a cart measure keeps the line total in minorDigits", () => {
  let state = seed.blankState();
  state = mutate.addToCart(state, { customName: "Молоко", quantity: 1, paidMinor: 199, reason: "manual", unit: "l", categoryId: "dairy" });
  const before = ids.lineCents(state.list[0].paidUnit, state.list[0].quantity, state.settings.currency);
  assert.equal(before, 199);
  state = mutate.updateListItem(state, state.list[0].id, { unit: "ml" });
  assert.equal(state.list[0].unit, "ml");
  assert.equal(ids.lineCents(state.list[0].paidUnit, state.list[0].quantity, state.settings.currency), before);
  assert.equal(Number.isInteger(before), true);
});

test("decimal ounce and gallon steps keep quantity precision", () => {
  assert.equal(amount.stepFor("oz"), 1);
  assert.equal(amount.stepFor("gal_us"), 0.25);
  assert.equal(amount.stepFor("kg"), 0.5);
  const ounce = amount.retargetMeasure({ quantity: 16, unit: "oz", paidUnit: 4, regularUnit: null }, "lb");
  assert.equal(ounce.quantity, 1);
  const tiny = units.convertQty(1, "ml", "gal_us");
  assert.ok(tiny > 0);
  assert.equal(amount.bumpQty(1, "gal_us", 1), 1.25);
});
