create table if not exists household_members (
  user_id text primary key,
  household_id text not null,
  role text not null
);

create table if not exists household_codes (
  code text primary key,
  household_id text not null unique
);

create table if not exists household_plan_items (
  household_id text not null,
  item_id text not null,
  payload text not null,
  removed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (household_id, item_id)
);

create index if not exists household_plan_house_idx on household_plan_items (household_id);
