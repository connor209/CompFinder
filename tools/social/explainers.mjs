/**
 * The weekly explainers: seven posts with no price in them, so they never go
 * stale. One a day goes to Telegram to be approved, in this order, until each
 * has been posted or turned down. Add more to the end; never reuse an id.
 *
 *   node tools/social/explainers.mjs --out dir
 */
import { POST, explainer } from "./templates.mjs";
import { tagLine } from "./words.mjs";

/** `title` has its one boxed word or two in [square brackets]. */
export const EXPLAINERS = [
  { id: "left-out", label: "How we count", theme: "light", title: "Why we [leave sales out]",
    lines: [["Slabs", "A graded card is a different thing at a different price."], ["Bundles", "Three cards for one price tells you nothing about yours."], ["Fakes and customs", "They sell too. They just aren't the card."], ["The wrong version", "A reverse holo isn't the plain one. Neither is the Japanese one."]],
    end: "We show you every sale we left out, and why.",
    caption: "Search a Pokémon card on eBay UK and you get slabs, bundles, proxies and the wrong version, all mixed in with the right one. We take those out before we work out a price, then show you what we took out. Check any card free at lastcomp.co.uk" },
  { id: "raw-or-graded", label: "Raw or graded", theme: "dark", title: "Raw isn't [graded]",
    lines: [["Don't price a raw card off a slab", "Someone has checked that one. Nobody has checked yours."], ["Look at the grade below", "If a 9 doesn't cover the cost, you're betting on a 10."], ["Count everything you pay", "Grading, postage both ways, insurance and selling fees."]],
    end: "Nobody can tell you what grade it will get. Us included.",
    caption: "Seen your Pokémon card in a PSA 10 case for silly money? That isn't what yours is worth. We keep raw and graded sales apart, and show what you'd have left after grading and fees. Free at lastcomp.co.uk/grading" },
  { id: "condition", label: "Condition", theme: "light", title: "Is it really [Near Mint?]",
    lines: [["Corners", "Any white showing? Check all four, front and back."], ["Edges", "Look at the back. Dark borders show every nick."], ["Surface", "Tilt it under a bright light. Scratches hide in the holo."], ["Creases", "Any crease at all and it isn't Near Mint. Even a tiny one."]],
    end: "Take it out of the sleeve first. Clean hands.",
    caption: "\"Pack fresh\" isn't a condition for a Pokémon card. Two minutes under a good light tells you more. Most raw prices cover every condition, so a clean copy can sell for more and a worn one for less. Which one catches you out most?" },
  { id: "price-a-find", label: "Start here", theme: "dark", title: "Found some [old cards?]",
    lines: [["1. Find the number", "It's in a bottom corner on most cards, like 4/102."], ["2. Check the version", "Look for a 1st Edition stamp, a reverse holo or a promo mark."], ["3. Search the name and number", "The name alone can match dozens of cards."], ["4. Be honest about condition", "Attic cards are rarely mint. Sorry."]],
    end: "Do this before you sell the box as a job lot.",
    caption: "Found old Pokémon cards in the loft, at a car boot or in your mum's cupboard? Before you sell the lot to the first person who offers, spend a minute on each card. Name and number into lastcomp.co.uk and you'll see what it really sells for. Free, no account." },
  { id: "asking-or-sold", label: "Asking or sold", theme: "light", title: "Asking isn't [selling]",
    lines: [["Anyone can ask anything", "A card listed at a silly price is just a listing."], ["Sold is what counts", "Somebody paid it. That's the difference."], ["Check it yourself", "On eBay, filter by Sold items. The list changes fast."]],
    end: "\"They go for that on eBay.\" Did it sell, though?",
    caption: "\"There's one of those Pokémon cards on eBay for five times that.\" Is there? Did it sell? Asking prices are hopes. Sold prices are facts. We only price off what sold: lastcomp.co.uk" },
  { id: "one-sale", label: "Reading a price", theme: "dark", title: "One sale isn't [a price]",
    lines: [["Someone always overpays", "Two bidders, one Sunday night, daft result."], ["Someone always gets a bargain", "Bad photo, wrong title, nobody watching."], ["So look at the middle", "Line the sales up in order. The one in the middle is a fair guide."], ["Few sales? Be careful", "Three sales is a hint. Thirty is a price."]],
    end: "Every card page shows each sale we counted.",
    caption: "What is a Pokémon card really worth? The highest sale is the one people quote. The middle one is closer to what you'll get. We show you all of them so you can judge for yourself: lastcomp.co.uk" },
  { id: "whats-it-worth", label: "Your turn", theme: "light", title: "What's it [worth?]",
    lines: [["Tell us the card", "Name and number. The number's in a bottom corner."], ["Say which version", "Holo, reverse holo, 1st Edition, Japanese."], ["Raw or graded", "If it's graded, tell us who by and what grade."]],
    end: "We'll reply with what it has been selling for.",
    caption: "Got a Pokémon card you've always wondered about? Drop the name and number below and we'll reply with what it has been selling for on eBay UK. Can't wait? Look it up free at lastcomp.co.uk" }
].map((e) => ({ ...e, caption: `${e.caption}\n\n${tagLine()}` }));
export const explainerSet = (only) => EXPLAINERS.map((e, i) => [`7-explainer-${i + 1}-${e.id}`, explainer(e), POST]).filter((_, i) => !only || EXPLAINERS[i].id === only);

/**
 * Today's, or null when every one has had its turn. `history` is the saved days
 * and `rows` what became of each day's explainer. One nobody answered, or that
 * couldn't be drawn or sent, comes round again; one that got out anywhere doesn't.
 */
export function nextExplainer({ day, history, rows }) {
  const done = new Set(rows.filter((r) => r.day < day && (["posted", "posting", "rejected"].includes(r.status) || Object.keys(r.results || {}).length)).map((r) => r.day));
  const used = new Set(history.filter((h) => done.has(h.day)).map((h) => h.payload?.explainer));
  return EXPLAINERS.find((e) => !used.has(e.id)) || null;
}

if (process.argv[1]?.endsWith("explainers.mjs")) {
  const { render } = await import("./render.mjs"), i = process.argv.indexOf("--out");
  const { made, held } = await render(explainerSet(), i > 0 ? process.argv[i + 1] : new URL("./out", import.meta.url).pathname);
  console.log(`${made.length} drawn, ${held.length} held`); held.forEach((h) => { console.log(`  HELD ${h.name}: ${h.why.join("; ")}`); process.exitCode = 1; });
}
