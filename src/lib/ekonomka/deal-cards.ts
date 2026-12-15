import { activeDeals, mapCenter, onShoppingList, storesOnMap } from "./analytics";
import { fromCents, toCents } from "./ids";
import { haversineKm } from "./money";
import { forecastFor, purchasesOf } from "./predict";
import type { AppState, CurrencyCode } from "./types";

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

export function majorMoney(cents: number) {
  return fromCents(cents);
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
    updatedAt: input.updatedAt && !Number.isNaN(Date.parse(input.updatedAt)) ? input.updatedAt : new Date(0).toISOString(),
  };
}

export function matchDeal(state: AppState, productId: string, now: number): DealMatch | null {
  if (onShoppingList(state, productId)) return "cart";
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
  };
}

export function catalogOffers(state: AppState, now: number): RadarOffer[] {
  const center = mapCenter(state);
  const radiusKm = state.settings.radiusMeters / 1000;
  const stores = new Map(storesOnMap(state).map((store) => [store.id, store]));
  const updatedAt = new Date(now).toISOString();
  const offers: RadarOffer[] = [];
  for (const deal of activeDeals(state, now)) {
    if (!isRadarProduct(deal.productId)) continue;
    const store = stores.get(deal.storeId);
    if (!store || store.lat == null || store.lng == null) continue;
    const km = haversineKm(center, { lat: store.lat, lng: store.lng });
    if (km > radiusKm + 0.05) continue;
    const card = publicDeal({
      country: state.settings.country,
      lat: store.lat,
      lng: store.lng,
      storeName: store.name,
      productId: deal.productId,
      promoCents: toCents(deal.promo),
      regularCents: toCents(deal.regular),
      currency: deal.currency,
      updatedAt,
    });
    if (!card) continue;
    offers.push({ ...card, storeId: store.id, lat: store.lat, lng: store.lng, km, source: "catalog" });
  }
  return offers;
}

export function offersFromPool(state: AppState, cards: PublicDeal[], local: RadarOffer[]): RadarOffer[] {
  const center = mapCenter(state);
  const radiusKm = state.settings.radiusMeters / 1000;
  const known = new Set(local.map((offer) => `${offer.storeName.toLowerCase()}|${offer.productId}`));
  const stores = storesOnMap(state).filter((store) => store.lat != null && store.lng != null);
  const extra: RadarOffer[] = [];
  for (const card of cards) {
    const key = `${card.storeName.toLowerCase()}|${card.productId}`;
    if (known.has(key)) continue;
    const named = stores
      .filter((store) => store.lat != null && store.lng != null && store.name.toLowerCase() === card.storeName.toLowerCase())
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
