-- 056: price builds that take only the dearest few cards of each set.
--
-- sold_builds.per_set: 20 means the 20 dearest of each set. Empty: all of them.
-- A build whose eras are {all} covers every set, new ones included.
--
-- Files the second build: the 20 dearest of every set at £5 and over, once.
-- Safe to run twice. Needs 055.

alter table public.sold_builds add column if not exists per_set integer check (per_set > 0);

insert into public.sold_builds (name, eras, min_pence, repeat, per_set)
select 'Top 20 of every set', '{all}', 500, 'once', 20
where not exists (select 1 from public.sold_builds where per_set = 20 and 'all' = any (eras));

notify pgrst, 'reload schema';
