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

const radar = await import("../src/lib/ekonomka/radar-places.ts");

test("radar map uses Weinheim city or postal coords when GPS is missing", () => {
  const city = radar.radarMapPoint("DE", "Weinheim", "", Number.NaN, Number.NaN);
  assert.equal(city?.lat, 49.5489);
  assert.equal(city?.lng, 8.6669);
  const postal = radar.radarMapPoint("DE", "", "69469", undefined, undefined);
  assert.equal(postal?.lat, 49.5489);
  assert.equal(postal?.lng, 8.6669);
  const kept = radar.radarMapPoint("DE", "Weinheim", "69469", 49.55, 8.67);
  assert.equal(kept?.lat, 49.55);
  assert.equal(kept?.lng, 8.67);
});
