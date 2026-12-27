-- 058: what the daily posts said, one row a day.
--
-- payload: the cards, prices and captions exactly as they were posted, and why
--   any post was held. It is how yesterday's Higher or Lower gets the answer to
--   the question it asked, and how a set or a card isn't used again too soon.
--
-- Filled each night by scripts/build-social-day.mjs. Until this has been run
-- that job still draws the pictures, but can't answer yesterday's question or
-- remember what it has used. Needs 054. Safe to run twice.

create table if not exists public.social_days (
  day date primary key,             -- the day it goes out, in London
  payload jsonb not null,
  made_at timestamptz not null default now()
);

-- Only the server's own key reads or writes this.
alter table public.social_days enable row level security;
revoke all on public.social_days from anon, authenticated;
grant select, insert, update, delete on public.social_days to service_role;

notify pgrst, 'reload schema';
