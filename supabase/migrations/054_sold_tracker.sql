-- 054: eBay UK sold prices for Last Comp's most valuable cards, kept over time.
--
-- sold_cards: one row a card we track: its latest eBay price, how fast it
--   sells and when it was last looked up.
-- sold_sales: one row a counted sale. What a card sold for on a given day is
--   worked out from these, so a card looked up once a week still has a daily
--   history. No buyer, no seller, no title.
--
-- Filled each morning by scripts/track-sold.mjs. Until this has been run that
-- job stops before spending a single SoldComps request.
--
-- Needs 053. Safe to run twice.

create table if not exists public.sold_cards (
  id bigint primary key,            -- Cardmarket's product id, as in post_items
  q text not null,                  -- the search it was priced from
  pence integer,                    -- what the card page would say; null: too few sales
  used integer not null default 0,
  uk_pence integer,                 -- UK sellers alone
  uk_used integer not null default 0,
  psa10_pence integer,
  psa10_used integer not null default 0,
  sales_week numeric(8,2) not null default 0, -- counted sales a week, all sellers
  looked_at timestamptz not null
);
create index if not exists sold_cards_looked_idx on public.sold_cards (looked_at);

create table if not exists public.sold_sales (
  card_id bigint not null references public.sold_cards (id) on delete cascade,
  item_id text not null,            -- eBay's item number
  sold_on date not null,
  pence integer not null,           -- with postage, as the price counts it
  uk boolean not null,              -- sold by a UK seller
  primary key (card_id, item_id, sold_on)
);
create index if not exists sold_sales_day_idx on public.sold_sales (card_id, sold_on desc);

-- Only the server's own key reads or writes these.
alter table public.sold_cards enable row level security;
alter table public.sold_sales enable row level security;
revoke all on public.sold_cards, public.sold_sales from anon, authenticated;
grant select, insert, update, delete on public.sold_cards, public.sold_sales to service_role;

notify pgrst, 'reload schema';
