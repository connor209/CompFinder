# CompFinder

Two deployables share one pricing engine. **Say which one you mean before
editing anything** — the words below are the agreed shorthand.

## Naming

| Say this | Means | Vercel project | Who uses it |
|---|---|---|---|
| **the app**, **Pro** | `apps/app` | `comp-finder` | us, daily, for the business |
| **Last Comp**, **the public page** | `apps/public` | `compfinder-public` | anonymous visitors |
| **core** | `packages/core` | — | both of the above |
| **the relay** | `tools/stream-relay` | — | OBS, on the machine running a stream |

The public page is called **Last Comp** as of 2026-08-23 — the Vercel project
and the repo keep the old name, so "CompFinder" in a path is the codebase and
"Last Comp" in copy is the product.

If a request could mean either ("fix the price display", "change the buy
module"), **ask which before editing** rather than guessing. They now contain
similar-looking components that behave differently, so a guess wastes a round
trip and can put a change in the wrong product.

## The rule that matters

**A change to `packages/core` changes both products.** Pricing, comp filtering,
EPN tagging, name cleaning and set matching all live there. Before editing
anything in `packages/core`, say so explicitly and confirm the change is wanted
in the app *and* on the public page — a pricing tweak that suits a batch run can
be wrong for a stranger's one-off lookup.

Nothing in `packages/core` may import React, Next, Supabase, or app code. That
is what keeps it shareable; breaking it breaks both apps.

## Layout

```
packages/core/   pricing · soldcomps · cardname · marketplace · epn · catalog · setmatch
apps/app/        the business tool — eBay OAuth, the lab, inventory, stacks, shows, scan
apps/public/     the free price page — no accounts, shared key, cached
tools/           stream-relay: a local server OBS points at during an eBay Live
                 auction. Not deployed, no dependencies, not a workspace.
                 social: Last Comp's daily posts: picked, drawn, approved in Telegram, then posted. Its README has the rules.
Start Stream…    double-click launchers for the relay, at the root because the
                 point of them is not having to find a folder
supabase/        migrations, shared by both
scripts/build-market.mjs   Last Comp's market pages, built daily by Actions
docs/            research reports; GROWTH_PLAN.md is the current growth plan
                 LAST_COMP_REVIEW.md is the December 2026 review of the public page
                 HOW_PRICING_WORKS.md is the app's pricing in plain English
                 PRICING_RESEARCH.md is where to strengthen it next
```

Run everything from the repo root: `npm run dev` / `npm run build` (the app),
`npm run dev:public` / `npm run build:public` (the public page), `npm run
stream` (the relay, only while streaming).

## Checks

`npm run check` runs seventy-odd table tests, no framework, non-zero exit on failure:

- `scripts/check-language.mjs` — which sets `languageOf` calls English.
- `scripts/check-corebrowser.mjs` — what shared code ships to a BROWSER: a
  grep for regex lookbehind across core and both apps, plus the two rules
  ("60 HP" is a stat, "Reverse Holo" is not "Holo") that the lookbehind-free
  rewrites had to preserve.
- `scripts/check-exclusions.mjs` — which comps the pricing engine excludes,
  and — since the rule inverts when the card being priced is itself a slab, or
  a stamped copy — which card we are holding. The stamped half also pins that
  the search ASKS for the stamp, and the four titles that must not read as one.
- `scripts/check-resolve.mjs` — what the resolver parses and how it ranks.
- `scripts/check-public-price.mjs` — a grep: no charm ladder on the public side.
- `scripts/check-turnstile.mjs` — pass forgery, client binding, expiry, off-switch.
- `scripts/check-liquidity.mjs` — how a capped result set is read, and a grep
  against anyone guessing it from a comp count again.
- `scripts/check-images.mjs` — which picture goes with which card.
- `scripts/check-windows.mjs` — the sold window: one list, read off the URL.
- `scripts/check-listings.mjs` — which live listings may be shown, and which may
  be the hero. Built around the £44.75 Umbreon that shipped.
- `scripts/check-cardquery.mjs` — the query a card is searched by and the cache
  key it hashes to, keys pinned, with a grep against a second derivation.
- `scripts/check-cardpage.mjs` — that a cached card server-renders a price, and
  that everything else falls through to the client.
- `scripts/check-indexing.mjs` — that the door to search engines defaults shut,
  that robots.txt and the page metadata give the same answer, and which card
  URLs are pages for the index at all: a canonical and a `noindex` are
  mutually exclusive and one of them is always emitted.
- `scripts/check-canonical-host.mjs` — the hostname redirect: production
  bounces to the one canonical host, previews and dev are never bounced, and a
  missing `NEXT_PUBLIC_SITE_URL` means no redirect rather than a loop through
  Vercel's apex 308.
- `scripts/check-share.mjs` — the shareable PNGs, card and set: always dated,
  sold figures only, long names cut, the set board ranked and capped, and greps
  against either ever growing an asking price or reaching past the cache.
- `scripts/check-clientboundary.mjs` — that nothing rendering on the server
  CALLS a function out of a `"use client"` module. It builds clean and throws
  at request time, and only once the data has a value to format.
- `scripts/check-epn-tag.mjs` — what an affiliate link reports about itself:
  the sub-IDs, that the slot prefix still selects what it always did, that
  `epn.js` passes them through unrewritten, and a grep against hand-writing
  one at a call site.
- `scripts/check-showstock.mjs` — the show pool and the price that reaches a
  label: the cash ladder as a table, which prices are held back, that a graded
  card starts from our own eBay price while a raw one never does, and that a
  column added by a hand-applied migration degrades instead of breaking.
- `scripts/check-showfilter.mjs` — finding one card in the box: what a query
  looks at, that AB2 sorts before AB11 and an unstickered card sorts last in
  both directions, and — the one that costs cards — that a bulk action only
  ever acts on rows that are on screen.
- `scripts/check-games.mjs` — which game a card of ours is, for the game chips
  on the Show Desk (**★ Recommend show stock**, the away list, the counter and
  the binder): eBay's category, then the title naming the game, then a
  catalogue set name only one game uses. Yu-Gi-Oh is also read off a card code
  carrying its language (LOB-EN001), since most YGO titles name no game; a
  bare code (OP01-013, BT1-001) or a Weiss one (KS/W49-E001) is not it. Every refusal errs to "Unidentified",
  which stays on screen: bare "magic" is not MTG (Magic Cylinder), a one-word
  set is not evidence ("Judgment Dragon"), a shared set name says nothing. And
  that the recommendations are the chosen games THEN the top N, that one chip
  choice reaches all four lists, that a ticked card the chip hides is never
  acted on, and that the binder's two sections still never share a page.
- `scripts/check-showcounter.mjs` — the list turned round to face a customer:
  that the projection is an allow-list rather than a filter, that no private
  value survives it, that a held price asks instead of showing a number, and a
  slice of the render itself checked for desk data or a destructive button.
- `scripts/check-binder.mjs` — the digital binder: that a pocket is an
  allow-list like the counter row, that four copies of one card fold into one
  pocket while four different cards never do, that a page is nine pockets with
  the last one padded, that the eBay stock gets its own pages and never shares
  one with the box, that opening the binder on a wide screen pairs pages
  without renumbering any of them, and — the one that costs you the screen —
  that a mostly vertical drag is a scroll rather than a page turn.
- `scripts/check-panelstate.mjs` — a state setter that was never declared.
  Born from a white screen: the Show Desk shipped calling `setPhoto()` with no
  `useState` behind it, which `next build` compiles, a JSX parse accepts and
  every grep in this repo passes, because it only throws when React renders.
  It also holds the rows that must WRAP — an inline flex row of buttons and a
  fixed-column filter grid both put controls off the side of a phone, with
  nothing to scroll to reach them.
  And a hook's deps array naming a `const` declared further down the same
  component — `[sel]` one line above `useState`, which white-screened the Show
  Desk on 2026-10-10 for the same reason: read during render, invisible to a build.
- `scripts/check-override.mjs` — a price you typed: what counts as one, that
  the recommendation is never edited, that the sticker gate lets yours through,
  and a grep over every path that spends money for a direct read of
  `finalPence`.
- `scripts/check-zeroprice.mjs` — a card nothing priced: that it is written as
  £0.00 rather than left blank, that the engine's own £2.49 floor is never
  confused with it, that `exportGuard()` refuses a list carrying one and names
  the cards, and greps keeping the zero out of `packages/core` and the public
  page. (The eBay upload CSV it guarded went with Bulk pricing.)
- `scripts/check-stackpos.mjs` — where a card physically is: that pulled and
  checked-out cards close the numbering up behind them, and a grep against a
  fourth copy of the rule.
- `scripts/check-stackcheck.mjs` — the stack checker: the walk (✓, not here,
  a later card brought up, ↑ ↓), that a typed SKU is exact ("AB1" never moves
  AB11), that a save writes the slots the stack already held so a card at a
  show keeps its place in the count, that only moved rows are written, and
  that a resumed draft drops what has gone and adds what has arrived.
- `scripts/check-toploader.mjs` — the toploader box: that it never shows a
  position, that no filing plan (Reallocate, Pick a stack, the stream box's
  return) can choose it, that a card's sticker comes out of the box with it —
  only off a checkout that came BACK, never into the stream box — that
  recommended show stock leads with it, and that the pull sheet's pick list
  and pack hand walk it in the same order.
- `scripts/check-showbinder.mjs` — Show Binders: which stacks are binders
  ("Show Binder 2" is, "Binder" and "Show Binders" are not), that a binder's
  code survives a rename and a card's binder SKU (B1-047) never moves, that
  new cards go at the back, that no filing plan picks a binder, and
  that checking one in leaves nothing open — every card is back on sale or
  sold, and only the binder's own show checkouts are touched.
- `scripts/check-piles.mjs` — which pile a pull-sheet card is dealt into: a
  pile is one buyer at one ADDRESS, not one order, so a buyer's separate
  checkouts fold into one envelope, the same buyer to two addresses stays two,
  and an order with no username is never guessed into anybody's pile. And
  packing is one pile at a time: a completed pile's cards leave the hand and
  the rest renumber (what was card 2 is card 1), a quantity-2 line takes two
  numbers, a pile lists top-first, and ticking a card moves the numbers below
  it up at once.
- `scripts/check-packed.mjs` — which orders stay on the pull sheet once eBay
  calls them dispatched: a printed label is not a packed parcel, a failed read
  never puts a week of sent orders back, and a pile completed this deal stays
  on Pack so nothing renumbers.
- `scripts/check-labels.mjs` — the printer's file: the two columns in the
  printer's order, names cut to real label widths, and a workbook built for
  real and read back out of its own bytes.
- `scripts/check-instock.mjs` — whether a card is still ours to sell: that a
  listing at quantity zero is a card that has gone, that a missing quantity is
  not a zero, a grep over the two screens that ask, and that Reconcile never
  offers a card on an order still to dispatch — that card is the pull sheet's
  to pull, and pulled from Reconcile its order lands on Pack unpicked.
- `scripts/check-stockmatch.mjs` — whether a listing of ours is THIS card: that
  the reverse holo and the plain copy are two cards and a slab and a raw copy
  two more, that a SKU match stays exact, that "last priced" is kept per
  printing.
- `scripts/check-recent.mjs` — the cards you looked at: newest first, one row
  per card however it was spelled, capped, and junk from an older build
  dropped rather than drawn.
- `scripts/check-copyqueue.mjs` — one listing, several copies of the card: that
  the copy in the photograph is the copy that goes, that a quantity-2 order is
  two cards at two positions, and that running the reconcile twice does nothing
  the second time.
- `scripts/check-desksetup.mjs` — what the Show Desk says is still to run, and
  mostly what it refuses to say: a probe that fails on venue wifi is never
  reported as a missing migration.
- `scripts/check-deal.mjs` — the basket at the table: that an agreed lot price
  splits back over the cards and sums to the penny, that a card with no price
  cannot be sold, that a failed eBay call never rolls the money back, that a
  listing is ended once rather than hidden then ended, that a checkout already
  resolved elsewhere is refused rather than counted twice, and that a basket
  does not survive the night. Supabase and eBay are both faked.
- `scripts/check-livestream.mjs` — what may be said on a broadcast: that a lot
  is an allow-list carrying no SKU, cost or note; that a price the Show Desk
  would hold back from a sticker is never read out as a figure; that the figure
  is the engine's own rather than the sticker's laddered one; that the relay
  strips a figure off a held lot arriving with one; that four pictures come off
  the listing in the listing's order; and greps keeping the relay from ever
  building a lot itself or binding anything but loopback.
- `scripts/check-storefront.mjs` — the QR on the table: rows stuffed with
  every private value the app knows, run through the real loader against a
  fake service-role client, and the payload searched for each; that every
  read is filtered on the link owner by hand, since RLS is not there to
  catch it; that a switched-off, expired or malformed link serves nothing;
  which set a card is read into and the filters over it; that a visitor's
  wish list follows the CARD when positions move, never totals a card that
  has gone, and never leaves the phone; that a code made on the storefront
  lands on the same card in the desk's binder; and greps for noindex, no-referrer
  and the route staying outside the login wall.
- `scripts/check-showhistory.mjs` — how a show's checkouts add up: a card
  re-packed for day two is one card brought, a card sold off eBay stock is
  takings but never "brought", not-back counts toward sell-through and never
  toward takings, the totals pool cards rather than averaging rates,
  profit is only ever over sales carrying both a price and a cost, a show's
  running costs come off its OWN profit and never another show's, and
  `show_expenses` is named in its store alone.
- `scripts/check-streamstock.mjs` — the eBay Live box: that a checkout with no
  pool is a SHOW checkout, what the recommender offers and what it leaves out
  (already out, sold, unpriced, graded, back inside the cooldown), that a
  spread reaches every price band and a duplicate cap counts what is already
  in the box, that "mew" is not
  Mewtwo, that three unsold airings send a card home and a skipped lot is not
  an airing, that the pull sheet numbers a card where it physically is, and —
  the one that leaks — a grep that every reader of `stock_checkouts` has
  decided about the stream box, so it never reaches the Show Desk, the binder
  or a stranger's phone.

- `scripts/check-listingfilter.mjs` — the game, set, condition, printing and
  asking-price filters on My listings: each read through the module that
  already owns it (the set off the catalogue matcher the pull sheet uses, the
  printing off `printingOf()`), a title with no set or no condition is a
  bucket of its own rather than dropped, and a grep against the screen
  reading either off a title by itself.

- `scripts/check-pagedselect.mjs` — a paged read misses nothing: every page is
  in a total order, so 2,500 rows come back as 2,500 rather than ~1,800 with
  some twice. Born from stack cards landing under the pull sheet's variation
  picks because their page was never read. And a grep that a table not keyed
  on `id` names its own key, since ordering by a missing column reads nothing.

- `scripts/check-listingsync.mjs` — what an eBay listings sync may conclude
  from what it read: a failed page is retried and a refused token is not, and
  ended listings are swept ONLY on a complete read — a listing the moving
  pagination skipped, or an answer with no ActiveList, removes nothing. eBay
  and Supabase are both faked.

- `scripts/check-stackimport.mjs` — Stacks' auto-import, which the nightly
  sync now runs unattended after a successful listings refresh: a failed read
  stops it before it writes (a short `stack_cards` read would re-add the whole
  inventory), a quantity-0 listing is a sold card and never stacked, every
  read names `user_id` because the cron has no RLS behind it, running it twice
  adds nothing, and both callers go through `runStackImport()`.

- `scripts/check-cardmarket.mjs` — the Magic chaos sort, on rows from the
  real files: dividers run A … Z, AA like spreadsheet columns and every load
  starts fresh, a card with no product id still holds its place, the house
  grade table (LP→EX, MP→GD, HP→LP, DMG→PO) and that it is applied from OUR
  grade every time, a sale is matched on product + grade + finish + language
  with no near miss, the same order file twice picks nothing new, the walk is
  divider order and front to back, the TCG PowerTools import file changes
  only the condition column, the check flags our LP listed as Cardmarket LP
  and the 1000 placeholder and keeps DMG apart, the stock list (copies
  folded, locations, both grades, value only from saved prices, unpriced
  counted and sorted last, the filters, the sold view), Tick all, and no
  eBay screen (Reconcile, a filing plan, the nightly import) touches an MTG
  divider.

- `scripts/check-cuinventory.mjs` — CardUploader's variation listings: that
  a CS- SKU names a card and condition (both spellings, with and without the
  `_suffix`, are one key), that the inventory file stacks a card at its User
  SKU and never resurrects a pulled one, that each file refuses the other,
  that an order line takes the copy CardUploader chose before any default
  can, that two lines never share a copy, that a committed line stays done
  on reload instead of taking the next copy, and that Reconcile never calls
  a CardUploader copy "not listed" off its stack SKU.

- `scripts/check-batchcomps.mjs` — `/api/batch-comps`, built around the £50
  Riolu BW33 Cosmos Holo that went out at £2.49: a promo's number is its code
  (BW33, never BW33/101), a promo's comps may say "promo", a base card drops
  every variant's sales and a variant requires its own, "1st Class postage" is
  not 1st Edition, the house rules (p40, postage cap, ladder, condition) as a
  table, CardCropper's port (floors by game, lots that only list names, high
  postage put back, any language, the decision ladder), Cardmarket's bracketed
  printings as variants, the depth-3 search ladder and the language marker a
  non-English card's sales must carry, an unpriced card written 0.00 in the CSV, and greps keeping the
  rules out of core and Quick Search on the same pre-filter.
- `scripts/check-titlecomps.mjs` — `/api/batch-comps`'s title form ({ id,
  title } in, evidence out): what a title parses to, that every fetched sale
  comes back with a reason from the caller's vocabulary, that a failed lookup
  is "timeout" with no rows and never active listings, and one search a title.
- `scripts/check-labcopies.mjs` — the quantity-listing lab (`docs/LAB_COPIES.md`,
  `docs/LISTING_STUDIO.md`): which copy a sale reserves and what the listing
  shows next, a buyer shown a different copy flagged, notifications and the
  sweep touching only listings that changed, templates (the photo promise
  always appended, CardUploader's `/catalog/` database image never a scan),
  the inventory view (filters by set, price range, price against market, 2+
  copies and date added; sorts by set-then-number, natural SKU, condition,
  the gap to market and stack-then-live-position (walk order), a missing value last both ways; facet counts, on-screen
  totals, and a column that says the same on every row hidden), and greps
  that nothing outside the lab reads its tables.
- `scripts/check-labstacks.mjs` — the lab folded into the stacks
  (`docs/LAB_FOLD.md`): a lab copy is a stack card with `lab_listing_id`, in a
  `LAB-<pile>` stack no filing plan may choose; the move is idempotent, adopts
  a card already stacked under the SKU and refuses a pulled or lab one; a lab
  card's position is the stack's live rank. And the rest of the app leaves
  a lab card to the lab: the pull sheet takes the copy the lab RESERVED and
  never guesses an unreserved lab sale, Reconcile never offers one, the Show
  Desk picker never lists one, `checkoutStackCard()` refuses one, and ＋ Deal,
  the stream button and ⤴ Show never appear on a lab listing.
- `scripts/check-labdraft.mjs` — the lab's Add copies working list
  (`lib/lab-draft.js`, `/panel/lab/add`): several exports merge into one list
  (a SKU loaded twice is refused, the list given is never changed), each row's
  status, every bulk edit (one price, sold comps, comps ± %, the .49/.99
  ladder, clear, subtype, leave out) never touching a listed row, only rows
  ticked AND on screen acted on, left-out copies never sent, and the list
  surviving a reload. And languages: a batch is loaded as one language, a
  Japanese card never joins the English row or listing (the key gains the
  language; English keys are unchanged), changing a row's language drops its
  old comps and any price that only came from them, and the house decision —
  not the engine's confidence — decides what is "check first". And the sales
  table (`lib/lab-evidence.js`): every sale found with why, capped without
  cutting a counted one, priced from your picks by house-pricing.js itself.
- `scripts/check-cardmarket-prices.mjs` — Cardmarket's price guide beside our
  prices (`lib/cm-match.js`, `lib/fx.js`, `/api/cardmarket/prices`): a card is
  matched to its Cardmarket product by set name, number and then name (the
  plain Geodude and its Master Ball and Poké Ball patterns are three products
  at 074; a number that matches a different card is refused, never borrowed),
  the figures in pounds at the ECB's daily rate (migration 043, refreshed by
  the nightly price job and Sync now), a reverse holo reads the reverse
  figures, and a grep that nothing which prices a card reads the guide yet.
- `scripts/check-pullsheetread.mjs` — what the pull sheet reads
  (`lib/pullsheet-read.js`): every card still on the shelf, plus only the
  PULLED cards an open line can mention (by SKU, `pulled_line`, CardUploader
  key or lab reservation), never every stack card ever made. Run against a
  fake database, the matcher reaches the same answer for every open line as it
  did over the full read; a missing column falls back to `*` rather than an
  empty shelf; and a failed stack read stops the sheet.
- `scripts/check-cardcosts.mjs` — what a card cost us (`lib/card-costs.js`,
  migration 044): a typed cost, a lot split by price that sums to the lot, a
  lab sale costed from the copy that went (the listing's cost per unit
  otherwise), one unknown unit making the line unknown rather than £0, the
  cost riding on each copy from Add copies and never touching a listed row,
  Inventory's cost plan leaving a copy's existing cost alone unless told,
  and greps that Sales costs through `saleCost()` and both a new listing and
  a join write the costs.
- `scripts/check-cardidentity.mjs` — one identity per card
  (`lib/card-identity.js`, migration 045): the Cardmarket product plus the
  printing, language and grade, never the condition; Reverse Valley is not a
  reverse holo; the same card in the same condition live on two listings is
  flagged and an ended one never is; linking against a fake database puts the
  plain Geodude and its Master Ball pattern on their own products and refuses
  a number that belongs to another card; and greps that the price guide and
  the link read the catalogue through one `catalogRowsForSets()`.

- `scripts/check-feedback.mjs` — 👍 / 👎 on a price (`lib/price-feedback.js`,
  migration 046): a down carries a reason and only a down does, the stored row
  is an allow-list that keeps the comps and their exclusion reasons, a vote on
  an overridden row records the price as SHOWN, the latest vote per card wins,
  the override sentence the export reads back is `overrideNote()`'s own, and
  greps that nothing which prices a card — core, the house rules, Last Comp —
  reads feedback.

- `scripts/check-labbatches.mjs` — Add copies batches (`lib/lab-batches.js`,
  migration 047): a save names the rev it was loaded at and a stale one writes
  NOTHING and says conflict, two batches never touch each other, the batch
  list's counts come off the rows, a URL's batch id is a uuid or nothing, and
  greps that the table is named in one file and the screen reads its batch
  from the URL, puts a conflict to you both ways, and writes the old one-slot
  draft only when batches are unavailable. And the batch grid and steps
  (migration 049): a tile's cover, value and kind off the rows, its stage,
  the grid's search/sort/filters, a batch's settings read back off its rows,
  the step bar's one next action, a database without 049 refused once and
  then saved without the tile columns, the log in words, and greps that the
  grid never reads rows and every lab page carries the one header.

- `scripts/check-pricequeue.mjs` — the pricing queue (`lib/pricing-queue.js`,
  `lib/pricing-worker.js`, migration 048): one worker per account (two claims
  at once, one wins; a live lease is never taken), oldest job first a few
  cards a step, a run that stops at its budget picks up where it left off, a
  cancel mid-step stays cancelled with its answers kept, a refused key fails
  that job and leaves the rest queued, an answer lands on a row only if it is
  newer than what the row has, and greps that the worker and
  `/api/batch-comps` price through one `priceFieldCards`, at `QUEUE_GAP_MS`,
  with the hand-on behind CRON_SECRET.

- `scripts/check-pricerules.mjs` — your rules for a card (`lib/price-rules.js`,
  migration 050): a rule is per CARD (name, number, set, printing, language,
  never the condition) and the server's card and an Add copies row key alike;
  the stamped kind catches every spelling and not "unstamped"; a word in the
  card's own name never trips one ("Staff of Nin"); the house filter leaves a
  breaking sale out as `yourRule` for that card only; applied on screen the
  figure is re-worked by the house rules, a typed price stays, and taking the
  rule off brings back only what it took out; the rule is told to feedback as
  a 👎 with its tags, tallied by the export; and greps that the table is named
  in one store and the route and the worker both pass the rules.

- `scripts/check-clientnav.mjs` — moving around the app without a page load
  (`lib/client-nav.js`): which panel URLs are switched in place and which
  still need the server (a saved run, ?pool, ?import, ?ids, ?wish), which
  clicks are left to the browser, and greps that sections switch with
  `navigate()`, that no stock screen is kept alive, that the lab's screens
  remount on a new URL, that an open batch saves when its screen is left, that
  the panel has a loading state and that the middleware uses `getClaims()`.

- `scripts/check-pricechange.mjs` — a price sent to eBay from either screen
  (`lib/price-change.js`): one drastic-change rule (under a fifth, over five
  times) for My listings and the lab, a second confirm before forcing, and the
  `ebay_price_changes` row the eBay activity screen reverts from.
- `scripts/check-cronauth.mjs` — the three nightly routes go through
  `cronRefusal()` (`lib/cron-auth.js`): an UNSET `CRON_SECRET` refuses
  everyone, never means open.
- `scripts/check-ebaycondition.mjs` — an ungraded card's condition to eBay
  (`lib/ebay-condition.js`): ConditionID 4000 plus descriptor 40001 from every
  listing path, never the descriptor value as the ConditionID, and no Damaged
  grade eBay doesn't have.

- `scripts/check-exceldates.mjs` — a card number Excel made a date: both
  shapes reversed ("Apr-99" is 4/99, and day-first "06-Dec" is 6/12, the DP
  Trainer Kit cards of 2026-11-26), the title mended with it, real numbers and
  codes untouched, and a batch saved before the fix mended when Add copies
  opens it — number, title, key, its wrong-search comps dropped, a typed price
  and a listed row kept.

- `scripts/check-cardcropper-api.mjs` — what CardCropper asks the app for
  (`lib/cardcropper-api.js`): a reprice over picked sales is `evidencePrice()`
  exactly, a rule or vote from CardCropper reaches the feedback store under
  surface `cardcropper` keyed on the card's rule key, and every fields-form
  answer carries `rule_key` from `ruleKeyFor()`.

- `scripts/check-work-claims.mjs` — who is working on which CardUploader job
  (`lib/work-claims.js`, migration 051): only somebody else's live claim
  warns (never your own, a finished one or a stale one), a heartbeat keeps
  the start and a change of hands resets it, one row per job per stage, and
  the table named in its store alone.

- `scripts/check-catalogue.mjs` — new cards for the catalogue
  (`scripts/lib/new-cards.mjs`): which number and set a card gets, mostly the
  refusals (a count that differs, copies added out of order, another
  language's print of the same set, a name or code we hold already), and that
  the job only ever adds.

- `scripts/check-market.mjs` — Last Comp's market section
  (`apps/public/lib/market`): which price moves count and why the rest don't,
  the eras and their index, the boards, sleepers, that a post is dated, fits
  and carries no eBay link, the wishlist and collection (`lib/collection.js`:
  sold beats guide, a slab never takes a raw price, gain only over costed
  cards, a saved file loads back), and greps that none of these pages can
  spend a SoldComps request or send what somebody owns off their device.

- `scripts/check-items.mjs` — Last Comp's sealed and Japanese pages: that they
  say European averages rather than UK sold prices, which of them are for the
  index, that nothing on them can cost a SoldComps request, and that every eBay
  link is tagged.

- `scripts/check-pokemon.mjs` — Last Comp's `/pokemon` pages: which Pokémon a
  card is, mostly the refusals ("mew" is never Mewtwo, Porygon-Z never Porygon,
  a Nidoran with no sex is on neither page, a Spirit Link or a doll is no
  Pokémon), that a Tag Team is on both pages, that every page is linked to from
  six others, that the page and the sitemap ask one function whether it is for
  the index, and that nothing on them can cost a SoldComps request.

- `scripts/check-studio.mjs` — Last Comp's Studio: the browser's prices and
  pictures are never believed, what each kind of post may hold, that a guess
  isn't given away, that a video runs 8 to 15 seconds and only a press loads it, one kind of price per post, every grid fits,
  captions dated and inside X's and Instagram's limits, addresses, every
  Studio route asks for the password and an unset one lets nobody in, and the
  page a post leads to says its eBay links are affiliate links.

- `scripts/check-ukprice.mjs` — whose sales Last Comp's price is made of: UK
  sellers alone from five counted UK sales, everyone under that; that every
  sale is counted or left out exactly once ("Overseas seller"), and that
  grading never sets a UK raw price against worldwide slabs.

- `scripts/check-grading.mjs` — "Is it worth grading?" on Last Comp's card
  pages and `/grading`: the sums as a table, the headline, everything it must
  refuse to say (a grade or a raw price on under three sales, a gap between
  grades, a worse grade dearer than a better one, a blank cost read as free),
  and greps that it makes no request, types out no fee and gives no odds.

- `scripts/check-tracksold.mjs` — the sold tracker: which cards are due, that
  two months of days never pass the daily ceiling, that a price build gets
  round weekly beside everything else, that what it keeps is the
  card page's price and only raw counted sales, and that it spends nothing
  before checking it can save.

- `scripts/check-setboard.mjs` — set pages: ranked on eBay UK sold prices with
  three sales or more, which prices are refused, that a card we can't price is
  named, that a failed read is never a 404, and that nothing there spends a lookup.

- `scripts/check-upcoming.mjs` — a page for a set that isn't out yet
  (`apps/public/lib/upcoming.js`, one entry a set): it sits at the address the set
  keeps, shows no price before release even when cards have sold early, and hands
  over to the ordinary set page by itself.

- `scripts/check-hits.mjs` — wishlist cards reaching your price: UK sold prices
  only, said once, and that "High" is never said beside "a ballpark".

- `scripts/check-play.mjs` — Higher or Lower (`/play`): which cards may be an
  answer, that a pair is 1.25 to 3 times apart and no card comes up twice, that a
  game that has started never changes, the run of days, and greps that it can't
  spend a lookup, carries no eBay link and sends no score anywhere.

- `scripts/check-budget.mjs` — who gets the month's price lookups: a month with
  no visitors and one where they use all of theirs both last, a busy day can't
  take more than its share, not knowing what's left changes nothing, and the
  price route's order (cache, bot check, limit, share, then the money).

- `scripts/check-parse.mjs` — every script and tool at least starts: a merge
  declared one name twice in `update-catalogue.mjs` and the new cards step died
  at 05:20 on 2026-12-28, with every other check green.

- `scripts/check-vercelignore.mjs` — the public page's Vercel ignoreCommand only
  ever exits 0 or 1: a previous SHA missing from the shallow clone means build.

- `scripts/check-social.mjs` — the daily posts (`tools/social`): a post with any
  figure, name or picture missing is held rather than drawn, a price always has
  its pence, the black bar is the last counted sale, a sale we left
  out is never drawn, no counted sales means the post is held, and the video
  runs 20 to 30 seconds and is read back before it goes out. And that Guess the
  price has its card in the first frame and nothing about the answer before its own.

- `scripts/check-socialday.mjs` — which cards the daily posts pick and when they
  refuse: UK sales only, a Top 5 held when a card that could rank has no price
  we trust, no price over 36 hours old at posting time, no "last comp" when two
  sales share the last day, the set rotation, yesterday's question answered with
  its own figures, and tonight's lookups coming out of the tracker's 260.

- `scripts/check-socialqueue.mjs` — approving and posting the daily posts: a
  button only works in our own chat and on the drawing it was sent under, a held
  or posted one can't be approved, a platform that never answered is never tried
  again by itself, one album is one post, and no key ends up in an address or an
  error.

- `scripts/check-autoposts.mjs`: auto mode for the daily posts, run through the
  real posting script against a fake database: off unless the switch can be read
  and says on, every reason a post still waits for a press, what a clean week is,
  that only our own chat can switch it on and only with a press, and that anything
  going wrong switches it off.

- `scripts/check-morning.mjs` — the morning message in Telegram: that a job
  still inside its time is judged on the day before, that the daily posts' own
  lookups never pass for the sold tracker's, that a sale with no cost is never
  profit, that money stays out of a group chat and another account's sales out
  altogether, that something we couldn't read is never "everything ran", that
  the app's order count opens to a fresh key once and gives numbers only, and
  that every timed job tells Telegram when it fails.

- `scripts/check-messages.mjs` — buyers' eBay messages in Telegram, run through
  the real code: nothing reaches a buyer without Send, nothing goes twice, an
  order is never guessed, only the connected chat is listened to, what a buyer
  wrote is never kept, and a connection is never asked for a permission it
  wasn't given.

- `scripts/check-receipts.mjs` — `/receipts`: every result a card's price looked
  at is counted or left out once, half a read is never shown as a total, and it
  spends no lookup.

- `scripts/check-articles.mjs` — Last Comp's articles: none goes up without a writer's
  name, somebody's approval and its day arriving, a draft needs the Studio's password,
  and no eBay link in one.

- `scripts/check-undeclared.mjs` — every name used in Last Comp's code is declared. A build
  passes without one and the page breaks when it draws: the article links nearly took down
  every priced card page that way on 2026-12-30.

- `scripts/check-printings.mjs` — each version of a card on set and card pages: which prices
  show, when a guide stands in, and that it spends no lookup.

- `scripts/check-setcards.mjs` — every card in a set, one line a card, that an average is
  never called a sold price, and that the "i" buttons work by keyboard, hold only spans and
  never hide the ad line.

- `scripts/check-stamped.mjs` — stamped and ordinary copies of one card priced apart: which titles say so,
  that a promo with one version keeps every sale, and that every sale is counted or left out once.

- `scripts/check-conditions.mjs` — a price for each of eBay's four conditions, and
  accepted Best Offers: the exact wording, that fakes and an ignored filter are caught, when a page
  says nothing, and that a sale takes only its own accepted price.

- `scripts/check-slabsales.mjs` — the graded sales we keep: company and grade off real
  titles, mostly the refusals, that only this card's are filed, and that it spends no lookup.

- `scripts/check-bulksold.mjs` — one search shared by a dozen cards of a set
  (`scripts/lib/bulk-sold.mjs`): every card in exactly one search, a sale only ever
  filed under the number it prints, which printing it is off real titles, that UK-only
  searches are ours alone and kept where no page reads them, and that the test saves nothing.

- `scripts/check-versions.mjs` — which card and which version of it an address means, mostly the
  refusals ("Poke Ball 185" is a card, not a pattern), that a version is priced on its own sales,
  and that the picture is up before the price.

- `scripts/check-eras.mjs` — which era a set is in, how sealed has moved in each and when it says
  too few, and that a smooth chart line never passes its own points.

Every case in the first two is a real expansion code or a real sold-listing title. The
false-positive cases matter more than the true ones: each is something a draft
rule wrongly excluded, kept so a later "obvious" widening of a pattern fails
loudly instead of quietly costing good comps. **Run it before touching
`packages/core`.**

## The hero is a minimum, and a minimum has no robustness

Everywhere else on a card page a bad comp is absorbed: the price is a weighted
median and one stray moves it by pennies. **"Buy it today for" is the cheapest
live listing**, so the worst match in the set *is* the answer — in the largest
type on the page, with an affiliate link under it.

That shipped. Umbreon VMAX 215 Evolving Skies, 24 Aug 2026: eight sold comps,
median £837.48, last one £949.95, and a hero reading **£44.75** pointing at a
listing that was not the card.

Two leaks put it there, and both had to close:

- **`dropWrongNumerator` keeps a title with no collector number** — right for
  sold comps, where dropping them loses real evidence and the median absorbs
  the rest; wrong for a minimum, where the unnumbered stray wins by
  construction.
- **Cheap listings that *did* carry 215/203 still weren't the card** (£57.72,
  £85.56 against a £837 median). No amount of name and number matching catches
  those: a title is not evidence about the object.

`apps/public/lib/listings.js` owns both rules — a positive number match for
live listings, then a price floor at **a third** of what the card sells for.
The floor is nothing like the sold-side rule, which drops a low outlier at
median/12: a completed sale is evidence that somebody paid it, an asking price
is evidence of nothing, and the cheap tail of a chase card's listings is where
fakes and wrong printings collect. It only stands where it can — nothing under
£5, nothing on fewer than three comps, and if *every* listing is below it then
the floor is likelier wrong than every seller, so they show.

**The third is not yet measured against a corpus.** `probe-rules.mjs` and the
audit harness are how that gets done, and the number should move if the data
disagrees.

Nothing is dropped quietly: the count is handed back and the page says so.

## Card pages, crawlers, and the budget

`/card/<query>` is a client component that fetches on mount, so what left the
server used to be a spinner — no answer for a crawler on the one surface built
to be crawled, and a SoldComps request per uncached view against a URL space
where any string is a valid page.

The **published set** (`apps/public/lib/published-cards.js`, the 455 chase
cards) is the set we stand behind: server-rendered with a price, listed in the
sitemap, kept warm. `lib/card-page.js` reads the cached price on the server and
seeds the hook with it — **seeding `useState` rather than setting it in an
effect is the point**, since an effect runs in the browser, which was never the
problem. Anything else falls through to the client path unchanged.

**A crawler must never cost a SoldComps request.** `card-page.js` only READS
the cache. Filling it is the warmer's job.

**The buy module stays client-side.** Asking prices are two hours fresh at best
and a cache entry can be a month old, so a server-rendered "buy it today for"
would tag a listing that may have sold days ago.

**Three callers must build the same query string**, or every server-rendered
page misses the cache forever: `queryForCard()` in `lib/card-query.js` (not
`use-card.js` — that file is `"use client"` and the server can't import it) and
`cacheKeyFor()` in `lib/cache-key.js`. The failure is invisible — no wrong
price, just no price, while the warmer keeps writing entries nobody reads.

**The sitemap lists only cards that currently have a price**, because a thin
page submitted in bulk demotes the good ones with it. Card pages carry a
**canonical** to the published spelling: the same card is reachable under every
typo, and without one those compete with each other.

**A page is for the index only if it answers without JavaScript**, and
`cardPageDirectives()` is the one lookup that decides. Either we can name the
published page a URL is a spelling of — canonical, indexable — or we cannot,
and it gets `noindex, follow`. **Never both**: `noindex` beside a canonical
pointing elsewhere is the combination Google calls conflicting, and the
noindex can carry to the target, which here is a page we do stand behind.
Branching on one lookup makes that unrepresentable rather than merely avoided.

The unpublished side is unbounded — every typo, every long-tail card, and
since the grade rides in the URL, every "PSA 10 …" variant of all 455 — and
none of it server-renders anything, so a crawler gets the spinner. The sitemap
always refused to submit those; the pages themselves stayed indexable if found
any other way, which is the same split as robots.txt disagreeing with the
metadata. The **workings screen is never indexed on any card**, published or
not, for the same reason: it runs entirely on the client. A published card
that is not currently warm stays indexable — the test is the MANIFEST, not the
cache, so a Supabase blip can never noindex the site, and a cache gap on one
of the 455 is not worth spending a slow-to-undo signal on.

**A server component may render a client component; it may not CALL one.**
`gbp` lived in `app/ui.js`, which is `"use client"`, and both `/set/<slug>`
and `/sets` called it while rendering on the server. That throws at request
time — "Attempted to call gbp() from the server" — while building perfectly
clean, and it only reaches the call when a card HAS a price: a cold cache
renders a dash and never invokes it. So the page breaks when the DATA
arrives, not when the code ships, which is why a set page that had been live
for days went down without anyone touching it. The formatter now lives in
`lib/money.js`, ui.js re-exports it for the client screens, and
`check-clientboundary.mjs` greps every server file under `app/`.

(`/sets` and set pages changed on 2026-12-28: see "Set pages rank the set".)

**`/sets` is the only way to browse.** Set pages carried the internal linking
from the day they shipped, but it ran one way only: a card page linked up to
its set, and nothing pointed down. No page listed the sets, the home page
linked to none, and the routes in were a card page or the sitemap — so 92 sets
and 455 cards were unreachable to anyone who didn't already know a card in one.
The hub ranks sets by what their cards come to TOGETHER (`loadAllSets`, one
catalogue read and one chunked cache read for all 455, cached for an hour in
`app/sets/cached-sets.js` and shared with its share image). A set total is
written by `totalGbp` — whole pounds, grouped — because pence on a sum of
forty-eight medians are false precision and "£52341.00" can't be read at a
glance; card prices keep theirs. **Rendered on demand, not prerendered**: an
`export const revalidate` on a page with no dynamic segment makes Next build it
at BUILD time, which made `npm run build:public` demand Supabase credentials.

**Set pages are the internal linking, not just content.** `/set/<name>` lists
every card in a set by value, and each card page links up to its set and across
to six others. Before that, a card page's only outbound link was the home page:
450 URLs each at the end of a dead end, with the sitemap as their sole route
in, which is a poor way to get a site understood — Google leans on internal
links to judge what matters. "Most valuable cards in Prismatic Evolutions" also
carries volume an individual card page never will.

**The sibling window WRAPS from each card's own position**, which is the whole
point rather than a detail: taking the first six of a set would have all 48
Prismatic Evolutions cards linking to the same six pages, so six get every
internal link in the set and forty-two get none. `check-cardpage.mjs` asserts
that every card in a set receives one. The strip is rendered from the manifest
and carries no prices, so it costs no query on the hot path; the prices are on
the set page, one click away, which does the work once for the whole set.

**Indexing is gated on one flag.** `PUBLIC_ALLOW_INDEXING` controls robots.txt
and the pages' `noindex` from `lib/indexing.js`, and defaults to CLOSED — off
is the safe direction, since being wrong that way costs some indexing we didn't
get yet and being wrong the other way costs a domain migration. The condition
that mattered was the domain, and it is live: content indexed against a preview
hostname owes you a migration for pages that had just started to rank.
`NEXT_PUBLIC_SITE_URL` must name a host that actually resolves — a canonical
pointing at a dead host is worse than none, and it must match what Vercel
serves (www, not the apex, which redirects).

```
node scripts/build-cardpages.mjs            # rebuild the published set
node scripts/warm-cardpages.mjs --dry-run   # what needs warming, spends nothing
node scripts/warm-cardpages.mjs --limit 120 # warm the 120 stalest
```

Or **Actions → Warm card pages**. It also runs weekly, and that cadence is a
budget: the plan is 10,000 SoldComps requests a month (Growth, not the 2,000
Starter plan this file used to say), and the sold tracker below spends up to
about 8,000 of it. It fills the same cache, so this run only pays for published
cards the tracker doesn't cover.

## A slab is not the card underneath it

The engine excluded every graded comp, always, on the reasoning that a slab is
a different object at a different price. Right — and it never asked whether the
card *being priced* was one. So a PSA 10 was fetched with "PSA 10" in the
query, came back with a page of the right card in the right slab, and dropped
all of it. What survived was a proxy, a sleeve and a raw copy, and the card
priced at the **£2.49 floor** — while the graded panel on the same screen
showed the PSA 10 tier at £875, worked out from the comps the price had just
thrown away. Nothing on the row said any of it had happened.

`settings.subjectGrade` (from `subjectGradeFrom()`, one definition in
`packages/core/pricing.js`) is what the engine was missing, and the exclusion
**inverts** on it rather than standing down: pricing a slab, the raw copies go
as `rawCopy` and slabs of a different grade go as `otherGrade`.

- **Grades are kept apart; grading companies are pooled.** A PSA 10 goes for
  several times the same card in a PSA 8, so pooling grades swaps one confident
  wrong number for another. PSA over CGC is a real premium but nothing like
  that gap, and splitting on it as well empties most pools. Worth revisiting
  with a corpus; not worth guessing at.
- **Below `gradedMinComps` there is NO price, and never a fall back to the raw
  market.** That fall back is the original fault, and it is silent. The tiers
  still ride along on `rec.graded`, so the screen shows what was found.
- **The subject test is where the blast radius is.** A false positive on a comp
  costs one comp out of forty; one on the subject throws away every comp that
  *is* the card. Hence `NOT_GRADED_PATTERN` — "not graded", "non-graded", "raw"
  — and why `check-exclusions.mjs` pins ACE SPEC, TAG TEAM and "pristine
  condition" as raw a second time on the subject side.
- **Sellers copy the slab's own label**, so "PSA GEM MINT 10" and "PSA NM-MT 8"
  are graded — the label words may sit between the company and the number, and
  the first version read those titles as raw, excluding the best comps on a
  slab's own search as `rawCopy`. Company name required: a companyless "Gem
  Mint 10/10" is a raw card being praised (335 corpus hits, mostly raw), and
  "tag"/"ace" still need the digit directly or "…TAG TEAM Mint 9/10" and One
  Piece's "…Ace Mint 9/10" read as slabs.
- **It costs nothing upstream.** `queryForCard()` is unchanged, so a graded and
  a raw search share one cache entry and one SoldComps call; only the filtering
  differs. On the public page the grade is read from what the visitor TYPED
  (`card.asked`), never from `card.q` — `q` is the canonical string the cache
  key hashes, with the grade already stripped out of it.
- **On the public page the ask rides in the URL**, and `apps/public/lib/
  grade-ask.js` owns it. `asked` covered exactly one of the six routes into a
  card page — free text plus Enter — while the dropdown and the which-one
  picker navigated to the bare canonical string, so tapping the card you meant
  silently swapped "what's the slab worth" for the raw price. `carryGrade()`
  prefixes the normalised ask onto the canonical query ("PSA 10 Umbreon VMAX
  215/203 …"), `stripAsk()` recovers the canonical string for the resolver,
  the handoff guard and the recents dedupe, and `parseQuery()` strips the
  grade before parsing — without that, "PSA 10 Umbreon VMAX 215" parsed as a
  card *named PSA, number 10*. In the URL rather than the handoff because the
  URL survives a reload, a share and the Back button; a handoff is deleted on
  read. A recents row replays the latest ask, still one row per card.

**On the Show Desk a graded sticker starts from what we already ask on eBay**,
rounded to the pound (`stickerRows`, `listed`). The only place a listing price
leads rather than sits beside the suggestion, and scoped to slabs on purpose:
slab sales are thin enough that plenty of cards have none at their grade in
ninety days, and the listing price is a decision already made about that exact
copy with the grade on the label. A raw card is untouched by it — the ladder
and the gate are right there. The sticker box still beats both, and every row
says which of the three it is.

## A required word that can never match anything

Found by printing a 50-card run to PDF to compare two builds. Three cards came
back at **£0.00**, and one of them had thrown away **all 27 of its comps**:
Imakuni? 63/83, Mr. Mime 97/162, Exp. Share 118/149.

`nameTokensMatch` wrapped every token in `\b…\b`, and a word boundary next to
a NON-word character demands a word character — so `\bImakuni\?\b` matches
nothing at all, **including "Imakuni? 63/83 Generations", the card's own
title**. It is every card whose name word ends in `.` or `?` — Mr. Mime, Mrs.,
Prof., Exp. Share, Imakuni? — and it fails the way this repo cares about most:
silently, at zero, looking exactly like a card nobody has ever sold. The
£0.00 rule is the only reason it was visible at all.

The boundary now goes on only where it means something, and **an
abbreviation's dot is dropped** because sellers type it both ways ("Mr. Mime",
"Mr Mime").

**Measured on the same 50-card file, filter-only:** three rows gained comps,
**none lost any**, 47 unchanged, +21 comps used across the run. Imakuni? went
from 0 of 27 to 12 and priced at £6.49, Mr. Mime from 0 of 10 to 3 at £4.99,
Exp. Share from nothing at all to 6 at £2.49 — and the run's £0.00 count fell
from eight to five. The five that remain are honest: three cards have fewer
than the three comps a price needs, and Ponyta 14/83 has eleven that span
£0.55–£16.15, which the engine refuses on purpose rather than averaging into a
figure nobody should trust.

**The first fix was worse than the bug**, and the test caught it: trimming
trailing punctuation instead made `Nidoran♀` match `Nidoran♂` — two different
cards pooled into one price, which is the exact merge the image matcher was
bitten by once already. Espeon☆ and a plain Espeon are the same hazard.
`check-exclusions.mjs` pins both genders, both Espeons, and that a token
reducing to nothing constrains nothing rather than becoming an empty pattern
that matches every title ever written.

A side effect worth knowing about: core's raw `No.` token now matches
"Xatu No. 178" as well as "Xatu No.178", so `check-matching.mjs`'s historical
baseline moved from one spelling of four to two. The point it makes is
unchanged — the app's prefix stripping is what gets all four.

## Reverse holo is a subject fact, not a required word

The engine knew a card was a reverse holo by looking for the literal token
"Reverse" in `nameTokens`. That was wrong in both directions at once, and the
two halves cancelled out into "it seems roughly fine":

- **The app put "Reverse Holo" in the token list**, and `nameTokensMatch`
  demands every token literally, so a seller writing "Rev Holo" or "Reverse
  Foil" was dropped as a NAME mismatch.

  **How much that actually cost is smaller than this file first claimed.** The
  Emboar row that prompted the work — `7 used / 6 excluded (6 nameMismatch)` —
  was written up here as six spelling variants thrown away. Measured on
  2026-09-13 with the fix live and the reasons finally printed on the row, it
  reads **`5 nameMismatch, 1 variantMismatch`**: with `["Emboar"]` the only
  required token, five of those comps genuinely do not say Emboar and one was
  a plain copy. They were correctly excluded all along. The hypothesis was
  reasonable, it was repeated across three commits, and it was never checked
  until the row could say so out loud — which is the same lesson the Turnstile
  fortnight taught and this file had already written down.
- **The public page's free-text path produced no such token at all.**
  `buildCardQuery` takes the first two name words plus the number, so a reverse
  holo and a plain card generated an identical query and identical tokens —
  meaning `queryWantsReverseHolo` was permanently false there, and EVERY
  reverse comp was thrown out as a variant mismatch while the visitor was shown
  the plain card's price.

`settings.subjectReverse` is where the intent belongs, beside `subjectGrade`
and `subjectStamp`. Tokens are for the card's NAME.

- **Both directions now.** A reverse in a plain card's comps drags the price up
  — the £7.97 reverse in a £2.34–£3.48 set that prompted the original rule —
  and a plain copy in a reverse holo's comps drags it down, which is the half
  that was missing entirely.
- **Two readings, deliberately asymmetric.** The comp side is tolerant
  ("reverse holo", "rev holo", "reverse foil", "rev-holofoil", and bare
  "reverse") because a stray drop costs one comp out of forty and the name test
  has already run. The subject side REQUIRES the finish word, because a false
  positive there empties the pool — and **Reverse Valley is a real card**.
- **The printing tests run LAST**, after everything structural. "Choose Your
  Pikachu | Holo/Reverse" is a pick-list first, and labelling it a variant
  mismatch answers the wrong question about why it went.
- **`subjectFactsFrom()` is the one place a title is read.** Three screens used
  to build settings by hand — Arbitrage and My listings named `subjectGrade`
  and so knew nothing about a stamp or a reverse holo. One call, so a fourth
  fact reaches every screen at once. `check-exclusions.mjs` greps all four
  callers.
- **The query asks for it on both paths.** A search that never mentions the
  printing cannot return it, which was the public page's whole problem.

**What it measured to.** Over the same 50-card file, filter-only (the query is
unchanged, so every card was a cache hit and the run cost nothing): **no card
lost a price**, and `variantMismatch` now fires across the run where plain
copies sit in a reverse holo's pool. The rule is doing its job; the Emboar
story was just the wrong evidence for it. The public-page half needed no
measuring — a query that never mentions the printing cannot return it, and
every reverse comp was being excluded there.

Still worth the full corpus before trusting it beyond this file:
`audit-big.mjs`, then `diff-runs.mjs`, watching cards that LOST a price.

## A stamped copy is not the card underneath it either

Shedinja 14/107, Slugma 75/107 and Wingull 70/100 all sold under market on
2026-09-13. Each was a prerelease-stamped copy, and the engine did to them
exactly what it used to do to a slab: **excluded every comp that WAS the card,
then priced them from the ordinary copies underneath.** Shedinja came out at
£7.49 off five plain reverse holos, and nothing on the row said so.

Three faults, stacked, and all three had to close:

- **The file never said.** CardUploader wrote "Reverse Holo" and left
  `*C:Speciality` blank, so the app priced the card it was told about. The
  Imports screen is where that gets corrected now, before the run.
- **Saying it changed nothing.** `buildQueryFromItem` and `buildCardQuery`
  composed from name + number + set, so a stamp in the title produced a
  byte-identical query. The search could never ask for the card.
- **`promoVariant` threw the evidence away.** "prerelease" is in that keyword
  list, so any genuine comp was excluded as *"A promo printing, not this one"* —
  the same shape as excluding every graded comp without asking whether the card
  in hand is a slab.

`subjectStampFrom()` (one definition, `packages/core/pricing.js`) is what was
missing, and the exclusion **inverts** on it rather than standing down: pricing
a stamped copy, the ordinary ones go as `plainPrinting`, and the `promoVariant`
keyword group stands down the same way the `graded` group does for a slab —
without that, a stamped comp survives the inversion and dies one loop later,
which is the half that actually cost money.

- **Below `stampedMinComps` there is NO price, and never a fall back to the
  ordinary market.** That fall back is the original fault in both bugs, and it
  is silent. The row is held with a note saying why, which on the app means
  £0.00 and an export the guard refuses until you type a price.
- **The stamp reaches the QUERY and never `nameTokens`.** Sellers write
  "prerelease", "pre-release", "staff stamped", "stamp"; `nameTokensMatch`
  demands a literal word. One pattern in `classifyExclusion` covers every
  spelling, and asking SoldComps for one of them is enough to get the listings
  back. Same distinction `carduploader.js` already documents for set names.
- **The subject test is where the blast radius is**, so it is written narrowly:
  bare "staff" is a Magic card name several times over (Staff of Nin, Staff of
  Domination) and needs a stamp word after it, "stamped addressed envelope" is
  a UK seller describing postage and is refused by lookahead, and "unstamped"
  reads as ordinary. `check-exclusions.mjs` pins all four as raw a second time
  on the subject side, exactly as it does for ACE SPEC and TAG TEAM.
- **`isPromoCard()` on the public page answers a different question** — is the
  CARD a promo printing, off the catalogue — and correctly says no to a stamped
  main-set common. Both now travel in settings, and neither replaces the other.
- **It is the third axis on `printingOf()`** in `stockcheck.js` too: a stamped
  copy on the shelf is no more evidence about the plain one in the run than a
  slab is about a raw card.

**The mirror is ON in the app's house pricing (2026-11-25), and only there.**
Pricing an ordinary card, `prefilterComps` (`/api/batch-comps`, the pricing
queue, Quick Search) drops any sale core's `isStampedTitle()` calls stamped,
as `stampedCopy`; a stamped subject stands it down. Measured first with
`scripts/probe-stamps.mjs`: 137 plain cards in Add copies batches, 9 had
counted a stamped sale, 3 prices moved (all down — Magnemite 54/108 £9.49 →
£2.49, Ludicolo 19/107 £7.49 → £3.99, Hypno 23/113 £16.49 → £9.49), none lost
a price, and all 13 matched titles were genuinely stamped copies. Across
173,028 cached titles 3.5% read as stamped, "stamped addressed envelope" never
appeared and the three "not stamped" titles were refused. Core, the Batch
screen's engine path and Last Comp are unchanged; what follows is about those.

**Still unmeasured there, deliberately.** A stamped comp can still contaminate an
ORDINARY card's price upward in core, which is this bug's mirror. Closing that changes
every card in both products rather than only the broken ones, so it wants
`CORPUS_OUT=corpus.json node scripts/probe-rules.mjs` and the audit harness
first — the rule this repo already has for exactly this situation. The same run
is what should settle how sellers actually spell a stamp.

## The sold window is 90 days because that is all there is

The Batch screen's **Sold within** dropdown offers 30, 60, 90, 180 and 365, and
`soldAfterDays` becomes a plain `soldAfter=YYYY-MM-DD` filter — so on the face
of it, widening the window is the obvious fix for a thin comp set, and it has a
property nothing else does: SoldComps returns one page newest-first, so a card
that already fills a page gets the same page at any window and cannot be hurt.

**It does not work, and the reason is upstream: SoldComps does not hold data
that far back.** Confirmed 2026-09-13. The long options are inert — they ask
for a window the source cannot serve, and the answer comes back the same ~40
results. Anything above 90 is a promise the dropdown cannot keep.

**The 6- and 12-month options were removed on 2026-10-10** for that reason; a
saved run made under one still restores it, labelled with what it covered.

So for cheap commons there is no time lever, which leaves only the query and
the filter — and the filter is not where the loss is. Measured on a 50-card
reverse-holo commons run: SoldComps RETURNED a median of 11 per card (six cards
under five), and the filter kept 8 of them. **Half that run was thin because the
search found little, not because the rules threw much away.** That is the honest
ceiling on this population, and it matches what `wideset.json` already measured:
commons median 5 comps against a chase card's 15+.

## Batch pricing in one call: /api/batch-comps

Claude prices CardUploader batches by driving the app in Chrome, and one card
at a time through Quick Search was ~15s a card — slow enough that cheap-looking
cards got skipped, and a £50 Riolu BW33 Cosmos Holo went out at £2.49.
`POST /api/batch-comps` (in the **app**) takes a batch and answers for all of
it; `docs/BATCH_COMPS.md` is the contract and the fetch snippet. GET the route
for the same contract as JSON.

- **Same-origin, session-authenticated.** Called with `fetch()` from a signed-in
  tab; the SoldComps key is the user's own and never leaves the server.
  `lib/soldcomps-fetch.js` is the one fetcher, shared with `/api/soldcomps`.
- **The engine still judges the comps**; `lib/batch-comps.js` adds the two
  app-side rules it was missing, then prices under the **house rules**
  (`lib/house-pricing.js`, every number a setting): total = price + postage
  capped at £4.00, p40 of UK sold in 90 days, the lowest under four comps, up
  onto the .49/.99 ladder off the game's floor (Pokémon £2.49, Yu-Gi-Oh
  £1.99, Magic £0.99), NM = LP, MP ×0.85 once LP is £5+, HP ×0.6, DMG ×0.4.
  Not the engine's figure — that is still on the row as `engine_price`, and
  the Batch screen is unchanged.
- **CardCropper's method, ported 2026-11-24** (`cardcropper/pricing.py` in
  connor209/CardCropper, which prices off the title form and keeps its own
  copy). Postage cap £1.50 → **£4.00**; floors by game; a sale that only
  LISTS cards ("Fearow, Cacturne, Cradily", £22.41, counted as a Fearow) goes
  as `multiCardLot` unless it carries the card's own number — the card's own
  name and "Black and White"-style set names are taken out first, and a card
  with no number is never judged a list (`listsOtherCards`); a sale the
  engine left out ONLY for `highPostage` is put back, since the total caps
  postage anyway; `any_language` counts foreign-language sales. Every row
  carries a **decision** (`decide()` in `house-pricing.js`): apply, terapeak
  (a rise on under four sales ALWAYS, a big rise/drop, a p90/p10 spread over
  3, or nothing found), keep (nothing found, a price already) or hold (the
  lookup failed), plus `in_hand_check` for NM at £15+. Add copies shows it
  and files anything but apply under **Check first**. CardCropper's seven
  golden cards are the live acceptance test and need a real run.
- **Depth 3 is the full ladder** (`searchLadder()`, what Add copies sends):
  exact, no set, no printing words, unpadded number, numerator only, set
  code, no language word — every rung run every time, merged, each sale once.
  eBay needs every word of a search, so each rung drops or respells one thing
  sellers are inconsistent about; the FILTER decides what counts. Learned on
  Geodude (Master Ball Pattern) 074/165, 2026-11-24: "(Master Ball Pattern)"
  made "Pattern" a required word and Cardmarket's "Pokemon Card 151" was in
  the query — 0 of 5 UK sales found. Cardmarket's bracketed printings are now
  variants (`masterBall`, `pokeBall`, `energyPattern`; `mirror` is soft), an
  unplaced bracket never becomes a required word, a non-English card is never
  searched by Cardmarket's set name, and `lib/japanese-sets.js` gives the
  printed code (sv2a). Because the widest rungs return the English copy that
  shares a Japanese number, a non-English card only counts a sale whose title
  shows its language — the word, an Asian set code, the set name, or Japanese
  script (`languageMarker()`, reason `notThisLanguage`).
- **Where TEST3 fell apart, and the rule each one became.** A "number" with no
  digit ("DAR") is no number; a bare number ("38") searches but is never a
  required word; a hyphenated name is two required words ("Chi Yu");
  "Basic X Energy" is "X Energy" to a seller; a numberless card's sales must
  name a distinctive word of its set ("Golden"), unless the set name is only
  an era; "x10", "4x", "lot of", "playset" are lots; and the soft mirror
  variant HARDENS once two sales say it, because then the market is telling
  mirror and plain apart.
- **The gaps, filled (2026-11-24).** `overseas: true` (a per-batch tickbox on
  Add copies) puts back sales left out only for the seller's country;
  possessives and owner prefixes are read the card's way for the engine
  ("Team Rockets", "TR" → "Team Rocket's") and a `corename` rung searches
  "Moltres 015/098", whose sales count when they carry the number; a jumbo
  card is a variant; an unrecognised printing or a card with no number always
  goes to a person (`decide()`); a Japanese promo ("001/SV-P") is a promo
  code (`parseJpPromo`); `lib/japanese-sets.js` covers Sun & Moon and Sword &
  Shield too; a full first page reads page 2, cached under its own key.
- **The sales behind a price can be picked from** (Add copies → 🔍 see
  sales). Every sale a card's searches found, counted or left out and why,
  is kept on the row (`lib/lab-evidence.js`); tick the ones that are the
  card and the price follows by the SAME house rules (`evidencePrice` runs
  `housePrice`, never a copy), applied only on "Use this price". New sales
  drop old picks. **The row's Sold comps figure follows your picks**
  (`compsShown()` in `lab-draft.js`, asked for 2026-11-25), marked "your
  picks · counted £X", and the bulk "price from sold comps" actions use it;
  your own price still only moves on "Use this price".
- **A "check first" row can be marked Checked** (2026-11-25): ✓ Mark checked
  on the row, in the sales panel or in bulk sets `checkedAt`, the status reads
  **Checked ✓**, it lists like Ready and leaves the check-first filter for a
  Checked one. New sales (`applyComps`) or a language change clear it — the
  review was of the old evidence — and it is never sent to eBay.
- **Every Zubat numbered 41 (TEST6, 2026-11-24).** The numerator-only rung
  returns every set's card 41, and with overseas sellers counted a 1996 Base
  Set Zubat, a Carddass and a Sealdass sticker priced a 2022 Dark Phantasma
  common. Now a "/total" card's sale WITHOUT its own fraction must name the
  set (a distinctive word or the code); Carddass, Sealdass, Topsun, Bandai,
  vending and stickers are `notACard` (a Ditto sticker excepted); and a year
  in the title more than one off the card's own (`*C:Year Manufactured`) is
  another card.
- **A promo is its code, and its comps say "promo"** (`lib/promo.js`). The
  catalogue carried "BW33/101", which finds nothing; and the engine drops any
  comp saying "promo", so eleven UK sales showed and one counted.
  `settingsForText()` now stands the blanket word down for a promo, which
  fixes Quick Search and the Batch screen too — Last Comp has done the same
  since August.
- **Variants are symmetric** (`lib/variants.js`): a base card excludes every
  variant's sales, a variant requires its own term. Reverse holo and stamps
  stay the engine's subject facts; this file only writes the word core reads.
  The comp side is tolerant, the subject side narrow, and the false positives
  are pinned — "Free 1st Class Postage", "unstamped", Cosmog.
- **Quick Search** gets the same pre-filter (`prefilterComps`), a Printing
  dropdown, a "used / why not" chip on every Recent sale, and a "sold data as
  of" line with ↻ Refresh (`fresh: true` skips the cache read, never the
  write). For an English card the set code is no longer a REQUIRED name token
  — it stays in the query; demanding "MEW" in every title dropped every seller
  who didn't write it.
- **Unpriced is 0.00 in the CSV**, per the zero-price rule, and
  `summary.unpriced_skus` names them.
- **The Batch screen prices file cards the same way (2026-11-24).** One way
  to price a card, whichever screen it is on: **Pricing rules → House rules**
  (the default, remembered per device) sends each CardUploader card through
  this route at depth 3, three cards a request and ONE request in flight —
  each request paces its own searches, so several at once would run past
  SoldComps' 60 a minute. `lib/house-rec.js` turns the answer into the `rec`
  every Batch consumer already reads (saved runs, overrides, stickers, the
  £0.00 guard, the eBay export), so none of them changed: the price IS the
  house price, `confidence` is Low for a Terapeak decision (held from a
  sticker) and None with no price, and `rec.house` keeps the decision and the
  engine's own figure, saved with the run. The row's `query` stays the Batch
  query, or every row would read as corrected since it was priced. Pasted
  titles and the show pool still take the engine path — the route needs the
  card's fields — and **Engine** is still offered for comparison.
  `recurse-batch.mjs` counts a house-priced card as nothing to reproduce.
- **Not measured against live data yet.** The fixtures in
  `check-batchcomps.mjs` are written the way sellers write; the acceptance
  figures (Riolu ~11 comps / ~£49.99, Numel ~29 / ~£12.49) need a real run.

## Measure before adding a pricing rule

The audit harness exists so a rule is judged on data rather than on the two
examples that prompted it. Twice now that has reversed a decision that looked
obvious: "read description" appeared on two £9.99 fakes and turned out to be
ordinary seller language on genuine full-price sales, and a symmetric price
outlier at 8x removes real played copies (which is why the low side sits at
median/12 with a cluster guard).

```
node scripts/build-bigset.mjs                 # English-only chase cards from the catalogue
node scripts/audit-big.mjs --json out.json    # price them all, from apps/public
node scripts/diff-runs.mjs before.json after.json   # per-card, flags LOST prices
node scripts/inspect-spans.mjs "Card 123 Set"       # read the comps behind one price
CORPUS_OUT=corpus.json node scripts/probe-rules.mjs # dump every title, test a regex offline
```

Sold comps cache for 24 hours, so re-running straight after an audit is free
and touches nothing at SoldComps.

**`recurse-batch.mjs --corpus` is the app's side of that, and it was measuring
the wrong thing.** It priced every card against a flat `APP_SETTINGS`, where
Panel.js calls `settingsForText(title)` per card — which is where
`subjectGrade`, `subjectStamp` and `subjectReverse` come from, and every one of
those INVERTS an exclusion. So a 50-card reverse-holo run replayed as 47 cards
with no price, because each card was read as a plain copy and every comp that
WAS the card went out as `variantMismatch`. It also skipped the condition step
`runBatchInner` runs, which is a smaller version of the same fault. Both are
closed; the corpus that found it now reproduces its run **24 of 24**.

**The R0 reproduction gate is why that cost a minute rather than a wrong
answer.** It refused to report anything and said the corpus was at fault, which
was right — the corpus was fine and the harness was not. A card priced from
ACTIVE listings is now counted as having no sold figure to reproduce, alongside
the held ones: its stored comps are asking prices, and replaying those down the
sold path compares two different questions.

`scripts/fixtures/neo-batch.json` is an August pin and its own R0 has drifted;
that is a separate, older thing and not what `--corpus` measures.

## Where the pricing is trustworthy, measured

`scripts/wideset.json` is 371 cards built to be everything the chase-card set
is not — cheap Pokémon commons, trainers, energy, Yu-Gi-Oh and Magic. What it
found, on 2026-08-22:

| population | priced | median comps | wide spans |
|---|---|---|---|
| Pokémon chase (the 455-card set) | 100% | 15+ | 6 of 294 |
| Pokémon trainers | 69/77 | 15 | — |
| Pokémon commons | 188/201 | 5 | — |
| Yu-Gi-Oh | 44/60 | 8 | **14** |
| Magic | 26/33 | 4 | 3 |

**Decided 2026-08-22: the public page is Pokémon-only.** `/api/resolve` and
`/api/suggest` filter on `game = 'pokemon'`, and the copy says so. The engine
is unchanged — `packages/core` still prices any game, and the app still uses
it for all of them.

**Pokémon is reliable; the other games are not, and it isn't a bug.** The whole
engine is anchored on the collector number, which is what separates one
printing from another. Yu-Gi-Oh and Magic sellers mostly don't write it — 33
of 60 Yu-Gi-Oh cards priced only via the name-only fallback — so the tool
pools every printing of a card and reports a number with a 15–50x span. Giant
Growth came back as £5.59 from 30 comps spanning £0.99 to £19.84.

Both caveats fire on those cards ("matched on the card name alone", "matched
very different cards"), but a confident-looking number built on pooled
printings is worse than no answer — hence the scoping above. Lifting it means
giving those games set-anchored matching of their own, not just removing the
filter.

## Liquidity is read off one boolean — get it from the API

The band on the page ("Sells fast", "Slow mover") hangs almost entirely on
whether the result set was CAPPED. SoldComps returns one page of sales,
newest first, so for a fast card the window isn't 90 days — it's however long
those sales took.

Two things were wrong about that until 2026-08-23, and both were invisible
because the harness and the page each had their own copy of the logic:

- **The page guessed the cap from the comp count** (`comps.length >= 39`),
  because `price()` threw `hasNextPage` away. Measured over 40 cards, the guess
  is wrong on 21: when SoldComps says there is more it has returned between 35
  and 40 items, so 39 misses real caps, and nine sets of 39–55 items weren't
  capped at all. Two other harnesses passed no flag and read every fast card
  as slow. `assessLiquidity()` in `apps/public/lib/liquidity.js` is now the
  only definition, used by the page and all four audits.
- **The rate was measured over the span of the SURVIVING comps.** The cap
  truncates the *search*, not the card: a Xerneas keeps 3 sales out of 40
  listings, and those three sit 3 days apart inside a page reaching back 58
  days. That read as "Sells fast, 7 a week" for a card selling once every
  three weeks. The window page one actually supports is **[oldest listing on
  the page, now]** — complete data for that card over that period — which is
  what `visibleDays` passes to `assess()`. It moved 10 of 25 capped cards,
  in both directions.

`node scripts/audit-liquidity.mjs --n 40` scores all five policies side by
side against live data, and re-running it inside 24 hours is free.

**Cheap commons are thin for a different reason: the data isn't there.** Of 40
comps for a Weedle, almost none are single-card sales — eBay's market for a 1p
common is "Choose Your Card" pick-lists, correctly excluded. No rule change
conjures sold data that doesn't exist.

## New cards arrive by themselves (2026-12-27)

The catalogue was a file loaded by hand. It stopped in August 2026 and by
December was 4,120 Pokémon cards short, while the nightly prices kept arriving
for cards nothing could name. `scripts/update-catalogue.mjs` now runs first in
**Build the market pages**, every morning, and adds what Cardmarket has and we
don't.

- **Cardmarket's list has no numbers, set names or rarities**, only a name and
  a set id. Those come from TCGplayer's copy of the same set (tcgcsv).
- **Several of one name are told apart by order**: Cardmarket gives out ids in
  number order. Tested on 235 sets we already held, 0.2% came out different,
  and several of those look like our own rows swapped. `--check` runs that
  test again. It refuses when the counts differ or two copies are out of place.
  Cards we hold count in that test: without them, six refused on one run went
  in on the next, four with their numbers swapped (30th Celebration, 151 to 158).
- **30th Celebration's red, green and blue Mews are R/RGB, G/RGB and B/RGB**,
  the only numbers with no digit. `apps/public/lib/rgb.js` reads them for the
  search, the pricing and this job; a coloured Mew is priced off titles that say
  its colour, and never off the 14c Mew 065. Cardmarket's V1, V2 and V3 are red,
  green and blue, in id order, in English and Japanese.
- **It only adds.** A row we hold is never written to, whatever Cardmarket or
  TCGplayer now say.
- **A Japanese set that shares an English name gets " JP"**, as they always
  have here, and codes keep the small letter `languageOf()` reads them by.
- **Chinese, Thai and Indonesian sets are not added**, because TCGplayer
  doesn't list them. Nor are Prize Packs, "Additionals", patterned copies or
  promos that share a name. All of them are in the run's **catalogue-report**
  download, most expensive first: fill in `cards-to-add.csv` and load it with
  `import-catalog.mjs`.
- Pokémon only. The other games are still loaded by hand.

## Card images

The catalogue is Cardmarket-derived and has no art of its own, so image URLs
are matched in and stored on `card_catalog` (migration 022), never fetched
inside a visitor's request. Two reasons: a public page shouldn't depend on a
third party being up — pokemontcg.io spent an hour returning 500 to every call
on 2026-08-23, and did it again on 2026-08-26 — and we store links, not copies,
so the artwork stays The Pokémon Company's problem to license rather than ours
to redistribute.

```
node scripts/probe-images.mjs                       # measure coverage, writes nothing
NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
  node scripts/backfill-images.mjs --dry-run        # then without, to write
node scripts/backfill-images.mjs --refill           # retry every card that still has none
```

**`--refill` is the mode to run after a source is added or a rule changes.**
The default run is resumable — every row it looks at gets `image_checked_at`,
so the next run skips it — which means a rule that would now find art for a row
never gets the chance. `--refill` retries every row that still has no picture
and touches nothing else. `--recheck` re-asks about all 32,365 and is only
worth it if a source is suspected of having given a WRONG picture.

Or from the browser, with no checkout: **Actions → Backfill card images → Run
workflow** (`.github/workflows/backfill-images.yml`), which has `--refill` and
`--recheck` as tickboxes. Manual trigger only — it holds the service-role key,
so it never runs off a push. Needs the repository secrets
`NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and migration 022
applied first.

Backfilled 2026-08-23, tcgdex only: **21,162 of 32,365 English rows have art
(65%)** — the figure to beat once the second source below has been run in. That
whole-catalogue figure is dominated by things nobody prices here — sealed
products, World Championship decks, Play! Prize Packs and Japanese-named sets
tcgdex doesn't index. On the cards people actually search it is **84%, and 90%
of the chase set**. Non-English rows are skipped: tcgdex has them, but under
Japanese set names, which needs a name map we don't have.

Getting there took four rounds, and 52% of it was matching bugs rather than
missing data:

| fixed | worth |
|---|---|
| Cardmarket prefixes the 2003-07 era "EX Unseen Forces"; tcgdex doesn't | ~2,000 |
| Promos are numbered `SWSH001` there, bare numbers here | ~1,100 |
| `Dialga Lv.68`/`Dialga`, `Espeon Gold Star`/`Espeon ☆`, `Nidoran [M]`/`Nidoran♂` | ~1,300 |

A fourth spelling turned up on 2026-08-26: tcgdex writes most Gold Stars as
`Espeon ☆` but the five Holon-era ones as `Pikachu Star`, where Cardmarket
spells "Gold Star" throughout. A **trailing** bare "star" is that marker and
nothing else — the word only ever appears mid-name otherwise ("Team Star
Grunt", "Star Piece"), and VSTAR carries no word boundary before it, so
Charizard VSTAR is untouched. All five are chase cards.

**Two hazards the tests caught before they shipped**, both in the name guard:
it was folding Charizard, Charizard ex, Charizard V and Charizard LV.X into one
card, and the first fix for that merged Nidoran♂ with Nidoran♀. A suffix is
only ever accepted in one direction — ours carrying `LV.X` where tcgdex writes
the base name is the same card; theirs carrying `V` where ours doesn't is not.

**The match is set + collector number; the card NAME is a guard on the result,
never part of the key.** A missing picture is a gap; a picture of the wrong
card is a lie about what's being priced, and it's the most confident-looking
thing on the page. Two rules earn their place, both in `scripts/lib/card-images.mjs`:

- **Sub-sets are a whitelist**, not "any set name that extends another".
  Cardmarket keeps the Trainer Gallery, Galarian Gallery and Shiny Vault inside
  their parent with a TG/GG/SV number prefix; tcgdex splits them out. The naive
  rule also merges Base Set 2 into Base Set, Dragon Frontiers into Dragon, Team
  Rocket Returns into Team Rocket and eight XY Trainer Kits into XY. The tests
  caught it.
- **Zero-padding comes off after the letter prefix.** SV001, SV01 and SV1 are
  one card; SV1 and SV10 are not.

## Two sources, and the second one is where the chase cards were

tcgdex is asked first and answers for most of the catalogue. Its gaps are not
scattered, which is why "some images are missing" read on the site as *the
expensive ones* missing — measured 2026-08-26, tcgdex holds no art at all for
Shining Fates Shiny Vault (122 cards), Crown Zenith Galarian Gallery (70), all
four Trainer Galleries (120), Shining Legends (78), Dragon Majesty (78),
Aquapolis and Skyridge (72), and ~190 SM/SVP/MEP promos. 1,717 English cards.
A Trainer Gallery card *is* a chase card.

pokemontcg.io has every one of them, and is second rather than first because it
is the less reliable of the two — 30 calls a minute keyless, and it was down
entirely partway through this work. Second is where that belongs: it is asked
only about cards tcgdex had no art for, it is never on a request path, and its
"small" is a 180KB PNG against tcgdex's 35KB WEBP. `POKEMONTCG_API_KEY` lifts
its rate limit and the pacing with it; it is optional.

**A source that cannot answer must never look like a source that answered with
nothing.** Both return `null` for a failed call, and a row whose sources all
failed is left unwritten — no `image_checked_at` — so the next run tries again
rather than recording a gap that isn't one and then skipping it forever.

`lib/image-sources.mjs` is the only file that names either API host, and
`check-images.mjs` greps to keep it that way. The probe had already drifted
once: it looked our set names up EXACTLY where the backfill used `setFamily()`,
so every "EX Unseen Forces" came back as a set tcgdex has never heard of and
about a thousand cards were reported missing that were never missing. Both now
run through the same module in the same order, so what the probe reports is
what a backfill would write.

On the 455 published cards: **423 with tcgdex alone, 438 with both.** The 17
still without art are World Championship decks, Play! Prize Pack reprints and a
few one-off promos, which neither index holds.

**Finding what has no picture** (2026-12-27): Actions → Backfill card images →
tick `report`, or `scripts/missing-images.mjs`. It lists every priced card with
none, dearest first and by set, with a spreadsheet, and writes nothing. The
first one found that half were matching faults, not missing art: about 50
Japan-only sets read as English (`JP_SETS` in `resolve.js`), "MRayquaza" against
"Mega Rayquaza", "FST 157" in a Prize Pack, and sets TCGplayer cuts up or lumps
together (`arrangeGroups()` in `scripts/lib/post-items.mjs`). Read that list
before adding a source, and look at a sheet of the pictures before saving them.

**What is left is added by hand** (Studio → **Pictures**, migration 057). It
lists what has no picture, dearest first; paste the card's page from TCGplayer,
Limitless or pokemon-card.com and see it beside the name before saving.
`HOSTS` in `apps/public/lib/studio/pictures.js` is every site a picture may
come from, for this and for drawing posts, and the privacy page names them all.
`hand_pictures` beats anything the morning job finds. **Never match Japanese
promos by number**: 153/SV-P is Nemona, and our "Pikachu 153" is not that card.

**The catalogue gets a copy of every picture the morning job finds**
(`image_small`), because card pages and the search box read it and nothing
else. One copied from TCGplayer goes again if a full read stops agreeing.

**An auction is labelled, and never the button** (2026-12-27). Its price is the
bid so far. `/api/price` marks one from SoldComps' `buyingFormat`, and
`cheapest` in `use-card.js` is the cheapest listing you can buy outright.

## Last Comp: the public page's design system

**Black and white, 2026-12-27.** The brief was friendly, analytical, and not
something a machine reaches for. A pink page with a magpie was built first and
turned down (it read as car insurance), as was a yellow one. What stayed is
cards sitting at an angle. `apps/public/app/globals.css` holds the tokens.

- **The cards are the colour.** White page, `#14161A` ink, greys. Green and red
  are for up and down only, never without an arrow, a sign or a word. Light only.
- **Three things hold a page together**: a bold heading, a thin rule, and the
  black block (the name, the headline price, the one button to press). No
  gradients, glow, pills, spaced-out capitals or boxes round everything. Tabs
  are words with an underline. If a change adds one of those, it is drifting.
- **One typeface, Schibsted Grotesk**, self-hosted through `next/font`.
  **Never `tabular-nums` with it**: its tabular figures look like a typewriter's.
- **The front page is a chart made of cards** (`app/CardChart.js`, placed by
  `lib/market/plot.js`): across is the month's move, up is the price. A card's
  place is a fact, so one that would land on another is left off, never nudged.
- **Explanations go behind the "i"** (`app/Info.js`, 2026-12-30: "very very heavy on
  explanations"). `<Info about>` beside a figure, `<H2 info>` or `<PageHead info>` beside a
  heading. The page keeps the figure, a few words saying what kind of price it is, any warning
  about it and the ad line; never those behind the "i". Only spans inside one, because it can sit
  in a paragraph. New copy: one short line, and the rest in there.
- **`app/Brand.js` is server-safe** (no `"use client"`): `Mark`, `Lockup` for
  the PNG routes, `Note`, `PageHead`. So is `app/Pct.js`.
- **Charts are one smooth green line, filled underneath, with dashed lines and dates**
  (2026-12-31, after Pulse's). `lib/smooth.js` draws it and never bulges past a point. Always
  green on its own (`LINE`): a red chart beside "+10% in 30 days" says two things.
- **Every sale is a dot** on the card page (`SalesChart.js`), small, around a line of the middle of
  each day's sales; most people paid between the dashed lines. Sales left out are listed below it.
  A sale miles off its neighbours (`splitOdd()`) is named under the chart, not
  drawn, and still counts: chart only, never the price. `lib/sold-stats.js` owns the
  summaries: "most people paid" is the range less the top and bottom fifth, and
  says nothing under five sales; the 30-day move needs four sales each side.
- **The headline is what a card USUALLY SELLS FOR**, not the cheapest listing,
  which is the black button. The section above on the hero being a minimum
  still governs that button: it is the cheapest live listing, as the loudest
  thing to press, with an affiliate link on it.
- **Every generated picture shares `lib/og.js`** (palette and the two TTFs in
  `assets/`, read off disk and force-traced in `next.config.js`).
  `fetch(new URL(…, import.meta.url))` can't be fetched at build time. A
  missing font draws in the fallback rather than failing.
- **Chart lines differ by shade and dash, not hue**: modern solid black,
  mid-era grey, vintage dotted.

**The splash and the iOS launch image are one picture.** iOS draws a static PNG
before any of our code runs, and the splash continues from exactly that state,
so `lib/splash-frame.js` holds the geometry and `app/Splash.js` and
`app/launch-image/route.js` are both generated from it. Startup images go
through `metadata.appleWebApp.startupImage`: a `<head>` in the root layout
renders nothing.

```
/                        search
/sets                    every set, by what its cards come to together
/changelog               what changed, and what was wrong
/card/[q]                which one? when ambiguous, otherwise the answer
/card/[q]?days=30        the same answer over a shorter sold window
/card/[q]/workings       every sale counted, every sale excluded, net after fees
/card/[q]/share.png      the answer as a 1200x630 PNG — POST any card, GET published
```

**The mark is on every screen, because people screenshot the answer.** Price
guidance gets given by snipping a rectangle of this site into a thread. The
name sits in the top bar on every page, right above the card.

**`share.png` answers to both methods, and the split is the point.** POST is
the Save-image button: the figures arrive in the body from the client that
already has them, so it works for EVERY card — including the one someone needs
to price for a customer, which usually isn't one of the 455. It costs nothing
upstream and there is nothing on it to scrape, because it renders what you
hand it. GET is the OpenGraph image, and it can only be the published set,
because a crawler hands us nothing and the only other source is the cache.
That is the right limit rather than a sad one: published cards are the ones
whose links get posted. **The GET reads the cache and never fills it** — the
same rule as `card-page.js` — and it 404s rather than throwing, because an
unfurler caches a 500 and the link then stays plain long after Supabase
recovers.

**Both methods draw through one `image()`.** Two renderers would eventually
disagree about which one is the shareable card; `check-share.mjs` counts the
`ImageResponse` calls. GET takes its headline from `priceCard`, the same
function the answer screen's figure comes from, so an unfurl and the page
cannot quote different numbers.

**A set page unfurls as its leaderboard.** `/set/<slug>/share.png` draws the
five dearest cards with their prices, dated, on the same 1200x630 ground as the
card image — because the set pages are the ones with search volume behind them
and the ones people actually post, and they were going out as a bare link.
GET only, unlike the card image: a set is always one of ours and its prices are
always already cached, so there is nothing for a caller to hand us. **No card
art on it**, deliberately — five remote fetches on a route unfurlers hammer,
each a chance to time out or return a WEBP Satori can't draw, for pictures at
postage-stamp size beside the numbers people came for. It reads through
`loadSetCards` (one catalogue read, one cache read, no SoldComps) and 404s —
never throws — including when nothing in the set is priced yet.

**A card page only claims an OG image it can actually draw.** `ogImageFor()`
gates on `findPublished` — a manifest lookup, free on a page render — and an
unpublished card falls back to `twitter:card=summary` rather than
`summary_large_image`, which would unfurl as a broken box.

**The catalogue's art is WEBP and Satori cannot draw it.** `image_small` is
`<card>/low.webp` (`scripts/lib/card-images.mjs`), which is right for the page
— a browser decodes WEBP without blinking — and took the Save-image button
down on every card that had art. Two things made it hard to see: it built
clean and passed a hand-written local test that used a `high.png` URL, and
Satori raises while PIPING the response rather than when `ImageResponse` is
constructed, so it surfaced as Next's own 500 page with nothing in it and no
try/catch of ours could reach it. `drawableArt()` swaps in the `high.png`
sibling, the content-type check is an ALLOW-LIST (`startsWith("image/")` is
what let it through), and the render is buffered so a draw failure falls back
to the image without art instead of killing the connection.

**The share sheet is for phones, and `canShare` does not tell you that.**
Chrome and Edge on Windows implement Web Share with files, so gating on
`navigator.canShare({files})` opened the Windows share dialog on a desktop
click — and the only route from there to a pasteable image was the snipping
tool the button exists to replace. `ShareButton` decides on `(pointer:
coarse)`: a phone gets the share sheet, everything else gets a download plus a
Copy button where the clipboard takes images. The clipboard is handed a
PROMISE inside the click, not an awaited blob, because Safari requires the
`ClipboardItem` be constructed within the gesture.

**Nothing on that image is an asking price.** The asking price is
the button on the card page and is forbidden here for the same reason it is never
server-rendered — except worse, because a PNG pasted into a Facebook group is
still being quoted in March while the listing sold in August. Sold figures are
facts about things that already happened. The image is also always DATED, for
the same reason. `check-share.mjs` greps for both.

**A graded ask is on the image, bound to the figure.** A slab's price is
several times the raw card's, so "Umbreon VMAX sells for £875" with the PSA 10
left off is the site misquoting itself under its own brand. The label over the
figure carries it ("PSA 10 slab sells for"), derived server-side from the
query the payload already sends via `gradeAskFrom` — never free text off the
body, or anyone could draw their own words onto a branded, dated price card.
`check-share.mjs` pins both halves.


**The cards you looked at are yours, and they stay on your device.**
`lib/recent-searches.js` owns the list behind the **Recent** button on the
search screen — localStorage, capped at eight, deduped on `normaliseQuery` so
one card can't sit in it twice under two spellings. It is recorded on the CARD
screen rather than at the search box, because the box is one of six ways in:
the dropdown, a typed query, a chip, a set page, a sibling link, a pasted URL.
Only a card that actually resolved is recorded — a search that failed is not
somewhere to send someone back to. `check-recent.mjs` pins the order, the cap,
the dedupe and that junk from an older build is dropped rather than drawn.

It is a different thing from `card-handoff.js` and deliberately not a mode on
it: a handoff is one card, carried across one navigation and deleted on read,
so it can never answer for a card nobody asked for. This is a list, kept. A
recents row still leaves a handoff on its way out, so coming back to a card
costs no resolve.

**The splash shows once a SESSION, and an installed app is not an exception.**
It used to skip that check when running standalone, reasoning that a
home-screen launch should always splash — which it still does, because a launch
starts a new session. What it also did was replay on every full page load
inside the app, so coming back from a card played the whole animation again.
iOS draws its launch PNG on a launch and not on a navigation, so that one had
nothing behind it to continue from. The back arrow and the wordmark are
`next/link` for the same reason: a full document load to leave a card is a
round trip and a splash where neither was wanted.

Both card screens run off `lib/use-card.js`. That is deliberate: the workings
exist to show the arithmetic behind the answer, and a second fetching path
would eventually have them explaining a different number than the one on the
previous screen.

**The sold window is in the URL, not in component state**, for the same
reason. `lib/windows.js` owns the list (30 and 90), and `/api/price` validates
against that same list rather than its own copy — an arbitrary number would
fragment the cache into near-duplicate entries that each cost a fresh API call.
Switching never searches again: `use-card.js` keeps the ninety days and
`deriveWindow()` narrows them, capped or not, since SoldComps applies the date
only after reading its page. The address changes in place.
Ninety is the default and is left out of the URL, so the ordinary link stays
the shareable one it has always been. A `days` state on the answer screen
renders identically and quietly leaves the workings explaining the 90-day
figure; `check-windows.mjs` fails on it.

**The answer screen waits on the sold comps, never on the live listings.**
Cold, a card was resolve 1.0s → sold 5.2s → active 7.7s, one after the other:
about fourteen seconds before anything appeared. The two price calls are now
started together and the screen renders as soon as the sold set lands, with the
buy-it-today figure filling in behind a "checking what's listed right now…"
line. Sold data is the answer; what is listed this minute is the upsell, and it
is the slower of the two. Roughly six seconds cold, and nothing on a cache hit.

**What the answer screen shows beyond the price.** All of it was already
computed and thrown away: the last comp (`sales[0]` — the product is named
after it), the graded tiers from `gradedBreakdown()`, and the daily-median
trend chart. Graded rows are a reference table, deliberately quieter than the
headline, because a slab is a different market and none of those sales feed the
price above.

**The changelog is written by hand, and the fixes matter more than the
features.** `lib/changelog.js` is prose for visitors, not generated from
commits — the messages in this repo are internal reasoning and a visitor should
not have to decode them. An entry earns its place by being something someone
using the site would notice; if you cannot write it without naming a file, it
is not an entry. The £44.75 entry is the most valuable one there precisely
because it is embarrassing: a site whose proposition is that it shows its
working cannot run a changelog that only lists new things. And a changelog that
stops being updated says the project is abandoned, louder than never having had
one — so keep entries cheap to add and only add them when something visible
ships.

**Anything quoting a constant must be generated from it.** The workings screen
prints "Based on £200.01 at 13.25% fees, 30p fixed, plus £1.35 postage" under a
net figure, and both come from `FEE_RATE`/`FEE_FIXED_PENCE` in `lib/verdict.js`.
The design prototype shipped a hardcoded version of that caption once and it
disagreed with the figure above it.

**The sale notes on the workings screen are derived, never invented.**
`lib/sale-note.js` reads condition wording, holo, postage and the seller's own
condition field out of the listing. The mock also shows "sold at auction",
"14 bids" and "private seller"; SoldComps returns none of those, so they are
absent rather than guessed.

## Last Comp's market section, wishlist, collection and posts (2026-12-26)

`scripts/build-market.mjs` runs daily (Actions → **Build the market pages**,
after the nightly Cardmarket pull), reads `cm_price_latest` and
`cm_price_history`, and writes `market_snapshots` (one JSON a day, every board
on it) and `market_cards` (one row a card, for lists and filters): migration
052. The pages only read those, so a visit costs one cached row. Before 052,
or with no snapshot, each says the figures aren't ready; none errors.

- **Two prices, never blended.** eBay UK sold prices are the answer to "what is
  it worth". Cardmarket's average is a different market with every condition
  in it; it is there because it covers every card every day, which SoldComps
  requests at our size never could. Every figure says which it is. The
  one guide figure is `guideEur()`: the 7-day average, then trend, then 30-day.
- **A move has to be backed up** (`judgeMove()` in `signals.js`). The raw file's
  top riser was a Doduo up 323% with copies on sale for pennies. The trend and
  the newest sales must both have come a quarter of the way, and the cheapest
  copy must be at least 30% of the average, or the "move" is just which
  condition sold. The refused ones are published with their reasons: that is
  the feature nobody else has. Tuned on one real file and a simulated past, so
  **look at the first real boards before posting from them.**
- **One Cardmarket product a page** (`plainCards()` in `build.js`, 2026-12-29).
  Stamped promos, metal and jumbo copies and shadowless Base Set share the
  ordinary card's name, number and set, so they share its page: a £75.79
  Charmander opened on £2.37. Only the ordinary one goes on a board or in
  `market_cards` (about 1,670 left out), so the Studio and tracker follow. It is
  picked from the whole catalogue, because it is often under €1. The era lines
  still count the others.
- **A rise over 150% is never counted** (`huge`): the first real run led with a
  Bayleef "up 302%" to £160 that sells for £45 at most.
- **The front page's chart and its two lists are eBay UK, not Cardmarket**
  (`lib/market/sold-board.js`, 2026-12-29). A Blastoise ex read £129 there and
  £88.77 on its page, and the two markets' moves hardly agree (correlation about
  0.1). The price is the tracker's, the move is `soldMove()`, both what the card
  page prints, and a card needs eight UK sales each side of the 30 days: on four,
  one was "up 371%". Row 6 of `post_facets`, written by `build-set-boards.mjs`,
  so no visit spends a lookup. No row, no chart. "Moves we don't believe",
  `/market` and the daily market posts are still Cardmarket's, and say so.
- **Eras are by release date**: vintage to June 2003, mid-era to January 2017,
  modern after. An index's basket is fixed by the FIRST date's prices; picking
  it by today's would choose the winners and report that they won.
- **An index card counts only while the copies for sale back its average up**
  (`backed()` in `signals.js`), at both dates. Until 2026-12-27 vintage "rose
  41%" in October and fell back, off cards that sell a few times a year: a
  €1,244 Ho-Oh read €8,873 with copies on sale at €85. The cheapest copies had
  not moved. `scripts/probe-index.mjs` (the market workflow's **index check**)
  draws a line ten ways; run it before believing a big one. Cardmarket's 7-day
  averages also stood still for days at a time until 4 October 2026.
- **Artists and release dates** come from `apps/public/data/tcg-facts.json`,
  built from TCGdex by `scripts/build-tcg-facts.mjs`. Rerun it for a new set.
- **The wishlist and collection live in localStorage** (`/wishlist`, `/collection`) and nowhere else. The
  pages ask for prices by card id and send no quantity, cost or target; the
  privacy page promises exactly that. A CSV import adds only confident matches
  and names the rest.
- **Daily posts** (`posts.js`): three a day off a fixed week, under Studio →
  Daily posts, with pictures from `/post/<date>/<kind>/<shape>` and captions,
  and at `/posts.xml` for a scheduler, each item appearing at its UK time. No
  eBay link on any (it would make the post an advert), no set logos, always
  dated. **Card pictures ARE on posts, decided 2026-12-27**; the set share
  image still has none.
- **Emails or push with an eBay link need eBay Partner Network's written
  approval first.** Link to the card page instead.

## The price is the UK's, where five UK sales say so (2026-12-27)

Decided 2026-12-27, Last Comp only; core and the app are untouched. A saved
Umbreon VMAX read £1,422 with every seller in it and £1,025 from UK ones.
`priceCard()` leads with UK sellers from `MIN_UK_SALES` (5) counted sales and
with everyone under that, and every page, set total, share picture and
wishlist figure takes `pence`, so none can disagree.

- **`rec`, `used`, the chart, the workings and the confidence are the lead's.**
  `wide` is always the pooled figure, shown beside the price.
- **An overseas sale is left out by name** (`excludedComps`,
  `nonUkLocation`), so counted plus left out is still every sale.
- **How fast a card sells still counts everyone**: it is about eBay UK, not
  about sellers.
- **Grading compares the same sellers on both sides** (`gradingSides()`), so
  its raw figure can be the pooled one, and it says so.

## Anniversary reprints under the old card's number (Last Comp, 2026-12-27)

Sylveon ex 156 read £125.55, between about £25 and about £225.
`apps/public/lib/reprints.js` owns the fix; core and the app are untouched.

- **What the cheap ones are.** Sylveon 156/131 was never reprinted. The 30th
  Celebration (September 2026) has its own Sylveon ex, 153/128, with the same
  270 HP and an average of about £25, and that is almost certainly what they
  are, listed under the wrong number. eBay wouldn't serve the listing photos,
  so nobody has seen one. eBay's product id is no help: every UK sale, dear or
  cheap, has the same one.
- **The two Classic Collections (2021, 2026) really do print the old number**,
  so a Celebrations Shining Magikarp says 66/64.
- **Two steps.** A title saying 30th, 25th or Celebrations is `reprint`, unless
  the card is from that set, is a promo, or was asked for that way. Then
  `reprintCut()`: three labelled reprints show where it sells, and unlabelled
  sales down there with a 1.8x gap above them are `likelyReprint`.
- **Never drop the cheap side of a gap on its own.** About 25 of 444 cards have
  one, mostly old EX cards that are only worn.
- **Measured on 444 cards: none lost a price**, 9 lost a counted sale, three moved
  over 10%: Sylveon to £227.75 (Pulse said £228.95), Magikarp 66 £219.40 to
  £349.10, Arceus VSTAR 123 £6.68 to £6.00.
- `scripts/replay-public.mjs` is how: it saves the sales off the published
  pages for nothing, then prices them offline for `diff-runs.mjs`.
  `audit-big.mjs` has its own copy of the pipeline and only sees the title step.
- **`FAR_DEARER` is the 24 old cards worth 2.5 times their reprint or more**
  (2026-12-29). The gap needs five originals above it, and on eBay UK there are
  hardly any: Gengar 94 read £31.56 off sixteen reprints. For these `knownCut()`
  draws a line from the labelled reprints and how many times dearer the original
  is, apart for UK and overseas sales because of postage. Nothing above it means
  no price. A new anniversary set with old numbers needs its cards added.
- **Everything under the line goes before the second look**, not only what had
  counted, or core's outlier rules stand down and let the rest back in.
- Still pooled: Charizard 4, Rayquaza EX 85 and others near their reprint's price.
- The app still pools these.

## Other cards and slabs that got into a price (Last Comp, 2026-12-28)

Both public only, both in `priceCard()`, both measured on 553 cards with none
losing a price. Core has the same two gaps. The app has its own copy: next section.

- **Base Set 2's Charizard (4/130) was half of Base Set's price.** The catalogue
  holds "4", never "4/102". `lib/set-totals.js` has each set's total and drops a
  sale printing our number over another. Only for plain numbers, and never when
  no sale prints our total. A new set can wait: without a line it prices as before.
- **"ACE Gem Mint 10" counted as raw**, on 60 cards. `lib/slabs.js` is what core's
  rule misses. ACE SPEC, "good for ace grading" and Ace Trainer are pinned as raw.
- **"In 90 days" is only said when it is.** `salesSince()` gives the day a capped
  search really starts, and the page, picture and shared words use it.

## Which card, which version, which era (Last Comp, 2026-12-31)

- **`lib/known-card.js` works out the card on the server**, off its own address, so the picture and
  name are in the page before eBay is asked. Only an exact match, or nobody. One failed
  `/api/resolve` used to price the bare words with no picture, set or versions.
- **A version is words at the end of the address** (`splitVariant()`): "... reverse holo", "... master
  ball". Each is priced on its own sales alone (`onlyVariant()`); before this every version but the
  reverse holo showed the ordinary card's price. Under three of them, one more search asks by name.
- **Versions are picked at the top of the card page and under each card on a set page.** A set never
  swept still offers the reverse, by `NO_REVERSE` in `lib/printings.js`. Those links are `nofollow`.
- **Each version has an icon** (`app/VersionIcon.js`), round and coloured. Set pages show icons alone with a legend at
  the top; the card page has the names beside them (tiny outlined cards were turned down, 31 December). The plain copy is
  called **Standard** on screen, "plain" or "ordinary" in the code. A new version needs a drawing.
- **`lib/eras.js` is the one list of eras**: dates, English and Japanese, plus names for promos and
  kits. No date and no name means no era. The Sets menu, `/sets?era=` and `/sealed?era=` read it.
- **How sealed has moved by era** is row 10 of `post_facets`, from `build-post-items.mjs`
  (`lib/market/sealed-eras.js`). Cardmarket's sealed trend runs away on few sales (Diamond & Pearl
  +55% against +9% for the cheapest box), so it is measured both ways and the smaller is shown, on 20
  products or more. Until the job has run, nothing shows.

## The same two guards in the app's house pricing (2026-12-28)

`apps/app/lib/sale-guards.js`, called by `prefilterComps`, so it covers
`/api/batch-comps`, the pricing queue and Quick Search. Core is untouched.

- **`set-totals.js` and `slabs.js` are copies of Last Comp's**, because the
  products never import each other. `check-batchcomps.mjs` fails if the code in
  either pair differs. `sale-guards.js` is the app's own and decides when to ask.
- **The set fault only bites on a bare number.** "4/102" was already covered by
  the number guards. "4" let 4/130 through, and Quick Search's catalogue holds
  bare numbers. It goes as `otherSet`, and needs a certain English Pokémon card,
  a plain number and a set we hold a total for.
- **A slab goes as `graded`**, for Pokémon only. It stands down when ours is a
  slab, and bare "ACE" stands down when any sale calls the card an ACE SPEC.
  "PSA/ACE ready", "ACE worthy" and "Ace Cards" stay raw here; Last Comp drops them.
- **eBay's own Graded condition counts too, for every game** (`isDeclaredSlab()`,
  2026-12-30). Measured first with `scripts/probe-app-graded.mjs`, same Action: of 3,267 priced
  cards 161 had counted such a sale, 30 prices moved, 16 by 10% or more, none lost. The app
  prices off p40, so a dear slab hardly moves it. It has no far-off-the-rest rule.
- **The title rules are not measured on real batches yet.** Actions → **Probe: other sets and unread
  slabs** (`scripts/probe-sale-guards.mjs`, read-only) says which cards move,
  which way, and which would lose a price.

## Every card of one Pokémon (2026-12-27)

`/pokemon/<name>` is every card we price for one Pokémon, English and Japanese
apart, and `/pokemon` is the way in. No migration: the cards are `post_items`
rows, and the list of which Pokémon have any is **row 2 of `post_facets`**,
written by `build-post-items.mjs`. Until that has run once after a deploy,
`/pokemon` says it isn't ready, and the pages carry no neighbours.

- **The name is all there is to go on**, so `pokemonOn()` in
  `apps/public/lib/market/pokemon.js` reads it against the real species list
  (`species.js`, from PokéAPI, rebuilt by `scripts/build-pokemon-species.mjs`
  when a generation comes out). Whole words, longest name first. Measured
  against TCGdex's own Pokédex numbers on 20,140 English cards: it disagrees on
  six names, three of them TCGdex's own mistakes.
- **A Nidoran keeps its sex**: cleaning a Cardmarket name takes "[F]" off with
  the attacks, so `withSex()` puts it back when the table is built.
- **Under three cards is `noindex`** and out of the sitemap. So is any filtered
  or later page. `pokemonDirectives()` is the one answer.
- **Prices are Cardmarket averages**, never UK sold prices, and say so.
- A card page links to its Pokémon from the text BEFORE the card's number,
  because sets are named after Pokémon too (Deoxys).

## Last Comp's Studio: posts made of cards, and where they lead (2026-12-27)

`/studio` is where we make "top 15" picture posts: English cards, Japanese
cards or sealed. It is ours, behind `STUDIO_PASSWORD` on `compfinder-public`
(eight characters or more). **Unset means nobody gets in.** Migration 053.

- **`post_items` is what a post can be made of**, one row a thing with a
  Cardmarket price, filled by `scripts/build-post-items.mjs` straight after the
  market build. `/sealed`, `/japanese` and `/item/<id>` read it too. An English
  card's page is still `/card/<q>`, because that is the one with UK sales.
- **One kind of price per post** (`BASES` in `lib/studio/post.js`): the guide,
  eBay UK sold, PSA 10 sold, or typed with a source. A card with no price of
  that kind blocks the save and is named. It never borrows another kind's.
- **The browser sends ids, never facts.** `resolvePost()` reads names, pictures
  and guide prices from our table; only a name edit, looked-up figures and
  typed prices come from the page.
- **One renderer** (`app/p/draw.js`) for the preview, the saved picture and the
  unfurl. `layout()` picks whichever grid makes the pictures biggest. Pictures
  come through `lib/studio/art.js`, which only fetches from the picture hosts
  our table uses.
- **A feed picture is 1080x1350 with 34px a side it can afford to lose.**
  Instagram shows posts in 3:4 frames and enlarges a 4:5 picture to fill one.
  `sideTrim()` is that strip, and both renderers add it to their margin. Not
  3:4 itself: Meta's posting API is reported to refuse it.
- **The picture sends people to the site.** Every post has a typeable address
  (`lastcomp.co.uk/p/gengar`) printed on it with a QR drawn locally. That page
  is the same list, tappable, with today's prices, a card page behind each and
  a "Find on eBay" link tagged `post-card-<code>-<number>`, so the EPN report
  says which post earned. `/links` is the one for a bio. Both are noindex.
- **Then and now** is a swipe set: cover, one card a picture (its highest or
  lowest price in 120 days against today), our address. `swings.js` reads the
  history, which is pruned at 120 days, so it may never say all time.
- **Seven kinds of post** (`FORMATS` in `lib/studio/post.js`): list, Spotlight,
  This or that, Guess the price, Then and now, What £X buys, What's it worth. The kind is in the saved JSON
  (`format`); a post without one is a list and draws byte for byte as it did.
  `pagesOf()` returns `{ items, from, hide }`: a guess draws each picture twice,
  and no caption but the second picture's description has its answers in. The
  page behind it shows them, and the caption says so. A budget post is refused
  over its budget, and prices on it always show pence so they add up.
- **"What's it worth?" answers somebody's "are these worth anything?" post**
  (`lib/studio/worth.js`, `versions.js`, `app/studio/WorthRow.js`): one picture
  with the most valuable cards and the total, a reply to paste (with and without
  the link), and `/p/<code>` with every card. Each card shows a range (what most
  buyers paid) or one price, times how many. Always eBay UK sold; a figure we
  type is starred everywhere, and Cardmarket's is only ever shown to us. A
  prerelease or a reverse holo is its own search and its own sales. Bulk with no
  price is said not to be counted. **We buy cards, so the reply and the page say
  so; the picture never does.** Kept off `/links` and the feed: it is theirs.
- **"Save video" is made in the browser, never on a server.**
  `lib/studio/video-plan.js` is the timing (8 to 15 seconds, last to first,
  ending on the address), `video.js` draws and encodes H.264 through WebCodecs
  and `mediabunny` (MPL-2.0, used as published), and only a press imports it.
  A canvas needs pictures from our own address: `/api/studio/art` takes a saved
  post's code and a place in it, never a URL. Video frames are a canvas, not
  `draw.js`, so a word or price rule belongs in `post.js`, where both read it.
  Load the font by its own name: the fallback next/font lists beside it is the
  device's Arial, and a phone without it rejects the load.
- **A Reel's words and cards stay between 285 and 1520 down, and 140 off the
  right** (`CLEAR` in `video-plan.js`, `.reel` in `tools/social/templates.mjs`).
  Instagram's feed is reported to crop a Reel to 4:5, which took the logo off.
- **"See the sales" is the working behind an eBay price**
  (`lib/studio/evidence.js`): every sale the lookup brought back, once, counted
  or left out with why, and the whole post as a spreadsheet. It reads the kept
  answer and never looks anything up. `pricesFrom()` makes the lookup's price
  and the list alike, so neither can explain the other's figure; PSA 10s go
  through `slabTiers()` there too. Its eBay links are untagged: ours to click.
- **An address never changes meaning.** "gengar" taken means "gengar-2"; only
  "Save changes" on that post rewrites it.
- **No affiliate link inside the Studio.** They would be ours to click.
- **The tray** is "Add to a post" on card, item and post pages, kept on the
  device and shown only once signed in.
- **"Dearest on eBay UK"** is the one list eBay ranks: Cardmarket suggests ten
  more cards than are wanted, every one is looked up, and the top sold prices
  make the post. A stopped or failed run changes nothing, because half a list
  looked up isn't a ranking. The two markets disagree: of 75 live cards on
  2026-12-27, 44% were over double or under half each other's price.
- **One card that won't look up never stops the list** (`lib/studio/lookups.js`):
  tried twice, passed over and named; three in a row stops. About 3 in 100
  fail on an ordinary day. A list that was dearest first is put back in order
  once eBay's prices are on it; one ordered by hand is left alone.
- UK sold and PSA 10 lookups go through `/api/price` one card at a time on a
  press, and share its cache. Fifteen cold cards is fifteen requests.

## eBay links are ads, and say so (Last Comp, 2026-12-28)

`docs/GROWTH_PLAN.md` is the current growth plan; it replaces MARKETING.md.

- **`AdNote` (`app/Brand.js`) goes above the eBay links on every page that has
  one.** eBay lists "Ad:" as accepted wording and "Affiliate link" as not. The
  old line was the second. `check-epn-tag.mjs` holds every page to it.
- **Pokémon pages carry no eBay link**, by an earlier decision. Set pages have one.
- **Only a ranked set page may claim to rank its set** (next section). The 455
  published cards weren't picked by price: 151's had no Charizard ex.
- **`/links` is the bio address**: `lib/social/daily.js` puts the last two days'
  daily posts on it, only once they have gone out.

## Set pages rank the set (Last Comp, 2026-12-28)

`/set/<slug>` is up to 20 cards in order of eBay UK sold price, off the prices
the tracker keeps (`sold_cards`), so it costs no lookups. `lib/set-board.js`
decides, `lib/set-board-store.js` reads, `set/[slug]/view.js` is shared by the
page and its picture.

- **The page lists every card in the set** (2026-12-30, `lib/set-cards.js`, `SetCards.js`), all 226
  English sets, not just the ranked ones. A card with no UK sold price sits in the order on
  Cardmarket's average, grey and labelled "European average", never as a sold price. The ranking
  below still decides the share picture, the total, `/sets` and which cards get a page for Google.
- **Cardmarket picks who gets looked up, eBay sets the order of the ranking.**
- **Not ranked**: under 3 sales, under 5 when it is over 3x off Cardmarket's
  average (a Treecko at £1,560 on 3), matched on the name alone, over 60 days old.
- **The list stops where a card never looked up is likelier to belong**, guessed
  from that set's own gap between the two prices. £1.96 had come 20th in Surging
  Sparks. Base Set's averages hold 1st Editions, so a fixed rule would empty it.
- **Five ranked cards make a ranking.** 113 sets had one on the day, 45 of them
  with no page before. A published set without one keeps its old page.
- **A ranked card gets a page for Google** (`lib/ranked-cards.js`, row 4 of
  `post_facets`, about 1,550 beside the 455 by hand). Cards are only ever added:
  21st place one week must not flip a page to `noindex`. No current price just
  takes it out of the sitemap. A list that can't be read is "don't know", so the
  page says neither canonical nor `noindex`. Read it through `rankedCards()`.
- **`/sets` and the sitemap read row 3 of `post_facets`**, written by
  `build-set-boards.mjs` at the end of the tracker's run. Until it has run,
  `/sets` is what it was. `loadAllSets()` is now `/receipts`'.

## Graded sales are kept, not thrown away (Last Comp, 2026-12-30)

About a third of what a search brings back is slabs, and the price leaves them all out.
`scripts/keep-slabs.mjs` runs last in the tracker's workflow and files each one: card, company,
grade, price, day, UK or not (`slab_sales`, migration 068). `slab_prices` is the 90-day middle for
each grade of each card. It reads saved searches only, visitors' ones included, so it costs no lookups.

- **`lib/slab-sales.js` reads a title strictly.** No company or no grade written means null, two
  companies means null, and a sale that isn't plainly the card is nobody's. eBay's own "ungraded"
  beats a title saying PSA 10. Pristine and Black Label are `special`; 1st Edition is `first`.
- **First dry run, every search held (30 Dec): 106,144 graded sales of 3,143 cards**, 17,236 from
  UK sellers, 95% saying company and grade; 9,038 prices on 3 or more sales. Under 1% were over
  3x from their own grade.
- **`/grading` is the one page that reads it.** The card page's grades still come from its own search.
- The shared searches leave PSA and CGC out for cards numbered past the set's total, so for
  those the slabs come from the tracker's and visitors' searches.

## Higher or Lower is written ahead, never picked on a visit (Last Comp, 2026-12-28)

`/play` reads row 5 of `post_facets`. `build-set-boards.mjs` writes today and the
next two days, prices included, off `lib/play-pick.js`. Prices are looked up again
all day, so a page that picked for itself would change the answers mid-game. **A
day that has started is never written again**; days ahead are picked afresh each
morning. The page's prices are that day's, and say when they were looked up.

## Vercel Web Analytics counts visitors (Last Comp, 2027-01-02)

Asked for by Connor on 2027-01-02, after the privacy page was changed to say so. `<Analytics />`
from `@vercel/analytics/next` is in `app/layout.js`, and Web Analytics is enabled on the Vercel
project. It records page addresses (a card page's includes the card), referrer, country, device,
browser and OS; no cookie, a daily visitor hash Vercel discards after 24 hours. The privacy page's
"Which pages are visited" line says exactly that: **change that page first if this changes**, and
never add custom events carrying anything a visitor typed or owns. Comments elsewhere saying
"there is no analytics here" are history.

## Pages are counted, visitors aren't (Last Comp, 2026-12-28)

`lib/page-counts.js`, called from `middleware.js` after the page has gone; migration
065. One number a day per KIND of page, and per Studio post. Never which card, no
address, no device, nothing on the visitor's device: the privacy page says so word
for word, so a new field means changing that page first. Only whole pages opened
from outside or reloaded, by browsers that don't call themselves robots, so it is a
low estimate. The morning message shows yesterday's.

**Wishlist hits** (`lib/hits.js`, `app/WishHits.js`): the front page says once when a
card reaches what you'd pay. UK sold prices only, never the guide.

**Pre-orders** (`preorders()` in `lib/upcoming.js`): a set listed there never counts
a sale from before its prerelease day, as `preorder`.

## Visitors get the lookups first (Last Comp, 2026-12-28)

`apps/public/lib/budget.js` owns it. SoldComps' free `/usage` says what is left;
the site holds the key, so jobs ask `/api/usage` (AUDIT_TOKEN only).

- **100 a day is held for visitors**, every day left in the month. The tracker's
  260 and the warmer shrink to fit and grow back when visitors don't use it.
- **Visitors may use a quarter of what's left in a day.** Past half of that,
  held prices are used and live listings aren't looked up; past all of it,
  only held prices. Counted in `public_rate_limit` as "visitors", nothing else.
- **A visitor gets a look up to 3 days old**, and up to 35 if a lookup fails. The
  card page says the day. The tracker never gets either.
- **Not looked up is never "None for sale"** (`listingsKnown`).
- `watch-lookups.mjs` tells Telegram, beside the ten-minute posting job.
- If `/usage` can't be read, our jobs carry on as before and visitors get 300.

## Articles (Last Comp, 2026-12-30)

`/articles/<slug>`, one file each in `apps/public/lib/articles/` and a line in `ALL`. The plan
is one on a Tuesday (`docs/LAST_COMP_REVIEW.md`, section 5).

- **An article goes live by itself on its date, if `by` and `approved` are both filled in.**
  They are people's names, and the page prints them. Never fill either in without being told who.
- **Until then it is a draft**: a 404 for everybody but a device signed in to the Studio.
- **Figures are written in the file with the day they were read** (`pricesFrom`), so the words
  can't come to disagree with them. Read sales with `priceCard()`, and check a left-out sale's
  seller through `marketOf()`: `itemLocation` is blanked once sales are sorted, so empty isn't UK.
- The front page, matching card and set pages and the sitemap link to live ones by themselves.

## Five things that were wrong on Last Comp (2026-12-29)

- **The nightly Cardmarket save no longer fits in one run.** The app's
  `/api/cron/prices` was cut off at five minutes, so some games stopped and
  nothing said so. It runs three times (04:30, 05:30, 06:30 UTC), Pokémon first, then
  whichever has waited longest. The morning message judges each game by itself.
  Since 2027-01-02 a run has 13 minutes (`maxDuration` 800 and `START_BY_MS`, which
  must move together). The later two runs stay until one is seen to finish everything.
- **A night only partly saved is never compared against**
  (`scripts/lib/whole-days.mjs`, `wholeDays()`): "Modern +12%" was 119 cards
  against 602. `indexSeries()` also drops a date with under half its basket.
- **Kept prices follow the rules by themselves** (`scripts/rework-sold.mjs`,
  before the tracker's lookups). When any file behind `priceCard()` changes, every
  kept price is worked out again from the saved search, for nothing. It also gives a
  card the price held under another of its Cardmarket products.
- **A set we hold cards for is never a 404.** No ranking means an unranked page,
  `noindex` under five prices.
- **`/receipts` and `/grading` read row 8 of `post_facets`**, summed in the morning
  by `build-set-boards.mjs`. Row 7 is the rework's mark.
- **Visitors' searches are kept too** (`searchedSince()`, 2027-01-01). The tracker went by its own list
  and paid again for cards the site had just looked up. The same step now takes in any card's ordinary
  search from the last 35 days newer than the price we hold, so its price, sales and set page follow.
- **What a seller keeps**: every price here already has postage in it, so
  `netPence()` never adds it. `privateNetPence()` is for people selling their own
  cards: no fee, but Buyer Protection is inside the price a buyer sees.

## eBay sold prices, kept over time (Last Comp, 2026-12-28)

`soldcomps_cache` is overwritten, so nothing remembered what a card sold for.
`scripts/track-sold.mjs` (Actions → **Track eBay sold prices**, 06:40 UTC) looks
up to 260 cards a day and keeps each counted sale by day: migration 054,
`sold_cards` and `sold_sales`. The Studio uses the kept price; no chart reads the
history yet.

- **Studio → Price builds decides what the lookups go on** (migration 055,
  `sold_builds`): eras and sets, a lowest price, once or weekly. Each morning is
  the 100 fastest sellers, then the builds, then the 20 dearest of every other
  set (about 3,850 at £5 and over, so those come round slowly). Rules in
  `apps/public/lib/studio/builds.js`, shared by the screen and the job so the
  cost it shows is the cost it has. A build follows an ERA, so a new Mega set
  joins by itself. The site only files a build; the job runs it.
- **A build can take the dearest few of each set** (`per_set`, migration 056,
  counted by `rankCards()`), and `eras: {all}` is every set. Builds take TURNS
  each morning, or a 3,900-card one would hold up a weekly one for a month.
- **A lookup that fails waits three days** (`tried_at`). 3 of the first 20 did,
  and retried daily the same dead searches would eat the allowance.
- **A price under eight days old is used in a post for nothing**
  (`withEbay()`), with the day it was looked up on it.

- **Cardmarket picks which cards, eBay prices them.** The 100 that sell
  fastest are looked up daily. A look returns dated sales, so a card looked up
  once a week still gets a daily history.
- **260 a day is the ceiling** (`DAILY_LIMIT`), about 8,000 of the plan's
  10,000. A second run the same day only gets what is left of it.
- **`extra` goes past the 260**, for one-off builds only, and only when somebody
  types a number into the workflow. The morning run never does.
  `--whole-sets` spends it finishing sets one at a time (`wholeSets()`).
- **It asks /api/price with `daily: true`**, which our token alone may use: the
  24-hour cache would otherwise hand a daily job yesterday's answer.
- **The price kept is `priceCard()`'s**, off the catalogue row, so it is the
  card page's own. A sale a later look sees and refuses is taken out; one it
  doesn't see stays. Raw sales only in `sold_sales`; the PSA 10 median is on
  the card's row.
- Five failures in a row stops the run, since a spent month fails every card.

## Condition (Last Comp, 2026-12-31)

- **Few sellers say.** Of 439 published cards, 7 had three sales each saying near mint and played,
  with a real gap, among those the price is made of; 37 with every seller counted. So the headline stays every condition together.
- **It is picked from a list, never typed** (31 December): Any, or one of eBay's four (near mint, lightly,
  moderately, heavily played), each on its own. **Never two as one**, decided 31 December. On the big search
  box and on a card's page, kept in the address as `?condition=`. `lib/condition-ask.js`. A typed "LP"
  only comes off so the card is found. "120 HP" is the Pokémon's; "4/102 HP" is a condition.
- **Picking one changes the price itself** (`pickedPrice()`): the big number, the offer verdict and the
  shared picture and link. The chart and the workings stay every condition, and say so.
- **`conditionLine()` answers where we have no price for it.** Where UK sellers lead, overseas sales only give a percentage gap, never pounds.
- **The collection takes the price of the card's own condition, or says "not adjusted for wear"**: also for
  "Played", which doesn't say how played, and damaged, which eBay hasn't got. Never a made-up percentage off. Near mint prices only where the owner picked it (`said`): before this every card
  was put down as NM without being asked. New ones start as Not set.

### Condition off eBay's own list, and accepted offers (migrations 069 and 070)

`scripts/price-conditions.mjs`, in the tracker's workflow between the sweep and the tracker: a UK price
for each condition, for cards from before 2017 at £50 or more (about 450), each about once a month,
80 lookups a day at most out of the 260. Rules in `lib/card-condition.js` and `lib/offers.js`.

- **SoldComps ignores a condition it doesn't know, without an error**, and sends every sale. "Lightly
  Played (Excellent)" needs both capitals. So nothing is saved unless every pair of searches differs.
- **Four searches a card, six lookups**: near mint, the other three together, then lightly and moderately only
  to say which sale is which. What is left is heavily played: the same list as asking, but for 1 sale in 164.
- **Fakes are listed as near mint** (Shining Charizard at £6 to £17), so near mint has to make half what
  worn ones do, and a sale under two conditions is in neither. Three sales a side.
- **`keptBands()` drops only the one that doesn't fit**: near mint under the page's own price, moderately or
  heavily played over it, or a worse condition over a better one. They ride on the sales as `kept`. A card we never
  searched this way says "no price", not "too few sales".
- **On ten cards** near mint had a price on all, lightly on 8, moderately on 4 and heavily on 2.
- **An accepted Best Offer comes back at the ASKING price.** `hydrateBoa` finds about half of what was
  paid, for one more lookup a search. Kept in `offer_prices` and put on the same sale wherever it turns
  up. About 1% off a price, usually, but Kyogre ex 94 went from £245 to £128: with the real prices in, a
  £600 sale was far enough out to be dropped.
- **SoldComps' terms (read 31 December 2026) let us show and keep the data**, and forbid selling it on
  as a feed or an API.

### Stamped copies are priced apart (`lib/stamped.js`, 2026-12-31)

Zarude MEP 088 read £7.14, made of a £3 card and the £10 Pokémon Center one: the same name, number and set on
Cardmarket, so only titles tell them apart. When three counted titles say stamped or Pokémon Center, three don't, and
the first make 1.4 times the second, the stamped ones go as `stampedCopy` and the page says what they sell for.

- **"MEP 088" or "Black Star Promo" names the promo set** (`namesPromo()` in `caveats.js`). Core wants the
  whole set name, so the page used to doubt nearly every promo sale.
- **The gap is the point.** Plenty of promos were only ever sold at the Pokémon Center, and keep every sale.
- **Set cards too**, because a stamped promo shares their page: Skitty 64 read £35 for a £2 card.
- Asked for the stamped one, it is the other way round.
- Measured on 3,303 kept prices: 27 moved, none lost, nearly all down.

## Shared searches: a dozen cards at once (Last Comp, being tested, 2026-12-29)

eBay reads `ascended heroes (001,002,003)` as any of those numbers, so one lookup can
serve a dozen cards. Twenty by hand on Ascended Heroes: groups of 12 worked, 23 were too
wide, and two thirds of what came back was from abroad, whose postage makes a 99p common
£8. So `/api/price` takes `ukOnly: true` from our own jobs (`lib/uk-only.js`, SoldComps'
`sellerCountry`), and each sale is checked again because eBay may send others.

- **Actions → Sweep a set with shared searches** (`sweep-set.mjs`) searches by kind of card:
  valuable, ordinary, reverse holo, ball patterns, then one at a time. `save` keeps prices per
  printing (migration 067). `room` does every set still due, past half the day but never into
  visitors' lookups.
- **First run, 25 searches: 23 answered, all 5,367 sales from UK sellers.** Of 271 cards,
  166 had 3 or more sales and 123 had 5. Almost every ex, ultra rare and special
  illustration rare priced, 22 of 24 within 10% of the price we keep. Commons and
  reverse holos mostly didn't: a dozen cards in four printings share one page.
- **The card numbered as the set's total is searched alone** (217/217 matches every title).
- **First sweep by kind of card: Prismatic Evolutions, 46 lookups.** On 5 or more UK sales:
  78 of 80 valuable cards, 66 of 67 Master Ball patterns, 62 of 100 Poke Ball ones, 29 of
  100 reverse holos, 16 of 88 ordinary copies. 23 of 27 were within 10% of the price we keep.
- **Cheap commons are short of sales, not of searches**: only 2 of those 8 pages were full, so
  there was nothing more to find. They sell off "pick your card" lists, which can't be read.
- **Every morning before the tracker** (`--due`): whole passes, valuable cards weekly, the rest
  monthly. `sweep_runs` says what is due, and the tracker takes what the sweep used off its share.
- **Every English set from 13 January 2027** (`FULL_FROM`, when the month's lookups start again):
  `FULL_SETS`, 18,300 cards, about 5,200 lookups a month out of 70% of the day's. Before that it is
  Scarlet & Violet, out of half. It isn't promos, decks, kits or galleries.
- **Older sets go by name, number and total**: `jungle (1/64,2/64)`. Of Jungle's first 30 cards 29
  had five sales that way, 16 by bare number, 9 by total alone. A new set needs a line in
  `SV_ERA` or `FULL_SETS`, and a total.
- **1st Editions are left out of the sweep's price** for sets before 2002 (`VINTAGE`). A card's own
  page still counts them, so those sets' prices are never passed on.
- **A swept price is passed on to the card's own row** (`handOn()`): five UK sales, over four days
  since the last look, within 1.5x of it. So rankings and charts get it and the tracker needn't ask.
  It is stamped 23:59:59 the night before, which is how the Studio knows its PSA 10 is older.
- **What it costs**: condition prices get about 24 lookups a day instead of 54, so about 180 of
  the 450 older cards have a current one at a time. The tracker gets about 55.
- **`lib/price-gauge.js` is a guide, never a price**: the middle half of what "pick your card"
  lists charge for commons, reverse holos or Poke Ball patterns in a set, one vote a listing, eight
  at least. eBay doesn't say which card went, and the price is likely the list's lowest. Only
  for a cheap card with under three sales, never in a history or a ranking.
- **Sets from Mega Evolution back to Black & White get those guides alone** (`scripts/lib/guide-sets.mjs`,
  2026-12-31): two lookups a set, 125 in all, monthly. A list counts only if it names that set and no
  other. On the first run 21 of 63 had a guide of their own; a thin set takes its whole era's (20 lists or more),
  and Black & White had too few even so. Older sets are not looked up. Under a euro on Cardmarket
  and no guide says "Under £1".
- **Pages show them through `lib/printings.js`** (set pages' "Every card", card pages' "Each
  version"): three sales or a guide or a dash. Under five sales, a price over 3x the going rate
  isn't shown (Okidogi's ordinary copy read £11.62). The ordinary copy takes the price its page
  already leads with. Those reads spend nothing, and failing never takes a page down.
- **eBay's own Graded condition reaches us as "New (other)"**, ungraded as "Pre-owned"
  (`apps/public/lib/strays.js`): 85% of 18,000 of the first named a grade in the title, under
  0.1% of 114,000 of the second did. So `priceCard()` drops it from a raw price whatever the
  title says, then anything over 2x (4x on old sets, and leave that: 3x took a £24 card to £3) or (recent sets only) under 0.4x the middle of five or
  more, unless that is over a quarter of them. The price is an average, not a median: one £3,078
  slab had Umbreon ex at £942. Core does neither; the app's house pricing does the first (`sale-guards.js`).
- **A collection row has a `printing`** (`lib/collection.js`), picked by the owner and kept on
  their device. Another version is never valued at the ordinary copy's price: its own, or
  "rough guide" (the middle of the range), or nothing. `loadHoldingsData()` hands the versions
  over by card id; changing the version never counts as a move.
- **The collection's value line is each card's own sales** (`worthOverTime()`, `lib/sold-weekly.js`):
  the movement comes from dated UK sales of that version, else the guide, and is set to
  today's price so it ends on the total. Never join sales onto today's price: that price sits 16%
  above a card's latest sales on average, so every collection would jump in its last week.
- **Shop-stamped, sealed and "5 of" sales are nobody's** (`anotherThing()`): Lechonk 155/198's
  Pokemon Center promo made its reverse holo £9.71. A sale or price a later sweep refuses is
  taken out. After changing a rule run it with `again`: the searches are held for a day.
- **"Scarlet & Violet" searches by 019/198** and no set name, which works (12 of 12 cards).

## Is it worth grading? (Last Comp, 2026-12-27)

`apps/public/lib/grading.js` owns it, for the card page
(`app/card/[q]/GradingPanel.js`) and the `/grading` list. It compares selling
raw now with selling a slab, both through `netPence()` in `lib/verdict.js`,
less the visitor's own grading cost and postage. No request of its own, ever.

- **Never a chance of a grade.** Sales can't say, so nothing does.
- **Three sales or no figure**, for a grade and for the raw card
  (`gradedMinComps`), and the gap is said out loud. "You need a PSA 10" is
  only printed when the 9 is priced too; under a tenth of the raw price is
  "only just pays".
- **A worse grade that sold for more than a better one loses its figure**
  (`inOrder()`), or the thinner of the pair does: a real Umbreon VMAX had seven
  PSA 8s dearer than twenty-three PSA 9s, and the first draft said an 8 pays.
- **Companies are kept apart here**, unlike the engine: the visitor pays one
  of them, and their prices differ.
- **Grades are priced off `withSlabs`, never `allComps`** (`priceCard()`). On 29 December slabs
  were taken out of the raw list and the grades went with them: the panel, the PSA 10 prices and
  `/grading` were near empty for a day.
- **One slab sale at over ten times the grade below shows no price** on the card page (`loneHigh()`,
  2026-12-31). With five sales or more, 99 in 100 PSA 10s were under 11 times the 9; with one, 31% were over 10.
- **Slab sales go through `slabTiers()`**, which judges each as if that slab
  were the card. Core's `gradedBreakdown()` only checks the name, so Japanese,
  proxy and other-number slabs got in. The Studio uses it too.
- **The starting cost is ACE's published £18 (Basic), called an example.**
  PSA's UK price and insured postage could not be confirmed, so postage starts
  blank and the answer says "before any postage". Recheck `EXAMPLE_FEE` now
  and then; it carries the date it was read.
- **`/grading` is off the graded sales we keep** (`slab_prices`, 2026-12-30), listed each
  morning by `build-set-boards.mjs` AFTER `keep-slabs.mjs`, so it covers every card we price,
  not the 455. UK sales only on both sides, five each. Near mint raw where the card's page has it.
  `rawTooLow()` drops a card whose slabs at 6 or under sell for more than our raw price: only
  worn copies of it sell raw. Under `MIN_BOARD` cards it says so and is noindex.

## The copy on the shelf is only the same card if it is the same printing

A batch row is matched against our live listings and our own price history on
the collector number plus one word of the name (`cardKey()` in
`apps/app/lib/stockcheck.js`). That key cannot tell a Shedinja 14/107 from a
Shedinja 14/107 **Reverse Holo** — same number, same name, different card,
different price — so rows were reading `In stock · £2.37` off a copy we hold in
the other printing, with a `▲ £6.62 vs listed` delta drawn between the two.

The engine settled this one screen earlier: a reverse holo comp in a plain
card's set is `variantMismatch`, learned when a £7.97 Reverse Holo landed in a
£2.34–£3.48 comp set. `printingOf()` is the same reading in a third place —
the spelling `\breverse\s*holo\b` that core and `carduploader.js` already
agree on, off the TITLE, because CardUploader's own `*C:Finish` column is blank
on 25 of 30 reverse holos.

- **A slab rides the same rule.** A PSA 10 on the shelf is not evidence about
  the raw copy in the run, and the gap is multiples rather than pennies. Read
  through core's `subjectGradeFrom()`, so the "not graded, raw" guard comes
  with it; grades kept apart, companies pooled, as everywhere else.
- **It errs toward a match.** A difference has to be written in both titles
  before it counts — a slab whose grade won't parse is still a slab, not a
  different one. Splitting too eagerly is the expensive direction: the shelf
  copy stops being mentioned at all, which is how a second copy goes up at
  half what its twin is asking.
- **A SKU match is still exact.** A SKU is on the sleeve of one physical copy,
  so it cannot be the wrong printing of it.
- **The near miss is shown, never counted.** `stockedMatch()` in `Panel.js` is
  the one reading of "we already stock this card", and the count, the filter,
  the delta, the diagnostic CSV and — the one that spends money — the graded
  sticker's "what we already ask on eBay" all go through it. What the row shows
  instead is `Not this printing · non-reverse`, because "we have the other one"
  is worth knowing while you price this one, and a match that silently
  disappeared would look exactly like a card we had never listed. The count of
  those rows sits beside the in-stock filter for the same reason.
- **"Last priced" is per printing too.** One newest row per card key had the
  reverse priced last Tuesday answering for the plain copy priced this morning,
  purely by being newer.

## 👍 / 👎: what the app has been told about its prices

Three signals say whether a price was right. An **override** already said
"wrong, and here is the number" (`price_checks.note`: "Priced by hand at £X,
overriding £Y"). What was missing was a **👎 with a reason** — wrong, and
which way, without typing a figure — and a **👍**, without which an accepted
price and a price nobody read are indistinguishable, so the overrides alone
only ever described the misses. `PriceFeedback.js` is on every priced Batch
row (sheet and cards) and on a Quick Search deep dive; `lib/price-feedback.js`
owns what a vote means, `lib/feedback-store.js` is the only file naming
`price_feedback` (migration 046), and it degrades until 046 is run.

- **A vote never moves a price.** It is evidence for a MEASURED rule change:
  `node scripts/export-feedback.mjs --out feedback.json` writes the latest
  vote per card plus every override, with a summary (votes by reason,
  overrides by direction, median gap), and a change is judged on how many 👎
  it fixes against how many 👍 it breaks — the audit harness's discipline.
  `check-feedback.mjs` greps that core, the house rules and Last Comp never
  read it.
- **A down asks why**, from a fixed list (`REASONS`; add keys, never rename —
  a renamed key orphans every vote cast under it).
- **Each row carries what the price was built from**: the app's figure, the
  engine's under house pricing, any override, what was SHOWN (a 👍 on your
  own price agrees with you, not the engine) and the comps used and excluded,
  cut down exactly as a saved run stores them (`slimRec`).
- **Append-only.** Tapping a lit thumb writes a `clear`; the latest row per
  card (run + position, or a Quick Search query) is its verdict. A saved run's
  votes are one read per run, never one per row.
- **App only.** Anonymous votes on Last Comp would be noise and a thing to
  game, and would need bot protection of their own.

Still to do: listed price against what actually sold and how fast
(`ebay_sales`), the one signal that is not anybody's opinion.

## Your rules for a card: "these sales aren't this card"

Asked for 2026-11-25: a plain card auto-priced off prerelease-STAMPED sales,
which the engine only drops from an ordinary card's pool when they say
"prerelease" — "stamp", "stamped" and "staff" get through (the mirror of the
stamped-card rule, still unmeasured; see the stamped section). Add copies →
🔍 see sales → **＋ add a rule for this card**: tick kinds (stamped, graded,
lot, other language, reverse holo, 1st Edition), type words, leave a note.
`lib/price-rules.js` owns what a rule means, `lib/price-rules-store.js` is the
only file naming `card_price_rules` (migration 050).

- **Per card, kept, applied wherever it is priced through the house route**:
  `/api/batch-comps` and the pricing worker load the account's rules and hand
  them to `priceFieldCards`, so the Add copies tab, the queue and the Batch
  screen's house rules all filter the same way. `prefilterComps` checks the
  rule FIRST and the sale goes out as `yourRule`, shown and restorable.
  The key is `ruleKeyFor()`: name, number, set, printing, language — never the
  condition. Core and Last Comp are untouched.
- **Applied at once on screen, no new search** (`applyCardRule` in
  `lab-draft.js`) to every row of that card in the batch: the figure is
  re-worked by the house rules, a price that was the old figure follows it, a
  typed one stays, picks and Checked go. Removing the rule brings back only
  what the rule took out.
- **A word in the card's own name never trips a rule**, and words are whole
  words ("stamp" is not "unstamped").
- **Every rule is also a 👎** ("wrong card in the sales", surface `lab`) with
  the rule in the comment (`[rule: stamped, word:x] note`), and
  `export-feedback.mjs` tallies those tags and exports the rules. A kind that
  turns up on many cards is the case for a rule on every card — argued from
  a probe, never switched on from the tally alone. Stamped was the first, and
  is now on for every plain card (see the stamped section).
- **Before 050** the rule still applies to the batch on screen and says it
  couldn't be kept.
- **A note on ONE sale** ("✎ why not?", asked for 2026-11-25): an automated
  pick you untick keeps its place in the table, and takes a reason
  (`SALE_REASONS`) and a few words. Kept on the batch row (`saleNotes`, never
  sent to eBay), sent to feedback as its own 👎 (`[sale: why] text — "title"`,
  keyed per sale so two notes on one card both count), tallied by the export,
  and — when the reason is a rule kind and you tick it — made this card's rule
  in the same step. A rule keeps your picks, less what it took out.

**The app is 1600px wide, not 1080** (2026-11-25), and **the Add copies table
never scrolls sideways**: fixed column widths, text wraps, File hides under
1200px. Scrolled sideways, the tick column went off the left edge and rows
looked as if they had no checkbox.

**Holo, Non-holo and Reverse holo are three rule kinds** (2026-11-25). The
note reason "Other printing (reverse/holo)" only ever made a reverse rule, so
a Camerupt rule meant for "Holo" titles caught nothing. `holo` never trips on
"non-holo" or "reverse holo".

**The global version is measured by `scripts/probe-stamps.mjs`** (Actions →
Probe: stamped sales on plain cards). Read-only: for every plain card in Add
copies batches and the Batch screen's saved runs it counts the COUNTED sales
core's `isStampedTitle()` calls stamped and re-works the house price without
them, and over every cached search it counts how sellers spell a stamp and
which titles only a wider pattern (bare "staff") would catch.

## A price you set beats a price we worked out

The engine answers from comps. Sometimes you know something it cannot — the
card is signed, every comp is the reverse holo, a customer has already agreed a
number, or SoldComps came back with nothing and the card still has to go in a
box with a price on it. **Every price in the app is now editable**: on the
Batch rows (table and cards alike), on a Quick Search deep dive, and on the
Show Desk, where the sticker itself can be typed.

`apps/app/lib/price-override.js` owns what the number means, and three rules
hold it together:

- **The recommendation is never edited.** `finalPence` stays exactly what the
  engine produced and `overridePence` sits beside it. That is what makes an
  override one click to undo, and it is what keeps a corpus honest —
  `recurse-batch.mjs` re-prices a downloaded run and compares against
  `finalPence`, so a hand-typed number overwriting it would poison the only
  measurement we have of whether a rule change helped.
- **Everything that spends money reads `effectivePence()`, never
  `finalPence`.** The eBay upload CSV, the bulk lister, the sticker ladder, the
  saved run and the price history all go through it. A caller that reads
  `finalPence` is not a cosmetic bug — the screen shows your £40, the file
  uploaded to eBay carries the app's £12.49, and nothing anywhere says they
  disagree. `check-override.mjs` greps the money-out paths for exactly that.
  The two places that legitimately keep the engine's figure are the ones making
  a statement about the MARKET rather than about a price: "sellers asking above
  recent sold", and the "under" badge on a cheap live listing.
- **An override is loud.** Every screen marks it and says what it replaced,
  every export carries both numbers, and the note (one sentence, one
  definition) travels with it. A price nobody can tell was typed by hand is
  indistinguishable from one the tool stands behind, and knowing which is which
  is the whole proposition.

Three more things worth knowing:

- **A card the app could not price still takes one.** That is the strongest
  case for typing a number, so `withOverride(null, pence)` builds a minimal rec
  around it, marked `dataSource: "override"` and carrying no comps — because
  there were none.
- **An overridden row leaves the review queue.** The queue asks "do you agree
  with this?", and a row carrying your own number has answered.
- **A price you set is never held back from a sticker**, which is what the hold
  is asking for rather than an exception to it. It still goes through the cash
  ladder: what you type on the Batch screen is an eBay price. What you type on
  the Show Desk is the label itself, so that one is NOT rounded — rounding a
  number somebody typed onto a sticker is the app arguing with the person
  holding the pen.

**Three copies of a run all have to hear about it**, because the one you list
from is whichever you reach for next: React state, the `cf-batch-live`
sessionStorage copy, and the saved run in Supabase. The saved run is patched
row by row (`updateItemRec`) rather than re-saved — saving creates a NEW run,
and an afternoon of corrections would leave a saved-runs list of near-identical
megabyte copies with no way to tell which one you were listing from.

**Price history gets a NEW row, not a correction**, and that is forced as well
as right: `price_checks` grants select, insert and delete and no UPDATE policy
(`supabase/schema.sql`), so an update would quietly change nothing — the worst
possible outcome for a record. It is also the truer account, since
`buildHistoryIndex()` reads the most recent row per card and "last priced"
should become your number the moment you set it. No migration: the engine's
figure rides in the existing `note` column, which the History screen already
shows.

## A card we could not price is £0.00, and £0.00 stops the run leaving

The engine returns `finalPence: null` for a card it cannot price — a SoldComps
timeout, comps that were all excluded, a slab below `gradedMinComps`. That is
the honest answer and the public page needs it. What the **app** used to do
with it was the problem: the eBay upload export left a row it had no price for
exactly as it found it, and a CardUploader CSV arrives with a placeholder
`*StartPrice` on every row — **£2.49, the same figure as the engine's own
floor**. So a card nothing had checked went up at £2.49, looking on every
screen and in the file identical to a card the engine had genuinely priced at
its floor. A £40 card can leave that way and the only evidence is a row that
read as blank on a screen nobody re-read.

`apps/app/lib/zero-price.js` owns the fix, and the two halves only work as a
pair — a zero that can be exported is just a different wrong number in the
file, and a guard with no zero behind it is a warning about nothing.

- **No price is written as ZERO, not as blank.** A dash is what the eye skips:
  it says "nothing to report here", which is the opposite of the truth on a row
  nothing has priced. £0.00 is not a cheap card, cannot be read as one, and
  eBay itself refuses to list at it. The poison value is the point.
  `exportPence()` is the one place it comes from, so a caller cannot pick its
  own fallback and teach one export the rule while the next stays quiet.
- **Nothing that spends money leaves while a zero is in the run.**
  `exportGuard()` refuses the eBay upload CSV and the bulk lister, and it
  **names the cards** — three of them, then a count — because a refusal you
  have to go hunting behind is one that gets ignored. A hard stop rather than a
  warning: the whole class of fault here is something that was on screen and
  did not get read.
- **The bulk lister used to filter the unpriced rows out and say nothing**,
  which is the same silence in a different shape — you list 87 of 89 cards and
  find the other two weeks later. It refuses the whole run now.
- **The diagnostic exports still go.** Export CSV and Download this run carry
  the zeros rather than being blocked: they are how you SEE which cards are
  wrong, and blocking the sheet that shows the problem is the one thing that
  makes the problem harder to fix. Both write `0.00` in the price column, so
  they and the upload file agree about what a card nothing priced is worth.
- **A row this run never saw keeps its original price.** Only rows that were
  IN the run and came back without one are zeroed — the run has no opinion
  about a card that wasn't in it, and overwriting those would be the same
  quiet damage in the other direction.
- **`effectivePence()` still returns null, and `packages/core` is untouched.**
  Every caller counting priced cards or holding a sticker back depends on
  null; a zero leaking in there would read as a card priced at nothing rather
  than a card not priced. And the public page must never render "£0.00" — that
  is Last Comp quoting a stranger a price it does not hold.
  `check-zeroprice.mjs` greps both boundaries.

**The way out of a zero is the override.** Type a price and the row is priced,
the guard clears, the review queue lets it go — that path was already built and
this rule is what makes you use it. `parseOverridePence` refuses `0`, so a zero
can only ever mean "nothing priced this".

## A show sticker is not a listing price

The Show Desk checks stock out to a show (migration 016), and those open
`stock_checkouts` rows are the show stock list — so the pool needs no table of
its own. **"🏷 Price this pool" on the Show Desk goes to
`/panel/batch?pool=show`**, which prices everything that is away and hands the
prices back as sticker prices. In the URL, not in state, for the same reason a
saved run is: state is the thing a remount throws away.

`apps/app/lib/showstock.js` owns both rules, and `packages/core` is untouched —
a price for a table at a show has no business changing what Last Comp tells a
stranger their card is worth.

- **The ladder is cash, not charm.** `finalPence` sits on a 50p ladder off a
  £2.49 floor because that is what an eBay listing wants; nobody hands 50p
  pieces across a table. Stickers round to £1 to £20, £5 to £100, £10 above,
  ties up. £2.49 and £2.99 landing on neighbouring rungs is intended. The
  resolution loss at the bottom is real: below about £2 everything collapses to
  £1, which is right for a show table and wrong for bulk — that wants a "3 for
  £5" tub, not a label each.
- **What we already ask on eBay is on screen, one click from being the
  sticker.** Read through `checkRow()`, the same lookup the results table uses,
  so there is no second SKU match to drift. A listed price adopted this way
  rounds to the POUND (`toPoundPence`), never down the cash ladder: the ladder
  is for figures we derived, and £22.49 becoming £20 because the rungs step in
  fives would give away £2.49 nobody agreed to. "not listed" means we don't
  know — checking a card out by ENDING its listing rather than zeroing the
  quantity drops the row from `ebay_listings` on the next sync.
- **A sold card is still a row in `ebay_listings`, so "★ Recommend show stock"
  has to check the quantity.** eBay's out-of-stock control leaves a sold
  fixed-price listing in the ActiveList with the quantity zeroed — same item
  id, same price, still "active" to the API. Ranking live stack cards by
  listing price therefore put cards that had already sold at the TOP of the
  shortlist, since the expensive ones are the ones that sell. `stockcheck.js`
  owns the one definition (`isListingAvailable`), a missing quantity is
  UNKNOWN rather than zero, and the count left out is on screen with what to
  do about it. Stacks → **Reconcile** had the same blind spot for the same
  reason and now calls those rows "out of stock" — which, for anything that
  sold more than 90 days ago, is the only evidence there is, since
  `ebay_sales` doesn't reach back that far.
- **Any sticker can be set by hand, and a hand-set price beats a hold.** The
  gate below is a default, not a verdict — someone holding the card knows more
  than the comps do. Typing a price on a held row is what makes it printable,
  which matters because the alternative is carrying that card to the table with
  no sticker on it. Whole pounds only: `labelPrice()` rounds to the pound, so
  accepting £7.50 would quietly print £8. Overrides are keyed by position in
  the run, flow to both the label file and the write-back, and a saved run
  re-opened at the show rehydrates the prices it wrote — a reprint has to say
  what the first print said.
- **A thin price is HELD, not printed.** Low or no confidence, or a price built
  from active listings, gets no sticker. Everywhere else a bad price is
  absorbed or editable; this one is stuck to a card and carried to a table,
  where the only correction is peeling it off in front of a customer. Nothing
  is held quietly — the count and the reason are both on screen.
- **A sticker can also be typed at the desk.** ✎ £ on a Show Desk row sets or
  clears `sticker_pence` directly — for the card added to the box after the
  run, or a price you have changed your mind about with the table in front of
  you. Neither is worth re-pricing 43 cards for. Same rule as the box in the
  sticker panel, deliberately: whole pounds, refused rather than rounded, and
  not put through the ladder, because a sticker typed anywhere is the label
  rather than an eBay price. A price overridden on a RESULT is the other thing
  and is laddered like any other — see the override section above.
- **Stickers are written back on a click, not silently**, onto the checkout
  they came from, matched by SKU rather than row order — the results list gets
  filtered and re-sorted, and a sticker on the wrong card is a card sold for
  the wrong money. Held rows are skipped rather than written null, so a card
  keeps a good sticker from an earlier run. `£ Sold` then pre-fills from it.
- **The desk says what is still to run when it OPENS**, not when you press
  save. Migration 024 used to announce itself by refusing a sticker price with
  the card in your hand and a customer waiting — the one moment nothing can be
  done about it. `apps/app/lib/desk-setup.js` asks three cheap questions after
  the desk has rendered (never before: on venue wifi that ordering is the
  difference between a warning and an obstacle), and says what each pending
  migration costs you today rather than naming a database object. **A probe
  that fails is not a missing migration** — a dropped connection, a timeout, an
  RLS refusal all read as UNKNOWN and say nothing, because the person reading it
  is at a show and cannot check. Never rendered in counter mode: a filename and
  "one-off setup needed" read to a customer like a till about to go down.
  **Migration 026 (the want list) is no longer warned about** — asked for on
  2026-11-01; the want list still degrades quietly until it is run.
  `scripts/check-migrations.mjs` is the whole-database version and is right for
  a terminal; twenty round trips to report on the price guide is not what
  anybody wants at a table.
- **Labels for the ticked cards need no run.** 🏷 Labels on the away list's
  bulk bar writes the label file straight off the `sticker_pence` the ticked
  checkouts already carry (`checkoutLabelRows()` in `labelexport.js`), not
  re-laddered, cut to the width the Batch screen remembers. A ticked card with
  no sticker is named and left out, with a link to price just those —
  `/panel/batch?pool=show&ids=…`, the pool narrowed by checkout id. 💷 Price
  these does the same for whatever is ticked.
- **A stack or a SKU batch can be listed and picked from.** Choose a stack
  or type `BP` under Check stock out (or both, to narrow) and the cards still
  on the shelf are listed — a stack alone in the order they sit, otherwise
  in SKU order — none ticked. Letters alone name a batch exactly (`B` is never `BP12`); a digit
  makes it a plain prefix (`skuInBatch()` in `showfilter.js`).
  A card counts as out if its stack card is flagged OR an open checkout of
  any pool names it (`isCardAway()`): the flag is one column, and returning
  one of two open checkouts for the same card clears it while the other is
  still out — BC1 showed on the shelf that way on 2026-10-10.
  And a card that SOLD on eBay stays an unpulled stack card until somebody
  commits the Pull Sheet, so the picker reads `offSaleReason()` in
  `stockcheck.js` — the same reading Stacks → Reconcile uses — and leaves out
  sold and sold-out cards by default, counted, with a toggle (BA1, the same
  day).
- **Migration 024** adds `sticker_pence` to `stock_checkouts` and `pool_name`
  to `price_batches`. `pool_name` is read and written OPTIONALLY: migrations
  here are applied by hand, so the code always ships first, and Postgres
  rejects a whole statement that names a missing column — a required one would
  take out the saved-runs list and every save with it, show-related or not.

## What a bulk action acts on is what you can see

The away list is the show stock list, and it was one flat list in the order you
happened to pack it — fine for a dozen cards, useless for two hundred with a
customer holding one up at the table. `apps/app/lib/showfilter.js` is the
search box, the sort and the filters over it: SKU, card name, event and stack
searched together with tokens AND-ed and order-free, so "215 umbreon" and
"umbreon 215" land on the same row, and both sides flattened through one
`normalise()` so "pokemon" finds "Pokémon" and "215/203" finds the number as it
is written on the card.

**`selectionFor()` is why the file exists.** The desk's convention is that
ticking nothing means "all of them", which was unambiguous while the list
showed everything: search "sunday", press ↩ Return to spots, and Saturday's two
hundred cards get filed too — silently, because the rows that moved were never
rendered. So "all" means all of what is on screen, a ticked row the search has
since hidden is not acted on either (it keeps its tick and comes back with it),
and every count on the buttons comes from that one function.
`check-showfilter.mjs` pins it, along with a grep against the old inline
convention coming back.

**A tick survives a new search, for the filing buttons** (asked for
2026-11-01). Sending a dozen particular cards to the toploader box is search
one, tick it, search the next — and under the rule above each new search
dropped the ticks before it. `tickedAcrossSearches()` is what To toploaders,
Return to spots, the binders, a stack, Labels and Price these now read: every
ticked card wherever the search has moved, and with NOTHING ticked still only
what is on screen — the half that filed Saturday. The cost is a forgotten
tick, so the note under the search counts the ticked cards it is hiding,
**Show ticked** lists just those, and **Untick all** clears them.
`selectionFor()` is unchanged for everything else.

**The bar is three choices, not a dozen buttons** (2026-11-01):
**↩ File back** (spots, Reallocate, a stack, a new stack, each case),
**🏷 Price & labels** (Labels, eBay price → sticker, Price these) and **£ Sold**
on its own, because it is the one that ends listings. `app/panel/Menu.js` is
the dropdown; opening one runs nothing.

**A sale is the one bulk action where nothing ticked means NOTHING.**
**£ Sold (N)** on the away list's bulk bar marks the ticked cards sold at
once, and reads `tickedOnScreen()` rather than `selectionFor()`: filing the
whole screen by accident is put right by filing the cards again, while a sale
ends listings and pulls cards. A tick the search hides still is not acted on.
Each card goes through `sellLine()`, the same as £ Sold and the deal. Every
price starts at its sticker and can be typed over or cleared (sold with no
price, as £ Sold allows), or one lot total splits back over the cards through
`splitDeal()`. `bulkSalePrices()` and `bulkSaleBlockers()` in `deal.js` own
that, and the sale is refused, naming the cards, when a price box holds text
that isn't a price or a lot total would book an unpriced card at £0.

Two smaller rules worth keeping. **A card with no sticker sorts last in both
price directions** — treating it as £0 would head the cheapest-first list with
the cards that have no price at all, which is the opposite of what that view is
for. And **the event and stack dropdowns are built from the rows themselves**,
so an option that filters to nothing can't be offered; they don't appear at all
until there is more than one to choose between.

The row chip and the "still sellable online" filter both read `listingState()`
— a filter that finds three cards the chips call hidden is the kind of
disagreement nobody notices until one of them sells twice.

## The list turned round to face a customer

Tested at a show on 2026-08-29 before any of it was built: someone asked *"do
you have any gengars"*, the Show Desk was searched in front of them, and cards
sold that were in a box under the table. **What that proved is not that the
software works — it is that stock nobody can see converts the moment somebody
can see it.** Table space is the cap, and the Show Desk was already the way
round it.

What it also showed is that the desk is dressed for us. Counter mode
(`apps/app/lib/showcounter.js`) is the same list, the same search and the same
sort, projected.

- **The projection is an ALLOW-LIST, not a tidy-up.** `counterRow()` builds a
  new object key by key; it never spreads the checkout row and deletes the
  private parts. The leak worth designing against is not one anybody would
  write — it is the column added to `stock_checkouts` a year from now for an
  unrelated reason, appearing on a tablet pointed at a customer. Built the
  allow-list way that is unrepresentable; built the other way it is invisible
  until it happens. `check-showcounter.mjs` stuffs a row with private values
  and searches the serialised result for every one of them.
- **What was on screen that shouldn't be**, and why each matters: the **SKU**
  is a stack name plus a position, so it tells a stranger how deep the stock
  runs; **"still live on eBay"** says out loud that the card is listed, which
  invites a price-check against the sticker in front of them; and **`£ Sold`
  and `↩ Return`** are one mis-tap from a customer holding the tablet.
- **Counter mode REMOVES the desk rather than restyling it.** The checkout
  form, the bulk bar, the recommendations and the recent activity are not
  rendered at all. A customer can scroll, and an off-palette destructive button
  is still a button.
- **A held price says "Ask at the table".** `stickerFor()` withholds a price on
  low or no confidence, and on prices built from active listings. Facing a
  customer a blank reads as free, and the eBay figure is wrong by ~13.25% of
  fees plus £1.35 of postage a table sale never pays.
- **The picture is a photo of THIS copy** (`ebay_listings.image_url`), never
  catalogue art. Cards checked out by ENDING their listing have none, and a gap
  is fine: catalogue art would show a mint scan of a played card to the person
  holding that card. **Tapping it opens the same photo large**, which is a
  string swap on eBay's CDN filename (`s-l140` → `s-l1600` in `largeImage()`)
  rather than a fetch: a route costing an API call per row on screen is one
  nobody can use on venue wifi. Only the GALLERY shot is stored, so that is the
  one picture available — the full set would need a `GetItem` call per listing.
- **Condition is its own field, not part of the name.** It is the fact a
  customer can't check for themselves: they can see a card in the box, and they
  cannot see one that is online. It could never have ridden inside the name
  anyway, since `labelName()` cuts a title at the collector number and the
  grade is written after it. `conditionOf()` reads the TITLE first and eBay's
  `ConditionDisplayName` second — the opposite of what the authoritative-looking
  field suggests, because on a TCG single the seller types "NM" in the title and
  leaves the dropdown on "Ungraded", which is why those generic values are
  dropped rather than shown. The reading itself is `packages/core`'s
  `inferCondition()`, not a third copy: the pricing engine splits its comps on
  exactly that, and a counter disagreeing about what "NM" means would be a
  second opinion nobody asked for.
- **One search, two screens.** Both go through `showView()`, so what a customer
  finds and what you find are the same set — a search that answers differently
  sends you to a card they cannot see, or promises one that is not in the box.
- **The eBay stock is a SECOND list, under its own heading, never merged.**
  `onlineMatches()` answers a search with cards we have listed online and don't
  have checked out. Merged into the list above, a card that might be at home
  becomes indistinguishable from one you can hand over, and the top list is the
  only one anybody can act on.
- **It says "ask", not "not here", and that wording is load-bearing.** Not
  everything that travels to a show gets checked out, so a card can be in the
  box and missing from the checked-out list — and telling a customer we haven't
  got it, while it sits in the box, loses a sale already made. What the data
  knows is that we own one; whether it is in the room is a question for the
  person at the table. `check-showcounter.mjs` greps the copy for both halves.
- **Where it is, on a tap and never before one.** An online row carries a
  reveal that resolves the card's live stack position (`locationsBySku()` in
  `stackpos.js`, so it is the same rule as everywhere else: pulled and
  checked-out cards close the numbering up, and a card with no honest number
  gets no entry). It is the one piece of desk data allowed on this screen, and
  it is looked up from state the desk already holds rather than carried on the
  row — putting the SKU on the projection to make the tap easier is exactly the
  shortcut the check refuses. Note the position of an un-checked-out card is
  where it lives at HOME, which is right only if its stack travelled.
- **Only ever on a search, capped, dearest first.** The box is a hundred-odd
  cards and the listings are thousands: unsearched, the second list buries the
  first. A sold card is still a row in `ebay_listings`, so it goes through
  `isListingAvailable()` — and a missing quantity is silence, not a zero, or
  real stock is hidden. The eBay price shows as it stands, which is the right
  number for a card that would be posted.
- **Listed is not the same as at home.** A card checked out anywhere —
  including the stream box, which is never in the show box — can still have a
  listing that reads as available. `atHomeListings()` drops a listing whose
  every shelf copy is checked out before the counter list, the binder or the
  wish pickup sees it; one copy still on the shelf keeps it.

**This is the projection the public storefront needs.** See
`docs/SHOW_STOREFRONT.md`: an anonymous route serves exactly this shape and
nothing else, so the hard part is settled here, on a tablet in your own hands,
where you can see what a customer sees. Two projections would eventually
disagree about what is private, and the one that disagrees quietly is the one
on the internet.

## The binder is the other way of showing the same stock

Counter mode is a LIST — a row each, name and price, read at arm's length.
That is the right shape for answering "do you have any gengars" and the wrong
shape for what people actually do at a table, which is flip through a binder
and point at what they like. `apps/app/lib/binder.js` is the same show stock
laid out nine to a page in card pockets, and it is a third mode on the Show
Desk rather than a replacement for either of the other two.

- **A page is nine pockets, always.** A real binder page is 3x3, and a fixed
  count is what makes a page NUMBER mean anything: "it's on page four" has to
  be true on the phone in your pocket and the tablet on the table. The last
  page is padded with empty pockets rather than reflowing — a page that
  resized to fit three cards would move the one somebody was about to point at
  as you turned onto it. And a page has to FIT on the screen, which is what
  the width cap on `.bn-wrap` is for: nine pockets you have to scroll past is
  a list with a frame drawn round it.
- **A wide screen opens the binder; it does not repaginate it.** From 900px
  the two halves are on screen at once, because a single column of nine down
  the middle of a 1400px panel reads as sparse. `binderSpreads()` pairs
  ADJACENT pages for display and nothing else — the flattened spreads are
  always `0..n-1` in order, and `check-binder.mjs` pins that, because the
  moment a page number depends on the window width the "it's on page four"
  promise is gone. **A spread never straddles the two sections**: a box page
  facing an online page is the merge the whole design refuses, and worse than
  the list version because the reader cannot tell which side the header is
  talking about, so a section's last spread sits alone with a blank facing
  page. Padding the pagination to avoid that would have renumbered every
  later page on wide screens only.
- **The frame does some work.** A cover with the app's own `--holo` foil on
  its top edge, sheets sitting on it with a gutter shadow curving into the
  spine, the binding down the left of a single page and up the middle of an
  open one, a page number in each outer corner, and a sleeve sheen on every
  pocket. All CSS, no images. A grid of pictures is a grid of pictures; the
  frame is what makes somebody hold it like a binder instead of reading it
  like a table.
- **On a phone the name gets THREE lines, and that is the rule not the
  exception.** A pocket there is ~85px across, which will not hold "Umbreon
  VMAX 215/203" in two — and a CSS clamp cuts the END, so what gets lost is
  "215/203". That is backwards: `labelName()` exists because a long name loses
  its NAME before it loses its NUMBER. A third line is cheaper than breaking
  that, and the height stays fixed so the grid is still a grid.
- **The eBay stock is in it, and it gets its own pages.** Table space is the
  cap the binder exists to lift, and what is at home is the bigger half of it,
  so the binder shows both by default — box first — with a scope dropdown to
  narrow to either. The counter list's never-merge rule holds: a card that
  might be at home is not one you can put in somebody's hand. A binder has no
  room for the list's heading-and-rule, so **the rule is carried by the PAGE**
  — each section is paginated on its own and the pages concatenated, which
  makes a mixed page unrepresentable rather than merely avoided. The page
  header names the section and the pocket's corner badge says `ask`, because a
  pocket seen on its own has no header above it. A card in the box AND still
  listed appears once, in the box, since the box is the one you can act on;
  the same card in both sections never folds into one pocket, because "×4"
  would then count cards that are not in the room.
- **One card, one pocket.** Four copies of the same Gengar are four rows on
  the desk — four physical cards in four stack positions, and the desk is
  right to list them. A customer flipping past the same card four times is
  reading a duplicate. The copies are folded in, not thrown away: the pocket
  says `×4`, the preview lists every copy with its own condition and price,
  and the count of what got folded is on screen beside the page number.
  Nothing is dropped quietly here either.
- **The headline price is the CHEAPEST copy**, with "from" in front of it
  whenever a dearer one or an unpriced one is behind — quoting one copy's
  price for all of them is how you argue with a customer holding the receipt.
- **A pocket is an allow-list, exactly like `counterRow()`.** Built key by
  key, never a checkout row with the private parts hidden by CSS, and for the
  same reason: the leak worth designing against is the column added to
  `stock_checkouts` a year from now, appearing on a tablet somebody is
  holding. `check-binder.mjs` stuffs a row with every private value the desk
  knows and searches the whole serialised pocket for each one.
- **Where a card is comes back on a TAP, and the two sections are asked
  different questions.** A card in the box has been checked out, so
  `stackpos.js` gives it no live position on purpose — quoting the one it used
  to hold would send you counting to the wrong card on a shelf it is not on.
  What finds it is the SKU on its sleeve plus the stack it was packed out of
  (`placeOf()`). A card that is only LISTED is still in its stack, so it has a
  real live position and that is the useful answer — the same one the counter
  list's online rows give, with the same caveat that it is where the card
  lives at HOME. The pocket carries an id and nothing else; the desk resolves
  its own row.
- **A mostly vertical drag is a scroll.** `swipeDirection()` refuses anything
  that is not clearly horizontal and past a threshold, because the binder sits
  in a page you scroll and a page that turns under a customer's thumb while
  they are reading is unusable — and it is exactly the sort of thing that
  works on a mouse and fails in a hall. Arrow keys and the ◀ ▶ buttons do the
  same job for a laptop at the desk.
- **Desk chrome is gated on `customerMode`, never on `counterMode`.** There
  are two customer screens now. Gating the checkout form on the LIST alone
  renders it behind the binder, which is the same leak with an extra step;
  `check-showcounter.mjs` fails on any surviving `!counterMode`.
- **The picture is asked for bigger, not fetched.** `imageAt()` in
  `showcounter.js` is the one definition of eBay's CDN filename rule —
  `s-l500` for a pocket, `s-l1600` for the preview — so a binder page still
  costs no API call. `contain` rather than `cover`: a gallery shot cropped to
  fill is a card with its edges cut off, and the edges are what somebody is
  looking at the picture to see. The `ask` mark shares that corner badge for
  the same reason: over the card's top-left it hides the printed name, and on
  the price line it turns "from £825" into "from £…" in a 90px pocket.
- **One shape, both sources.** `boxItem()` and `onlineItem()` are the only
  place the difference between a checkout row and an eBay listing exists;
  everything after them groups, sorts and projects items. A second grouping
  path for the online stock would eventually disagree with the first about
  what counts as the same card, and that shows up as a customer being told we
  have one of something we have four of. A quantity-3 listing counts as one
  item — honest enough in a section whose promise is "ask and we'll check",
  and better than a number this file would have to guess at.

## The stock behind a QR, on a stranger's phone

The binder works while the tablet is in a customer's hands, and the table has
room for one conversation at a time. The **storefront** is our stock behind a
link, printed as a sign: somebody waiting, or browsing the next table along,
searches the box on their own phone and shows us the card.

**It opens on our dearest cards and the search box drives it** (2026-10-18).
It used to BE the binder, and paging a binder in the browser needs every card
in the browser — so the first load shipped the whole inventory, two picture
URLs a card, inline in the HTML and again as hydration data: several megabytes
over venue wifi, which is why the QR was slow. The page now sends
`storefrontLanding()` — nine of the dearest priced cards per section and the
filter options — and `/show/<token>/search` answers `storefrontSearch()` a
page of 30 at a time, keeping the two sections apart (yours, then the other,
each under its heading). The search reads the inventory through
`loadPublicStorefrontCached()`, a minute per token on a warm instance, and
re-reads the one link row on every hit so a switched-off link stops answering
at once. A search is never counted as a view. `check-storefront.mjs` greps the
page for handing the whole stock over again.

- **Filters are game, then set.** The game is `gameOf()` (the Show Desk's
  chips: eBay category, title, then a one-game set name), read on the server,
  with a box card borrowing its listing's category. The set dropdown appears
  only once a game is chosen (or when only one game is in stock) and offers
  that game's sets alone; a set is never sent without its game. There is no
  "Everything / At the table" dropdown — both sections are always shown, apart.
- **Pokémon sets are grouped by era, and the set picker can be typed into.**
  `lib/pokemon-eras.js` is a hand-written table — the catalogue has no era or
  release date — of Cardmarket's set names, oldest era first and release
  order within one; a name is read exactly, then by the longest listed name it
  starts with ("Dragon Majesty" is not the EX era's "Dragon"), then by an era
  prefix ("SM Black Star Promos"), and anything unplaced is "Other sets", never
  a guess. An era heading is a filter of its own (`era` in `SEARCH_KEYS`, sent
  only with Pokémon). Typing "base" finds the era base sets too, since the
  catalogue calls the Sun & Moon base set just "Sun & Moon". **A new set needs
  a line in that table** or it sits under Other until it gets one.
- **The component's one request is the search**, built by
  `searchQueryString()`, which carries `SEARCH_KEYS` and nothing else, and the
  route acts only on `searchCriteria()`. The check fails on any other `fetch`.
**Read-only, no request flow, no account** — the cheapest honest test
`docs/SHOW_STOREFRONT.md` asks for before anything bigger, with a view count
on the desk to answer whether anybody scans.

`apps/app/app/show/[token]` is the page, `lib/storefront.js` the projection,
`lib/storefront-store.js` the links and the loader, `app/panel/StorefrontPanel.js`
the desk's side (make a link, print the sign, switch it off), migration 029
the table. In `apps/app`, not on Last Comp, for the reasons the note gives:
Last Comp's proposition is having no stake in the number.

- **The app's first anonymous surface, read with the service-role key.** RLS
  is not there to catch a mistake, so every read in `loadPublicStorefront()`
  filters on the link owner BY HAND and names its columns; `check-storefront`
  runs it against a fake client and fails on a read without the filter.
- **The rows never reach the browser.** On the desk the pocket is an
  allow-list so the SCREEN cannot show a private field; here the server
  projects through `storefrontCard()` and ships that alone, so a SKU is not
  hidden from a stranger, it is absent from anything they could download. The
  pocket's copy ids go too — a listed copy's id is its eBay item id, which is
  the listing URL one step removed.
- **A stranger searches the NAME**, not the SKU, event and stack the desk
  searches, and the event name stays on the server.
- **The token is the whole of the access control**: 128 random bits, a
  switch-off, and an expiry (three days by default) because a printed sign
  outlives its show. A dead link says the show has finished rather than
  that the link is broken. Unknown, malformed and migration-pending all read
  the same, so the page cannot be used to tell them apart.
- **`noindex` and `no-referrer`.** The URL is the key, and every picture is
  fetched from eBay's CDN — a default Referer would hand the token to a third
  party's logs on every image. The QR is drawn locally for the same reason: a
  QR image service would be handed every token we print.
- **A shop link is the whole stock, for good** (migration 032, `kind =
  'shop'`). A QR customers keep — a business card, a packing slip — not a
  sign on one show's table: everything listed online plus whatever is out at
  a show, no event filter, no expiry, worded as the shop, and the stock at
  home opens the binder. Forced on creation AND on read, so a hand-edited row
  cannot narrow a QR already in somebody's wallet. Same two sections and the
  same allow-list — a card at a show this weekend still is not one we can
  post today. Show links never name `kind`, so they work before 032 is run.
- **The view count is a number and nothing else.** `storefront_hit()` is
  revoked from anon, or anybody holding the anon key could inflate it.
- **A visitor can filter by set, price band and condition.** The set is the
  part of a title `counterName()` cuts away, so it is read on the SERVER
  before the projection (`setsByKey`, keyed like the binder groups) and
  handed over as a plain name. The matcher is the pull sheet's —
  `lib/set-index.js` owns the `cm_sets` loader for both, so the two can never
  file a card under different sets. Options are built from the cards, so a
  filter that finds nothing is never offered.
- **The wish list stays on the visitor's phone** (`lib/wishlist.js`,
  localStorage keyed by the link's path). ♡ on a card, one light, large
  screen to hand across the table. No table, no route, nothing collected —
  the storefront is still read-only. Items are keyed on what the card IS
  (section + name), because storefront keys are positions and move when stock
  does. Since the list never leaves the phone and the phone no longer holds
  the whole stock, it is matched against the cards THIS VISIT has seen
  (`reconcileWishlist(…, { complete: false })`): a seen card shows its
  current price, an unseen one keeps the price it was saved at and says so,
  and the desk's scan is what catches a card that has really gone.
- **The list reaches us as a QR on THEIR screen**, scanned by our phone —
  still no network, still nothing stored. It carries each card as a short
  hash of its wish key (`wishCode`, FNV-1a) so a full list stays a QR one
  phone can read off another, and opens `/panel/shows?wish=…` behind the
  login, where `WishPickup` matches the codes against the desk's OWN binder
  pockets and shows each copy's location with a ＋ Deal. A code that matches
  nothing is counted as gone, never dropped. The middleware now carries the
  query through the login redirect — a signed-out scan used to lose the list —
  and the login page only follows a path on this site.

## A deal is one basket, one customer, one number

Day one at Glasgow, 2026-09-05: cards were being sold one at a time across two
screens. Mark a card **⤴ Show** in My listings — which checks it out and HIDES
the eBay listing — then walk to the Show Desk and mark it **£ Sold**, which
ENDS the same listing. Two eBay calls per card, in two places, while a customer
holds three more.

`apps/app/lib/deal.js` is the basket over that, and `DealBar.js` is the screen.
`packages/core` is untouched: what a lot goes for at a table has no business
changing what Last Comp tells a stranger their card is worth.

- **Adding is inert, and that is the trade.** No eBay call, no checkout, no
  write — a line in a list on this device. A customer who changes their mind
  costs one tap, which matters because on venue wifi you cannot reliably
  un-hide a listing you hid by mistake. The cost is a few minutes where the
  card is still live online, and that window already existed while they were
  deciding.
- **Selling does the whole job in one pass and ends the listing ONCE.** A card
  already in the box is the desk's existing path — resolve the checkout, pull
  the stack card, end the listing. A card still live on eBay gets a
  `stock_checkouts` row written ALREADY resolved, which is what saves the
  second call: checking out only to sell a moment later spends a hide and an
  end to reach the same place. **No migration** — 016 and 024 are enough.
- **A card with no SKU still sells**, recorded against no stack card. `⤴ Show`
  refuses it today, which at a table means refusing money over bookkeeping.
- **The money is written before the eBay calls, and a failed call never rolls a
  sale back.** A hall with bad wifi is exactly when you are busiest: a lost
  sale is unrecoverable, an un-ended listing is a retry. The failure goes on
  the row (`hide_error`) as well as on screen, and the retry only ever touches
  eBay.
- **The price is a fallback chain — sticker, then our eBay ask, then market —
  and the row says which.** A sticker is a decision somebody made holding the
  card; a market figure is the engine guessing. Quoting the wrong end of that
  without saying so is how you argue with a customer holding the receipt.
- **An agreed lot price splits back over the cards in proportion, and the last
  line absorbs the rounding.** Both halves matter. Proportional keeps each
  card's `sold_price_pence` honest, so per-card takings and margin survive a
  deal; summing to exactly what changed hands is what stops the day's takings
  disagreeing with the tin by a penny a deal, for ever, in a way nobody ever
  finds. Typing over a line price CLEARS the lot total — you have gone back to
  pricing card by card, and a total that no longer equals its parts is worse
  than none.
- **A card with no price blocks the sale, and the refusal names it.** Same rule
  as `exportGuard()` in `zero-price.js` and for the same reason: the whole
  class of fault here is something that was on screen and did not get read.
  Unticking a line keeps it in the basket, which is how you sell three of four.
- **A checkout already resolved elsewhere is refused.** The basket can sit on
  the counter while the same card is sold or returned from the desk, and
  resolving it twice would count the takings twice — silently, because both
  writes succeed and the row looks identical afterwards. The update is guarded
  on `resolved_at is null` and reads back the row it changed.
- **A basket does not survive the night** (`DEAL_TTL_MS`, 12 hours). A deal
  ends when the money changes hands or they walk off; neither leaves anything
  worth keeping until tomorrow, and the rows in a stale one have moved on.
- **A line is an allow-list**, built key by key, exactly like `counterRow()` —
  because the leak worth designing against is the column added to
  `stock_checkouts` a year from now, and a basket is one short step from a
  screen a customer can see.
- **localStorage, not Supabase.** One device, one deal. The one moment this has
  to work is the moment the venue wifi is worst. Two screens share it through a
  window event rather than a provider, and `useDeal()` is called ONCE per
  screen — a hook per row is two hundred storage reads on the one screen that
  was just fixed for doing too much per row.
- **`dealMode` is where the deal may be SPENT, and it is the one deliberate
  exception to `customerMode`.** Every other piece of desk chrome asks "is
  anybody but us looking at this?". This one asks a narrower question, because
  at a table you flip the binder WITH the customer and leaving it to take the
  money is the round trip the basket exists to remove. So the **binder carries
  the full bar, sell button and all** — decided explicitly, against the
  customer-screen rule, and the residual risk is real: two taps by whoever
  holds the tablet (Open deal, then £ Mark sold) records a sale. The drawer
  starts closed, so it is never one.
- **The counter is still out, and gets a read-only `DealTally`** — count and
  total, no drawer, no line editing, no sell button, nothing on it to press.
  That is the list you hand over and walk away from. Two components rather
  than one with a prop, because a prop is one wrong default from a sell button
  on that screen; `check-deal.mjs` pins `dealMode` as the literal desk-or-
  binder list, pins `dealMode ? <DealBar`, fails if the full bar appears under
  `counterMode`, and greps `DealTally` for every function that writes.
- **`dealMode` is written as a positive list of two screens, never as a negated
  counter-mode test.** Negating counter mode is the mistake
  `check-showcounter.mjs` exists to refuse — it hides a thing from the list and
  leaves it on the binder by accident. Here the binder is included on purpose,
  so the name says so. That check greps ShowDesk.js for the negated form as a
  literal, comments included, so writing it out to explain the rule is enough
  to fail the rule.
- **Adding is inert, so `＋ Deal` is safe on any screen.** It sits on every copy
  in an opened binder pocket, beside the ⌖ locate button: they point, you tap.
- **A pocket carries an id and nothing else**, so `＋ Deal` in the binder
  resolves the desk's own row by that id — the same rule as the ⌖ locate
  button. A box copy's id is its `stock_checkouts` row, a listed one's is its
  eBay item id. Putting either row on the projected pocket to make the lookup
  easier is the shortcut `check-showcounter.mjs` exists to refuse.
- **The bar STICKS to the bottom of the viewport.** It shipped merely docked at
  the end of the screen, reasoning that a fixed bar is a permanent bite out of
  a phone. Wrong twice: My listings is a long single column on a phone, so "the
  end of the screen" is a thousand pixels below the fold — you added a card,
  got no acknowledgement, and scrolled past two hundred rows to reach the
  basket. And the bite is not permanent, because the bar only exists while a
  deal is open, which is exactly when it has to be one thumb away. `sticky`
  rather than `fixed` keeps the content column's width and still comes to rest
  at the end of the page — and it works only because `#app` and `body` clip on
  the X axis with `overflow-x: clip` rather than `hidden`, which makes no
  scroll container. Changing either to `hidden` un-sticks it silently.
- **The drawer is a sheet: only the lines scroll.** The total and `£ Mark sold`
  are pinned, because an eight-card basket must not push the button that says
  how much money is changing hands off the bottom of a phone. For the same
  reason the two buttons stack rather than sit side by side under 560px:
  squeezed into a row the primary shrinks below its label and `.btn-primary`
  clips rather than wrapping, so it read "Mark 4 sold — £100.0".

## A broadcast is a sticker nobody can peel off

We auction on eBay Live from the photographs already on the listings, with a
host talking through each lot. The card stays in its stack until it sells.
Every card here is already pulled once, scanned, conditioned, SKU'd and priced;
pulling all of them again to wave each at a lens is that work twice, on the one
evening you are also trying to talk to a room.

Three pieces. `apps/app/lib/livestream.js` owns the LOT and is the only
definition of what may go on air. `tools/stream-relay` is a dependency-free
local server OBS points a Browser Source at. My listings grows a `＋ Stream`
button beside `＋ Deal`. `packages/core` is untouched: what a card fetches on a
Thursday night stream has no business changing what Last Comp tells a stranger
their card is worth. The eBay Live policy reading and the run instructions are
in `docs/LIVE_STREAM.md`.

- **A lot is an ALLOW-LIST**, built key by key — the same discipline as
  `counterRow()` and `dealLine()`, for a harder reason than either. Those face
  one customer across a table; this is broadcast, and a broadcast is recorded.
  The leak worth designing against is still the column added to `ebay_listings`
  a year from now for an unrelated reason, and here it arrives on a stream.
  `check-livestream.mjs` stuffs a row with every private value the app knows —
  SKU, stack, cost, note, takings — and searches the serialised lot for each.
- **A price we would not stand behind is never read out.** eBay's own rule is
  that a seller makes no misleading claim about condition, authenticity or
  value, and this repo already knows which of its prices are too thin to print:
  `stickerFor()` holds back low and no-confidence prices, and prices built from
  ASKING prices rather than sales. Every one of those reasons is stronger in
  front of a camera than on a sticker, which at least gets peeled off in front
  of one person. A held lot goes out with **no value line at all** — not a
  hedge and not an empty box where the last lot had a number.
- **`stickerFor()` decides WHETHER; `effectivePence()` decides WHAT.** That
  split is a bug this file shipped with: reading the figure off the sticker too
  put "£85 recent sold" on air for an £84 card, because the sticker rounds onto
  a £1/£5/£10 cash ladder for somebody handing over notes. Rounding is how you
  make a false statement about value without ever meaning to.
- **Nothing is held quietly**, and the reason goes to the HOST — in prose, at
  the moment the lot is queued, on the screen they are standing at. Never to
  the relay, never to the overlay. The audience sees no figure; the person
  about to talk over the card for thirty seconds knows why.
- **The pictures are the LISTING's pictures.** Not catalogue art, not a scan
  store of our own. eBay requires that what is shown live matches the listing,
  and this is the cheapest way to be certain of it — it also settles the real
  exposure of the whole format, which is dispute rather than policy: a buyer
  claiming the card was not as described is looking at the same photographs the
  stream showed them. `fetchItemPictures()` is one GetItem per lot, affordable
  precisely here because a lot is queued by hand seconds before a host talks
  over it, and it is deliberately on no path that renders a list.
- **The relay never builds a lot.** `sanitiseLot()` is a bouncer: it strips the
  figure off a lot marked held, drops any field nobody allowed, and refuses a
  lot outright rather than half-rendering one. Two ends written on different
  days need the rule at both, and the check greps the relay for any sign of it
  deciding anything — `lotFrom`, `counterName`, `stickerFor` and the rest.
- **A lot with no pictures is refused, and standby renders nothing.** eBay
  reads an empty or placeholder screen as an abandoned stream, so the overlay
  is transparent and draws nothing between lots; the honest picture there is
  the host on camera. A card auctioned off a blank rectangle is the version of
  this format nobody should defend, which is why it is unrepresentable rather
  than merely discouraged.
- **A browser sends an Origin header on same-origin POSTs too.** The desk is
  served BY the relay and its buttons were refused by it — Load demo lots,
  Hold, Next and Clear, all dead in a browser and all green in the harness,
  because curl sends no Origin at all. The relay's own pages are on the
  allow-list now, and the desk reports a refused control rather than
  swallowing it: a button that does nothing looks exactly like a button
  nobody clicked, which is why this survived a whole test pass. Anything
  driving a browser UI from curl is testing a different request.
- **127.0.0.1, and an origin allow-list on top.** The machine running OBS is on
  hall wifi; bound to every interface the relay serves the queue, the stock and
  the prices to the building. `*` for origins is the same hole one layer up —
  any page open in that browser could read the queue. The relay prints what it
  accepts at startup, because a `＋ Stream` button that silently does nothing is
  the failure this repo has already paid to learn about once.
- **The queue is in memory and does not wrap.** A queue is a session: re-added
  in seconds, and restored after a crash it is a list of cards that may already
  have sold. Running off the end parks on nothing rather than starting again,
  because a stream that quietly restarts its list auctions the same card twice
  — and a lot queued after that airs THAT lot, not the front of the queue,
  which was the first version's bug.
- **SSE, not a WebSocket.** The one deviation from the brief. Traffic is
  one-directional and the host's controls are ordinary POSTs, so a socket buys
  nothing and costs a dependency or a hand-rolled frame parser. `EventSource`
  reconnects on its own, forever, with no code — and OBS routinely opens a
  browser source before the relay is running.
- **The producer is the app, not a browser extension.** The brief described an
  extension reading the item number off an open eBay listing page, and the
  contract in `docs/LIVE_STREAM.md` still allows one. It is not what shipped
  because the name, condition and value are not on that page in a form worth
  trusting — they are in Supabase behind the app's login, so an extension needs
  a second auth surface for data the app already has open.
- **The relay is started by double-clicking a file, and that file is the only
  thing anybody has to touch.** `Start Stream Relay.cmd` and `.command` at the
  repo root pull, install anything new, start the relay and open the host's
  desk. The update is timid on purpose, because it runs on a laptop minutes
  before a stream: `--ff-only` so it can never stop on a conflict, skipped
  entirely on a dirty tree, and a failure is a shrug rather than a stop — the
  one evening this has to work is the evening the wifi is worst. `git pull |
  sed` reports SED's status, so the first version's `|| fallback` was dead
  code and an offline venue got git's raw error instead of a sentence; the desk carries the OBS URL with a copy button and,
  while the queue is EMPTY, a button that loads demo lots so a scene can be
  laid out with no app, no eBay account and no database in the way. The relay
  refuses those once anything is queued rather than trusting the page to hide
  the button — during a stream there is always something in the queue, which
  makes demo cards in front of an audience unrepresentable rather than
  unlikely. They are demo.mjs's own fixtures and they go in through the same
  door as a real lot, so `sanitiseLot()` vets them identically.
- **Which picture is showing comes from the relay's clock.** The overlay
  derives it from the lot's elapsed time rather than running a timer of its
  own, so a browser source that reconnects mid-lot lands where the desk says it
  is instead of restarting the cycle under a host who has already done the
  front of the card.

## The stream box: pulled for eBay Live, three chances, then home

The relay above was built on the card staying in its stack until it sold. At
200 cards a stream that stopped being true: the lots are pulled into a box, and
the box is the unit. **Stream stock** (`/panel/stream-stock`) is the screen,
`lib/streamstock.js` the rules, `lib/stream-store.js` the only file naming the
two new tables, migration 031 the schema. `packages/core` is untouched.

Decided 2026-09-25: **the listing is hidden while the card is out, a card goes
home on AIRINGS rather than streams attended, and nothing crosses between the
stream box and a show.**

- **The box is `stock_checkouts` with `pool = 'stream'`**, not a table of its
  own. A stream card is checked out for exactly the reasons a show card is —
  the stack numbering closes up behind it, the listing is hidden — so it goes
  through `checkoutStackCard()` and comes home through `restoreCheckout()`,
  both in `checkout.js` and shared with the Show Desk. What 016 could not say
  was WHERE a card went, and every screen reading open checkouts read them as
  "at a show": the desk, the counter, the binder, Show history, the sticker
  write-back and the **QR storefront**. Each of those now goes through
  `showOnly()`, and `check-streamstock.mjs` fails on any new reader of
  `stock_checkouts` that has not decided — a stream box on a stranger's phone
  is the leak worth designing against.
- **A row with no pool is a show row.** Every checkout before 031, and every
  read from a database without it. The other reading would empty the Show
  Desk the day this shipped. A show checkout never NAMES the column, so the
  desk keeps working before 031 is applied; `withPool()` reads it where it
  exists and does without where not.
- **"Don't touch the listing" is not on offer for the box** (`streamHideMode`).
  Three weeks with a live listing is a card that sells online while it is in a
  box, and a pull sheet that sends somebody to a stack it is not in.
- **Airings, not streams.** Two hundred cards is more than one stream gets
  through, and a card that sat unaired has not been offered to anybody. The
  relay records how long each lot was on air, and `AIRED_MIN_MS` (10s, in
  `livestream.js`) turns that into an airing — so a host skipping with Next
  never uses up a card's chance. Read it with **📺 Read what aired**, or tick
  cards by hand. `STREAMS_BACKSTOP` (6 closed streams) sends home a card
  nobody reaches, so the box cannot silt up. Only a CLOSED stream counts:
  closing is what turns every un-packed airing into "unsold", which is why the
  screen confirms it.
- **The top-up is `target − cards staying`**, where a card due home is already
  on its way out. The recommender reads our own eBay ask on an AVAILABLE
  listing, like ★ Recommend show stock, and counts what it left out: already
  out (show or stream), sold, unpriced, and back from the box inside the
  cooldown — without that, the top-up after a return re-picks the cards just
  filed back and the box never rotates. Characters match WHOLE words: "mew"
  pulling every Mewtwo is a hundred wrong cards in a box.
- **A box is a mix, not the dearest 200** (asked for 2026-09-25, after the
  first version filled it from the top down). The default **spread** splits
  what fits into five LOG-scale price bands — £2–£6, £6–£20 and so on, since
  equal pound bands would put £2 and £160 together beside one £800 card — and
  takes from each in turn, evenly spaced within a band, a thin band's share
  going to the others. "Highest value first" is still there. The screen shows
  each band's picked-of-available.
- **Duplicates are capped**, one copy by default, counting the copies already
  in the box. "The same card" is `duplicateKey()`: stockcheck's card key plus
  the printing, so a reverse holo and a plain copy are two cards. What the cap
  turned away is counted on screen.
- **Graded cards are never offered** (decided 2026-09-25) and are counted in
  the left-out line; "graded" is not a condition chip.
- **The pull sheet numbers a card where it physically IS.** Checking out closes
  the numbering up at once, but the card is on the shelf until somebody pulls
  it — so `pullSheet()` ranks the batch as if still present and lists each
  stack deepest first. Pull from the back and every number above stays true.
- **A stream sale's price goes on the AIRING, never on `sold_price_pence`.**
  eBay Live sales are eBay orders and reach Accounts through `ebay_sales`;
  writing the hammer price into the cash-sale column too would count every one
  twice. `sellLine()` still does the rest — resolves the checkout, pulls the
  stack card, ends the listing once.
- **A ×3 listing is flagged, not refused.** Hiding one copy's listing takes all
  three off sale, the same as a show checkout always has.
- **`＋ Deal` is withheld from a stream card in My listings** — no crossover —
  and the row says "📺 in the stream box" rather than "at a show".

Still open: queueing lots to the relay is still from My listings (it needs the
priced `rec` for a value line), and eBay Live orders are not yet matched to
the box automatically — the pull sheet's away banner is where they surface.

## My listings: a keystroke used to render the whole inventory

The filter box was sticky at the show, and the images were not the reason. A
keystroke re-ran the row memo over every listing and then re-rendered EVERY
result; the filter-and-group half measures 10–18ms over 3–8k rows on a desktop
and the render around it is the rest, on a tablet several times slower again.
The thumbnails are 10KB `s-l140` files loading lazily — they add paint cost and
they are not what blocks the keystroke.

The list is capped at `PAGE` (200) with a **Show more** under it, and the
filter feeds the memo through `useDeferredValue` so the input never waits on
the list. **The cap is a rendering cap, so what is on screen is what a bulk
action acts on** — the same rule as `selectionFor()` on the Show Desk, and it
matters more here because "Price visible" spends a SoldComps request per card.
The CSV is the one exception and says so in its tooltip: it is a file you read
later, not a button that spends money.

The `.rise-grid` entrance animation now plays once on arrival and is then
dropped — it is `.rise-grid > *`, so every card that mounted as a filter
widened replayed a .34s rise, and the `nth-child` delays shift as rows reorder.

**A quantity of zero has two causes, and they want opposite treatment.** eBay
zeroes a listing when the card SELLS and leaves the shell in the ActiveList;
we zero one ourselves when the card is checked out to a show. Same field, same
value. `listingStock()` in `stockcheck.js` is the one place that tells them
apart, against the open `stock_checkouts` rows: a sold shell is **hidden** from
My listings (it is noise in a list of what there is to sell, and it was padding
out the inventory value), and a card at a show is **kept and labelled** with
where it is, because hiding that one would hide the stock you are standing next
to. `check-instock.mjs` pins both directions.

Three things about it that are the point rather than detail:

- **A failed probe is not an empty box.** If `stock_checkouts` is unreachable
  the index is left null, `listingStock` answers `unknown`, and NOTHING is
  hidden — the same rule as `desk-setup.js`. Guessing the other way makes a
  card you are standing next to vanish from your own inventory.
- **A checkout we did not make the zero for is `suspect`, not confidently
  "at a show".** Checked out with `hide_method` anything but `quantity`, a
  zero is eBay's doing, so the card is away AND something happened to the
  listing — the double-sale the desk warns about. It gets a question and a
  "check eBay", not a reassuring chip.
- **Nothing is dropped quietly.** The count of hidden sold-out rows is a
  checkbox that brings them back, and the count of cards at a show is in the
  summary. A row that vanished with no count looks exactly like a card we never
  had, in the one list you would go looking in to find out.

## Add copies: each upload is a batch, kept on the server

Add copies used to keep ONE working list per browser, in localStorage. Four
tabs loading four exports each saved its whole list over the others, the
last write won, and a refresh the next morning showed the same list in all
four — three batches' typed prices and costs gone (2026-11-25). Anything
already listed was safe; the working rows were not.

A **batch** is that list on the server (`lab_batches`, migration 047, named
only in `lib/lab-batches.js`). The list itself is still `lib/lab-draft.js`'s,
unchanged; this only moves where it lives.

- **An upload with no batch open starts one**, named after the file and saved
  before it is shown, and the batch goes in the URL
  (`/panel/lab/add?batch=<id>`) — so a tab IS a batch, survives a reload, and
  four tabs are four batches. Loading more files into an open batch adds to it,
  as Add copies always has.
- **The same batch open twice is a CONFLICT, never last-write-wins.** A save
  names the `rev` it was loaded at; a save from the stale tab matches no row,
  writes nothing, stops saving and asks: load the latest, or keep this tab's
  knowingly. One save in flight at a time, so a tab never conflicts with
  itself.
- **A copy stays on the device per batch** (`localKeyFor`), and a batch opened
  after a save that never arrived takes it when it is newer than the server's.
  Leaving with a save still out asks first.
- **A list from before batches** is offered as "Save it as a batch" on the
  batch list, or discarded — never adopted silently.
- **Pricing two batches at once is warned about**, off the PRICING_KEY bar the
  overview already reads: two tabs pricing together run past SoldComps' 60 a
  minute and lookups fail.
- **Before 047, or if batches can't be reached**, the screen keeps the old
  one-list draft and says so — one tab only.
- Kept until deleted. A batch is a few hundred rows of text; the batch list
  reads counts, never rows.

**The lab reads like CardUploader now (2026-11-25).** Asked for after the
batches shipped as a plain list: "I really do want the batches to be
intuitive". Three views of `/panel/lab/add`, and one header over every lab page:

- **Batches** is a grid of tiles (`BatchHome.js`) — the first scan, what the
  batch is ("Japanese · Pokemon"), its value, cards, date, a listed bar, a
  stage chip (`batchStage()`: Not priced, n of N priced, Pricing…, Ready to
  list, n of N listed, All listed) and View — with search, sort, stage and
  language over it and the totals line above. The tile's cover, value, priced
  count, language and game are copied onto the batch at every save
  (`batchSummary()`, migration 049) so the grid still never reads rows; before
  049 a save drops those columns after one refusal and tiles show no picture.
- **New batch** (`?new=1`, `NewBatch.js`) decides what a load IS before the
  file is read: name, language, which sales count, subtype, cost per card, and
  "price it as soon as it's loaded", which queues it in the same step. More
  files into an open batch load the way it was set up (`batchDefaults()`,
  read off its rows — nothing else stored).
- **Inside a batch** a step bar (`BatchSteps.js`, `batchProgress()` and
  `nextStep()`) says Loaded → Priced → Checked → Listed and gives ONE next
  action as the big button; the table below is unchanged.
- **One header** (`LabHeader.js`): Overview · Batches · Inventory · Listing
  settings, the same on all four pages. The home says what the lab is in a
  sentence, shows the four steps, counts batches from the SERVER (not this
  browser's old draft), names the eBay figures in words, and the log is
  sentences (`lib/lab-log.js`), folded shut — never JSON.

## Pricing is queued: one worker, one rate, however many batches

Add copies priced in the tab that asked, each tab pacing only itself, so ten
batches priced at once were ten callers against SoldComps' ONE limit of 60 a
minute, and the lookups past it fail. With batches (047) and the queue (048),
**£ Queue for pricing** files a job instead (`lib/pricing-queue.js`, the only
file naming `pricing_jobs` and `pricing_leases`; `/api/pricing-queue`), and a
single worker (`lib/pricing-worker.js`) prices every queued job, oldest first.

- **The rate is held by there being one worker.** A worker runs only while it
  holds the account's lease, taken by one conditional UPDATE on an expired
  lease, so two can never run at once; it paces at `QUEUE_GAP_MS` (1.5s, 40 a
  minute), deliberately under 60, because Quick Search and the Batch screen
  still ask SoldComps directly and the rest of the minute is theirs.
- **The same pricing as everywhere else.** `/api/batch-comps`' fields form was
  moved into `lib/batch-price-core.js`; the route and the worker both call
  `priceFieldCards()` at depth 3, and the card a row is priced as and what an
  answer does to it are `lib/lab-pricing.js`, shared with the tab's own path.
- **The worker never writes a batch.** Answers go on the JOB, by row id, as
  each step finishes; the tab holding the batch reads them back
  (`applyJobs()`) and saves the batch itself, so the rev guard on batches
  still means something. An answer lands only if it is newer than the row's
  (`pricedAt`); a typed price is kept, one that was only the old sold comps
  figure follows the new one (as a saved rule does); a listed row is left alone.
- **It outlives the tab.** A run works ~4 minutes in `after()` and hands on to
  the next with a POST carrying `CRON_SECRET`. **Without CRON_SECRET the
  hand-on can't be authenticated**, and the queue only carries on while an Add
  copies tab is open — every open tab polls, and restarts a worker when the
  lease is free and jobs are open.
- **The log is on Add copies**: every job, its place in the queue, a finish
  time measured off what this account's jobs have actually cost per card,
  priced / no sales / failed, searches and cache hits, and Stop. A refused key
  or spent quota fails the job it hit and stops the queue; the rest wait.
- **Before 048** the button reads "Price from sold comps" and the tab prices
  itself, warning when another tab is already pricing.

## What a card cost, so a sale says what it made

Profit was only ever worked out over sales with a cost, and the only cost the
app kept was one per eBay LISTING (`listing_costs`, typed in My listings). A
lab listing is several copies bought at different times for different money,
so the cost belongs to the COPY: `stack_cards.cost_pence`, migration 044,
rules in `lib/card-costs.js`.

- **Set when the batch is loaded.** Add copies → **Cost ▾**: each copy, or
  one figure for the lot split by what each card is priced at (price first,
  then split; the shares sum to the lot exactly). The cost rides on each copy
  in `groupToSend()` and the lab route writes it after the stack cards exist
  (`setCardCosts`, a separate update), so a database without 044 still lists
  the card and the warning says the cost wasn't saved.
- **Set or corrected later** in the lab's Inventory: **Cost ▾** on ticked
  listings (copies already costed keep theirs unless "replace" is ticked — a
  sold copy's cost is what its sale is measured against), or one copy's cost
  from its row. Sold and picked copies take a cost too; that is the point.
- **A sale is costed from the copy that went.** The lab knows which copy each
  sold unit took (`reserved_line` = `<line item id>#<unit>`), so Sales reads
  that copy's cost, and falls back to the listing's cost per unit for
  everything else. One unit with neither makes the line UNKNOWN — never £0,
  which books the whole price as profit.
- **Inventory shows it**: a Cost column (the average over costed copies, `*`
  where some have none), and cost and margin in the view's totals, over
  costed copies only.

Accounts is untouched: its cost of goods is the Buy ledger, which is what was
spent, not what was sold.

## One identity per card

The app had half a dozen spellings of "which card is this" — stockcheck's
`cardKey`, the lab's key, the stream box's `duplicateKey`, CardUploader's CS-
SKU, the eBay item id, and Cardmarket's matcher run fresh on every screen —
and most bugs worth writing up lived where two disagreed. The anchor now is
the **Cardmarket product** (`card_catalog.cardmarket_id`), matched ONCE by
`lib/cm-match.js` and stored on the stack card (`stack_cards.cardmarket_id`,
migration 045). Started with lab cards (2026-11-24); the older keys still
stand and move over one at a time.

- **`identityKey()` is the product plus what the product does not carry**:
  `|rev` for the reverse holo (same product, priced apart), the language
  (English adds nothing), the grade of a slab. Never the condition — that is
  the copy's. An unlinked card gets a `txt:` key from its own fields, which is
  only ever compared with other `txt:` keys.
- **Linked when listed, and on demand.** The lab route links a new listing's
  copies and a join's (never allowed to cost the listing), and the Inventory's
  **🔗 N not linked — link** links the rest. A card that cannot be pinned to
  one product stays unlinked and is named with why; a product for the wrong
  card is worse than none.
- **One catalogue read.** `lib/catalog-read.js` is the matching read for the
  price guide route and the link alike, so they cannot match a card two ways.
  A linked card sends its product to `/api/cardmarket/prices` and is not
  re-matched by name.
- **The payoff on screen:** the Inventory flags the same card in the same
  condition live on two listings (`duplicateListings()`) — the copies belong
  on one, and two means the keys disagreed when it was listed.

## Show history is the ledger, grouped

`/panel/show-history` answers "how did that show go": cards brought, sold,
returned, not checked back in, sell-through and takings, one block per show,
tap to see the cards, plus a CSV. The card figures need **no migration** —
they group the `stock_checkouts` rows the desk has written since 016, and
`lib/showhistory.js` owns the arithmetic. Show costs are migration 030.

- **A show is its event name**, trimmed and case-folded, so two days at
  Glasgow are one show. Unnamed checkouts group by the day they left.
- **A card is counted once per show, latest trip wins.** Filed back on day one
  and packed again for day two is one card brought, not a return plus another
  card — otherwise the busier the show, the worse its rate.
- **Sold straight off eBay stock is takings, not "brought".** The Current Deal
  writes those rows already resolved (`checked_out_at === resolved_at`); they
  were never in the box, and counting them would flatter sell-through.
- **Not checked back in counts as sold for the RATE, never for the money.**
  That is how the table works — what doesn't come home went — but those rows
  carry no price and on a running show every card is "not back". So the
  recorded rate sits beside it whenever they differ, and takings are only what
  was typed.
- **Profit is takings less cost, over sales that HAVE a cost.** The cost is
  `listing_costs` — the only per-card cost the app keeps — looked up by the
  checkout's `ebay_item_id`, then `relisted_item_id`. A sale with no cost
  recorded is left out and counted, never treated as cost £0: that would book
  its whole price as profit, the flattering direction. The screen says how much
  of the takings the figure covers, and a show with no costed sale shows a dash
  rather than £0.
- **Net profit takes the show's own running costs off** — table fee, travel,
  accommodation — from `show_expenses` (migration 030, named only in
  `lib/show-expenses-store.js`). A cost is keyed on the same `show_key`
  `showOf()` makes, so a table fee logged a month ahead under "Glasgow" lands
  on the block the desk's checkouts later fill. A show with costs and no card
  costs has NO net figure — takings less running costs is shown instead and
  labelled as such — and the total net is over nettable shows only, so one
  show's table fee is never taken off another show's profit. Until 030 is run
  the screen says so and shows gross profit; the store degrades like
  `wants-store.js`.

## What we were asked for is the only demand signal a show gives

"Do you have any gengars" is a **want**, and until migration 026 nothing
recorded it. The asks where the answer is NO leave no trace anywhere — no sale,
no checkout, no row — and they are the valuable half: a buying list and a
packing list, unreconstructable the next morning.

`apps/app/lib/wants-store.js` is the only file naming `show_wants`, the same
rule `batch-store.js` follows and for the same reason. Three things worth
knowing:

- **It is recorded from the search box**, because by then you have already
  typed it: "gengar" is in the box and the answer is on screen. `had_match`
  comes from THAT search rather than being recomputed later — the useful fact
  is whether we could meet the ask at the moment it was made, and stock has
  moved by the time anyone reads the list.
- **A miss and a hit are both worth a tap.** The miss says what to buy; the hit
  says what to pack again. `wantsSummary()` breaks ties toward the misses,
  because the list gets read with a float in hand.
- **A pending migration degrades rather than breaks.** Migrations here are
  applied by hand and the code ships first, so every call returns
  `{ ok: false, missing: true }` until 026 is run and the desk carries on
  working. A desk that white-screens at a show because a migration is pending
  is a worse outcome than no want list.

## The toploader box: priced, sleeved, and not in a stack

**Being retired into a Toploader Box (decided 2026-11-01).** The Show Desk's
binder area is now **Show Cases**, holding two kinds that share every binder
rule in `lib/showbinder.js` (`CASE_KINDS`): 📒 Show Binders (B1-001) and 🗂
**Toploader Boxes** — "Toploader Box 1", cards **T1-001**, numbered apart from
the binders. So a box goes out whole, comes back through ↩ Check in with what
is missing recorded sold, and gets 👁 View cards and labels.
`isShowBinder()` answers for both kinds; its name is historical. While the old
"Toploaders" stack exists, Show Cases offers **🗂 Make it Toploader Box N**
(`toploadersToBinder()`), a rename and nothing else — same stack id, positions
becoming T SKUs, open checkouts renamed with it. **🗂 To toploaders** only
shows while that legacy box exists, because pressed afterwards it would make a
new empty one. The rest of this section describes the box until it is
converted.

A month with a show every weekend made the check-in the expensive half: pull
cards from the stacks, price them, sleeve them in toploaders, then file them
back on Sunday only to do it all again on Friday. **🗂 To toploaders** on the
Show Desk's check-in bar files them into the box instead. `lib/toploader.js`
owns it.

- **The box is a stack with a reserved name** ("Toploaders", spelled once, in
  `TOPLOADER_STACK_NAME`), made the first time anything is filed into it. That
  is why the pull sheet, Stacks, the counter's ⌖ locate and "Return to spots"
  all find a card there with no new code — and why it needs **no migration**.
  `return_mode` is free text in 016; a box check-in writes `toploader`.
- **It has no positions.** You flick through a box of toploaders by name, so a
  number would send somebody counting to a card 37 that is not in any order.
  `positionLabel()` asks `isToploaderStack()` and says "🗂 Toploaders"; the
  pull sheet lists the box by name AFTER every stack, and Pack deals it in that
  same order, because the hand is the order you picked in.
- **No filing plan chooses it.** It is always the emptiest "stack", so the
  tightest-fit rule would pick it the first time a return fitted.
  `fileableStacks()` is what Reallocate, Pick a stack and the stream box's
  return plan over.
- **The listing goes back up**, exactly as any check-in: `restoreCheckout()`.
  A card sold online midweek is on the pull sheet under the box.
- **The sticker comes out with the card.** The label is still on the
  toploader, so `checkoutStackCard()` copies the sticker off the card's last
  checkout — only if that checkout came BACK, only for a show, and only for a
  card currently in the box. Re-pricing (💷 Price these, ✎ £) writes over it
  like any sticker, which is how a price gets interrogated. Named on the insert
  only when found, so a database without 024 never sees the column.
- **🗂 Toploaders (N)** under Check stock out opens the picker on the box with
  everything ticked, rather than checking it out blind: the list is still what
  leaves out a card that sold on eBay since, and what lets one stay home.
- **★ Recommend show stock leads with the box**, then by value
  (`compareRecs`) — already priced and sleeved, so bringing one costs nothing.

## Show Binders: the cards live in the binder, and the binder goes out whole

The toploader box is cards filed somewhere between shows. A **Show Binder** is
the other way round: the cards LIVE in a physical binder, on sale on eBay
while it is at home, and the whole binder is checked out before a show and
checked in after it. `lib/showbinder.js` owns it; the Show Desk's **Show
Binders** fold is the screen. Not to be confused with `lib/binder.js`, the
digital binder the desk turns round to a customer.

- **A binder is a stack whose name starts "Show Binder"** (`SHOW_BINDER_PREFIX`,
  spelled once), so there can be several, the pull sheet, Stacks and ⌖ locate
  find a card in one with no new code, and it needs **no migration**.
- **Every card has a BINDER SKU — `B1-047`** (decided 2026-10-19, replacing
  the p4-7 pockets the same day). The binder's code is its NUMBER, carried in
  its name ("Show Binder 3 · Pokémon" is B3) because a stack has no column for
  it; ✎ Rename edits only the label after it, and `codeless()` gives a binder
  named without one the next free number, once, on the desk. The slot is the
  card's `position`: FIXED, never a live count. **New cards go at the back**
  (`nextSlots()` after `maxPosition()`, which counts sold cards too), so a
  sold or removed card retires its number and an old label never comes to
  mean another card. Nothing renumbers but ↻ Re-pocket A–Z. `binderSlot()`
  is the one reading — the view, check-in (headed by page, nine slots each),
  the stack picker, Stacks, the pull sheet and `positionLabel()` ("📒 Show
  Binder 2 · B2-001") all go through it. `fileableStacks()` still keeps every
  filing plan out of a binder.
- **Filling one moves the card, and touches nothing else.** 📒 Into binder,
  under ★ Recommend show stock or the stack picker, changes the card's stack:
  no checkout, the listing stays live. A card already away or already in a
  binder is skipped and counted. Cards coming back from a show can be filed
  into one from the away list (`return_mode = 'binder'`).
- **A rename keeps the prefix and the number.** `renamedBinder()` writes
  "Show Binder 3 · <label>"; dropping the prefix would turn the binder back
  into a numbered stack, and changing the number would break every label it
  has printed. Refuses a name another stack has; open checkouts are renamed
  with it. Renaming on Stacks is not guarded.
- **Filling one picks by game or by name.** The game dropdown beside ★
  Recommend show stock is the same choice as the chips on the list, made
  before it is built; the stack picker takes a card name (`titleMatches()` in
  `showfilter.js`: every word typed starts a word of the title, so "char"
  finds Charizard and "ex" does not find Alex) as well as a SKU batch.
- **A binder card is never recommended on its own.** ★ Recommend show stock
  leaves out every card in a Show Binder, and says how many: the binder goes
  out whole, and a binder card checked out by itself would split it.
- **👁 View cards** lists a binder's contents (`binderContents()`), by name,
  each marked on sale, at a show, not listed or sold on eBay — away is asked
  first, since a checked-out card's hidden listing reads as sold out. Read
  off state the desk already holds, so it costs no request.
- **Sorting the list never moves a card; ↻ Re-pocket A–Z does.** The view's
  sort (`sortBinderRows`: pocket, newest in binder, name, price — unpriced
  last both ways) is for finding a card. "Newest" reads `binder_added_at`
  (migration 034): stamped by 📒 Into binder and by a check-in into a binder
  the card was not already in, kept by a re-pocket, cleared by ↩ Out — never
  `added_at`, which is when the card was first stacked. It is written in a
  SEPARATE update after the move, so a database without 034 still files the
  card. Cards with no date went in before 034 and sort after every dated one,
  highest slot first, which is right until a re-pocket renumbers them.
- **Filtering is `filterBinderRows()`**: the search (name, eBay SKU or binder
  SKU), a pasted SKU list, and a status, all AND-ed. In the list an eBay SKU
  with a digit is EXACT — "BP12" is never BP120, which the search box's
  prefix allows — letters alone are a batch, and binder SKUs and ranges
  (`B1-010..B1-020`) work. A listed SKU that is not in the binder is named on
  screen, asked of the whole binder so a card the status filter hid is not
  reported missing. Tick-all acts on what is shown; a tick survives the search
  moving on (see Labels below). Re-pocketing (`repocketPlan`) renumbers every pocket by
  card name (`nameKey`: the label's reading of the title, game prefixes off),
  gaps closed, on a confirmed click only, and is REFUSED while any card is at
  a show — its pocket is waiting for it. It leaves a move list on screen and
  the moved cards ticked, so 🏷 Labels reprints just those. It is the one
  thing that changes a binder SKU, so it is a setting-up tool, not upkeep —
  cards filed in afterwards go at the back.
- **↩ Out takes one card out**, onto the back of a chosen stack: no checkout,
  listing untouched, binder SKU retired. Not offered for a card away at a show.
- **Labels for the ticked cards**, or every card on screen when none are
  ticked. **A tick the search hides IS printed** (asked for 2026-10-22): the
  way to label two particular cards is search one, tick it, search the other,
  tick it — and under the `selectionFor()` rule the first silently dropped out
  of the file. The one deliberate exception to that rule, and safe only
  because a label file spends nothing and moves nothing; the tick count says
  how many the search is hiding. Nothing that sells, files or moves a card
  may borrow it.
- **The view shows a photo of THIS copy** (the listing's gallery shot, the
  counter's `images` map; tap for large) and prints **labels with the eBay
  SKU and binder SKU**: `binderLabelRows()` writes `BINDER_LABEL_COLUMNS` — the
  printer's Price and Name, THEN SKU and Binder SKU, so a template laid out on the
  first two still works and each is one more field bound to its column. The price is
  our eBay ask on the cash ladder (`stickerPence`, asked for 2026-10-19 — a
  binder label is read at a table like any sticker); a card sold on eBay gets
  no label and a card with no price is named, not dropped.
  What the in-binder search shows is what gets labelled.
- **Checking out is the stack picker opened on the binder, all ticked** — the
  toploader button's mechanism — so a card eBay says sold is left out rather
  than checked out blind, and each card goes through `checkoutStackCard()`.
  Stickers carry out of a binder as they do out of the box.
- **Checking in leaves nothing open.** `binderCheckIn()` splits the binder's
  open show checkouts into back (relisted through `restoreCheckout()`, staying
  in the binder) and missing, which are SOLD through `sellLine()` — pulled and
  listing ended exactly as £ Sold does, at the sticker unless typed over, or
  with no price. Cards already sold at the table aren't listed.
- **A check-in is saved as you go**, on this device (`checkInProgress()`):
  what is marked not there, the prices typed and a 📍 where you stopped, so a
  binder that has been to several shows can be gone through over more than
  one sitting — ↩ Check in reads "↩ Resume check-in" while one is saved.
  Nothing is sold or relisted until the button is pressed. It is only ever
  read back against the checkouts open NOW (`restoreCheckInProgress()`), so a
  card sold at the desk since drops out and the next trip starts clean; a sale
  that fails to record stays marked not there, because reopened as "here" it
  would go back on eBay.

## Cardmarket stock: Magic in a chaos sort, picked from a daily file

Magic singles are sold on **Cardmarket only**, listed through TCG PowerTools,
never cross-listed (decided 2026-11-11). They are scanned in CardUploader 50
at a time and stored in **scan order** behind dividers that run A … Z, AA,
AB like spreadsheet columns, and every load starts on a fresh divider.
**Cardmarket stock** (`/panel/cardmarket`, under the Cardmarket module) is the
screen, `lib/cardmarket.js` the rules, `lib/cardmarket-store.js` the only file
naming `stack_cards.cm`, migration 035 the column. `packages/core` is
untouched: the engine does not price Magic well and TCG PowerTools does the
pricing here.

- **A divider is a stack named `MTG-<letters>`**, the same convention as
  `YGO-A`, so Stacks, the stack checker and `liveRanks()` work on it as they
  are. The SKU (`MTG-C37`) is a name given at load; the position is a live
  count, because these are unsleeved and unlabelled — a card behind a pulled
  one IS one closer to the divider. Fixed slots were proposed and were wrong:
  a binder pocket shows its gap, a stack does not.
- **The product id is the only key that survives the three files.** Names
  grow a back face, sets are renamed, a timeshifted card's number is 101 in
  one file and 0 in the next. A sale is matched on product, grade, finish,
  language, signed and altered; copies agreeing on all of those are the same
  article to the buyer, so the pick takes the one nearest the front.
- **The order export's header row is not a header** — its first, fourth and
  seventh cells change every file — so columns are read by position and the
  two fixed ones are checked. A file that has moved is refused, never matched.
- **The grade table is read off the house conditioning guide**, not a US-to-EU
  chart (decided 2026-11-11): NM→NM, LP→**EX**, MP→**GD** (ours forbids any
  crease, Cardmarket's Light Played allows one), HP→**LP** (a bend or a short
  crease — what Cardmarket means by Light Played), DMG→**PO** ("not a
  playable copy"). Never MT. So "LP" means two grades here, and every screen
  that shows one says whose it is. `CU_TO_CM` in `cardmarket.js` is the only
  copy.
- **The conversion happens once, in the app.** A load hands back the
  CardUploader file with the condition column rewritten into Cardmarket's
  grades (`tcgptImportCsv`), and THAT is what goes into TCG PowerTools, so the
  listing tool converts nothing and cannot disagree with the pick list. Its
  own default had been LP→LP, which put our LP cards up three Cardmarket
  grades below what our guide says they are. A card's Cardmarket grade is
  worked out from OUR grade every time, never read back from a stored copy, so
  a change to the table never strands a card loaded under the old one.
- **There is no grade near miss.** With one conversion, a sale in a grade the
  box does not hold is a listing changed by hand, and the card in the box is
  not what that buyer paid for. It is reported unmatched, naming the grades
  the box does hold. (A first draft allowed near misses and sent an NM buyer
  the LP copy until the check caught it.)
- **DMG goes up only when it is worth it**, which is TCG PowerTools' floor
  price deciding. An unlisted DMG card is reported on its own line in the
  check, never as a fault.
- **A committed pick records its order on the card** (`cm.order_id`), and the
  match counts those as done, so the same file uploaded twice picks nothing
  new while a new order for the same card still gets the next copy.
- **A card with no product id is kept**, unmatchable and counted. It is still
  behind the divider, and dropping it would put every card after it one off.
- **The eBay side never reasons about a divider.** `isCardmarketStack()` is
  the one test: Reconcile skips them (every card would read "not listed"),
  `fileableStacks()` refuses them (a returned show card filed behind MTG-C is
  lost), and the nightly import counts an eBay SKU shaped `MTG-C37` as
  non-standard rather than filing it into the box.
- **The listing check is the TCG PowerTools export against the box**: cards
  not listed, listed in a grade the table does not give them (matched to the
  most likely cause first — the same letters, then the nearest grade), or
  left at the 1000 placeholder autoprice leaves behind. Listed
  copies the box does not hold are counted, not itemised — the export covers
  the whole account.
- **The stock list is the box, one row per ARTICLE** — identical copies
  folded ("×4 · MTG-B 2, 9, 31, 44"), counted where the pick list counts them,
  searchable by name or set (every word, either order, accents ignored) and
  filtered by divider, OUR grade and finish. A card with no product id is
  still a row: it is in the box. **Sold** is the pulled cards with the order
  and price `cm` recorded at Mark pulled.
- **Prices are TCG PowerTools', saved on purpose.** The engine does not price
  Magic, so the listing check's upload offers **Save these prices** into
  `cardmarket_prices` (migration 036, named only in the store), one per
  article — the lower of two asks for one article, never the 1000 placeholder.
  A value is only as fresh as the last save, and the list says from when.
  Unpriced cards are counted, never valued at zero, and sort last in both
  value directions.
- **The pick list reads front to back at the positions as they are now**,
  like the eBay pull sheet (decided 2026-11-12): the divider's stack comes out
  whole and is counted through in the hand, a card pulled on the way still
  counted past, and the numbers close up only once the picks are marked
  pulled. Deepest first was tried and is not how this stock is picked.
- **Nothing leaves stock until Mark pulled.** Uploading the order file changes
  nothing: positions on the pick list count the cards still in the box, a paid
  order can be cancelled before it ships, and a card that cannot be found must
  stay. **Tick all** ticks the whole pick list for the day it was all pulled;
  untick what was not there, then Mark pulled confirms.
- **CSV only for now.** Cardmarket's xlsx export carries the same rows; the
  CSV follows the account's locale, so prices are read as `1.9` or `1,9`.

## CardUploader's variation listings: one eBay SKU, many copies

From November 2026 new stock is scanned, priced and listed straight from
CardUploader, as "pick your card" variation listings. Each card still has a
location SKU (IR19, stack IR, card 19), but eBay is never told it: the
variation sells under CardUploader's SKU (`CS-P3NSJY_982a1be2`), which names a
card AND condition and is shared by every copy of it — fourteen copies of one
common in the first export. The nightly import cannot read a CS- SKU, so these
cards were on no stack, and every order line for one was a loose pick.

`lib/cu-files.js` reads CardUploader's two exports; `lib/pullmatch.js` decides
which physical card each order line takes. Migration 037 adds
`stack_cards.listing_sku` and `stack_cards.pulled_line`. `packages/core` is
untouched.

- **Stacks → ⤓ CardUploader inventory** stacks every row at its `User SKU`
  and keeps its `eBay SKU`. A SKU already on a stack — pulled included — is
  never added again, so the next export adds only the next load. Nothing is
  ever pulled from a file; a card on those stacks the file no longer lists is
  named. Refuses to run before 037, because a card with no eBay SKU on it is a
  card no order can find.
- **The copy CardUploader marks picked must be the copy we pull.** Two systems
  disagreeing about which of N identical commons went is invisible until the
  next export lists a card that is not there. So **⤒ CardUploader pick list**
  on the pull sheet (its Orders export, kept on the device for the deal's 12
  hours) is followed FIRST, before any default can take a copy it chose for
  another order. With no file a line takes the front-most copy in walk order,
  and the row says so. Press Pick in CardUploader on the copy you pulled.
- **A committed line records the card it took** (`pulled_line`). With one card
  per SKU, "the SKU is pulled" meant "the line is done"; with several copies it
  doesn't, and a reload would hand the same line the next copy and Commit would
  pull that too. Before 037 the old reading stands.
- **Reconcile and the Show Desk never call these cards off sale.**
  `ebay_listings` has one row per listing, never per variation, and a variation
  sale never says which copy — so read by its stack SKU every copy is "not
  listed", and Reconcile would pre-tick a whole load. `cardOffSaleReason()`
  answers null for a card with a `listing_sku`; the pull sheet is where one
  leaves stock.

## A SKU is a name; a position is an address

`apps/app/lib/stackpos.js` owns the one rule for where a card physically is.
`stack_cards.position` is a stable SORT KEY, not the number you count to — the
displayed position is the **live rank** among cards actually present, and both
pulled and checked-out cards close the numbering up behind them.

The confusion is built in and worth understanding rather than papering over.
Stacks were seeded from eBay SKUs where `A50` meant "Stack A, position 50", so
on a fresh stack the SKU and the position agree **exactly** — which makes it
very natural to read the SKU as the position. They part company permanently the
first time anything is pulled, because a SKU is a name and never moves.

The rule had been written out three times — the finder and the stack list in
`Stacks.js`, the pick order in `PullSheet.js` — before the Show Desk needed a
fourth. That is why it now lives in one file with a grep behind it: two screens
each showing a confident number that differ by one is invisible on screen and
sends you to the wrong card.

## Checking a stack in your hand

**✓ Check stack** on Stacks (`app/panel/StackCheck.js`, rules in
`lib/stackcheck.js`) walks the stack as the app has it, one card at a time,
against the stack in your hand: ✓ Matches, ✗ Not in my hand, tap one of the
next four cards when that is what you are holding, or type the SKU on the card.
A card the app has in another stack is moved in, and one it has never seen is
added. ↑ ↓ on any row move a card by hand. Not offered on the toploader box or
a Show Binder, which have no order to check.

- **Nothing is written until Save order.** The check is a draft in
  localStorage, resumed on return, and saved through `restoreCheck()`
  against a FRESH read. A card pulled or checked out since then drops out,
  and one added since goes at the back. Same rule as a binder check-in.
- **A save writes `position`, never a SKU**, and only on rows that move. The
  new order takes the slots the stack's present cards already held, so a card
  at a show keeps its place in the count. A card brought in takes a slot past
  every unpulled card, away ones included, so it never ties with one.
- **Not found is decided at the end.** Ticked: pulled. Unticked: the back of
  the stack, which is the least wrong place for a card that was not where the
  app said.
- **A card checked out to a show is refused**, not filed. Check it in first.
- **Every saved check is logged** (migration 038, `stack_checks`, named only
  in `lib/stack-check-store.js`): when, who (the account's name, else its
  email), how far it got and what it changed. A check that matched is logged
  too, since that is the one worth knowing about. Append-only, with no UPDATE
  policy. A failed log never fails the save, and before 038 is run the screen
  says checks aren't logged.
- **The picture is this copy's first** (`cardPhoto()`): its own scan, then
  the CardUploader scan it was imported under, then the listing photo by SKU,
  then by item id. Never catalogue art.

## One listing, several copies of the card

Quantity 3 behind one listing, three physical copies, each with its own scan and
its own stack row. A copy sells, the listing's picture becomes the next copy's
scan, and the pull sheet says which one to walk to. **Built and tested; no
screen, and untested against live eBay** — see `docs/MULTI_QUANTITY_LISTINGS.md`
for the process to run it by hand and for the 20-card experiment that decides
whether the method is worth having at all.

`apps/app/lib/copyqueue.js` owns it, `packages/core` is untouched, and migration
027 adds `copy_seq`, `scan_url` and `listing_copy_state`.

- **eBay reports the LISTING's SKU on a sale, never the copy's.** A sale says
  "this item id sold two" and carries nothing that separates copy 1 from copy 2,
  so the ordering is ours: `copy_seq`, then when the copy was added, then the
  row id. That last key is not tidiness — the head of the queue is the card in
  the photograph, and two reads of the same data disagreeing about it would
  rotate the picture to a card nobody sold.
- **It is a RECONCILIATION, not a ledger.** The first design consumed sale line
  items and kept an event log so a replayed sync could not double-consume;
  reading `PullSheet.js` killed that. The pull sheet already matches orders to
  stack cards and marks them pulled on Commit, so **the card leaving the box is
  the consumption**, recorded by the person holding it. Desired state is a pure
  function of what is still in the box — quantity is copies left, picture is the
  head's scan — so running it twice does nothing the second time and a missed
  run is merely stale. A ledger would have been a second opinion about stock,
  and the disagreement would have been silent.
- **eBay REHOSTS pictures, which is the one thing that cannot be derived.** A
  listing's image comes back as `i.ebayimg.com/…`, never the storage URL we
  sent, so there is no comparison to make between the listing and the queue.
  `listing_copy_state` records which copy the listing was last revised to show
  and nothing else; delete it and the cost is one redundant revision each.
- **eBay caches pictures BY URL.** Every copy's scan needs its own URL, never
  overwritten in place — re-uploading different bytes to a path eBay has already
  fetched changes nothing visible and looks exactly like the revise call
  failing.
- **One copy's scan on the listing, never several.** Three scans on a quantity-3
  listing tell a buyer three cards exist and nothing about which they get, which
  is worse than a stock photo because it looks like it is telling them
  something. A picture swap needs `ReviseFixedPriceItem`
  (`reviseFixedPriceListing`); `ReviseInventoryStatus` does price and quantity
  only, and both changes go in one call so there is no window advertising a card
  that has gone.
- **A copy at a show is not a copy you can post.** Away and pulled both leave
  the queue, and the listing's quantity drops with them — a listing left at 3
  while one of the three is on a table sells a card twice.

Two bugs in shipped code came out of building it, both invisible while every
listing was a single card. **A line item carries a quantity and the pull sheet
ignored it** — `fetchPendingOrders` always returned it — so one order for two
copies pulled one card and the sheet looked complete; each unit is its own row
and its own tick now. And **which of several same-SKU copies got pulled was
arbitrary**, first-wins over an unordered `select *`, when the whole point is
that the copy that goes is the copy in the photograph.

```
node scripts/copyqueue-run.mjs                      # what would change, dry
node scripts/copyqueue-run.mjs --item <id> --apply  # send one, on purpose
```

`--apply` requires `--item`: the first live test is one listing you chose, not
every listing you happen to hold two of.

## A printed label is not a packed parcel

Printing a postage label through eBay uploads its tracking, and eBay marks the
order **dispatched** (`FULFILLED`) there and then. The pull sheet read "still to
do" straight off that status, so printing the labels before making the piles
emptied the sheet of exactly the orders about to be packed.

eBay's dispatched is now read as **label printed**, and done is ours: a pile
completed on **Pack** writes its orders to `packed_orders` (migration 033,
named only in `apps/app/lib/packed-store.js`). `fetchPendingOrders` also asks
for FULFILLED orders touched in the last `LABELLED_WINDOW_DAYS` (3 since 2026-11-24, was 7), marked
`labelPrinted`, and `sheetLines()` keeps each until it is packed.

- **Unknown is the old behaviour, not a flood.** Migration pending or the read
  failed, label-printed orders stay off as they always did and the sheet says
  why — guessing "none packed" would put a week of sent parcels back on it.
- **A pile completed this deal stays on Pack** until the deal's 12 hours are
  up, so a refresh never renumbers the piles under somebody's hand. Reopen and
  Start over un-record the orders they put back.
- **"These are already sent"** clears the label-printed orders packed some
  other way — and the first run after 033, which finds a week of them.
- An order not yet labelled is on the sheet whatever was recorded: packing
  first and printing after still works exactly as before.

## The label file, and why it is a real .xlsx

`apps/app/lib/labelexport.js` writes what the Nimbot app imports: **two
columns, `Price` then `Name`**, one row per card, and it generates a label per
row. The format is the printer's, not ours — `check-labels.mjs` pins the names
and the ORDER as literals, because getting them the wrong way round doesn't
fail loudly, it prints a hundred labels with the price where the name goes.

**A workbook, not a CSV, so Excel never opens the file.** That is also what
keeps a card number like `4/99` from being silently rewritten to `Apr-99` on
the way through — see `repairExcelDateMangling` in `lib/carduploader.js`. There
is no dependency: a workbook is a ZIP of five small XML parts, stored
uncompressed needs no deflate, and SheetJS is deprecated on npm while exceljs
is a megabyte in a client bundle. Entries are stored and timestamps pinned to
1980, so the same rows always produce the same bytes and the check can read the
sheet XML straight out of them.

**Prices are text cells, and always whole pounds.** The cash ladder only lands
on multiples of 100, so "£3" rather than "£3.00" — three characters saved on a
small label, and it reads as cash rather than a listing price. A numeric cell
would need a currency format and would print a bare "3".

**A long name loses its NAME before it loses its NUMBER.** `labelName()` drops
bracketed asides, cuts everything after the collector number (a TCG title puts
the set, rarity and condition after it), then strips noise words — and only
truncates as a last resort. When it must truncate a title that has a number, it
keeps the number and cuts the name: `Iron Hands… 070/162`, not `Iron Hands ex…`.
The customer is looking at the card itself, so the text on the sticker is mostly
there for us, and the number is what matches a stray label back to a card.

The width is a **preference about stationery**, remembered in `localStorage` —
Short 20, Medium 30, Long 44 characters — and the sticker panel lists the cut
text with a count of how many were shortened, so a wrong choice is visible
before a hundred labels come off the roll.

## The daily posts' auto mode is OFF, and only the owner turns it on

Nothing is posted without an Approve press unless auto mode is on (migration 066,
`apps/public/lib/social/auto.js`, rules in `tools/social/README.md`). **Never set
`social_auto.is_on` by hand, in a migration or from a job**: it goes on by "auto on"
in our own Telegram chat and a press, after seven clean days. Code may only switch it
off. Anything that can't be read means off.

## eBay messages in Telegram (2026-12-27)

A buyer's message arrives in Telegram with the order it is about; reply to it,
see the reply back, press Send. Settings → **eBay messages in Telegram** sets it
up. Migration 062; `lib/messages.js` is the words and the rules,
`lib/messages-run.js` the moving parts and the only file naming its tables,
`lib/ebay-messages.js` eBay's Message API.

- **Its own bot, straight to the app.** The daily posts' bot answers to Last
  Comp, and a bot can only answer to one place; buyers' details don't go through
  the public page or GitHub's public logs. `connectBot()` refuses a bot that is
  already in use.
- **The permission is asked for apart** (`MESSAGE_SCOPE`,
  `ebay_accounts.message_scope`). eBay refuses a whole token refresh that names
  a permission it never gave, which would stop every sync. Never add it to
  `EBAY_SCOPES`.
- **Postgres asks every 3 minutes** with a key made for that account, so there
  is no secret to set up. eBay can push messages instead (`NEW_MESSAGE`), which
  would be quicker and isn't built.
- **An order is "THIS ORDER" only when it holds the listing the message names.**
  Otherwise it is their latest order and says so; orders we couldn't read are
  never "no orders".
- **A reply can be claimed once.** A send eBay never confirmed is looked for in
  the conversation, then left as "may or may not have gone". Never retried by
  itself.
- **What a buyer wrote is not saved**, nor their name, past a draft waiting for
  Send. Only message numbers, for 90 days.
- eBay's own messages (cases, notices) are not passed on.

## Every migration is applied by hand, so ask before assuming

Nothing here runs migrations automatically. The code always ships first and
degrades when a migration is pending, which is right — and it means the
database's actual state is never inferable from the repo. Two ways to ask it:

```
node scripts/check-migrations.mjs      # needs the Supabase URL + service-role key
```

Or **Actions → Which migrations are applied? → Run workflow**, which uses the
secrets the warmer and the image backfill already hold. Read-only: it probes
for tables, columns, functions and the one storage bucket, and it never CALLS a
function — `claim_soldcomps_slot` hands out a pacer slot, and a health check
that consumes one is changing the thing it measures.

`supabase/HEALTH_CHECK.sql` asks the same question in SQL and is still the
better answer with the dashboard open — one paste, one Run, and it can read row
counts the probe cannot. The script exists because the SQL needs a human at the
editor, so nothing else could ever answer "what's still to do".

**An unanswered probe is not a missing migration.** Anything the script could
not determine makes the whole run inconclusive and exits non-zero, rather than
reporting absence — the first version printed "nothing to apply" when the
database was simply unreachable, which is the most confident possible way to
say the opposite of the truth. `supabase/APPLY_PENDING.sql` covers 012–016 in
one paste; everything after that is its own file, because the later ones import
data, replace functions and hold locks.

## Merging to main deploys — batch it

Both Vercel projects build from this repo, so every push to `main` triggers
two Production builds.

**We are on Vercel Pro as of 2027-01-02**: 6,000 deployments a day (Hobby was 100),
functions up to 800 seconds (Hobby 300), and timed jobs as often as every minute,
on time. What's new is the bill: use past the $20 a month included can be charged,
and a budget only sends alerts unless "Pause production deployments" is switched on,
which takes both sites offline when it is reached. Batching merges is now about
build cost and not half-shipping things, no longer about a cap.

What follows is how it was on Hobby, and why the settings are what they are. On
2026-08-22 a long audit-and-fix session merged 30 times in a day, hit the
Hobby plan's 100-deployment cap by early afternoon, and the last two fixes sat
unbuilt for hours — with the live site quietly serving the commit before them.

**Only `main` makes a deployment** (`git.deploymentEnabled` in each app's
`vercel.json`, 2026-12-29). A build the `ignoreCommand` cancels still counts
as a deployment, so every branch push was spending two of the 100 on nothing: 28
December came to about 90, two thirds of it branches. Branch previews could come
back on Pro; they are still off, and nobody has asked for them. On main each project builds only when its own
folder, `packages/core` or the root package files changed since its last deploy
(`VERCEL_GIT_PREVIOUS_SHA`); push to main in
batches. **An ignoreCommand may only exit 0 (skip) or 1 (build); any other code
FAILS the deployment.** This file used to say a missing previous SHA "errors,
which counts as build" — it does not: `git diff` exits 128, and that failed
every Last Comp deploy from 2026-10-10 to 2026-11-26, because the last good
deploy's SHA never moved on and fell out of Vercel's shallow clone. No public
or core code changed in that window, so nothing stale was served; the fix
(end in `|| exit 1`) is pinned by `check-vercelignore.mjs`. **It must also fit
in 256 characters**, or Vercel refuses the deployment outright: the first fix
was 294 and failed on 2026-12-27.

Verify locally (`npm run check`, `npm run build:public`), let fixes accumulate
on the branch, and merge once you have something worth deploying. If the site
stops reflecting a merge, check the Vercel dashboard before assuming the code
is wrong: a missed deploy looks exactly like a bug that didn't take.

## Moving between screens is in place, not a page load

Asked 2026-11-25: "why is navigating around the site slow?" Five causes, all
closed together:

- **A section change was a server round trip and a remount.** `go()` did a
  `router.push`, so `/panel/<slug>` was rendered on the server again, nothing
  moved until it answered, and the whole panel remounted — every screen
  re-fetching from scratch. Now `navigate()` (`lib/client-nav.js`) is a
  `history.pushState`, which Next 15 folds into its router: `usePathname`
  follows, Back restores without a fetch (Next tags our entries `__NA`), and
  the panel stays mounted. URLs the server must read — a saved run
  `/panel/batch/<id>`, `?pool`, `?import`, `?ids`, `?wish` — still go through
  the router (`needsServer()`), because the page hands them in as props.
- **Plain links reloaded the whole app**, the lab's tabs and tiles worst. One
  click handler in the panel catches any ordinary link to a known section and
  switches in place; a new tab, a modified click, a download, another site or
  a server-only URL is left to the browser. The lab's screens are keyed on a
  navigation counter, so `?batch=`/`?new=1` remount the screen they name, and
  an open batch flushes its pending save when its screen is left in place
  (there is no unload to warn on any more).
- **Some screens are kept alive** for ten minutes after you leave
  (`KEEP_ALIVE`): Dashboard, Quick Search, Sales, Accounts, Show history,
  Browse, Arbitrage — reports and searches, where an old view costs nothing.
  **Never a screen that says where stock is or acts on it** (My listings,
  Stacks, Pull sheet, Show Desk, stream box, Cardmarket stock, the lab, Buy,
  Sell sheets, Imports) — a Stacks view from before a pull was committed sends
  you to the wrong card — and never Scan, because a hidden camera is still on.
  `check-clientnav.mjs` fails if one is added.
- **One 464 kB bundle.** Every screen is its own chunk (`SCREEN_LOADERS`,
  `next/dynamic`), warmed when the panel goes idle and on hover in the menu;
  the first load of any panel page is 248 kB.
- **The middleware asked Supabase's auth server who you are on every request**
  — pages and API calls alike. It uses `getClaims()` now, which verifies the
  token's signature locally against the project's published keys and
  refreshes a session exactly as before. **It is only network-free if the
  project signs with asymmetric JWT keys** (Supabase → Project Settings → JWT
  Keys); on the legacy shared secret it falls back to the same network call
  as before. Routes that act on a user still call `getUser()` themselves.
- `app/panel/loading.js` covers the loads that still go to the server.
- **Batches remembers what it last saw** (2026-11-25, "enough of a delay that
  has me thinking 'what is happening'"). Every hop between the grid and a
  batch remounted the screen, which then waited on `/api/lab` — a function
  waking, a login check, every lab listing, copy and log line — even on the
  grid, which uses none of it, and read a batch only after the list. Now a
  module-level `MEM` in `LabAdd.js` (life of the page, never a reload) draws
  the last grid, the last lab answer and the last few batches at once; the
  list and a batch are read together; the grid never waits on the lab; and
  **listing waits for this visit's lab answer**, never the remembered one.
  A batch's rev and a save in flight live in `MEM` too, so the screen you
  just left finishing its save never makes the next one conflict with itself.

## The platform review, 2026-11-26

`docs/PLATFORM_REVIEW.md` reviewed the app as a daily user, an occasional
user, a customer and a prospect, and the PR that came with it fixed what each
of them would hit first. The rules it set:

- **A lab listing is one card, one condition AND one printing.** `groupKey()`
  in `lab-copies.js` adds `p:rev` for a reverse holo (read by
  `isReversePrinting()` off the finish columns and the title), after any
  language part; `keyForLanguage()` carries it through. A plain key is
  unchanged, so live listings keep their joins. A reverse holo already listed
  under a plain key stays as it is and the next reverse copy starts its own
  listing, which Inventory's duplicate flag will name.
- **Every price revised on eBay goes through `lib/price-change.js`.** The lab's
  Inventory used to revise with no drastic-change guard and no
  `ebay_price_changes` row; now both screens refuse a drastic change until
  asked again, and both write the row EbayActivity shows and reverts.
  Reverting a lab price from EbayActivity changes eBay and the mirror, not
  `lab_listings.price_pence` — the lab shows its own figure until the next
  change.
- **Nightly jobs need `CRON_SECRET`.** Unset, they refuse with a 503 that says
  so in the Vercel log. Set it on `comp-finder` before merging anything that
  depends on the nightly sync.
- **A condition read off a title is core's**, and `check-corebrowser.mjs`
  fails on a panel screen deciding HP with its own `\bhp\b`.
- **Paged reads of `ebay_listings` go through `pagedSelect`** — the portfolio
  snapshot, Dashboard, Bulk pricing's stock check and My listings were each
  paging without a total order.
- **Every module with more than one screen carries the same tab strip**
  (`SectionTabs.js`, CSS `.lh` in globals.css); LabHeader is that component
  with the lab's four tabs. **The Lab is second in the menu**, after the
  Dashboard.

## Bulk pricing, Imports and Arbitrage were removed (2026-11-26)

Asked for on 2026-11-26, on the condition that **the lab is not touched**.
New stock is priced in the lab (Add copies and the pricing queue); one card
in Quick Search. What went:

- **Bulk pricing** (the Batch screen, ~3,500 lines inline in `Panel.js`),
  its saved runs (`SavedBatches.js`, `lib/batch-store.js`), the bulk eBay
  lister (`BulkListModal.js`), the eBay upload CSV (`lib/ebayexport.js`), the
  house-rule adapter (`lib/house-rec.js`) and the search-depth ladder
  (`lib/searchpasses.js`). `Panel.js` is the menu and screen switcher only.
- **Imports** (`Imports.js`, `CardFields.js`, `lib/import-store.js`).
- **Arbitrage** (`Arbitrage.js`, `/api/arbitrage/scan`).
- On the Show Desk: **🏷 Price this pool** and **💷 Price these**, which
  handed cards to Bulk pricing. A sticker is now set with **✎ £** or
  **🏷 eBay price → sticker**.
- The `/panel/batch/<id>`, `?pool`, `?import` and `?ids` URLs; an old link
  opens the dashboard.

What stayed, because the lab or another screen uses it: `/api/batch-comps`,
`lib/batch-comps.js`, `lib/batch-price-core.js`, the pricing queue,
`lib/house-pricing.js`, `lib/carduploader.js`, `lib/zero-price.js`,
`lib/price-override.js`, `lib/showstock.js`, `lib/labelexport.js`, the
feedback store (its `slimRec` moved to `lib/slim-rec.js`), Quick Search's
`ListForm`, `PriceOverride` and `PriceFeedback`. **No table was dropped**:
`price_batches`, `price_batch_items`, `card_imports` and `card_import_items`
keep what is in them (the stack checker still reads a card's scan from
`card_import_items`, and `scripts/dump-batch.mjs` can still read an old run).

The sections of this file that described those screens were removed with
them. Where a surviving section still says "the Batch screen", it is history:
the rule it describes now lives on in Quick Search, the Show Desk or the lab.

## CardCropper prices the batches now (2026-12-01)

CardUploader is the inventory and listing tool; CardCropper
(connor209/CardCropper) is where a batch is conditioned and priced, on its
**Price batches** page. The app is its pricing ENGINE: CardCropper sends a
CardUploader job's cards to `/api/batch-comps`' fields form at depth 3 and
shows what comes back — the house price, the decision, every sale counted and
left out — so the sale filter, the search ladder and your rules live here
once. CardCropper never decides which sales are the card. Picks are repriced
by the reprice form, rules saved through `/api/price-rules`, votes through
`/api/price-feedback` (`docs/BATCH_COMPS.md`). Change a rule here and the next
CardCropper run has it.

**Two computers, one account: work claims (migration 051).** Opening a job in
CardCropper's Grade by eye or Price batches claims it for that stage
(`/api/work-claims`, `lib/work-claims.js`); the job lists say who has it and
how far they have got, and opening a job somebody else holds WARNS — never
refuses, since a claim left open must not lock the other person out, and one
untouched for two hours is stale. `computer` is what tells two people apart
under one login. Until 051 is applied CardCropper works without claims.

## Gotchas that have already bitten

- **`packages/core` runs in a BROWSER, so its syntax is capped by Safari.**
  `inferCondition` used a regex lookbehind to stop "60 HP" reading as Heavily
  Played. Safari only learned lookbehind in 16.4, so an older iPad throws —
  and because the minifier rebuilds a regex literal as `RegExp("(?<!…")`, a
  runtime constructor rather than a literal, it does not fail at load. It
  fails the first time the function is CALLED, so the app opened, every other
  screen worked, and one screen white-screened on one device. Diagnosing that
  from the symptom is nearly impossible; `check-corebrowser.mjs` greps for it
  instead. **The copy that actually broke was not in core** — it was a third,
  hand-copied `inferCondition` in `Panel.js`, which now delegates.
- **Relative imports of moved modules.** Anything written against the pre-
  workspace layout may `import … from "./pricing.js"`. That resolves to nothing
  now — it must be `@compfinder/core/pricing.js`. The build catches it; it has
  happened twice (`stockcheck.js`, `carduploader.js`).
- **Vercel Root Directory** is per-project: `apps/app` and `apps/public`. A
  deploy that builds fine then can't find `routes-manifest.json` means the root
  directory is wrong, not the code.
- **`packages/core` has no `"type"` field** on purpose: `pricing.js` and
  `soldcomps.js` are CommonJS, the rest are ESM. Fine through the bundler.
  Running an ESM one under bare `node` warns; harmless.

## EPN affiliate links

`packages/core/epn.js` tags eBay links. **Live since 2026-08-25** — campaign
`5339194433`, set on `compfinder-public`. It is inert wherever
`NEXT_PUBLIC_EPN_CAMPID` is unset, which is how it stays safe on the app. Two
standing rules:

- **Never tag a link the account holder is expected to click** — their own
  listings (Inventory, the my-listings banner, ListForm) and the whole
  Arbitrage tab. Commission on your own purchases gets the account terminated.
- **Set it on `compfinder-public` only, never on `comp-finder`.** The variable
  is read once in `packages/core/epn.js`, which both apps share, and
  `apps/app/.env.local.example` carries the same name. Set on the app it tags
  QuickSearch's own "Buy one now" rows and the batch comp rows — links the
  account holder clicks. Separate Vercel projects are what keep this safe; it
  is one dropdown away from not being, so re-check it after any project change
  rather than assuming.

**Every tagged link says which card it was on.** `apps/public/lib/epn-tag.js`
builds the sub-ID — `buy-hero-prismatic-evolutions-131` — from a fixed list of
slots and the card's own set and number. The slot stays the FIRST segment on
purpose: those three have been reporting since the campaign went live, so a
prefix match still selects what it always did and the card is additive. Since
2027-01-02 Vercel Web Analytics counts visits (next to `## Pages are counted`),
but only the EPN dashboard says which card a click to eBay came from —
reading it by set is what decides which cards to publish next.

What it is likely to earn, with the sums, is in `docs/EPN_EXPECTED_RETURN.md`:
~3p per outbound click, ~£0.0045 per search, so **~740 searches a day for £100
a month**. One £10 Pro subscriber is worth about 2,200 free searches — the
number that should settle any trade-off between "more clicks to eBay" and "more
visitors who find the batch tool".

## Before the public page goes live

Things deliberately set for a page with no visitors. Each one is wrong the
moment strangers can reach it.

- [x] **Rate limit back to 120/hour.** Done 2026-08-23. `PUBLIC_LIMIT` is the
      default in `apps/public/app/api/price/route.js`; `PUBLIC_RATE_LIMIT_PER_HOUR`
      still overrides it. Our own runs use `AUDIT_TOKEN` instead — every audit
      script sends it via `scripts/lib/audit-headers.mjs`, which warns loudly
      when it isn't set rather than letting a long run die of 429s an hour in.
- [x] **Throttle our own calls to SoldComps.** Done 2026-08-23, migration
      `021_soldcomps_global_pacer.sql`. A leaky bucket in Postgres hands out
      slots 1100ms apart (~54/min, short of their 60 on purpose); a request
      that would wait more than 4s is shed with a "try again in a few seconds"
      rather than queued. In Postgres because each Vercel invocation is its own
      process — an in-process bucket paces one lambda and leaves the rest
      unbounded. Every attempt claims a slot, retries included. Fails OPEN if
      the pacer is unreachable, so the deploy doesn't depend on the migration
      having been run.
- [x] **Bot protection** on `/api/price`. Done 2026-08-23. Turnstile, but as a
      pass rather than a per-request token: `/api/challenge` trades one solved
      token for a signed 30-minute cookie bound to the visitor, and `/api/price`
      checks the cookie on cache misses only. One challenge per half hour, and
      nobody re-reading a cached price is ever asked. **Inert until both
      `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` are set** —
      set both or neither, since the secret alone asks for a check the page
      can't solve.

      **The check is the one guard a phone can fail on its own**, and it did,
      for two months, on any card that missed the cache: the search stopped on
      "No luck — just checking you're human", which is the server's
      *interstitial* copy printed as a verdict. Three things had to change, and
      all three are worth keeping in mind before touching this again.

      **The pass binds to a NETWORK, not an address** (`clientNetwork()` in
      `lib/turnstile.js` — IPv4 /24, IPv6 /64). A phone's egress address moves
      while the visitor is waiting: carrier CGNAT rotation, or a dual-stack
      handset answering one request over IPv4 and the next over IPv6. Bound to
      the exact address, a pass earned a second earlier is not a pass any more.
      A /24 keeps what the binding is for — a proxy fleet spans the internet,
      not 256 neighbouring addresses. `::ffff:a.b.c.d` is unwrapped to its
      IPv4 /24 rather than bucketed by /64, or every mapped address on the
      internet would share one tag; `check-turnstile.mjs` pins that case.

      **An interactive challenge must be impossible to miss.** Cloudflare
      decides per visitor whether the check can be silent and asks a phone far
      more often than a desktop. The widget used to be pinned bottom-right at
      12px — a small box in the home indicator's lap, on a page still showing a
      spinner — so nobody tapped it and `timeout-callback` killed the search
      thirty seconds later. `before-interactive-callback` is Cloudflare saying
      a tap is needed; that is when the panel goes to the middle of the screen
      with a line of copy on it.

      **The widget's own hostname list is the thing that was actually
      broken, and it failed silently for two months.** Diagnosed 2026-08-28:
      the check reported `110200` — Turnstile for "domain not allowed" — and
      the cause was **a stale Home Screen icon**, not the widget. The sitekey
      was right and the widget listed both `lastcomp.co.uk` and
      `www.lastcomp.co.uk`. The phone was simply not on either of them: an
      iOS icon added before the domain went live keeps the origin it was
      installed from, so every page it opened came off an old Vercel
      hostname Turnstile had never been told about. Safari on the same phone
      worked. Deleting and re-adding the icon fixed it.

      **`start_url` in `manifest.js` is "/" — relative — and that is what
      makes this possible.** iOS resolves it against wherever the icon was
      installed from and keeps that origin permanently. Making it absolute
      does NOT fix it: a start_url outside the manifest's own origin is out of
      scope and ignored, so it would be a no-op dressed as a fix. The real
      remedies are a canonical-host redirect in middleware (gated to
      production, or a preview deploy bounces to live) or re-adding the icon.
      **The redirect is in place as of 2026-08-28** — `apps/public/middleware.js`,
      with the decision in `lib/canonical-host.js` and `check-canonical-host.mjs`
      pinning it: production only, 308 so a POST keeps its method, and **no
      redirect at all when `NEXT_PUBLIC_SITE_URL` is unset**, because the
      `siteUrl()` fallback is the apex and Vercel 308s the apex to www — a
      redirect built from the fallback would loop forever, precisely when a
      config var went missing. A stale icon now heals on its next launch; the
      diagnostic below stays.

      **This cost two wrong diagnoses, and both were confident.** First the
      mobile-network story — carrier drift, a corner-pinned widget — three
      plausible causes fixed blind because the site has no analytics and there
      was no route from "it fails on a phone" to why. Then, once `110200`
      named a domain refusal, the assumption that the widget's hostname list
      was short. Both were reasoned and neither was checked, because neither
      could be from here. **The lesson is the ordering: instrument first, then
      fix.** One line of small print carrying Cloudflare's own error code and
      `location.hostname` settled in one retry what two rounds of inference
      got wrong.

      **A client-reported error code must never unlock the server.** It is
      tempting to let `110200` fail open, since a challenge that cannot
      succeed is a wall rather than a guard. Don't: the code comes from the
      page, so anything can claim it, and /api/price would be spending money
      on whoever asked. A widget that genuinely is misconfigured is fixed in
      the dashboard.

      **Add every host the widget can render on**, including a vercel.app host
      if previews are meant to price anything — a preview on a host Turnstile
      doesn't know fails exactly this way, and looks like a broken build.

      **Nothing in `turnstile-client.js` may wait forever, and a failed search
      gets a Try again.** Every await there is bounded, because the state to
      degrade into is a page that says what went wrong and offers another go —
      not a spinner with no end. `price()` in `use-card.js` allows two
      challenge rounds rather than one, since a second challenge in a row is
      the normal outcome of drift rather than a failure, and it never lets the
      server's "one moment" reach the screen as a final answer.
- [x] **Privacy policy and affiliate disclosure.** Done 2026-08-24,
      `apps/public/app/privacy/page.js` with an `#affiliate` section, plus the
      disclosure inline in the home footer rather than only behind a link. The
      site had none of its own — only the business app's, a different Vercel
      project — so any link to `/privacy` 404'd. EPN review the live site, so
      this was blocking the application. The contact address on it,
      `privacy@lastcomp.co.uk`, is live and receiving — confirmed 2026-08-25.
- [x] **Apply to EPN, and set `NEXT_PUBLIC_EPN_CAMPID`** (5339194433). Done
      2026-08-25: the campaign is live and the ID is set on `compfinder-public`
      **only** — confirmed, and the thing to re-confirm if the projects are ever
      recreated, because commission on your own purchases ends the account and
      `apps/app/.env.local.example` carries the same variable name.

      Every tagged link now reports which card it was on, not just which module
      (`lib/epn-tag.js`, pinned by `check-epn-tag.mjs`). That matters more here
      than it would elsewhere: the privacy page promises no analytics and means
      it, so **the EPN dashboard is the only per-page traffic signal this site
      has**, and it only says as much as the sub-ID puts in. Reading it by set
      is what decides which cards to publish next — see `docs/MARKETING.md`.

      Still open, and worth a row in `MKRID` once there is evidence of the
      traffic: the rotation is UK-only, so a US visitor clicks an untagged
      link.
- [x] **Open the door to search engines.** Done 2026-08-25.
      `PUBLIC_ALLOW_INDEXING=1` on `compfinder-public`; robots.txt allows all
      but `/api/` and the `noindex` is gone. Search Console is a **Domain**
      property (verified by DNS TXT, so it covers www and the apex together),
      and `https://www.lastcomp.co.uk/sitemap.xml` is submitted — the full URL
      including www, because a Domain property prefills nothing and the apex
      308s. 450 URLs discovered.

      **URL Inspection confirmed Googlebot sees the price in the HTML** without
      running JavaScript — the whole point of the server-rendering work, and
      the one thing worth re-checking if the card page is ever refactored.

      **What to watch now, because there is no analytics.** The Pages report:
      "Crawled — currently not indexed" at scale is the thin-content verdict
      and the only real risk to the whole approach. "Discovered — currently not
      indexed" early on is just a queue. And the Performance report's query
      list is the closest thing to traffic data the site has — it tells you
      which cards to publish next.
- [ ] **Consent management** (a Google-certified CMP) before any ad code, and
      `ads.txt`, for UK/EEA traffic.

The configuration side is done as of 2026-08-25: `AUDIT_TOKEN`, both Turnstile
keys, `NEXT_PUBLIC_SITE_URL` (www, not the apex — the apex 308s) and
`NEXT_PUBLIC_APP_URL` are all set on `compfinder-public`, and the warmer has
the same `AUDIT_TOKEN` plus the Supabase pair as repository secrets. Migration
021 still has to be applied against Supabase or the pacer logs that it is
unreachable and lets everything through.

**Vercel functions run in `lhr1`.** They defaulted to Washington, which put the
Atlantic between every request and a UK Supabase — a cached price read went
from 0.81s to 0.33s on moving them. Worth remembering if the project is ever
recreated: the default is wrong for this product.

## The SoldComps terms question, settled 2026-08-25

This used to say the public page must not go on a domain until SoldComps
confirmed three things in writing. **That gate is lifted.** Re-reading their
own FAQ answered most of it, and the rest was a question worth less than the
delay it was causing.

Their FAQ: *"Every plan — including free — permits commercial use. Build it
into a paid SaaS, an internal tool, a client deliverable, a mobile app,
whatever. You pay for the requests; what you build on top of them is yours."*

Against the three questions that were open:

- **One server-side key serving anonymous visitors** — answered. They bless "a
  mobile app", and a mobile app cannot ship per-user API keys; it is one key
  serving users the operator never identifies. Same for the paid SaaS they also
  bless.
- **Caching their responses** — unaddressed, but there is no objection to
  construct. Caching *reduces* their load, and every plan is metered per
  request, so caching means we buy fewer. Their only interest runs the other
  way, and "what you build on top of them is yours" leans permissive.
- **Displaying individual comp rows** — the one genuinely open point, and
  weaker than it first looked: the rows are *eBay's* listings. SoldComps is a
  scraper; what they sell is the access, not ownership of the fact that a card
  sold for £X on a date.

**Why we stopped short of asking.** A question invites a policy where none
exists. Faced with a novel redistribution question, the safe answer for a
support person is "no" — and then we are bound by an answer we went and
fetched. Operating on a reasonable reading of terms they wrote and published is
the better position, and the realistic downside was never damages: it is being
asked to stop.

**What that means in practice.** The key can still be cut off, and the day it
is, every uncached search fails — the warmed cards keep serving and nothing new
prices. That risk is real, unchanged, and the reason the cache is worth as much
as it is. It was never a reason to keep the site off a domain.

If we ever do make contact, make it a customer email — what we are building, we
are on Starter, expect to grow, anything you would want us to know — rather
than a permission request. That gets a named human and an implicit blessing
without forcing a ruling.
