import { CATEGORY_SEEDS, LANGUAGES, REGIONS, defaultBudget, placeFor, storesFor } from "./catalog";
import type { AppState, CurrencyCode, Measure, Product, Receipt, RegionCode, SpendId, Unit, UnitSystem } from "./types";
import { SPEND_IDS } from "./types";
import { DEFAULT_RADIUS_METERS } from "./upgrade";

type Template = {
  id: string;
  name: string;
  brand: string;
  body: string;
  categoryId: string;
  unit: Unit;
  measure: Measure;
  unitVolume: number;
  every: number;
  count: number;
  lastDaysAgo: number;
  qty: number;
  usd: number;
  regularUsd?: number;
};

const TEMPLATES: Template[] = [
  { id: "milk", name: "Whole milk", brand: "Daily", body: "210000000001", categoryId: "dairy", unit: "pcs", measure: "volume", unitVolume: 3.785, every: 6, count: 8, lastDaysAgo: 2, qty: 1, usd: 3.49 },
  { id: "eggs", name: "Eggs", brand: "Nest", body: "210000000002", categoryId: "dairy", unit: "pcs", measure: "count", unitVolume: 1, every: 12, count: 6, lastDaysAgo: 10, qty: 1, usd: 3.89 },
  { id: "coffee", name: "Ground coffee", brand: "Harbor", body: "210000000003", categoryId: "pantry", unit: "pcs", measure: "mass", unitVolume: 0.34, every: 18, count: 5, lastDaysAgo: 20, qty: 1, usd: 8.49, regularUsd: 11.49 },
  { id: "bread", name: "Sourdough loaf", brand: "Oven", body: "210000000004", categoryId: "bakery", unit: "pcs", measure: "mass", unitVolume: 0.68, every: 4, count: 8, lastDaysAgo: 1, qty: 1, usd: 3.29 },
  { id: "bananas", name: "Bananas", brand: "Market", body: "210000000005", categoryId: "produce", unit: "kg", measure: "mass", unitVolume: 1, every: 7, count: 7, lastDaysAgo: 8, qty: 1.1, usd: 1.39 },
  { id: "detergent", name: "Laundry detergent", brand: "Clear", body: "210000000006", categoryId: "home", unit: "pcs", measure: "volume", unitVolume: 2.5, every: 40, count: 4, lastDaysAgo: 33, qty: 1, usd: 12.99, regularUsd: 16.49 },
  { id: "yogurt", name: "Greek yogurt", brand: "Daily", body: "210000000007", categoryId: "dairy", unit: "pcs", measure: "mass", unitVolume: 0.9, every: 9, count: 6, lastDaysAgo: 3, qty: 1, usd: 5.29, regularUsd: 6.49 },
  { id: "olive", name: "Olive oil", brand: "Grove", body: "210000000008", categoryId: "pantry", unit: "pcs", measure: "volume", unitVolume: 0.75, every: 55, count: 3, lastDaysAgo: 12, qty: 1, usd: 9.49 },
  { id: "pasta", name: "Spaghetti", brand: "Roma", body: "210000000009", categoryId: "pantry", unit: "pcs", measure: "mass", unitVolume: 0.454, every: 16, count: 5, lastDaysAgo: 5, qty: 2, usd: 1.59 },
  { id: "chicken", name: "Chicken breast", brand: "Farm", body: "210000000010", categoryId: "meat", unit: "kg", measure: "mass", unitVolume: 1, every: 6, count: 6, lastDaysAgo: 5, qty: 0.8, usd: 8.99 },
  { id: "apples", name: "Apples", brand: "Orchard", body: "210000000011", categoryId: "produce", unit: "kg", measure: "mass", unitVolume: 1, every: 10, count: 5, lastDaysAgo: 3, qty: 1.2, usd: 2.29 },
  { id: "soap", name: "Dish soap", brand: "Clear", body: "210000000012", categoryId: "home", unit: "pcs", measure: "volume", unitVolume: 0.532, every: 26, count: 4, lastDaysAgo: 24, qty: 1, usd: 2.79, regularUsd: 3.49 },
  { id: "cereal", name: "Oat cereal", brand: "Harbor", body: "210000000013", categoryId: "pantry", unit: "pcs", measure: "mass", unitVolume: 0.4, every: 20, count: 4, lastDaysAgo: 7, qty: 1, usd: 4.19 },
  { id: "dog", name: "Dog food", brand: "Paw", body: "210000000014", categoryId: "pet", unit: "pcs", measure: "mass", unitVolume: 2, every: 18, count: 4, lastDaysAgo: 6, qty: 1, usd: 14.49 },
  { id: "towels", name: "Paper towels", brand: "Nest", body: "210000000015", categoryId: "home", unit: "pcs", measure: "count", unitVolume: 1, every: 30, count: 1, lastDaysAgo: 4, qty: 1, usd: 6.49 },
];

export const SAMPLE_PRODUCT_IDS = new Set(TEMPLATES.map((template) => template.id));

function ean13(body12: string) {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body12[i]) * (i % 2 === 0 ? 1 : 3);
  return body12 + String((10 - (sum % 10)) % 10);
}

export type SeedOptions = {
  now?: number;
  region?: RegionCode;
  country?: string;
  currency?: CurrencyCode;
  unitSystem?: UnitSystem;
  budget?: number;
  startDay?: number;
  onboarded?: boolean;
  fresh?: boolean;
  language?: string;
  preferredIds?: string[];
  radiusKm?: number;
};

export function buildSeed(options: SeedOptions = {}): AppState {
  const now = options.now ?? Date.now();
  const region = options.region ?? "US";
  const country = options.country ?? (region === "EU" ? "DE" : region);
  const currency = options.currency ?? (country === "PL" ? "PLN" : country === "CZ" ? "CZK" : country === "UA" ? "UAH" : country === "CA" ? "CAD" : region === "EU" ? "EUR" : "USD");
  const unitSystem = options.unitSystem ?? (region === "US" ? "IMPERIAL" : "METRIC");
  const place = placeFor(country);
  const radiusMeters = Math.round((options.radiusKm ?? DEFAULT_RADIUS_METERS / 1000) * 1000);
  const visible: Record<string, boolean> = {};
  for (const id of SPEND_IDS) visible[id] = true;
  const catalog = storesFor(region, country).map((store, index) => ({ ...store, preferred: index < 4 }));
  if (options.preferredIds?.length) {
    for (const store of catalog) store.preferred = options.preferredIds.includes(store.id);
    if (!catalog.some((store) => store.preferred)) catalog.slice(0, 4).forEach((store) => (store.preferred = true));
  }
  const preferred = catalog.filter((store) => store.preferred);
  const banks = [
    {
      id: "bank_everyday",
      alias: country === "UA" ? "Monobank Black" : country === "CA" ? "TD Cash Back" : region === "EU" ? "Revolut" : "Everyday debit",
      bankName: country === "UA" ? "Monobank" : country === "CA" ? "TD" : region === "EU" ? "Revolut" : "Local bank",
      lastFour: "2468",
      network: "VISA" as const,
      currency,
      tone: "teal" as const,
      createdAt: new Date(now - 80 * 86_400_000).toISOString(),
    },
    {
      id: "bank_rewards",
      alias: region === "US" ? "Chase Sapphire" : "Rewards card",
      bankName: region === "US" ? "Chase" : country === "CA" ? "RBC" : "Rewards bank",
      lastFour: "4412",
      network: "VISA" as const,
      currency,
      tone: "navy" as const,
      createdAt: new Date(now - 40 * 86_400_000).toISOString(),
    },
  ];
  const products: Product[] = TEMPLATES.map((template) => ({
    id: template.id,
    name: template.name,
    normalizedName: template.name.toLowerCase(),
    brand: template.brand,
    barcode: ean13(template.body),
    categoryId: template.categoryId,
    unit: template.unit,
    measure: template.measure,
    unitVolume: template.unitVolume,
    tracked: true,
    cycleBias: 1,
    depletedAt: null,
    lowHiddenAt: null,
    lowPostponedUntil: null,
  }));
  const receipts: Receipt[] = [];
  const list: AppState["list"] = [];
  const loyaltyStore = preferred[0] ?? catalog[0]!;
  const loyaltyStore2 = preferred[1] ?? catalog[1] ?? loyaltyStore;
  const state: AppState = {
    version: 2,
    settings: {
      language: options.language ?? "en",
      region,
      country,
      currency,
      unitSystem,
      budgetStartDay: options.startDay ?? 15,
      budgetSpan: 1,
      budgetAnchor: null,
      budgetRangeEnd: null,
      monthlyBudget: options.budget ?? defaultBudget(currency),
      rolloverEnabled: false,
      rolloverIn: 0,
      rolloverPending: false,
      rolloverOffer: 0,
      subscriptionTier: "FREE",
      searchRadiusKm: radiusMeters / 1000,
      radiusMeters,
      distanceUnit: "auto",
      closedNetSavingsAmount: 0,
      lastSettledPeriodStart: new Date(now).toISOString(),
      spendVisible: visible,
      customCategories: [],
      householdView: false,
      anchor: null,
      lastFix: null,
      placeName: place.city,
      postalCode: "",
      notify: true,
      lowThreshold: 0.75,
      onboarded: options.onboarded ?? false,
      fresh: options.fresh ?? true,
      householdId: "hh_home",
      householdName: "My household",
      privacyConsentAccepted: false,
      privacyConsentVersion: "",
      privacyConsentTimestamp: null,
      consentGeo: false,
      consentGeoAt: null,
      consentCookies: true,
      consentCookiesAt: null,
      consentData: true,
      consentDataAt: null,
      consents: {
        version: 1,
        location: false,
        storageAndCookies: true,
        dataProcessing: true,
        updatedAt: null,
        source: null,
      },
      subscriptionInterval: null,
      subscriptionPeriodEnd: null,
      subscriptionStatus: "none",
      ocrScans: 0,
      ocrPeriodKey: "",
      testTier: "auto",
    },
    categories: CATEGORY_SEEDS.map((category) => ({ ...category })),
    stores: catalog,
    products,
    receipts,
    list,
    loyaltyCards: [
      {
        id: "loy_main",
        storeId: loyaltyStore.id,
        customStoreName: null,
        number: ean13("490123456789"),
        format: "EAN13",
        tone: "navy",
        notes: "Checkout card",
        createdAt: new Date(now - 20 * 86_400_000).toISOString(),
      },
      {
        id: "loy_second",
        storeId: loyaltyStore2.id,
        customStoreName: null,
        number: "SC-20495811",
        format: "QR",
        tone: "teal",
        notes: "",
        createdAt: new Date(now - 10 * 86_400_000).toISOString(),
      },
    ],
    bankCards: banks,
    ledger: [],
    coupons: [],
    recurringPayments: [],
    recurringFacts: [],
    billCategories: [],
    plannedSpends: [],
    actualIncomes: [],
    expectedIncomes: [],
  };
  return state;
}

function countryRecord(id: string) {
  for (const region of REGIONS) {
    const country = region.countries.find((item) => item.id === id);
    if (country) return { country, region };
  }
  return null;
}

/** Browser locale, used only when this device has no saved household yet. */
export function buildFirstLaunch(): AppState {
  const tag = typeof navigator === "undefined" ? "en" : navigator.language || "en";
  const [rawLang, rawRegion] = tag.split("-");
  const lang = rawLang?.toLowerCase() === "no" ? "nb" : rawLang?.toLowerCase() || "en";
  const regionCode = rawRegion?.toUpperCase();
  const language = lang === "en" && regionCode === "US" ? "en-US" : lang === "en" && regionCode === "CA" ? "en-CA" : LANGUAGES.some((item) => item.id === lang) ? lang : "en";
  const hinted = regionCode && countryRecord(regionCode) ? regionCode : language === "en-US" ? "US" : language === "en-CA" ? "CA" : language === "uk" ? "UA" : language === "en" ? "GB" : "";
  const fromLanguage = hinted
    ? null
    : REGIONS.flatMap((region) => region.countries).find((country) => (country as { language?: string }).language === language);
  const picked = countryRecord(hinted || fromLanguage?.id || "US") ?? countryRecord("US")!;
  const seeded = buildSeed({
    language,
    region: picked.region.id,
    country: picked.country.id,
    currency: picked.country.currency,
    unitSystem: picked.region.unitSystem,
    fresh: true,
    onboarded: false,
  });
  return { ...seeded, settings: { ...seeded.settings, currencyChosen: false } };
}

export function blankState(): AppState {
  const seeded = buildSeed({ onboarded: false, fresh: true, budget: 800 });
  return {
    ...seeded,
    products: [],
    receipts: [],
    list: [],
    loyaltyCards: [],
    bankCards: [],
    ledger: [],
    settings: { ...seeded.settings, monthlyBudget: 800, rolloverOffer: 0, rolloverPending: false, fresh: true, onboarded: false },
  };
}
