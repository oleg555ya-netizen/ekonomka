create table if not exists subscriptions (
  user_id text primary key,
  tier text not null default 'free',
  billing_interval text,
  status text not null default 'none',
  current_period_end timestamptz,
  stripe_customer_id text,
  stripe_subscription_id text,
  updated_at timestamptz not null default now()
);

create table if not exists promo_codes (
  code text primary key,
  type text not null,
  discount_percent integer,
  grant_days integer,
  max_uses integer not null default 1,
  used_count integer not null default 0,
  expires_at timestamptz,
  is_active boolean not null default true
);

create table if not exists promo_redemptions (
  id text primary key,
  code text not null references promo_codes(code),
  user_id text not null,
  redeemed_at timestamptz not null default now(),
  unique (code, user_id)
);

insert into promo_codes (code, type, discount_percent, grant_days, max_uses, expires_at, is_active)
values
  ('EKONOMKA30', 'grant', null, 30, 1000, null, true),
  ('SAVE10', 'discount', 10, null, 1000, null, true)
on conflict (code) do nothing;
