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
const consents = await import("../src/lib/ekonomka/consents.ts");
const mutate = await import("../src/lib/ekonomka/mutate.ts");
const backup = await import("../src/lib/ekonomka/backup.ts");
const upgrade = await import("../src/lib/ekonomka/upgrade.ts");

test("new household starts with location off and storage plus data on, unrecorded", () => {
  const state = seed.blankState();
  assert.equal(state.settings.consents.version, 1);
  assert.equal(state.settings.consents.location, false);
  assert.equal(state.settings.consents.storageAndCookies, true);
  assert.equal(state.settings.consents.dataProcessing, true);
  assert.equal(state.settings.consents.updatedAt, null);
  assert.equal(consents.consentsRecorded(state.settings), false);
});

test("an existing household is migrated without asking again", () => {
  const state = seed.blankState();
  const legacy = {
    ...state,
    settings: {
      ...state.settings,
      onboarded: true,
      privacyConsentAccepted: true,
      privacyConsentTimestamp: "2026-12-30T12:00:00.000Z",
      consentGeo: false,
      consentCookies: false,
      consentData: false,
      consents: undefined,
    },
  };
  const next = upgrade.upgradeState(legacy);
  assert.equal(next.settings.consents.location, false);
  assert.equal(next.settings.consents.storageAndCookies, false);
  assert.equal(next.settings.consents.dataProcessing, false);
  assert.equal(consents.consentsRecorded(next.settings), true);
  assert.equal(next.settings.consentCookies, false);
});

test("saving consents records the source and a storage warning stays in settings", () => {
  let state = seed.blankState();
  state = mutate.setConsents(state, { geo: false, cookies: false, data: true }, "2027-01-02T12:00:00.000Z", "settings");
  assert.equal(state.settings.consents.storageAndCookies, false);
  assert.equal(state.settings.consents.source, "settings");
  assert.equal(state.settings.consents.updatedAt, "2027-01-02T12:00:00.000Z");
  assert.equal(state.settings.consentCookies, false);
  const settings = readFileSync(new URL("../src/components/ekonomka/settings-view.tsx", import.meta.url), "utf8");
  assert.match(settings, /consent\.storageWarn/);
  assert.match(settings, /consent\.geo/);
  const prompt = readFileSync(new URL("../src/components/ekonomka/consent-prompt.tsx", import.meta.url), "utf8");
  assert.match(prompt, /onboarding/);
  assert.match(prompt, /consentsRecorded/);
});

test("json import keeps local consents unless they are applied on purpose", () => {
  let local = seed.blankState();
  local = mutate.setConsents(local, { geo: false, cookies: true, data: true }, "2027-01-02T12:00:00.000Z", "settings");
  const foreign = mutate.setConsents(seed.blankState(), { geo: true, cookies: false, data: false }, "2027-01-01T12:00:00.000Z", "settings");
  const raw = JSON.stringify(foreign);
  const loaded = backup.parseImportedBackup(raw);
  assert.equal(loaded.list.length, local.list.length);
  const kept = backup.keepLocalConsents(loaded, local);
  assert.equal(kept.settings.consents.location, false);
  assert.equal(kept.settings.consents.storageAndCookies, true);
  const incoming = backup.importedConsentRecord(raw);
  assert.equal(incoming.location, true);
  assert.equal(incoming.storageAndCookies, false);
  const applied = backup.applyImportedConsents(loaded, incoming);
  assert.equal(applied.settings.consents.location, true);
  assert.equal(applied.settings.consents.source, "import");
  assert.equal(backup.importedConsentRecord("{"), null);
});
