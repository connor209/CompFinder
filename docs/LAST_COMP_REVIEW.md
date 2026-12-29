# Last Comp: seven-way review, 29 December 2026

**29 December 2026: the first five are fixed on the branch** (nightly price save, old kept prices, Base Set's page, the receipts' totals, "In your pocket"). They reach the live site when it is merged and the morning jobs have run.

Reviewers: newcomer, collector new to platforms, former Pulse user, seller and show
dealer, modern/sealed/Japanese fan, sceptic, editor. Live site plus code.

**Checked** means looked up again afterwards in the database, the code or the live site.
**Seen** is one or more reviewers' word. Vercel's bot check blocked the reviewers'
browsers on and off, so some pages were read in code only: /japanese, /play, most of
/workings, a filled collection. No real phone was used.

## The short version

The offer (a price with its sales shown) is what every reviewer wanted to keep. The
biggest gaps are not missing features. They are places where the site breaks that
promise. Fix those, then help people decide what to do with the price.

## 1. Broken now

| # | What | Evidence | Fix | Size |
|---|---|---|---|---|
| 1 | **Market's "Modern +12%" isn't real.** The nightly Cardmarket save runs out of time. Pokémon got 17,000 history rows on 28 Dec and 16,000 on 29 Dec, against about 44,300. The Modern line went from 602 cards (88.3) to 119 (99.4) overnight. Yu-Gi-Oh last finished 14 Nov, Lorcana 1 Nov | Checked | **In the app, not Last Comp** (`apps/app/lib/pricesync.js`, 300 second limit, 11 games in a row): Pokémon first, or one run a game. The morning message must judge each game apart. On Last Comp: no line when most of its cards vanish | S |
| 2 | **Set pages, front chart and Higher or Lower use prices from before our own fixes.** Sylveon ex 156 is £125.55 on its set page and £227.75 on its card page. Shining Magikarp 66 is £219.40 and £349.10. 2,637 of 2,986 kept prices were looked up before 28 Dec | Checked, the kept prices; the two card pages seen | Work kept prices out again from the saved searches whenever a rule changes. Should cost no lookups | S/M |
| 3 | **Base Set's page went missing on 29 Dec.** That morning's change lists the ordinary card, but 18 kept prices sit under another version's id. Fossil and Base Set 2 are 404s too, though those are mostly not looked up yet. 402 kept prices no longer match a listed card, some of them rightly (jumbo cards) | Checked | Match kept prices by the card's page, not by Cardmarket id. Never 404 a set we know: show it unranked | S |
| 4 | **/receipts says "We can't add this up right now".** It reads all 455 cards in 7 seconds, or gives up and keeps that for an hour | Fault checked, cause likely | Work it out in the morning job and store it | S/M |
| 5 | **1st Edition sales count as the ordinary card.** 167 of the 341 older cards we track (to mid 2003) have at least one, 1,770 sales in all. "Which printing is yours?" doesn't change the price either | Checked; the last part seen, and the code for it is never used | Treat it as reverse holo is treated. Measure lost prices first. Until then hide the choices that do nothing | M |
| 6 | **"In your pocket" is too high.** The price already includes postage and it is added again. At the site's own fee rate a £3 card keeps £0.95, not £2.12. Fees are old too: 40p an order over £10 since 12 Feb 2026, and UK private sellers pay none | Checked, except the business rate for cards | One sum, a Private / Business switch, the date fees were read | S |
| 7 | **"See each one we didn't" isn't true.** Left-out sales are only totals | Checked | Make each reason open its sales. They are already on the page's data | M |
| 8 | **Search.** "Pikachu" offers Battle Academy and promos first. "58/102" offers nothing. "pikchu" does better than "Pikachu" | Checked | Rank by sales or price over the whole name, read the slash, add pictures and "See every Pikachu" | M |
| 9 | **Collection's CSV load.** 11 of 13 rows refused over the heading "Card No.", one matched to the wrong Nidoran, and "Played" becomes NM | Seen | A preview before saving. Unknown condition stays unknown | S/M |
| 10 | Front-page move says +65%, the card says +46%, because they count 30 days back from different days | Seen | One start date | S |
| 11 | No page for a crash, and the opening logo stays up if scripts fail | No crash page: checked. Logo: seen by two | An error page, and a time limit in CSS | S |

Smaller, all seen: the person check is still the old pink. Workings and share picture say
"90 days" when the sales start later. The M Lucario EX 55a link on the front page asks
"which one?". Base Set pictures show the 1st Edition stamp beside unlimited prices.

## 2. Gaps in the offer

| Gap | Who missed it | First step | Size |
|---|---|---|---|
| **Near mint and played prices beside the headline.** Blaziken 3 reads £21.17; near mint was £42.99, far down the page | Newcomer, collector, Pulse user, seller | Put both under the big number, or say too few sold | S/M |
| **What do I do with this price?** | Newcomer, seller | "Selling it" block: keep on eBay, offers at 70 to 85%. Move "Being offered one?" up; it sits six phone screens down | S |
| **More than one card at a time** | Newcomer, seller | Paste a list. Then a two-sided trade total | M |
| **Collection that knows what I own** | Collector, Pulse user | Printing, condition and grade change the value. "Sold it" keeps the profit | M |
| **Why did it move?** | Modern fan, Pulse user | A dated line on two or three movers a week, linked to an article | S/week |
| **Two markets on one site.** Feraligatr 4 is £37.38 on its Pokémon page and £69.55 on its card page | Modern fan, Pulse user, sceptic | Name the source beside each heading, eBay UK first where we hold it | S/M |
| **Who runs this?** No About page, no "this price looks wrong" | Sceptic, editor | A short About page that says we trade cards. A report link on card pages | S |
| **Nothing to follow, no release calendar** | Modern fan, Pulse user | Follow a set or Pokémon on the device. /releases off the upcoming-set data | M |
| **Good pages are buried.** Higher or Lower is in the last line of the front page | Modern fan, editor | A "Today" strip: game, top mover, next release | S |
| **Plain words.** Raw, slab, reverse holo, 1st Edition, PSA grades, fakes, wear | Newcomer | Tap a word for one sentence, one labelled picture of a card | S |
| **UK sold prices for sealed** | Seller, modern fan, Pulse user | The 20 most looked-at boxes. Costs lookups | L |
| **Longer UK history** | Pulse user | Draw the sales we already keep, with the start date | M |

**Don't chase:** other games, population counts, card scanning, accounts. Pulse does those
and they aren't why anyone would choose us.

## 3. Against Pulse

- **Ahead:** every counted sale on show, refused price moves explained, free grading sums, no account.
- **Behind:** condition split, a year of history, sales log, screener, alerts.
- **Prices:** of ten cards, four were within 10%, using our card page price for Sylveon. Most big gaps come from us mixing
  conditions: Entei 6 is £122.51, and our own near mint figure (£165.66) matches Pulse's £165.68.

## 4. Don't break

One big price in plain words. The counted sales and reasons. UK beside overseas. Refusing
a figure on too few sales. Fast priced pages (about half a second).

## 5. Articles

**One proper article a week, on Tuesdays, not one every two or three days.** Add a short
Friday note, "Spikes we didn't believe this week", once item 1 is fixed: the figures draft
themselves, a person writes three sentences. Move to three a week only if six weeks of
that holds. Reasons: UK shops already cover the news, Google marks down pages made in
bulk without adding anything, and a blog that stops looks abandoned.

| Date | Title | Needs first |
|---|---|---|
| Tue 5 Jan | Found your old Pokémon cards? Check these five things first | Nothing |
| Tue 12 Jan | We priced a Base Set Charizard off the wrong card. How to spot it | Items 3 and 5 |
| Tue 19 Jan | PSA opens in London: which cards are worth sending? | Item 6. Confirm the date with PSA |
| Thu 28 Jan | Taking cards to Birmingham? What a table offer should look like | Item 6. Regionals, NEC, 30 to 31 Jan |
| Tue 2 Feb | What Pokémon cards really did in the UK in January | Item 1 |
| Sat 6 Feb | Flowing Fists is out: what we know, and why there's no price list yet | A price build filed now, so its cards are tracked from day one |
| Fri 12 Feb | Flowing Fists after a week: what UK buyers paid | Hold unless five cards have 3 or more sales |

In reserve: the £25 Sylveon that isn't a £225 Sylveon. Why Pulse, Cardmarket and eBay
disagree. What a played card really sells for. 1st Edition, shadowless or unlimited (after item 5).

**Rules.** Name the market beside every figure and never mix the two. Freeze figures with
a date. Never say "all time": our kept UK sales start 28 September 2026. No predictions, no odds
of a grade. No eBay links; send people to the card page. Say if AI helped write it. A
person reads and approves every one.

**Build (M).** `/guides/<name>`, one file an article in the repo, a script that fills the
price table, a named author, corrections at the foot, sitemap and Article data, one "Read about this" line
on matching card and set pages. A count per article needs the privacy page changed first.

**After six weeks.** Carry on if six of seven are indexed and three gain searches each week. Stop
if three sit at "crawled, not indexed", or two Tuesdays are missed.

## 6. Order

1. Items 1, 2, 3, 4 and 6. Pause posts that quote Cardmarket moves until item 1 is done.
2. Items 5, 7 and 8, and near mint and played beside the price.
3. About page, "Today" strip, "Selling it", and /guides with the first article.
4. Paste a list, trades, and a collection that knows printing and grade.
