import type { Settings } from "./types";

export const CONSENT_SCHEMA = 1 as const;

export type ConsentSource = "onboarding" | "settings" | "import";

export type ConsentRecord = {
  version: typeof CONSENT_SCHEMA;
  location: boolean;
  storageAndCookies: boolean;
  dataProcessing: boolean;
  updatedAt: string | null;
  source: ConsentSource | null;
};

export type ConsentChoice = { geo: boolean; cookies: boolean; data: boolean };

export function defaultConsents(): ConsentRecord {
  return {
    version: CONSENT_SCHEMA,
    location: false,
    storageAndCookies: true,
    dataProcessing: true,
    updatedAt: null,
    source: null,
  };
}

function isSource(value: unknown): value is ConsentSource {
  return value === "onboarding" || value === "settings" || value === "import";
}

export function readConsentRecord(raw: unknown): ConsentRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const location = typeof row.location === "boolean" ? row.location : typeof row.geo === "boolean" ? row.geo : null;
  const storage = typeof row.storageAndCookies === "boolean" ? row.storageAndCookies : typeof row.cookies === "boolean" ? row.cookies : null;
  const data = typeof row.dataProcessing === "boolean" ? row.dataProcessing : typeof row.data === "boolean" ? row.data : null;
  if (location == null || storage == null || data == null) return null;
  return {
    version: CONSENT_SCHEMA,
    location,
    storageAndCookies: storage,
    dataProcessing: data,
    updatedAt: typeof row.updatedAt === "string" && row.updatedAt ? row.updatedAt : null,
    source: isSource(row.source) ? row.source : null,
  };
}

function legacyRecorded(settings: Partial<Settings>) {
  return Boolean(
    settings.privacyConsentAccepted
    || settings.consentGeoAt
    || settings.consentCookiesAt
    || settings.consentDataAt
    || settings.onboarded,
  );
}

export function migrateConsents(settings: Partial<Settings> | null | undefined): ConsentRecord {
  const current = settings ?? {};
  const stored = readConsentRecord(current.consents);
  if (stored) {
    return stored.updatedAt ? stored : { ...defaultConsents(), ...stored, updatedAt: null, source: stored.source };
  }
  if (!legacyRecorded(current)) return defaultConsents();
  return {
    version: CONSENT_SCHEMA,
    location: current.consentGeo === true,
    storageAndCookies: current.consentCookies === true,
    dataProcessing: current.consentData === true,
    updatedAt: current.privacyConsentTimestamp || current.consentGeoAt || current.consentCookiesAt || current.consentDataAt || new Date(0).toISOString(),
    source: "settings",
  };
}

export function consentsRecorded(settings: Partial<Settings> | null | undefined) {
  return Boolean(migrateConsents(settings).updatedAt);
}

export function consentChoiceOf(settings: Partial<Settings> | null | undefined): ConsentChoice {
  const consents = migrateConsents(settings);
  return { geo: consents.location, cookies: consents.storageAndCookies, data: consents.dataProcessing };
}

export function applyConsentChoice(
  settings: Settings,
  choice: ConsentChoice,
  source: ConsentSource,
  at = new Date().toISOString(),
): Settings {
  const consents: ConsentRecord = {
    version: CONSENT_SCHEMA,
    location: choice.geo === true,
    storageAndCookies: choice.cookies === true,
    dataProcessing: choice.data === true,
    updatedAt: at,
    source,
  };
  return {
    ...settings,
    consents,
    privacyConsentAccepted: true,
    consentGeo: consents.location,
    consentGeoAt: at,
    consentCookies: consents.storageAndCookies,
    consentCookiesAt: consents.storageAndCookies ? settings.consentCookiesAt || at : null,
    consentData: consents.dataProcessing,
    consentDataAt: consents.dataProcessing ? settings.consentDataAt || at : null,
  };
}

export function syncLegacyConsents(settings: Settings, consents: ConsentRecord): Settings {
  return {
    ...settings,
    consents,
    consentGeo: consents.location,
    consentCookies: consents.storageAndCookies,
    consentData: consents.dataProcessing,
  };
}
