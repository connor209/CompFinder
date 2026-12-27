-- 061: the morning message.
--
-- job_reports: one row a job a day, written when it finishes, so the morning
--   message can say what ran, what didn't and why. It also stops that message
--   going out twice, and holds the one-off key the app's order count asks for.
--   Rows are dropped after 60 days.
-- job_timer_health(): what GitHub last said to the timer from 060, and the day
--   its key runs out. Never the key itself.
--
-- Needs 060. Only the server's own key can use either. Safe to run twice.

create table if not exists public.job_reports (
  job text not null,
  day date not null,                -- the date in London
  ok boolean not null,
  note text,                        -- what went wrong, in words
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now(),
  primary key (job, day)
);
alter table public.job_reports enable row level security;
revoke all on public.job_reports from anon, authenticated;
grant select, insert, update, delete on public.job_reports to service_role;

-- What the message reads. Harmless where the key already has it.
grant select on public.ebay_sales, public.ebay_accounts, public.listing_costs, public.stack_cards, public.profiles to service_role;

create or replace function public.job_timer_health() returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'key', exists (select 1 from vault.secrets where name = 'github_timer'),
    'status', r.status_code,
    'at', r.created,
    'expires', (select h.value from jsonb_each_text(coalesce(r.headers, '{}'::jsonb)) h where lower(h.key) = 'github-authentication-token-expiration'))
  from (select 1) one
  left join lateral (
    select status_code, created, headers from net._http_response
    where exists (select 1 from jsonb_object_keys(coalesce(headers, '{}'::jsonb)) k where lower(k) = 'x-github-request-id')
    order by created desc limit 1) r on true
$$;
revoke all on function public.job_timer_health() from public, anon, authenticated;
grant execute on function public.job_timer_health() to service_role;

-- 7am in London is 06:00 UTC in summer and 07:00 in winter. Both ask; the job
-- waits for 7 and only ever sends one.
select cron.schedule('morning', '0 6,7 * * *', $$select private.start_job('morning.yml', '{"now":"false"}')$$);

notify pgrst, 'reload schema';
