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
