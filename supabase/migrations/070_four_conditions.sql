-- 070: a price for each of eBay's four conditions (Last Comp).
--
-- 069 kept near mint and "played", which was three of eBay's conditions as one.
-- Now lightly, moderately and heavily played each have their own price, or none
-- where fewer than three sold, and every condition has the day its last one sold.
-- hp_used is null on a row from before this, which is how the job and the pages
-- know the three were never told apart there.
--
-- played_pence and played_used are left where they are and nothing reads them.
-- Adds columns only, and is safe to run twice.

alter table public.condition_prices
  add column if not exists nm_last date,
  add column if not exists lp_pence integer check (lp_pence > 0),
  add column if not exists lp_used integer,
  add column if not exists lp_last date,
  add column if not exists mp_pence integer check (mp_pence > 0),
  add column if not exists mp_used integer,
  add column if not exists mp_last date,
  add column if not exists hp_pence integer check (hp_pence > 0),
  add column if not exists hp_used integer,
  add column if not exists hp_last date;

notify pgrst, 'reload schema';
