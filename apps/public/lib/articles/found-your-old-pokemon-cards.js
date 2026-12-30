const card = (q, words) => `[${words}](/card/${encodeURIComponent(q)})`;

export default {
  slug: "found-your-old-pokemon-cards",
  title: "Found your old Pokémon cards? Check these five things first",
  standfirst: "One Flareon can be worth £7 or £45. How to tell which one you’ve got.",
  date: "2027-01-05",
  // The day the prices were read.
  pricesFrom: "2026-12-30",
  // Who wrote it, and who read it before it went up. Both are needed for it to go live.
  by: null,
  approved: null,
  sets: ["Base Set", "Jungle", "Team Rocket", "Neo Revelation"],
  body: [
    "There’s a Flareon in the Jungle set, from 1999. Worn, it sells for about £7. In near mint condition it’s about £13. With a small black stamp under the picture it’s £45. And there’s a shiny one that usually goes for £38.",
    "Same Pokémon, same set, same picture. If you’ve just pulled a box of cards out of the loft, that’s why typing “Flareon” into eBay won’t tell you much.",
    "These five checks will. They take about a minute a card, and all you need is decent light.",

    { h: "1. Is the picture shiny?" },
    "Tilt the card under a lamp. If the background of the picture sparkles, it’s a holo. If the whole card is flat, it isn’t.",
    "In sets like Jungle and Team Rocket, some Pokémon were printed both ways. The two look alike in a photo, but they have different numbers in the bottom right corner.",
    { table: {
      head: ["Card", "Shiny", "Not shiny"],
      rows: [
        ["Dark Charizard, Team Rocket", `${card("Dark Charizard 4 Team Rocket", "£134.34")} (4/82)`, `${card("Dark Charizard 21 Team Rocket", "£35.80")} (21/82)`],
        ["Dark Blastoise, Team Rocket", `${card("Dark Blastoise 3 Team Rocket", "£78.60")} (3/82)`, `${card("Dark Blastoise 20 Team Rocket", "£17.53")} (20/82)`],
        ["Snorlax, Jungle", `${card("Snorlax 11 Jungle", "£40.72")} (11/64)`, `${card("Snorlax 27 Jungle", "£10.56")} (27/64)`],
        ["Flareon, Jungle", `${card("Flareon 3 Jungle", "£38.25")} (3/64)`, `${card("Flareon 19 Jungle", "£8.08")} (19/64)`]
      ]
    } },
    "So search by name and number, never just the name.",

    { h: "2. Is there a 1st Edition stamp?" },
    "Look just below the picture, on the left. A 1st Edition card has a small black circle with a 1 in it and the word “Edition” curved over the top.",
    { looks: [{ image: "https://assets.tcgdex.net/en/base/base2/3/high.webp", at: [3, 56], scale: 3.2, says: "The 1st Edition stamp, on a Flareon from Jungle" }] },
    { table: {
      head: ["Card, not shiny", "No stamp", "With the stamp"],
      rows: [
        ["Dark Charizard 21/82", "£35.80", "£127 (5 sales)"],
        ["Dark Blastoise 20/82", "£17.53", "£47.52 (4 sales)"],
        ["Flareon 19/64", "£8.08", "£45 (5 sales)"],
        ["Vaporeon 28/64", card("Vaporeon 28 Jungle", "£7.89"), "£44.36 (4 sales)"]
      ]
    } },
    "Four or five sales isn’t many, so treat the right-hand column as a rough guide. The gap is real, though: on these four, the stamped card sold for roughly three to six times as much.",
    "One to watch: Machamp from the very first set. It came in the starter box and every copy has the stamp, so on that card it doesn’t mean you’ve found a rare one.",

    { h: "3. Is it actually old?" },
    "Pokémon has reprinted its most famous cards for two birthdays: the 25th in 2021 and the 30th in 2026. The reprints use the old picture and even the old number. Someone who got one as a present in 2021 could easily think it was from 2001.",
    "There are two giveaways:",
    { list: [
      "**A Pikachu head at the bottom right of the picture**, with “25” or “30” on it.",
      "**The tiny print along the bottom edge.** An English card from 1999 to 2002 should mention Wizards, the company that made them. The reprints we checked don’t."
    ] },
    { looks: [
      { image: "https://tcgplayer-cdn.tcgplayer.com/product/250327_in_1000x1000.jpg", at: [98, 46], scale: 2.4, says: "The 25th birthday reprint of Shining Magikarp" },
      { image: "https://tcgplayer-cdn.tcgplayer.com/product/714372_in_1000x1000.jpg", at: [98, 46], scale: 2.4, says: "The 30th birthday reprint of Charizard" }
    ] },
    { table: {
      head: ["Card", "Original", "Birthday reprint"],
      rows: [
        ["Shining Magikarp 66/64", card("Shining Magikarp 66 Neo Revelation", "£347.47"), "£31.90 (25th, 8 sales)"],
        ["Charizard 4/102", card("Charizard 4 Base Set", "£218.98"), "£96.26 (30th, 6 sales)"]
      ]
    } },
    "This catches sellers out too. We’ve seen the 30th birthday Charizard listed as “Base Set Holo Rare 1999”.",

    { h: "4. How worn is it?" },
    "Be honest here. Cards that were played with at school are rarely near mint, however well you remember looking after them.",
    "Hold it at an angle and look for three things: white showing along the edges of the back, scratches across the shiny part, and any crease at all. A crease matters most.",
    { table: {
      head: ["Card", "Sold as near mint", "Sold as played"],
      rows: [
        ["Dark Blastoise 3/82, shiny", "£114.55 (4 sales)", "£48.54 (9 sales)"],
        ["Vaporeon 28/64", "£14.48 (9 sales)", "£7.24 (18 sales)"],
        ["Flareon 19/64", "£13.49 (5 sales)", "£7.25 (17 sales)"]
      ]
    } },
    "On these three, wear took off about half. Those are the sellers’ own descriptions, so some of the “near mint” cards probably weren’t.",
    "Don’t try to clean a card or press it flat. You’re more likely to mark it than improve it.",

    { h: "5. What did one really sell for?" },
    "Anyone can ask £500 for a card. What counts is what somebody paid.",
    "On eBay, search for the name and number, then switch on “Sold items” in the filters. Ignore anything in a plastic case with a grade on it, because those sell for far more than a loose card. Ignore the highest and the lowest, and look at what’s left.",
    "Or type the name and number into the box at the top of this page. That’s what we built it to do: it shows one price, every sale behind it, and the ones we left out and why.",

    { h: "Before you get too excited" },
    "Most old cards aren’t worth much. In Team Rocket, about half the cards average under £5 on Cardmarket, a European card marketplace. A box of cards usually has a handful worth selling one by one and a lot that are best sold together.",
    "But it only takes one. Check the shiny ones first, then anything with a stamp."
  ],
  notes: [
    "Except where we mention Cardmarket, every figure is from cards sold on eBay by UK sellers between late September and 30 December 2026, with postage included and graded cards left out. Linked prices were the ones on our card pages that day, and those carry on changing. The rest are the middle price of the sales we found."
  ],
  corrections: []
};
