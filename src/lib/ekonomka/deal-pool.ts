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
      return { ok: true as const, saved: data.length };
    } catch (error) {
      console.error("[ekonomka] shareAreaDeals", error);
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
    if (!data) return { ok: false as const, cards: [] as PublicDeal[] };
    const latPad = data.radiusKm / 111 + 0.02;
    const lngPad = data.radiusKm / (111 * Math.max(0.2, Math.cos((data.lat * Math.PI) / 180))) + 0.02;
    const minLat = Math.round((data.lat - latPad) * 1e5);
    const maxLat = Math.round((data.lat + latPad) * 1e5);
    const minLng = Math.round((data.lng - lngPad) * 1e5);
    const maxLng = Math.round((data.lng + lngPad) * 1e5);
    try {
      const sql = await getSql();
      const rows = await sql<Row>`
        select id, country, area_lat, area_lng, store_name, product_id, promo_cents, regular_cents, currency, updated_at
        from regional_deals
        where country = ${data.country}
          and area_lat between ${minLat} and ${maxLat}
          and area_lng between ${minLng} and ${maxLng}
          and updated_at > now() - interval '14 days'
        order by updated_at desc
        limit 200
      `;
      const cards = rows.flatMap((row) => {
        const card = fromRow(row);
        return card ? [card] : [];
      });
      return { ok: true as const, cards };
    } catch (error) {
      console.error("[ekonomka] loadAreaDeals", error);
      return { ok: false as const, cards: [] as PublicDeal[] };
    }
  });
