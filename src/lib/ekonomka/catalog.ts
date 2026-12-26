import { EUROPE_BUDGETS, EUROPE_CITIES, EUROPE_COUNTRIES, EUROPE_CURRENCIES, EUROPE_LANGUAGES, EUROPE_PLACES, EUROPE_STORES } from "./europe";
import { canonicalCityId } from "./city-names";
import { messages } from "./i18n";
import { haversineKm } from "./money";
import type { CurrencyCode, RegionCode, Store, StoreCategory, Tone } from "./types";

export type LanguageOption = { id: string; name: string; native: string };

export const LANGUAGES: LanguageOption[] = [
  { id: "en", name: "English", native: "English" },
  { id: "en-US", name: "English (US)", native: "English (US)" },
  { id: "en-CA", name: "English (Canada)", native: "English (Canada)" },
  { id: "uk", name: "Ukrainian", native: "Українська" },
  { id: "ru", name: "Russian", native: "Русский" },
  { id: "de", name: "German", native: "Deutsch" },
  { id: "pl", name: "Polish", native: "Polski" },
  { id: "fr", name: "French", native: "Français" },
  { id: "es", name: "Spanish", native: "Español" },
  { id: "it", name: "Italian", native: "Italiano" },
  { id: "cs", name: "Czech", native: "Čeština" },
  { id: "nl", name: "Dutch", native: "Nederlands" },
  ...EUROPE_LANGUAGES,
];

export type CountryOption = { id: string; name: string; currency: CurrencyCode };

export type RegionOption = {
  id: RegionCode;
  name: string;
  blurb: string;
  currency: CurrencyCode;
  unitSystem: "METRIC" | "IMPERIAL";
  countries: CountryOption[];
};

export const REGIONS: RegionOption[] = [
  {
    id: "UA",
    name: "Ukraine",
    blurb: "ATB, Silpo, Novus and the shops you already use",
    currency: "UAH",
    unitSystem: "METRIC",
    countries: [{ id: "UA", name: "Ukraine", currency: "UAH" }],
  },
  {
    id: "EU",
    name: "Europe",
    blurb: "Pick a country to load its supermarket chains",
    currency: "EUR",
    unitSystem: "METRIC",
    countries: [
      { id: "DE", name: "Germany", currency: "EUR" },
      { id: "PL", name: "Poland", currency: "PLN" },
      { id: "FR", name: "France", currency: "EUR" },
      { id: "ES", name: "Spain", currency: "EUR" },
      { id: "IT", name: "Italy", currency: "EUR" },
      { id: "NL", name: "Netherlands", currency: "EUR" },
      { id: "CZ", name: "Czechia", currency: "CZK" },
      ...EUROPE_COUNTRIES,
    ],
  },
  {
    id: "US",
    name: "United States",
    blurb: "Walmart, Target, Aldi, Trader Joe's and more",
    currency: "USD",
    unitSystem: "IMPERIAL",
    countries: [{ id: "US", name: "United States", currency: "USD" }],
  },
  {
    id: "CA",
    name: "Canada",
    blurb: "Loblaws, No Frills, Metro, Shoppers and more",
    currency: "CAD",
    unitSystem: "METRIC",
    countries: [{ id: "CA", name: "Canada", currency: "CAD" }],
  },
];

export const CURRENCIES: { id: CurrencyCode; label: string }[] = [
  { id: "USD", label: "US dollar" },
  { id: "EUR", label: "Euro" },
  { id: "UAH", label: "Hryvnia" },
  { id: "CAD", label: "Canadian dollar" },
  { id: "PLN", label: "Zloty" },
  { id: "GBP", label: "Pound sterling" },
  { id: "CZK", label: "Czech koruna" },
  ...EUROPE_CURRENCIES,
];

const TONES: Tone[] = ["navy", "teal", "persimmon", "sand", "mist"];

type SeedStore = { name: string; category?: StoreCategory };

const BY_COUNTRY: Record<string, SeedStore[]> = {
  UA: [
    { name: "ATB" },
    { name: "Silpo" },
    { name: "Novus" },
    { name: "Fora" },
    { name: "Varus" },
    { name: "Auchan" },
    { name: "Rozetka", category: "online" },
    { name: "Epicentr", category: "home" },
    { name: "EVA", category: "drugstore" },
    { name: "Watsons", category: "drugstore" },
  ],
  DE: [
    { name: "Lidl" },
    { name: "Aldi" },
    { name: "Rewe" },
    { name: "Edeka" },
    { name: "Kaufland" },
    { name: "dm", category: "drugstore" },
    { name: "Rossmann", category: "drugstore" },
  ],
  PL: [
    { name: "Biedronka" },
    { name: "Lidl" },
    { name: "Zabka" },
    { name: "Carrefour" },
    { name: "Rossmann", category: "drugstore" },
  ],
  FR: [
    { name: "Carrefour" },
    { name: "E.Leclerc" },
    { name: "Auchan" },
    { name: "Lidl" },
    { name: "Intermarche" },
    { name: "Monoprix" },
  ],
  ES: [
    { name: "Mercadona" },
    { name: "Lidl" },
    { name: "Carrefour" },
    { name: "Dia" },
    { name: "Alcampo" },
  ],
  IT: [
    { name: "Esselunga" },
    { name: "Conad" },
    { name: "Coop" },
    { name: "Lidl" },
    { name: "Eurospin" },
  ],
  NL: [
    { name: "Albert Heijn" },
    { name: "Jumbo" },
    { name: "Lidl" },
    { name: "Aldi" },
    { name: "Etos", category: "drugstore" },
  ],
  CZ: [
    { name: "Albert" },
    { name: "Lidl" },
    { name: "Kaufland" },
    { name: "Tesco" },
    { name: "dm", category: "drugstore" },
  ],
  US: [
    { name: "Walmart" },
    { name: "Target" },
    { name: "Costco" },
    { name: "Kroger" },
    { name: "Aldi" },
    { name: "Trader Joe's" },
    { name: "Whole Foods" },
    { name: "CVS", category: "drugstore" },
    { name: "Walgreens", category: "drugstore" },
  ],
  CA: [
    { name: "Loblaws" },
    { name: "No Frills" },
    { name: "Real Canadian Superstore" },
    { name: "Metro" },
    { name: "Sobeys" },
    { name: "Walmart Canada" },
    { name: "Costco Canada" },
    { name: "Shoppers Drug Mart", category: "drugstore" },
    { name: "FreshCo" },
    { name: "Food Basics" },
    { name: "Dollarama" },
  ],
  ...EUROPE_STORES,
};

export const AFFILIATES: Record<string, string> = {
  "us-walmart": "https://www.walmart.com",
  "us-target": "https://www.target.com",
  "us-costco": "https://www.costco.com",
  "us-kroger": "https://www.kroger.com",
  "us-aldi": "https://www.aldi.us",
  "us-whole-foods": "https://www.wholefoodsmarket.com",
  "us-cvs": "https://www.cvs.com",
  "us-walgreens": "https://www.walgreens.com",
  "us-trader-joe-s": "https://www.traderjoes.com",
  "ca-loblaws": "https://www.loblaws.ca",
  "ca-metro": "https://www.metro.ca",
  "ca-dollarama": "https://www.dollarama.com",
  "de-lidl": "https://www.lidl.de",
  "de-aldi": "https://www.aldi.de",
  "ua-silpo": "https://silpo.ua",
  "ua-atb": "https://www.atbmarket.com",
};

export type Place = { lat: number; lng: number; city: string; postal?: string };

export const PLACES: Record<string, Place> = {
  UA: { lat: 50.4501, lng: 30.5234, city: "Kyiv" },
  DE: { lat: 52.52, lng: 13.405, city: "Berlin" },
  PL: { lat: 52.2297, lng: 21.0122, city: "Warsaw" },
  FR: { lat: 48.8566, lng: 2.3522, city: "Paris" },
  ES: { lat: 40.4168, lng: -3.7038, city: "Madrid" },
  IT: { lat: 45.4642, lng: 9.19, city: "Milan" },
  NL: { lat: 52.3676, lng: 4.9041, city: "Amsterdam" },
  CZ: { lat: 50.0755, lng: 14.4378, city: "Prague" },
  US: { lat: 30.2672, lng: -97.7431, city: "Austin" },
  CA: { lat: 43.6532, lng: -79.3832, city: "Toronto" },
  ...EUROPE_PLACES,
};

const DISTANCES_KM = [0.6, 1.3, 2.2, 2.9, 4.6, 7.5, 11, 14, 18];

export function regionById(id: RegionCode) {
  return REGIONS.find((region) => region.id === id) ?? REGIONS[2]!;
}

export const CITIES: Record<string, Place[]> = {
  UA: [
    { lat: 50.4501, lng: 30.5234, city: "Kyiv" },
    { lat: 49.8397, lng: 24.0297, city: "Lviv" },
    { lat: 49.9935, lng: 36.2304, city: "Kharkiv" },
    { lat: 46.4825, lng: 30.7233, city: "Odesa" },
    { lat: 48.4647, lng: 35.0462, city: "Dnipro" },
  ],
  DE: [
    { lat: 52.52, lng: 13.405, city: "Berlin" },
    { lat: 53.5511, lng: 9.9937, city: "Hamburg" },
    { lat: 48.1351, lng: 11.582, city: "Munich" },
    { lat: 50.9375, lng: 6.9603, city: "Cologne" },
    { lat: 50.1109, lng: 8.6821, city: "Frankfurt" },
    { lat: 49.5489, lng: 8.6669, city: "Weinheim", postal: "69469" },
  ],
  PL: [
    { lat: 52.2297, lng: 21.0122, city: "Warsaw" },
    { lat: 50.0647, lng: 19.945, city: "Krakow" },
    { lat: 54.352, lng: 18.6466, city: "Gdansk" },
    { lat: 51.1079, lng: 17.0385, city: "Wroclaw" },
  ],
  FR: [
    { lat: 48.8566, lng: 2.3522, city: "Paris" },
    { lat: 45.764, lng: 4.8357, city: "Lyon" },
    { lat: 43.2965, lng: 5.3698, city: "Marseille" },
  ],
  ES: [
    { lat: 40.4168, lng: -3.7038, city: "Madrid" },
    { lat: 41.3874, lng: 2.1686, city: "Barcelona" },
    { lat: 37.3891, lng: -5.9845, city: "Seville" },
  ],
  IT: [
    { lat: 45.4642, lng: 9.19, city: "Milan" },
    { lat: 41.9028, lng: 12.4964, city: "Rome" },
    { lat: 45.4384, lng: 10.9916, city: "Verona" },
  ],
  NL: [
    { lat: 52.3676, lng: 4.9041, city: "Amsterdam" },
    { lat: 51.9225, lng: 4.4792, city: "Rotterdam" },
    { lat: 52.0907, lng: 5.1214, city: "Utrecht" },
  ],
  CZ: [
    { lat: 50.0755, lng: 14.4378, city: "Prague" },
    { lat: 49.1951, lng: 16.6068, city: "Brno" },
  ],
  US: [
    { lat: 30.2672, lng: -97.7431, city: "Austin" },
    { lat: 40.7128, lng: -74.006, city: "New York" },
    { lat: 34.0522, lng: -118.2437, city: "Los Angeles" },
    { lat: 41.8781, lng: -87.6298, city: "Chicago" },
  ],
  CA: [
    { lat: 43.6532, lng: -79.3832, city: "Toronto" },
    { lat: 45.5017, lng: -73.5673, city: "Montreal" },
    { lat: 49.2827, lng: -123.1207, city: "Vancouver" },
  ],
  ...EUROPE_CITIES,
};

export function citiesFor(country: string): Place[] {
  const list = CITIES[country] ?? [placeFor(country)];
  const home = placeFor(country);
  return list.some((place) => place.city === home.city) ? list : [home, ...list];
}

export function placeFor(country: string): Place {
  return PLACES[country] ?? PLACES.US!;
}

export function nearestCity(country: string, lat: number, lng: number, maxKm = 80): Place | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: Place | null = null;
  let bestKm = maxKm;
  for (const city of citiesFor(country)) {
    const km = haversineKm({ lat, lng }, city);
    if (km <= bestKm) {
      best = city;
      bestKm = km;
    }
  }
  return best;
}

function catalogCity(country: string, placeName?: string) {
  const id = canonicalCityId(placeName?.trim() ?? "");
  if (!id) return undefined;
  return citiesFor(country).find((city) => city.city === id);
}

function knownCity(country: string, placeName?: string) {
  return catalogCity(country, placeName)?.city ?? "";
}

function isCountryLabel(country: string, placeName: string) {
  const name = placeName.trim().toLowerCase();
  if (!name || name === country.toLowerCase()) return true;
  const key = `country.${country}`;
  return Object.values(messages).some((table) => table[key]?.toLowerCase() === name);
}

/** A catalog city name matches a point only when the point is actually in that city. */
const CITY_MATCH_KM = 12;

export function cityLabel(country: string, lat: number, lng: number, placeName?: string): string {
  const named = placeName?.trim() ?? "";
  const known = knownCity(country, named);
  if (known) return known;
  if (named && !isCountryLabel(country, named)) return named;
  const close = nearestCity(country, lat, lng, CITY_MATCH_KM)?.city;
  if (close) return close;
  return "";
}

/**
 * One place for the title, the marker, and the search circle.
 * A saved catalog city that sits far from the stored point wins: the marker moves to that city.
 * A point inside the city keeps its exact coordinates. Any other name stays on its own point.
 */
export function alignedPlace(
  country: string,
  placeName: string | undefined,
  coords?: { lat: number; lng: number } | null,
): { lat: number; lng: number; city: string; snapped: boolean } {
  const named = placeName?.trim() ?? "";
  const known = catalogCity(country, named);
  const point = coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng) ? coords : null;
  if (known) {
    if (point && haversineKm(point, known) <= CITY_MATCH_KM) return { lat: point.lat, lng: point.lng, city: known.city, snapped: false };
    const moved = !point || haversineKm(point, known) > CITY_MATCH_KM;
    return { lat: known.lat, lng: known.lng, city: known.city, snapped: moved };
  }
  if (named && !isCountryLabel(country, named)) {
    if (point) {
      const atPoint = cityLabel(country, point.lat, point.lng, "");
      const sameName = !atPoint || canonicalCityId(atPoint) === canonicalCityId(named) || atPoint.trim().toLowerCase() === named.toLowerCase();
      if (sameName) return { lat: point.lat, lng: point.lng, city: named, snapped: false };
    }
    return { lat: Number.NaN, lng: Number.NaN, city: named, snapped: false };
  }
  if (point) return { lat: point.lat, lng: point.lng, city: cityLabel(country, point.lat, point.lng, named), snapped: false };
  const place = placeFor(country);
  return { lat: place.lat, lng: place.lng, city: place.city, snapped: false };
}

/** City for the deals line. A saved country name is not used in place of a town. */
export function displayCity(country: string, placeName: string | undefined, coords?: { lat: number; lng: number } | null) {
  return alignedPlace(country, placeName, coords).city || placeFor(country).city;
}

export function nearbyPlaceName(country: string, placeName: string, _hasAnchor: boolean) {
  return displayCity(country, placeName, null);
}

export function defaultBudget(currency: CurrencyCode) {
  switch (currency) {
    case "USD":
      return 800;
    case "EUR":
      return 700;
    case "UAH":
      return 20000;
    case "CAD":
      return 900;
    case "PLN":
      return 2800;
    case "GBP":
      return 600;
    case "CZK":
      return 16000;
    default:
      return EUROPE_BUDGETS[currency] ?? 800;
  }
}

function slug(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function storesFor(region: RegionCode, country: string): Store[] {
  const names = BY_COUNTRY[country] ?? BY_COUNTRY.US!;
  return names.map((item, index) => ({
    id: `${country.toLowerCase()}-${slug(item.name)}`,
    name: item.name,
    region,
    country,
    tone: TONES[index % TONES.length]!,
    preferred: false,
    system: true,
    category: item.category ?? "grocery",
  }));
}

const MULTI_BRANCH = new Set([
  "lidl", "edeka", "aldi", "rewe", "kaufland", "dm", "rossmann", "penny", "netto",
  "biedronka", "zabka", "carrefour", "auchan", "leclerc", "e.leclerc", "intermarche",
  "mercadona", "dia", "alcampo", "esselunga", "conad", "coop", "eurospin",
  "albert heijn", "jumbo", "etos", "albert", "tesco",
  "walmart", "target", "kroger", "cvs", "walgreens",
  "atb", "silpo", "novus", "fora", "varus", "eva", "watsons",
  "loblaws", "no frills", "metro", "sobeys", "freshco", "food basics", "dollarama",
]);

const AREA_DIRS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;

export function branchCountFor(name: string) {
  return MULTI_BRANCH.has(name.trim().toLowerCase()) ? 3 : 1;
}

const CHAINS = [...MULTI_BRANCH].sort((left, right) => right.length - left.length);

/** Chain id for "Edeka Center" and "Edeka", so farther branches can share one list row. */
export function chainKey(name: string) {
  const head = name.split(/[·|,]/)[0]?.trim().toLowerCase().replace(/\s+/g, " ") ?? "";
  const hit = CHAINS.find((chain) => head === chain || head.startsWith(`${chain} `));
  return hit ?? head;
}

export function nearestByChain<T extends { km: number }>(rows: T[], nameOf: (row: T) => string) {
  const sorted = [...rows].sort((left, right) => left.km - right.km || nameOf(left).localeCompare(nameOf(right)));
  const seen = new Set<string>();
  const nearest: T[] = [];
  for (const row of sorted) {
    const key = chainKey(nameOf(row));
    if (!key || seen.has(key)) continue;
    seen.add(key);
    nearest.push(row);
  }
  return nearest;
}

export function branchIdFor(storeId: string, name: string, productId: string) {
  const count = branchCountFor(name);
  if (count <= 1) return storeId;
  let hash = 0;
  for (const char of productId) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  const slot = hash % count;
  return slot === 0 ? storeId : `${storeId}~${slot}`;
}

export function areaKey(address?: string) {
  if (!address?.startsWith("area:")) return "";
  const key = address.slice(5);
  return AREA_DIRS.includes(key as (typeof AREA_DIRS)[number]) ? key : "";
}

function dirFromAngle(rad: number) {
  const deg = ((rad * 180) / Math.PI + 360) % 360;
  return AREA_DIRS[Math.round(deg / 45) % AREA_DIRS.length]!;
}

function offsetPoint(lat: number, lng: number, km: number, angle: number) {
  const lat2 = lat + (km / 111) * Math.cos(angle);
  const lng2 = lng + (km / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)))) * Math.sin(angle);
  return { lat: lat2, lng: lng2 };
}

function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const x = (a.lat - b.lat) * 111;
  const y = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(x, y);
}

/** One chain becomes several points. Each point keeps its own coordinates and district. */
export function withBranches(stores: Store[], place: Place): Store[] {
  const out: Store[] = [];
  for (const store of stores) {
    const count = store.system && store.lat != null && store.lng != null ? branchCountFor(store.name) : 1;
    for (let slot = 0; slot < count; slot += 1) {
      if (slot === 0) {
        const angle = Math.atan2(store.lng! - place.lng, store.lat! - place.lat);
        const keep = store.address && !store.address.startsWith("area:") && !store.system ? store.address : `area:${dirFromAngle(angle)}`;
        out.push({ ...store, address: keep });
        continue;
      }
      const angle = ((slot * 2 + 1) * Math.PI) / count + (store.name.length % 5) * 0.17;
      const point = offsetPoint(store.lat!, store.lng!, 1.15 + slot * 1.35, angle);
      out.push({
        ...store,
        id: `${store.id}~${slot}`,
        lat: point.lat,
        lng: point.lng,
        preferred: false,
        address: `area:${dirFromAngle(angle)}`,
      });
    }
  }
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        const a = out[i]!;
        const b = out[j]!;
        if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) continue;
        const km = kmBetween({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng });
        if (km >= 0.55) continue;
        const mover = a.id.includes("~") ? a : b.id.includes("~") ? b : null;
        if (!mover || mover.lat == null || mover.lng == null) continue;
        const other = mover === a ? b : a;
        const dLat = mover.lat - other.lat! || 0.001;
        const dLng = mover.lng - other.lng! || 0.001;
        const norm = Math.hypot(dLat, dLng) || 1;
        const shift = ((0.6 - km) / 111) / norm;
        mover.lat += dLat * shift;
        mover.lng += dLng * shift;
        mover.address = `area:${dirFromAngle(Math.atan2(mover.lng - place.lng, mover.lat - place.lat))}`;
      }
    }
  }
  return out;
}

export function locateStores(stores: Store[], place: Place): Store[] {
  const ordered = [...stores].sort((a, b) => Number(b.preferred) - Number(a.preferred) || a.name.localeCompare(b.name));
  let slot = 0;
  const located = new Map<string, Store>();
  for (const store of ordered) {
    if (!store.system) {
      located.set(store.id, store);
      continue;
    }
    const km = DISTANCES_KM[slot % DISTANCES_KM.length]!;
    const angle = slot * 0.95;
    slot += 1;
    const lat = place.lat + (km / 111) * Math.cos(angle);
    const lng = place.lng + (km / (111 * Math.cos((place.lat * Math.PI) / 180))) * Math.sin(angle);
    located.set(store.id, {
      ...store,
      lat,
      lng,
      address: store.address ?? `${store.name}, ${place.city}`,
    });
  }
  return stores.map((store) => located.get(store.id) ?? store);
}

export const FREE_LOYALTY_LIMIT = 5;
export const FREE_BANK_LIMIT = 2;

export const CATEGORY_SEEDS = [
  { id: "dairy", name: "Dairy", icon: "milk", defaultCycleDays: 6 },
  { id: "produce", name: "Produce", icon: "apple", defaultCycleDays: 5 },
  { id: "pantry", name: "Pantry", icon: "wheat", defaultCycleDays: 21 },
  { id: "bakery", name: "Bakery", icon: "croissant", defaultCycleDays: 4 },
  { id: "meat", name: "Meat & fish", icon: "beef", defaultCycleDays: 5 },
  { id: "home", name: "Home care", icon: "sparkles", defaultCycleDays: 40 },
  { id: "care", name: "Personal care", icon: "heart", defaultCycleDays: 28 },
  { id: "pet", name: "Pets", icon: "paw", defaultCycleDays: 18 },
  { id: "drinks", name: "Drinks", icon: "cup", defaultCycleDays: 7 },
  { id: "frozen", name: "Frozen", icon: "snow", defaultCycleDays: 14 },
  { id: "snacks", name: "Snacks", icon: "cookie", defaultCycleDays: 10 },
];
