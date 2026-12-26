import { nearestCity } from "./catalog";

export type GeoFix = { lat: number; lng: number; accuracy: number | null };
export type GeoResult =
  | { ok: true; fix: GeoFix }
  | { ok: false; reason: "denied" | "unavailable" | "insecure" | "timeout" | "unsupported" };

export type ResolvedPlace = { city: string; postal: string };

/** Town and postal code for this point: a catalog city within 12 km, otherwise the reverse-geocoded locality. */
export async function resolvePlace(country: string, lat: number, lng: number, lang: string): Promise<ResolvedPlace> {
  const close = nearestCity(country, lat, lng, 12);
  if (close) return { city: close.city, postal: (close.postal || "").trim() };
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("zoom", "12");
    url.searchParams.set("accept-language", lang);
    const response = await fetch(url);
    if (response.ok) {
      const data = (await response.json()) as { address?: Record<string, string>; name?: string };
      const address = data.address ?? {};
      const name = address.city || address.town || address.village || address.municipality || address.hamlet || data.name || "";
      return { city: name.trim(), postal: (address.postcode || "").trim() };
    }
  } catch {
    /* The point stays usable even when the name lookup cannot run. */
  }
  return { city: "", postal: "" };
}

/** Town name that belongs to this point: a catalog city within 12 km, otherwise the reverse-geocoded locality. */
export async function resolveLocality(country: string, lat: number, lng: number, lang: string): Promise<string> {
  return (await resolvePlace(country, lat, lng, lang)).city;
}

export function requestDeviceLocation(): Promise<GeoResult> {
  if (typeof window === "undefined" || typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve({ ok: false, reason: "unsupported" });
  }
  if (!window.isSecureContext) return Promise.resolve({ ok: false, reason: "insecure" });
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, reason: "timeout" });
    }, 14000);
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            resolve({ ok: false, reason: "unavailable" });
            return;
          }
          const accuracy = position.coords.accuracy;
          resolve({ ok: true, fix: { lat, lng, accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null } });
        },
        (error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve({ ok: false, reason: error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "unavailable" });
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
      );
    } catch {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({ ok: false, reason: "unavailable" });
    }
  });
}
