# Launching Last Comp's market pages and Studio

Do these in order. The whole thing was rehearsed on 2026-12-27 against a local copy of the
database with real cards and prices and a made-up price history. Nothing has been run on the
live database.

Best started after 06:00 UK time, once the night's price pull has finished.

## 1. See what the database already has

GitHub → Actions → **Which migrations are applied?** → Run workflow, on this branch.

- **Look for:** 015, 017, 019, 021, 022 and 043 say applied. 052 and 053 say not applied.
- If one of the first six is missing, run its file first. 043 matters most: without it every
  euro price is turned into pounds at a guessed £0.85.
- "Price history" should show at least 8 days, or there are no weekly moves. Monthly moves need
  about 30 days and three-month ones about 90. Until then those boards are short or missing.
- **Undo:** nothing to undo. It only reads.

## 2. Run the two new migrations

Supabase → SQL Editor. Paste all of `supabase/migrations/052_market.sql`, Run. Then
`053_post_items.sql`, Run. Both can be run twice.

052 also closes a hole that is probably open on the live database now: anybody with the public
key could call the clean-up functions and delete the price history. It is worth running today
even if the rest waits.

- **Look for:** "Success". Then run this. Every `anon` must be false:

  ```sql
  select 'prune history' as what, has_function_privilege('anon', 'public.prune_price_history(integer)', 'execute') as anon
  union all select 'prune cache', has_function_privilege('anon', 'public.prune_public_price_page()', 'execute')
  union all select 'read saved posts', has_table_privilege('anon', 'public.studio_posts', 'select');
  ```

- **Undo:** this deletes any saved posts too. Leave the clean-up functions closed.

  ```sql
  drop table if exists public.studio_posts, public.post_facets, public.post_items,
    public.market_cards, public.market_snapshots;
  ```

## 3. Set the Studio password

Vercel → **compfinder-public** (not comp-finder) → Settings → Environment Variables →
`STUDIO_PASSWORD`, Production, eight characters or more. Do this before the merge, because a
running site doesn't pick up a new one.

- **Undo:** delete it and redeploy. With none set, nobody can get in.

## 4. Merge

The Action that fills the tables can't be run until its file is on `main`, so the site goes out
before its data. That is fine: the market pages say they aren't ready.

- **Look for:** both Vercel builds green. `/` shows the search heading and no chart.
  `/market` says the figures aren't ready yet. A card page still shows a price.
- **Undo:** Vercel → compfinder-public → Deployments → the one before → Instant Rollback. Then
  revert the merge on GitHub, or the next merge brings it back.

## 5. Build the figures, dry run first

GitHub → Actions → **Build the market pages** → Run workflow. Leave "dry run" ticked.

- **Look for:** in the run's summary, about 8,000 cards in the market half , and no line starting
  "warning" or "error". The first dry run only covers the market half: the second works from the
  cards the first one saves, so it says there is nothing to try yet.
- **Undo:** nothing was saved.

Run it again with "dry run" **unticked**.

- **Look for:** "Saved ... cards and the ... snapshot." and "Saved ... items" (about 19,000).
  The second half reads about 690 lists of pictures, so allow 10 to 15 minutes. If it stops half way, run it again. It picks itself up.
- **Undo:** the site goes back to "not ready" within about 20 minutes. Saved posts stay.

  ```sql
  truncate public.market_snapshots, public.market_cards, public.post_items, public.post_facets;
  ```

From then on it runs itself at 05:20 UTC every day.

## 6. Clear the "not ready" pages

Vercel → compfinder-public → Deployments → the newest → **Redeploy**, with "use existing build
cache" unticked. Without this the market pages take up to 20 minutes to catch up, and the
sitemap up to six hours.

- **Look for:** `/` has the card chart. `/market`, `/market/movers`, `/market/artists`,
  `/sealed`, `/japanese` and `/pokemon` have cards on them. `/sitemap.xml` contains `/market/artists`.
- **Undo:** Instant Rollback, as in step 4.

## 7. Read the first boards before anybody else does

This is the step the rehearsal couldn't do, because its price history was made up.

- Open `/market/movers` and `/market/sleepers`. Check the top five each way against Cardmarket.
  A big move on a cheap card is the one to doubt.
- Open `/grading`. It lists a card only when its saved sales are good enough, so it may say there
  aren't enough yet. If it does, leave it or take its tab out of `app/market/parts.js`.
- Open "Moves we don't believe" on `/`. If a move you know is real is there, the rules are too
  strict. If junk is on the boards, they are too loose. Both are in
  `apps/public/lib/market/signals.js`.
- **Undo:** nothing has been posted yet. To hide a bad day:
  `delete from public.market_snapshots where as_of = 'YYYY-MM-DD';`. The pages use the day before,
  or say "not ready" if there isn't one.

## 8. Make one post

Go to `/studio`, sign in, make a list, save it, and open its `/p/` address on a phone. Ten
sign-ins in an hour from one connection locks that connection out until the hour is up.

- **Look for:** the picture matches the list, and "Find on eBay" opens the right card.
- **Undo:** Delete, on the post in the Studio.

## 9. Turn the feed on last

Point the scheduler at `https://www.lastcomp.co.uk/posts.xml` only when you're happy with a few
days of boards. It carries three posts a day, each appearing at its UK time, plus any Studio post
given a time.

- **Undo:** disconnect the feed in the scheduler. Posts already sent have to be deleted there.

## The morning after

- Actions: the 05:20 run is green and says today's date.
- If it refused to save because there were too few cards, the night's price pull only half
  finished. Yesterday's figures stay up. Run the price sync in the app, then this Action again.
- The app also trims old price history each night, and on a big table that can time out without
  saying so. It should leave one day a week once prices are 120 days old. This counts the days it
  should have removed:

  ```sql
  select count(distinct as_of) - count(distinct date_trunc('week', as_of)) as extra_days
  from public.cm_price_history where as_of < current_date - 130;
  ```

  Anything but 0 means it isn't keeping up. The market pages still work; the table just grows.
