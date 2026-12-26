import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { publicDeal, type PublicDeal } from "./deal-cards";

type Row = {
  id: string;
  country: string;
  area_lat: number;
  area_lng: number;
  store_name: string;
  product_id: string;
  promo_cents: number;
  regular_cents: number;
  currency: string;
  updated_at: string | Date;
};

function fromRow(row: Row): PublicDeal | null {
  const updatedAt = row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at);
  return publicDeal({
    country: row.country,
    lat: row.area_lat / 1e5,
    lng: row.area_lng / 1e5,
    storeName: row.store_name,
    productId: row.product_id,
    promoCents: row.promo_cents,
    regularCents: row.regular_cents,
    currency: row.currency,
    updatedAt,
    unit: row.product_id === "bananas" ? "kg" : "pcs",
  });
}

/** Share anonymous offer cards for a district. Nothing personal is accepted or stored. */
export const shareAreaDeals = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = input as { cards?: unknown };
    const raw = Array.isArray(body?.cards) ? body.cards.slice(0, 30) : [];
    const cards: PublicDeal[] = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const card = item as Partial<PublicDeal>;
      const clean = publicDeal({
        country: String(card.country ?? ""),
        lat: Number(card.areaLat),
        lng: Number(card.areaLng),
        storeName: String(card.storeName ?? ""),
        productId: String(card.productId ?? ""),
        promoCents: Number(card.promoCents),
        regularCents: Number(card.regularCents),
        currency: String(card.currency ?? ""),
        unit: card.unit,
        validUntil: typeof card.validUntil === "string" ? card.validUntil : undefined,
      });
      if (clean) cards.push(clean);
    }
    return cards;
  })
  .handler(async ({ data }) => {
    if (!data.length) return { ok: true as const, saved: 0 };
    try {
      const sql = await getSql();
      for (const card of data) {
        const areaLat = Math.round(card.areaLat * 1e5);
        const areaLng = Math.round(card.areaLng * 1e5);
        await sql`
          insert into regional_deals (
            id, country, area_lat, area_lng, store_name, product_id, promo_cents, regular_cents, currency, updated_at
          ) values (
            ${card.id}, ${card.country}, ${areaLat}, ${areaLng}, ${card.storeName}, ${card.productId},
            ${card.promoCents}, ${card.regularCents}, ${card.currency}, now()
          )
          on conflict (id) do update set
            promo_cents = excluded.promo_cents,
            regular_cents = excluded.regular_cents,
            currency = excluded.currency,
            updated_at = now()
        `;
      }
      console.info("[radar] share", { status: "ok", saved: data.length, country: data[0]?.country ?? "" });
      return { ok: true as const, saved: data.length };
    } catch (error) {
      console.error("[radar] share", { status: "error", source: "regional_deals", reason: "network", error });
      return { ok: false as const, saved: 0 };
    }
  });

/** Read anonymous offer cards near a map center. The query itself is not stored. */
export const loadAreaDeals = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = input as { country?: unknown; lat?: unknown; lng?: unknown; radiusKm?: unknown };
    const country = String(body?.country ?? "").trim().toUpperCase().slice(0, 2);
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const radiusKm = Number(body?.radiusKm);
    if (!/^[A-Z]{2}$/.test(country) || !Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radiusKm)) {
      return null;
    }
    return { country, lat, lng, radiusKm: Math.min(50, Math.max(0.5, radiusKm)) };
  })
  .handler(async ({ data }) => {
    if (!data) {
      console.info("[radar] load", { status: "error", source: "regional_deals", reason: "invalid-region" });
      return { ok: false as const, reason: "invalid" as const, cards: [] as PublicDeal[] };
    }
    const box = (radiusKm: number) => {
      const latPad = radiusKm / 111 + 0.02;
      const lngPad = radiusKm / (111 * Math.max(0.2, Math.cos((data.lat * Math.PI) / 180))) + 0.02;
      return {
        minLat: Math.round((data.lat - latPad) * 1e5),
        maxLat: Math.round((data.lat + latPad) * 1e5),
        minLng: Math.round((data.lng - lngPad) * 1e5),
        maxLng: Math.round((data.lng + lngPad) * 1e5),
      };
    };
    const read = async (radiusKm: number) => {
      const sql = await getSql();
      const area = box(radiusKm);
      const rows = await sql<Row>`
        select id, country, area_lat, area_lng, store_name, product_id, promo_cents, regular_cents, currency, updated_at
        from regional_deals
        where country = ${data.country}
          and area_lat between ${area.minLat} and ${area.maxLat}
          and area_lng between ${area.minLng} and ${area.maxLng}
          and updated_at > now() - interval '14 days'
        order by updated_at desc
        limit 200
      `;
      return rows.flatMap((row) => {
        const card = fromRow(row);
        return card ? [card] : [];
      });
    };
    try {
      let cards = await read(data.radiusKm);
      let source = "city";
      if (!cards.length && data.radiusKm < 50) {
        cards = await read(50);
        if (cards.length) source = "region";
      }
      let expired = 0;
      if (!cards.length) {
        const sql = await getSql();
        const area = box(data.radiusKm);
        const stale = await sql<{ n: number | string }>`
          select count(*)::int as n
          from regional_deals
          where country = ${data.country}
            and area_lat between ${area.minLat} and ${area.maxLat}
            and area_lng between ${area.minLng} and ${area.maxLng}
            and updated_at <= now() - interval '14 days'
        `;
        expired = Number(stale[0]?.n ?? 0);
      }
      const reason = cards.length ? "ok" : expired > 0 ? "expired" : "no-city-match";
      console.info("[radar] load", {
        status: "ok",
        source,
        country: data.country,
        radiusKm: data.radiusKm,
        cards: cards.length,
        expired,
        reason,
      });
      return { ok: true as const, reason, source, cards };
    } catch (error) {
      console.error("[radar] load", { status: "error", source: "regional_deals", country: data.country, radiusKm: data.radiusKm, reason: "network", error });
      return { ok: false as const, reason: "network" as const, cards: [] as PublicDeal[] };
    }
  });
