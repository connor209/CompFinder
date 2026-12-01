-- Comp Finder — who is working on which CardUploader job (apps/app/lib/work-claims.js)
--
-- Two people price and grade from CardCropper on two computers, signed in to
-- ONE Comp Finder account, with no shared folder between them. This is the
-- one place both computers can see: opening a job in Grade by eye or Price
-- batches claims it for that stage, the job lists say who has it and how far
-- they have got, and opening a job somebody else has claimed WARNS (never
-- refuses — a claim left open by mistake must not lock the other out).
--
-- One row per job per stage per account. `computer` is what tells the two
-- people apart under one login; `who` is the name CardCropper's grader
-- setting gives, for reading. A claim that has not been touched for a couple
-- of hours reads as stale (decided in the app, not here).
--
-- Named in apps/app/lib/work-claims-store.js only. Run once in the Supabase
-- SQL editor; until it is, CardCropper works exactly as before, just without
-- claims, and says so.

create table if not exists public.work_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_key text not null,
  job_name text,
  stage text not null check (stage in ('grading', 'pricing')),
  state text not null default 'working' check (state in ('working', 'done', 'released')),
  who text,
  computer text not null,
  done_count integer,
  total_count integer,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, job_key, stage)
);

alter table public.work_claims enable row level security;
create policy "own work claims - select" on public.work_claims for select using (auth.uid() = user_id);
create policy "own work claims - insert" on public.work_claims for insert with check (auth.uid() = user_id);
create policy "own work claims - update" on public.work_claims for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

notify pgrst, 'reload schema';
