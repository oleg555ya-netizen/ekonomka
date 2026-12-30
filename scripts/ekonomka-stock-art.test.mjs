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

const art = await import("../src/lib/ekonomka/product-art.ts");

test("stock cards pick product pictures and a category fallback", () => {
  assert.equal(art.productArtKey({ id: "eggs", name: "Eggs", categoryId: "dairy" }, "Яйца"), "eggs");
  assert.equal(art.productArtKey({ id: "cereal", name: "Oat cereal", categoryId: "pantry" }, "Хлопья"), "cereal");
  assert.equal(art.productArtKey({ id: "apples", name: "Apples", categoryId: "produce" }, "Яблоки"), "apples");
  assert.equal(art.productArtKey({ id: "bananas", name: "Bananas", categoryId: "produce" }, "Банан"), "banana");
  assert.equal(art.productArtKey({ id: "prd_custom", name: "Домашний соус", categoryId: "pantry" }, "Домашний соус"), "pantry");
  assert.equal(art.productArtKey({ id: "prd_custom", name: "Своя вещь", categoryId: "care" }, "Своя вещь"), "care");
});
