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

const ids = await import("../src/lib/ekonomka/ids.ts");
const money = await import("../src/lib/ekonomka/money.ts");
const i18n = await import("../src/lib/ekonomka/i18n.ts");

test("minorDigits is 0 for HUF and ISK and 2 otherwise", () => {
  assert.equal(money.minorDigits("HUF"), 0);
  assert.equal(money.minorDigits("ISK"), 0);
  assert.equal(money.minorDigits("EUR"), 2);
  assert.equal(money.toMinor(199, "HUF"), 199);
  assert.equal(money.fromMinor(199, "HUF"), 199);
  assert.equal(ids.toCents(12.34, "EUR"), 1234);
  assert.equal(ids.fromCents(1234, "EUR"), 12.34);
  assert.equal(ids.toCents(199.4, "HUF"), 199);
  assert.equal(ids.toCents(Number.NaN, "USD"), 0);
});

test("convertMinor stays in whole minor units", () => {
  assert.equal(money.convertMinor(1234, "EUR", "EUR"), 1234);
  const huf = money.convertMinor(100, "EUR", "HUF");
  assert.equal(huf, Math.round(huf));
  assert.ok(huf > 0);
});

test("km and miles formatting uses the chosen unit", () => {
  i18n.setActiveLanguage("en");
  assert.match(money.formatDistance(1.609344, false, "km"), /1\.6/);
  assert.match(money.formatDistance(1.609344, true, "mi"), /1\.0/);
  assert.match(money.formatDistance(1, false, "m"), /1000|1,000/);
});

test("Russian money and distance use a comma decimal", () => {
  i18n.setActiveLanguage("ru");
  assert.match(money.formatMoney(12.5, "EUR"), /12,50/);
  assert.match(money.formatDistance(1.5, false, "km"), /1,5/);
});

test("parseAmountMinor keeps whole minor units", () => {
  assert.equal(money.parseAmountMinor("12,50", "EUR"), 1250);
  assert.equal(money.parseAmountMinor("12.5", "USD"), 1250);
  assert.equal(money.parseAmountMinor("1990", "HUF"), 1990);
  assert.equal(money.parseAmountMinor("1990,5", "HUF"), null);
  assert.equal(money.parseAmountMinor("abc", "EUR"), null);
});
