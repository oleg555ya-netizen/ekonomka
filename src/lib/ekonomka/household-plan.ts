import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { fromCents, toCents } from "./ids";
import type { CurrencyCode, ListItem, ListParty, ListReason, ListStop, Unit } from "./types";

const UNITS = new Set<Unit>(["pcs", "pack", "kg", "g", "l", "ml", "oz", "lb"]);
const PARTIES = new Set<ListParty>(["home", "wife", "mom"]);
const STOPS = new Set<ListStop>(["shop", "fuel", "barber", "cafe", "other"]);
const REASONS = new Set<ListReason>(["manual", "prediction", "discount"]);
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type PlanWire = {
  id: string;
  productId: string;
  customName: string;
  quantity: number;
  paidCents: number;
  regularCents: number | null;
  priceUnset: boolean;
  targetStoreId: string;
  categoryId: string;
  categoryLabel: string;
  unit: Unit | "";
  catalogId: string;
  separate: boolean;
  held: boolean;
  leaveOut: boolean;
  inCart: boolean;
  checked: boolean;
  reason: ListReason;
  party: ListParty | "";
  stop: ListStop | "";
  removed: boolean;
};

function clip(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function centsOf(value: unknown) {
  const n = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100_000_000, Math.round(n)));
}

function qtyOf(value: unknown) {
  const n = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(10_000, Math.round(n * 1000) / 1000);
}

export function itemToWire(item: ListItem, removed = false, currency?: CurrencyCode): PlanWire {
  const unit = item.unit && UNITS.has(item.unit) ? item.unit : "";
  const reason = REASONS.has(item.reason) ? item.reason : "manual";
  return {
    id: clip(item.id, 80),
    productId: clip(item.productId, 80),
    customName: clip(item.customName, 120),
    quantity: qtyOf(item.quantity),
    paidCents: toCents(item.paidUnit, currency),
    regularCents: item.regularUnit == null ? null : toCents(item.regularUnit, currency),
    priceUnset: item.priceUnset === true,
    targetStoreId: clip(item.targetStoreId, 80),
    categoryId: clip(item.categoryId, 80),
    categoryLabel: clip(item.categoryLabel, 40),
    unit,
    catalogId: clip(item.catalogId, 80),
    separate: item.separate === true,
    held: item.held === true,
    leaveOut: item.leaveOut === true,
    inCart: item.inCart === true,
    checked: item.checked === true,
    reason,
    party: item.party && PARTIES.has(item.party) ? item.party : "",
    stop: item.stop && STOPS.has(item.stop) ? item.stop : "",
    removed,
  };
}

function removedWire(id: string): PlanWire {
  return {
    id,
    productId: "",
    customName: "",
    quantity: 1,
    paidCents: 0,
    regularCents: null,
    priceUnset: true,
    targetStoreId: "",
    categoryId: "",
    categoryLabel: "",
    unit: "",
    catalogId: "",
    separate: false,
    held: false,
    leaveOut: false,
    inCart: false,
    checked: false,
    reason: "manual",
    party: "",
    stop: "",
    removed: true,
  };
}

export function householdPlanRows(list: ListItem[], known: Iterable<string>, currency?: CurrencyCode) {
  const rows = list.map((item) => itemToWire(item, false, currency)).filter((row) => row.id);
  const alive = new Set(rows.map((row) => row.id));
  for (const id of known) {
    const clean = clip(id, 80);
    if (clean && !alive.has(clean)) rows.push(removedWire(clean));
  }
  return rows.slice(0, 300);
}

export function wireToItem(row: PlanWire, currency?: CurrencyCode): ListItem {
  return {
    id: row.id,
    productId: row.productId || undefined,
    customName: row.customName || undefined,
    quantity: row.quantity,
    paidUnit: fromCents(row.paidCents, currency),
    priceUnset: row.priceUnset || undefined,
    regularUnit: row.regularCents == null ? null : fromCents(row.regularCents, currency),
    targetStoreId: row.targetStoreId || undefined,
    categoryId: row.categoryId || undefined,
    categoryLabel: row.categoryLabel || undefined,
    unit: row.unit || undefined,
    catalogId: row.catalogId || undefined,
    separate: row.separate || undefined,
    held: row.held || undefined,
    leaveOut: row.leaveOut || undefined,
    inCart: row.inCart,
    checked: row.checked,
    reason: row.reason,
    party: row.party || undefined,
    stop: row.stop || undefined,
  };
}

function samePlan(left: ListItem, right: ListItem) {
  if (left.separate || right.separate) return false;
  if (left.categoryId === "return" || left.categoryId === "deposit" || right.categoryId === "return" || right.categoryId === "deposit") return false;
  if (left.catalogId && right.catalogId) return left.catalogId === right.catalogId;
  if (left.productId && right.productId) return left.productId === right.productId;
  const leftName = left.customName?.trim().toLowerCase() ?? "";
  const rightName = right.customName?.trim().toLowerCase() ?? "";
  return Boolean(leftName && rightName && leftName === rightName && !left.catalogId && !right.catalogId && !left.productId && !right.productId);
}

function collapseSharedPlan(items: ListItem[]) {
  const kept: ListItem[] = [];
  const dropped: string[] = [];
  for (const item of items) {
    const index = kept.findIndex((other) => samePlan(other, item));
    if (index < 0) {
      kept.push({ ...item });
      continue;
    }
    const twin = kept[index];
    if (!twin) continue;
    const quantity = Math.max(twin.quantity, item.quantity);
    kept[index] = {
      ...twin,
      quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity * 1000) / 1000 : twin.quantity,
      unit: twin.unit ?? item.unit,
      held: twin.held || item.held,
      leaveOut: twin.leaveOut || item.leaveOut,
    };
    if (item.id && item.id !== twin.id) dropped.push(item.id);
  }
  return { items: kept, dropped };
}

export function mergeHouseholdPlan(local: ListItem[], remote: PlanWire[], currency?: CurrencyCode) {
  const map = new Map(local.map((item) => [item.id, item]));
  for (const row of remote) {
    if (!row.id) continue;
    if (row.removed) map.delete(row.id);
    else map.set(row.id, wireToItem(row, currency));
  }
  return collapseSharedPlan([...map.values()]);
}

export function planSignature(list: ListItem[], currency?: CurrencyCode) {
  return list
    .map((item) =>
      [item.id, item.quantity, item.unit ?? "", toCents(item.paidUnit, currency), item.inCart ? 1 : 0, item.checked ? 1 : 0, item.reason, item.party ?? "", item.categoryId ?? "", item.categoryLabel ?? "", item.stop ?? "", item.separate ? 1 : 0, item.held ? 1 : 0, item.leaveOut ? 1 : 0].join(":"),
    )
    .sort()
    .join("|");
}

function asWire(input: unknown): PlanWire | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Partial<PlanWire>;
  const id = clip(raw.id, 80);
  if (!id) return null;
  const unit = typeof raw.unit === "string" && UNITS.has(raw.unit as Unit) ? (raw.unit as Unit) : "";
  const reason = typeof raw.reason === "string" && REASONS.has(raw.reason as ListReason) ? (raw.reason as ListReason) : "manual";
  return {
    id,
    productId: clip(raw.productId, 80),
    customName: clip(raw.customName, 120),
    quantity: qtyOf(raw.quantity),
    paidCents: centsOf(raw.paidCents),
    regularCents: raw.regularCents == null ? null : centsOf(raw.regularCents),
    priceUnset: raw.priceUnset === true,
    targetStoreId: clip(raw.targetStoreId, 80),
    categoryId: clip(raw.categoryId, 80),
    categoryLabel: clip(raw.categoryLabel, 40),
    unit,
    catalogId: clip(raw.catalogId, 80),
    separate: raw.separate === true,
    held: raw.held === true,
    leaveOut: raw.leaveOut === true,
    inCart: raw.inCart === true,
    checked: raw.checked === true,
    reason,
    party: typeof raw.party === "string" && PARTIES.has(raw.party as ListParty) ? (raw.party as ListParty) : "",
    stop: typeof raw.stop === "string" && STOPS.has(raw.stop as ListStop) ? (raw.stop as ListStop) : "",
    removed: raw.removed === true,
  };
}

function makeCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

async function membership(userId: string) {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  const rows = await sql<{ household_id: string }>`
    select household_id from household_members where user_id = ${userId} limit 1
  `;
  return { sql, householdId: rows[0]?.household_id ?? "" };
}

async function readItems(householdId: string) {
  const { getSql } = await import("@/lib/db");
  const db = await getSql();
  const rows = await db<{ item_id: string; payload: string; removed: boolean | string | number }>`
    select item_id, payload, removed from household_plan_items
    where household_id = ${householdId}
    order by updated_at desc
    limit 400
  `;
  const items: PlanWire[] = [];
  for (const row of rows) {
    try {
      const parsed = asWire(JSON.parse(row.payload));
      if (!parsed) continue;
      parsed.id = row.item_id;
      parsed.removed = row.removed === true || row.removed === "t" || row.removed === 1;
      items.push(parsed);
    } catch {
      /* skip a damaged row */
    }
  }
  return items;
}

export const ensureHouseholdPlan = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { sql, householdId } = await membership(context.userId);
    if (householdId) {
      const codes = await sql<{ code: string }>`
        select code from household_codes where household_id = ${householdId} limit 1
      `;
      return { ok: true as const, code: codes[0]?.code ?? "" };
    }
    const id = `hh_${crypto.randomUUID()}`;
    const code = makeCode();
    await sql`
      insert into household_members (user_id, household_id, role)
      values (${context.userId}, ${id}, 'owner')
    `;
    await sql`
      insert into household_codes (code, household_id) values (${code}, ${id})
    `;
    return { ok: true as const, code };
  });

export const joinHouseholdPlan = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const code = clip((input as { code?: unknown })?.code, 12).toUpperCase();
    return { code };
  })
  .handler(async ({ context, data }) => {
    if (!/^[A-Z0-9]{6}$/.test(data.code)) return { ok: false as const };
    const { sql } = await membership(context.userId);
    const found = await sql<{ household_id: string }>`
      select household_id from household_codes where code = ${data.code} limit 1
    `;
    const householdId = found[0]?.household_id;
    if (!householdId) return { ok: false as const };
    await sql`delete from household_members where user_id = ${context.userId}`;
    await sql`
      insert into household_members (user_id, household_id, role)
      values (${context.userId}, ${householdId}, 'member')
    `;
    return { ok: true as const, code: data.code };
  });

export const pullHouseholdPlan = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { householdId } = await membership(context.userId);
    if (!householdId) return { ok: true as const, items: [] as PlanWire[] };
    const items = await readItems(householdId);
    return { ok: true as const, items };
  });

export const pushHouseholdPlan = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input as { items?: unknown })?.items;
    const items = Array.isArray(raw) ? raw.map(asWire).filter((row): row is PlanWire => row !== null).slice(0, 300) : [];
    return { items };
  })
  .handler(async ({ context, data }) => {
    const { sql, householdId } = await membership(context.userId);
    if (!householdId) return { ok: false as const };
    for (const item of data.items) {
      await sql`
        insert into household_plan_items (household_id, item_id, payload, removed, updated_at)
        values (${householdId}, ${item.id}, ${JSON.stringify(item)}, ${item.removed}, now())
        on conflict (household_id, item_id) do update
        set payload = excluded.payload, removed = excluded.removed, updated_at = now()
      `;
    }
    return { ok: true as const };
  });
