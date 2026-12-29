-- 067: eBay UK prices for every printing of a card (Last Comp), from searches a
-- dozen cards share.
--
-- swept_prices: the latest price of one card in one printing: the ordinary copy,
--   the reverse holo, a Poke Ball or Master Ball pattern and so on. sold_cards
--   (054) stays the price of the ordinary copy the tracker looks up by itself.
-- swept_sales: the counted UK sales behind them, so that a card selling slowly
--   can build up to a price over several sweeps. No buyer, no seller, no title.
--
-- Filled by scripts/sweep-set.mjs --save, which looks nothing up until this has
-- been run. No page reads either yet. Safe to run twice.

create table if not exists public.swept_prices (
  card_id bigint not null,          -- Cardmarket's product id, as in post_items
  printing text not null check (printing in ('plain', 'reverse', 'energy', 'cosmos', 'pokeball', 'masterball', 'ball')),
  pence integer not null check (pence > 0),
  used integer not null check (used > 0), -- UK sales behind it
  looked_at timestamptz not null,
  primary key (card_id, printing)
);

create table if not exists public.swept_sales (
  card_id bigint not null,
  printing text not null,
  item_id text not null,            -- eBay's item number
  sold_on date not null,
  pence integer not null,           -- with postage, as the price counts it
  primary key (card_id, printing, item_id, sold_on)
);

-- Only the server's own key reads or writes these.
alter table public.swept_prices enable row level security;
alter table public.swept_sales enable row level security;
revoke all on public.swept_prices, public.swept_sales from anon, authenticated;
grant select, insert, update, delete on public.swept_prices, public.swept_sales to service_role;

notify pgrst, 'reload schema';
