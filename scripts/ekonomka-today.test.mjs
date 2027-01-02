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
const recurring = await import("../src/lib/ekonomka/recurring.ts");
const spendCategory = await import("../src/lib/ekonomka/spend-category.ts");
const low = await import("../src/lib/ekonomka/running-low.ts");
const i18n = await import("../src/lib/ekonomka/i18n.ts");

function blank() {
  const state = seed.blankState();
  return { ...state, receipts: [], list: [], ledger: [], recurringPayments: [], recurringFacts: [], plannedSpends: [] };
}

function freeMinor(state) {
  return money.toMinor(analytics.budgetSnapshot(state, Date.now()).available, state.settings.currency);
}

function spentMinor(state) {
  return money.toMinor(analytics.budgetSnapshot(state, Date.now()).spent, state.settings.currency);
}

test("budget tasks keep an amountless event off free and show the unset mark", () => {
  let state = blank();
  const before = freeMinor(state);
  const today = money.dayKey(new Date());
  state = mutate.addPlannedSpend(state, {
    title: "ТО",
    amountMinor: null,
    currency: state.settings.currency,
    dateKey: today,
    categoryId: "transport",
    autoDebit: false,
  });
  assert.equal(i18n.translate("ru", "home.hintsTitle"), "Задачи бюджета");
  assert.equal(i18n.translate("ru", "home.autoDebit"), "Автоплатежи");
  assert.equal(i18n.translate("ru", "home.amountUnset"), "сумма не указана");
  assert.equal(state.plannedSpends.length, 1);
  assert.equal(state.plannedSpends[0].amountMinor, null);
  assert.equal(planned.plannedAmountMinor(state.plannedSpends[0]), null);
  assert.equal(freeMinor(state), before);
  assert.equal(spentMinor(state), 0);
  const window = planned.plannedSpendWindowMinor(state, new Date(), new Date(), state.settings.currency);
  assert.equal(window.plan, 0);
  assert.equal(window.fact, 0);
  state = mutate.completePlannedSpendWithoutDebit(state, state.plannedSpends[0].id);
  state = mutate.completePlannedSpendWithoutDebit(state, state.plannedSpends[0].id);
  assert.equal(state.plannedSpends[0].status, "paid");
  assert.equal(state.plannedSpends[0].paidAmountMinor, null);
  assert.equal(freeMinor(state), before);
  assert.equal(spentMinor(state), 0);
});

test("closing a plan with a cheaper receipt uses the receipt amount once", () => {
  let state = blank();
  const today = money.dayKey(new Date());
  const before = freeMinor(state);
  state = mutate.addPlannedSpend(state, {
    title: "Аптека",
    amountMinor: 2500,
    currency: state.settings.currency,
    dateKey: today,
    categoryId: "health",
    autoDebit: false,
  });
  assert.equal(freeMinor(state), before - 2500);
  state = mutate.commitPurchase(state, {
    storeId: state.stores[0].id,
    bankCardId: null,
    purchasedAt: new Date().toISOString(),
    currency: state.settings.currency,
    exchangeRateToBase: 1,
    taxAmount: 0,
    lines: [{ name: "Аптека", categoryId: "health", quantity: 1, unit: "pcs", measure: "count", unitVolume: 1, paidUnit: 22, regularUnit: null, promo: false }],
  });
  const receipt = state.receipts.at(-1);
  const spend = state.plannedSpends[0];
  const matched = planned.matchPlannedSpendForReceipt(state, receipt);
  assert.equal(matched?.id, spend.id);
  state = mutate.closePlannedSpendWithReceipt(state, spend.id, receipt.id);
  state = mutate.closePlannedSpendWithReceipt(state, spend.id, receipt.id);
  assert.equal(state.plannedSpends[0].status, "paid");
  assert.equal(state.plannedSpends[0].receiptId, receipt.id);
  assert.equal(state.plannedSpends[0].paidAmountMinor, 2200);
  assert.equal(spentMinor(state), 2200);
  assert.equal(freeMinor(state), before - 2200);
  assert.equal(state.receipts.length, 1);
});

test("undoing an auto-debit returns the amount from fact to plan without duplicates", () => {
  let state = blank();
  const today = money.dayKey(new Date());
  const before = freeMinor(state);
  state = mutate.addPlannedSpend(state, {
    title: "Аренда",
    amountMinor: 10000,
    currency: state.settings.currency,
    dateKey: today,
    categoryId: "utilities",
    autoDebit: true,
  });
  const plannedFree = freeMinor(state);
  assert.equal(plannedFree, before - 10000);
  state = mutate.applyDueAutoDebits(state, Date.now());
  state = mutate.applyDueAutoDebits(state, Date.now());
  assert.equal(state.plannedSpends.length, 1);
  assert.equal(state.plannedSpends[0].status, "paid");
  assert.equal(state.plannedSpends[0].autoDebited, true);
  assert.equal(spentMinor(state), 10000);
  assert.equal(freeMinor(state), plannedFree);
  const id = state.plannedSpends[0].id;
  state = mutate.unmarkPlannedSpendPaid(state, id);
  state = mutate.unmarkPlannedSpendPaid(state, id);
  assert.equal(state.plannedSpends.length, 1);
  assert.equal(state.plannedSpends[0].status, "planned");
  assert.equal(state.plannedSpends[0].needsCheck, true);
  assert.equal(spentMinor(state), 0);
  assert.equal(freeMinor(state), plannedFree);
});

test("the today radar keeps the cart price blocker first", () => {
  let state = blank();
  state = mutate.addToCart(state, { customName: "Хлеб", quantity: 1, priceUnset: true, reason: "manual", unit: "pcs" });
  state = mutate.addPlannedSpend(state, {
    title: "Аптека",
    amountMinor: null,
    currency: state.settings.currency,
    dateKey: money.dayKey(new Date()),
    categoryId: "health",
    autoDebit: false,
  });
  const radar = planned.todayRadar(state, Date.now());
  assert.equal(radar.cartBlocker, 1);
  assert.equal(radar.clear, false);
  assert.equal(radar.rows.some((row) => row.kind === "spend" && row.title === "Аптека"), true);
});

function stockState(daysAgo) {
  const state = blank();
  const now = Date.now();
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
    depletedAt: null,
    lowHiddenAt: null,
  };
  return {
    ...state,
    products: [product],
    receipts: [
      {
        id: "rc_milk",
        storeId: state.stores[0].id,
        bankCardId: null,
        purchasedAt: new Date(now - daysAgo * 86_400_000).toISOString(),
        currency: state.settings.currency,
        baseCurrency: state.settings.currency,
        exchangeRateToBase: 1,
        taxAmount: 0,
        items: [{ id: "it_milk", productId: "prd_milk", quantity: 1, unit: "l", unitVolume: 1, paidUnit: 1.2, regularUnit: null, saved: 0, promo: false }],
      },
    ],
  };
}

test("budget tasks raise a stock signal only when remaining stock is at most 20%", () => {
  const now = Date.now();
  const lowStock = stockState(5);
  const plenty = stockState(1);
  const lowRow = low.stockCatalog(lowStock, now)[0];
  const plentyRow = low.stockCatalog(plenty, now)[0];
  assert.equal(low.stockRemainingRatio(lowRow) <= 0.2, true);
  assert.equal(low.stockRemainingRatio(plentyRow) > 0.2, true);
  assert.equal(low.stockBudgetAlertCount(lowStock, now), 1);
  assert.equal(low.stockBudgetAlertCount(plenty, now), 0);
  const radar = planned.todayRadar(lowStock, now, 3, low.stockBudgetAlertCount(lowStock, now));
  assert.equal(radar.stockAlert, 1);
  assert.equal(radar.clear, false);
  const cart = mutate.addToCart(lowStock, { customName: "Хлеб", quantity: 1, priceUnset: true, reason: "manual", unit: "pcs" });
  const withCart = planned.todayRadar(cart, now, 3, low.stockBudgetAlertCount(cart, now));
  assert.equal(withCart.cartBlocker, 1);
  assert.equal(withCart.stockAlert, 1);
});

test("auto-pay repeat clamps month ends and advances the next instance", () => {
  assert.equal(i18n.translate("ru", "home.autoDebit"), "Автоплатежи");
  assert.equal(planned.nextRepeatDate("2026-12-31", "2026-12-31", "quarterly"), "2027-03-31");
  assert.equal(planned.nextRepeatDate("2026-12-31", "2027-03-31", "quarterly"), "2027-06-30");
  assert.equal(planned.nextRepeatDate("2026-12-31", "2027-06-30", "quarterly"), "2027-09-30");
  assert.equal(planned.nextRepeatDate("2026-12-31", "2027-09-30", "quarterly"), "2027-12-31");
  assert.equal(planned.nextRepeatDate("2026-01-31", "2026-01-31", "monthly"), "2026-02-28");
  assert.equal(planned.nextRepeatDate("2024-01-31", "2024-01-31", "monthly"), "2024-02-29");
  assert.equal(planned.nextRepeatDate("2026-12-31", "2026-12-31", "none"), null);

  let state = blank();
  state = mutate.addPlannedSpend(state, {
    title: "Страховка",
    amountMinor: 4000,
    currency: state.settings.currency,
    dateKey: "2026-12-31",
    categoryId: "utilities",
    autoPay: true,
    autoDebit: true,
    repeatInterval: "quarterly",
    nextDueDate: "2026-12-31",
  });
  const series = state.plannedSpends[0];
  assert.equal(series.autoPay, true);
  assert.equal(series.repeatInterval, "quarterly");
  assert.equal(series.status, "planned");
  const future = planned.plannedSpendNotice(series, "2026-12-29");
  assert.equal(future.overdue, false);
  assert.equal(future.soonDays, 2);
  const past = planned.plannedSpendNotice(series, "2027-01-02");
  assert.equal(past.overdue, true);
  assert.equal(series.status, "planned");

  state = mutate.markPlannedSpendPaid(state, series.id);
  assert.equal(state.plannedSpends[0].status, "planned");
  assert.equal(state.plannedSpends[0].nextDueDate, "2027-03-31");
  assert.equal(state.plannedSpends[0].instances[0].dateKey, "2026-12-31");
  assert.equal(state.plannedSpends[0].instances[0].status, "paid");
  const afterPay = planned.plannedSpendNotice(state.plannedSpends[0], "2027-01-02");
  assert.equal(afterPay.overdue, false);

  state = mutate.skipPlannedSpendInstance(state, series.id);
  assert.equal(state.plannedSpends[0].nextDueDate, "2027-06-30");
  assert.equal(state.plannedSpends[0].instances[1].status, "skipped");
  assert.equal(state.plannedSpends[0].status, "planned");
});

test("spend titles pick a category on word boundaries and a saved rule wins", () => {
  assert.equal(spendCategory.suggestSpendCategory("мыло", {}), "household");
  assert.equal(spendCategory.suggestSpendCategory("Стиральный порошок", {}), "household");
  assert.equal(spendCategory.suggestSpendCategory("СТО", {}), "transport");
  assert.equal(spendCategory.suggestSpendCategory("замена масла", {}), "transport");
  assert.equal(spendCategory.suggestSpendCategory("мыльный пузырь", {}), null);
  assert.equal(spendCategory.suggestSpendCategory("мыло", { "мыло": "beauty" }), "beauty");
  const home = awaitSource();
  assert.equal(home.includes('t("home.openCart")'), false);
  const sheet = readFileSync(new URL("../src/components/ekonomka/spend-plan-sheet.tsx", import.meta.url), "utf8");
  assert.match(sheet, /suggestSpendCategory/);
  assert.match(sheet, /rememberSpendCategory/);
  assert.match(sheet, /aria-expanded=\{categoryOpen\}/);
  assert.match(sheet, /categoryOpen \?/);
});

function awaitSource() {
  return readFileSync(new URL("../src/components/ekonomka/home-view.tsx", import.meta.url), "utf8");
}

test("home forecast, stock hints and series postpone stay distinct", () => {
  const home = awaitSource();
  assert.equal(i18n.translate("ru", "home.forecastRemain"), "Прогнозированный остаток");
  assert.match(home, /t\("home.forecastHint"\)/);
  assert.match(home, /t\("home.stockAlertHint"\)/);
  assert.match(home, /t\("home.runningLowHint"\)/);
  assert.match(home, /showSeries/);
  assert.equal(i18n.translate("ru", "home.stockAlertHint").includes("Порог остатка"), true);
  assert.equal(i18n.translate("ru", "home.runningLowHint").includes("сроку и расходу"), true);

  let state = blank();
  state = mutate.addPlannedSpend(state, {
    title: "Аренда",
    amountMinor: 50000,
    currency: state.settings.currency,
    dateKey: "2026-12-15",
    categoryId: "utilities",
    autoDebit: false,
    repeatInterval: "monthly",
    nextDueDate: "2026-12-15",
  });
  const series = state.plannedSpends[0];
  assert.equal(planned.plannedSpendNotice(series, "2027-01-02").overdue, true);
  state = mutate.postponePlannedSpend(state, series.id, "2027-01-05");
  assert.equal(state.plannedSpends[0].dateKey, "2026-12-15");
  assert.equal(state.plannedSpends[0].nextDueDate, "2027-01-05");
  assert.equal(state.plannedSpends[0].status, "planned");
  const moved = planned.plannedSpendNotice(state.plannedSpends[0], "2027-01-02");
  assert.equal(moved.dueKey, "2027-01-05");
  assert.equal(moved.overdue, false);

  state = blank();
  state = mutate.addRecurringPayment(state, {
    title: "Аренда",
    kind: "rent",
    amountMinor: 50000,
    isVariableAmount: false,
    currency: state.settings.currency,
    interval: "monthly",
    dayOfMonth: 15,
    anchorDate: "2026-12-15",
    intervalDays: 30,
    walletCardId: null,
    bankId: null,
    remindDaysBefore: 3,
    checkBeforeCharge: false,
    remainingPayments: null,
    endDate: null,
    status: "active",
  });
  const payment = state.recurringPayments[0];
  const before = planned.todayRadar(state, Date.parse("2027-01-02T12:00:00"), 9, 0);
  const rentBefore = before.rows.find((row) => row.kind === "bill" && row.title === "Аренда");
  assert.equal(Boolean(rentBefore?.overdue), true);
  state = mutate.postponeRecurringTo(state, payment.id, "2026-12-15", "2027-01-05");
  const after = planned.todayRadar(state, Date.parse("2027-01-02T12:00:00"), 9, 0);
  const rentAfter = after.rows.find((row) => row.kind === "bill" && row.title === "Аренда" && row.dueKey === "2027-01-05");
  assert.equal(Boolean(rentAfter), true);
  assert.equal(rentAfter.overdue, false);
  assert.equal(after.rows.some((row) => row.kind === "bill" && row.title === "Аренда" && row.overdue), false);
  const occurrence = recurring.upcomingOccurrences(state, new Date("2027-01-02T12:00:00"), 7).find((row) => row.payment.id === payment.id);
  assert.equal(occurrence?.dueKey, "2027-01-05");
  assert.equal(occurrence?.periodKey, "2026-12-15");
});
