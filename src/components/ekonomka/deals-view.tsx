import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { LocateFixed, MapPinned, Navigation } from "lucide-react";
import { toast } from "sonner";
import { activeDeals, dealScore, dealToBase, mapCenter, nearby, priceBadges, unitPrice } from "@/lib/ekonomka/analytics";
import { nearbyPlaceName } from "@/lib/ekonomka/catalog";
import { useCart } from "@/lib/ekonomka/context";
import { addToList, setAnchor, setDistanceUnit, setRadius } from "@/lib/ekonomka/mutate";
import { formatDistance, formatMoney, formatRadius, prefersMetricDistance } from "@/lib/ekonomka/money";
import { useT } from "@/lib/ekonomka/i18n";
import { getDealsView, setDealsView, subscribeDealsView, takeRadarArm } from "@/lib/ekonomka/nav";
import { categoryForLine } from "@/lib/ekonomka/quick-catalog";
import { useSheet } from "./sheet-context";
import { PageHeader, StoreMark, btnSecondary, buzz } from "./ui";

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
  const listIds = useMemo(() => new Set(state.list.map((item) => item.productId).filter(Boolean)), [state.list]);
  const deals = useMemo(
    () =>
      activeDeals(state, now)
        .filter((deal) => nearIds.has(deal.storeId))
        .map((deal) => ({ deal, score: dealScore(state, deal, now), onList: listIds.has(deal.productId) }))
        .sort((a, b) => Number(b.onList) - Number(a.onList) || b.score - a.score),
    [state, now, nearIds, listIds],
  );
  const visible = onlyMine ? deals.filter((item) => item.onList) : deals;
  const shown = visible;
  const pins = useMemo(
    () =>
      nearby(state, radiusKm).filter(({ store }) => {
        if (mapFilter === "favorites") return store.preferred;
        if (mapFilter === "mine") return deals.some((item) => item.onList && item.deal.storeId === store.id);
        return true;
      }),
    [state, radiusKm, mapFilter, deals],
  );
  const [locating, setLocating] = useState(false);
  const chosen = pins.find((item) => item.store.id === selected) ?? pins[0];
  const chosenDeals = chosen ? (mapFilter === "all" ? deals : shown).filter((item) => item.deal.storeId === chosen.store.id) : [];
  const radiusLabel = formatRadius(state.settings.radiusMeters, state.settings.distanceUnit, imperial);

  useEffect(() => {
    if (!takeRadarArm()) return;
    locate();
  }, [state.settings.language]);

  function addDeal(productId: string, storeId: string, paid: number, regular: number) {
    update((current) =>
      addToList(current, {
        productId,
        quantity: 1,
        paidUnit: paid,
        regularUnit: regular,
        storeId,
        reason: "discount",
        categoryId: categoryForLine({ productId }, current.products.find((entry) => entry.id === productId)?.categoryId),
      }),
    );
    buzz();
    toast(t("deals.added"));
  }

  function locate() {
    if (!state.settings.consentGeo) {
      toast(t("deals.geoNeedConsent"));
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast(t("deals.noGeo"));
      return;
    }
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      toast(t("deals.geoInsecure"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        update((current) => setAnchor(current, { lat: position.coords.latitude, lng: position.coords.longitude }, t("onb.nearYou")));
        setDealsView("map");
        toast(t("deals.centered"));
      },
      (error) => {
        setLocating(false);
        const key = error.code === 1 ? "deals.denied" : error.code === 3 ? "deals.geoTimeout" : "deals.geoUnavailable";
        toast(t(key));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }

  return (
    <div className={embedded ? "grid gap-3" : "mx-auto grid w-full gap-3 overflow-x-hidden px-4 pt-4 pb-32 sm:px-6 md:px-8"}>
      <PageHeader kicker={t("deals.kicker")} title={t("deals.title")} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          className="h-12 rounded-full bg-primary font-bold text-paper"
          onClick={() => {
            setDealsView("map");
            locate();
          }}
        >
          {t("deals.radar")}
        </button>
        <button type="button" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-card font-bold" onClick={locate} disabled={locating}>
          <LocateFixed className="size-4" /> {locating ? t("deals.locating") : t("deals.locate")}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={view === "list" ? "h-11 rounded-full bg-ink font-bold text-paper" : btnSecondary} onClick={() => setDealsView("list")}>
          {t("deals.list")}
        </button>
        <button type="button" className={view === "map" ? "h-11 rounded-full bg-ink font-bold text-paper" : btnSecondary} onClick={() => setDealsView("map")}>
          <MapPinned className="mr-1 inline size-4" /> {t("deals.locations")}
        </button>
      </div>
      {view === "list" ? (
        <>
          <div className="flex gap-2">
            <button type="button" className={`h-10 rounded-full px-3 text-sm font-bold ${onlyMine ? "bg-primary text-paper" : "bg-card"}`} onClick={() => setOnlyMine(true)}>
              {t("deals.forMe")}
            </button>
            <button type="button" className={`h-10 rounded-full px-3 text-sm font-bold ${onlyMine ? "bg-card" : "bg-primary text-paper"}`} onClick={() => setOnlyMine(false)}>
              {t("deals.allNearby")}
            </button>
          </div>
          {!visible.length ? <p className="text-sm text-muted">{t("deals.fallback")}</p> : null}
          <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {shown.map(({ deal, onList }) => {
              const store = state.stores.find((item) => item.id === deal.storeId);
              const product = state.products.find((item) => item.id === deal.productId);
              const prices = dealToBase(deal, state.settings.currency);
              const per = product ? unitPrice(prices.promo, product, state.settings.unitSystem, deal.offerVolume) : null;
              const badges = priceBadges(state, deal.productId, now, deal.promo, deal.currency, deal.offerVolume);
              return (
                <li key={deal.id} className="rounded-card bg-card p-3 shadow-card">
                  <div className="flex items-start gap-3">
                    <StoreMark name={store?.name ?? t("common.shop")} tone={store?.tone ?? "teal"} />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{t(`item.${deal.productId}`) === `item.${deal.productId}` ? product?.name ?? deal.productId : t(`item.${deal.productId}`)}</p>
                      <p className="text-sm text-muted">{store?.name}</p>
                      <p className="mt-1 font-bold">
                        <span>{formatMoney(prices.promo, state.settings.currency)}</span>{" "}
                        <span className="text-sm font-semibold text-muted line-through">{formatMoney(prices.regular, state.settings.currency)}</span>
                      </p>
                      {per ? <p className="text-sm text-muted">{formatMoney(per.value, state.settings.currency)} / {t(`unit.${per.per}`)}</p> : null}
                      <div className="mt-1 flex flex-wrap gap-1">
                        {onList ? <span className="rounded-full bg-accent-soft px-2 py-0.5 text-sm font-bold text-accent">{t("deals.onList")}</span> : null}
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
                      <a className="inline-flex h-11 items-center justify-center rounded-full bg-card font-bold" href={deal.affiliateUrl} target="_blank" rel="noreferrer">
                        {t("deals.partner")}
                      </a>
                    ) : (
                      <Link to="/pantry/$productId" params={{ productId: deal.productId }} className="inline-flex h-11 items-center justify-center rounded-full bg-card font-bold">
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
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold">{nearbyPlaceName(state.settings.country, state.settings.placeName, Boolean(state.settings.anchor))} · {radiusLabel}</p>
            <button type="button" className="inline-flex h-11 items-center gap-1 rounded-full bg-card px-3 text-sm font-bold" onClick={locate} disabled={locating}>
              <LocateFixed className="size-4" /> {locating ? t("deals.locating") : t("deals.locate")}
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto">
            {(
              [
                ["mine", "deals.mine"],
                ["all", "deals.allShops"],
                ["favorites", "deals.favorites"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" className={`h-10 shrink-0 rounded-full px-3 text-sm font-bold ${mapFilter === id ? "bg-ink text-paper" : "bg-card"}`} onClick={() => setMapFilter(id)}>
                {t(label)}
              </button>
            ))}
          </div>
          <label className="grid gap-1 text-sm font-bold">
            {t("deals.radius", { distance: radiusLabel })}
            <input
              type="range"
              min={0.5}
              max={50}
              step={0.5}
              value={radiusKm}
              onChange={(event) => update((current) => setRadius(current, Number(event.target.value)))}
              style={{ accentColor: "var(--color-primary)" }}
            />
            <div className="mt-2 flex flex-wrap gap-1">
              {(["auto", "km", "mi", "yd"] as const).map((unit) => (
                <button key={unit} type="button" className={`h-8 rounded-full px-2 text-sm font-bold ${state.settings.distanceUnit === unit ? "bg-ink text-paper" : "bg-card"}`} onClick={() => update((current) => setDistanceUnit(current, unit))}>
                  {unit === "auto" ? t("common.any") : t(`unit.${unit}`)}
                </button>
              ))}
            </div>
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
              <p className="font-bold">{chosen.store.name}</p>
              <p className="text-sm text-muted">
                {formatDistance(chosen.km, imperial)} · {t("deals.hours")} · {chosen.store.address}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {chosen.store.lat != null && chosen.store.lng != null ? (
                  <a
                    className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-card font-bold"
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
                    className="h-11 rounded-full bg-ink font-bold text-paper"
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
                {chosenDeals.map(({ deal, onList }) => {
                  const prices = dealToBase(deal, state.settings.currency);
                  return (
                    <li key={deal.id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 text-sm font-semibold">
                        <span className="block truncate">{t(`item.${deal.productId}`) === `item.${deal.productId}` ? deal.productId : t(`item.${deal.productId}`)}</span>
                        {onList ? <span className="mt-1 inline-flex rounded-full bg-accent-soft px-2 py-0.5 text-sm font-bold text-accent">{t("deals.onList")}</span> : null}
                        {deal.sponsored ? <span className="mt-1 block text-muted">{t("common.ad")}</span> : null}
                      </span>
                      <button type="button" className="h-10 rounded-full bg-primary px-3 text-sm font-bold text-paper" onClick={() => addDeal(deal.productId, deal.storeId, prices.promo, prices.regular)}>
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
          <button type="button" className="h-11 font-bold text-primary" onClick={() => update((current) => setAnchor(current, null, mapCenter({ ...current, settings: { ...current.settings, anchor: null } }).city))}>
            <MapPinned className="mr-1 inline size-4" /> {t("deals.reset", { city: mapCenter({ ...state, settings: { ...state.settings, anchor: null } }).city })}
          </button>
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
