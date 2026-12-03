create table public.secret_santa_exchanges (
  id text primary key,
  revision integer not null default 0 check (revision >= 0),
  data jsonb not null check (jsonb_typeof(data) = 'object')
);
alter table public.secret_santa_exchanges enable row level security;
revoke all on public.secret_santa_exchanges from public, anon, authenticated;
grant select, insert, update on public.secret_santa_exchanges to service_role;
