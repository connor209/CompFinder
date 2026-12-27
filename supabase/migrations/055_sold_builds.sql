-- 055: price builds. What the sold tracker's daily lookups are spent on,
-- chosen in Last Comp's Studio.
--
-- sold_builds: one row a build: eras and sets, a lowest price, once or weekly.
-- sold_cards.tried_at: when a lookup last failed, so a card eBay won't answer
--   for waits a few days instead of using up a request every morning.
--
-- Starts with the first build: Scarlet & Violet and Mega Evolution at £5 and
-- over, weekly. Only when there are none, so running this twice adds nothing.
-- Needs 054.

create table if not exists public.sold_builds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  eras text[] not null default '{}',  -- a new set joins its era's builds by itself
  sets text[] not null default '{}',  -- set_slug, as in post_items
  min_pence integer not null check (min_pence >= 100),
  repeat text not null check (repeat in ('once', 'weekly')),
  paused boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.sold_builds enable row level security;
revoke all on public.sold_builds from anon, authenticated;
grant select, insert, update, delete on public.sold_builds to service_role;

alter table public.sold_cards add column if not exists tried_at timestamptz;
alter table public.sold_cards alter column looked_at drop not null;

insert into public.sold_builds (name, eras, min_pence, repeat)
select 'Scarlet & Violet and Mega Evolution', '{sv,mega}', 500, 'weekly'
where not exists (select 1 from public.sold_builds);

notify pgrst, 'reload schema';
