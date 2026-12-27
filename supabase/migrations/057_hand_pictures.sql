-- 057: pictures added by hand, in Last Comp's Studio, for cards and boxes no
-- catalogue has a picture of.
--
-- One row an item: its Cardmarket id, the picture's address, and the picture it
-- had before (usually none), so taking it off puts things back. The morning job
-- reads this, so a picture chosen by hand always beats one it finds.
-- Safe to run twice. Needs 053.

create table if not exists public.hand_pictures (
  id bigint primary key,            -- post_items.id, Cardmarket's product id
  image text not null check (image like 'https://%'),
  was text,
  added_at timestamptz not null default now()
);
alter table public.hand_pictures enable row level security;
revoke all on public.hand_pictures from anon, authenticated;
grant select, insert, update, delete on public.hand_pictures to service_role;

notify pgrst, 'reload schema';
