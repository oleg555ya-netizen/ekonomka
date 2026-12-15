import { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { mapCenter, nearby } from "@/lib/ekonomka/analytics";
import { areaKey, nearestByChain } from "@/lib/ekonomka/catalog";
import { catalogOffers, majorMoney, matchDeal, offersFromPool, publishable, type DealMatch, type PublicDeal, type RadarOffer } from "@/lib/ekonomka/deal-cards";
import { loadAreaDeals, shareAreaDeals } from "@/lib/ekonomka/deal-pool";
import { dealsCountText, getLanguage, useT } from "@/lib/ekonomka/i18n";
import { round2 } from "@/lib/ekonomka/ids";
import { formatDistance, formatMoney, toBase } from "@/lib/ekonomka/money";
import type { AppState } from "@/lib/ekonomka/types";

const CACHE_KEY = "ekonomka.radar-pool.v1";

type PoolStatus = "catalog" | "area" | "cache" | "fail";

type CacheFile = { at: string; country: string; cards: PublicDeal[] };

function readCache(country: string): CacheFile | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheFile;
    if (parsed.country !== country || !Array.isArray(parsed.cards)) return null;
    return parsed;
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

export function RadarStores({
  state,
  now,
  imperial,
  onlyMine,
  onAdd,
  onWiden,
  onFixPlace,
}: {
  state: AppState;
  now: number;
  imperial: boolean;
  onlyMine: boolean;
  onAdd: (offer: RadarOffer) => void;
  onWiden: () => void;
  onFixPlace: () => void;
}) {
  const t = useT();
  const local = useMemo(() => catalogOffers(state, now), [state, now]);
  const place = useMemo(() => mapCenter(state), [state]);
  const [pool, setPool] = useState<PublicDeal[]>([]);
  const [status, setStatus] = useState<PoolStatus>("catalog");
  const [freshAt, setFreshAt] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const country = state.settings.country;
  const radiusKm = state.settings.radiusMeters / 1000;

  useEffect(() => {
    let stop = false;
    const cached = readCache(country);
    if (cached) {
      setPool(cached.cards);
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
        const at = new Date().toISOString();
        setFreshAt(at);
        setStatus("area");
        writeCache({ at, country, cards: loaded.cards });
      } else if (!shared.ok && !cached) {
        setStatus("fail");
      } else if (!loaded.ok && cached) {
        setStatus("cache");
      } else if (!loaded.ok) {
        setStatus("fail");
      }
    })();
    return () => {
      stop = true;
    };
  }, [country, place.lat, place.lng, radiusKm, local]);

  const offers = useMemo(() => {
    const extra = offersFromPool(state, pool, local);
    return [...local, ...extra];
  }, [state, pool, local]);

  const rank = (match: DealMatch | null) => (match === "cart" ? 0 : match === "history" ? 1 : match === "stock" ? 2 : 3);
  const groups = useMemo(() => {
    const byStore = new Map<string, RadarOffer[]>();
    for (const offer of offers) {
      const id = offer.storeId.startsWith("area:") ? `${offer.storeName}|${offer.areaLat}|${offer.areaLng}` : offer.storeId;
      const list = byStore.get(id) ?? [];
      list.push(offer);
      byStore.set(id, list);
    }
    const rows = nearby(state, radiusKm).map(({ store, km }) => {
      const dir = areaKey(store.address);
      const mine = (byStore.get(store.id) ?? []).filter((offer) => !onlyMine || matchDeal(state, offer.productId, now));
      mine.sort((a, b) => rank(matchDeal(state, a.productId, now)) - rank(matchDeal(state, b.productId, now)) || a.productId.localeCompare(b.productId));
      return { id: store.id, name: store.name, area: dir ? t(`deals.dir.${dir}`) : "", km, offers: mine };
    });
    const poolOnly = [...byStore.entries()]
      .filter(([id]) => id.startsWith("area:") || !rows.some((row) => row.id === id))
      .map(([id, list]) => {
        const first = list[0]!;
        const mine = list.filter((offer) => !onlyMine || matchDeal(state, offer.productId, now));
        mine.sort((a, b) => rank(matchDeal(state, a.productId, now)) - rank(matchDeal(state, b.productId, now)));
        return { id, name: first.storeName, area: "", km: first.km, offers: mine };
      });
    return nearestByChain(
      [...rows, ...poolOnly].filter((row) => row.offers.length > 0),
      (row) => row.name,
    );
  }, [offers, onlyMine, radiusKm, state, now, t]);

  const when = freshAt
    ? new Date(freshAt).toLocaleString(getLanguage(), { dateStyle: "medium", timeStyle: "short" })
    : "";
  const statusText = status === "area"
    ? t("deals.freshArea", { time: when })
    : status === "cache"
      ? t("deals.freshCache", { time: when })
      : status === "fail"
        ? t("deals.freshFail")
        : t("deals.freshCatalog");

  return (
    <div className="grid gap-3">
      <p className="text-sm leading-snug font-bold break-words text-pretty">{statusText}</p>
      {!groups.length ? (
        <div className="grid gap-2">
          <p className="text-sm text-muted">{onlyMine && offers.length ? t("deals.fallback") : t("deals.noneDeals")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink" onClick={onWiden}>
              {t("deals.widen")}
            </button>
            <button type="button" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-line bg-card px-3 text-sm font-bold" onClick={onFixPlace}>
              {t("deals.fixPlace")}
            </button>
          </div>
        </div>
      ) : (
        <ul className="grid gap-2">
          {groups.map((group) => {
            const open = openId === group.id;
            return (
              <li key={group.id} className="rounded-card bg-card shadow-card">
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : group.id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-snug">{group.area ? `${group.name} · ${group.area}` : group.name}</span>
                    <span className="block text-sm text-muted">
                      {formatDistance(group.km, imperial)} · {dealsCountText(group.offers.length, getLanguage(), "offer")}
                    </span>
                  </span>
                  <ChevronDown className={`size-4 shrink-0 ${open ? "rotate-180" : ""}`} aria-hidden />
                </button>
                {open ? (
                  <ul className="grid gap-2 border-t border-line px-3 py-3">
                    {group.offers.length === 0 ? <li className="text-sm text-muted">{t("deals.noneAtBranch")}</li> : null}
                    {group.offers.map((offer) => {
                      const match = matchDeal(state, offer.productId, now);
                      const labelKey = `item.${offer.productId}`;
                      const label = t(labelKey) === labelKey ? offer.productId : t(labelKey);
                      const money = state.settings.currency;
                      const promo = round2(toBase(majorMoney(offer.promoCents), offer.currency, money));
                      const regular = round2(toBase(majorMoney(offer.regularCents), offer.currency, money));
                      return (
                        <li key={offer.id} className="grid gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold">{label}</p>
                              <p className="text-sm">
                                <span className="font-bold">{formatMoney(promo, money)}</span>{" "}
                                <span className="text-muted line-through">{formatMoney(regular, money)}</span>
                              </p>
                            </div>
                            <button
                              type="button"
                              className={match === "cart" ? "inline-flex h-11 shrink-0 items-center rounded-full border border-primary bg-primary-soft px-3 text-sm font-bold text-ink" : "inline-flex h-11 shrink-0 items-center rounded-full bg-accent px-3 text-sm font-bold text-paper"}
                              aria-pressed={match === "cart"}
                              disabled={match === "cart"}
                              onClick={() => onAdd(offer)}
                            >
                              {match === "cart" ? t("deals.addedBtn") : t("common.add")}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <span className="rounded-full bg-line px-2 py-0.5 text-sm font-bold">
                              {offer.source === "area" ? t("deals.sourceArea") : t("deals.sourceCatalog")}
                            </span>
                            {match === "cart" ? <span className="rounded-full bg-primary-soft px-2 py-0.5 text-sm font-bold text-primary">{t("deals.inCart")}</span> : null}
                            {match === "history" ? <span className="rounded-full bg-primary-soft px-2 py-0.5 text-sm font-bold text-primary">{t("deals.bought")}</span> : null}
                            {match === "stock" ? <span className="rounded-full bg-primary-soft px-2 py-0.5 text-sm font-bold text-primary">{t("deals.inStock")}</span> : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
