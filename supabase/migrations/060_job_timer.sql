-- 060: start the daily jobs on time.
--
-- GitHub's own timer starts a job whenever it gets round to it. On this repo the
-- weekly one ran 5 to 16 hours late every week from October to December 2026,
-- and ten-minute ones didn't run at all. A post due at 08:00 can't hang on that.
-- So Postgres keeps the time and asks GitHub to start each job. GitHub's timers
-- stay as a spare: a late one finds the day's work already done.
--
-- Needs a GitHub key that can do one thing, start this repo's jobs. Make it at
-- github.com/settings/personal-access-tokens/new for this repository only, with
-- Actions "Read and write" and nothing else. Then run this once, by itself, and
-- never save the key in a file:
--
--   select vault.create_secret('THE KEY', 'github_timer');
--
-- To change it:  select vault.update_secret((select id from vault.secrets where name = 'github_timer'), 'THE NEW KEY');
-- To see what GitHub said:  select created, status_code, content from net._http_response order by created desc limit 5;
-- Until the key is saved nothing is asked. Safe to run twice. Times are UTC.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Not in public, so nothing on the internet can call it.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.start_job(file text, inputs jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'github_timer';
  if k is null then return; end if;
  perform net.http_post(
    url := 'https://api.github.com/repos/connor209/CompFinder/actions/workflows/' || file || '/dispatches',
    body := jsonb_build_object('ref', 'main', 'inputs', inputs),
    headers := jsonb_build_object('Authorization', 'Bearer ' || trim(k), 'Accept', 'application/vnd.github+json', 'Content-Type', 'application/json', 'User-Agent', 'job-timer'),
    timeout_milliseconds := 15000);
end $$;
revoke all on function private.start_job(text, jsonb) from public, anon, authenticated;

-- Run by hand, two of these only look unless told otherwise.
select cron.schedule('social-day', '0 2 * * *', $$select private.start_job('social-day.yml')$$);
select cron.schedule('market', '20 5 * * *', $$select private.start_job('market.yml', '{"dry_run":"false"}')$$);
select cron.schedule('track-sold', '40 6 * * *', $$select private.start_job('track-sold.yml', '{"dry_run":"false"}')$$);
select cron.schedule('social-publish', '*/10 6-21 * * *', $$select private.start_job('social-publish.yml', '{"connect":"false"}')$$);
