-- 066: auto mode for the daily posts. It starts OFF, and running this doesn't
-- turn it on: only "auto on" in our own Telegram chat, then a press, does that.
--
-- social_auto: one row, the switch. `chat` is a code made from our chat's ID by
--   the posting job, never the ID itself, and is how the site knows a message
--   came from our chat. `why` is what switched it off.
-- social_posts.shown_rev, shown_at: which drawing Telegram took, and when.
--   Auto mode only sends the drawing you were shown.
-- social_posts.trouble: held, rejected or failed at some point that day, kept
--   when the post is drawn again. Auto mode never sends one of those.
--
-- Until this has been run auto mode is off and every post waits for Approve.
-- Needs 059. Safe to run twice: a second run leaves the switch as it is.

create table if not exists public.social_auto (
  id integer primary key default 1 check (id = 1),
  is_on boolean not null default false,
  changed_at timestamptz not null default now(),
  why text,
  chat text
);
insert into public.social_auto (id) values (1) on conflict (id) do nothing;

-- Only the server's own key reads or writes this.
alter table public.social_auto enable row level security;
revoke all on public.social_auto from anon, authenticated;
grant select, insert, update, delete on public.social_auto to service_role;

alter table public.social_posts add column if not exists shown_rev text;
alter table public.social_posts add column if not exists shown_at timestamptz;
alter table public.social_posts add column if not exists trouble text;

notify pgrst, 'reload schema';
