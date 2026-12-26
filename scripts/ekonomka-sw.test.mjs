import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sw = readFileSync(join(root, "public/ekonomka-sw.js"), "utf8");
const shell = readFileSync(join(root, "src/components/ekonomka/shell.tsx"), "utf8");

test("service worker cache is keyed by the page origin, including a LAN host", () => {
  assert.match(sw, /self\.location\.origin/);
  assert.match(sw, /ekonomka-sw-v2/);
  assert.match(sw, /skipWaiting/);
  assert.match(sw, /clients\.claim/);
  assert.match(sw, /request\.mode === "navigate"/);
  assert.doesNotMatch(sw, /localhost:8080/);
  assert.doesNotMatch(sw, /127\.0\.0\.1/);
});

test("the app registers the worker with a fresh update check", () => {
  assert.match(shell, /navigator\.serviceWorker\.register\("\/ekonomka-sw\.js", \{ updateViaCache: "none" \}/);
  assert.match(shell, /registration\.update\(\)/);
});
