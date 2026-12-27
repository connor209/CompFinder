-- 052: Last Comp's market pages.
--
-- market_snapshots: one row a day, everything the boards show, worked out by
--   scripts/build-market.mjs (GitHub Actions → Build the market pages). Kept,
--   so a post made on a Tuesday still links to Tuesday's numbers.
-- market_cards: one row a card with its price in pence, its artist and era,
--   and how it has moved. Rewritten nightly.
--
-- Both are readable by anyone and writable only with the service-role key.
-- Safe to run twice.

create table if not exists public.market_snapshots (
  as_of date primary key,
  payload jsonb not null,
  built_at timestamptz not null default now()
);
alter table public.market_snapshots enable row level security;
drop policy if exists "Market snapshots are readable" on public.market_snapshots;
create policy "Market snapshots are readable" on public.market_snapshots for select using (true);
grant select on public.market_snapshots to anon, authenticated;

create table if not exists public.market_cards (
  cardmarket_id bigint primary key,
  q text not null,                  -- the card page's own query string
  name text not null,
  number text,
  set_name text,
  set_slug text,
  rarity text,
  image text,
  artist text,
  artist_slug text,
  lane text,                        -- vintage | mid-era | modern
  released date,
  pence integer not null,
  low_pence integer,
  week_pct numeric(8,4),            -- null when the move wasn't believable
  month_pct numeric(8,4),
  quarter_pct numeric(8,4),
  as_of date not null
);
create index if not exists market_cards_artist_idx on public.market_cards (artist_slug, pence desc);
create index if not exists market_cards_set_idx on public.market_cards (set_slug, pence desc);
create index if not exists market_cards_lane_idx on public.market_cards (lane, pence desc);
create index if not exists market_cards_pence_idx on public.market_cards (pence desc);
alter table public.market_cards enable row level security;
drop policy if exists "Market cards are readable" on public.market_cards;
create policy "Market cards are readable" on public.market_cards for select using (true);
grant select on public.market_cards to anon, authenticated;

notify pgrst, 'reload schema';

-- Supabase no longer grants new tables to its own server key by default.
grant select, insert, update, delete on public.market_snapshots, public.market_cards to service_role;

-- The market pages are worked out from price history, and 017 and 019 left the
-- two clean-up functions callable by anybody holding the public key, which is
-- in every visitor's browser. One call could delete six days in every
-- seven. Only the server
-- calls them, always with the service-role key.
do $$
declare f text;
begin
  foreach f in array array['public.prune_price_history(integer)', 'public.prune_public_price_page()'] loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon, authenticated', f);
      execute format('grant execute on function %s to service_role', f);
    end if;
  end loop;
end $$;
