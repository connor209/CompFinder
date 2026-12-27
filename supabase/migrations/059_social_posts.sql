-- 059: the daily posts waiting to be approved, and what became of each.
--
-- One row a post. Nothing is published unless its row says approved, and only a
-- press in our own Telegram chat makes it say that. `rev` changes whenever a
-- post is drawn again, so a button under yesterday's picture can't approve
-- today's. `results` says which platforms have it, so a retry never posts twice.
--
-- The bucket is public because Instagram only takes a picture from an open
-- address. The folder name is random until the post goes out.
--
-- Until this has been run the posts are still drawn, but none can be approved.
-- Needs 058. Safe to run twice.

create table if not exists public.social_posts (
  day date not null,
  slot text not null check (slot in ('answer', 'comp', 'top', 'movers', 'video', 'quiz')),
  rev text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'held', 'posting', 'posted', 'failed')),
  caption text not null default '',
  files jsonb not null default '[]'::jsonb,
  why text,                         -- why it was held, or what went wrong
  due_at timestamptz not null,      -- when it goes out
  until_at timestamptz not null,    -- too late after this
  results jsonb not null default '{}'::jsonb,
  decided_at timestamptz,
  nudged_at timestamptz,
  posted_at timestamptz,
  primary key (day, slot)
);

-- Only the server's own key reads or writes this.
alter table public.social_posts enable row level security;
revoke all on public.social_posts from anon, authenticated;
grant select, insert, update, delete on public.social_posts to service_role;

insert into storage.buckets (id, name, public) values ('social-posts', 'social-posts', true) on conflict (id) do nothing;

notify pgrst, 'reload schema';
