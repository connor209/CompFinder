-- 068: graded sales, kept instead of thrown away (Last Comp).
--
-- Every price search brings back slabs as well as raw cards. The price leaves
-- them out, and until now nothing remembered them.
--
-- slab_sales: one row a graded sale of a card we could name: which company, which
--   grade, what it went for and when. company or grade is null where the seller
--   didn't say. `special` is a step above a plain 10: Pristine, Black Label.
--   No buyer, no seller, no title.
-- slab_prices: what each grade of each card has sold for in the last 90 days,
--   worked out from slab_sales whenever it is read.
--
-- Filled each morning by scripts/keep-slabs.mjs off searches already saved, so it
-- costs no lookups. Until this is run that job says so and stops. Safe to run twice.

create table if not exists public.slab_sales (
  card_id bigint not null,          -- Cardmarket's product id, as in post_items
  printing text not null default 'plain',
  item_id text not null,            -- eBay's item number
  sold_on date not null,
  company text,
  grade numeric(3,1) check (grade between 1 and 10),
  special boolean not null default false,
  first boolean not null default false, -- the title says 1st Edition
  pence integer not null check (pence > 0), -- with postage
  uk boolean not null,              -- sold by a UK seller
  primary key (card_id, printing, item_id, sold_on)
);
create index if not exists slab_sales_day_idx on public.slab_sales (sold_on desc);

create or replace view public.slab_prices with (security_invoker = on) as
select card_id, printing, company, grade, special, first,
  count(*)::int as used,
  round(percentile_cont(0.5) within group (order by pence))::int as pence,
  (count(*) filter (where uk))::int as uk_used,
  round(percentile_cont(0.5) within group (order by pence) filter (where uk))::int as uk_pence,
  max(sold_on) as last_sold
from public.slab_sales
where sold_on >= current_date - 90 and company is not null and grade is not null
group by card_id, printing, company, grade, special, first;

-- Only the server's own key reads or writes these.
alter table public.slab_sales enable row level security;
revoke all on public.slab_sales, public.slab_prices from anon, authenticated;
grant select, insert, update, delete on public.slab_sales to service_role;
grant select on public.slab_prices to service_role;

notify pgrst, 'reload schema';
