import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { LocateFixed, MapPinned, Navigation } from "lucide-react";
import { toast } from "sonner";
import { activeDeals, dealScore, dealToBase, nearby, onShoppingList, priceBadges, unitPrice } from "@/lib/ekonomka/analytics";
import { citiesFor, cityLabel, displayCity } from "@/lib/ekonomka/catalog";
import { useCart } from "@/lib/ekonomka/context";
import { addToList, rememberPlace, restoreSavedPlace, setDistanceUnit, setRadius } from "@/lib/ekonomka/mutate";
import { round2 } from "@/lib/ekonomka/ids";
import { formatDistance, formatMoney, formatRadius, prefersMetricDistance } from "@/lib/ekonomka/money";
import { getLanguage, localizeCity, useT } from "@/lib/ekonomka/i18n";
import { getDealsView, setDealsView, subscribeDealsView, takeRadarArm } from "@/lib/ekonomka/nav";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { useSheet } from "./sheet-context";
import { PageHeader, StoreMark, buzz, chipOff, chipOn } from "./ui";

export function DealsView({ embedded = false }: { embedded?: boolean }) {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const view = useSyncExternalStore(subscribeDealsView, getDealsView, getDealsView);
  const now = useMemo(() => Date.now(), [state]);
  const [onlyMine, setOnlyMine] = useState(true);
  const [mapFilter, setMapFilter] = useState<"all" | "mine" | "favorites">("mine");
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
  const pins = useMemo(
    () =>
      nearby(state, radiusKm).filter(({ store }) => {
        if (mapFilter === "favorites") return store.preferred;
        if (mapFilter === "mine") return deals.some((item) => item.score > 0 && item.deal.storeId === store.id);
        return true;
      }),
    [state, radiusKm, mapFilter, deals],
  );
  const [locating, setLocating] = useState(false);
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const cities = useMemo(() => citiesFor(state.settings.country), [state.settings.country]);
  const alive = useRef(true);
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
  const chosen = pins.find((item) => item.store.id === selected) ?? pins[0];
  const chosenDeals = chosen ? (mapFilter === "all" ? deals : shown).filter((item) => item.deal.storeId === chosen.store.id) : [];
  const radiusLabel = formatRadius(state.settings.radiusMeters, state.settings.distanceUnit, imperial);

  useEffect(() => {
    if (!takeRadarArm()) return;
    locate(false);
    // Language changes must not request a new fix. The arm is consumed once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.settings.country]);

  function addDeal(productId: string, storeId: string, paid: number, regular: number) {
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
        storeId,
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

  function locate(force: boolean) {
    if (!state.settings.consentGeo) {
      toast(t("deals.geoNeedConsent"));
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      keepSavedPlace("deals.noGeo");
      return;
    }
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      keepSavedPlace("deals.geoInsecure");
      return;
    }
    setLocating(true);
    let settled = false;
    const watchdog = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      keepSavedPlace("deals.geoTimeout");
    }, 14000);
    const finish = (apply: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(watchdog);
      apply();
    };
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => finish(() => {
          if (!alive.current) return;
          setLocating(false);
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            keepSavedPlace("deals.geoUnavailable");
            return;
          }
          update((current) => {
            const saved = current.settings.lastFix;
            if (!force && saved?.source === "manual" && saved.country === current.settings.country) return current;
            return rememberPlace(current, {
              lat,
              lng,
              accuracy: position.coords.accuracy,
              source: "gps",
              country: current.settings.country,
              placeName: cityLabel(current.settings.country, lat, lng, current.settings.placeName),
            });
          });
          setDealsView("map");
          toast(t("deals.centered"));
        }),
        (error) => finish(() => {
          const key = error.code === 1 ? "deals.denied" : error.code === 3 ? "deals.geoTimeout" : "deals.geoUnavailable";
          keepSavedPlace(key);
        }),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 120000 },
      );
    } catch {
      finish(() => keepSavedPlace("deals.geoUnavailable"));
    }
  }

  return (
    <div className={embedded ? "grid gap-3" : "mx-auto grid w-full gap-3 overflow-x-hidden px-4 pt-4 pb-32 sm:px-6 md:px-8"}>
      {embedded ? null : <PageHeader kicker={t("deals.kicker")} title={t("deals.title")} />}
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="min-w-0 break-words text-sm font-bold">{localizeCity(displayCity(
            state.settings.country,
            state.settings.lastFix?.country === state.settings.country ? state.settings.lastFix.placeName || state.settings.placeName : state.settings.placeName,
            state.settings.anchor ?? (state.settings.lastFix?.country === state.settings.country ? state.settings.lastFix : null),
          ), getLanguage())} · {radiusLabel}</p>
          <label className="mt-1 grid gap-1 text-sm font-bold">
            {t("deals.pickCity")}
            <select
              className="h-8 w-full rounded-full bg-card px-2 text-sm font-bold"
              value={cities.some((city) => city.city === state.settings.placeName) ? state.settings.placeName : ""}
              onChange={(event) => {
                const city = cities.find((item) => item.city === event.target.value);
                if (!city) return;
                update((current) => rememberPlace(current, {
                  lat: city.lat,
                  lng: city.lng,
                  accuracy: null,
                  source: "manual",
                  country: current.settings.country,
                  placeName: city.city,
                }));
                setGeoNote(null);
              }}
            >
              {cities.some((city) => city.city === state.settings.placeName) ? null : <option value="">{localizeCity(state.settings.placeName, getLanguage()) || t("deals.pickCity")}</option>}
              {cities.map((city) => (
                <option key={city.city} value={city.city}>{localizeCity(city.city, getLanguage())}</option>
              ))}
            </select>
          </label>
        </div>
        <button type="button" className="tap shrink-0" onClick={() => locate(true)} disabled={locating} aria-label={locating ? t("deals.locating") : t("deals.refresh")}>
          <LocateFixed className="size-4" /> {locating ? t("deals.locating") : t("deals.refresh")}
        </button>
      </div>
      {geoNote ? <p className="text-sm font-semibold text-muted">{geoNote}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={view === "list" ? `${chipOn} w-full` : `${chipOff} w-full`} onClick={() => setDealsView("list")}>
          {t("deals.list")}
        </button>
        <button type="button" className={view === "map" ? `${chipOn} w-full` : `${chipOff} w-full`} onClick={() => setDealsView("map")}>
          <MapPinned className="mr-1 inline size-4" /> {t("deals.locations")}
        </button>
      </div>
      {view === "list" ? (
        <>
          <div className="flex gap-2">
            <button type="button" className={onlyMine ? chipOn : chipOff} onClick={() => setOnlyMine(true)}>
              {t("deals.forMe")}
            </button>
            <button type="button" className={onlyMine ? chipOff : chipOn} onClick={() => setOnlyMine(false)}>
              {t("deals.allNearby")}
            </button>
          </div>
          {!visible.length ? <p className="text-sm text-muted">{t("deals.fallback")}</p> : null}
          <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {shown.map(({ deal }) => {
              const store = state.stores.find((item) => item.id === deal.storeId);
              const product = state.products.find((item) => item.id === deal.productId);
              const prices = dealToBase(deal, state.settings.currency);
              const per = product ? unitPrice(prices.promo, product, state.settings.unitSystem, deal.offerVolume) : null;
              const badges = priceBadges(state, deal.productId, now, deal.promo, deal.currency, deal.offerVolume);
              return (
                <li key={deal.id} className="rounded-card bg-card p-3 shadow-card">
                  <div className="flex items-start gap-3">
                    <StoreMark name={store?.name ?? t("common.shop")} tone="mist" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{t(`item.${deal.productId}`) === `item.${deal.productId}` ? product?.name ?? deal.productId : t(`item.${deal.productId}`)}</p>
                      <p className="break-words text-sm text-muted">{store?.name}</p>
                      <p className="mt-1 font-bold">
                        <span>{formatMoney(prices.promo, state.settings.currency)}</span>{" "}
                        <span className="text-sm font-semibold text-muted line-through">{formatMoney(prices.regular, state.settings.currency)}</span>
                      </p>
                      {per ? <p className="text-sm text-muted">{formatMoney(per.value, state.settings.currency)} / {t(`unit.${per.per}`)}</p> : null}
                      <div className="mt-1 flex flex-wrap gap-1">
                        {deal.sponsored ? <span className="rounded-full bg-line px-2 py-0.5 text-sm font-bold">{t("common.ad")}</span> : null}
                        {badges.best ? <span className="rounded-full bg-primary-soft px-2 py-0.5 text-sm font-bold text-primary">{t("deals.best")}</span> : null}
                        {badges.pricey ? <span className="rounded-full bg-alert-soft px-2 py-0.5 text-sm font-bold text-alert">{t("deals.pricey", { unit: t(`unit.${per?.per ?? "kg"}`) })}</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" className="h-11 rounded-full bg-accent font-bold text-paper" onClick={() => addDeal(deal.productId, deal.storeId, prices.promo, prices.regular)}>
                      {t("common.add")}
                    </button>
                    {deal.affiliateUrl ? (
                      <a className={`${chipOff} w-full`} href={deal.affiliateUrl} target="_blank" rel="noreferrer">
                        {t("deals.partner")}
                      </a>
                    ) : (
                      <Link to="/pantry/$productId" params={{ productId: deal.productId }} className={`${chipOff} w-full`}>
                        {t("deals.book")}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["mine", "deals.mine"],
                ["all", "deals.allShops"],
                ["favorites", "deals.favorites"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mapFilter === id} className={`${mapFilter === id ? chipOn : chipOff} shrink-0`} onClick={() => setMapFilter(id)}>
                {t(label)}
              </button>
            ))}
          </div>
          <label className="grid gap-1 text-sm font-bold">
            <span className="flex items-center justify-between gap-2">
              {t("deals.radius", { distance: radiusLabel })}
              <select
                aria-label={t("set.distance")}
                className="h-8 rounded-full bg-card px-2 text-sm font-bold"
                value={state.settings.distanceUnit}
                onChange={(event) => update((current) => setDistanceUnit(current, event.target.value as typeof state.settings.distanceUnit))}
              >
                {(["auto", "km", "mi", "yd"] as const).map((unit) => (
                  <option key={unit} value={unit}>{unit === "auto" ? t("common.any") : t(`unit.${unit}`)}</option>
                ))}
              </select>
            </span>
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
          <RadiusMap
            radiusKm={radiusKm}
            pins={pins.map(({ store, km }) => ({
              id: store.id,
              name: store.name,
              km,
              count: deals.filter((item) => item.deal.storeId === store.id).length,
            }))}
            selected={chosen?.store.id ?? null}
            onSelect={setSelected}
          />
          {chosen ? (
            <section className="rounded-card bg-card p-3 shadow-card">
              <p className="break-words font-bold">{chosen.store.name}</p>
              <p className="text-sm text-muted">
                {formatDistance(chosen.km, imperial)} · {t("deals.hours")} · {chosen.store.address}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {chosen.store.lat != null && chosen.store.lng != null ? (
                  <a
                    className={`${chipOff} w-full gap-1`}
                    href={`https://www.google.com/maps/dir/?api=1&destination=${chosen.store.lat},${chosen.store.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Navigation className="size-4" /> {t("deals.directions")}
                  </a>
                ) : null}
                {state.loyaltyCards.some((card) => card.storeId === chosen.store.id) ? (
                  <button
                    type="button"
                    className={`${chipOn} w-full`}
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
                      <button type="button" className="h-10 shrink-0 rounded-full bg-primary px-3 text-sm font-bold text-paper" onClick={() => addDeal(deal.productId, deal.storeId, prices.promo, prices.regular)}>
                        {formatMoney(prices.promo, state.settings.currency)}
                      </button>
                    </li>
                  );
                })}
                {chosenDeals.length === 0 ? <li className="text-sm text-muted">{t("deals.nonePin")}</li> : null}
              </ul>
            </section>
          ) : (
            <p className="text-sm text-muted">{t("deals.noneRadius")}</p>
          )}
        </>
      )}
    </div>
  );
}

function RadiusMap({
  radiusKm,
  pins,
  selected,
  onSelect,
}: {
  radiusKm: number;
  pins: { id: string; name: string; km: number; count: number }[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const t = useT();
  return (
    <div className="relative h-80 overflow-hidden rounded-card bg-primary-soft">
      <div className="absolute top-1/2 left-1/2 h-4/5 w-4/5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/40 bg-card/50" />
      <div className="absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
        <span className="grid size-4 place-items-center rounded-full bg-accent ring-4 ring-accent-soft" />
      </div>
      {pins.map((pin) => {
        const angle = hash(pin.id);
        const reach = Math.min(0.92, pin.km / Math.max(radiusKm, 0.1));
        const left = 50 + Math.cos(angle) * reach * 38;
        const top = 50 + Math.sin(angle) * reach * 38;
        const on = pin.id === selected;
        return (
          <button
            key={pin.id}
            type="button"
            onClick={() => onSelect(pin.id)}
            className={`absolute z-20 -translate-x-1/2 -translate-y-full rounded-full px-2 py-1 text-sm font-bold ${on ? "bg-ink text-paper" : "bg-card text-ink"}`}
            style={{ left: `${left}%`, top: `${top}%` }}
          >
            {pin.name.split(" ")[0]} · {pin.count}
          </button>
        );
      })}
      <p className="absolute bottom-2 left-3 text-sm font-bold text-muted">{t("deals.you")}</p>
    </div>
  );
}

function hash(value: string) {
  let h = 0;
  for (const char of value) h = (h * 33 + char.charCodeAt(0)) >>> 0;
  return (h % 360) * (Math.PI / 180);
}
