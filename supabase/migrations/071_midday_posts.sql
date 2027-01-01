-- 071: lets the daily posts include the three that share 13:30 with Movers:
-- Raw, 9 or 10 (grades), What £20 buys (budget) and This or that (pair).
--
-- Until this has been run the other posts carry on as they are, and Telegram
-- says this one is waiting for it. Needs 059. Safe to run twice, and does what
-- 063 and 064 did as well.

alter table public.social_posts drop constraint if exists social_posts_slot_check;
alter table public.social_posts add constraint social_posts_slot_check
  check (slot in ('answer', 'comp', 'top', 'movers', 'grades', 'budget', 'pair', 'video', 'guess', 'quiz', 'explainer'));

notify pgrst, 'reload schema';
