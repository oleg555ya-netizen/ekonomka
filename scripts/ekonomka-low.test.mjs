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

const seed = await import("../src/lib/ekonomka/seed.ts");
const mutate = await import("../src/lib/ekonomka/mutate.ts");
const cart = await import("../src/lib/ekonomka/cart.ts");
const low = await import("../src/lib/ekonomka/running-low.ts");

function household() {
  const state = seed.blankState();
  const product = {
    id: "prd_milk",
    name: "Milk",
    normalizedName: "milk",
    categoryId: "dairy",
    unit: "l",
    measure: "volume",
    unitVolume: 1,
    tracked: true,
    cycleBias: 1,
    depletedAt: new Date().toISOString(),
    lowHiddenAt: null,
  };
  return { ...state, products: [product], receipts: [], list: [] };
}

test("adding a running-low item to the cart does not drop it from the home list", () => {
  let state = household();
  const now = Date.now();
  assert.equal(low.runningLowItems(state, now).length, 1);
  state = mutate.addToCart(state, {
    productId: "prd_milk",
    quantity: 1,
    paidMinor: 200,
    reason: "prediction",
    unit: "l",
  });
  assert.equal(cart.isInCart(state, { productId: "prd_milk", unit: "l" }, true), true);
  assert.equal(low.runningLowItems(state, now).some((item) => item.product.id === "prd_milk"), true);
  state = mutate.addToCart(state, {
    productId: "prd_milk",
    quantity: 1,
    paidMinor: 200,
    reason: "prediction",
    unit: "l",
  });
  assert.equal(state.list[0]?.quantity, 2);
  assert.equal(low.runningLowItems(state, now).length, 1);
});

test("hide, restock receipt, and plenty each clear the home running-low row", () => {
  let state = household();
  const now = Date.now();
  state = mutate.hideRunningLow(state, "prd_milk", now);
  assert.equal(low.runningLowItems(state, now).length, 0);
  state = household();
  state = mutate.markPlenty(state, "prd_milk");
  assert.equal(low.runningLowItems(state, Date.now()).length, 0);
  state = household();
  state = mutate.commitPurchase(state, {
    storeId: state.stores[0]?.id ?? "store",
    bankCardId: null,
    purchasedAt: new Date().toISOString(),
    currency: state.settings.currency,
    exchangeRateToBase: 1,
    taxAmount: 0,
    lines: [{ name: "Milk", productId: "prd_milk", quantity: 1, unit: "l", measure: "volume", unitVolume: 1, paidUnit: 2, regularUnit: 2, promo: false, categoryId: "dairy" }],
  });
  assert.equal(state.products[0]?.depletedAt, null);
  assert.equal(low.runningLowItems(state, Date.now()).length, 0);
});

test("stock and home share one running-low set and collapse duplicate item keys", () => {
  let state = household();
  state = {
    ...state,
    products: [
      ...state.products,
      { ...state.products[0], id: "prd_milk_copy", name: "Milk", normalizedName: "milk" },
      { ...state.products[0], id: "prd_soap", name: "Soap", normalizedName: "soap", depletedAt: null, categoryId: "home" },
    ],
  };
  const now = Date.now();
  const lowIds = low.runningLowItems(state, now).map((item) => item.product.id);
  const catalog = low.stockCatalog(state, now);
  assert.equal(catalog.filter((item) => item.product.normalizedName === "milk").length, 1);
  assert.deepEqual(
    catalog.filter((item) => lowIds.includes(item.product.id)).map((item) => item.product.id),
    lowIds,
  );
  assert.equal(lowIds.includes("prd_soap"), false);
  state = mutate.addToCart(state, { productId: lowIds[0], quantity: 1, paidMinor: 100, reason: "manual", unit: "l" });
  assert.deepEqual(low.runningLowItems(state, now).map((item) => item.product.id), lowIds);
});

test("removing a stock card leaves receipts and fact totals unchanged", () => {
  let state = household();
  const receipts = state.receipts.length;
  const spent = state.receipts.reduce((sum, receipt) => sum + receipt.items.length, 0);
  state = mutate.removeStockProduct(state, "prd_milk");
  assert.equal(low.stockCatalog(state, Date.now()).length, 0);
  assert.equal(low.runningLowItems(state, Date.now()).length, 0);
  assert.equal(state.receipts.length, receipts);
  assert.equal(state.receipts.reduce((sum, receipt) => sum + receipt.items.length, 0), spent);
  assert.equal(state.products[0]?.stockRemoved, true);
});
