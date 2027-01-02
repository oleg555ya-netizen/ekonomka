import { applyConsentChoice, readConsentRecord, type ConsentRecord } from "./consents";
import { mergeIncomeRows } from "./income";
import type { AppState } from "./types";
import { upgradeState } from "./upgrade";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Accepts a saved `ekonomka.json` backup. Broken files return null and leave the current household untouched. */
export function parseImportedBackup(raw: string): AppState | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!isRecord(value)) return null;
    if (value.version !== 2 && value.version !== 3) return null;
    if (!Array.isArray(value.products) || !Array.isArray(value.list) || !isRecord(value.settings)) return null;
    if (value.actualIncomes != null && !Array.isArray(value.actualIncomes)) return null;
    if (value.expectedIncomes != null && !Array.isArray(value.expectedIncomes)) return null;
    const next = upgradeState(value as AppState);
    if (!next || (next.version !== 2 && next.version !== 3) || !Array.isArray(next.products) || !Array.isArray(next.list) || !next.settings) {
      return null;
    }
    return next;
  } catch {
    return null;
  }
}

export function importedConsentRecord(raw: string): ConsentRecord | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!isRecord(value)) return null;
    const settings = isRecord(value.settings) ? value.settings : null;
    return readConsentRecord(settings?.consents) ?? readConsentRecord(settings);
  } catch {
    return null;
  }
}

/** Keep the household already on this device. Imported consents stay unused until the person confirms them. */
export function keepLocalConsents(imported: AppState, current: AppState): AppState {
  return { ...imported, settings: { ...imported.settings, consents: current.settings.consents, consentGeo: current.settings.consentGeo, consentGeoAt: current.settings.consentGeoAt, consentCookies: current.settings.consentCookies, consentCookiesAt: current.settings.consentCookiesAt, consentData: current.settings.consentData, consentDataAt: current.settings.consentDataAt, privacyConsentAccepted: current.settings.privacyConsentAccepted, privacyConsentVersion: current.settings.privacyConsentVersion, privacyConsentTimestamp: current.settings.privacyConsentTimestamp } };
}

/** Keep income rows already on this device and add only unseen imported ids. */
export function mergeImportedIncomes(imported: AppState, current: AppState): AppState {
  return {
    ...imported,
    actualIncomes: mergeIncomeRows(current.actualIncomes ?? [], imported.actualIncomes ?? []),
    expectedIncomes: mergeIncomeRows(current.expectedIncomes ?? [], imported.expectedIncomes ?? []),
  };
}

export function applyImportedConsents(imported: AppState, record: ConsentRecord, at = new Date().toISOString()): AppState {
  return {
    ...imported,
    settings: applyConsentChoice(imported.settings, { geo: record.location, cookies: record.storageAndCookies, data: record.dataProcessing }, "import", record.updatedAt || at),
  };
}
