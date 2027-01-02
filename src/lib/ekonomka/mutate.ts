import { combineQty, inferUnit, parseNamedAmount, retargetMeasure } from "./amount";
import { stockIdentityKey } from "./running-low";
import { catalogCategory } from "./categories";
import { CATEGORY_SEEDS, FREE_BANK_LIMIT, FREE_LOYALTY_LIMIT, REGIONS, alignedPlace, chainKey, citiesFor, locateStores, placeFor, regionById, storesFor } from "./catalog";
import { clamp, fromCents, lineCents, normalizeName, round2, toCents, uid } from "./ids";
import { getLanguage, translate } from "./i18n";
import { convertMinor, dayKey, fromMinor, parseDayKey, periodContaining, rateBetween, receiptAmountToBase, toMinor, type BudgetSpan } from "./money";
import { newRecurringPayment, sanitizeBillCategories, sanitizeRecurringPayment } from "./recurring";
import { nextRepeatDate, plannedAutoPay, plannedDueKey, plannedRepeats, sanitizePlannedSpend } from "./planned";
import type { PlannedSpend, RecurringFact, RecurringPayment } from "./types";
import type {
  AppState,
  BankCard,
  BarcodeFormat,
  Coupon,
  CurrencyCode,
  LedgerEntry,
  ListItem,
  LoyaltyCard,
  PayNetwork,
  Product,
  ReceiptItem,
  SetupDraft,
  SpendId,
  Store,
  StoreCategory,
  Tone,
  Unit,
  Measure,
  DistanceUnit,
  LastFix,
  LocationSource,
} from "./types";
import { HIDEABLE_SPEND } from "./types";
import { isPro, PRIVACY_VERSION, radiusMetersOf } from "./upgrade";
import { lineSaved } from "./analytics";
import { catalogCanonicalName, categoryForLine, categoryForNamedLine, isPlaceholderName, matchQuickName, quickByProductId, quickItem } from "./quick-catalog";
import { cartItemsMatching, isInCart, type CartRef } from "./cart";
import { asStockUnit, measureOfUnit } from "./stock-unit";

export function convertCurrency(state: AppState, next: CurrencyCode, chosen = false): AppState {
  const from = state.settings.currency;
  if (from === next) {
    return chosen ? { ...state, settings: { ...state.settings, currencyChosen: true } } : state;
  }
  const factor = rateBetween(from, next);
  const scale = (value: number) => round2(value * factor);
  return {
    ...state,
    settings: {
      ...state.settings,
      currency: next,
      currencyChosen: chosen ? true : state.settings.currencyChosen,
      monthlyBudget: scale(state.settings.monthlyBudget),
      rolloverIn: scale(state.settings.rolloverIn),
      rolloverOffer: scale(state.settings.rolloverOffer),
      closedNetSavingsAmount: scale(state.settings.closedNetSavingsAmount || 0),
    },
    ledger: (state.ledger ?? []).map((entry) => ({
      ...entry,
      netAmount: scale(entry.netAmount),
      taxReservedAmount: scale(entry.taxReservedAmount || 0),
      allocations: entry.allocations.map((row) => ({ ...row, amount: scale(row.amount) })),
    })),
    recurringPayments: (state.recurringPayments ?? []).map((row) => ({
      ...row,
      amountMinor: convertMinor(row.amountMinor, row.currency, next),
      estimateMinor: row.estimateMinor == null ? null : convertMinor(row.estimateMinor, row.currency, next),
      currency: next,
    })),
    recurringFacts: (state.recurringFacts ?? []).map((row) => ({
      ...row,
      amountMinor: convertMinor(row.amountMinor, row.currency, next),
      currency: next,
    })),
    plannedSpends: (state.plannedSpends ?? []).map((row) => ({
      ...row,
      amountMinor: row.amountMinor == null ? null : convertMinor(row.amountMinor, row.currency, next),
      paidAmountMinor: row.paidAmountMinor == null ? null : convertMinor(row.paidAmountMinor, row.currency, next),
      instances: (row.instances ?? []).map((item) => ({
        ...item,
        paidAmountMinor: item.paidAmountMinor == null ? null : convertMinor(item.paidAmountMinor, row.currency, next),
      })),
      currency: next,
    })),
    list: state.list.map((item) => ({
      ...item,
      paidUnit: scale(item.paidUnit),
      regularUnit: item.regularUnit == null ? null : scale(item.regularUnit),
    })),
  };
}

export function applySetup(state: AppState, draft: SetupDraft): AppState {
  const next = convertCurrency(state, draft.currency);
  const catalog = storesFor(draft.region, draft.country);
  const byId = new Map(next.stores.map((store) => [store.id, store]));
  for (const store of catalog) {
    const prev = byId.get(store.id);
    byId.set(store.id, {
      ...(prev ?? store),
      ...store,
      preferred: draft.preferredIds.includes(store.id),
      lat: prev?.lat,
      lng: prev?.lng,
      address: prev?.address,
    });
  }
  for (const [id, store] of byId) {
    if (store.system && store.region === draft.region && store.country === draft.country) {
      byId.set(id, { ...store, preferred: draft.preferredIds.includes(id) });
    }
  }
  const place = draft.anchor ? { ...draft.anchor, city: draft.placeName } : placeFor(draft.country);
  const stores = locateStores([...byId.values()], place);
  return {
    ...next,
    stores,
    settings: {
      ...next.settings,
      language: draft.language,
      languageSet: true,
      region: draft.region,
      country: draft.country,
      regionSet: true,
      currencyChosen: true,
      unitSystem: draft.unitSystem,
      budgetStartDay: clamp(Math.round(draft.startDay) || 1, 1, 31),
      monthlyBudget: round2(Math.max(0, draft.budget)),
      searchRadiusKm: draft.radiusKm,
      radiusMeters: Math.round(draft.radiusKm * 1000),
      anchor: draft.anchor,
      lastFix: draft.anchor
        ? {
            lat: draft.anchor.lat,
            lng: draft.anchor.lng,
            accuracy: null,
            source: "manual" as const,
            country: draft.country,
            placeName: draft.placeName || place.city,
            at: new Date().toISOString(),
          }
        : {
            lat: place.lat,
            lng: place.lng,
            accuracy: null,
            source: "region" as const,
            country: draft.country,
            placeName: draft.placeName || place.city,
            at: new Date().toISOString(),
          },
      placeName: draft.placeName || place.city,
      onboarded: true,
      fresh: false,
    },
  };
}

export function setBudget(state: AppState, amount: number): AppState {
  return { ...state, settings: { ...state.settings, monthlyBudget: round2(Math.max(0, amount)), fresh: false } };
}

export function setStartDay(state: AppState, day: number): AppState {
  const next = { ...state, settings: { ...state.settings, budgetStartDay: clamp(Math.round(day) || 1, 1, 31) } };
  if (next.settings.budgetSpan === "custom") return next;
  return setBudgetSpan(next, next.settings.budgetSpan);
}

export function setBudgetSpan(state: AppState, span: BudgetSpan): AppState {
  const start = periodContaining(new Date(), state.settings.budgetStartDay || 1).start;
  return {
    ...state,
    settings: {
      ...state.settings,
      budgetSpan: span,
      budgetAnchor: dayKey(start),
      budgetRangeEnd: span === "custom" ? state.settings.budgetRangeEnd : null,
    },
  };
}

export function setBudgetRange(state: AppState, startKey: string, endKey: string): AppState {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startKey) || !/^\d{4}-\d{2}-\d{2}$/.test(endKey)) return state;
  const start = startKey <= endKey ? startKey : endKey;
  const end = startKey <= endKey ? endKey : startKey;
  return { ...state, settings: { ...state.settings, budgetSpan: "custom", budgetAnchor: start, budgetRangeEnd: end } };
}

export function setRolloverEnabled(state: AppState, enabled: boolean): AppState {
  return { ...state, settings: { ...state.settings, rolloverEnabled: enabled } };
}

export function acceptRollover(state: AppState): AppState {
  return {
    ...state,
    settings: {
      ...state.settings,
      rolloverEnabled: true,
      rolloverIn: round2(state.settings.rolloverOffer),
      rolloverPending: false,
    },
  };
}

export function declineRollover(state: AppState): AppState {
  return {
    ...state,
    settings: { ...state.settings, rolloverIn: 0, rolloverPending: false },
  };
}

export function setRadius(state: AppState, km: number): AppState {
  const radiusMeters = Math.round(clamp(km, 0.5, 50) * 1000);
  return { ...state, settings: { ...state.settings, radiusMeters, searchRadiusKm: radiusMeters / 1000 } };
}

export function setDistanceUnit(state: AppState, distanceUnit: DistanceUnit): AppState {
  return { ...state, settings: { ...state.settings, distanceUnit } };
}

export function addLedgerEntry(
  state: AppState,
  input: {
    entryType: LedgerEntry["entryType"];
    netAmount: number;
    taxReservedAmount?: number;
    categoryId?: SpendId | string | null;
    subcategoryId?: string | null;
    note?: string;
    allocations?: LedgerEntry["allocations"];
    createdAt?: string;
  },
): AppState {
  const netAmount = round2(Math.max(0, input.netAmount));
  if (!netAmount) return state;
  const parsedAt = input.createdAt ? Date.parse(input.createdAt) : NaN;
  const entry: LedgerEntry = {
    id: uid("ledger"),
    entryType: input.entryType,
    netAmount,
    taxReservedAmount: input.entryType === "INCOME" ? round2(Math.max(0, input.taxReservedAmount ?? 0)) : 0,
    categoryId: input.entryType === "INCOME" ? null : input.categoryId ?? "groceries",
    subcategoryId: input.subcategoryId ?? null,
    note: input.note?.trim() ?? "",
    createdAt: Number.isFinite(parsedAt) ? new Date(parsedAt).toISOString() : new Date().toISOString(),
    allocations: input.entryType === "INCOME" ? input.allocations ?? [] : [],
    hiddenFromHousehold: false,
  };
  return { ...state, ledger: [...(state.ledger ?? []), entry] };
}

export function toggleLedgerHidden(state: AppState, id: string): AppState {
  return {
    ...state,
    ledger: (state.ledger ?? []).map((entry) => {
      if (entry.id !== id || !entry.categoryId || !(HIDEABLE_SPEND as readonly string[]).includes(entry.categoryId)) return entry;
      return { ...entry, hiddenFromHousehold: !entry.hiddenFromHousehold };
    }),
  };
}

export function removeLedgerEntry(state: AppState, id: string): AppState {
  return { ...state, ledger: (state.ledger ?? []).filter((entry) => entry.id !== id) };
}

export function toggleSpendVisible(state: AppState, id: SpendId): AppState {
  return {
    ...state,
    settings: {
      ...state.settings,
      spendVisible: { ...state.settings.spendVisible, [id]: !state.settings.spendVisible[id] },
    },
  };
}

export function addCustomCategory(state: AppState, input: { id: string; name: string; icon: string; tone: AppState["settings"]["customCategories"][number]["tone"] }): AppState {
  const name = input.name.trim().slice(0, 40);
  if (!name) return state;
  const current = state.settings.customCategories ?? [];
  if (current.some((item) => item.id === input.id)) return state;
  return {
    ...state,
    settings: {
      ...state.settings,
      customCategories: [...current, { id: input.id, name, icon: input.icon, tone: input.tone }].slice(0, 24),
    },
  };
}

export function setHouseholdView(state: AppState, householdView: boolean): AppState {
  return { ...state, settings: { ...state.settings, householdView } };
}

export function rememberPlace(
  state: AppState,
  input: { lat: number; lng: number; accuracy?: number | null; source: LocationSource; country?: string; placeName?: string; postalCode?: string },
): AppState {
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return state;
  const accuracy = Number(input.accuracy);
  const country = input.country || state.settings.country;
  const placeName = input.placeName ?? state.settings.placeName;
  const postalCode = input.postalCode !== undefined ? input.postalCode.trim() : state.settings.postalCode || "";
  const lastFix: LastFix = {
    lat,
    lng,
    accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null,
    source: input.source,
    country,
    placeName,
    at: new Date().toISOString(),
  };
  return {
    ...state,
    settings: {
      ...state.settings,
      anchor: { lat, lng },
      placeName,
      postalCode,
      lastFix,
    },
  };
}

export function restoreSavedPlace(state: AppState): AppState {
  const fix = state.settings.lastFix;
  const country = state.settings.country;
  if (fix && fix.country === country && Number.isFinite(fix.lat) && Number.isFinite(fix.lng) && fix.source !== "region") {
    const aligned = alignedPlace(country, fix.placeName || state.settings.placeName, { lat: fix.lat, lng: fix.lng });
    const source = aligned.snapped ? "manual" : fix.source;
    if (
      state.settings.anchor?.lat === aligned.lat &&
      state.settings.anchor?.lng === aligned.lng &&
      state.settings.placeName === aligned.city &&
      fix.placeName === aligned.city &&
      fix.source === source &&
      fix.lat === aligned.lat &&
      fix.lng === aligned.lng
    ) {
      return state;
    }
    return rememberPlace(state, {
      lat: aligned.lat,
      lng: aligned.lng,
      accuracy: fix.accuracy,
      source,
      country,
      placeName: aligned.city || fix.placeName,
    });
  }
  const named = citiesFor(country).find((city) => city.city === state.settings.placeName);
  if (named && named.city !== placeFor(country).city) {
    if (state.settings.anchor?.lat === named.lat && state.settings.anchor?.lng === named.lng && state.settings.lastFix?.source === "manual") return state;
    return rememberPlace(state, {
      lat: named.lat,
      lng: named.lng,
      accuracy: null,
      source: "manual",
      country,
      placeName: named.city,
    });
  }
  if (fix && fix.country === country && fix.source === "region") {
    const placeName = fix.placeName || state.settings.placeName || placeFor(country).city;
    if (!state.settings.anchor && state.settings.placeName === placeName) return state;
    return { ...state, settings: { ...state.settings, anchor: null, placeName } };
  }
  if (state.settings.anchor && state.settings.placeName) return state;
  const place = placeFor(country);
  const remembered = rememberPlace(state, {
    lat: place.lat,
    lng: place.lng,
    accuracy: null,
    source: "region",
    country,
    placeName: place.city,
  });
  return { ...remembered, settings: { ...remembered.settings, anchor: null, placeName: place.city } };
}

export function setAnchor(state: AppState, anchor: { lat: number; lng: number } | null, placeName?: string): AppState {
  if (!anchor) {
    const fix = state.settings.lastFix;
    if (fix && fix.source !== "region" && fix.country === state.settings.country && Number.isFinite(fix.lat) && Number.isFinite(fix.lng)) {
      const aligned = alignedPlace(state.settings.country, fix.placeName || placeName || state.settings.placeName, { lat: fix.lat, lng: fix.lng });
      return rememberPlace(state, {
        lat: aligned.lat,
        lng: aligned.lng,
        accuracy: fix.accuracy,
        source: aligned.snapped ? "manual" : fix.source,
        country: state.settings.country,
        placeName: aligned.city || fix.placeName,
      });
    }
    const named = citiesFor(state.settings.country).find((city) => city.city === (placeName || state.settings.placeName));
    const place = named ?? placeFor(state.settings.country);
    const remembered = rememberPlace(state, {
      lat: place.lat,
      lng: place.lng,
      accuracy: null,
      source: named ? "manual" : "region",
      country: state.settings.country,
      placeName: place.city,
    });
    if (!named) return { ...remembered, settings: { ...remembered.settings, anchor: null, placeName: place.city } };
    return remembered;
  }
  return rememberPlace(state, { lat: anchor.lat, lng: anchor.lng, source: "manual", placeName, accuracy: null });
}

export function setUnitSystem(state: AppState, unitSystem: AppState["settings"]["unitSystem"]): AppState {
  return { ...state, settings: { ...state.settings, unitSystem } };
}

export function setLanguage(state: AppState, language: string): AppState {
  return { ...state, settings: { ...state.settings, language, languageSet: true } };
}

export function currencyFollowsCountry(state: AppState) {
  if (state.settings.currencyChosen === true) return false;
  if (state.settings.currencyChosen === false) return true;
  return state.settings.fresh === true && state.settings.onboarded !== true;
}

/** Manual country pick. Currency follows the country only until the person chooses a currency. */
export function chooseCountry(state: AppState, countryId: string): AppState {
  const found = REGIONS.flatMap((region) =>
    region.countries.map((country) => ({
      id: country.id,
      currency: country.currency,
      region: region.id,
      unitSystem: region.unitSystem,
    })),
  ).find((country) => country.id === countryId);
  if (!found) return state;
  const same = found.id === state.settings.country && found.region === state.settings.region;
  let next = currencyFollowsCountry(state) ? convertCurrency(state, found.currency) : state;
  const place = placeFor(found.id);
  const keepFix = next.settings.lastFix?.country === found.id && next.settings.lastFix.source !== "region";
  const catalog = storesFor(found.region, found.id);
  const used = new Set<string>();
  for (const receipt of next.receipts) if (receipt.storeId) used.add(receipt.storeId);
  for (const item of next.list) if (item.targetStoreId) used.add(item.targetStoreId);
  for (const card of next.loyaltyCards) if (card.storeId) used.add(card.storeId);
  const kept = next.stores.filter((store) => !store.system || store.country === found.id || used.has(store.id));
  const preferred = new Set(catalog.filter((store) => next.stores.some((saved) => saved.id === store.id && saved.preferred)).map((store) => store.id));
  const seeded = catalog.map((store, index) => ({ ...store, preferred: preferred.size ? preferred.has(store.id) : index < 4 }));
  const known = new Set(kept.map((store) => store.id));
  const stores = locateStores([...kept, ...seeded.filter((store) => !known.has(store.id))], keepFix && next.settings.anchor ? { ...next.settings.anchor, city: next.settings.placeName } : place);
  if (same && next === state) {
    return { ...state, settings: { ...state.settings, regionSet: true } };
  }
  return {
    ...next,
    stores,
    settings: {
      ...next.settings,
      region: found.region,
      country: found.id,
      regionSet: true,
      unitSystem: state.settings.fresh ? found.unitSystem : state.settings.unitSystem,
      radiusMeters: radiusMetersOf(next.settings.radiusMeters),
      searchRadiusKm: radiusMetersOf(next.settings.radiusMeters) / 1000,
      anchor: keepFix ? next.settings.anchor : null,
      placeName: keepFix ? next.settings.placeName : place.city,
      postalCode: keepFix ? next.settings.postalCode || "" : "",
      lastFix: keepFix
        ? next.settings.lastFix
        : {
            lat: place.lat,
            lng: place.lng,
            accuracy: null,
            source: "region",
            country: found.id,
            placeName: place.city,
            at: new Date().toISOString(),
          },
    },
  };
}

export function setNotify(state: AppState, notify: boolean): AppState {
  return { ...state, settings: { ...state.settings, notify } };
}

export function setTier(state: AppState, subscriptionTier: AppState["settings"]["subscriptionTier"]): AppState {
  return { ...state, settings: { ...state.settings, subscriptionTier } };
}

export function setHouseholdName(state: AppState, householdName: string): AppState {
  const trimmed = householdName.trim();
  const fallback = translate(getLanguage(), "set.householdDefault");
  const stored = !trimmed || trimmed === "My household" || trimmed === fallback ? "My household" : trimmed;
  return { ...state, settings: { ...state.settings, householdName: stored } };
}

export function acceptPrivacy(state: AppState, at = new Date().toISOString()): AppState {
  return {
    ...state,
    settings: {
      ...state.settings,
      privacyConsentAccepted: true,
      privacyConsentVersion: PRIVACY_VERSION,
      privacyConsentTimestamp: at,
    },
  };
}

export type ConsentChoice = { geo: boolean; cookies: boolean; data: boolean };

export function setConsents(state: AppState, choice: ConsentChoice, at = new Date().toISOString()): AppState {
  return {
    ...state,
    settings: {
      ...state.settings,
      privacyConsentAccepted: true,
      privacyConsentVersion: PRIVACY_VERSION,
      privacyConsentTimestamp: state.settings.privacyConsentTimestamp || at,
      consentGeo: choice.geo,
      consentGeoAt: at,
      consentCookies: choice.cookies,
      consentCookiesAt: choice.cookies ? state.settings.consentCookiesAt || at : null,
      consentData: choice.data,
      consentDataAt: choice.data ? state.settings.consentDataAt || at : null,
    },
  };
}

export function applyBilling(
  state: AppState,
  patch: {
    tier: AppState["settings"]["subscriptionTier"];
    interval: AppState["settings"]["subscriptionInterval"];
    periodEnd: string | null;
    status: AppState["settings"]["subscriptionStatus"];
  },
): AppState {
  return {
    ...state,
    settings: {
      ...state.settings,
      subscriptionTier: patch.tier,
      subscriptionInterval: patch.interval,
      subscriptionPeriodEnd: patch.periodEnd,
      subscriptionStatus: patch.status,
      householdView: isPro({ ...state.settings, subscriptionTier: patch.tier, subscriptionPeriodEnd: patch.periodEnd, subscriptionInterval: patch.interval })
        ? state.settings.householdView
        : false,
    },
  };
}

export function atCardLimit(state: AppState, kind: "loyalty" | "bank") {
  if (isPro(state.settings)) return false;
  if (kind === "loyalty") return state.loyaltyCards.length >= FREE_LOYALTY_LIMIT;
  return state.bankCards.length >= FREE_BANK_LIMIT;
}

function touch(state: AppState): AppState {
  return { ...state, settings: { ...state.settings, fresh: false } };
}

function measureOf(unit: Unit): Measure {
  return measureOfUnit(unit);
}

function plannedUnit(item: ListItem, product?: Product, quickUnit?: Unit): Unit {
  return asStockUnit(item.unit) ?? product?.unit ?? asStockUnit(quickUnit) ?? "pcs";
}

export function matchPlannedItem(
  list: ListItem[],
  input: { catalogId?: string; productId?: string; customName?: string },
) {
  const key = input.customName?.trim().toLowerCase();
  const hits = list.filter((item) =>
    (input.catalogId && item.catalogId === input.catalogId)
    || (input.productId && item.productId === input.productId)
    || (key && item.customName?.trim().toLowerCase() === key),
  );
  return hits.find((item) => !item.separate) ?? hits[0];
}

export function addMoreToLine(state: AppState, id: string, quantity: number, unit?: Unit): AppState | null {
  const item = state.list.find((entry) => entry.id === id);
  if (!item) return null;
  const into = item.unit ?? unit ?? "pcs";
  const extra = combineQty(quantity, unit ?? into, into);
  if (extra == null) return null;
  const next = Math.round((item.quantity + extra) * 1000) / 1000;
  if (!Number.isFinite(next) || next <= 0) return null;
  return updateListItem(state, id, { quantity: next });
}

export function addToList(
  state: AppState,
  input: {
    productId?: string;
    customName?: string;
    quantity: number;
    paidUnit: number;
    regularUnit?: number | null;
    storeId?: string;
    reason: ListItem["reason"];
    priceUnset?: boolean;
    unit?: Unit;
    categoryId?: string;
    categoryLabel?: string;
    catalogId?: string;
    party?: ListItem["party"];
    stop?: ListItem["stop"];
    /** Leave an existing planned line as it is instead of adding another copy. */
    skipIfPresent?: boolean;
    /** Keep this line apart from the same product, for another variety. */
    asSeparate?: boolean;
  },
): AppState {
  const parsed = input.customName && !input.unit ? parseNamedAmount(input.customName) : null;
  const rawName = (parsed?.name || input.customName)?.trim();
  const rawQty = parsed?.quantity ?? input.quantity;
  const quantity = Number.isFinite(rawQty) && rawQty > 0 ? Math.max(0.01, round2(rawQty)) : 1;
  const currency = state.settings.currency;
  const money = (value: number) => fromMinor(toMinor(value, currency), currency);
  const named = !input.catalogId && !input.productId && rawName && !isPlaceholderName(rawName) ? matchQuickName(rawName) : undefined;
  const product = input.productId ? state.products.find((entry) => entry.id === input.productId) : undefined;
  const quick = (input.catalogId ? quickItem(input.catalogId) : undefined)
    ?? named
    ?? (!product && input.productId ? quickByProductId(input.productId) : undefined);
  const catalogId = input.catalogId ?? named?.id ?? (!product ? quick?.id : undefined);
  const productId = input.productId ?? named?.productId ?? quick?.productId;
  const customName = !isPlaceholderName(rawName)
    ? rawName
    : (product?.name?.trim() || (quick ? catalogCanonicalName(quick.id) : undefined));
  if (isPlaceholderName(customName) && !productId && !catalogId) return state;
  const categoryId = input.categoryId === "return" || input.categoryId === "deposit"
    ? input.categoryId
    : catalogCategory(categoryForNamedLine({
        catalogId,
        productId,
        categoryId: input.categoryId ?? named?.categoryId ?? quick?.categoryId,
        customName,
      }, product?.categoryId, customName ?? ""));
  const unit = input.unit ?? parsed?.unit ?? named?.unit ?? quick?.unit ?? (customName ? inferUnit(customName) : undefined);
  const probe: CartRef = {
    customName,
    productId,
    catalogId,
    storeId: input.storeId,
    unit,
  };
  const existing = input.asSeparate ? undefined : state.list.find((item) => !item.separate && isInCart({ ...state, list: [item] }, probe, false, true));
  if (existing && input.skipIfPresent) return state;
  if (existing) {
    const incomingUnit = unit ?? existing.unit ?? "pcs";
    const keptUnit = existing.unit ?? incomingUnit;
    const retargeted = retargetMeasure(
      { quantity, unit: incomingUnit, paidUnit: input.paidUnit, regularUnit: input.regularUnit ?? null },
      keptUnit,
    );
    const nextQty = retargeted.quantity;
    const mergedQty = Math.round((existing.quantity + nextQty) * 1000) / 1000;
    const mergedPaid = retargeted.converted ? (retargeted.paidUnit ?? input.paidUnit) : money(input.paidUnit);
    const mergedRegular = input.regularUnit === undefined
      ? undefined
      : input.regularUnit == null
        ? null
        : retargeted.converted
          ? retargeted.regularUnit
          : money(input.regularUnit);
    return touch({
      ...state,
      list: state.list.map((item) =>
        item.id === existing.id
          ? {
              ...item,
              quantity: Number.isFinite(mergedQty) && mergedQty > 0 ? mergedQty : item.quantity,
              paidUnit: input.priceUnset ? item.paidUnit : mergedPaid,
              priceUnset: input.priceUnset ? item.priceUnset : false,
              regularUnit: mergedRegular === undefined ? item.regularUnit : mergedRegular,
              targetStoreId: input.storeId ?? item.targetStoreId,
              unit: keptUnit,
              categoryId: categoryId ?? item.categoryId,
              categoryLabel: input.categoryLabel ?? item.categoryLabel,
              catalogId: catalogId ?? item.catalogId,
              party: input.party ?? item.party,
              stop: input.stop ?? item.stop,
              reason: input.reason === "discount" ? "discount" : item.reason,
              inCart: true,
            }
          : item,
      ),
    });
  }
  const item: ListItem = {
    id: uid("li"),
    productId,
    customName,
    quantity: round2(quantity),
    paidUnit: input.priceUnset ? 0 : money(Math.max(0, input.paidUnit)),
    priceUnset: input.priceUnset || undefined,
    regularUnit: input.regularUnit == null ? null : money(input.regularUnit),
    targetStoreId: input.storeId,
    unit,
    categoryId,
    categoryLabel: input.categoryLabel,
    catalogId,
    separate: input.asSeparate || undefined,
    party: input.party,
    stop: input.stop,
    inCart: true,
    checked: false,
    reason: input.reason,
  };
  return touch({ ...state, list: [...state.list, item] });
}

function dealStoreId(state: AppState, storeId?: string, storeName?: string) {
  const id = storeId?.trim() ?? "";
  if (id && !id.startsWith("area:")) return id;
  const name = storeName?.trim() ?? "";
  if (!name) return undefined;
  const key = chainKey(name);
  return state.stores.find((store) => chainKey(store.name) === key)?.id;
}

export type AddToCartInput = CartRef & {
  quantity: number;
  paidMinor?: number | null;
  regularMinor?: number | null;
  priceUnset?: boolean;
  reason: ListItem["reason"];
  categoryId?: string;
  categoryLabel?: string;
  party?: ListItem["party"];
  stop?: ListItem["stop"];
  asSeparate?: boolean;
};

function wholeMinor(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.max(0, Math.round(value));
}

function asUnit(value?: string): Unit | undefined {
  return asStockUnit(value);
}

/** Adds or merges a planned line. Prices enter as whole minor units. */
export function addToCart(state: AppState, input: AddToCartInput): AppState {
  const currency = state.settings.currency;
  const paidMinor = wholeMinor(input.paidMinor);
  const regularMinor = wholeMinor(input.regularMinor);
  const priceUnset = Boolean(input.priceUnset) || paidMinor == null;
  return addToList(state, {
    productId: input.productId,
    catalogId: input.catalogId,
    customName: input.customName,
    quantity: input.quantity,
    paidUnit: paidMinor != null && !priceUnset ? fromMinor(paidMinor, currency) : 0,
    priceUnset,
    regularUnit: regularMinor != null ? fromMinor(regularMinor, currency) : input.regularMinor === null ? null : undefined,
    storeId: dealStoreId(state, input.storeId, input.storeName),
    reason: input.reason,
    unit: asUnit(input.unit),
    categoryId: input.categoryId,
    categoryLabel: input.categoryLabel,
    party: input.party,
    stop: input.stop,
    asSeparate: input.asSeparate,
  });
}

/** Adds a priced deal to the planned cart. Money stays in whole minor units until the stored major amount. */
export function addDealToCart(
  state: AppState,
  input: {
    productId: string;
    storeId?: string;
    storeName?: string;
    unit?: Unit;
    paidMinor: number;
    regularMinor?: number | null;
    customName?: string;
    quantity?: number;
  },
): AppState {
  const productId = input.productId.trim();
  if (!productId) return state;
  const currency = state.settings.currency;
  const paidMinor = Number.isFinite(input.paidMinor) && input.paidMinor > 0 ? Math.round(input.paidMinor) : 0;
  const regularMinor =
    input.regularMinor != null && Number.isFinite(input.regularMinor) && input.regularMinor > 0 ? Math.round(input.regularMinor) : null;
  const product = state.products.find((entry) => entry.id === productId);
  const quick = product ? undefined : quickByProductId(productId);
  const named = input.customName?.trim();
  return addToList(state, {
    productId,
    catalogId: product?.catalogId ?? quick?.id,
    customName: named || undefined,
    quantity: input.quantity && Number.isFinite(input.quantity) && input.quantity > 0 ? input.quantity : 1,
    paidUnit: paidMinor > 0 ? fromMinor(paidMinor, currency) : 0,
    priceUnset: paidMinor <= 0,
    regularUnit: regularMinor != null ? fromMinor(regularMinor, currency) : null,
    storeId: dealStoreId(state, input.storeId, input.storeName),
    reason: "discount",
    unit: input.unit ?? product?.unit ?? quick?.unit,
    categoryId: categoryForLine({ productId, catalogId: product?.catalogId ?? quick?.id }, product?.categoryId),
  });
}

export function updateListItem(state: AppState, id: string, patch: Partial<ListItem>): AppState {
  return touch({
    ...state,
    list: state.list.map((item) => {
      if (item.id !== id) return item;
      const nextUnit = patch.unit ?? item.unit;
      if (patch.unit && item.unit && patch.unit !== item.unit) {
        const converted = retargetMeasure(
          { quantity: item.quantity, unit: item.unit, paidUnit: item.paidUnit, regularUnit: item.regularUnit },
          patch.unit,
        );
        const quantity = patch.quantity != null && patch.quantity !== item.quantity ? patch.quantity : converted.quantity;
        return {
          ...item,
          ...patch,
          id: item.id,
          unit: nextUnit,
          quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : converted.quantity,
          paidUnit: patch.paidUnit ?? converted.paidUnit ?? item.paidUnit,
          regularUnit: patch.regularUnit === undefined ? converted.regularUnit : patch.regularUnit,
        };
      }
      return { ...item, ...patch, id: item.id };
    }),
  });
}

export function clearPlannedList(state: AppState): AppState {
  if (!state.list.length) return state;
  return touch({ ...state, list: [] });
}

export function removeListItem(state: AppState, id: string): AppState {
  return touch({ ...state, list: state.list.filter((item) => item.id !== id) });
}

export function toggleChecked(state: AppState, id: string): AppState {
  return {
    ...state,
    list: state.list.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)),
  };
}

export function checkAll(state: AppState, checked: boolean): AppState {
  return { ...state, list: state.list.map((item) => ({ ...item, checked })) };
}

function ensureProduct(
  state: AppState,
  input: {
    name: string;
    categoryId: string;
    unit: Unit;
    measure: Measure;
    unitVolume: number;
    barcode?: string;
    productId?: string;
    catalogId?: string;
  },
): { state: AppState; product: Product } {
  if (input.productId) {
    const found = state.products.find((product) => product.id === input.productId);
    if (found) return { state, product: found };
  }
  if (input.catalogId) {
    const byCatalog = state.products.find((product) => product.catalogId === input.catalogId);
    if (byCatalog) return { state, product: byCatalog };
  }
  const normalized = normalizeName(input.name);
  const byName = state.products.find((product) => product.normalizedName === normalized || normalizeName(localizedProductName(product)) === normalized);
  if (byName) return { state, product: byName };
  const byBarcode = input.barcode ? state.products.find((product) => product.barcode === input.barcode) : undefined;
  if (byBarcode) return { state, product: byBarcode };
  const product: Product = {
    id: uid("prd"),
    name: input.name.trim(),
    normalizedName: normalized,
    barcode: input.barcode,
    categoryId: input.categoryId,
    unit: input.unit,
    measure: input.measure,
    unitVolume: input.unitVolume > 0 ? input.unitVolume : 1,
    tracked: true,
    cycleBias: 1,
    depletedAt: null,
    lowHiddenAt: null,
    lowPostponedUntil: null,
    catalogId: input.catalogId,
  };
  return { state: { ...state, products: [...state.products, product] }, product };
}

function restockProduct(product: Product, line: PurchaseLine): Product {
  return {
    ...product,
    tracked: true,
    depletedAt: null,
    lowHiddenAt: null,
    lowPostponedUntil: null,
    stockRemoved: false,
    unit: line.unit || product.unit,
    measure: measureOf(line.unit || product.unit),
    categoryId: line.categoryId || product.categoryId,
    unitVolume: line.unitVolume > 0 ? line.unitVolume : product.unitVolume || 1,
    catalogId: product.catalogId || line.catalogId,
    barcode: product.barcode || line.barcode,
  };
}

function resolvePurchaseLine(line: PurchaseLine, currency: CurrencyCode): PurchaseLine {
  const named = line.catalogId ? undefined : matchQuickName(line.name);
  const quick = (line.catalogId ? quickItem(line.catalogId) : undefined) ?? named;
  const productId = line.productId || quick?.productId;
  const catalogId = quick?.id ?? line.catalogId;
  const unit = asStockUnit(line.unit) ?? asStockUnit(quick?.unit) ?? "pcs";
  const paid = Number.isFinite(line.paidUnit) ? fromCents(toCents(Math.max(0, line.paidUnit), currency), currency) : 0;
  const name = line.name.trim() || (quick ? catalogCanonicalName(quick.id) : "");
  return {
    ...line,
    name,
    catalogId,
    productId,
    categoryId: categoryForLine({ catalogId, productId, categoryId: line.categoryId || quick?.categoryId }),
    unit,
    measure: measureOf(unit),
    unitVolume: line.unitVolume > 0 ? line.unitVolume : 1,
    quantity: Number.isFinite(line.quantity) ? Math.max(0, line.quantity) : 0,
    paidUnit: paid,
    regularUnit: line.regularUnit != null && Number.isFinite(line.regularUnit) ? fromCents(toCents(line.regularUnit, currency), currency) : null,
  };
}

export type PurchaseLine = {
  name: string;
  categoryId: string;
  quantity: number;
  unit: Unit;
  measure: Measure;
  unitVolume: number;
  paidUnit: number;
  regularUnit: number | null;
  promo: boolean;
  barcode?: string;
  productId?: string;
  catalogId?: string;
  party?: ListItem["party"];
};

export function commitPurchase(
  state: AppState,
  input: {
    storeId: string;
    bankCardId: string | null;
    purchasedAt: string;
    currency: CurrencyCode;
    exchangeRateToBase: number;
    taxAmount: number;
    lines: PurchaseLine[];
  },
): AppState {
  let next = state;
  const items: ReceiptItem[] = [];
  for (const raw of input.lines) {
    const line = resolvePurchaseLine(raw, input.currency);
    if (!line.name.trim() || !(line.quantity > 0)) continue;
    const created = ensureProduct(next, line);
    const regular = line.promo && line.regularUnit == null ? null : line.regularUnit;
    const saved = lineSaved(line.paidUnit, line.promo ? regular ?? line.paidUnit : regular, line.quantity, input.currency);
    items.push({
      id: uid("ri"),
      productId: created.product.id,
      quantity: line.quantity,
      unit: line.unit,
      unitVolume: line.unitVolume,
      regularUnit: line.promo ? (line.regularUnit ?? line.paidUnit) : line.regularUnit,
      paidUnit: line.paidUnit,
      saved: line.promo ? lineSaved(line.paidUnit, line.regularUnit ?? line.paidUnit, line.quantity, input.currency) : saved,
      promo: line.promo || saved > 0,
      party: line.party,
    });
    next = {
      ...created.state,
      products: created.state.products.map((product) => (product.id === created.product.id ? restockProduct(product, line) : product)),
    };
  }
  if (!items.length) return state;
  return touch({
    ...next,
    receipts: [
      ...next.receipts,
      {
        id: uid("rc"),
        storeId: input.storeId,
        bankCardId: input.bankCardId,
        purchasedAt: input.purchasedAt,
        currency: input.currency,
        baseCurrency: next.settings.currency,
        exchangeRateToBase: input.currency === next.settings.currency ? 1 : input.exchangeRateToBase,
        taxAmount: fromCents(toCents(Math.max(0, Number.isFinite(input.taxAmount) ? input.taxAmount : 0), input.currency), input.currency),
        items,
      },
    ],
  });
}

function localizedProductName(product: Product) {
  const key = `item.${product.id}`;
  const label = translate(getLanguage(), key);
  return label === key ? product.name : label;
}

export function buyPlannedItem(state: AppState, id: string): AppState {
  const item = state.list.find((entry) => entry.id === id);
  if (!item) return state;
  if (item.categoryId === "return" || item.categoryId === "deposit") {
    const amount = item.priceUnset || !Number.isFinite(item.paidUnit) ? 0 : fromCents(lineCents(item.paidUnit, item.quantity, state.settings.currency), state.settings.currency);
    const credited = amount > 0
      ? addLedgerEntry(state, {
          entryType: "REFUND",
          netAmount: amount,
          categoryId: item.categoryId === "deposit" ? "groceries" : "personal",
          note: item.customName?.trim() || item.categoryId,
        })
      : state;
    return { ...credited, list: credited.list.filter((entry) => entry.id !== id) };
  }
  const quick = item.catalogId ? quickItem(item.catalogId) : undefined;
  const productId = item.productId ?? quick?.productId;
  const product = productId ? state.products.find((entry) => entry.id === productId) : undefined;
  const unit = plannedUnit(item, product, quick?.unit);
  const quantity = Number.isFinite(item.quantity) ? round2(item.quantity) : 0;
  if (!(quantity > 0)) return state;
  const paid = item.priceUnset || !Number.isFinite(item.paidUnit) ? 0 : round2(Math.max(0, item.paidUnit));
  const name = item.catalogId ? catalogCanonicalName(item.catalogId) : (product?.name ?? item.customName?.trim() ?? "");
  if (!name.trim()) return state;
  const line: PurchaseLine = {
    name,
    categoryId: categoryForLine(item, product?.categoryId),
    quantity,
    unit,
    measure: measureOf(unit),
    unitVolume: product?.unitVolume && product.unitVolume > 0 ? product.unitVolume : 1,
    paidUnit: paid,
    regularUnit: item.regularUnit != null && Number.isFinite(item.regularUnit) ? round2(item.regularUnit) : null,
    promo: item.regularUnit != null && Number.isFinite(item.regularUnit) && item.regularUnit > paid,
    barcode: product?.barcode,
    productId,
    catalogId: item.catalogId,
    party: item.party,
  };
  const next = commitPurchase(state, {
    storeId: item.targetStoreId || state.stores[0]?.id || "store",
    bankCardId: null,
    purchasedAt: new Date().toISOString(),
    currency: state.settings.currency,
    exchangeRateToBase: 1,
    taxAmount: 0,
    lines: [line],
  });
  if (next === state) return state;
  return { ...next, list: next.list.filter((entry) => entry.id !== id) };
}

export function checkout(
  state: AppState,
  input: { storeId: string; bankCardId: string | null; taxRate: number },
): AppState {
  const chosen = state.list.filter((item) => item.checked);
  if (!chosen.length) return state;
  const returns = chosen.filter((item) => item.categoryId === "return" || item.categoryId === "deposit");
  const goods = chosen.filter((item) => item.categoryId !== "return" && item.categoryId !== "deposit");
  let credited = state;
  for (const item of returns) {
    const amount = item.priceUnset || !Number.isFinite(item.paidUnit) ? 0 : fromCents(lineCents(item.paidUnit, item.quantity, state.settings.currency), state.settings.currency);
    if (amount <= 0) continue;
    credited = addLedgerEntry(credited, {
      entryType: "REFUND",
      netAmount: amount,
      categoryId: item.categoryId === "deposit" ? "groceries" : "personal",
      note: item.customName?.trim() || item.categoryId,
    });
  }
  if (!goods.length) {
    const checkedIds = new Set(chosen.map((item) => item.id));
    return { ...credited, list: credited.list.filter((item) => !checkedIds.has(item.id)) };
  }
  const groups = new Map<string, PurchaseLine[]>();
  for (const item of goods) {
    const quick = item.catalogId ? quickItem(item.catalogId) : undefined;
    const productId = item.productId ?? quick?.productId;
    const product = productId ? state.products.find((entry) => entry.id === productId) : undefined;
    const unit = plannedUnit(item, product, quick?.unit);
    const paid = item.priceUnset || !Number.isFinite(item.paidUnit) ? 0 : round2(Math.max(0, item.paidUnit));
    const line: PurchaseLine = {
      name: item.catalogId ? catalogCanonicalName(item.catalogId) : (product?.name ?? item.customName?.trim() ?? ""),
      categoryId: categoryForLine(item, product?.categoryId),
      quantity: Number.isFinite(item.quantity) ? item.quantity : 0,
      unit,
      measure: measureOf(unit),
      unitVolume: product?.unitVolume ?? 1,
      paidUnit: paid,
      regularUnit: item.regularUnit != null && Number.isFinite(item.regularUnit) ? item.regularUnit : null,
      promo: item.regularUnit != null && Number.isFinite(item.regularUnit) && item.regularUnit > paid,
      barcode: product?.barcode,
      productId,
      catalogId: item.catalogId,
      party: item.party,
    };
    const shop = item.targetStoreId || input.storeId;
    groups.set(shop, [...(groups.get(shop) ?? []), line]);
  }
  const subtotal = fromCents(goods.reduce((sum, item) => sum + (item.priceUnset || !Number.isFinite(item.paidUnit) ? 0 : lineCents(item.paidUnit, item.quantity, state.settings.currency)), 0), state.settings.currency);
  const taxAmount = round2(subtotal * Math.max(0, input.taxRate));
  const purchasedAt = new Date().toISOString();
  let next = credited;
  let taxLeft = taxAmount;
  const entries = [...groups.entries()];
  entries.forEach(([storeId, lines], index) => {
    const part = fromCents(lines.reduce((sum, line) => sum + lineCents(line.paidUnit, line.quantity, state.settings.currency), 0), state.settings.currency);
    const share = index === entries.length - 1 ? taxLeft : round2(subtotal > 0 ? taxAmount * (part / subtotal) : 0);
    taxLeft = round2(taxLeft - share);
    next = commitPurchase(next, {
      storeId,
      bankCardId: input.bankCardId,
      purchasedAt,
      currency: state.settings.currency,
      exchangeRateToBase: 1,
      taxAmount: Math.max(0, share),
      lines,
    });
  });
  if (next === state) return state;
  const checkedIds = new Set(chosen.map((item) => item.id));
  return { ...next, list: next.list.filter((item) => !checkedIds.has(item.id)) };
}

function payableChecked(item: ListItem) {
  return Boolean(
    item.checked &&
      !item.leaveOut &&
      !item.priceUnset &&
      Number.isFinite(item.paidUnit) &&
      item.paidUnit >= 0 &&
      Number.isFinite(item.quantity) &&
      item.quantity > 0,
  );
}

function majorUnit(value: number, currency: CurrencyCode) {
  if (!Number.isFinite(value) || value < 0) return 0;
  return fromCents(toCents(value, currency), currency);
}

/** Checked priced lines become a receipt. Unchecked lines and lines without a price stay in the cart. */
export function payCheckedCart(state: AppState): AppState {
  const payable = state.list.filter(payableChecked);
  if (!payable.length) return state;
  const currency = state.settings.currency;
  const fallbackStore =
    payable.find((item) => item.targetStoreId)?.targetStoreId ||
    state.stores.find((store) => store.preferred)?.id ||
    state.stores[0]?.id ||
    "store";
  const recorded = new Set<string>();
  let next = state;
  for (const item of payable) {
    if (item.categoryId !== "return" && item.categoryId !== "deposit") continue;
    const cents = lineCents(item.paidUnit, item.quantity, currency);
    if (!Number.isFinite(cents) || cents <= 0) continue;
    const credited = addLedgerEntry(next, {
      entryType: "REFUND",
      netAmount: fromCents(cents, currency),
      categoryId: item.categoryId === "deposit" ? "groceries" : "personal",
      note: item.customName?.trim() || item.categoryId,
    });
    if (credited === next) continue;
    next = credited;
    recorded.add(item.id);
  }
  const groups = new Map<string, { ids: string[]; lines: PurchaseLine[] }>();
  for (const item of payable) {
    if (item.categoryId === "return" || item.categoryId === "deposit") continue;
    const quick = item.catalogId ? quickItem(item.catalogId) : undefined;
    const productId = item.productId ?? quick?.productId;
    const product = productId ? state.products.find((entry) => entry.id === productId) : undefined;
    const unit = plannedUnit(item, product, quick?.unit);
    const paid = majorUnit(item.paidUnit, currency);
    const regular = item.regularUnit != null && Number.isFinite(item.regularUnit) ? majorUnit(item.regularUnit, currency) : null;
    const name = item.catalogId ? catalogCanonicalName(item.catalogId) : (product?.name ?? item.customName?.trim() ?? "");
    if (!name.trim()) continue;
    const line: PurchaseLine = {
      name,
      categoryId: categoryForLine(item, product?.categoryId),
      quantity: item.quantity,
      unit,
      measure: measureOf(unit),
      unitVolume: product?.unitVolume && product.unitVolume > 0 ? product.unitVolume : 1,
      paidUnit: paid,
      regularUnit: regular,
      promo: regular != null && regular > paid,
      barcode: product?.barcode,
      productId,
      catalogId: item.catalogId,
      party: item.party,
    };
    const shop = item.targetStoreId || fallbackStore;
    const group = groups.get(shop) ?? { ids: [], lines: [] };
    group.ids.push(item.id);
    group.lines.push(line);
    groups.set(shop, group);
  }
  const purchasedAt = new Date().toISOString();
  for (const [storeId, group] of groups) {
    const committed = commitPurchase(next, {
      storeId,
      bankCardId: null,
      purchasedAt,
      currency,
      exchangeRateToBase: 1,
      taxAmount: 0,
      lines: group.lines,
    });
    if (committed === next) continue;
    next = committed;
    for (const id of group.ids) recorded.add(id);
  }
  if (!recorded.size) return state;
  return { ...next, list: next.list.filter((item) => !recorded.has(item.id)) };
}

/** Records planned lines included in this payment, once. Unchecked lines stay on the plan. */
export function payPlannedCart(state: AppState): AppState {
  const payable = state.list.filter((item) => !item.leaveOut);
  if (!payable.length) return state;
  const ids = new Set(payable.map((item) => item.id));
  const primed = {
    ...state,
    list: state.list.map((item) => ({ ...item, checked: ids.has(item.id) })),
  };
  const storeId = payable.find((item) => item.targetStoreId)?.targetStoreId || state.stores.find((store) => store.preferred)?.id || state.stores[0]?.id || "store";
  const next = checkout(primed, { storeId, bankCardId: null, taxRate: 0 });
  return next === primed ? state : next;
}

export function markFinished(state: AppState, productId: string, now: number): AppState {
  return {
    ...state,
    products: state.products.map((product) =>
      product.id === productId
        ? { ...product, tracked: true, depletedAt: new Date(now).toISOString(), cycleBias: clamp(product.cycleBias * 0.75, 0.4, 2.5) }
        : product,
    ),
  };
}

export function markPlenty(state: AppState, productId: string): AppState {
  return {
    ...state,
    products: state.products.map((product) =>
      product.id === productId
        ? { ...product, tracked: true, depletedAt: null, lowHiddenAt: null, lowPostponedUntil: null, cycleBias: clamp(product.cycleBias * 1.25, 0.4, 2.5) }
        : product,
    ),
  };
}

export function hideRunningLow(state: AppState, productId: string, now = Date.now()): AppState {
  return {
    ...state,
    products: state.products.map((product) =>
      product.id === productId ? { ...product, lowHiddenAt: new Date(now).toISOString() } : product,
    ),
  };
}

const LOW_POSTPONE_MS = 3 * 24 * 60 * 60 * 1000;

/** Hides the running-low reminder until later. Receipts, fact, and free money stay unchanged. */
export function postponeRunningLow(state: AppState, productId: string, now = Date.now(), ms = LOW_POSTPONE_MS): AppState {
  const until = new Date(now + Math.max(ms, 0)).toISOString();
  return {
    ...state,
    products: state.products.map((product) =>
      product.id === productId ? { ...product, lowPostponedUntil: until } : product,
    ),
  };
}

/** Removes planned cart lines for this product. Receipts and fact stay unchanged. */
export function removeProductFromCart(state: AppState, productId: string): AppState {
  const product = state.products.find((entry) => entry.id === productId);
  if (!product) return state;
  const matches = cartItemsMatching(state, { productId: product.id, catalogId: product.catalogId, customName: product.name }, true, true);
  if (!matches.length) return state;
  const ids = new Set(matches.map((item) => item.id));
  return touch({ ...state, list: state.list.filter((item) => !ids.has(item.id)) });
}

/** Drops the stock card and any duplicate with the same itemKey. Receipts and totals stay. */
export function removeStockProduct(state: AppState, productId: string): AppState {
  const product = state.products.find((entry) => entry.id === productId);
  if (!product || product.stockRemoved) return state;
  const key = stockIdentityKey(state, product);
  return touch({
    ...state,
    products: state.products.map((entry) =>
      entry.id === productId || stockIdentityKey(state, entry) === key ? { ...entry, stockRemoved: true } : entry,
    ),
  });
}

export function setTracked(state: AppState, productId: string, tracked: boolean): AppState {
  return {
    ...state,
    products: state.products.map((product) =>
      product.id === productId ? { ...product, tracked, depletedAt: tracked ? product.depletedAt : null } : product,
    ),
  };
}

export function mergeProducts(state: AppState, keepId: string, dropId: string): AppState {
  if (keepId === dropId) return state;
  const keep = state.products.find((product) => product.id === keepId);
  const drop = state.products.find((product) => product.id === dropId);
  if (!keep || !drop) return state;
  return touch({
    ...state,
    products: state.products.filter((product) => product.id !== dropId),
    receipts: state.receipts.map((receipt) => ({
      ...receipt,
      items: receipt.items.map((item) => (item.productId === dropId ? { ...item, productId: keepId } : item)),
    })),
    list: state.list.map((item) => (item.productId === dropId ? { ...item, productId: keepId, customName: undefined } : item)),
  });
}

export function addLoyalty(state: AppState, input: Omit<LoyaltyCard, "id" | "createdAt">): AppState {
  const card: LoyaltyCard = { ...input, id: uid("loy"), createdAt: new Date().toISOString(), number: input.number.trim() };
  return touch({ ...state, loyaltyCards: [card, ...state.loyaltyCards] });
}

export function removeLoyalty(state: AppState, id: string): AppState {
  return { ...state, loyaltyCards: state.loyaltyCards.filter((card) => card.id !== id) };
}

export function addBank(state: AppState, input: Omit<BankCard, "id" | "createdAt">): AppState {
  const lastFour = input.lastFour.replace(/\D/g, "").slice(-4);
  const card: BankCard = { ...input, lastFour, id: uid("bank"), createdAt: new Date().toISOString() };
  return touch({ ...state, bankCards: [card, ...state.bankCards] });
}

export function removeBank(state: AppState, id: string): AppState {
  return {
    ...state,
    bankCards: state.bankCards.filter((card) => card.id !== id),
    receipts: state.receipts.map((receipt) => (receipt.bankCardId === id ? { ...receipt, bankCardId: null } : receipt)),
  };
}

export function addCoupon(
  state: AppState,
  input: { storeId: string | null; storeName: string; code: string; discount: string; expiresAt: string | null; notes: string; codeKind?: "qr" | "barcode" },
): AppState {
  const coupon: Coupon = {
    id: uid("cpn"),
    storeId: input.storeId,
    storeName: input.storeName.trim(),
    code: input.code.trim(),
    discount: input.discount.trim(),
    expiresAt: input.expiresAt,
    notes: input.notes.trim(),
    used: false,
    createdAt: new Date().toISOString(),
    ...(input.codeKind ? { codeKind: input.codeKind } : {}),
  };
  return touch({ ...state, coupons: [coupon, ...(state.coupons ?? [])] });
}

export function setCouponUsed(state: AppState, id: string, used: boolean): AppState {
  return touch({
    ...state,
    coupons: (state.coupons ?? []).map((coupon) => (coupon.id === id ? { ...coupon, used } : coupon)),
  });
}

export function removeCoupon(state: AppState, id: string): AppState {
  return touch({ ...state, coupons: (state.coupons ?? []).filter((coupon) => coupon.id !== id) });
}

export function couponIsActive(coupon: Coupon, today: string) {
  if (coupon.used) return false;
  return !coupon.expiresAt || coupon.expiresAt >= today;
}

export function couponsForStore(state: AppState, storeId: string, today: string) {
  const store = state.stores.find((item) => item.id === storeId);
  const name = store?.name.trim().toLowerCase() ?? "";
  return (state.coupons ?? []).filter((coupon) => {
    if (!couponIsActive(coupon, today)) return false;
    if (coupon.storeId) return coupon.storeId === storeId;
    return Boolean(name) && coupon.storeName.trim().toLowerCase() === name;
  });
}

export function addStore(
  state: AppState,
  input: { name: string; category: StoreCategory; tone: Tone; address?: string },
): AppState {
  const place = state.settings.anchor ?? placeFor(state.settings.country);
  const store: Store = {
    id: uid("store"),
    name: input.name.trim(),
    region: state.settings.region,
    country: state.settings.country,
    tone: input.tone,
    preferred: true,
    system: false,
    category: input.category,
    address: input.address?.trim() || undefined,
    lat: place.lat + (Math.random() - 0.5) * 0.02,
    lng: place.lng + (Math.random() - 0.5) * 0.02,
  };
  return touch({ ...state, stores: [...state.stores, store] });
}

export function togglePreferred(state: AppState, storeId: string): AppState {
  return {
    ...state,
    stores: state.stores.map((store) => (store.id === storeId ? { ...store, preferred: !store.preferred } : store)),
  };
}

export function removeStore(state: AppState, storeId: string): AppState {
  const store = state.stores.find((item) => item.id === storeId);
  if (!store || store.system) return state;
  return { ...state, stores: state.stores.filter((item) => item.id !== storeId) };
}

export function productByBarcode(state: AppState, code: string) {
  const digits = code.replace(/\D/g, "");
  return state.products.find((product) => product.barcode === code || product.barcode === digits);
}

export function regionDefaults(region: AppState["settings"]["region"], country?: string) {
  const info = regionById(region);
  const chosen = info.countries.find((item) => item.id === country) ?? info.countries[0]!;
  return {
    country: chosen.id,
    currency: chosen.currency,
    unitSystem: info.unitSystem,
    place: placeFor(chosen.id),
    stores: storesFor(region, chosen.id),
  };
}

export function blankCategories() {
  return CATEGORY_SEEDS.map((category) => ({ ...category }));
}

export const BARCODE_FORMATS: BarcodeFormat[] = ["EAN13", "EAN8", "CODE128", "CODE39", "QR", "AZTEC", "PDF417"];
export const PAY_NETWORKS: PayNetwork[] = ["VISA", "MASTERCARD", "AMEX", "INTERAC", "OTHER"];

export function addRecurringPayment(state: AppState, input: Omit<RecurringPayment, "id" | "createdAt">): AppState {
  const payment = sanitizeRecurringPayment(newRecurringPayment(input), state.settings.currency);
  if (!payment) return state;
  return { ...state, recurringPayments: [...(state.recurringPayments ?? []), payment] };
}

export function addBillCategory(state: AppState, name: string): AppState {
  const trimmed = name.trim().slice(0, 40);
  if (!trimmed) return state;
  const current = sanitizeBillCategories(state.billCategories);
  if (current.some((row) => row.name.toLowerCase() === trimmed.toLowerCase())) {
    return {
      ...state,
      billCategories: current.map((row) => (row.name.toLowerCase() === trimmed.toLowerCase() ? { ...row, hidden: false } : row)),
    };
  }
  return { ...state, billCategories: [...current, { id: uid("bc"), name: trimmed, hidden: false }].slice(0, 24) };
}

export function hideBillCategory(state: AppState, id: string, hidden = true): AppState {
  return {
    ...state,
    billCategories: sanitizeBillCategories(state.billCategories).map((row) => (row.id === id ? { ...row, hidden } : row)),
  };
}

export function removeBillCategory(state: AppState, id: string): AppState {
  return {
    ...state,
    billCategories: sanitizeBillCategories(state.billCategories).filter((row) => row.id !== id),
  };
}

function upsertFact(state: AppState, fact: RecurringFact): AppState {
  const rest = (state.recurringFacts ?? []).filter((row) => !(row.paymentId === fact.paymentId && row.periodKey === fact.periodKey));
  return { ...state, recurringFacts: [...rest, fact] };
}

export function markRecurringPaid(state: AppState, paymentId: string, periodKey: string, amountMinor: number): AppState {
  const payment = (state.recurringPayments ?? []).find((row) => row.id === paymentId);
  if (!payment || !parseDayKey(periodKey)) return state;
  const existing = (state.recurringFacts ?? []).find((row) => row.paymentId === paymentId && row.periodKey === periodKey);
  if (existing?.status === "paid") return state;
  const minor = Number.isFinite(amountMinor) ? Math.max(0, Math.round(amountMinor)) : 0;
  if (!payment.isVariableAmount && minor <= 0 && payment.amountMinor <= 0) return state;
  if (payment.isVariableAmount && minor <= 0) return state;
  const paidMinor = payment.isVariableAmount ? minor : payment.amountMinor;
  let next = upsertFact(state, {
    id: uid("billfact"),
    paymentId,
    periodKey,
    amountMinor: paidMinor,
    currency: payment.currency,
    paidAt: new Date().toISOString(),
    status: "paid",
    postponedTo: null,
  });
  if (payment.remainingPayments != null) {
    const left = Math.max(0, payment.remainingPayments - 1);
    next = {
      ...next,
      recurringPayments: next.recurringPayments.map((row) =>
        row.id === paymentId ? { ...row, remainingPayments: left, status: left === 0 ? "archived" : row.status } : row,
      ),
    };
  }
  return next;
}

export function unmarkRecurringPaid(state: AppState, paymentId: string, periodKey: string): AppState {
  const payment = (state.recurringPayments ?? []).find((row) => row.id === paymentId);
  const existing = (state.recurringFacts ?? []).find((row) => row.paymentId === paymentId && row.periodKey === periodKey);
  if (!payment || existing?.status !== "paid") return state;
  const facts = (state.recurringFacts ?? []).filter((row) => !(row.paymentId === paymentId && row.periodKey === periodKey));
  if (payment.remainingPayments == null) return { ...state, recurringFacts: facts };
  const left = payment.remainingPayments + 1;
  return {
    ...state,
    recurringFacts: facts,
    recurringPayments: state.recurringPayments.map((row) =>
      row.id === paymentId ? { ...row, remainingPayments: left, status: row.status === "archived" ? "active" : row.status } : row,
    ),
  };
}

export function postponeRecurring(state: AppState, paymentId: string, periodKey: string, days: number): AppState {
  const payment = (state.recurringPayments ?? []).find((row) => row.id === paymentId);
  const origin = parseDayKey(periodKey);
  if (!payment || !origin) return state;
  const existing = (state.recurringFacts ?? []).find((row) => row.paymentId === paymentId && row.periodKey === periodKey);
  const from = parseDayKey(existing?.postponedTo ?? periodKey) ?? origin;
  const nextDay = new Date(from.getFullYear(), from.getMonth(), from.getDate() + Math.max(1, Math.round(days) || 1));
  return upsertFact(state, {
    id: existing?.id ?? uid("billfact"),
    paymentId,
    periodKey,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    paidAt: new Date().toISOString(),
    status: "postponed",
    postponedTo: dayKey(nextDay),
  });
}

export function skipRecurringCycle(state: AppState, paymentId: string, periodKey: string): AppState {
  const payment = (state.recurringPayments ?? []).find((row) => row.id === paymentId);
  if (!payment || !parseDayKey(periodKey)) return state;
  return upsertFact(state, {
    id: uid("billfact"),
    paymentId,
    periodKey,
    amountMinor: 0,
    currency: payment.currency,
    paidAt: new Date().toISOString(),
    status: "skipped",
    postponedTo: null,
  });
}

export function postponeRecurringTo(state: AppState, paymentId: string, periodKey: string, dateKey: string): AppState {
  const payment = (state.recurringPayments ?? []).find((row) => row.id === paymentId);
  const origin = parseDayKey(periodKey);
  const next = parseDayKey(dateKey);
  if (!payment || !origin || !next) return state;
  const existing = (state.recurringFacts ?? []).find((row) => row.paymentId === paymentId && row.periodKey === periodKey);
  if (existing?.status === "paid" || existing?.status === "skipped") return state;
  return upsertFact(state, {
    id: existing?.id ?? uid("billfact"),
    paymentId,
    periodKey,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    paidAt: new Date().toISOString(),
    status: "postponed",
    postponedTo: dayKey(next),
  });
}

function shiftDay(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function dayDelta(from: Date, to: Date) {
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end - start) / 86_400_000);
}

export function rescheduleRecurring(state: AppState, paymentId: string, periodKey: string, dateKey: string): AppState {
  const payment = (state.recurringPayments ?? []).find((row) => row.id === paymentId);
  const origin = parseDayKey(periodKey);
  const next = parseDayKey(dateKey);
  if (!payment || !origin || !next) return state;
  const existing = (state.recurringFacts ?? []).find((row) => row.paymentId === paymentId && row.periodKey === periodKey);
  if (existing?.status === "paid" || existing?.status === "skipped") return state;
  const nextKey = dayKey(next);
  let updated = { ...payment, dayOfMonth: next.getDate() };
  if (payment.interval === "monthly") {
    const anchor = parseDayKey(payment.anchorDate);
    if (anchor && next < anchor) updated = { ...updated, anchorDate: nextKey };
  } else if (payment.interval === "custom_days") {
    const anchor = parseDayKey(payment.anchorDate) ?? origin;
    updated = { ...updated, anchorDate: dayKey(shiftDay(anchor, dayDelta(origin, next))) };
  } else {
    updated = { ...updated, anchorDate: nextKey };
  }
  return {
    ...state,
    recurringPayments: (state.recurringPayments ?? []).map((row) => (row.id === paymentId ? updated : row)),
    recurringFacts: (state.recurringFacts ?? []).filter((row) => !(row.paymentId === paymentId && row.status === "postponed")),
  };
}

export function addPlannedSpend(
  state: AppState,
  input: Omit<PlannedSpend, "id" | "createdAt" | "status" | "paidAmountMinor" | "paidAt" | "autoDebited" | "needsCheck" | "receiptId">,
): AppState {
  const spend = sanitizePlannedSpend(
    { ...input, id: uid("plan"), status: "planned", paidAmountMinor: null, paidAt: null, createdAt: new Date().toISOString() },
    state.settings.currency,
  );
  if (!spend) return state;
  return { ...state, plannedSpends: [...(state.plannedSpends ?? []), spend] };
}

export function updatePlannedSpend(
  state: AppState,
  spendId: string,
  patch: Partial<Pick<PlannedSpend, "title" | "amountMinor" | "dateKey" | "categoryId" | "autoDebit" | "autoPay" | "repeatInterval" | "nextDueDate">>,
): AppState {
  const row = (state.plannedSpends ?? []).find((item) => item.id === spendId);
  if (!row || (!plannedRepeats(row) && row.status === "paid")) return state;
  const autoPay = patch.autoPay ?? patch.autoDebit;
  const next = sanitizePlannedSpend({
    ...row,
    ...patch,
    autoPay: autoPay == null ? plannedAutoPay(row) : Boolean(autoPay),
    autoDebit: autoPay == null ? plannedAutoPay(row) : Boolean(autoPay),
    currency: state.settings.currency,
  }, state.settings.currency);
  if (!next) return state;
  return {
    ...state,
    plannedSpends: state.plannedSpends.map((item) => (item.id === spendId ? next : item)),
  };
}

export function deletePlannedSpend(state: AppState, spendId: string): AppState {
  const rows = state.plannedSpends ?? [];
  if (!rows.some((item) => item.id === spendId)) return state;
  return { ...state, plannedSpends: rows.filter((item) => item.id !== spendId) };
}

export function postponePlannedSpend(state: AppState, spendId: string, dateKey: string): AppState {
  const row = (state.plannedSpends ?? []).find((item) => item.id === spendId);
  if (!row || !parseDayKey(dateKey)) return state;
  if (plannedRepeats(row)) {
    return updatePlannedSpend(state, spendId, { nextDueDate: dateKey });
  }
  return updatePlannedSpend(state, spendId, { dateKey, nextDueDate: dateKey });
}

function advancePlannedInstance(
  row: PlannedSpend,
  instance: { status: "paid" | "skipped"; paidAmountMinor: number | null; autoDebited: boolean; receiptId: string | null },
  currency: AppState["settings"]["currency"],
): PlannedSpend | null {
  const due = plannedDueKey(row);
  const nextDue = nextRepeatDate(row.dateKey, due, row.repeatInterval ?? "none");
  if (!nextDue) return null;
  return sanitizePlannedSpend({
    ...row,
    currency,
    status: "planned",
    paidAmountMinor: null,
    paidAt: null,
    autoDebited: false,
    needsCheck: false,
    receiptId: null,
    nextDueDate: nextDue,
    instances: [
      ...(row.instances ?? []).filter((item) => item.dateKey !== due),
      {
        dateKey: due,
        status: instance.status,
        paidAmountMinor: instance.status === "paid" ? instance.paidAmountMinor : null,
        paidAt: instance.status === "paid" ? new Date().toISOString() : null,
        autoDebited: instance.status === "paid" ? instance.autoDebited : false,
        receiptId: instance.status === "paid" ? instance.receiptId : null,
      },
    ],
  }, currency);
}

export function skipPlannedSpendInstance(state: AppState, spendId: string): AppState {
  const row = (state.plannedSpends ?? []).find((item) => item.id === spendId);
  if (!row || !plannedRepeats(row)) return state;
  const next = advancePlannedInstance(row, { status: "skipped", paidAmountMinor: null, autoDebited: false, receiptId: null }, state.settings.currency);
  if (!next) return state;
  return { ...state, plannedSpends: state.plannedSpends.map((item) => (item.id === spendId ? next : item)) };
}

export function completePlannedSpendWithoutDebit(state: AppState, spendId: string): AppState {
  const row = (state.plannedSpends ?? []).find((item) => item.id === spendId);
  if (!row || (!plannedRepeats(row) && row.status === "paid")) return state;
  if (row.amountMinor != null && row.amountMinor > 0) return state;
  if (plannedRepeats(row)) {
    const next = advancePlannedInstance(row, { status: "paid", paidAmountMinor: null, autoDebited: false, receiptId: null }, state.settings.currency);
    if (!next) return state;
    return { ...state, plannedSpends: state.plannedSpends.map((item) => (item.id === spendId ? next : item)) };
  }
  return {
    ...state,
    plannedSpends: state.plannedSpends.map((item) =>
      item.id === spendId
        ? {
            ...item,
            status: "paid",
            paidAmountMinor: null,
            paidAt: new Date().toISOString(),
            autoDebited: false,
            needsCheck: false,
            receiptId: null,
          }
        : item,
    ),
  };
}

export function markPlannedSpendPaid(state: AppState, spendId: string, amountMinor?: number, receiptId?: string | null): AppState {
  const row = (state.plannedSpends ?? []).find((item) => item.id === spendId);
  if (!row || (!plannedRepeats(row) && row.status === "paid")) return state;
  const minor = amountMinor == null ? row.amountMinor : Math.max(0, Math.round(amountMinor));
  if (minor == null || !Number.isFinite(minor) || minor <= 0) return state;
  if (plannedRepeats(row)) {
    const next = advancePlannedInstance(row, { status: "paid", paidAmountMinor: minor, autoDebited: false, receiptId: receiptId ?? null }, state.settings.currency);
    if (!next) return state;
    return { ...state, plannedSpends: state.plannedSpends.map((item) => (item.id === spendId ? next : item)) };
  }
  return {
    ...state,
    plannedSpends: state.plannedSpends.map((item) =>
      item.id === spendId
        ? {
            ...item,
            status: "paid",
            paidAmountMinor: minor,
            paidAt: new Date().toISOString(),
            autoDebited: false,
            needsCheck: false,
            receiptId: receiptId ?? null,
          }
        : item,
    ),
  };
}

export function closePlannedSpendWithReceipt(state: AppState, spendId: string, receiptId: string): AppState {
  const row = (state.plannedSpends ?? []).find((item) => item.id === spendId);
  const receipt = state.receipts.find((item) => item.id === receiptId);
  if (!row || !receipt) return state;
  if (!plannedRepeats(row) && row.status === "paid" && row.receiptId === receiptId) return state;
  if (!plannedRepeats(row) && row.status === "paid") return state;
  const minor = toMinor(receiptAmountToBase(receipt.items.reduce((sum, item) => sum + item.paidUnit * item.quantity, 0) + receipt.taxAmount, receipt, row.currency), row.currency);
  if (!Number.isFinite(minor) || minor <= 0) return state;
  if (plannedRepeats(row)) {
    const next = advancePlannedInstance(row, { status: "paid", paidAmountMinor: minor, autoDebited: false, receiptId }, state.settings.currency);
    if (!next) return state;
    return { ...state, plannedSpends: state.plannedSpends.map((item) => (item.id === spendId ? next : item)) };
  }
  return {
    ...state,
    plannedSpends: state.plannedSpends.map((item) =>
      item.id === spendId
        ? {
            ...item,
            status: "paid",
            paidAmountMinor: minor,
            paidAt: new Date().toISOString(),
            autoDebited: false,
            needsCheck: false,
            receiptId,
          }
        : item,
    ),
  };
}

export function applyDueAutoDebits(state: AppState, now = Date.now()): AppState {
  const today = dayKey(new Date(now));
  let changed = false;
  const plannedSpends = (state.plannedSpends ?? []).map((row) => {
    if (plannedRepeats(row)) {
      if (!plannedAutoPay(row) || row.amountMinor == null || row.amountMinor <= 0) return row;
      let current = row;
      for (let step = 0; step < 36; step += 1) {
        const due = plannedDueKey(current);
        if (due > today) break;
        const next = advancePlannedInstance(current, { status: "paid", paidAmountMinor: current.amountMinor, autoDebited: true, receiptId: null }, state.settings.currency);
        if (!next) break;
        current = next;
        changed = true;
      }
      return current;
    }
    if (row.status === "paid" || !plannedAutoPay(row) || row.amountMinor == null || row.amountMinor <= 0 || row.dateKey > today) return row;
    changed = true;
    return {
      ...row,
      currency: state.settings.currency,
      status: "paid" as const,
      paidAmountMinor: row.amountMinor,
      paidAt: new Date(now).toISOString(),
      autoDebited: true,
      needsCheck: false,
      receiptId: null,
    };
  });
  return changed ? { ...state, plannedSpends } : state;
}

export function unmarkPlannedSpendPaid(state: AppState, spendId: string): AppState {
  const row = (state.plannedSpends ?? []).find((item) => item.id === spendId);
  if (!row) return state;
  if (plannedRepeats(row)) {
    const last = [...(row.instances ?? [])].reverse().find((item) => item.status === "paid");
    if (!last) return state;
    const next = sanitizePlannedSpend({
      ...row,
      currency: state.settings.currency,
      status: "planned",
      nextDueDate: last.dateKey,
      needsCheck: true,
      instances: (row.instances ?? []).filter((item) => item.dateKey !== last.dateKey),
    }, state.settings.currency);
    if (!next) return state;
    return { ...state, plannedSpends: state.plannedSpends.map((item) => (item.id === spendId ? next : item)) };
  }
  if (row.status !== "paid") return state;
  return {
    ...state,
    plannedSpends: state.plannedSpends.map((item) =>
      item.id === spendId
        ? { ...item, status: "planned", paidAmountMinor: null, paidAt: null, autoDebited: false, needsCheck: Boolean(row.autoDebited), receiptId: null }
        : item,
    ),
  };
}
