import { AFFILIATES, alignedPlace, branchIdFor, chainKey, locateStores, regionById, withBranches } from "./catalog";
import { clamp, fromCents, lineCents, normalizeName, round2, toCents } from "./ids";
import { catalogCanonicalName, isPlaceholderName, isPlannedReturn, quickByProductId } from "./quick-catalog";
import {
  daysInclusive,
  fromUsd,
  startOfDay,
  haversineKm,
  inPeriod,
  receiptAmountToBase,
  resolveBudgetWindow,
  dayKey,
  parseDayKey,
  toBase,
  toUsd,
} from "./money";
import { forecastFor, purchasesOf } from "./predict";
import { catalogCategory } from "./categories";
import { plannedSpendWindowMinor } from "./planned";
import { periodMandatoryMinor } from "./recurring";
import { SAMPLE_PRODUCT_IDS } from "./seed";
import type { AppState, CurrencyCode, Deal, LedgerEntry, ListItem, Product, Receipt, SpendId, UnitSystem } from "./types";
import { HIDEABLE_SPEND } from "./types";
import { qtyToKg, qtyToLiters } from "./units";

const DAY = 86_400_000;

export type BudgetSnapshot = {
  start: Date;
  end: Date;
  daysLeft: number;
  daysTotal: number;
  base: number;
  rollover: number;
  total: number;
  spent: number;
  cart: number;
  back: number;
  saved: number;
  available: number;
  daily: number;
  /** Remainder after fact and unpaid obligations. Cart plan stays out, so this is not Free. */
  forecastRemain: number;
};

export function lineSaved(paidUnit: number, regularUnit: number | null, quantity: number, currency?: CurrencyCode) {
  if (regularUnit == null || !Number.isFinite(quantity)) return 0;
  const diff = toCents(regularUnit, currency) - toCents(paidUnit, currency);
  if (diff <= 0) return 0;
  return fromCents(Math.round(diff * quantity), currency);
}

export function receiptPaid(receipt: Receipt) {
  const items = receipt.items.reduce((sum, item) => sum + item.paidUnit * item.quantity, 0);
  return items + receipt.taxAmount;
}

export function receiptSaved(receipt: Receipt) {
  return receipt.items.reduce((sum, item) => sum + item.saved, 0);
}

function budgetWindow(state: AppState, now: number) {
  return resolveBudgetWindow({
    now: new Date(now),
    startDay: state.settings.budgetStartDay || 1,
    span: state.settings.budgetSpan ?? 1,
    anchor: state.settings.budgetAnchor,
    rangeEnd: state.settings.budgetRangeEnd,
  });
}

function periodFlow(state: AppState, start: Date, end: Date, mode: "live" | "close") {
  const currency = state.settings.currency;
  let spent = 0;
  let income = 0;
  for (const receipt of state.receipts) {
    if (!inPeriod(receipt.purchasedAt, start, end)) continue;
    spent += toCents(receiptAmountToBase(receiptPaid(receipt), receipt, currency), currency);
  }
  for (const entry of state.ledger ?? []) {
    if (!inPeriod(entry.createdAt, start, end)) continue;
    const amount = toCents(entry.netAmount, currency);
    if (entry.entryType === "EXPENSE" && (mode === "close" || entry.categoryId !== "groceries")) spent += amount;
    if (entry.entryType === "REFUND") spent -= amount;
    if (entry.entryType === "INCOME") income += amount;
  }
  spent += periodMandatoryMinor(state, start, end, currency, true).paid;
  spent += plannedSpendWindowMinor(state, start, end, currency).fact;
  return { spent: fromCents(spent, currency), income: fromCents(income, currency) };
}

export function plannedInEstimate(item: ListItem) {
  return !item.priceUnset && !isPlannedReturn(item) && !item.held && !item.leaveOut;
}

export function plannedCartCents(list: ListItem[], currency: CurrencyCode) {
  return list.reduce((sum, item) => {
    if (!plannedInEstimate(item)) return sum;
    const line = lineCents(item.paidUnit, item.quantity, currency);
    return sum + (Number.isFinite(line) ? line : 0);
  }, 0);
}

export function budgetSnapshot(state: AppState, now: number): BudgetSnapshot {
  const today = startOfDay(new Date(now));
  const { start, end, factor } = budgetWindow(state, now);
  const daysTotal = Math.max(1, daysInclusive(start, end));
  const from = today.getTime() < startOfDay(start).getTime() ? startOfDay(start) : today;
  const daysLeft = from.getTime() > startOfDay(end).getTime() ? 1 : Math.max(1, daysInclusive(from, end));
  const { spent, income } = periodFlow(state, start, end, "live");
  const currency = state.settings.currency;
  const base = fromCents(Math.round(toCents(state.settings.monthlyBudget, currency) * factor), currency);
  const rollover = fromCents(state.settings.rolloverEnabled ? toCents(state.settings.rolloverIn, currency) : 0, currency);
  const total = fromCents(toCents(base, currency) + toCents(rollover, currency) + toCents(income, currency), currency);
  const cart = fromCents(plannedCartCents(state.list, currency), currency);
  const back = fromCents(state.list.reduce((sum, item) => sum + (!isPlannedReturn(item) || item.priceUnset ? 0 : lineCents(item.paidUnit, item.quantity, currency)), 0), currency);
  const spentCents = toCents(spent, currency);
  const planMinor = periodMandatoryMinor(state, start, end, currency, true).due + plannedSpendWindowMinor(state, start, end, currency).plan;
  const freeCents = toCents(total, currency) - spentCents - toCents(cart, currency) + toCents(back, currency) - planMinor;
  const available = fromCents(freeCents, currency);
  const daily = fromCents(freeCents > 0 ? Math.round(freeCents / daysLeft) : 0, currency);
  /** Forecast remainder = budget total − fact + planned returns − unpaid bills − unpaid calendar spends. */
  const forecastRemain = fromCents(toCents(total, currency) - spentCents + toCents(back, currency) - planMinor, currency);
  let saved = 0;
  for (const receipt of state.receipts) {
    if (!inPeriod(receipt.purchasedAt, start, end)) continue;
    saved += toCents(receiptAmountToBase(receiptSaved(receipt), receipt, currency), currency);
  }
  return { start, end, daysLeft, daysTotal, base, rollover, total, spent: fromCents(spentCents, currency), cart, back, saved: fromCents(saved, currency), available, daily, forecastRemain };
}

export function settlePeriods(state: AppState, now = Date.now()): AppState {
  const settings = state.settings;
  const startDay = settings.budgetStartDay || 1;
  const span = settings.budgetSpan ?? 1;
  if (!settings.budgetAnchor) {
    const window = resolveBudgetWindow({ now: new Date(now), startDay, span, anchor: null, rangeEnd: settings.budgetRangeEnd });
    return {
      ...state,
      settings: { ...settings, budgetAnchor: dayKey(window.start), lastSettledPeriodStart: window.start.toISOString() },
    };
  }
  const window = budgetWindow(state, now);
  if (span === "custom") {
    const key = `custom:${dayKey(window.start)}:${dayKey(window.end)}`;
    if (startOf(now) <= window.end.getTime() || settings.lastSettledPeriodStart === key) return state;
    return closeOnce(state, window.start, window.end, window.factor, key);
  }
  const anchor = window.start;
  const anchorDate = parseDayKey(settings.budgetAnchor) ?? window.start;
  const opened = resolveBudgetWindow({ now: anchorDate, startDay, span, anchor: settings.budgetAnchor, rangeEnd: null });
  if (opened.start.getTime() === window.start.getTime()) return state;
  let closed = toCents(settings.closedNetSavingsAmount || 0, settings.currency);
  let cursor = opened.start;
  let guard = 0;
  while (cursor < window.start && guard < 36) {
    const slice = resolveBudgetWindow({ now: cursor, startDay, span, anchor: dayKey(cursor), rangeEnd: null });
    const flow = periodFlow(state, slice.start, slice.end, "close");
    const budget =
      Math.round(toCents(settings.monthlyBudget, settings.currency) * slice.factor) +
      (settings.rolloverEnabled && guard === 0 ? toCents(settings.rolloverIn, settings.currency) : 0) +
      toCents(flow.income, settings.currency);
    closed += Math.max(0, budget - toCents(flow.spent, settings.currency));
    cursor = new Date(slice.end);
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return {
    ...state,
    settings: {
      ...settings,
      closedNetSavingsAmount: fromCents(closed, settings.currency),
      budgetAnchor: dayKey(anchor),
      lastSettledPeriodStart: anchor.toISOString(),
      rolloverIn: 0,
      rolloverPending: false,
      rolloverOffer: 0,
    },
  };
}

function startOf(now: number) {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function closeOnce(state: AppState, start: Date, end: Date, factor: number, key: string): AppState {
  const flow = periodFlow(state, start, end, "close");
  const budget =
    Math.round(toCents(state.settings.monthlyBudget, state.settings.currency) * factor) +
    (state.settings.rolloverEnabled ? toCents(state.settings.rolloverIn, state.settings.currency) : 0) +
    toCents(flow.income, state.settings.currency);
  return {
    ...state,
    settings: {
      ...state.settings,
      closedNetSavingsAmount: fromCents(toCents(state.settings.closedNetSavingsAmount || 0, state.settings.currency) + Math.max(0, budget - toCents(flow.spent, state.settings.currency)), state.settings.currency),
      lastSettledPeriodStart: key,
      rolloverIn: 0,
      rolloverPending: false,
      rolloverOffer: 0,
    },
  };
}

function itemSpend(state: AppState, item: Receipt["items"][number]): string {
  const product = state.products.find((entry) => entry.id === item.productId);
  return catalogCategory(product?.categoryId);
}

function receiptShareCents(state: AppState, receipt: Receipt, categoryId: string) {
  const currency = receipt.currency;
  const moved = receipt.items.reduce((sum, item) => sum + (itemSpend(state, item) === "groceries" ? 0 : lineCents(item.paidUnit, item.quantity, currency)), 0);
  if (categoryId === "groceries") return Math.max(0, toCents(receiptPaid(receipt), currency) - moved);
  return receipt.items.reduce((sum, item) => sum + (itemSpend(state, item) === categoryId ? lineCents(item.paidUnit, item.quantity, currency) : 0), 0);
}

export function categoryReceiptRows(state: AppState, categoryId: string, now: number) {
  const { start, end } = budgetWindow(state, now);
  const rows: { receipt: Receipt; item: Receipt["items"][number]; cents: number }[] = [];
  for (const receipt of state.receipts) {
    if (!inPeriod(receipt.purchasedAt, start, end)) continue;
    for (const item of receipt.items) {
      if (itemSpend(state, item) !== categoryId) continue;
      rows.push({ receipt, item, cents: lineCents(item.paidUnit, item.quantity, receipt.currency) });
    }
  }
  return rows;
}

export function categoryNet(state: AppState, categoryId: string, now: number, conceal = false) {
  const { start, end } = budgetWindow(state, now);
  let cents = 0;
  for (const receipt of state.receipts) {
    if (!inPeriod(receipt.purchasedAt, start, end)) continue;
    const share = receiptShareCents(state, receipt, categoryId);
    if (share <= 0) continue;
    cents += toCents(receiptAmountToBase(fromCents(share, receipt.currency), receipt, state.settings.currency), state.settings.currency);
  }
  for (const entry of state.ledger ?? []) {
    if (entry.categoryId !== categoryId || !inPeriod(entry.createdAt, start, end)) continue;
    if (conceal && entry.hiddenFromHousehold) continue;
    if (entry.entryType === "EXPENSE") cents += toCents(entry.netAmount, state.settings.currency);
    if (entry.entryType === "REFUND") cents -= toCents(entry.netAmount, state.settings.currency);
  }
  return fromCents(cents, state.settings.currency);
}

export function visibleLedger(state: AppState, categoryId: string, conceal = false, now = Date.now()) {
  const { start, end } = budgetWindow(state, now);
  return (state.ledger ?? []).filter((entry) => {
    if (entry.categoryId !== categoryId || entry.entryType === "INCOME") return false;
    if (!inPeriod(entry.createdAt, start, end)) return false;
    if (conceal && entry.hiddenFromHousehold) return false;
    return true;
  });
}

export function canHide(entry: LedgerEntry) {
  return entry.entryType !== "INCOME" && !!entry.categoryId && (HIDEABLE_SPEND as readonly string[]).includes(entry.categoryId);
}

export function packageStd(product: Product) {
  if (product.measure === "mass") {
    return { qty: qtyToKg(product.unitVolume, product.unit) ?? product.unitVolume, basis: "kg" as const };
  }
  if (product.measure === "volume") {
    return { qty: qtyToLiters(product.unitVolume, product.unit) ?? product.unitVolume, basis: "l" as const };
  }
  return { qty: product.unitVolume || 1, basis: "pcs" as const };
}

export function unitPrice(price: number, product: Product, system: UnitSystem, volumeOverride?: number | null) {
  const basisProduct = volumeOverride != null ? { ...product, unitVolume: volumeOverride } : product;
  const std = packageStd(basisProduct);
  if (!(std.qty > 0) || !Number.isFinite(price)) return null;
  if (std.basis === "pcs") return { value: price / std.qty, per: "pc" };
  if (system === "IMPERIAL" && std.basis === "kg") return { value: price / (std.qty / 0.453592), per: "lb" };
  if (system === "IMPERIAL" && std.basis === "l") return { value: price / (std.qty / 3.78541), per: "gal" };
  if (std.basis === "kg") return { value: price / std.qty, per: "kg" };
  return { value: price / std.qty, per: "L" };
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export type PricePoint = {
  at: number;
  storeId: string;
  paidBase: number;
  unitUsd: number | null;
  promo: boolean;
  currency: CurrencyCode;
};

export function priceBook(state: AppState, productId: string): PricePoint[] {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return [];
  return purchasesOf(state, productId).map((point) => {
    const paidBase = receiptAmountToBase(point.paidUnit, {
      currency: point.currency,
      baseCurrency: point.baseCurrency,
      exchangeRateToBase: point.rate,
    } as Receipt, state.settings.currency);
    const per = unitPrice(point.paidUnit, product, "METRIC");
    const unitUsd = per ? toUsd(per.value, point.currency) : null;
    return { at: point.at, storeId: point.storeId, paidBase, unitUsd, promo: point.promo, currency: point.currency };
  });
}

export function priceBadges(state: AppState, productId: string, now: number, paidUnit: number, currency: CurrencyCode, volume?: number | null) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return { best: false, pricey: false };
  const current = unitPrice(paidUnit, product, "METRIC", volume);
  if (!current) return { best: false, pricey: false };
  const currentUsd = toUsd(current.value, currency);
  const history = priceBook(state, productId).filter((point) => point.unitUsd != null && now - point.at <= 180 * DAY);
  const others = history.map((point) => point.unitUsd!);
  const best = others.length > 0 && currentUsd <= Math.min(...others) * 1.005;
  const recent = priceBook(state, productId)
    .filter((point) => point.unitUsd != null && now - point.at <= 90 * DAY)
    .map((point) => point.unitUsd!);
  const mid = median(recent);
  const pricey = mid != null && currentUsd > mid * 1.03;
  return { best, pricey };
}

const PROMO: Record<string, { pct: number; sponsored?: boolean; offerVolume?: number }> = {
  coffee: { pct: 0.28 },
  detergent: { pct: 0.25 },
  bananas: { pct: 0.32 },
  cereal: { pct: 0.22, sponsored: true },
  eggs: { pct: 0.14 },
  yogurt: { pct: 0.16 },
  soap: { pct: 0.18 },
  olive: { pct: 0.12, offerVolume: 0.5 },
};

const USD_REGULAR: Record<string, number> = {
  milk: 3.49,
  eggs: 3.89,
  coffee: 11.49,
  bread: 3.29,
  bananas: 1.79,
  detergent: 16.49,
  yogurt: 6.49,
  olive: 9.99,
  pasta: 1.89,
  chicken: 9.49,
  apples: 2.49,
  soap: 3.49,
  cereal: 5.49,
  dog: 16.99,
  towels: 6.49,
};

const dealCache = new WeakMap<AppState, { day: number; deals: Deal[] }>();

export function activeDeals(state: AppState, now: number): Deal[] {
  const day = Math.floor(now / DAY);
  const cached = dealCache.get(state);
  if (cached && cached.day === day) return cached.deals;
  const region = regionById(state.settings.region);
  const country = state.settings.country || region.countries[0]!.id;
  const currency = region.countries.find((item) => item.id === country)?.currency ?? region.currency;
  const pool = state.stores.filter((store) => store.country === country);
  const choices = pool.filter((store) => store.preferred);
  if (!choices.length) {
    dealCache.set(state, { day, deals: [] });
    return [];
  }
  const from = new Date(now - 2 * DAY).toISOString();
  const to = new Date(now + 12 * DAY).toISOString();
  const deals: Deal[] = [];
  for (const product of state.products) {
    const promo = PROMO[product.id];
    if (!promo) continue;
    let hash = 0;
    for (const char of product.id) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
    const store = choices[hash % choices.length]!;
    const placedId = branchIdFor(store.id, store.name, product.id);
    const regularUsd = USD_REGULAR[product.id] ?? 4;
    const regular = round2(fromUsd(regularUsd, currency));
    const promoPrice = round2(regular * (1 - promo.pct));
    deals.push({
      id: `deal_${placedId}_${product.id}`,
      storeId: placedId,
      productId: product.id,
      title: product.id,
      regular,
      promo: promoPrice,
      currency,
      sponsored: Boolean(promo.sponsored),
      affiliateUrl: promo.sponsored ? AFFILIATES[store.id] ?? null : null,
      validFrom: from,
      validTo: to,
      offerVolume: promo.offerVolume ?? null,
    });
  }
  dealCache.set(state, { day, deals });
  return deals;
}

export function dealScore(state: AppState, deal: Deal, now: number) {
  const forecast = forecastFor(state, deal.productId, now);
  const onList = state.list.some((item) => item.productId === deal.productId);
  let score = 0;
  if (forecast?.status === "empty") score += 50;
  else if (forecast?.status === "running_low") score += 35;
  if (onList) score += 20;
  if ((forecast?.purchaseCount ?? 0) >= 3) score += 8;
  if (deal.sponsored) score -= 3;
  return score;
}

export function onShoppingList(state: AppState, productId: string) {
  const product = state.products.find((item) => item.id === productId);
  const name = product ? normalizeName(product.name) : "";
  return state.list.some((item) => {
    if (item.productId === productId) return true;
    if (product?.catalogId && (item.catalogId === product.catalogId || item.productId === product.catalogId)) return true;
    if (name && item.customName && normalizeName(item.customName) === name) return true;
    return false;
  });
}

export function mapCenter(state: AppState) {
  const fix = state.settings.lastFix;
  const country = state.settings.country;
  const same = Boolean(fix && fix.country === country && Number.isFinite(fix.lat) && Number.isFinite(fix.lng));
  const placeName = (same ? fix?.placeName || state.settings.placeName : state.settings.placeName) || "";
  const coords = state.settings.anchor ?? (same && fix ? { lat: fix.lat, lng: fix.lng } : null);
  const aligned = alignedPlace(country, placeName, coords);
  if (Number.isFinite(aligned.lat) && Number.isFinite(aligned.lng)) {
    return { lat: aligned.lat, lng: aligned.lng, city: aligned.city };
  }
  return { lat: aligned.lat, lng: aligned.lng, city: aligned.city };
}

export function storesOnMap(state: AppState) {
  const place = mapCenter(state);
  const country = state.settings.country;
  const local = state.stores.filter((store) => store.country === country);
  return withBranches(locateStores(local, place), place);
}

/** Stores the user turned on in settings. Branches keep the parent choice. */
export function storeChosen(state: AppState, storeId: string, storeName = "") {
  const chosen = state.stores.filter((store) => store.country === state.settings.country && store.preferred);
  if (!chosen.length) return false;
  const root = storeId.split("~")[0] ?? storeId;
  if (chosen.some((store) => store.id === root || store.id === storeId)) return true;
  const key = storeName ? chainKey(storeName) : "";
  return Boolean(key) && chosen.some((store) => chainKey(store.name) === key);
}

export function hasChosenStores(state: AppState) {
  return state.stores.some((store) => store.country === state.settings.country && store.preferred);
}

function sameStore(storeId: string, other: string | null | undefined) {
  if (!other) return false;
  const root = storeId.split("~")[0] ?? storeId;
  const otherRoot = other.split("~")[0] ?? other;
  return other === storeId || other === root || otherRoot === root;
}

/** A shop the household has already used: a receipt, a loyalty card, a coupon, or a planned stop. */
export function storeUsed(state: AppState, storeId: string) {
  return state.receipts.some((receipt) => sameStore(storeId, receipt.storeId))
    || state.loyaltyCards.some((card) => sameStore(storeId, card.storeId))
    || state.coupons.some((coupon) => sameStore(storeId, coupon.storeId))
    || state.list.some((item) => sameStore(storeId, item.targetStoreId));
}

/** Shops that appear on this household's receipts. */
export function storeFromReceipts(state: AppState, storeId: string, storeName = "") {
  if (state.receipts.some((receipt) => sameStore(storeId, receipt.storeId))) return true;
  const key = storeName ? chainKey(storeName) : "";
  if (!key) return false;
  return state.receipts.some((receipt) => {
    const store = state.stores.find((item) => sameStore(item.id, receipt.storeId));
    return Boolean(store && chainKey(store.name) === key);
  });
}

/** Settings favorites, plus shops this household has already used. */
export function storeMine(state: AppState, storeId: string, storeName = "") {
  return storeChosen(state, storeId, storeName) || storeUsed(state, storeId);
}

/** Radar «Locations»: chosen places plus shops from receipt history. */
export function storeMineRadar(state: AppState, storeId: string, storeName = "") {
  return storeChosen(state, storeId, storeName) || storeFromReceipts(state, storeId, storeName);
}

export function nearby(state: AppState, radiusKm: number) {
  const center = mapCenter(state);
  return storesOnMap(state)
    .filter((store) => store.lat != null && store.lng != null)
    .map((store) => ({
      store,
      km: haversineKm(center, { lat: store.lat!, lng: store.lng! }),
    }))
    .filter((item) => item.km <= radiusKm + 0.05)
    .sort((a, b) => a.km - b.km);
}

export function suggestPrice(state: AppState, productId: string) {
  const points = purchasesOf(state, productId);
  const last = points[points.length - 1];
  if (!last) return { paid: 0, regular: null as number | null };
  const paid = receiptAmountToBase(last.paidUnit, {
    currency: last.currency,
    baseCurrency: last.baseCurrency,
    exchangeRateToBase: last.rate,
  } as Receipt, state.settings.currency);
  const regular =
    last.regularUnit == null
      ? null
      : receiptAmountToBase(last.regularUnit, {
          currency: last.currency,
          baseCurrency: last.baseCurrency,
          exchangeRateToBase: last.rate,
        } as Receipt, state.settings.currency);
  return { paid: round2(paid), regular: regular == null ? null : round2(regular) };
}

export type PeriodRow = { id: string; value: number; count: number };

function addCents(totals: Map<string, PeriodRow & { cents: number }>, id: string, cents: number, count = 0) {
  const row = totals.get(id) ?? { id, value: 0, count: 0, cents: 0 };
  row.cents += cents;
  row.count += count;
  totals.set(id, row);
}

function finishCents(totals: Map<string, PeriodRow & { cents: number }>, currency: CurrencyCode) {
  return [...totals.values()]
    .map((row) => ({ id: row.id, value: fromCents(row.cents, currency), count: round2(row.count) }))
    .filter((row) => row.value !== 0 || row.count > 0)
    .sort((a, b) => b.value - a.value || b.count - a.count);
}

function spreadCents(total: number, parts: { id: string; weight: number; count: number }[]) {
  const weights = parts.map((part) => Math.max(0, part.weight));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (!parts.length) return [] as { id: string; cents: number; count: number }[];
  if (weightSum <= 0) return [{ id: parts[0]!.id, cents: total, count: parts[0]!.count }];
  const rows = parts.map((part, index) => ({
    id: part.id,
    count: part.count,
    cents: Math.trunc((total * weights[index]!) / weightSum),
    weight: weights[index]!,
  }));
  let remainder = total - rows.reduce((sum, row) => sum + row.cents, 0);
  const order = [...rows].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  let cursor = 0;
  while (remainder !== 0 && order.length) {
    order[cursor % order.length]!.cents += remainder > 0 ? 1 : -1;
    remainder += remainder > 0 ? -1 : 1;
    cursor += 1;
  }
  return rows;
}

export function periodSpendBy(state: AppState, now: number, key: "category" | "store" | "card"): PeriodRow[] {
  const { start, end } = budgetWindow(state, now);
  const totals = new Map<string, PeriodRow & { cents: number }>();
  const currency = state.settings.currency;
  for (const receipt of state.receipts) {
    if (!inPeriod(receipt.purchasedAt, start, end)) continue;
    const paid = toCents(receiptAmountToBase(receiptPaid(receipt), receipt, currency), currency);
    const lines = receipt.items.reduce((sum, item) => sum + item.quantity, 0);
    if (key === "store") {
      addCents(totals, receipt.storeId || "none", paid, lines);
      continue;
    }
    if (key === "card") {
      addCents(totals, receipt.bankCardId ?? "none", paid, lines);
      continue;
    }
    const parts = receipt.items.map((item) => {
      const product = state.products.find((entry) => entry.id === item.productId);
      return {
        id: catalogCategory(product?.categoryId),
        weight: Math.max(0, toCents(receiptAmountToBase(item.paidUnit * item.quantity, receipt, currency), currency)),
        count: item.quantity,
      };
    });
    for (const row of spreadCents(paid, parts.length ? parts : [{ id: "groceries", weight: 1, count: 0 }])) {
      addCents(totals, row.id, row.cents, row.count);
    }
  }
  let groceryRefund = 0;
  const adjustments: { id: string; cents: number }[] = [];
  for (const entry of state.ledger ?? []) {
    if (!inPeriod(entry.createdAt, start, end) || entry.entryType === "INCOME") continue;
    const amount = toCents(entry.netAmount, currency);
    const grocery = !entry.categoryId || entry.categoryId === "groceries";
    if (entry.entryType === "EXPENSE" && grocery) continue;
    if (entry.entryType === "REFUND" && grocery) {
      groceryRefund += amount;
      continue;
    }
    adjustments.push({ id: entry.categoryId || "none", cents: entry.entryType === "REFUND" ? -amount : amount });
  }
  if (key === "category" && groceryRefund > 0) {
    const positive = [...totals.values()].filter((row) => row.cents > 0);
    const shares = spreadCents(
      groceryRefund,
      positive.length ? positive.map((row) => ({ id: row.id, weight: row.cents, count: 0 })) : [{ id: "groceries", weight: 1, count: 0 }],
    );
    for (const share of shares) addCents(totals, share.id, -share.cents, 0);
  }
  const bucket = key === "category" ? null : "none";
  for (const adjustment of adjustments) {
    if (key === "category" && adjustment.id === "none") continue;
    addCents(totals, bucket ?? adjustment.id, adjustment.cents, adjustment.cents === 0 ? 0 : 1);
  }
  if (key !== "category") {
    if (groceryRefund) addCents(totals, "none", -groceryRefund, 0);
  }
  return finishCents(totals, currency);
}

export function savingsByStore(state: AppState, now: number): PeriodRow[] {
  const { start, end } = budgetWindow(state, now);
  const totals = new Map<string, PeriodRow & { cents: number }>();
  const currency = state.settings.currency;
  for (const receipt of state.receipts) {
    if (!inPeriod(receipt.purchasedAt, start, end)) continue;
    let saved = 0;
    let count = 0;
    for (const item of receipt.items) {
      const line = item.regularUnit != null ? lineSaved(item.paidUnit, item.regularUnit, item.quantity, receipt.currency) : Math.max(0, Number.isFinite(item.saved) ? item.saved : 0);
      if (line <= 0) continue;
      saved += toCents(line, receipt.currency);
      count += item.quantity;
    }
    const amount = toCents(receiptAmountToBase(fromCents(saved, receipt.currency), receipt, currency), currency);
    if (amount <= 0) continue;
    addCents(totals, receipt.storeId || "none", amount, count);
  }
  return finishCents(totals, currency);
}

export function topSavedProducts(state: AppState, now: number) {
  const { start, end } = budgetWindow(state, now);
  const totals = new Map<string, number>();
  for (const receipt of state.receipts) {
    if (!inPeriod(receipt.purchasedAt, start, end)) continue;
    for (const item of receipt.items) {
      const amount = receiptAmountToBase(item.saved, receipt, state.settings.currency);
      if (amount <= 0) continue;
      totals.set(item.productId, (totals.get(item.productId) ?? 0) + amount);
    }
  }
  return [...totals.entries()]
    .map(([id, value]) => ({ id, value: round2(value, state.settings.currency) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
}

export function inflationIndex(state: AppState, now: number) {
  const ratios: number[] = [];
  for (const product of state.products) {
    const points = priceBook(state, product.id).filter((point) => point.unitUsd != null);
    const recent = points.filter((point) => now - point.at <= 30 * DAY).map((point) => point.unitUsd!);
    const prior = points.filter((point) => now - point.at > 30 * DAY && now - point.at <= 60 * DAY).map((point) => point.unitUsd!);
    const a = median(recent);
    const b = median(prior);
    if (a == null || b == null || b <= 0) continue;
    ratios.push(a / b - 1);
  }
  if (!ratios.length) return null;
  const avg = ratios.reduce((sum, value) => sum + value, 0) / ratios.length;
  return { pct: clamp(avg, -0.8, 0.8), sample: ratios.length };
}

export function cardSpend(state: AppState, cardId: string, now: number) {
  return periodSpendBy(state, now, "card").find((row) => row.id === cardId)?.value ?? 0;
}

const STOCK_CATEGORIES = new Set([
  "groceries",
  "household",
  "pets",
  "beauty",
  "health",
  "pantry",
  "produce",
  "dairy",
  "meat",
  "fish",
  "bakery",
  "canned",
  "snacks",
  "frozen",
  "drinks",
  "diet",
  "home",
  "paper",
  "housewares",
  "pet",
  "care",
  "pharmacy",
]);

const BILL_NAME_HINTS = [
  "аренд",
  "оренд",
  "rent",
  "miete",
  "loyer",
  "alquiler",
  "affitto",
  "czynsz",
  "huur",
  "najom",
  "интернет",
  "інтернет",
  "internet",
  "коммунал",
  "комунал",
  "utilities",
  "жкх",
  "квартплат",
  "подписк",
  "підписк",
  "subscription",
  "страхов",
  "insurance",
  "ипотек",
  "іпотек",
];

function billLikeName(name: string) {
  const key = normalizeName(name);
  return BILL_NAME_HINTS.some((hint) => key.includes(hint));
}

function matchesRecurringBill(state: AppState, name: string) {
  const key = normalizeName(name);
  if (!key) return false;
  return (state.recurringPayments ?? []).some((payment) => {
    const title = normalizeName(payment.title);
    if (!title) return false;
    if (key === title) return true;
    if (title.length >= 4 && key.includes(title)) return true;
    if (key.length >= 4 && title.includes(key)) return true;
    return false;
  });
}

/** Product stock only: groceries and household goods, not rent, internet, or other bills. */
export function isStockProduct(state: AppState, product: { name: string; categoryId?: string }) {
  if (billLikeName(product.name) || matchesRecurringBill(state, product.name)) return false;
  const raw = product.categoryId?.trim() ?? "";
  if (raw.startsWith("c_")) {
    const custom = (state.settings.customCategories ?? []).find((item) => item.id === raw);
    if (custom && (billLikeName(custom.name) || matchesRecurringBill(state, custom.name))) return false;
    return true;
  }
  const bucket = catalogCategory(raw);
  return STOCK_CATEGORIES.has(raw) || STOCK_CATEGORIES.has(bucket);
}

export function inPantry(state: AppState, product: { id: string; name?: string; categoryId?: string }) {
  const full = product.name ? product : state.products.find((entry) => entry.id === product.id);
  if (full?.name && !isStockProduct(state, { name: full.name, categoryId: full.categoryId })) return false;
  if (!SAMPLE_PRODUCT_IDS.has(product.id)) return true;
  return purchasesOf(state, product.id).length > 0;
}

export function productLabel(product: { id: string; name: string; catalogId?: string }, t?: (key: string) => string) {
  if (product.catalogId && t) {
    const quick = `quick.item.${product.catalogId}`;
    const named = t(quick);
    if (named !== quick) return named;
  }
  if (!t) return product.name;
  const key = `item.${product.id}`;
  const label = t(key);
  return label === key ? product.name : label;
}

export function listItemName(state: AppState, item: { productId?: string; customName?: string; catalogId?: string }, t?: (key: string) => string) {
  if (item.catalogId && t) {
    const key = `quick.item.${item.catalogId}`;
    const label = t(key);
    if (label !== key) return label;
  }
  if (item.customName && !isPlaceholderName(item.customName) && !item.productId) return item.customName.trim();
  const product = item.productId ? state.products.find((entry) => entry.id === item.productId) : undefined;
  if (product) {
    const label = productLabel(product, t);
    if (!isPlaceholderName(label)) return label;
  }
  if (item.customName && !isPlaceholderName(item.customName)) return item.customName.trim();
  if (item.productId && t) {
    const key = `item.${item.productId}`;
    const label = t(key);
    if (label !== key && !isPlaceholderName(label)) return label;
    const quick = quickByProductId(item.productId);
    if (quick) {
      const quickKey = `quick.item.${quick.id}`;
      const quickLabel = t(quickKey);
      if (quickLabel !== quickKey && !isPlaceholderName(quickLabel)) return quickLabel;
    }
  }
  if (item.catalogId) {
    const canonical = catalogCanonicalName(item.catalogId);
    if (!isPlaceholderName(canonical)) return canonical;
  }
  const fallback = t?.("list.itemName");
  return fallback && fallback !== "list.itemName" ? fallback : (item.customName?.trim() || item.productId || "");
}

export function savingsOnLine(paidUnit: number, regularUnit: number | null, quantity: number, currency?: CurrencyCode) {
  return lineSaved(paidUnit, regularUnit, quantity, currency);
}

export function dealToBase(deal: Deal, base: CurrencyCode) {
  return {
    promo: round2(toBase(deal.promo, deal.currency, base), base),
    regular: round2(toBase(deal.regular, deal.currency, base), base),
  };
}
