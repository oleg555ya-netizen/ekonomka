import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { getRequest } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";

export type BillingInterval = "month" | "year";
export type PromoError = "empty" | "invalid" | "expired" | "limit" | "used" | "auth" | "sandbox" | "unavailable";

type PromoRow = {
  code: string;
  type: string;
  discount_percent: number | null;
  grant_days: number | null;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
};

type SubRow = {
  user_id: string;
  tier: string;
  billing_interval: string | null;
  status: string;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
};

function env(name: string) {
  return process.env[name]?.trim() || "";
}

function stripeReady() {
  return Boolean(env("STRIPE_SECRET_KEY"));
}

function priceId(interval: BillingInterval, currency: string) {
  const specific = env(`STRIPE_PRICE_${interval === "month" ? "MONTH" : "YEAR"}_${currency.toUpperCase()}`);
  return specific || env(interval === "month" ? "STRIPE_PRICE_MONTH" : "STRIPE_PRICE_YEAR");
}

function origin() {
  const request = getRequest();
  if (!request) return "";
  try {
    return new URL(request.url).origin;
  } catch {
    return "";
  }
}

async function stripeForm(path: string, fields: Record<string, string>) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
  });
  const body = (await response.json()) as { id?: string; url?: string; error?: { message?: string } };
  if (!response.ok) throw new Error(body.error?.message || "stripe");
  return body;
}

async function stripeGet(path: string) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}` },
  });
  const body = (await response.json()) as { data?: Array<{ id: string; coupon?: { percent_off?: number } }>; error?: { message?: string } };
  if (!response.ok) throw new Error(body.error?.message || "stripe");
  return body;
}

function publicSub(row: SubRow | undefined): {
  ok: true;
  tier: "FREE" | "PRO";
  interval: BillingInterval | null;
  status: "none" | "active" | "trialing" | "canceled" | "past_due";
  periodEnd: string | null;
} {
  const active = Boolean(row?.tier === "pro" && row.current_period_end && Date.parse(row.current_period_end) > Date.now());
  const interval: BillingInterval | null = row?.billing_interval === "year" || row?.billing_interval === "month" ? row.billing_interval : null;
  const raw = row?.status;
  const status = raw === "active" || raw === "trialing" || raw === "canceled" || raw === "past_due" ? raw : "none";
  return {
    ok: true,
    tier: active ? "PRO" : "FREE",
    interval,
    status,
    periodEnd: row?.current_period_end || null,
  };
}

async function loadSub(userId: string) {
  const sql = await getSql();
  const rows = await sql<SubRow>`select user_id, tier, billing_interval, status, current_period_end, stripe_customer_id, stripe_subscription_id from subscriptions where user_id = ${userId}`;
  return rows[0];
}

async function saveSub(userId: string, patch: Partial<SubRow> & { tier: string; status: string }) {
  const sql = await getSql();
  const current = await loadSub(userId);
  const next = {
    tier: patch.tier,
    billing_interval: patch.billing_interval === undefined ? current?.billing_interval ?? null : patch.billing_interval,
    status: patch.status,
    current_period_end: patch.current_period_end === undefined ? current?.current_period_end ?? null : patch.current_period_end,
    stripe_customer_id: patch.stripe_customer_id === undefined ? current?.stripe_customer_id ?? null : patch.stripe_customer_id,
    stripe_subscription_id: patch.stripe_subscription_id === undefined ? current?.stripe_subscription_id ?? null : patch.stripe_subscription_id,
  };
  await sql`
    insert into subscriptions (user_id, tier, billing_interval, status, current_period_end, stripe_customer_id, stripe_subscription_id, updated_at)
    values (${userId}, ${next.tier}, ${next.billing_interval}, ${next.status}, ${next.current_period_end}, ${next.stripe_customer_id}, ${next.stripe_subscription_id}, now())
    on conflict (user_id) do update set
      tier = excluded.tier,
      billing_interval = excluded.billing_interval,
      status = excluded.status,
      current_period_end = excluded.current_period_end,
      stripe_customer_id = excluded.stripe_customer_id,
      stripe_subscription_id = excluded.stripe_subscription_id,
      updated_at = now()
  `;
  return loadSub(userId);
}

export async function readSubscription(userId: string) {
  return publicSub(await loadSub(userId));
}

export async function startCheckout(userId: string, input: { interval: BillingInterval; currency: string; promotionCodeId?: string; promoCode?: string }) {
  if (!stripeReady() || !priceId(input.interval, input.currency)) {
    return { ok: true as const, mode: "sandbox" as const, url: null };
  }
  const base = origin();
  if (!base) return { ok: false as const, error: "unavailable" as const };
  const current = await loadSub(userId);
  let customer = current?.stripe_customer_id || "";
  if (!customer) {
    const created = await stripeForm("customers", { "metadata[userId]": userId });
    customer = created.id || "";
    if (customer) await saveSub(userId, { tier: current?.tier || "free", status: current?.status || "none", stripe_customer_id: customer });
  }
  const fields: Record<string, string> = {
    mode: "subscription",
    "line_items[0][price]": priceId(input.interval, input.currency),
    "line_items[0][quantity]": "1",
    success_url: `${base}/settings?billing=success`,
    cancel_url: `${base}/settings?billing=cancel`,
    client_reference_id: userId,
    "metadata[userId]": userId,
    customer,
  };
  const trial = Number(env("STRIPE_TRIAL_DAYS"));
  if (Number.isFinite(trial) && trial > 0) fields["subscription_data[trial_period_days]"] = String(Math.round(trial));
  if (input.promotionCodeId) {
    if (input.promoCode) {
      const claim = await claimCode(userId, input.promoCode.trim().toUpperCase());
      if (claim !== "ok") return { ok: false as const, error: claim };
    }
    fields["discounts[0][promotion_code]"] = input.promotionCodeId;
  } else fields.allow_promotion_codes = "true";
  const session = await stripeForm("checkout/sessions", fields);
  return { ok: true as const, mode: "stripe" as const, url: session.url || null };
}

export async function startPortal(userId: string) {
  if (!stripeReady()) return { ok: true as const, mode: "sandbox" as const, url: null };
  const current = await loadSub(userId);
  if (!current?.stripe_customer_id) return { ok: true as const, mode: "sandbox" as const, url: null };
  const base = origin();
  if (!base) return { ok: false as const, error: "unavailable" as const };
  const session = await stripeForm("billing_portal/sessions", {
    customer: current.stripe_customer_id,
    return_url: `${base}/settings`,
  });
  return { ok: true as const, mode: "stripe" as const, url: session.url || null };
}

async function claimCode(userId: string, code: string) {
  const sql = await getSql();
  const id = randomUUID();
  const inserted = await sql<{ id: string }>`
    insert into promo_redemptions (id, code, user_id)
    values (${id}, ${code}, ${userId})
    on conflict (code, user_id) do nothing
    returning id
  `;
  if (!inserted.length) return "used" as const;
  const bumped = await sql<{ code: string }>`
    update promo_codes
    set used_count = used_count + 1
    where code = ${code} and is_active = true and used_count < max_uses and (expires_at is null or expires_at > now())
    returning code
  `;
  if (!bumped.length) {
    await sql`delete from promo_redemptions where id = ${id}`;
    return "limit" as const;
  }
  return "ok" as const;
}

export async function redeemPromo(userId: string, raw: string) {
  const code = raw.trim().toUpperCase();
  if (!code) return { ok: false as const, error: "empty" as const };
  const sql = await getSql();
  const rows = await sql<PromoRow>`select code, type, discount_percent, grant_days, max_uses, used_count, expires_at, is_active from promo_codes where code = ${code}`;
  const promo = rows[0];
  if (!promo || !promo.is_active) return { ok: false as const, error: "invalid" as const };
  if (promo.expires_at && Date.parse(promo.expires_at) <= Date.now()) return { ok: false as const, error: "expired" as const };
  if (promo.used_count >= promo.max_uses) return { ok: false as const, error: "limit" as const };
  const prior = await sql<{ id: string }>`select id from promo_redemptions where code = ${code} and user_id = ${userId}`;
  if (prior.length) return { ok: false as const, error: "used" as const };

  if (promo.type === "grant") {
    const claim = await claimCode(userId, code);
    if (claim !== "ok") return { ok: false as const, error: claim };
    const days = Math.max(1, promo.grant_days || 30);
    const end = new Date(Date.now() + days * 86_400_000).toISOString();
    const saved = await saveSub(userId, { tier: "pro", status: "active", billing_interval: null, current_period_end: end });
    return { kind: "grant" as const, days, ...publicSub(saved) };
  }

  if (!stripeReady()) return { ok: false as const, error: "sandbox" as const };
  const found = await stripeGet(`promotion_codes?code=${encodeURIComponent(code)}&active=true&limit=1`);
  const match = found.data?.[0];
  if (!match?.id) return { ok: false as const, error: "invalid" as const };
  return {
    ok: true as const,
    kind: "discount" as const,
    code,
    percent: match.coupon?.percent_off ?? promo.discount_percent ?? 0,
    promotionCodeId: match.id,
  };
}

function verifySignature(payload: string, header: string, secret: string) {
  const timestamp = header.split(",").find((part) => part.startsWith("t="))?.slice(2);
  const signatures = header.split(",").filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (!timestamp || !signatures.length) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  return signatures.some((sig) => {
    const left = Buffer.from(sig);
    const right = Buffer.from(expected);
    return left.length === right.length && timingSafeEqual(left, right);
  });
}

type StripeObject = {
  id?: string;
  customer?: string;
  subscription?: string;
  client_reference_id?: string;
  metadata?: { userId?: string };
  status?: string;
  current_period_end?: number;
  items?: { data?: Array<{ price?: { recurring?: { interval?: string } } }> };
};

async function userForCustomer(customer: string, fallback?: string) {
  if (fallback) return fallback;
  const sql = await getSql();
  const rows = await sql<{ user_id: string }>`select user_id from subscriptions where stripe_customer_id = ${customer}`;
  return rows[0]?.user_id || "";
}

export async function handleStripeWebhook(request: Request) {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret || !stripeReady()) return Response.json({ ok: true, mode: "sandbox" });
  const payload = await request.text();
  const header = request.headers.get("stripe-signature") || "";
  if (!verifySignature(payload, header, secret)) return Response.json({ ok: false, error: "signature" }, { status: 400 });
  const event = JSON.parse(payload) as { type?: string; data?: { object?: StripeObject } };
  const object = event.data?.object;
  if (!object) return Response.json({ ok: true });
  if (event.type === "checkout.session.completed") {
    const userId = await userForCustomer(String(object.customer || ""), object.client_reference_id || object.metadata?.userId);
    if (userId) {
      await saveSub(userId, {
        tier: "pro",
        status: "active",
        stripe_customer_id: String(object.customer || ""),
        stripe_subscription_id: String(object.subscription || ""),
      });
    }
  }
  if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const userId = await userForCustomer(String(object.customer || ""));
    if (userId) {
      const status = object.status || "canceled";
      const active = event.type !== "customer.subscription.deleted" && (status === "active" || status === "trialing");
      const end = object.current_period_end ? new Date(object.current_period_end * 1000).toISOString() : null;
      const interval = object.items?.data?.[0]?.price?.recurring?.interval;
      await saveSub(userId, {
        tier: active ? "pro" : "free",
        status: status === "trialing" || status === "active" || status === "canceled" || status === "past_due" ? status : "canceled",
        billing_interval: interval === "year" || interval === "month" ? interval : null,
        current_period_end: end,
        stripe_customer_id: String(object.customer || ""),
        stripe_subscription_id: object.id || null,
      });
    }
  }
  return Response.json({ ok: true });
}
