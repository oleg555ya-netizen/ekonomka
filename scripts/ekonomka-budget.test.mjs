import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
const analytics = await import("../src/lib/ekonomka/analytics.ts");
const mutate = await import("../src/lib/ekonomka/mutate.ts");
const money = await import("../src/lib/ekonomka/money.ts");
const planned = await import("../src/lib/ekonomka/planned.ts");
const upgrade = await import("../src/lib/ekonomka/upgrade.ts");
const i18n = await import("../src/lib/ekonomka/i18n.ts");
const cart = await import("../src/lib/ekonomka/cart.ts");
const backup = await import("../src/lib/ekonomka/backup.ts");

function freeMinor(state) {
  return money.toMinor(analytics.budgetSnapshot(state, Date.now()).available, state.settings.currency);
}

function spentMinor(state) {
  return money.toMinor(analytics.budgetSnapshot(state, Date.now()).spent, state.settings.currency);
}

function blank() {
  const state = seed.blankState();
  return { ...state, receipts: [], list: [], ledger: [], recurringPayments: [], recurringFacts: [], plannedSpends: [] };
}

function addBill(state, amountMinor, variable = false) {
  const today = money.dayKey(new Date());
  return mutate.addRecurringPayment(state, {
    title: variable ? "Utilities" : "Rent",
    kind: variable ? "utilities" : "rent",
    amountMinor,
    isVariableAmount: variable,
    currency: state.settings.currency,
    interval: "monthly",
    dayOfMonth: new Date().getDate(),
    anchorDate: today,
    intervalDays: 30,
    walletCardId: null,
    bankId: null,
    remindDaysBefore: 3,
    checkBeforeCharge: false,
    remainingPayments: null,
    endDate: null,
    status: "active",
  });
}

test("equal plan to fact keeps free and does not touch cart or receipts", () => {
  let state = blank();
  const before = freeMinor(state);
  state = addBill(state, 10000);
  const planned = freeMinor(state);
  assert.equal(planned, before - 10000);
  assert.equal(spentMinor(state), 0);
  const payment = state.recurringPayments[0];
  const periodKey = payment.anchorDate;
  const receipts = state.receipts.length;
  const list = state.list.length;
  state = mutate.markRecurringPaid(state, payment.id, periodKey, payment.amountMinor);
  assert.equal(freeMinor(state), planned);
  assert.equal(spentMinor(state), 10000);
  state = mutate.markRecurringPaid(state, payment.id, periodKey, payment.amountMinor);
  assert.equal(freeMinor(state), planned);
  assert.equal(spentMinor(state), 10000);
  assert.equal(state.receipts.length, receipts);
  assert.equal(state.list.length, list);
  state = mutate.unmarkRecurringPaid(state, payment.id, periodKey);
  assert.equal(freeMinor(state), planned);
  assert.equal(spentMinor(state), 0);
});

test("variable fact minus plan adjusts free", () => {
  let state = blank();
  state = addBill(state, 0, true);
  const planned = freeMinor(state);
  const payment = state.recurringPayments[0];
  state = mutate.markRecurringPaid(state, payment.id, payment.anchorDate, 8250);
  assert.equal(freeMinor(state), planned - 8250);
  assert.equal(spentMinor(state), 8250);
  state = mutate.unmarkRecurringPaid(state, payment.id, payment.anchorDate);
  assert.equal(freeMinor(state), planned);
});

test("planned spend pay and undo stay in minor units after HUF conversion", () => {
  let state = blank();
  const today = money.dayKey(new Date());
  state = mutate.addPlannedSpend(state, {
    title: "Pharmacy",
    amountMinor: 840,
    currency: state.settings.currency,
    dateKey: today,
  });
  const planned = freeMinor(state);
  const spend = state.plannedSpends[0];
  state = mutate.markPlannedSpendPaid(state, spend.id);
  assert.equal(freeMinor(state), planned);
  state = mutate.markPlannedSpendPaid(state, spend.id);
  assert.equal(freeMinor(state), planned);
  state = mutate.convertCurrency(state, "HUF", true);
  assert.equal(money.minorDigits("HUF"), 0);
  assert.equal(Number.isInteger(state.plannedSpends[0].paidAmountMinor), true);
  assert.equal(Number.isInteger(freeMinor(state)), true);
  state = mutate.unmarkPlannedSpendPaid(state, state.plannedSpends[0].id);
  assert.equal(state.plannedSpends[0].status, "planned");
});

test("home budget card renders the upcoming-bills bar and drops duplicate spent and cart rows", () => {
  const source = readFileSync(new URL("../src/components/ekonomka/home-view.tsx", import.meta.url), "utf8");
  assert.match(source, /data-budget-bills=""/);
  assert.match(source, /t\("home.freeBills"\)/);
  assert.match(source, /tone="primary"/);
  assert.equal(source.includes('t("home.freeFact")'), false);
  assert.equal(source.includes('t("home.freeCart")'), false);
  assert.equal(source.includes('t("home.freeResult")'), false);
  assert.match(source, /t\("home.freeBillsHint"\)/);
  assert.match(source, /t\("home.mandatoryHint"\)/);
  assert.equal(i18n.translate("ru", "home.freeBillsHint").includes("запланированные траты"), true);
  assert.equal(i18n.translate("ru", "home.mandatoryHint").includes("факт"), true);
  assert.equal(i18n.translate("ru", "home.freeBills"), "Предстоящие обязательные платежи");
  assert.equal(i18n.translate("ru", "home.spentHint"), "Потрачено за период");
  assert.equal(i18n.translate("ru", "home.cartHint"), "Запланировано в корзине");
});

test("home budget card replaces the unpaid-forecast dash with a green remainder value", () => {
  const source = readFileSync(new URL("../src/components/ekonomka/home-view.tsx", import.meta.url), "utf8");
  assert.equal(source.includes('t("home.forecastMark")'), false);
  assert.match(source, /data-budget-forecast=""/);
  assert.match(source, /bg-primary-soft/);
  assert.match(source, /t\("home.forecastRemain"\)/);
  assert.match(source, /formatMoney\(snap\.forecastRemain, state\.settings\.currency\)/);
  assert.equal(i18n.translate("ru", "home.forecastRemain"), "Прогнозированный остаток");
  assert.match(source, /t\("home.forecastHint"\)/);
  assert.equal(i18n.translate("ru", "home.forecastHint").includes("корзина"), true);
  assert.equal(i18n.translate("ru", "home.forecastMark").includes("—"), true);

  let state = blank();
  state = { ...state, settings: { ...state.settings, monthlyBudget: 1000, currency: "EUR" } };
  const today = money.dayKey(new Date());
  state = mutate.addPlannedSpend(state, {
    title: "СТО",
    amountMinor: 10500,
    currency: "EUR",
    dateKey: today,
    categoryId: "transport",
    autoDebit: false,
  });
  state = mutate.addToCart(state, {
    customName: "Milk",
    quantity: 1,
    paidMinor: 250,
    reason: "manual",
    unit: "l",
  });
  const snap = analytics.budgetSnapshot(state, Date.now());
  const totalMinor = money.toMinor(snap.total, "EUR");
  const spentMinorNow = money.toMinor(snap.spent, "EUR");
  const cartMinor = money.toMinor(snap.cart, "EUR");
  const remainMinor = money.toMinor(snap.forecastRemain, "EUR");
  const free = money.toMinor(snap.available, "EUR");
  assert.equal(remainMinor, totalMinor - spentMinorNow - 10500);
  assert.equal(free, remainMinor - cartMinor);
  assert.notEqual(remainMinor, free);
  assert.equal(Number.isInteger(remainMinor), true);
});

test("STO budget task binds to DE EUR and keeps minorDigits without a silent rate conversion", () => {
  let state = seed.buildSeed({ region: "EU", country: "DE", currency: "EUR", onboarded: true, budget: 1000 });
  state = { ...state, receipts: [], list: [], ledger: [], recurringPayments: [], recurringFacts: [], plannedSpends: [] };
  assert.equal(state.settings.country, "DE");
  assert.equal(state.settings.currency, "EUR");
  const today = money.dayKey(new Date());
  state = mutate.addPlannedSpend(state, {
    title: "СТО",
    amountMinor: 10500,
    currency: "USD",
    dateKey: today,
    categoryId: "transport",
    autoDebit: true,
  });
  assert.equal(state.plannedSpends[0].currency, "EUR");
  assert.equal(state.plannedSpends[0].amountMinor, 10500);
  assert.equal(money.minorDigits(state.settings.currency), 2);
  assert.equal(planned.plannedSpendWindowMinor(state, new Date(), new Date(), "EUR").plan, 10500);

  const imported = upgrade.upgradeState({
    ...state,
    plannedSpends: [{ ...state.plannedSpends[0], currency: "USD", amountMinor: 10500 }],
  });
  assert.equal(imported.settings.currency, "EUR");
  assert.equal(imported.plannedSpends[0].currency, "EUR");
  assert.equal(imported.plannedSpends[0].amountMinor, 10500);
  assert.equal(money.convertMinor(10500, "USD", "EUR") === 10500, false);

  state = mutate.updatePlannedSpend(imported, imported.plannedSpends[0].id, { amountMinor: 10500, title: "СТО" });
  assert.equal(state.plannedSpends[0].currency, "EUR");
  assert.equal(state.plannedSpends[0].amountMinor, 10500);

  const due = new Date();
  due.setDate(due.getDate() - 1);
  state = mutate.updatePlannedSpend(state, state.plannedSpends[0].id, { dateKey: money.dayKey(due), autoDebit: true });
  state = mutate.applyDueAutoDebits(state, Date.now());
  assert.equal(state.plannedSpends[0].status, "paid");
  assert.equal(state.plannedSpends[0].currency, "EUR");
  assert.equal(state.plannedSpends[0].paidAmountMinor, 10500);
  assert.equal(Number.isInteger(state.plannedSpends[0].paidAmountMinor), true);
  assert.equal(money.toMinor(analytics.budgetSnapshot(state, Date.now()).spent, "EUR") >= 10500, true);
});

test("an unpriced cart line stays out of the plan until a minor-unit price is entered", () => {
  let state = blank();
  state = { ...state, settings: { ...state.settings, monthlyBudget: 1000, currency: "EUR" } };
  state = mutate.addToCart(state, { customName: "Хлеб", quantity: 2, priceUnset: true, reason: "manual", unit: "pcs" });
  const before = analytics.budgetSnapshot(state, Date.now());
  assert.equal(analytics.plannedCartCents(state.list, "EUR"), 0);
  assert.equal(planned.unsetCartCount(state), 1);
  assert.equal(money.toMinor(before.cart, "EUR"), 0);
  assert.equal(money.toMinor(before.forecastRemain, "EUR"), money.toMinor(before.available, "EUR"));
  const line = state.list[0];
  state = mutate.updateListItem(state, line.id, { checked: true });
  const blocked = mutate.payCheckedCart(state);
  assert.equal(blocked.receipts.length, 0);
  assert.equal(blocked.list.length, 1);
  assert.equal(blocked.list[0].priceUnset, true);
  state = mutate.updateListItem(state, line.id, { paidUnit: money.fromMinor(250, "EUR"), priceUnset: false });
  const after = analytics.budgetSnapshot(state, Date.now());
  assert.equal(analytics.plannedCartCents(state.list, "EUR"), 500);
  assert.equal(money.toMinor(after.cart, "EUR"), 500);
  assert.equal(planned.unsetCartCount(state), 0);
  assert.equal(money.toMinor(after.available, "EUR"), money.toMinor(before.available, "EUR") - 500);
  assert.equal(money.toMinor(after.forecastRemain, "EUR"), money.toMinor(before.forecastRemain, "EUR"));
  assert.equal(money.toMinor(after.forecastRemain, "EUR"), money.toMinor(after.available, "EUR") + money.toMinor(after.cart, "EUR"));
  const paid = mutate.payCheckedCart(state);
  assert.equal(paid.list.length, 0);
  assert.equal(paid.receipts.length, 1);
  assert.equal(money.toMinor(paid.receipts[0].items[0].paidUnit * paid.receipts[0].items[0].quantity, "EUR"), 500);
  const cartSource = readFileSync(new URL("../src/components/ekonomka/list-view.tsx", import.meta.url), "utf8");
  const homeSource = readFileSync(new URL("../src/components/ekonomka/home-view.tsx", import.meta.url), "utf8");
  assert.match(cartSource, /parseAmountMinor/);
  assert.match(cartSource, /updateListItem\(current, id, \{ paidUnit: fromMinor/);
  assert.equal((cartSource.match(/list\.tripUnset/g) ?? []).length, 1);
  assert.equal(cartSource.includes("list.unsetCount"), false);
  assert.equal(cartSource.includes("payUnset"), false);
  assert.equal(homeSource.includes("home.hintNoPrice"), false);
  assert.match(cartSource, /packageStd/);
});

test("held and leaveOut stay on the cart line and drop out of the planned total", () => {
  let state = blank();
  state = { ...state, settings: { ...state.settings, monthlyBudget: 1000, currency: "EUR" } };
  state = mutate.addToCart(state, { customName: "Хлеб", quantity: 2, paidMinor: 250, reason: "manual", unit: "pcs" });
  const before = analytics.budgetSnapshot(state, Date.now());
  assert.equal(money.toMinor(before.cart, "EUR"), 500);
  const line = state.list[0];
  state = mutate.updateListItem(state, line.id, { held: true });
  const held = analytics.budgetSnapshot(state, Date.now());
  assert.equal(state.list[0].held, true);
  assert.equal(money.toMinor(held.cart, "EUR"), 0);
  assert.equal(money.toMinor(held.available, "EUR"), money.toMinor(before.available, "EUR") + 500);
  assert.equal(money.toMinor(held.forecastRemain, "EUR"), money.toMinor(before.forecastRemain, "EUR"));
  state = mutate.updateListItem(state, line.id, { held: false, leaveOut: true, checked: true });
  const left = analytics.budgetSnapshot(state, Date.now());
  assert.equal(state.list[0].leaveOut, true);
  assert.equal(money.toMinor(left.cart, "EUR"), 0);
  const paid = mutate.payCheckedCart(state);
  assert.equal(paid.receipts.length, 0);
  assert.equal(paid.list.length, 1);
  const cartSource = readFileSync(new URL("../src/components/ekonomka/list-view.tsx", import.meta.url), "utf8");
  assert.equal(cartSource.includes("list.myCart"), false);
  assert.match(cartSource, /list\.hold/);
  assert.match(cartSource, /list\.leavePay/);
  assert.match(cartSource, /matchPlannedItem\(state\.list/);
});

test("voice cart matching uses the same planned line as addToCart", () => {
  let state = blank();
  state = mutate.addToCart(state, { customName: "Хлеб", quantity: 1, paidMinor: 250, reason: "manual", unit: "pcs" });
  const probe = { customName: "хлеб", unit: "pcs" };
  const match = mutate.matchPlannedItem(state.list, probe, state);
  assert.equal(Boolean(match), true);
  assert.equal(cart.isInCart(state, probe, true, true), true);
  const merged = mutate.addToCart(state, { customName: "Хлеб", quantity: 1, paidMinor: 250, reason: "manual", unit: "pcs" });
  assert.equal(merged.list.length, 1);
  assert.equal(merged.list[0].quantity, 2);
});

test("ekonomka.json import keeps a valid backup and rejects a broken file", () => {
  let state = blank();
  state = mutate.addToCart(state, { customName: "Хлеб", quantity: 1, priceUnset: true, reason: "manual", unit: "pcs" });
  const raw = JSON.stringify({ ...state, deals: [] });
  const loaded = backup.parseImportedBackup(raw);
  assert.equal(loaded?.list[0]?.customName, "Хлеб");
  assert.equal(loaded?.list[0]?.priceUnset, true);
  assert.equal(backup.parseImportedBackup("{"), null);
  assert.equal(backup.parseImportedBackup(JSON.stringify({ version: 2, products: [] })), null);
  assert.equal(backup.parseImportedBackup(JSON.stringify({ hello: true })), null);
  const settingsSource = readFileSync(new URL("../src/components/ekonomka/settings-view.tsx", import.meta.url), "utf8");
  assert.match(settingsSource, /parseImportedBackup/);
  assert.match(settingsSource, /set\.importJson/);
});
