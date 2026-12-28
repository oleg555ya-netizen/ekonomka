import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { hasChosenStores, mapCenter, nearby, storeFromReceipts, storeMineRadar } from "@/lib/ekonomka/analytics";
import { areaKey, chainKey, nearestByChain } from "@/lib/ekonomka/catalog";
import { isInCart } from "@/lib/ekonomka/cart";
import { catalogOffers, publishable, RADAR_POOL_KEY, readRadarPool, visibleRadarOffers, type PublicDeal, type RadarOffer } from "@/lib/ekonomka/deal-cards";
import { loadAreaDeals, shareAreaDeals } from "@/lib/ekonomka/deal-pool";
import { requestDeviceLocation } from "@/lib/ekonomka/geo";
import { getLanguage, useT } from "@/lib/ekonomka/i18n";
import { radiusMetersOf } from "@/lib/ekonomka/upgrade";
import { convertMinor, formatDistance, formatMoney, formatRadius, fromMinor, prefersMetricDistance } from "@/lib/ekonomka/money";
import { catalogPlaceCategory, mergeRadarPlaces, type RadarPlace, type RadarPlaceCat } from "@/lib/ekonomka/radar-places";
import type { AppState } from "@/lib/ekonomka/types";

const CACHE_KEY = RADAR_POOL_KEY;
const HIDDEN_KEY = "ekonomka.radar-hidden.v1";

function readHidden(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    const parsed = raw ? JSON.parse(raw) as unknown : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
  } catch {
    return [];
  }
}

function writeHidden(ids: string[]) {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids));
  } catch {
    /* A full disk must not block the deal list. */
  }
}

type PoolStatus = "loading" | "catalog" | "area" | "cache" | "fail";

type CacheFile = { at: string; country: string; cards: PublicDeal[] };

function readCache(country: string): CacheFile | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheFile;
    const cards = readRadarPool(country);
    if (parsed.country !== country || !cards.length) return null;
    return { at: parsed.at, country, cards };
  } catch {
    return null;
  }
}

function writeCache(file: CacheFile) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(file));
  } catch {
    /* A full disk must not block the catalog. */
  }
}

function pointText(lat: number, lng: number) {
  return `${lat},${lng}`;
}

export async function openStoreRoute(state: AppState, store: { name: string; lat?: number; lng?: number }, needGps: string, fromCity = "") {
  const place = mapCenter(state);
  const located = await requestDeviceLocation();
  const fix = state.settings.lastFix;
  const gps = located.ok
    ? pointText(located.fix.lat, located.fix.lng)
    : fix?.source === "gps" && Number.isFinite(fix.lat) && Number.isFinite(fix.lng)
      ? pointText(fix.lat, fix.lng)
      : "";
  const cityOrigin = Number.isFinite(place.lat) && Number.isFinite(place.lng) ? pointText(place.lat, place.lng) : "";
  const origin = gps || cityOrigin;
  const destination = store.lat != null && store.lng != null && Number.isFinite(store.lat) && Number.isFinite(store.lng)
    ? pointText(store.lat, store.lng)
    : [store.name, place.city].filter(Boolean).join(", ");
  if (!destination) return false;
  if (!gps) toast(fromCity || needGps);
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  if (origin) url.searchParams.set("origin", origin);
  url.searchParams.set("destination", destination);
  url.searchParams.set("travelmode", "driving");
  window.open(url.toString(), "_blank", "noopener,noreferrer");
  return !gps;
}

export function RadarStores({
  state,
  now,
  imperial,
  scope,
  onAdd,
  focusId,
  onOpen,
  onPool,
  mapPlaces = [],
  category = "all",
  routeNote = "",
  onRouteNote,
}: {
  state: AppState;
  now: number;
  imperial: boolean;
  scope: "mine" | "all";
  onAdd: (offer: RadarOffer) => void;
  focusId?: string | null;
  onOpen?: (id: string | null) => void;
  onPool?: (cards: PublicDeal[]) => void;
  mapPlaces?: RadarPlace[];
  category?: "all" | RadarPlaceCat;
  routeNote?: string;
  onRouteNote?: (note: string) => void;
}) {
  const t = useT();
  const local = useMemo(() => catalogOffers(state, now), [state, now]);
  const place = useMemo(() => mapCenter(state), [state]);
  const [pool, setPool] = useState<PublicDeal[]>([]);
  const [status, setStatus] = useState<PoolStatus>("loading");
  const [freshAt, setFreshAt] = useState<string | null>(null);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  useEffect(() => {
    setHiddenIds(readHidden());
  }, []);
  const listRef = useRef<HTMLUListElement>(null);
  const country = state.settings.country;
  const radiusKm = radiusMetersOf(state.settings.radiusMeters) / 1000;
  const chosenKey = state.stores
    .filter((store) => store.country === country && store.preferred)
    .map((store) => store.id)
    .sort()
    .join("|");

  useEffect(() => {
    let stop = false;
    setStatus("loading");
    const cached = readCache(country);
    if (cached) {
      setPool(cached.cards);
      onPool?.(cached.cards);
      setStatus("cache");
      setFreshAt(cached.at);
    }
    const cards = local.map(publishable);
    void (async () => {
      const shared = await shareAreaDeals({ data: { cards } }).catch((error: unknown) => {
        console.error("[radar] share", error);
        return { ok: false as const, saved: 0 };
      });
      const loaded = await loadAreaDeals({
        data: { country, lat: place.lat, lng: place.lng, radiusKm },
      }).catch((error: unknown) => {
        console.error("[radar] load", error);
        return { ok: false as const, cards: [] as PublicDeal[] };
      });
      if (stop) return;
      if (loaded.ok) {
        setPool(loaded.cards);
        onPool?.(loaded.cards);
        const at = new Date().toISOString();
        setFreshAt(at);
        setStatus("area");
        writeCache({ at, country, cards: loaded.cards });
        console.info("[radar] pool", {
          status: "ok",
          source: "source" in loaded ? loaded.source : "city",
          country,
          city: place.city,
          currency: state.settings.currency,
          cards: loaded.cards.length,
          reason: "reason" in loaded ? loaded.reason : "ok",
        });
      } else if (!loaded.ok && cached) {
        setStatus("cache");
        console.info("[radar] pool", { status: "cache", source: "cache", country, city: place.city, currency: state.settings.currency, reason: "reason" in loaded ? loaded.reason : "network" });
      } else if (!loaded.ok) {
        setStatus(local.length ? "catalog" : "fail");
        console.info("[radar] pool", { status: "error", source: "regional_deals", country, city: place.city, currency: state.settings.currency, catalog: local.length, reason: shared.ok ? "network" : "share-and-load" });
      }
    })();
    return () => {
      stop = true;
    };
  }, [country, place.lat, place.lng, place.city, radiusKm, local, state.settings.currency, chosenKey]);

  const offers = useMemo(() => visibleRadarOffers(state, now, pool, scope), [state, now, pool, scope]);
  const currencyFallback = offers.length > 0 && offers.every((offer) => offer.currency !== state.settings.currency);
  const hidden = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const openOffers = useMemo(
    () => offers.filter((offer) => !isInCart(state, { productId: offer.productId, storeId: offer.storeId, storeName: offer.storeName, unit: offer.unit }, false, true) && !hidden.has(offer.id)).sort((a, b) => a.km - b.km || a.productId.localeCompare(b.productId)),
    [offers, state, hidden],
  );
  useEffect(() => {
    const live = new Set(offers.map((offer) => offer.id));
    setHiddenIds((current) => {
      const next = current.filter((id) => live.has(id));
      if (next.length === current.length) return current;
      writeHidden(next);
      return next;
    });
  }, [offers, country, radiusKm, scope, place.city, place.lat, place.lng]);
  const hideOffer = (id: string) => {
    if (!id || hidden.has(id)) return;
    const next = [...hiddenIds, id];
    setHiddenIds(next);
    writeHidden(next);
  };

  const stores = useMemo(() => {
    const rows = nearby(state, radiusKm)
      .filter(({ store }) => scope === "all" || storeMineRadar(state, store.id, store.name))
      .filter(({ store }) => scope !== "all" || category === "all" || catalogPlaceCategory(store.category) === category)
      .map(({ store, km }) => {
        const dir = areaKey(store.address);
        return { id: store.id, name: store.name, area: dir ? t(`deals.dir.${dir}`) : "", km, lat: store.lat, lng: store.lng, category: catalogPlaceCategory(store.category) };
      });
    const known = new Set(rows.map((row) => chainKey(row.name)));
    const extra = offers.flatMap((offer) => {
      const key = chainKey(offer.storeName);
      if (!key || known.has(key) || offer.km > radiusKm + 0.05) return [];
      if (scope !== "all" && !storeMineRadar(state, offer.storeId, offer.storeName)) return [];
      if (scope === "all" && category !== "all" && category !== "grocery") return [];
      known.add(key);
      return [{ id: offer.storeId, name: offer.storeName, area: "", km: offer.km, lat: offer.lat, lng: offer.lng, category: "grocery" as const }];
    });
    const mapped = scope === "all"
      ? mergeRadarPlaces(
          [],
          mapPlaces.filter((place) => category === "all" || place.category === category),
        ).flatMap((place) => {
          const key = chainKey(place.name);
          if (key && known.has(key)) return [];
          if (key) known.add(key);
          return [{ id: place.id, name: place.name, area: "", km: place.km, lat: place.lat, lng: place.lng, category: place.category }];
        })
      : [];
    return nearestByChain([...rows, ...extra, ...mapped], (row) => row.name);
  }, [offers, radiusKm, scope, state, t, mapPlaces, category]);

  useEffect(() => {
    if (!focusId) return;
    const exact = stores.find((group) => group.id === focusId);
    const store = state.stores.find((item) => item.id === focusId || item.id === focusId.split("~")[0]);
    const chain = store ? chainKey(store.name) : "";
    const match = exact ?? (chain ? stores.find((group) => chainKey(group.name) === chain) : undefined);
    if (!match) return;
    onOpen?.(match.id);
    const node = listRef.current?.querySelector(`[data-store="${CSS.escape(match.id)}"]`);
    if (node instanceof HTMLElement) node.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusId, stores, onOpen, state.stores]);
  const when = freshAt
    ? new Date(freshAt).toLocaleString(getLanguage(), { dateStyle: "medium", timeStyle: "short" })
    : "";
  const statusText = status === "loading"
    ? t("deals.loading")
    : status === "area"
    ? t("deals.freshArea", { time: when })
    : status === "cache"
      ? t("deals.freshCache", { time: when })
      : status === "fail"
        ? t("deals.sourceError")
        : t("deals.freshCatalog");

  const radiusText = formatRadius(radiusMetersOf(state.settings.radiusMeters), state.settings.distanceUnit, !prefersMetricDistance(state.settings));
  const inCartCount = offers.filter((offer) => isInCart(state, { productId: offer.productId, storeId: offer.storeId, storeName: offer.storeName, unit: offer.unit }, false, true)).length;
  const dealEmpty = status === "loading" && !offers.length
    ? t("deals.loading")
    : status === "fail" && !offers.length
      ? t("deals.sourceError")
      : offers.length > 0 && inCartCount === offers.length
        ? t("deals.allInCart")
        : offers.length > 0 && openOffers.length === 0
          ? t("deals.allHidden")
          : t("deals.noneInRadius", { distance: radiusText });

  return (
    <div className="grid gap-3">
      {scope === "mine" && !hasChosenStores(state) && !state.receipts.some((receipt) => storeFromReceipts(state, receipt.storeId)) && !stores.length ? (
        <div className="grid gap-2">
          <p className="text-sm text-muted">{t("deals.noChosenStores")}</p>
          <Link to="/settings" className="inline-flex min-h-11 w-fit items-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink">
            {t("deals.chooseStores")}
          </Link>
        </div>
      ) : stores.length ? (
        <ul ref={listRef} className="grid gap-2 overflow-visible pt-1 pb-1">
          {stores.map((group) => {
            const storeLabel = group.area ? `${group.name} · ${group.area}` : group.name;
            return (
              <li key={group.id} data-store={group.id} className="scroll-mt-3 overflow-visible">
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-card bg-card px-3 py-3 text-left shadow-card"
                  onClick={() => {
                    void openStoreRoute(state, { name: storeLabel, lat: group.lat, lng: group.lng }, t("deals.routeNeedGps"), t("deals.routeFromCity", { city: place.city || storeLabel })).then((fallback) => {
                      if (fallback) onRouteNote?.(t("deals.routeFromCity", { city: place.city || storeLabel }));
                    });
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold leading-snug break-words">{storeLabel}</p>
                    <p className="text-sm leading-snug text-muted">{formatDistance(group.km, imperial, state.settings.distanceUnit)}{scope === "all" ? ` · ${t(`deals.place.${group.category}`)}` : ""}</p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-primary">{t("deals.directions")}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {routeNote ? <p className="text-sm leading-snug font-semibold break-words text-pretty text-muted">{routeNote}</p> : null}
      <p className="text-sm leading-snug font-bold break-words text-pretty">{statusText}</p>
      <h2 className="text-base font-bold break-words">{t("deals.matching")}</h2>
      {currencyFallback ? <p className="text-sm leading-snug font-bold break-words text-pretty">{t("deals.currencyFallback")}</p> : null}
      {!openOffers.length ? (
        <p className="text-sm text-muted">{dealEmpty}</p>
      ) : (
        <ul className="grid gap-2">
          {openOffers.map((offer) => {
            const labelKey = `item.${offer.productId}`;
            const label = t(labelKey) === labelKey ? offer.productId : t(labelKey);
            const money = state.settings.currency;
            const promoMinor = convertMinor(Number.isFinite(offer.promoCents) ? Math.round(offer.promoCents) : 0, offer.currency, money);
            const regularMinor = convertMinor(Number.isFinite(offer.regularCents) ? Math.round(offer.regularCents) : 0, offer.currency, money);
            const promo = fromMinor(promoMinor, money);
            const regular = fromMinor(regularMinor, money);
            const dirStore = stores.find((group) => group.id === offer.storeId || chainKey(group.name) === chainKey(offer.storeName));
            const storeLabel = dirStore?.area ? `${offer.storeName} · ${dirStore.area}` : offer.storeName;
            return (
              <li key={offer.id} data-store={offer.storeId} className="grid gap-2 rounded-card bg-card px-3 py-3 shadow-card">
                <div className="min-w-0">
                  <p className="font-bold leading-snug break-words">{label}</p>
                  <button type="button" className="text-left text-sm leading-snug break-words text-muted" onClick={() => {
                    void openStoreRoute(state, { name: storeLabel, lat: offer.lat, lng: offer.lng }, t("deals.routeNeedGps"), t("deals.routeFromCity", { city: place.city || storeLabel })).then((fallback) => {
                      if (fallback) onRouteNote?.(t("deals.routeFromCity", { city: place.city || storeLabel }));
                    });
                  }}>
                    {storeLabel} · {formatDistance(offer.km, imperial, state.settings.distanceUnit)}
                  </button>
                  <p className="text-sm">
                    <span className="font-bold">{formatMoney(promo, money)}</span>{" "}
                    <span className="text-muted line-through">{formatMoney(regular, money)}</span>
                    <span className="whitespace-nowrap text-muted"> · {t(`unit.${offer.unit}`)}</span>
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    className="inline-flex h-11 items-center justify-center rounded-full bg-accent px-3 text-sm font-bold text-paper"
                    onClick={() => onAdd(offer)}
                  >
                    {t("product.add")}
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-11 items-center justify-center gap-1 rounded-full border border-line bg-card px-3 text-sm font-bold text-ink"
                    aria-label={t("deals.remove")}
                    onClick={() => hideOffer(offer.id)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                    {t("deals.remove")}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  <span className="rounded-full bg-line px-2 py-0.5 text-sm font-bold">
                    {offer.source === "area" ? t("deals.sourceArea") : t("deals.sourceCatalog")}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
