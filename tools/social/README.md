# Daily posts

Last Comp's daily posts: picks the cards from the sales we keep, draws the
pictures, makes the two videos, writes the captions, asks for approval in
Telegram, and posts what was approved to Instagram and Facebook. The countdown
also goes to TikTok and YouTube Shorts.

```
node scripts/track-sold.mjs --social                    # look up tonight's set (up to 60 requests, out of the day's 260)
node scripts/build-social-day.mjs --out posts           # pick, draw and save the day
node tools/social/render.mjs --placeholder              # the templates, empty
```

Both run at 02:00 UTC in Actions as **Build today's social posts**. The pictures
are under the run's Artifacts and the Summary says what each post is, or why it
was held.

`config.mjs` has every number and list. `pick.mjs` decides, with no network and
no clock: UK sellers' counted sales only, the median of 30 days ending yesterday.

`templates.mjs` is the look and takes finished figures; it never works out a
price. `render.mjs` holds anything with a gap in it, or words that won't fit,
and says why. `daySet()` lists every picture and the shape of `day.json`.
The logos are the design system's own SVGs: don't redraw them.

`video.mjs` turns the drawn frames into silent mp4s with ffmpeg, the 27 second
countdown and the 13 second Guess the price, and reads each back before letting
it go out. It adds no words of its own.

## Words, hashtags and picture descriptions

`words.mjs` writes them all. `check-socialday.mjs` pins the rules.

- **The first line says Pokémon cards and the UK**, because search reads it and it is
  the YouTube title. One sentence, under 100 characters for the Top 5.
- **Five hashtags at most**, on the last line: `STEADY`, then the Pokémon and the set.
  Instagram stops at five (read 29 Dec 2026). They help search, not reach.
  A set that is one word or a number gets "Pokemon" in front (#Pokemon151).
- **The Top 5 names no Pokémon in its tags or its cover's description**: number 1 is
  kept for the last picture. #PokemonCollector takes the space instead.
- **Higher or Lower and its answer have none.** They go out as Stories, which carry
  no words.
- **Feed pictures say what they show** (Instagram's `alt_text`; it takes none on
  Reels or Stories). They ride in `social_days`, and `altsFor()` drops them unless
  they are that post's own. Telegram doesn't show them; they are in `day.json`.

## 13:30: Movers and the other three

Mondays only, so it compares whole weeks, Monday to Sunday. It went out daily until
1 January 2027, and the same cards kept coming back.

The other days have one of three, by `midday` in `config.mjs`. Needs migration 071.

- **Raw, 9 or 10** (Wed, Sat): one card's raw, PSA 9 and PSA 10 prices. Five steady UK
  sales of each grade, off the graded sales we keep, and each dearer than the last.
- **What £20 buys** (Tue; £50 and £10 in turn on Fri): four cards, never over the amount.
- **This or that** (Thu, Sun): two cards within 3% of each other.

A card on any of the three rests 30 days. If the day's own can't be made, Telegram says
why and another of the three takes the time.

## Explainers

`explainers.mjs` holds seven posts with no price in them. One a day comes to
Telegram for 20:30, in order, until each has been posted or rejected; one left
unanswered comes round again. Then they stop. Add new ones to the end of the
list with a new id. Needs migration 064.

## Approving and posting

`queue-social.mjs` puts each post in `social_posts` (migration 059) and sends it
to our Telegram chat with Approve and Reject. A press lands on Last Comp's
`/api/social/telegram`, which only changes the row. `publish-social.mjs` (every ten
minutes, **Post what's approved**) posts rows that say approved and are due.

- **Nothing goes out without a press** unless auto mode is on (below), and nothing after 22:00 or on another day.
- **Drawn again means asked again.** Buttons are signed with the drawing and the chat.
- **One post can be drawn again** (`only` in the workflow: comp, quiz or guess). Same card, figures
  and words, and the other posts keep their approvals. `again` redoes the whole day.
- **Never twice.** Progress is saved per platform. If Meta never answered the last
  call, that platform is left for a person to look at and isn't retried.
- Secrets, in GitHub only: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`,
  `META_PAGE_TOKEN` (a system user's token that never expires, given Last Comp's
  Page and nothing else; a Page's own token works too). `AUDIT_TOKEN` must be the same there and on Vercel.
- **TikTok and YouTube go through Buffer's free plan** (`buffer.mjs`, chosen 28 Dec
  2026; Zernio is the spare). Secret `BUFFER_API_KEY`, with Buffer's posts, assets and
  account permissions. Without it they are skipped. Buffer says yes before the
  platform has, so we wait for its answer, and only a clear no is ever tried again.
- **Only the countdown goes there.** The free plan sends one Short in any 24 hours,
  counted to the second, so a little early is waited for and two a day can't work.
  Buffer's whole YouTube allowance also runs out some days until 08:00 UTC
  (status.buffer.com, 27 Dec 2026). Telegram says so, and TikTok still goes.
- **The key runs out on 28 December 2027.** Telegram says so every morning for the
  last 30 days. The date is `KEY_ENDS` in `buffer.mjs`.
- `check` in the workflow only reads: what's connected and what would be sent.
- **TikTok gets its own copy of the countdown** with no logo or address in it or in
  its words. Its Content Sharing Guidelines forbid both and can close an account for
  it (read 28 Dec 2026). It is the second file on the post; no second file, no TikTok.
- **TikTok posts carry its "Promotional content" label**, TikTok's own rule for an
  account posting about its own site.
- **Postgres starts the jobs** (migration 060), because GitHub's own timer ran 5 to
  16 hours late. It uses a key in Supabase's Vault called `github_timer`. If posts
  stop arriving, check that key hasn't expired. A day already made isn't made again
  unless `again` is ticked, since that would undo what was approved.
- **The Meta app must be in Live mode**, or its posts are only visible to us.
- Instagram's API can't add a poll to a Story, so the quiz asks in the picture.

## Auto mode

Off unless we switch it on. When it's on, a post nobody has decided on goes out at
its time without a press. Needs migration 066, and running that leaves it off.
The rules are `apps/public/lib/social/auto.js`; `check-autoposts.mjs` pins them.

- **In our own Telegram chat: `auto`** says how it stands, **`auto on`** asks for a
  press, **`auto off`** works at once. Another chat gets nothing. In a group with the
  bot's privacy mode on, put a slash first: `/auto off`.
- **It can't be switched on until the last seven full days were clean**: posts out on
  each, none failed, unsure, rejected, or approved and never sent. A day with no
  posts isn't clean. A post nobody answered doesn't count against a day.
- **It switches itself off, and says so**, when any post fails or a platform never
  answers, and it takes seven clean days to come back.
- **Reject always wins**, up to the moment it starts going out. Pressing something
  and undoing it leaves that post waiting for Approve.
- **It never sends** a post that was held, failed, or rejected and drawn again; one
  Telegram didn't take; one you had under half an hour to look at, counted from 07:00;
  one due before it was switched on; or one that promises a reply, which only we can
  give. That last is the "What's it worth?" explainer today. The others go.
- **Can't read the switch, or no 066: it's off.**

## The morning message, and jobs that fail

`scripts/morning.mjs` sends one message at 7 in London (**Morning message**):
orders to pack, yesterday's sales, new cards, the week's moves, and whatever
didn't run. Needs migration 061, where each nightly job says how it went.

- **It judges a job by what it left behind**, not by GitHub's list of runs, so
  the app's own jobs on Vercel are covered too.
- **Money never goes to a group chat.** Save our own chat's ID as the secret
  `TELEGRAM_PRIVATE_CHAT_ID` and the whole message goes there instead.
- **Anyone can sign up to the app and connect eBay.** With more than one account
  it leaves sales and orders out until the repository variable
  `MORNING_EBAY_USER` says which is ours.
- **The logs are public, because the repo is.** Never print the message there.
- A job that fails says so itself, with `tell-social.mjs`. A new timed job needs
  that step (`check-morning.mjs` looks) and a line in `JOBS`.

## What it won't post

Rules it keeps, and `check-socialday.mjs` pins:

- **A top 5 with a card held back is not a top 5.** If a card that could rank
  has no trustworthy price, that set is passed over for the one standing by,
  and with none left the post is held.
- **Hold a card whose sales are too far apart** (the one four fifths of the way
  up over 1.8 times the one a fifth of the way up). On 27 Dec 2026 that caught
  Sylveon ex 156, with "30th Anniversary" copies at £20 in with real ones at £225.
- **eBay's answer gives the day of a sale, not the time.** A card with two sales
  on its last day has no last comp, so it can't be Comp of the Day or the quiz.
- **A price is judged at the time the post goes out**: over 36 hours old, held.
- **Yesterday's question is answered with the figures it was asked with**, from
  `social_days` (migration 058).
- **Guess the price has one right answer.** Every sale in the 30 days is within
  1.45 times the median and both wrong prices are ones nobody paid, or somebody in
  the comments is right to argue. The place, the gaps and the pence give nothing
  away. Needs migration 063; until then it is named in Telegram and not sent.
