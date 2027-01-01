/** Every number and list the daily posts run on. Change them here. */
export const CONFIG = {
  /** When each post goes out, London time. A price is checked for freshness at this time, not when it was drawn. */
  at: { comp: "08:00", top: "11:00", movers: "13:30", video: "16:00", guess: "18:00", quiz: "19:00", explainer: "20:30" },
  closes: "22:00",    // approved later than this, it doesn't go out
  minSales: 4,        // UK sales a card needs in 30 days, and in each week for Movers
  maxSpread: 1.8,     // the sale four fifths of the way up over the one a fifth of the way up
  maxSwing: 0.6,      // moved more than this in a week without twice minSales behind it: held
  staleHours: 36,     // a price older than this when the post goes out: held

  // Top 5
  cardsPerSet: 30,    // the most expensive this many of a set are looked up and ranked
  setsPerNight: 2,    // tonight's set, and one standing by in case it is held
  noRepeatDays: 14,
  years: 3,           // a set this recent is in the rotation by itself
  minSetCards: 10,    // cards worth £1 or more, or it isn't a set anybody collects
  skipSets: /promo|energ|trainer kit|jumbo|miscellaneous|prize pack|deck|mcdonald|my first battle|30th celebration/i, // 30th Celebration: its three RGB Mews always take the top places
  vintageOn: 0,       // Sunday
  vintage: ["base-set", "jungle", "fossil", "team-rocket", "gym-heroes", "gym-challenge", "neo-genesis", "neo-discovery", "neo-revelation", "neo-destiny"],

  // Movers: once a week, or it is the same two weeks over again every day
  moversOn: 1,        // Monday, so it compares whole weeks, Monday to Sunday
  minMove: 0.05, minMoverPence: 500, movers: 3,

  // Comp of the Day and Higher or Lower
  oddOnes: 2,         // these two show single sales, so none may be over this many times the median, or under it by as much
  compMinPence: 2000, compMinSales: 8, lastWithinDays: 3, cardRestDays: 30, setRestDays: 3,
  quizMinPence: 1000, quizGap: [0.05, 0.4], // closer than this is a coin toss, further gives it away

  // Guess the price
  guessMinPence: 2000, guessMinSales: 8,
  guessRange: 1.45, // every sale is within this many times the median, or a wrong answer could be what somebody paid
  guessSteps: [1.5, 1.6, 1.7, 1.8] // how far apart the three prices are
};
