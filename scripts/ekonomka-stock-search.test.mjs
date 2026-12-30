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

const search = await import("../src/lib/ekonomka/stock-search.ts");

const rows = [
  {
    id: "eggs",
    status: "empty",
    fields: ["Яйца", "Eggs", "Яйця", "Закончилось", "шт.", "Молочное"],
  },
  {
    id: "cereal",
    status: "running_low",
    fields: ["Хлопья", "Cereal", "Овсяные хлопья", "Заканчивается", "уп.", "Бакалея"],
  },
  {
    id: "apples",
    status: "in_stock",
    fields: ["Яблоки", "Apples", "В наличии", "кг", "Овощи и фрукты"],
  },
  {
    id: "banana",
    status: "untracked",
    fields: ["Банан", "Banana", "Выкл.", "Не отслеживается", "шт.", "Овощи и фрукты"],
  },
];

test("stock search finds Russian names, aliases, and partial tokens across statuses", () => {
  assert.equal(search.foldStockText("  Ёлка  "), "елка");
  assert.deepEqual(search.searchStockRecords(rows, "яйц").map((row) => row.id), ["eggs"]);
  assert.deepEqual(search.searchStockRecords(rows, "eggs").map((row) => row.id), ["eggs"]);
  assert.deepEqual(search.searchStockRecords(rows, "хлоп").map((row) => row.id), ["cereal"]);
  assert.deepEqual(search.searchStockRecords(rows, "овсян хлоп").map((row) => row.id), ["cereal"]);
  assert.deepEqual(search.searchStockRecords(rows, "закончилось").map((row) => row.id), ["eggs"]);
  assert.deepEqual(search.searchStockRecords(rows, "в наличии").map((row) => row.id), ["apples"]);
  assert.deepEqual(search.searchStockRecords(rows, "уп").map((row) => row.id), ["cereal"]);
  assert.deepEqual(search.searchStockRecords(rows, "бакалея").map((row) => row.id), ["cereal"]);
  assert.deepEqual(search.searchStockRecords(rows, "овощи").map((row) => row.id), ["apples", "banana"]);
  assert.deepEqual(search.searchStockRecords(rows, "неттакого").map((row) => row.id), []);
  assert.equal(search.searchStockRecords(rows, "   ").length, 4);
});
