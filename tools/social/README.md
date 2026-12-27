# Daily posts

Last Comp's five daily posts: picks the cards from the sales we keep, draws the
pictures, makes the countdown video and writes the captions. Posting comes next.
**Nothing is posted from here yet.**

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

`video.mjs` turns the drawn frames into a 27 second mp4 with ffmpeg, silent, and
reads the file back before letting it go out. It adds no words of its own.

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
