-- 064: lets the daily posts include the explainers, one a day until each of
-- the seven has had its turn.
--
-- Until this has been run the other posts carry on as they are, and Telegram
-- says this one is waiting for it. Needs 059. Safe to run twice, and does what
-- 063 did as well.

alter table public.social_posts drop constraint if exists social_posts_slot_check;
alter table public.social_posts add constraint social_posts_slot_check
  check (slot in ('answer', 'comp', 'top', 'movers', 'video', 'guess', 'quiz', 'explainer'));

notify pgrst, 'reload schema';
