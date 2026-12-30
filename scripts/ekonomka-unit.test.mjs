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
