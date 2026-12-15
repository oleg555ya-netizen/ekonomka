create table if not exists regional_deals (
  id text primary key,
  country text not null,
  area_lat integer not null,
  area_lng integer not null,
  store_name text not null,
  product_id text not null,
  promo_cents integer not null,
  regular_cents integer not null,
  currency text not null,
  updated_at timestamptz not null default now()
);

create index if not exists regional_deals_area_idx on regional_deals (country, area_lat, area_lng);
