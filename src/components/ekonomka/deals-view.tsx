import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { LocateFixed, MapPinned, Navigation } from "lucide-react";
import { toast } from "sonner";
import { activeDeals, dealScore, dealToBase, mapCenter, nearby, onShoppingList } from "@/lib/ekonomka/analytics";
import { areaKey, citiesFor, nearestCity, type Place } from "@/lib/ekonomka/catalog";
import { useCart } from "@/lib/ekonomka/context";
import { requestDeviceLocation, resolveLocality } from "@/lib/ekonomka/geo";
import { addToList, rememberPlace, restoreSavedPlace, setConsents, setDistanceUnit, setRadius } from "@/lib/ekonomka/mutate";
import { majorMoney } from "@/lib/ekonomka/deal-cards";
import { round2 } from "@/lib/ekonomka/ids";
import { formatDistance, formatMoney, formatRadius, prefersMetricDistance, toBase } from "@/lib/ekonomka/money";
import { getLanguage, localizeCity, useT } from "@/lib/ekonomka/i18n";
import { getDealsView, setDealsView, subscribeDealsView, takeRadarArm } from "@/lib/ekonomka/nav";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import type { Tone } from "@/lib/ekonomka/types";
import { RadarStores } from "./radar-stores";
import { useSheet } from "./sheet-context";
import { BrandMark } from "./brand-mark";
import { buzz, chipOff, chipOn } from "./ui";

function knownPlace(country: string, query: string, lang: string): Place | null {
  const needle = query.trim().toLowerCase();
  if (!needle) return null;
  return (
    citiesFor(country).find((city) => {
      const names = [city.city, localizeCity(city.city, lang), localizeCity(city.city, lang, "from")];
      return names.some((name) => name.trim().toLowerCase() === needle);
    }) ?? null
  );
}

async function findTypedCity(query: string, country: string, lang: string) {
  const known = knownPlace(country, query, lang);
  if (known) return { lat: known.lat, lng: known.lng, placeName: known.city };
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("q", query);
  url.searchParams.set("countrycodes", country.toLowerCase());
  url.searchParams.set("accept-language", lang);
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
  const hit = hits[0];
  if (!hit) return null;
  const near = nearestCity(country, hit.lat, hit.lng, 12);
  if (near) return { lat: near.lat, lng: near.lng, placeName: near.city };
  return { lat: hit.lat, lng: hit.lng, placeName: query.trim() };
}

export function DealsView({ embedded = false }: { embedded?: boolean }) {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const router = useRouter();
  const navigate = useNavigate();
  const canBack = useCanGoBack();
  const view = useSyncExternalStore(subscribeDealsView, getDealsView, getDealsView);
  const [placeOpen, setPlaceOpen] = useState(false);
  const now = useMemo(() => Date.now(), [state]);
  const [onlyMine, setOnlyMine] = useState(false);
  const [mapFilter, setMapFilter] = useState<"all" | "mine" | "favorites">("all");
  const [selected, setSelected] = useState<string | null>(null);
  const imperial = !prefersMetricDistance(state.settings);
  const radiusKm = state.settings.radiusMeters / 1000;
  const nearIds = useMemo(() => new Set(nearby(state, radiusKm).map((item) => item.store.id)), [state, radiusKm]);
  const deals = useMemo(
    () =>
      activeDeals(state, now)
        .filter((deal) => nearIds.has(deal.storeId) && !onShoppingList(state, deal.productId))
        .map((deal) => ({ deal, score: dealScore(state, deal, now) }))
        .sort((a, b) => b.score - a.score),
    [state, now, nearIds],
  );
  const visible = onlyMine ? deals.filter((item) => item.score > 0) : deals;
  const shown = visible;
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const deal of activeDeals(state, now)) {
      if (!nearIds.has(deal.storeId)) continue;
      map.set(deal.storeId, (map.get(deal.storeId) ?? 0) + 1);
    }
    return map;
  }, [state, now, nearIds]);
  const pins = useMemo(
    () =>
      nearby(state, radiusKm).filter(({ store }) => {
        if ((counts.get(store.id) ?? 0) < 1) return false;
        if (mapFilter === "favorites") return store.preferred;
        if (mapFilter === "mine") return deals.some((item) => item.score > 0 && item.deal.storeId === store.id);
        return true;
      }),
    [state, radiusKm, mapFilter, deals, counts],
  );
  const [locating, setLocating] = useState(false);
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const center = useMemo(() => mapCenter(state), [state]);
  const shownCity = center.city ? localizeCity(center.city, getLanguage()) : "";
  const [cityDraft, setCityDraft] = useState(shownCity);
  const cities = useMemo(() => citiesFor(state.settings.country), [state.settings.country]);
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
    if (typeof window !== "undefined" && window.isSecureContext === false) setGeoNote(t("deals.geoInsecure"));
  }, [t]);
  useEffect(() => {
    setCityDraft(shownCity);
  }, [shownCity]);
  useEffect(() => {
    if (placeOpen) cityRef.current?.focus();
  }, [placeOpen]);
  const chosen = pins.find((item) => item.store.id === selected) ?? pins[0];
  const chosenDeals = chosen ? (mapFilter === "all" ? deals : shown).filter((item) => item.deal.storeId === chosen.store.id) : [];
  const radiusLabel = formatRadius(state.settings.radiusMeters, state.settings.distanceUnit, imperial);

  useEffect(() => {
    if (!takeRadarArm()) return;
    if (typeof window !== "undefined" && window.isSecureContext === false) return;
    if (state.settings.lastFix?.source === "manual") return;
    const decidedOff = Boolean(state.settings.consentGeoAt) && !state.settings.consentGeo;
    if (!decidedOff) void locate();
    // The arm is consumed once. A later language change must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.settings.country]);

  function addDeal(productId: string, storeId: string | undefined, paid: number, regular: number) {
    const product = state.products.find((entry) => entry.id === productId);
    const safePaid = Number.isFinite(paid) && paid > 0 ? round2(paid) : 0;
    const safeRegular = Number.isFinite(regular) && regular > 0 ? round2(regular) : null;
    update((current) =>
      addToList(current, {
        productId,
        catalogId: product?.catalogId,
        quantity: 1,
        paidUnit: safePaid,
        priceUnset: safePaid <= 0,
        regularUnit: safeRegular,
        storeId: storeId || undefined,
        reason: "discount",
        unit: product?.unit,
        categoryId: categoryForLine({ productId, catalogId: product?.catalogId }, product?.categoryId),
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
    if (key !== "deals.geoInsecure") toast(t(key));
  }

  async function locate() {
    setLocating(true);
    const result = await requestDeviceLocation();
    if (!alive.current) return;
    setLocating(false);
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
    const placeName = await resolveLocality(country, lat, lng, getLanguage());
    if (!alive.current) return;
    update((current) => {
      const allowed = setConsents(current, { geo: true, cookies: current.settings.consentCookies, data: current.settings.consentData });
      return rememberPlace(allowed, {
        lat,
        lng,
        accuracy,
        source: "gps",
        country: allowed.settings.country,
        placeName,
      });
    });
    setGeoNote(null);
    toast(t("deals.centered"));
  }

  function leave() {
    if (placeOpen) {
      setPlaceOpen(false);
      return;
    }
    if (canBack) router.history.back();
    else void navigate({ to: "/" });
  }

  async function applyCity() {
    const query = cityDraft.trim();
    if (!query) return;
    const found = await findTypedCity(query, state.settings.country, getLanguage());
    if (!alive.current) return;
    if (!found) {
      toast(t("deals.cityUnknown"));
      return;
    }
    update((current) => rememberPlace(current, {
      lat: found.lat,
      lng: found.lng,
      accuracy: null,
      source: "manual",
      country: current.settings.country,
      placeName: found.placeName,
    }));
    setGeoNote(null);
    toast(t("deals.placeSaved"));
  }

  async function pinPlace(lat: number, lng: number) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const placeName = await resolveLocality(state.settings.country, lat, lng, getLanguage());
    if (!alive.current) return;
    update((current) => rememberPlace(current, {
      lat,
      lng,
      accuracy: null,
      source: "manual",
      country: current.settings.country,
      placeName,
    }));
    setGeoNote(null);
    toast(t("deals.placeSaved"));
  }

  return (
    <div className={embedded ? "grid gap-3" : "mx-auto grid w-full gap-3 overflow-x-hidden px-4 pt-4 pb-32 sm:px-6 md:px-8"}>
      <BrandMark />
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <button type="button" className="inline-flex min-h-11 items-center font-bold" onClick={leave}>
          {t("common.back")}
        </button>
        <h1 className="min-w-0 truncate text-center font-display text-2xl leading-none">{placeOpen ? t("deals.pickCity") : t("deals.radar")}</h1>
        <button type="button" className="inline-flex min-h-11 items-center gap-1 font-bold" onClick={() => void locate()} disabled={locating} aria-label={locating ? t("deals.locating") : t("deals.refresh")}>
          <LocateFixed className="size-4 shrink-0" aria-hidden />
          <span>{locating ? t("deals.locating") : t("deals.refresh")}</span>
        </button>
      </div>
      {placeOpen ? (
        <div className="grid gap-3">
          <label className="grid gap-2 text-sm font-bold">
            {t("deals.pickCity")}
            <input
              ref={cityRef}
              className="h-11 w-full rounded-full border border-line bg-card px-3 text-sm font-bold"
              list="radar-cities"
              value={cityDraft}
              placeholder={t("deals.cityWrite")}
              aria-label={t("deals.cityWrite")}
              onChange={(event) => setCityDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                void applyCity();
              }}
            />
            <datalist id="radar-cities">
              {cities.map((city) => (
                <option key={city.city} value={localizeCity(city.city, getLanguage())} />
              ))}
            </datalist>
            <button type="button" className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink" onClick={() => void applyCity()}>
              {t("deals.cityUse")}
            </button>
          </label>
          {geoNote ? <p className="text-sm leading-snug font-semibold break-words text-pretty text-muted">{geoNote}</p> : null}
        </div>
      ) : (
        <>
      <button type="button" className="min-h-11 text-left text-sm leading-snug font-bold break-words" onClick={() => setPlaceOpen(true)}>
        {shownCity ? `${localizeCity(center.city, getLanguage(), "from")} · ` : ""}{radiusLabel}
      </button>
      <p className="text-sm leading-snug break-words text-pretty text-muted">{t("deals.how")}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={`${view === "list" ? chipOn : chipOff} w-full px-2 text-sm! whitespace-normal`} onClick={() => setDealsView("list")}>
          {t("deals.list")}
        </button>
        <button type="button" className={`${view === "map" ? chipOn : chipOff} w-full gap-2 px-2 text-sm! whitespace-normal`} onClick={() => setDealsView("map")}>
          <MapPinned className="size-4 shrink-0" aria-hidden />
          {t("deals.locations")}
        </button>
      </div>
      {view === "list" ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={`${onlyMine ? chipOn : chipOff} w-full px-2 text-sm! whitespace-normal`} onClick={() => setOnlyMine(true)}>
              {t("deals.forMe")}
            </button>
            <button type="button" className={`${onlyMine ? chipOff : chipOn} w-full px-2 text-sm! whitespace-normal`} onClick={() => setOnlyMine(false)}>
              {t("deals.allNearby")}
            </button>
          </div>
          <RadarStores
            state={state}
            now={now}
            imperial={imperial}
            onlyMine={onlyMine}
            onAdd={(offer) => {
              const money = state.settings.currency;
              const promo = round2(toBase(majorMoney(offer.promoCents), offer.currency, money));
              const regular = round2(toBase(majorMoney(offer.regularCents), offer.currency, money));
              addDeal(offer.productId, offer.storeId.startsWith("area:") ? undefined : offer.storeId, promo, regular);
            }}
            onWiden={() => update((current) => setRadius(current, Math.min(50, current.settings.radiusMeters / 1000 + 5)))}
            onFixPlace={() => setPlaceOpen(true)}
          />
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["mine", "deals.mine"],
                ["all", "deals.allShops"],
                ["favorites", "deals.favorites"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mapFilter === id} className={`${mapFilter === id ? chipOn : chipOff} w-full px-2 text-sm! whitespace-normal`} onClick={() => setMapFilter(id)}>
                {t(label)}
              </button>
            ))}
          </div>
          <label className="grid gap-2 text-sm font-bold">
            <span className="break-words">{t("deals.radius", { distance: radiusLabel })}</span>
            <select
              aria-label={t("set.distance")}
              className="h-11 w-fit max-w-full rounded-full border border-line bg-card px-3 text-sm font-bold"
              value={state.settings.distanceUnit}
              onChange={(event) => update((current) => setDistanceUnit(current, event.target.value as typeof state.settings.distanceUnit))}
            >
              {(["auto", "km", "mi", "yd"] as const).map((unit) => (
                <option key={unit} value={unit}>{unit === "auto" ? t("common.any") : t(`unit.${unit}`)}</option>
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
          <LiveRadiusMap
            lat={center.lat}
            lng={center.lng}
            radiusKm={radiusKm}
            language={getLanguage()}
            pins={pins.flatMap(({ store }) => {
              if (store.lat == null || store.lng == null) return [];
              const dir = areaKey(store.address);
              return [{
                id: store.id,
                name: dir ? `${store.name} · ${t(`deals.dir.${dir}`)}` : store.name,
                lat: store.lat,
                lng: store.lng,
                tone: store.tone,
                count: counts.get(store.id) ?? 0,
              }];
            })}
            selected={chosen?.store.id ?? null}
            onSelect={setSelected}
            onPick={(lat, lng) => void pinPlace(lat, lng)}
          />
          <p className="text-sm font-bold text-muted">{t("deals.mapPick")}</p>
          {chosen ? (
            <section className="rounded-card bg-card p-3 shadow-card">
              <p className="break-words font-bold">{chosen.store.name}</p>
              <p className="text-sm text-muted">
                {formatDistance(chosen.km, imperial)} · {t("deals.hours")}
                {areaKey(chosen.store.address) ? ` · ${t(`deals.dir.${areaKey(chosen.store.address)}`)}` : chosen.store.address ? ` · ${chosen.store.address}` : ""}
              </p>
              <div className={`mt-3 grid gap-2 ${chosen.store.lat != null && chosen.store.lng != null && state.loyaltyCards.some((card) => card.storeId === chosen.store.id) ? "grid-cols-2" : "grid-cols-1"}`}>
                {chosen.store.lat != null && chosen.store.lng != null ? (
                  <a
                    className={`${chipOff} relative w-full`}
                    href={`https://www.google.com/maps/dir/?api=1&destination=${chosen.store.lat},${chosen.store.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Navigation className="absolute left-3 size-4" aria-hidden />
                    <span className="px-5 text-center">{t("deals.directions")}</span>
                  </a>
                ) : null}
                {state.loyaltyCards.some((card) => card.storeId === chosen.store.id) ? (
                  <button
                    type="button"
                    className={`${chipOff} w-full`}
                    onClick={() => {
                      const card = state.loyaltyCards.find((item) => item.storeId === chosen.store.id);
                      if (card) open({ id: "card", cardId: card.id });
                    }}
                  >
                    {t("deals.loyalty")}
                  </button>
                ) : null}
              </div>
              <ul className="mt-3 grid gap-2">
                {chosenDeals.map(({ deal }) => {
                  const prices = dealToBase(deal, state.settings.currency);
                  return (
                    <li key={deal.id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 text-sm font-semibold">
                        <span className="block truncate">{t(`item.${deal.productId}`) === `item.${deal.productId}` ? deal.productId : t(`item.${deal.productId}`)}</span>
                        {deal.sponsored ? <span className="mt-1 block text-muted">{t("common.ad")}</span> : null}
                      </span>
                      <button type="button" className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-accent px-3 text-center text-sm font-bold text-paper" onClick={() => addDeal(deal.productId, deal.storeId, prices.promo, prices.regular)}>
                        {formatMoney(prices.promo, state.settings.currency)}
                      </button>
                    </li>
                  );
                })}
                {chosenDeals.length === 0 ? <li className="text-sm text-muted">{t("deals.nonePin")}</li> : null}
              </ul>
            </section>
          ) : (
            <div className="grid gap-2">
              <p className="text-sm text-muted">{counts.size === 0 ? (nearIds.size === 0 ? t("deals.noneRadius") : t("deals.noneDeals")) : t("deals.nonePin")}</p>
              {counts.size === 0 ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink" onClick={() => update((current) => setRadius(current, Math.min(50, current.settings.radiusMeters / 1000 + 5)))}>
                    {t("deals.widen")}
                  </button>
                  <button type="button" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-line bg-card px-3 text-sm font-bold" onClick={() => setPlaceOpen(true)}>
                    {t("deals.fixPlace")}
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </>
      )}
        </>
      )}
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
  onPick: (lat: number, lng: number) => void;
  language: string;
};

function LiveRadiusMap(props: MapViewProps) {
  const [View, setView] = useState<ComponentType<MapViewProps> | null>(null);
  useEffect(() => {
    let live = true;
    void import("./radius-map").then((mod) => {
      if (live) setView(() => mod.RadiusMap);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!View) return <div className="h-80 rounded-card border border-line bg-primary-soft" />;
  return <View {...props} />;
}
