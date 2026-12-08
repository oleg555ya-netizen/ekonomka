create table if not exists smartcart_docs (
  user_id text primary key,
  state text not null,
  updated_at timestamptz not null default now()
);
