-- 065: how many times each kind of Last Comp page was opened, by day.
--
-- One number per kind of page (card pages, set pages) and one per Studio
-- post's page. Nothing about who opened it: no address, no device, no cookie,
-- and never which card. The morning message in Telegram shows yesterday's.
--
-- Until this has been run nothing is counted and every page works as before.
-- Safe to run twice.

create table if not exists public.page_counts (
  day date not null,
  kind text not null,
  key text not null default '',     -- a post's address, or empty
  opens integer not null default 0,
  primary key (day, kind, key)
);
alter table public.page_counts enable row level security;
revoke all on public.page_counts from anon, authenticated;
grant select, insert, update, delete on public.page_counts to service_role;

create or replace function public.count_page(p_kind text, p_key text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_kind !~ '^[a-z]{2,20}$' then return; end if;
  -- Only posts we made, or made-up addresses would each get a row.
  if p_key <> '' and not exists (select 1 from public.studio_posts where code = p_key) then return; end if;
  insert into public.page_counts as c (day, kind, key, opens)
  values ((now() at time zone 'Europe/London')::date, p_kind, p_key, 1)
  on conflict (day, kind, key) do update set opens = c.opens + 1;
end $$;
revoke all on function public.count_page(text, text) from public, anon, authenticated;
grant execute on function public.count_page(text, text) to service_role;

notify pgrst, 'reload schema';
