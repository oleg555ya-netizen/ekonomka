import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronDown, LocateFixed } from "lucide-react";
import { toast } from "sonner";
import { mapCenter, nearby, storeMineRadar } from "@/lib/ekonomka/analytics";
import { alignedPlace, citiesFor, nearestCity, type Place } from "@/lib/ekonomka/catalog";
import { canonicalCityId } from "@/lib/ekonomka/city-names";
import { useCart } from "@/lib/ekonomka/context";
import { requestDeviceLocation, resolvePlace } from "@/lib/ekonomka/geo";
import { addToList, rememberPlace, restoreSavedPlace, setConsents, setDistanceUnit, setRadius } from "@/lib/ekonomka/mutate";
import { dealInCart, radarScopeOf, readRadarPool } from "@/lib/ekonomka/deal-cards";
import { convertMinor, formatRadius, fromMinor, prefersMetricDistance } from "@/lib/ekonomka/money";
import { getLanguage, localizeCity, useT } from "@/lib/ekonomka/i18n";
import { setDealsView, takeRadarArm } from "@/lib/ekonomka/nav";
import { radiusMetersOf } from "@/lib/ekonomka/upgrade";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { catalogPlaceCategory, loadMapPlaces, mergeRadarPlaces, RADAR_PLACE_CATS, type RadarPlace, type RadarPlaceCat } from "@/lib/ekonomka/radar-places";
import type { Tone, Unit } from "@/lib/ekonomka/types";
import { openStoreRoute, RadarStores } from "./radar-stores";
import { SchematicRadar } from "./schematic-radar";
import { BrandMark } from "./brand-mark";
import { buzz, chipOff, chipOn } from "./ui";

function knownPlace(country: string, query: string, lang: string): Place | null {
  const needle = query.trim().toLowerCase();
  if (!needle) return null;
  const id = canonicalCityId(query);
  return (
    citiesFor(country).find((city) => {
      const names = [city.city, localizeCity(city.city, lang), localizeCity(city.city, lang, "from")];
      return names.some((name) => name.trim().toLowerCase() === needle) || city.city === id;
    }) ?? null
  );
}

async function searchPlace(params: Record<string, string>, country: string, lang: string) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("countrycodes", country.toLowerCase());
  url.searchParams.set("accept-language", lang);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url);
  if (!response.ok) return null;
  const rows = (await response.json()) as { lat?: string; lon?: string; type?: string; class?: string }[];
  const hits = rows
    .map((row) => {
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const cityish = row.type === "city" || row.type === "administrative" || row.class === "place" ? 1 : 0;
      return { lat, lng, cityish };
    })
    .filter((row): row is { lat: number; lng: number; cityish: number } => row != null)
    .sort((a, b) => b.cityish - a.cityish);
  return hits[0] ?? null;
}

async function findTypedPlace(city: string, postal: string, country: string, lang: string) {
  const cityQuery = city.trim();
  const postalQuery = postal.trim();
  if (!cityQuery && !postalQuery) return null;
  const known = cityQuery && !postalQuery ? knownPlace(country, cityQuery, lang) : null;
  if (known) return { lat: known.lat, lng: known.lng, placeName: known.city };
  try {
    const hit = postalQuery
      ? await searchPlace(cityQuery ? { postalcode: postalQuery, city: cityQuery } : { postalcode: postalQuery }, country, lang)
      : await searchPlace({ q: cityQuery }, country, lang);
    if (!hit) {
      const fallback = cityQuery ? knownPlace(country, cityQuery, lang) : null;
      return fallback ? { lat: fallback.lat, lng: fallback.lng, placeName: fallback.city } : null;
    }
    const near = nearestCity(country, hit.lat, hit.lng, 12);
    const typed = cityQuery ? knownPlace(country, cityQuery, lang) : null;
    if (typed && near && typed.city === near.city) return { lat: near.lat, lng: near.lng, placeName: near.city };
    if (!cityQuery && near) return { lat: hit.lat, lng: hit.lng, placeName: near.city };
    return { lat: hit.lat, lng: hit.lng, placeName: cityQuery || near?.city || postalQuery };
  } catch {
    const fallback = cityQuery ? knownPlace(country, cityQuery, lang) : null;
    return fallback ? { lat: fallback.lat, lng: fallback.lng, placeName: fallback.city } : null;
  }
}

export function DealsView({ embedded = false }: { embedded?: boolean }) {
  const { state, update } = useCart();
  const t = useT();
  const router = useRouter();
  const navigate = useNavigate();
  const canBack = useCanGoBack();
  const [placeOpen, setPlaceOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [mapDown, setMapDown] = useState(false);
  const now = useMemo(() => Date.now(), [state]);
  const [selected, setSelected] = useState<string | null>(null);
  const [scope, setScope] = useState<"mine" | "all">(() => radarScopeOf(state));
  const [mapPlaces, setMapPlaces] = useState<RadarPlace[]>([]);
  const [placeCat, setPlaceCat] = useState<"all" | RadarPlaceCat>("all");
  const [routeNote, setRouteNote] = useState("");
  const [poolCards, setPoolCards] = useState(() => readRadarPool(state.settings.country));
  const imperial = !prefersMetricDistance(state.settings);
  const radiusKm = radiusMetersOf(state.settings.radiusMeters) / 1000;
  const distanceUnit = state.settings.distanceUnit === "auto" ? (imperial ? "mi" : "km") : state.settings.distanceUnit;
  const pins = useMemo(() => {
    const catalog = nearby(state, radiusKm)
      .filter(({ store }) => scope === "all" || storeMineRadar(state, store.id, store.name))
      .filter(({ store }) => scope !== "all" || placeCat === "all" || catalogPlaceCategory(store.category) === placeCat)
      .map(({ store, km }) => ({
        id: store.id,
        name: store.name,
        lat: store.lat,
        lng: store.lng,
        tone: store.tone,
        km,
        category: catalogPlaceCategory(store.category),
        source: "catalog" as const,
      }));
    if (scope !== "all") return catalog;
    const mapped = mergeRadarPlaces(
      catalog.map((row) => ({ ...row, lat: row.lat ?? 0, lng: row.lng ?? 0 })),
      mapPlaces.filter((place) => placeCat === "all" || place.category === placeCat),
    );
    return mapped;
  }, [state, radiusKm, scope, placeCat, mapPlaces]);
  const [locating, setLocating] = useState(false);
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const center = useMemo(() => mapCenter(state), [state]);
  const shownCity = center.city ? localizeCity(center.city, getLanguage()) : "";
  const shownPostal = (state.settings.postalCode || citiesFor(state.settings.country).find((city) => city.city === center.city)?.postal || "").trim();
  const [cityDraft, setCityDraft] = useState(shownCity);
  const [postalDraft, setPostalDraft] = useState(shownPostal);
  const alive = useRef(true);
  const cityRef = useRef<HTMLInputElement>(null);
  alive.current = true;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setGeoNote(t("deals.geoInsecure"));
    }
  }, [t]);
  useEffect(() => {
    setCityDraft(shownCity);
    setPostalDraft(shownPostal);
  }, [shownCity, shownPostal]);
  useEffect(() => {
    if (state.settings.radiusMeters > 0) return;
    update((current) => (current.settings.radiusMeters > 0 ? current : setRadius(current, 10)));
  }, [state.settings.radiusMeters, update]);
  useEffect(() => {
    if (scope !== "all") return;
    if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng)) return;
    let stop = false;
    void loadMapPlaces(center.lat, center.lng, radiusKm).then((places) => {
      if (!stop) setMapPlaces(places);
    });
    return () => {
      stop = true;
    };
  }, [scope, center.lat, center.lng, radiusKm]);
  useEffect(() => {
    if (placeOpen) cityRef.current?.focus();
  }, [placeOpen]);
  const radiusLabel = formatRadius(radiusMetersOf(state.settings.radiusMeters), state.settings.distanceUnit, imperial);

  useEffect(() => {
    if (!takeRadarArm()) return;
    if (typeof window !== "undefined" && window.isSecureContext === false) return;
    if (state.settings.lastFix?.source === "manual") return;
    const decidedOff = Boolean(state.settings.consentGeoAt) && !state.settings.consentGeo;
    if (!decidedOff) void locate();
    // The arm is consumed once. A later language change must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.settings.country]);

  function addDeal(productId: string, storeId: string | undefined, paidMinor: number, regularMinor: number | null, storeName = "", unit = "") {
    if (dealInCart(state, productId, storeId ?? "", storeName, unit)) {
      toast(t("deals.inCart"));
      return;
    }
    const product = state.products.find((entry) => entry.id === productId);
    const currency = state.settings.currency;
    const safePaidMinor = Number.isFinite(paidMinor) && paidMinor > 0 ? Math.round(paidMinor) : 0;
    const safeRegularMinor = regularMinor != null && Number.isFinite(regularMinor) && regularMinor > 0 ? Math.round(regularMinor) : null;
    const safePaid = safePaidMinor > 0 ? fromMinor(safePaidMinor, currency) : 0;
    const safeRegular = safeRegularMinor != null ? fromMinor(safeRegularMinor, currency) : null;
    const named = t(`item.${productId}`);
    const customName = product ? undefined : (named !== `item.${productId}` ? named : undefined);
    update((current) =>
      addToList(current, {
        productId,
        catalogId: product?.catalogId,
        customName,
        quantity: 1,
        paidUnit: safePaid,
        priceUnset: safePaid <= 0,
        regularUnit: safeRegular,
        storeId: storeId || undefined,
        reason: "discount",
        unit: (unit as Unit) || product?.unit,
        categoryId: categoryForLine({ productId, catalogId: product?.catalogId }, product?.categoryId),
        skipIfPresent: true,
      }),
    );
    buzz();
    toast(t("deals.added"));
  }

  function keepSavedPlace(key: "deals.noGeo" | "deals.denied" | "deals.geoTimeout" | "deals.geoUnavailable" | "deals.geoInsecure") {
    if (!alive.current) return;
    setLocating(false);
    update((current) => restoreSavedPlace(current));
    setGeoNote(t(key));
  }

  async function locate() {
    if (locating) return;
    if (state.settings.lastFix?.source === "manual") {
      syncShownPlace();
      setPlaceOpen(false);
      setGeoNote(null);
      return;
    }
    setLocating(true);
    setGeoNote(null);
    try {
      const result = await requestDeviceLocation();
      if (!alive.current) return;
      if (!result.ok) {
        if (result.reason === "denied") {
          update((current) => setConsents(current, { geo: false, cookies: current.settings.consentCookies, data: current.settings.consentData }));
        }
        const key = result.reason === "denied"
          ? "deals.denied"
          : result.reason === "timeout"
            ? "deals.geoTimeout"
            : result.reason === "insecure"
              ? "deals.geoInsecure"
              : result.reason === "unsupported"
                ? "deals.noGeo"
                : "deals.geoUnavailable";
        keepSavedPlace(key);
        return;
      }
      const { lat, lng, accuracy } = result.fix;
      const country = state.settings.country;
      const resolved = await resolvePlace(country, lat, lng, getLanguage());
      if (!alive.current) return;
      const placeName = resolved.city;
      const postalCode = resolved.postal || citiesFor(country).find((city) => city.city === placeName)?.postal || "";
      update((current) => {
        const allowed = setConsents(current, { geo: true, cookies: current.settings.consentCookies, data: current.settings.consentData });
        return rememberPlace(allowed, {
          lat,
          lng,
          accuracy,
          source: "gps",
          country: allowed.settings.country,
          placeName,
          postalCode,
        });
      });
      setCityDraft(placeName ? localizeCity(placeName, getLanguage()) : "");
      setPostalDraft(postalCode);
      setPlaceOpen(false);
      setGeoNote(null);
    } catch {
      keepSavedPlace("deals.geoUnavailable");
    } finally {
      if (alive.current) setLocating(false);
    }
  }

  function leave() {
    if (canBack) router.history.back();
    else void navigate({ to: "/" });
  }

  async function applyCity() {
    const city = cityDraft.trim();
    const postal = postalDraft.trim();
    if (!city && !postal) return;
    try {
      const found = await findTypedPlace(city, postal, state.settings.country, getLanguage());
      if (!alive.current) return;
      if (!found) {
        setGeoNote(t("deals.placeUnknown"));
        setPlaceOpen(true);
        return;
      }
      const aligned = alignedPlace(state.settings.country, found.placeName, { lat: found.lat, lng: found.lng });
      if (!Number.isFinite(aligned.lat) || !Number.isFinite(aligned.lng)) {
        setGeoNote(t("deals.placeUnknown"));
        setPlaceOpen(true);
        return;
      }
      const catalogPostal = citiesFor(state.settings.country).find((item) => item.city === found.placeName)?.postal || "";
      update((current) => rememberPlace(current, {
        lat: aligned.lat,
        lng: aligned.lng,
        accuracy: null,
        source: "manual",
        country: current.settings.country,
        placeName: canonicalCityId(found.placeName),
        postalCode: postal || catalogPostal,
      }));
      setGeoNote(null);
      setPlaceOpen(false);
      toast(t("deals.placeSaved"));
    } catch {
      if (!alive.current) return;
      setGeoNote(t("deals.placeUnknown"));
      setPlaceOpen(true);
    }
  }

  function syncShownPlace() {
    setCityDraft(shownCity);
    setPostalDraft(shownPostal);
  }

  return (
    <div className={embedded ? "grid gap-3 overflow-visible" : "mx-auto grid w-full gap-3 overflow-x-clip overflow-y-visible px-4 pt-4 pb-32 sm:px-6 md:px-8"}>
      <BrandMark />
      <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2">
        <button type="button" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold whitespace-nowrap text-ink hover:brightness-95 active:brightness-90" onClick={leave}>
          {t("common.back")}
        </button>
        <h1 className="col-span-3 row-start-2 min-w-0 font-display text-2xl leading-tight sm:col-span-1 sm:col-start-2 sm:row-start-1">{t("deals.radar")}</h1>
        <button type="button" className="col-start-3 inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold whitespace-nowrap text-ink hover:brightness-95 active:brightness-90 disabled:opacity-60" onClick={() => void locate()} disabled={locating} aria-busy={locating} aria-label={locating ? t("deals.locating") : t("deals.refresh")}>
          <LocateFixed className="size-4 shrink-0" aria-hidden />
          <span>{locating ? t("deals.locating") : t("deals.refresh")}</span>
        </button>
      </div>
      <div className="grid gap-2">
        {placeOpen ? (
          <div className="grid gap-2 rounded-card border border-line bg-card p-3">
            <label className="grid gap-1 text-sm font-bold">
              {t("deals.pickCity")}
              <input
                ref={cityRef}
                className="h-11 w-full appearance-none rounded-full border border-line bg-card px-3 text-sm font-bold"
                value={cityDraft}
                placeholder={t("deals.cityWrite")}
                aria-label={t("deals.cityWrite")}
                autoComplete="address-level2"
                onChange={(event) => setCityDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  void applyCity();
                }}
              />
            </label>
            <label className="grid gap-1 text-sm font-bold">
              {t("deals.postal")}
              <input
                className="h-11 w-full appearance-none rounded-full border border-line bg-card px-3 text-sm font-bold"
                value={postalDraft}
                placeholder={t("deals.postal")}
                aria-label={t("deals.postal")}
                autoComplete="postal-code"
                onChange={(event) => setPostalDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  void applyCity();
                }}
              />
            </label>
            <button type="button" className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink hover:brightness-95 active:brightness-90" onClick={() => void applyCity()}>
              {t("deals.apply")}
            </button>
          </div>
        ) : (
          <button type="button" className="inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-full border border-line bg-card px-3 text-left text-sm font-bold text-ink" aria-expanded={false} aria-label={shownCity || t("deals.pickCity")} onClick={() => setPlaceOpen(true)}>
            <span className={`min-w-0 truncate ${shownCity ? "" : "text-muted"}`}>{shownCity || t("deals.pickCity")}</span>
            <ChevronDown className="size-4 shrink-0" aria-hidden />
          </button>
        )}
        {geoNote ? <p className="text-sm leading-snug font-semibold break-words text-pretty text-muted">{geoNote}</p> : null}
      </div>
      <p className="text-sm leading-snug break-words text-pretty text-muted">{t("deals.how")}</p>
      <div className="grid grid-cols-2 items-stretch gap-2">
        <button type="button" className={`${scope === "mine" ? chipOn : chipOff} h-full min-h-14 w-full px-2 text-sm! whitespace-normal`} aria-expanded={mapOpen && scope === "mine"} onClick={() => { setScope("mine"); setPlaceCat("all"); syncShownPlace(); setPlaceOpen(false); setDealsView("map"); setMapOpen(true); }}>
          {t("deals.locations")}
        </button>
        <button type="button" className={`${scope === "all" ? chipOn : chipOff} h-full min-h-14 w-full px-2 text-sm! whitespace-normal`} aria-expanded={mapOpen && scope === "all"} onClick={() => { setScope("all"); syncShownPlace(); setPlaceOpen(false); setDealsView(mapOpen ? "map" : "list"); }}>
          {t("deals.allNearby")}
        </button>
      </div>
      {scope === "all" ? (
        <div className="flex flex-wrap gap-1">
          <button type="button" className={`${placeCat === "all" ? chipOn : chipOff} min-h-11 px-3 text-sm`} onClick={() => setPlaceCat("all")}>{t("common.all")}</button>
          {RADAR_PLACE_CATS.map((cat) => (
            <button key={cat} type="button" className={`${placeCat === cat ? chipOn : chipOff} min-h-11 px-3 text-sm`} onClick={() => setPlaceCat(cat)}>{t(`deals.place.${cat}`)}</button>
          ))}
        </div>
      ) : null}
      <label className="grid gap-2 text-sm font-bold">
        <span className="break-words">{t("deals.radius", { distance: radiusLabel })}</span>
        <select
          aria-label={t("set.distance")}
          className="h-11 w-fit max-w-full rounded-full border border-line bg-card px-3 text-sm font-bold"
          value={distanceUnit}
          onChange={(event) => update((current) => setDistanceUnit(current, event.target.value as typeof state.settings.distanceUnit))}
        >
          {(["km", "m", "mi", "yd"] as const).map((unit) => (
            <option key={unit} value={unit}>{t(`unit.${unit}`)}</option>
          ))}
        </select>
        <input
          type="range"
          min={0.5}
          max={50}
          step={0.5}
          value={radiusKm}
          onChange={(event) => update((current) => setRadius(current, Number(event.target.value)))}
          style={{ accentColor: "var(--color-primary)" }}
        />
      </label>
      {mapOpen && Number.isFinite(center.lat) && Number.isFinite(center.lng) ? (
        <div className="relative">
          <button type="button" className="absolute right-2 top-2 grid size-11 place-items-center rounded-full border border-line bg-card text-2xl leading-none text-ink shadow-card" style={{ zIndex: 1001 }} aria-label={t("common.close")} onClick={() => { setMapOpen(false); setDealsView("list"); setMapDown(false); }}>
            ×
          </button>
          <LiveRadiusMap
            lat={center.lat}
            lng={center.lng}
            radiusKm={radiusKm}
            language={getLanguage()}
            pins={pins.flatMap((pin) => {
              if (pin.lat == null || pin.lng == null) return [];
              return [{
                id: pin.id,
                name: pin.name,
                lat: pin.lat,
                lng: pin.lng,
                tone: pin.tone,
                count: 0,
              }];
            })}
            selected={selected}
            onSelect={(id) => {
              setSelected(id);
              setFocusId(id);
              const pin = pins.find((row) => row.id === id);
              if (!pin) return;
              void openStoreRoute(state, { name: pin.name, lat: pin.lat ?? undefined, lng: pin.lng ?? undefined }, t("deals.routeNeedGps"), t("deals.routeFromCity", { city: shownCity || pin.name })).then((fallback) => {
                if (fallback) setRouteNote(t("deals.routeFromCity", { city: shownCity || pin.name }));
              });
            }}
            onFallback={setMapDown}
          />
          {mapDown ? <p className="mt-2 text-sm leading-snug font-semibold break-words text-pretty text-muted">{t("deals.mapFallback")}</p> : <p className="mt-2 text-sm font-bold text-muted">{t("deals.you")}</p>}
        </div>
      ) : null}
      <RadarStores
        state={state}
        now={now}
        imperial={imperial}
        scope={scope}
        focusId={focusId}
        mapPlaces={mapPlaces}
        category={placeCat}
        routeNote={routeNote}
        onRouteNote={setRouteNote}
        onOpen={(id) => {
          if (id) setSelected(id);
        }}
        onPool={setPoolCards}
        onAdd={(offer) => {
          const money = state.settings.currency;
          const promo = convertMinor(Math.round(offer.promoCents), offer.currency, money);
          const regular = convertMinor(Math.round(offer.regularCents), offer.currency, money);
          addDeal(offer.productId, offer.storeId.startsWith("area:") ? undefined : offer.storeId, promo, regular, offer.storeName, offer.unit);
        }}
      />
    </div>
  );
}

type MapViewProps = {
  lat: number;
  lng: number;
  radiusKm: number;
  pins: { id: string; name: string; lat: number; lng: number; tone: Tone; count: number }[];
  selected: string | null;
  onSelect: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
  language: string;
  onFallback: (down: boolean) => void;
};

function LiveRadiusMap(props: MapViewProps) {
  const [View, setView] = useState<ComponentType<MapViewProps> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void import("./radius-map").then((mod) => {
      if (live) setView(() => mod.RadiusMap);
    }).catch(() => {
      if (!live) return;
      setFailed(true);
      props.onFallback(true);
    });
    return () => {
      live = false;
    };
  }, [props.onFallback]);
  if (failed || !View) {
    return <SchematicRadar lat={props.lat} lng={props.lng} radiusKm={props.radiusKm} pins={props.pins} selected={props.selected} onSelect={props.onSelect} onPick={props.onPick} />;
  }
  return <View {...props} />;
}
