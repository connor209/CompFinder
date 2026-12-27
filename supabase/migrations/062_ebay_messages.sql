-- 062: buyers' eBay messages in Telegram, and replies from it.
--
-- message_links: one row an account: its Telegram bot, the chat it talks to,
--   the saved quick replies, and how the last check went.
-- ebay_messages: which messages have been passed on, by number only. Never the
--   buyer's name or what they wrote. Dropped after 90 days.
-- message_replies: a reply waiting for Send. Its words
--   and the buyer's name are cleared once it's sent or cancelled.
-- The timer asks the app to look every 3 minutes, for accounts with a chat.
--
-- Needs 060 (the timer). Only the server's own key can use any of it.
-- Safe to run twice. Nothing happens until it is set up in the app's Settings.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Whether this eBay connection was allowed messages. Asking for a permission
-- it wasn't given would break every other eBay call, so it has to be known.
alter table public.ebay_accounts add column if not exists message_scope boolean not null default false;

create table if not exists public.message_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  app_url text not null check (app_url ~ '^https://[a-z0-9.-]+$'),
  bot_token text not null,
  bot_name text not null,
  hook_secret text not null unique,   -- proves a call came from Telegram
  check_key text not null unique,     -- proves a call came from the timer
  chat_id bigint,
  pair_code text,
  pair_until timestamptz,
  quick jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),  -- nothing older is passed on
  checked_at timestamptz,
  fails integer not null default 0,
  last_error text
);

create table if not exists public.ebay_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.message_links(user_id) on delete cascade,
  message_id text not null,
  conversation_id text not null,
  received_at timestamptz not null,
  claimed_at timestamptz not null default now(),
  tg_ids bigint[] not null default '{}',
  answered_at timestamptz,
  answered_by text,
  unique (user_id, message_id)
);
create index if not exists ebay_messages_conversation on public.ebay_messages (user_id, conversation_id);

create table if not exists public.message_replies (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.message_links(user_id) on delete cascade,
  message_row bigint not null references public.ebay_messages(id) on delete cascade,
  conversation_id text not null,
  from_msg bigint,                    -- the Telegram message it was typed in
  tg_id bigint,                       -- the preview with Send under it
  buyer text,
  body text,
  status text not null default 'draft' check (status in ('draft','sending','sent','unknown','cancelled')),
  by_name text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (user_id, from_msg)
);

alter table public.message_links enable row level security;
alter table public.ebay_messages enable row level security;
alter table public.message_replies enable row level security;
revoke all on public.message_links, public.ebay_messages, public.message_replies from anon, authenticated;
grant select, insert, update, delete on public.message_links, public.ebay_messages, public.message_replies to service_role;

create or replace function private.check_messages() returns void
language plpgsql security definer set search_path = '' as $$
declare l record;
begin
  for l in select app_url, check_key from public.message_links where chat_id is not null loop
    perform net.http_post(
      url := l.app_url || '/api/messages/check',
      body := '{}'::jsonb,
      headers := jsonb_build_object('Authorization', 'Bearer ' || l.check_key, 'Content-Type', 'application/json'),
      timeout_milliseconds := 55000);
  end loop;
end $$;
revoke all on function private.check_messages() from public, anon, authenticated;

select cron.schedule('ebay-messages', '*/3 * * * *', $$select private.check_messages()$$);

notify pgrst, 'reload schema';
