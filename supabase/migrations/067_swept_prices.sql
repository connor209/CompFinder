-- 067: eBay UK prices for every printing of a card (Last Comp), from searches a
-- dozen cards share.
--
-- swept_prices: the latest price of one card in one printing: the ordinary copy,
--   the reverse holo, a Poke Ball or Master Ball pattern and so on. sold_cards
--   (054) stays the price of the ordinary copy the tracker looks up by itself.
-- swept_sales: the counted UK sales behind them, so that a card selling slowly
--   can build up to a price over several sweeps. No buyer, no seller, no title.
--
-- swept_gauges: what "pick your card" lists charge for a kind of card in a set, for
--   cards with too few sales of their own. A guide, never a card's price.
-- sweep_runs: which part of which set was looked up when, and what it cost, so the
--   morning job knows what is due and the tracker knows what is left of the day.
--
-- Filled by scripts/sweep-set.mjs --save, which looks nothing up until this has
-- been run. Set and card pages read them on the server. Safe to run twice.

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

create table if not exists public.swept_gauges (
  set_name text not null,           -- as Cardmarket spells it, as in card_catalog
  printing text not null check (printing in ('plain', 'reverse', 'pokeball', 'masterball')),
  low_pence integer not null check (low_pence > 0),
  high_pence integer not null check (high_pence >= low_pence),
  lists integer not null,           -- listings behind it
  looked_at timestamptz not null,
  primary key (set_name, printing)
);

create table if not exists public.sweep_runs (
  id bigint generated always as identity primary key,
  set_name text not null,
  pass text not null,
  lookups integer not null default 0, -- SoldComps requests it used
  failed integer not null default 0,  -- searches that never answered
  done_at timestamptz not null default now()
);
create index if not exists sweep_runs_done_idx on public.sweep_runs (done_at desc);

-- Only the server's own key reads or writes these.
alter table public.swept_prices enable row level security;
alter table public.swept_sales enable row level security;
alter table public.swept_gauges enable row level security;
alter table public.sweep_runs enable row level security;
revoke all on public.swept_prices, public.swept_sales, public.swept_gauges, public.sweep_runs from anon, authenticated;
grant select, insert, update, delete on public.swept_prices, public.swept_sales, public.swept_gauges, public.sweep_runs to service_role;

notify pgrst, 'reload schema';
