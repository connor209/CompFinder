-- 053: everything a Last Comp post can be made of, and the posts themselves.
--
-- post_items: one row per thing with a Cardmarket price: English cards,
--   Japanese cards and sealed products. Rewritten nightly by
--   scripts/build-post-items.mjs. Also what /sealed, /japanese and /item read.
-- post_facets: the lists the Studio's menus offer (sets, artists, kinds).
-- studio_posts: posts saved in the Studio. No policy, so only the server's
--   service-role key can read or write one; the page at /p/<code> serves it.
--
-- Needs 052. Safe to run twice.

create table if not exists public.post_items (
  id bigint primary key,            -- Cardmarket's product id
  kind text not null check (kind in ('card', 'sealed')),
  lang text not null default 'en',  -- en | ja
  q text,                           -- the card page's query, for English cards only
  name text not null,
  number text,
  set_name text,
  set_slug text,
  lane text,                        -- vintage | mid-era | modern
  released date,
  rarity text,
  card_type text,                   -- pokemon | supporter | trainer | energy
  sealed_type text,                 -- elite-trainer-box | booster-box | ...
  artist text,
  artist_slug text,
  image text,                       -- null until we have a picture of this thing
  pence integer not null,
  low_pence integer,
  week_pct numeric(8,4),
  month_pct numeric(8,4),
  quarter_pct numeric(8,4),
  as_of date not null
);
create index if not exists post_items_pence_idx on public.post_items (kind, lang, pence desc);
create index if not exists post_items_set_idx on public.post_items (set_slug, pence desc);
create index if not exists post_items_artist_idx on public.post_items (artist_slug, pence desc);
alter table public.post_items enable row level security;
drop policy if exists "Post items are readable" on public.post_items;
create policy "Post items are readable" on public.post_items for select using (true);
grant select on public.post_items to anon, authenticated;

create table if not exists public.post_facets (
  id integer primary key,           -- always 1
  payload jsonb not null,
  as_of date not null
);
alter table public.post_facets enable row level security;
drop policy if exists "Post facets are readable" on public.post_facets;
create policy "Post facets are readable" on public.post_facets for select using (true);
grant select on public.post_facets to anon, authenticated;

create table if not exists public.studio_posts (
  code text primary key,            -- the end of lastcomp.co.uk/p/<code>
  payload jsonb not null,           -- title, look and items, prices as they stood
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_posts_created_idx on public.studio_posts (created_at desc);
alter table public.studio_posts enable row level security;
revoke all on public.studio_posts from anon, authenticated;

notify pgrst, 'reload schema';

-- Supabase no longer grants new tables to its own server key by default.
grant select, insert, update, delete on public.post_items, public.post_facets, public.studio_posts to service_role;
