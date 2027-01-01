/**
 * What has changed on Last Comp, in the visitor's words.
 *
 * WRITTEN BY HAND, not generated from commits. The commit messages in this
 * repo are internal reasoning — "Cache the reads, not the page" — and a
 * visitor should not have to decode them. Generating this would produce a feed
 * of refactors nobody outside the project can act on, which is worse than no
 * changelog at all.
 *
 * WHAT BELONGS HERE: anything someone using the site would notice. A price
 * that was wrong. A screen that got faster. A thing that now exists. What does
 * not belong: refactors, cache keys, test suites, config. If you cannot write
 * the entry without naming a file, it isn't an entry.
 *
 * THE FIXES MATTER MORE THAN THE FEATURES. This site's whole proposition is
 * that it shows its working and admits when it isn't sure; a changelog that
 * only lists new things reads like marketing and earns nothing. The £44.75
 * entry below is the most valuable one here precisely because it is
 * embarrassing.
 *
 * ONE RISK, worth naming: a changelog that stops being updated says the
 * project is abandoned, louder than having none ever did. Keep entries cheap
 * to add — one object, a date and a few lines — and only add one when
 * something a visitor would notice actually ships.
 */
export const CHANGELOG = [
  {
    date: "2027-01-01",
    changes: [
      "Lots of cheap cards on older set pages said \"No price yet\", as if we knew nothing about them. Sets back to XY now show a rough guide for commons, uncommons and reverse holos, and a card that averages under a pound in Europe says so."
    ]
  },
  {
    date: "2026-12-31",
    changes: [
      "Tap a card and its picture and name are there straight away, while we're still finding the price. Some cards we have a picture for were coming up without one, like Oddish 001 from Lost Origin. When one request failed, the page carried on without knowing which card it was.",
      "Which version is yours? That's now at the top of a card's page, and under each card on its set page, so you can go straight to the reverse holo or the Master Ball one.",
      "Picking a Poke Ball, Master Ball, cosmos holo or 1st Edition copy used to show the ordinary card's price. Each is now priced on its own sales, and if there aren't enough we say so.",
      "On recent sets, a sale at more than twice what a card normally goes for no longer counts. One £9.95 sale was pulling a £4 Exeggcute up to £4.63. Most prices this changes come down by pennies.",
      "Each version of a card has its own little icon. They're under each card on set pages, with a key at the top saying which is which.",
      "The search box shows a picture of each card it suggests.",
      "Our charts are smoother and easier to read. On a card's page the line is what it's been selling for, the small dots are the sales, and most people paid between the two dashed lines.",
      "Set pages have bigger pictures, rarities to filter by, how much of the set you own, and a tab for its boxes and packs.",
      "You can look through sets and sealed product by era, from the menu under Sets or on the pages themselves. Sealed also shows which eras are going up or down, going by European prices.",
      "Older cards worth £50 or more are getting a separate price for near mint, lightly played, moderately played and heavily played, from the condition UK sellers picked on eBay. Each shows how many sold and when the last one did. We do a few each day, so it takes about a month to get round them all. Where fewer than three sold, we say so and don't guess.",
      "When a seller accepts a best offer, eBay's sold list still shows what they asked. That made some prices a little high. Where we can find what was really paid, we now use that, and the workings say so.",
      "Your collection ignored the condition you picked: a heavily played card counted for as much as a near mint one. Now it takes the price for that condition, where enough sold in it. Often they haven't, so other worn cards are marked \"not adjusted for wear\", and we tell you how much of your total that is.",
      "Loading a CSV put anything it didn't recognise down as near mint, even \"Played\". Played now loads as played, and if we can't read a condition we leave it as Not set.",
      "Pick a condition from a list, on the search box or on a card's page, and the price changes to that condition. Where we don't have a price for it, the list tells you and the price stays as every condition together.",
      "Some cards were sold twice under one number, once ordinary and once with a stamp. Zarude 088 said £7.14, which was a £3.75 card mixed with the £11 Pokémon Center one. The stamped ones are now left out, and the page tells you what they go for.",
      "Promo cards often warned that their sales might be another printing when they weren't. Sellers write \"MEP 088\", not the set's full name, and now that counts.",
      "A slab's price no longer shows when it comes from one sale at over ten times the grade below. Zarude's only PSA 10 sale said £828.90, next to £44.54 for a PSA 9."
    ]
  },
  {
    date: "2026-12-30",
    changes: [
      "Worth grading has a proper list. It now covers every card we have a UK price for, compares UK sales with UK sales, and can show the ones that pay without a 10, or cards under £20. It leaves out old cards where only worn copies sell raw, because the gap would look bigger than it is.",
      "\"Is it worth grading?\" had gone quiet on card pages. When we stopped counting graded cards in raw prices, we stopped counting them there too, so most cards said we couldn't tell. It's back.",
      "Set pages now list every card in the set. You can search them, and put them in order of price or card number. Where too few have sold on eBay UK to say what a card goes for, you'll see its European average instead, and it says so.",
      "There was too much to read. Most of the explaining is now behind a small i beside the thing it's about. Hover over it or tap it."
    ]
  },
  {
    date: "2026-12-29",
    changes: [
      "Some old cards were showing the price of their anniversary reprint, which has the same number on it. Gengar 94 from Triumphant said about £32, and Luxray LV.X from Rising Rivals about £38. We've gone through the 24 old cards worth far more than their reprint, and their prices now come from the original only. If hardly any originals have sold, we say so rather than guess.",
      "Some prices were too high because graded cards were being counted as ordinary ones. eBay sellers say when a card is graded, even if the title doesn't, and we now read that. A sale far away from all the others is left out too. Umbreon ex 161 from Prismatic Evolutions was the worst: it said about £940 when most were going for around £720.",
      "Your collection can now say which version of a card you own. Pick reverse holo, Poke Ball or Master Ball on a Scarlet & Violet card and it's counted at what that version sells for on eBay UK, not the ordinary copy's price. More ordinary cards from those sets have a UK sold price there too.",
      "The value line on your collection now follows each card's own eBay UK sales, version by version, and ends on the same figure as your total. It used European average prices before, so the two could disagree.",
      "New: prices for each version of a card, starting with the Scarlet & Violet sets. A set's page now lists every card in it, with the ordinary copy, the reverse holo and any Poke Ball or Master Ball pattern priced apart from eBay UK sales. Card pages show the same. The ordinary Umbreon from Prismatic Evolutions is about £2.28 and the Master Ball one about £65.",
      "Commons hardly ever sell one at a time, so where we have too few sales we show a guide instead, in grey: what \"pick your card\" listings usually charge for that kind of card. It's never mixed in with a real price.",
      "\"In your pocket\" was too high, because it counted postage twice: a £3 card said £2.12 when a business keeps about 89p. It now shows what you'd keep selling your own cards, with the business figure beside it.",
      "Market said modern cards were up 12% in a month. They weren't. Our nightly prices had been cut short, so most of those cards had dropped out of the sum.",
      "Set pages, the front page's chart and Higher or Lower could show an older price than the card's own page. Sylveon ex 156 was £125.55 on one and £227.75 on the other. They now follow the card page.",
      "Base Set's page vanished for a day. It's back, and a set we don't have enough prices to rank now shows what we do have.",
      "The receipts said it couldn't add up. It's added up each morning now.",
      "You can now tap any past sale on a card's page, or in its workings, to see the listing on eBay. They're affiliate links, like our other eBay links, and it never changes which sales we count.",
      "The chart on the front page showed one price and the card's own page showed another. Blastoise ex from 151 was £129 on the chart and £88.77 when you tapped it, because the chart used European averages. The chart and the lists under it now use eBay UK sold prices, and which way a card went comes from those sales too.",
      "The front page had a Charmander from 151 at £75.79 that opened on a page saying £2.37. The £75.79 was a promo with the same name and number, and the page is about the ordinary card. The front page and Market now only show the card you'll actually land on.",
      "Set what you'd pay for a card on your wishlist, and the front page now tells you when it sells for that on eBay UK. It used to count a European average as reaching your price, which it isn't.",
      "Some cards said we were highly sure of a price and to treat it as a ballpark, both at once. If the sales are a long way apart, it now says medium.",
      "We now count how many times each kind of page is opened. It's one number a day with nothing about you in it, and the privacy page says exactly what's kept.",
      "Base Set Charizard was priced partly off Base Set 2 Charizards, because both are number 4. Half the sales behind it were the other card. We now read the number after the slash, 4/102 or 4/130, on every card that prints one.",
      "Graded cards listed as \"ACE Gem Mint 10\" were being counted as ordinary raw copies, which pushed some prices up. They're now left out like any other slab.",
      "\"16 sales in 90 days\" was wrong for cards that sell fast. We only see the newest sales, so the page now says which day they start from.",
      "The grading list could put a card first on the strength of three sales. A grade now needs five to be on it.",
      "Card pages now list every sale we left out. Ones for a different card number were missing.",
      "New: The receipts, a page that adds up what we count, what we leave out and why, with a link to check any of it.",
      "New: Higher or Lower. Two cards, which one sells for more? Five pairs a day, the same for everyone.",
      "New: Flowing Fists has a page before it's out, with the dates and what we know so far.",
      "Your collection now says what moved since you last looked.",
      "Sharing a card sends a link as well as the picture.",
      "On a phone, the search box is now at the top of every page."
    ]
  },
  {
    date: "2026-12-28",
    changes: [
      "Set pages now list a set's most expensive cards, up to 20, in order of what they sell for on eBay UK. 151 starts with Charizard ex, as it should. 45 sets have a page for the first time, Base Set included.",
      "About 1,550 more cards show their price as soon as the page opens, instead of looking it up while you wait.",
      "How fast a card sells is now counted from the day we looked it up. A price a few weeks old could wrongly say \"Hard to sell\".",
      "Card pages now say what day we looked the sales up. If eBay's sold prices can't be reached, you get the last ones we had instead of an error.",
      "Set pages said \"dearest first\", but some were missing their most expensive cards: 151 didn't have Charizard ex on it. That's fixed too.",
      "Our eBay links are now marked \"Ad\" above the links, because eBay pays us commission if you buy through them. The privacy page was also wrong about this: eBay can tell us which item sold through a link, though not who bought it.",
      "The price move on a card could look like it contradicted the price, such as \"£1,248, down 11% from £1,235\". It now gives the last 30 days' own figure.",
      "One reason for leaving a sale out showed as computer code. It now says the postage was out of line with the item.",
      "Searching for a slab and then going to eBay now looks for that slab, not the raw card.",
      "Seen one of our daily posts? They're all on one page now, with every card in them."
    ]
  },
  {
    date: "2026-12-27",
    changes: [
      "Sylveon ex 156 said £125.55, and nobody was paying that. Real ones were going for over £200. We were also counting much cheaper anniversary cards listed under its number. Those are left out now, and the page says when we've done it. Shining Magikarp 66 had the same problem with its Celebrations reprint.",
      "New sets now turn up here by themselves, usually the morning after they're listed. We'd fallen behind: anything released since August was missing, 30th Celebration and Delta Reign included. Nearly all the cards in those two are in now. We leave out any we can't put a number to for certain.",
      "The three-era chart under Market was wrong about vintage. It showed a 41% jump in October that then vanished, made of a few odd sales of cards that rarely sell. A card now only counts on that chart when the copies for sale back its price up. The \"four weeks\" figure above it could also cover six weeks if we'd missed a few nights, and that's fixed.",
      "Nearly 3,000 more cards have a picture, on their own page and in the search box too. A few dozen Japanese sets that were mixed in with the English ones have moved to where they belong.",
      "\"Buy one today for\" could point at an auction, where the price was only the bid so far. It now only shows something you can buy straight away, and auctions are labelled in the list with their bids.",
      "One sale at a silly price no longer squashes the whole chart on a card. Sales a long way off the rest are named under it instead. They still count and they're still in the list.",
      "Listings whose title says \"read description\" are now labelled, on the buy button too, because it can mean damage.",
      "Going from 90 days to 30 on a card no longer runs the search again.",
      "The price on a card is now what UK sellers get for it, as long as at least five sold. Before, it mixed in overseas sellers, and that could push it up by a third or more. The figure with everyone in it is still there beside it. With fewer than five UK sales we go on counting everyone, and say so.",
      "Card pages now answer \"is it worth grading?\". It takes what raw copies and slabs have really sold for, takes off eBay's cut and what grading costs you, and tells you the lowest grade where you'd come out ahead. If a grade has fewer than three sales we say we can't tell. There's a list of the biggest gaps under Market.",
      "Slab prices on card pages are stricter. Japanese copies, proxies and other printings in a graded case used to slip in, and now they're left out like they are for raw cards.",
      "Pick a Pokémon and see all of its cards: every Gengar we have a price for, most expensive first, with English and Japanese kept apart. There's one for nearly every Pokémon, and card pages link to them. These are European averages too.",
      "Sealed Pokémon now has its own section: booster boxes, Elite Trainer Boxes, tins and packs, with pictures and what they go for.",
      "So do Japanese cards, listed under their English names. Prices for both are European averages, and every page says so. The UK sold prices are still for English cards only.",
      "Seen one of our price lists on social media? The address on the picture brings you to the same list with today's prices on it."
    ]
  },
  {
    date: "2026-12-26",
    changes: [
      "Last Comp has a new look: black and white, so the only colour on the page is the cards. The old site was dark, small and hard going; this one has bigger words, bigger buttons and plainer English.",
      "Card pages show every sale as a dot on a chart, with the ones we left out as crosses underneath and the reasons beside them. The big number is now what a card usually sells for. It used to be the cheapest one on sale, which has moved to the button.",
      "The front page is a chart made of cards. The further right one sits, the more it went up this week, and the higher it sits, the more it costs.",
      "There's a Market section. It shows which Pokémon cards rose and fell over the last week and month, split into vintage, mid-era and modern, plus sleepers that have climbed quietly for three months, and every artist's cards. The figures come from Cardmarket's European averages and are rebuilt every morning.",
      "We leave out price spikes the rest of the data doesn't support, and show you those too. Averages for cheap cards swing wildly on one odd sale, so a card only makes a list if its trend, its newest sales and the copies on sale agree. The ones that failed are at the bottom of the Market page with the reason.",
      "You can keep a wishlist and a collection, with no account. Set the price you'd pay for a card, or add what you own and what it cost. Both lists stay on your own device, so save a copy of your collection now and then.",
      "Every card page now has a longer price chart. It appears while we're still searching eBay, so there's something to look at straight away.",
      "The prices on the front page's example cards were wrong. They had been typed in by hand months ago and never updated: Umbreon VMAX still said £412 when it was selling for well over £1,000. They're gone.",
      "The site uses the whole screen on a computer now, instead of one narrow column."
    ]
  },
  {
    date: "2026-08-28",
    changes: [
      "Search for a graded card and you now get a graded price. Put a grade in your search — \"PSA 10 Umbreon VMAX 215/203\" — and until now we quietly threw away every sale of a slab, priced the raw card underneath it instead, and showed you that number as if it were the answer. On a card whose slabs sell for hundreds that could come back as a couple of pounds. Slab sales at the grade you asked for are now what the price is built from, raw copies are excluded, and the page says which. If there aren't enough sales at that grade we say so rather than falling back to the raw card — a wrong price is worse than none. Slabs listed the way the label reads — “PSA GEM MINT 10” rather than “PSA 10” — count too; the first version of this was missing them.",
      "There's a page listing every set now, at /sets — 92 of them, ordered by what their cards come to together, with the most expensive card in each. Until now the only way to reach a set was to search a card first and click up from it, so if you didn't already know a card in the set, you couldn't get there at all. It's linked from the front page.",
      "Paste a link to a set — “most valuable cards in Prismatic Evolutions” — into a chat or a group and it now unfurls as a proper card: the set's five most expensive cards with what they sell for, and the date. Card links have done that for a while; the set pages, which are the ones people tend to share, were still turning up as a bare address.",
      "The grade you type now survives the search itself. Putting “PSA 10” in front of a card's name confused the search — it could read “PSA” as the card's name and “10” as its number — and picking a card from the suggestions or the “which one?” screen quietly dropped the grade, answering with the raw card's price. Now the grade travels with you whichever way you reach the card, including from the Recent list — and the Save-image card says which grade its figure is for, so a screenshot of a slab's price can't be mistaken for the raw card's.",
      "There's a Recent button on the search screen now, listing the last few cards you've looked at so you can get back to one without typing it again. It's kept in your own browser and never sent to us — there's a Clear on it, and clearing your browser data removes it too.",
      "The opening animation no longer replays every time you come back from a card. It was meant to run once when you open the site; if you'd added Last Comp to your home screen it was running on every trip back to the search screen, which is the opposite of what a splash screen is for. Going back is also instant now, rather than reloading the whole page.",
      "If you added Last Comp to your home screen before it moved to lastcomp.co.uk, the icon kept opening the old address — where the person-check refused everyone, so any card we hadn't already priced failed with no explanation. The site now moves you to the right address the moment it opens, so an old icon fixes itself the next time you use it."
    ]
  },
  {
    date: "2026-08-27",
    changes: [
      "Before we price a card we haven't seen before, there's a quick check that you're a person. It could fail in ways that left you stuck: when it wanted a tap it put the box in the bottom corner of the screen, where on a phone nobody saw it, on a page that still looked like it was loading — and thirty seconds later the search gave up. It now asks in the middle of the screen with a line saying what it wants.",
      "It also used to be tied to the exact connection you were on, so a phone moving between networks mid-search — which phones do by themselves — could be asked twice and then refused. That's fixed.",
      "And when a search does fail, there's now a Try again on the page. Before, the only way to have another go was to start over from the home page, which landed you back on the same wall."
    ]
  },
  {
    date: "2026-08-26",
    changes: [
      "A lot of cards were showing no picture, and they weren't a random selection — they were the expensive ones. Trainer Gallery, Galarian Gallery and Shiny Vault cards, Shining Legends, Dragon Majesty, and the older e-Card sets had no art at all, because the index we get pictures from doesn't hold any for them. We now fall back to a second index for anything the first one is missing, which covers around 1,700 cards. The Gold Star cards from the Holon sets are back too — those were being refused because the two indexes spell the name differently.",
      "Where a picture still isn't there, it's genuinely not available anywhere we can get it: World Championship decks, Play! Prize Pack reprints and a handful of one-off promos. We'd rather show no picture than one of a different card."
    ]
  },
  {
    date: "2026-08-25",
    changes: [
      "There's a Save image button on every answer now. It gives you a tidy PNG of the price, how many sales it's based on, the last one, and the date — for pasting into a thread when someone asks what their card is worth. On a computer you can copy it straight to the clipboard and paste it into a reply; on a phone it offers to share it wherever you're sending it.",
      "The site's name is now on the answer screen, so a screenshot of a price says where the price came from.",
      "Links to a card now unfurl as the price itself when you paste them into a chat or a group, instead of a bare address.",
      "Looking up a card we haven't priced before takes a few seconds, and the page now says what it's doing while it works rather than showing a bare spinner. It isn't a percentage, because we'd have to make the percentage up.",
      "Every card in a set now has its own page, sorted by what it's worth — and each card links to others from the same set, so there's somewhere to go next.",
      "The whole site is quicker. It was running from a server in Washington while its data sat in the UK; moving it to London cut the wait on a price from about eight tenths of a second to a third.",
      "Fixed a splash screen that could appear after the page had already loaded, which rather defeated the point of it."
    ]
  },
  {
    date: "2026-08-24",
    changes: [
      "“Buy it today for” was sometimes showing a listing that wasn't the card. On an Umbreon VMAX selling for around £837, we were pointing at one listed at £44.75 — which was not that card. A listing now has to carry the right collector number and sit within a third of what the card actually sells for. Where we hide one, the page says how many and why: fakes and wrong printings collect at the cheap end, and an asking price is not evidence of anything.",
      "Prices appear straight away on the cards we keep updated, instead of loading in after the page.",
      "Added a privacy page and a plain affiliate disclosure. Some links to eBay earn us a commission; it never changes the prices shown, or which listing comes first."
    ]
  },
  {
    date: "2026-08-23",
    changes: [
      "The answer screen now shows the last sale, graded prices if yours were slabbed, and how the price has moved — all of it worked out before, and thrown away.",
      "You can switch between the last 30 and 90 days of sales. Ninety finds more; thirty is more current on a card that's moving.",
      "The price no longer waits for live listings before it appears. Sold data is the answer; what's listed right now fills in behind it."
    ]
  }
];

export default CHANGELOG;
