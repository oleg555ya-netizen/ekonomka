import { alignedPlace, chainKey, citiesFor } from "./catalog";
import { haversineKm } from "./money";
import type { StoreCategory, Tone } from "./types";

export const RADAR_PLACE_CATS = ["grocery", "restaurant", "fuel", "auto", "home", "drugstore", "other"] as const;
export type RadarPlaceCat = (typeof RADAR_PLACE_CATS)[number];

export type RadarPlace = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  km: number;
  category: RadarPlaceCat;
  tone: Tone;
  source: "catalog" | "map";
};

const TONES: Tone[] = ["navy", "teal", "persimmon", "sand", "mist"];

export function catalogPlaceCategory(category: StoreCategory | string | undefined): RadarPlaceCat {
  if (category === "drugstore") return "drugstore";
  if (category === "home") return "home";
  if (category === "grocery" || category === "bakery" || category === "market") return "grocery";
  return "other";
}

function osmCategory(tags: Record<string, string>): RadarPlaceCat {
  const shop = tags.shop ?? "";
  const amenity = tags.amenity ?? "";
  if (amenity === "fuel" || shop === "fuel") return "fuel";
  if (amenity === "restaurant" || amenity === "cafe" || amenity === "fast_food" || amenity === "food_court") return "restaurant";
  if (shop === "car" || shop === "car_repair" || shop === "car_parts" || amenity === "car_wash" || shop === "tyres") return "auto";
  if (shop === "furniture" || shop === "hardware" || shop === "doityourself" || shop === "houseware" || shop === "interior_decoration") return "home";
  if (shop === "chemist" || shop === "pharmacy" || amenity === "pharmacy") return "drugstore";
  if (shop === "supermarket" || shop === "convenience" || shop === "greengrocer" || shop === "butcher" || shop === "bakery" || shop === "mall" || shop === "general") return "grocery";
  if (shop) return "other";
  return "other";
}

function pointOf(row: { lat?: number; lon?: number; center?: { lat?: number; lon?: number } }) {
  const lat = Number(row.lat ?? row.center?.lat);
  const lng = Number(row.lon ?? row.center?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

/** Nearby places from OpenStreetMap. Empty when the map lookup cannot run. */
export async function loadMapPlaces(lat: number, lng: number, radiusKm: number): Promise<RadarPlace[]> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radiusKm) || radiusKm <= 0) return [];
  const meters = Math.round(Math.min(50, Math.max(0.5, radiusKm)) * 1000);
  const query = `[out:json][timeout:12];
(
  nwr["shop"](around:${meters},${lat},${lng});
  nwr["amenity"~"^(restaurant|cafe|fast_food|fuel|pharmacy|car_wash)$"](around:${meters},${lat},${lng});
);
out center 80;`;
  try {
    const response = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!response.ok) return [];
    const data = (await response.json()) as { elements?: { id?: number; type?: string; lat?: number; lon?: number; center?: { lat?: number; lon?: number }; tags?: Record<string, string> }[] };
    const origin = { lat, lng };
    const places: RadarPlace[] = [];
    for (const row of data.elements ?? []) {
      const name = row.tags?.name?.trim();
      const point = pointOf(row);
      if (!name || !point) continue;
      const km = haversineKm(origin, point);
      if (km > radiusKm + 0.05) continue;
      places.push({
        id: `map:${row.type ?? "n"}:${row.id ?? `${point.lat},${point.lng}`}`,
        name,
        lat: point.lat,
        lng: point.lng,
        km,
        category: osmCategory(row.tags ?? {}),
        tone: TONES[places.length % TONES.length]!,
        source: "map",
      });
    }
    return places.sort((left, right) => left.km - right.km || left.name.localeCompare(right.name));
  } catch {
    return [];
  }
}

/** Map center from a GPS/city fix, or from the saved city or postal code. */
export function radarMapPoint(country: string, city: string, postal: string, lat?: number, lng?: number) {
  if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  const named = city.trim();
  if (named) {
    const aligned = alignedPlace(country, named, null);
    if (Number.isFinite(aligned.lat) && Number.isFinite(aligned.lng)) return { lat: aligned.lat, lng: aligned.lng };
  }
  const code = postal.trim();
  const byPostal = code ? citiesFor(country).find((place) => place.postal === code) : null;
  if (byPostal && Number.isFinite(byPostal.lat) && Number.isFinite(byPostal.lng)) return { lat: byPostal.lat, lng: byPostal.lng };
  const fallback = alignedPlace(country, named, null);
  if (Number.isFinite(fallback.lat) && Number.isFinite(fallback.lng)) return { lat: fallback.lat, lng: fallback.lng };
  return null;
}

export function mergeRadarPlaces(catalog: RadarPlace[], mapped: RadarPlace[]) {
  const seen = new Set(catalog.map((place) => chainKey(place.name)).filter(Boolean));
  const extra = mapped.filter((place) => {
    const key = chainKey(place.name);
    if (key && seen.has(key)) return false;
    if (key) seen.add(key);
    return true;
  });
  return [...catalog, ...extra].sort((left, right) => left.km - right.km || left.name.localeCompare(right.name));
}
