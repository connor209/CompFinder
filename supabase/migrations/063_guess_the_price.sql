-- 063: lets the daily posts include Guess the price, the Reel with its answer
-- at the end.
--
-- Until this has been run the other posts carry on as they are, and Telegram
-- says this one is waiting for it. Needs 059. Safe to run twice.

alter table public.social_posts drop constraint if exists social_posts_slot_check;
alter table public.social_posts add constraint social_posts_slot_check
  check (slot in ('answer', 'comp', 'top', 'movers', 'video', 'guess', 'quiz'));

notify pgrst, 'reload schema';
