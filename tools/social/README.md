# Daily posts

Draws Last Comp's five daily posts to the social media kit. Pictures only so
far: choosing the cards, the video and the posting come next.

```
node tools/social/render.mjs --placeholder              # the templates, empty
node tools/social/render.mjs --data day.json --out dir  # a real day
```

`templates.mjs` is the look and takes finished figures; it never works out a
price. `render.mjs` holds anything with a gap in it, or words that won't fit,
and says why. `daySet()` lists every picture and the shape of `day.json`.
The logos are the design system's own SVGs: don't redraw them.

Rules for whatever fills `day.json`:

- **A top 5 with a card held back is not a top 5.** If a card that could rank
  has no trustworthy price, hold the whole post.
- **Hold a card whose most expensive fifth sells for over 1.8 times its cheapest
  fifth.** On 27 Dec 2026 that caught 22 of 180 cards, and one was Sylveon ex
  156: the site said £125.55, between real copies at £190 to £275 and
  "30th Anniversary" ones at £20 to £55.
