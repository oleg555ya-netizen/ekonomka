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

const art = await import("../src/lib/ekonomka/product-art.ts");
const catalogIds = [...readFileSync(new URL("../src/lib/ekonomka/quick-catalog.ts", import.meta.url), "utf8").matchAll(/^([a-z0-9]+)\|/gm)].map((match) => match[1]);

test("stock cards pick product pictures and a category fallback", () => {
  assert.equal(art.productArtKey({ id: "eggs", name: "Eggs", categoryId: "dairy" }, "Яйца"), "eggs");
  assert.equal(art.productArtKey({ id: "cereal", name: "Oat cereal", categoryId: "pantry" }, "Хлопья"), "cereal");
  assert.equal(art.productArtKey({ id: "apples", name: "Apples", categoryId: "produce" }, "Яблоки"), "apples");
  assert.equal(art.productArtKey({ id: "bananas", name: "Bananas", categoryId: "produce" }, "Банан"), "banana");
  assert.equal(art.productArtKey({ id: "prd_melon", name: "Дыня", categoryId: "drinks" }, "Дыня"), "melon");
  assert.equal(art.productArtKey({ id: "prd_soap", name: "Средство для посуды", catalogId: "dishsoap", categoryId: "home" }, "Средство для посуды"), "dishsoap");
  assert.equal(art.productArtKey({ id: "coffee", name: "Coffee", catalogId: "coffee", categoryId: "drinks" }, "Кофе"), "coffee");
  assert.equal(art.productArtKey({ id: "olive", name: "Olive oil", categoryId: "pantry" }, "Оливковое масло"), "olive");
  for (const key of art.PRODUCT_ART_KEYS) {
    assert.equal(readFileSync(new URL(`../public/stock-art/${key}.jpg`, import.meta.url)).length > 1000, true, key);
  }
  assert.equal(art.productArtKey({ id: "prd_custom", name: "Домашний соус", categoryId: "pantry" }, "Домашний соус"), "pantry");
  assert.equal(art.productArtKey({ id: "prd_custom", name: "Своя вещь", categoryId: "care" }, "Своя вещь"), "care");
  assert.equal(art.productArtKey({ id: "prd_custom", name: "Свой напиток", categoryId: "drinks" }, "Свой напиток"), "drinks");
  assert.equal(art.productArtKey({ id: "prd_custom", name: "Своя химия", categoryId: "home" }, "Своя химия"), "home");
  assert.ok(catalogIds.length > 100);
  for (const id of catalogIds) {
    const key = art.productArtKey({ id, name: id, catalogId: id, categoryId: "groceries" }, id);
    assert.equal(art.PRODUCT_ART_KEYS.includes(key), true, id);
    assert.notEqual(key, "groceries", id);
  }
  assert.equal(art.productArtKey({ id: "x", name: "x", catalogId: "dishsoap", categoryId: "home" }, "x"), "dishsoap");
  assert.equal(art.productArtKey({ id: "x", name: "x", catalogId: "cereal", categoryId: "pantry" }, "x"), "cereal");
});
