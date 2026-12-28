import { activeDeals, mapCenter, onShoppingList, storeMineRadar, storesOnMap } from "./analytics";
import { chainKey } from "./catalog";
import { fromMinor, haversineKm, toMinor } from "./money";
import { radiusMetersOf } from "./upgrade";
import { forecastFor, purchasesOf } from "./predict";
import type { AppState, CurrencyCode, Unit } from "./types";

/** Catalog products the radar may share. Free text never enters the area pool. */
export const RADAR_PRODUCTS = ["coffee", "detergent", "bananas", "cereal", "eggs", "yogurt", "soap", "olive"] as const;

const PRODUCT_SET = new Set<string>(RADAR_PRODUCTS);

const CURRENCIES = new Set<string>([
  "USD", "EUR", "UAH", "CAD", "PLN", "GBP", "CZK", "SEK", "DKK", "NOK",
  "HUF", "ISK", "RON", "BGN", "CHF", "RSD", "BAM", "ALL", "MKD", "MDL",
]);

const CELL = 0.02;

export type DealSource = "catalog" | "area";
export type DealMatch = "cart" | "history" | "stock";

export type PublicDeal = {
  id: string;
  country: string;
  areaLat: number;
  areaLng: number;
  storeName: string;
  productId: string;
  promoCents: number;
  regularCents: number;
  currency: CurrencyCode;
  updatedAt: string;
  unit: Unit;
  validUntil: string;
};

export type RadarOffer = PublicDeal & {
  storeId: string;
  lat: number;
  lng: number;
  km: number;
  source: DealSource;
};

export function isRadarProduct(id: string) {
  return PRODUCT_SET.has(id);
}

export function areaCell(lat: number, lng: number) {
  const areaLat = Math.round(lat / CELL) * CELL;
  const areaLng = Math.round(lng / CELL) * CELL;
  return {
    areaLat: Math.round(areaLat * 1e5) / 1e5,
    areaLng: Math.round(areaLng * 1e5) / 1e5,
  };
}

export function majorMoney(cents: number, currency: CurrencyCode) {
  return fromMinor(cents, currency);
}

function cleanStore(name: string) {
  const text = name.replace(/[^\p{L}\p{N}&.' -]/gu, "").trim().slice(0, 40);
  return text.length >= 2 ? text : "";
}

export function publicDeal(input: {
  country: string;
  lat: number;
  lng: number;
  storeName: string;
  productId: string;
  promoCents: number;
  regularCents: number;
  currency: string;
  updatedAt?: string;
  unit?: Unit;
  validUntil?: string;
}): PublicDeal | null {
  const storeName = cleanStore(input.storeName);
  if (!storeName || !isRadarProduct(input.productId)) return null;
  if (!CURRENCIES.has(input.currency)) return null;
  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) return null;
  if (input.lat < -90 || input.lat > 90 || input.lng < -180 || input.lng > 180) return null;
  const promoCents = Math.round(input.promoCents);
  const regularCents = Math.round(input.regularCents);
  if (!Number.isFinite(promoCents) || !Number.isFinite(regularCents)) return null;
  if (promoCents < 0 || regularCents < promoCents || regularCents > 100_000_000) return null;
  const cell = areaCell(input.lat, input.lng);
  const country = input.country.trim().toUpperCase().slice(0, 2);
  if (!/^[A-Z]{2}$/.test(country)) return null;
  const id = `${country}|${cell.areaLat}|${cell.areaLng}|${storeName.toLowerCase()}|${input.productId}`;
  const updatedAt = input.updatedAt && !Number.isNaN(Date.parse(input.updatedAt)) ? input.updatedAt : new Date(0).toISOString();
  const validUntil = input.validUntil && !Number.isNaN(Date.parse(input.validUntil))
    ? input.validUntil
    : new Date(Date.parse(updatedAt) + 14 * 86_400_000).toISOString();
  const unit = input.unit === "kg" || input.unit === "g" || input.unit === "l" || input.unit === "ml" || input.unit === "pack" || input.unit === "oz" || input.unit === "lb" ? input.unit : "pcs";
  return {
    id,
    country,
    areaLat: cell.areaLat,
    areaLng: cell.areaLng,
    storeName,
    productId: input.productId,
    promoCents,
    regularCents,
    currency: input.currency as CurrencyCode,
    updatedAt,
    unit,
    validUntil,
  };
}

function baseStoreId(id: string) {
  return id.split("~")[0] ?? id;
}

/** Exact branch if it is inside the radius; otherwise the nearest branch of the same shop that is. */
export function placeDealStore(state: AppState, storeId: string) {
  const center = mapCenter(state);
  const radiusKm = radiusMetersOf(state.settings.radiusMeters) / 1000;
  const stores = storesOnMap(state).filter((store) => store.lat != null && store.lng != null);
  const kmOf = (store: (typeof stores)[number]) => haversineKm(center, { lat: store.lat!, lng: store.lng! });
  const exact = stores.find((store) => store.id === storeId);
  if (exact && kmOf(exact) <= radiusKm + 0.05) return { store: exact, fallback: false };
  const root = baseStoreId(storeId);
  const sibling = stores
    .filter((store) => (store.id === root || store.id.startsWith(`${root}~`)) && kmOf(store) <= radiusKm + 0.05)
    .sort((left, right) => kmOf(left) - kmOf(right))[0];
  return sibling ? { store: sibling, fallback: true } : null;
}

function storeRoot(id: string) {
  return id.split("~")[0] ?? id;
}

function sameDealStore(state: AppState, dealStoreId: string, dealStoreName: string, itemStoreId: string) {
  if (!itemStoreId) return !dealStoreId && !dealStoreName;
  if (!dealStoreId && !dealStoreName) return true;
  if (dealStoreId && (itemStoreId === dealStoreId || storeRoot(itemStoreId) === storeRoot(dealStoreId))) return true;
  if (!dealStoreName) return false;
  const itemStore = state.stores.find((store) => store.id === itemStoreId || store.id === storeRoot(itemStoreId));
  return Boolean(itemStore && chainKey(itemStore.name) === chainKey(dealStoreName));
}

function sameDealUnit(dealUnit: string, itemUnit: string) {
  if (!dealUnit || !itemUnit) return true;
  return dealUnit === itemUnit;
}

/** Planned-cart match for a deal. Product and catalog keys only; store and unit must agree when both sides name them. */
export function dealInCart(state: AppState, productId: string, storeId = "", storeName = "", unit = "") {
  const id = productId.trim();
  if (!id) return false;
  const product = state.products.find((item) => item.id === id);
  const catalogId = product?.catalogId?.trim() ?? "";
  const dealStoreId = storeId.trim();
  const dealStoreName = storeName.trim();
  const dealUnit = (unit || product?.unit || "").trim();
  return state.list.some((item) => {
    const itemProduct = item.productId?.trim() ?? "";
    const itemCatalog = item.catalogId?.trim() ?? "";
    const sameProduct =
      (itemProduct.length > 0 && itemProduct === id) ||
      (catalogId.length > 0 && itemCatalog === catalogId) ||
      (catalogId.length > 0 && itemProduct === catalogId);
    if (!sameProduct) return false;
    if (!sameDealUnit(dealUnit, item.unit?.trim() ?? "")) return false;
    return sameDealStore(state, dealStoreId, dealStoreName, item.targetStoreId?.trim() ?? "");
  });
}

/** A home or radar offer leaves the visible pool once that product is already on the planned cart. */
export function offerInCart(state: AppState, offer: { productId: string; storeId?: string; storeName?: string; unit?: string }) {
  if (dealInCart(state, offer.productId, offer.storeId ?? "", offer.storeName ?? "", offer.unit ?? "")) return true;
  return onShoppingList(state, offer.productId);
}

export const RADAR_POOL_KEY = "ekonomka.radar-pool.v1";

export function readRadarPool(country: string): PublicDeal[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(RADAR_POOL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { country?: string; cards?: PublicDeal[] };
    if (parsed.country !== country || !Array.isArray(parsed.cards)) return [];
    return parsed.cards.flatMap((card) => {
      const clean = publicDeal({
        country: card.country,
        lat: card.areaLat,
        lng: card.areaLng,
        storeName: card.storeName,
        productId: card.productId,
        promoCents: card.promoCents,
        regularCents: card.regularCents,
        currency: card.currency,
        updatedAt: card.updatedAt,
        unit: card.unit,
        validUntil: card.validUntil,
      });
      return clean ? [clean] : [];
    });
  } catch {
    return [];
  }
}

/** Same city, radius, currency, and shop-mode filter for home and radar. */
export function visibleRadarOffers(state: AppState, now: number, cards: PublicDeal[], scope: "mine" | "all") {
  const local = catalogOffers(state, now);
  const regional = offersFromPool(state, cards, []);
  const seen = new Set(regional.map((offer) => `${chainKey(offer.storeName)}|${offer.productId}`));
  const source = regional.length ? [...regional, ...local.filter((offer) => !seen.has(`${chainKey(offer.storeName)}|${offer.productId}`))] : local;
  const radiusKm = radiusMetersOf(state.settings.radiusMeters) / 1000;
  const scoped = source.filter((offer) => offer.km <= radiusKm + 0.05 && (scope === "all" || storeMineRadar(state, offer.storeId, offer.storeName)));
  const matched = scoped.filter((offer) => offer.currency === state.settings.currency);
  return matched.length ? matched : scoped;
}

export function radarScopeOf(state: AppState): "mine" | "all" {
  return state.stores.some((store) => store.country === state.settings.country && store.preferred) ? "mine" : "all";
}

export function matchDeal(state: AppState, productId: string, now: number): DealMatch | null {
  if (dealInCart(state, productId)) return "cart";
  const forecast = forecastFor(state, productId, now);
  if (forecast && (forecast.status === "in_stock" || forecast.status === "running_low")) return "stock";
  if (purchasesOf(state, productId).length > 0) return "history";
  return null;
}

export function publishable(offer: RadarOffer): PublicDeal {
  return {
    id: offer.id,
    country: offer.country,
    areaLat: offer.areaLat,
    areaLng: offer.areaLng,
    storeName: offer.storeName,
    productId: offer.productId,
    promoCents: offer.promoCents,
    regularCents: offer.regularCents,
    currency: offer.currency,
    updatedAt: offer.updatedAt,
    unit: offer.unit,
    validUntil: offer.validUntil,
  };
}

export function catalogOffers(state: AppState, now: number): RadarOffer[] {
  const center = mapCenter(state);
  const updatedAt = new Date(now).toISOString();
  const offers: RadarOffer[] = [];
  let missed = 0;
  let moved = 0;
  for (const deal of activeDeals(state, now)) {
    if (!isRadarProduct(deal.productId)) continue;
    if (deal.validTo && Date.parse(deal.validTo) < now) {
      missed += 1;
      continue;
    }
    const placed = placeDealStore(state, deal.storeId);
    if (!placed || placed.store.lat == null || placed.store.lng == null) {
      missed += 1;
      continue;
    }
    if (placed.fallback) moved += 1;
    const store = placed.store;
    const lat = store.lat;
    const lng = store.lng;
    if (lat == null || lng == null) {
      missed += 1;
      continue;
    }
    const product = state.products.find((entry) => entry.id === deal.productId);
    const km = haversineKm(center, { lat, lng });
    const card = publicDeal({
      country: state.settings.country,
      lat,
      lng,
      storeName: store.name,
      productId: deal.productId,
      promoCents: toMinor(deal.promo, deal.currency),
      regularCents: toMinor(deal.regular, deal.currency),
      currency: deal.currency,
      updatedAt,
      unit: product?.unit,
      validUntil: deal.validTo,
    });
    if (!card) {
      missed += 1;
      continue;
    }
    offers.push({ ...card, storeId: store.id, lat, lng, km, source: "catalog" });
  }
  if (!offers.length || moved) {
    console.info("[radar] catalog", {
      country: state.settings.country,
      currency: state.settings.currency,
      city: mapCenter(state).city,
      radiusKm: radiusMetersOf(state.settings.radiusMeters) / 1000,
      kept: offers.length,
      moved,
      missed,
      reason: offers.length ? "branch-fallback" : missed ? "no-branch-in-radius" : "no-catalog-deals",
    });
  }
  return offers;
}

export function offersFromPool(state: AppState, cards: PublicDeal[], local: RadarOffer[]): RadarOffer[] {
  const center = mapCenter(state);
  const radiusKm = radiusMetersOf(state.settings.radiusMeters) / 1000;
  const known = new Set(local.map((offer) => `${offer.storeName.toLowerCase()}|${offer.productId}`));
  const stores = storesOnMap(state).filter((store) => store.lat != null && store.lng != null);
  const extra: RadarOffer[] = [];
  for (const card of cards) {
    const key = `${card.storeName.toLowerCase()}|${card.productId}`;
    if (known.has(key)) continue;
    if (card.validUntil && Date.parse(card.validUntil) < Date.now()) continue;
    const named = stores
      .filter((store) => store.lat != null && store.lng != null && store.name.toLowerCase() === card.storeName.toLowerCase())
      .filter((store) => haversineKm(center, { lat: store.lat!, lng: store.lng! }) <= radiusKm + 0.05)
      .sort(
        (a, b) =>
          haversineKm({ lat: card.areaLat, lng: card.areaLng }, { lat: a.lat!, lng: a.lng! }) -
          haversineKm({ lat: card.areaLat, lng: card.areaLng }, { lat: b.lat!, lng: b.lng! }),
      )[0];
    const lat = named?.lat ?? card.areaLat;
    const lng = named?.lng ?? card.areaLng;
    const km = haversineKm(center, { lat, lng });
    if (km > radiusKm + 0.05) continue;
    extra.push({
      ...card,
      storeId: named?.id ?? `area:${card.id}`,
      lat,
      lng,
      km,
      source: "area",
    });
  }
  return extra;
}
