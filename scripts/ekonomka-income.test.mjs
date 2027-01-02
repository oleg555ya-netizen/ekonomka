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
const income = await import("../src/lib/ekonomka/income.ts");
const backup = await import("../src/lib/ekonomka/backup.ts");
const analytics = await import("../src/lib/ekonomka/analytics.ts");
const upgrade = await import("../src/lib/ekonomka/upgrade.ts");

test("a credit on the 31st stays in its own month", () => {
  assert.equal(income.monthKeyOf("2026-01-31"), "2026-01");
  assert.equal(income.monthKeyOf("2026-03-31"), "2026-03");
  const row = income.sanitizeActualIncome({ id: "a", amountMinor: 1000, currency: "EUR", dateKey: "2026-01-31", categoryId: "salary" }, "EUR");
  assert.equal(row.dateKey, "2026-01-31");
  assert.equal(income.monthKeyOf(row.dateKey), "2026-01");
});

test("expected day hints clamp to the last day of a short month", () => {
  assert.equal(income.clampDayHint("2027-02", 31), 28);
  assert.equal(income.clampDayHint("2028-02", 31), 29);
  assert.equal(income.clampDayHint("2027-04", 31), 30);
  const row = income.sanitizeExpectedIncome({ id: "e", amountMinor: 500, currency: "EUR", monthKey: "2027-02", dayHint: 31 }, "EUR");
  assert.equal(row.dayHint, 28);
  assert.equal(income.expectedDateKey(row), "2027-02-28");
});

test("expected and actual stay separate and do not change the budget snapshot", () => {
  let state = seed.blankState();
  const before = analytics.budgetSnapshot(state, Date.parse("2027-01-15T12:00:00"));
  state = income.addExpectedIncome(state, { amountMinor: 200000, currency: state.settings.currency, monthKey: "2027-01", dayHint: 31, categoryId: "salary", customCategory: null, source: "salary", note: "", budgetLink: "none", realized: false });
  state = income.addActualIncome(state, { amountMinor: 150000, currency: state.settings.currency, dateKey: "2027-01-31", categoryId: "salary", customCategory: null, source: "salary", note: "", budgetLink: "allocated" });
  assert.equal(state.expectedIncomes.length, 1);
  assert.equal(state.actualIncomes.length, 1);
  assert.equal(state.expectedIncomes[0].dayHint, 31);
  const plannedId = state.expectedIncomes[0].id;
  state = income.realizeExpectedIncome(state, plannedId, "2027-01-31");
  assert.equal(state.actualIncomes.length, 2);
  assert.equal(state.expectedIncomes.length, 1);
  assert.equal(state.expectedIncomes[0].realized, true);
  assert.equal(income.incomesInRange(state, income.rangeForSpan("month", "2027-01-15", "2027-01-01", "2027-01-31")).openExpected.length, 0);
  const after = analytics.budgetSnapshot(state, Date.parse("2027-01-15T12:00:00"));
  assert.equal(after.available, before.available);
  assert.equal(after.total, before.total);
  assert.equal(after.spent, before.spent);
});

test("json import validates income journals and merges without dropping local rows", () => {
  let local = seed.blankState();
  local = income.addActualIncome(local, { amountMinor: 1000, currency: local.settings.currency, dateKey: "2027-01-31", categoryId: "salary", customCategory: null, source: "local", note: "", budgetLink: "none" });
  const localId = local.actualIncomes[0].id;
  const foreign = income.addActualIncome(seed.blankState(), { amountMinor: 2000, currency: "EUR", dateKey: "2027-02-01", categoryId: "gift", customCategory: null, source: "phone", note: "", budgetLink: "none" });
  const loaded = backup.parseImportedBackup(JSON.stringify(foreign));
  assert.equal(loaded.actualIncomes.length, 1);
  const merged = backup.mergeImportedIncomes(loaded, local);
  assert.equal(merged.actualIncomes.some((row) => row.id === localId), true);
  assert.equal(merged.actualIncomes.length, 2);
  const again = backup.mergeImportedIncomes(merged, merged);
  assert.equal(again.actualIncomes.length, 2);
  assert.equal(backup.parseImportedBackup(JSON.stringify({ ...foreign, actualIncomes: "nope" })), null);
  const omitted = upgrade.upgradeState({ ...seed.blankState(), actualIncomes: undefined, expectedIncomes: undefined });
  assert.deepEqual(omitted.actualIncomes, []);
});
