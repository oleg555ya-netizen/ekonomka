import { CATEGORY_SEEDS, alignedPlace } from "./catalog";
import { levToEuro, periodContaining } from "./money";
import { sanitizePlannedSpends } from "./planned";
import { sanitizeRecurringState } from "./recurring";
import { migrateConsents } from "./consents";
import { sanitizeActualIncomes, sanitizeExpectedIncomes } from "./income";
import { SPEND_IDS, type AppState, type Category, type CurrencyCode, type CustomCategory, type LastFix, type Settings, type SpendId } from "./types";

export const DEFAULT_RADIUS_METERS = 10_000;

/** Saved radius wins. A missing or empty value is 10 km. */
export function radiusMetersOf(meters: number | null | undefined) {
  const value = Number(meters);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_RADIUS_METERS;
}
export const PRIVACY_VERSION = "2026.1";
export const FREE_OCR_QUOTA = 3;

export type ProFeature = "ocr" | "household" | "priceHistory" | "petForecast" | "meters" | "fuel" | "pao" | "sinking" | "taxIncome";

const PLAN_AMOUNTS: Record<CurrencyCode, { month: number; year: number }> = {
  USD: { month: 4.99, year: 39.99 },
  EUR: { month: 4.99, year: 39.99 },
  UAH: { month: 199, year: 1590 },
  CAD: { month: 6.99, year: 54.99 },
  PLN: { month: 19.99, year: 159 },
  GBP: { month: 3.99, year: 32.99 },
  CZK: { month: 119, year: 949 },
  SEK: { month: 55, year: 449 },
  DKK: { month: 39, year: 319 },
  NOK: { month: 55, year: 449 },
  HUF: { month: 1990, year: 15900 },
  RON: { month: 25, year: 199 },
  BGN: { month: 9.99, year: 79 },
  CHF: { month: 4.99, year: 39 },
  RSD: { month: 590, year: 4690 },
  ISK: { month: 790, year: 6290 },
  BAM: { month: 9.99, year: 79 },
  ALL: { month: 500, year: 3990 },
  MKD: { month: 290, year: 2290 },
  MDL: { month: 99, year: 790 },
};

function readFix(value: unknown, country: string): LastFix | null {
  if (!value || typeof value !== "object") return null;
  const fix = value as Partial<LastFix>;
  const lat = Number(fix.lat);
  const lng = Number(fix.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const accuracy = Number(fix.accuracy);
  const at = typeof fix.at === "string" && Number.isFinite(Date.parse(fix.at)) ? fix.at : new Date(0).toISOString();
  return {
    lat,
    lng,
    accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null,
    source: fix.source === "gps" || fix.source === "manual" || fix.source === "region" ? fix.source : "manual",
    country: typeof fix.country === "string" && fix.country ? fix.country : country,
    placeName: typeof fix.placeName === "string" && fix.placeName.trim() ? fix.placeName.trim() : undefined,
    at,
  };
}

function spendVisible(partial?: Partial<Record<string, boolean>>): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  for (const id of SPEND_IDS) next[id] = partial?.[id] !== false;
  return next;
}

const TONES = new Set(["navy", "teal", "persimmon", "sand", "mist"]);

function customCategories(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as { id?: unknown; name?: unknown; icon?: unknown; tone?: unknown };
    const id = typeof row.id === "string" && row.id.startsWith("c_") ? row.id.slice(0, 40) : "";
    const name = typeof row.name === "string" ? row.name.trim().slice(0, 40) : "";
    if (!id || !name) return [];
    const tone = (typeof row.tone === "string" && TONES.has(row.tone) ? row.tone : "teal") as CustomCategory["tone"];
    const icon = typeof row.icon === "string" ? row.icon.slice(0, 24) : "basket";
    return [{ id, name, icon, tone }];
  }).slice(0, 24);
}

function withCategories(current: Category[] | undefined): Category[] {
  const list = Array.isArray(current) ? current.filter((item) => item?.id) : [];
  for (const seed of CATEGORY_SEEDS) {
    if (!list.some((item) => item.id === seed.id)) list.push({ ...seed });
  }
  return list;
}

const SEED_RECEIPT = /^rc_[a-z]+_\d+$/;
const SEED_LIST = new Set(["li_coffee", "li_bananas", "li_detergent", "li_eggs"]);

function withoutSampleLedger(input: AppState): AppState {
  const receipts = (input.receipts ?? []).filter((receipt) => !SEED_RECEIPT.test(receipt.id));
  const list = (input.list ?? []).filter((item) => !SEED_LIST.has(item.id));
  if (receipts.length === input.receipts?.length && list.length === input.list?.length) return input;
  const settings = { ...input.settings };
  if (receipts.length === 0 && !settings.rolloverIn) {
    settings.rolloverPending = false;
    settings.rolloverOffer = 0;
  }
  return { ...input, receipts, list, settings };
}

function adoptEuro(input: AppState): AppState {
  const householdLev = input.settings.currency === "BGN";
  const money = (value: number) => (householdLev ? levToEuro(value) : value);
  let changed = householdLev;
  const receipts = (input.receipts ?? []).map((receipt) => {
    if (receipt.currency !== "BGN" && receipt.baseCurrency !== "BGN") return receipt;
    changed = true;
    const items = receipt.items.map((item) => ({
      ...item,
      paidUnit: levToEuro(item.paidUnit),
      regularUnit: item.regularUnit == null ? null : levToEuro(item.regularUnit),
      saved: levToEuro(item.saved),
    }));
    return {
      ...receipt,
      items,
      taxAmount: levToEuro(receipt.taxAmount),
      currency: receipt.currency === "BGN" ? "EUR" as const : receipt.currency,
      baseCurrency: receipt.baseCurrency === "BGN" || householdLev ? "EUR" as const : receipt.baseCurrency,
      exchangeRateToBase: 1,
    };
  });
  const bankCards = (input.bankCards ?? []).map((card) => {
    if (card.currency !== "BGN") return card;
    changed = true;
    return { ...card, currency: "EUR" as const };
  });
  if (!changed) return input;
  return {
    ...input,
    receipts,
    bankCards,
    list: householdLev ? (input.list ?? []).map((item) => ({ ...item, paidUnit: levToEuro(item.paidUnit), regularUnit: item.regularUnit == null ? null : levToEuro(item.regularUnit) })) : input.list,
    ledger: householdLev ? (input.ledger ?? []).map((entry) => ({ ...entry, netAmount: levToEuro(entry.netAmount), taxReservedAmount: levToEuro(entry.taxReservedAmount), allocations: (entry.allocations ?? []).map((row) => ({ ...row, amount: levToEuro(row.amount) })) })) : input.ledger,
    settings: {
      ...input.settings,
      currency: householdLev ? "EUR" : input.settings.currency,
      monthlyBudget: money(input.settings.monthlyBudget),
      rolloverIn: money(input.settings.rolloverIn),
      rolloverOffer: money(input.settings.rolloverOffer),
      closedNetSavingsAmount: money(input.settings.closedNetSavingsAmount),
    },
  };
}

export function upgradeState(input: AppState): AppState {
  const cleaned = withoutSampleLedger(adoptEuro(input));
  const settings = cleaned.settings;
  const legacyKm = Number(settings.searchRadiusKm);
  const radiusMeters =
    Number(settings.radiusMeters) > 0
      ? Number(settings.radiusMeters)
      : !Number.isFinite(legacyKm) || legacyKm <= 0 || legacyKm === 3
        ? DEFAULT_RADIUS_METERS
        : Math.round(legacyKm * 1000);
  const period = periodContaining(new Date(), settings.budgetStartDay || 1);
  const country = typeof settings.country === "string" ? settings.country : "US";
  let anchor = settings.anchor;
  const anchorLat = Number(anchor?.lat);
  const anchorLng = Number(anchor?.lng);
  if (!Number.isFinite(anchorLat) || !Number.isFinite(anchorLng)) anchor = null;
  let lastFix = readFix(settings.lastFix, country);
  if (!lastFix && anchor) {
    lastFix = { lat: anchor.lat, lng: anchor.lng, accuracy: null, source: "manual", country, at: new Date(0).toISOString() };
  }
  if (!anchor && lastFix && lastFix.country === country && lastFix.source !== "region") {
    anchor = { lat: lastFix.lat, lng: lastFix.lng };
  }
  const savedName = lastFix && lastFix.country === country ? lastFix.placeName || settings.placeName : settings.placeName;
  const aligned = alignedPlace(country, savedName, anchor ?? (lastFix && lastFix.country === country ? { lat: lastFix.lat, lng: lastFix.lng } : null));
  let placeName = aligned.city || savedName;
  if (lastFix && lastFix.country === country && placeName && Number.isFinite(aligned.lat) && Number.isFinite(aligned.lng)) {
    anchor = { lat: aligned.lat, lng: aligned.lng };
    lastFix = {
      ...lastFix,
      lat: aligned.lat,
      lng: aligned.lng,
      placeName,
      source: aligned.snapped ? "manual" : lastFix.source,
    };
  } else if (placeName) {
    placeName = aligned.city || placeName;
  }
  const recurring = sanitizeRecurringState({ ...cleaned, settings: { ...cleaned.settings, currency: cleaned.settings.currency } });
  const consents = migrateConsents(settings);
  return {
    ...cleaned,
    ledger: Array.isArray(input.ledger) ? input.ledger : [],
    coupons: (Array.isArray(cleaned.coupons) ? cleaned.coupons : []).map((coupon) => ({
      ...coupon,
      codeKind: coupon.codeKind === "qr" || coupon.codeKind === "barcode" ? coupon.codeKind : undefined,
    })),
    recurringPayments: recurring.recurringPayments,
    recurringFacts: recurring.recurringFacts,
    billCategories: recurring.billCategories,
    plannedSpends: sanitizePlannedSpends({ ...cleaned, settings: { ...cleaned.settings, currency: cleaned.settings.currency } }),
    actualIncomes: sanitizeActualIncomes(input.actualIncomes, cleaned.settings.currency),
    expectedIncomes: sanitizeExpectedIncomes(input.expectedIncomes, cleaned.settings.currency),
    categories: withCategories(input.categories),
    settings: {
      ...settings,
      radiusMeters,
      searchRadiusKm: radiusMeters / 1000,
      distanceUnit: settings.distanceUnit ?? "auto",
      anchor,
      lastFix,
      placeName,
      postalCode: typeof settings.postalCode === "string" ? settings.postalCode.trim() : "",
      budgetSpan: settings.budgetSpan === 3 || settings.budgetSpan === 6 || settings.budgetSpan === 12 || settings.budgetSpan === "custom" ? settings.budgetSpan : 1,
      budgetAnchor: typeof settings.budgetAnchor === "string" ? settings.budgetAnchor : null,
      budgetRangeEnd: typeof settings.budgetRangeEnd === "string" ? settings.budgetRangeEnd : null,
      closedNetSavingsAmount: Number(settings.closedNetSavingsAmount) || 0,
      lastSettledPeriodStart: settings.lastSettledPeriodStart || period.start.toISOString(),
      spendVisible: spendVisible(settings.spendVisible),
      customCategories: customCategories(settings.customCategories),
      householdView: Boolean(settings.householdView),
      privacyConsentAccepted: Boolean(settings.privacyConsentAccepted),
      privacyConsentVersion: settings.privacyConsentVersion || "",
      privacyConsentTimestamp: settings.privacyConsentTimestamp || null,
      consentGeo: consents.location,
      consentGeoAt: settings.consentGeoAt || null,
      consentCookies: consents.storageAndCookies,
      consentCookiesAt: settings.consentCookiesAt || null,
      consentData: consents.dataProcessing,
      consentDataAt: settings.consentDataAt || null,
      consents,
      subscriptionInterval: settings.subscriptionInterval === "year" || settings.subscriptionInterval === "month" ? settings.subscriptionInterval : null,
      subscriptionPeriodEnd: settings.subscriptionPeriodEnd || null,
      subscriptionStatus: settings.subscriptionStatus || "none",
      ocrScans: Number(settings.ocrScans) || 0,
      ocrPeriodKey: settings.ocrPeriodKey || "",
      testTier: settings.testTier === "pro" || settings.testTier === "free" || settings.testTier === "auto" ? settings.testTier : "auto",
      languageSet: settings.languageSet === true ? true : undefined,
      regionSet: settings.regionSet === true ? true : undefined,
      currencyChosen: settings.currencyChosen === true ? true : settings.currencyChosen === false ? false : undefined,
    },
  };
}

const TEST_TIER_KEY = "ekonomka.testTier";
export type TestTier = "auto" | "free" | "pro";
export type TierSource = "test-pro" | "test-free" | "promo" | "subscription" | "default";

export function proTestSwitcherEnabled() {
  const flag = import.meta.env.VITE_ENABLE_PRO_TEST_SWITCHER;
  if (flag === "false") return false;
  return import.meta.env.DEV || flag === "true";
}

export function readStoredTestTier(): TestTier {
  if (typeof localStorage === "undefined") return "auto";
  try {
    const value = localStorage.getItem(TEST_TIER_KEY);
    return value === "free" || value === "pro" ? value : "auto";
  } catch {
    return "auto";
  }
}

function writeStoredTestTier(tier: TestTier, force = false) {
  if (!force && !proTestSwitcherEnabled()) return;
  if (typeof localStorage === "undefined") return;
  try {
    if (tier === "auto") localStorage.removeItem(TEST_TIER_KEY);
    else localStorage.setItem(TEST_TIER_KEY, tier);
  } catch {
    /* ignore quota */
  }
}

export function setTestTier(state: AppState, tier: TestTier, force = false): AppState {
  writeStoredTestTier(tier, force);
  const next: AppState = { ...state, settings: { ...state.settings, testTier: tier } };
  if (!isPro(next.settings)) next.settings = { ...next.settings, householdView: false };
  return next;
}

export function grantTemporaryPro(state: AppState): AppState {
  return setTestTier(state, "pro", true);
}

export function applyStoredTestTier(state: AppState): AppState {
  const stored = readStoredTestTier();
  if (!proTestSwitcherEnabled()) {
    return stored === "pro" ? setTestTier(state, "pro", true) : { ...state, settings: { ...state.settings, testTier: "auto" } };
  }
  return setTestTier(state, stored);
}

export function planAmount(currency: CurrencyCode, interval: "month" | "year") {
  return PLAN_AMOUNTS[currency][interval];
}

export function resolveAccess(settings: Settings, now = Date.now()): { tier: "FREE" | "PRO"; source: TierSource } {
  if (settings.testTier === "pro") return { tier: "PRO", source: "test-pro" };
  if (proTestSwitcherEnabled() && settings.testTier === "free") return { tier: "FREE", source: "test-free" };
  const end = Date.parse(settings.subscriptionPeriodEnd || "");
  const live = settings.subscriptionTier === "PRO" && Number.isFinite(end) && end > now;
  if (!live) return { tier: "FREE", source: "default" };
  return { tier: "PRO", source: settings.subscriptionInterval ? "subscription" : "promo" };
}

export function isPro(settings: Settings, now = Date.now()) {
  return resolveAccess(settings, now).tier === "PRO";
}

export const isProActive = isPro;

export function canUse(state: AppState, feature: ProFeature, now = Date.now()) {
  if (feature === "ocr") return isProActive(state.settings, now) || scansUsed(state, now) < FREE_OCR_QUOTA;
  return isProActive(state.settings, now);
}

export function periodScanKey(state: AppState, now = Date.now()) {
  return periodContaining(new Date(now), state.settings.budgetStartDay || 1).start.toISOString();
}

export function scansUsed(state: AppState, now = Date.now()) {
  if (state.settings.ocrPeriodKey !== periodScanKey(state, now)) return 0;
  return state.settings.ocrScans || 0;
}

export function recordScan(state: AppState, now = Date.now()): AppState {
  const key = periodScanKey(state, now);
  const scans = state.settings.ocrPeriodKey === key ? state.settings.ocrScans : 0;
  return { ...state, settings: { ...state.settings, ocrPeriodKey: key, ocrScans: scans + 1 } };
}
