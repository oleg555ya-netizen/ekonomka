import { CATEGORY_SEEDS } from "./catalog";
import { periodContaining } from "./money";
import { SPEND_IDS, type AppState, type Category, type CurrencyCode, type Settings, type SpendId } from "./types";

export const DEFAULT_RADIUS_METERS = 10_000;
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
};

function spendVisible(partial?: Partial<Record<SpendId, boolean>>): Record<SpendId, boolean> {
  const next = {} as Record<SpendId, boolean>;
  for (const id of SPEND_IDS) next[id] = partial?.[id] !== false;
  return next;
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

export function upgradeState(input: AppState): AppState {
  const cleaned = withoutSampleLedger(input);
  const settings = cleaned.settings;
  const legacyKm = Number(settings.searchRadiusKm);
  const radiusMeters =
    Number(settings.radiusMeters) > 0
      ? Number(settings.radiusMeters)
      : !Number.isFinite(legacyKm) || legacyKm === 3
        ? DEFAULT_RADIUS_METERS
        : Math.round(legacyKm * 1000);
  const period = periodContaining(new Date(), settings.budgetStartDay || 1);
  return {
    ...cleaned,
    ledger: Array.isArray(input.ledger) ? input.ledger : [],
    coupons: (Array.isArray(cleaned.coupons) ? cleaned.coupons : []).map((coupon) => ({
      ...coupon,
      codeKind: coupon.codeKind === "qr" || coupon.codeKind === "barcode" ? coupon.codeKind : undefined,
    })),
    categories: withCategories(input.categories),
    settings: {
      ...settings,
      radiusMeters,
      searchRadiusKm: radiusMeters / 1000,
      distanceUnit: settings.distanceUnit ?? "auto",
      budgetSpan: settings.budgetSpan === 3 || settings.budgetSpan === 6 || settings.budgetSpan === 12 || settings.budgetSpan === "custom" ? settings.budgetSpan : 1,
      budgetAnchor: typeof settings.budgetAnchor === "string" ? settings.budgetAnchor : null,
      budgetRangeEnd: typeof settings.budgetRangeEnd === "string" ? settings.budgetRangeEnd : null,
      closedNetSavingsAmount: Number(settings.closedNetSavingsAmount) || 0,
      lastSettledPeriodStart: settings.lastSettledPeriodStart || period.start.toISOString(),
      spendVisible: spendVisible(settings.spendVisible),
      householdView: Boolean(settings.householdView),
      privacyConsentAccepted: Boolean(settings.privacyConsentAccepted),
      privacyConsentVersion: settings.privacyConsentVersion || "",
      privacyConsentTimestamp: settings.privacyConsentTimestamp || null,
      consentGeo: typeof settings.consentGeo === "boolean" ? settings.consentGeo : Boolean(settings.privacyConsentAccepted),
      consentGeoAt: settings.consentGeoAt || null,
      consentCookies: typeof settings.consentCookies === "boolean" ? settings.consentCookies : Boolean(settings.privacyConsentAccepted),
      consentCookiesAt: settings.consentCookiesAt || null,
      consentData: typeof settings.consentData === "boolean" ? settings.consentData : Boolean(settings.privacyConsentAccepted),
      consentDataAt: settings.consentDataAt || null,
      subscriptionInterval: settings.subscriptionInterval === "year" || settings.subscriptionInterval === "month" ? settings.subscriptionInterval : null,
      subscriptionPeriodEnd: settings.subscriptionPeriodEnd || null,
      subscriptionStatus: settings.subscriptionStatus || "none",
      ocrScans: Number(settings.ocrScans) || 0,
      ocrPeriodKey: settings.ocrPeriodKey || "",
      testTier: settings.testTier === "pro" || settings.testTier === "free" || settings.testTier === "auto" ? settings.testTier : "auto",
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
