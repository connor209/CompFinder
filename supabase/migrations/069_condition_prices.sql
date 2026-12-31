-- 069: near mint and played prices, and what accepted Best Offers really went for (Last Comp).
--
-- condition_prices: one row a card. What it sells for near mint and played, off the
--   condition UK sellers pick from eBay's own list, over 90 days. A side is null
--   where fewer than three sold. nm_used and played_used are the sales behind each.
-- offer_prices: eBay's sold search gives an accepted Best Offer at the ASKING price.
--   One row a sale we have since found the accepted price of, without postage.
--   No buyer, no seller, no title.
--
-- Filled by scripts/price-conditions.mjs, a few cards each morning, which looks
-- nothing up until this has been run. Safe to run twice.

create table if not exists public.condition_prices (
  card_id bigint primary key,       -- Cardmarket's product id, as in sold_cards
  q text not null,                  -- the search its card page is priced from
  nm_pence integer check (nm_pence > 0),
  nm_used integer not null default 0,
  played_pence integer check (played_pence > 0),
  played_used integer not null default 0,
  looked_at timestamptz not null
);
create index if not exists condition_prices_q_idx on public.condition_prices (q);

create table if not exists public.offer_prices (
  item_id text not null,            -- eBay's item number
  sold_on date not null,
  asked_pence integer not null check (asked_pence > 0),
  pence integer not null check (pence > 0 and pence <= asked_pence),
  found_at timestamptz not null default now(),
  primary key (item_id, sold_on)
);

-- Only the server's own key reads or writes these.
alter table public.condition_prices enable row level security;
alter table public.offer_prices enable row level security;
revoke all on public.condition_prices, public.offer_prices from anon, authenticated;
grant select, insert, update, delete on public.condition_prices, public.offer_prices to service_role;

notify pgrst, 'reload schema';
