import { NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase";
import { parseQuery, rankCards, looksWeak } from "@/lib/resolve";
import { selectCatalog } from "@/lib/catalog-select";
import { cardFromRow } from "@/lib/card-query";

// One warning per process if the fuzzy RPC isn't there, rather than one per
// failed search.
let warnedNoFuzzy = false;

/**
 * Free text -> ranked catalogue cards.
 *
 * This runs BEFORE the price search, not after, which is the point. Measured
 * on 30 cards, "Mew ex 232/091" priced at £794 with the set name in the query
 * and £546 without — SoldComps returns a different result set when the set is
 * missing, so no amount of filtering downstream recovers it. Resolving first
 * means the eBay search itself is specific.
 *
 * GET /api/resolve?q=charizard ex 223  ->  { ok, parsed, candidates, confident }
 */
export async function GET(request) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) return NextResponse.json({ ok: true, parsed: null, candidates: [], confident: false });
  if (q.length > 120) return NextResponse.json({ ok: false, error: "That search is too long." }, { status: 400 });

  let parsed = parseQuery(q);
  const supabase = createPublicClient();

  // Cast a wide net and rank in JS: the useful signals (exact-name match,
  // language, product type) aren't things this schema can order by, and the
  // candidate set for one card name is small enough that it doesn't matter.
  // Column list comes from the helper: it drops image_small and says so once
  // if migration 022 hasn't been run, rather than failing the whole query and
  // taking the resolver down with it.

  /**
   * POKÉMON ONLY, deliberately.
   *
   * The catalogue is multi-game and this page used to answer for all of it.
   * A 371-card audit measured what that was worth: Pokémon prices reliably
   * (188/201 commons, 69/77 trainers, 4 wide spans in 278 cards), and
   * Yu-Gi-Oh and Magic do not. The whole engine is anchored on the collector
   * number, because that is what separates one printing from another, and
   * sellers in those games mostly don't write it — 33 of 60 Yu-Gi-Oh cards
   * priced only via the name-only fallback, pooling every printing into one
   * figure, and 14 of 60 spanned more than 15x. Giant Growth came back as
   * £5.59 from comps running £0.99 to £19.84.
   *
   * A confident-looking number built on pooled printings is worse than no
   * answer, so until those games get set-anchored matching of their own the
   * page does not offer them. It also stops "Bea" returning three Cardfight!!
   * Vanguard cards, which is how this surfaced in the first place.
   */
  const GAME = "pokemon";

  /**
   * A card name can have far more than 120 rows across every language and
   * reprint, and the fetch takes an arbitrary 120 of them because there is no
   * ORDER BY — so which cards are even considered was down to physical row
   * order. Migration 020 rewrote the table to add a generated column, the
   * order changed, and Arven 235 Scarlet & Violet stopped being fetched at
   * all: five queries that had resolved it correctly started answering with a
   * WCD 2024 Arven instead.
   *
   * Two fixes. Ordering makes it deterministic, so a result cannot silently
   * change under a table rewrite again. And when a collector number was typed,
   * a second query goes straight after it — the number is by far the strongest
   * filter available, and it guarantees the card being asked for is in the
   * candidate set however many namesakes it has.
   */
  const fetchByTokens = async (tokens) => {
    const { data, error } = await selectCatalog((columns) => {
      let query = supabase.from("card_catalog").select(columns).eq("game", GAME).order("cardmarket_id").limit(120);
      for (const t of tokens) query = query.ilike("name", `%${t}%`);
      return query;
    });
    if (error) {
      console.error("resolve failed:", error.message);
      return null;
    }
    const rows = data || [];

    // Leading zeros are written both ways in the catalogue ("6" and "006"), so
    // ask for the forms the typed number could be stored as.
    if (!parsed.number || !tokens.length) return rows;
    const n = String(parsed.number);
    const forms = [...new Set([n, n.padStart(2, "0"), n.padStart(3, "0")])];
    const { data: numbered, error: numberError } = await selectCatalog((columns) =>
      supabase.from("card_catalog").select(columns).eq("game", GAME).order("cardmarket_id").limit(60)
        .ilike("name", `%${tokens[0]}%`).in("collector_number", forms));
    if (numberError || !numbered || !numbered.length) return rows;

    const seenIds = new Set(rows.map((r) => r.cardmarket_id));
    return [...rows, ...numbered.filter((r) => !seenIds.has(r.cardmarket_id))];
  };

  // Trim WORDS, derive tokens from them. Deriving the name back out of the
  // filtered tokens loses every one-character word — and "V" is not noise on a
  // Pokémon card. "Hisuian Zoroark V Lost Origin" came back as the name
  // "hisuian zoroark", which matched the non-V card EXACTLY (100) and the V
  // card only on tokens (12), so it confidently priced the wrong card.
  const words = parsed.name.split(/\s+/).filter(Boolean);

  // The filter runs against the raw `name` column, which still carries its
  // apostrophes. Someone typing "team rockets persian ex" produces the token
  // "rockets", and `name ilike '%rockets%'` does not match "Team Rocket's
  // Persian ex" — so the card is never fetched and never gets a chance to be
  // scored, however well the scorer would have handled it. 25 of the 455 cards
  // in the audit set are trainer-owned cards named this way: Team Rocket's,
  // Misty's, Brock's, Erika's, N's, Gladion's.
  //
  // Dropping a trailing "s" turns "rockets" into "rocket", which matches
  // "Rocket's" as a substring. It can only ever WIDEN the net — a shorter
  // needle matches a superset — and ranking still happens in JS, where norm()
  // deletes the apostrophe so the full name matches exactly. The length floor
  // keeps it from turning short tokens into noise.
  const forFilter = (w) => {
    const t = w.toLowerCase();
    return t.length >= 5 && t.endsWith("s") ? t.slice(0, -1) : t;
  };
  const tokensOf = (ws) => ws.map(forFilter).filter((t) => t.length >= 2).slice(0, 4);
  const tokens = tokensOf(words);
  if (!tokens.length) return NextResponse.json({ ok: true, parsed, candidates: [], confident: false });

  // EVERY token has to appear in the card's name, so one word that isn't part
  // of the name empties the result. parseQuery already strips a set that
  // follows the collector number, but "Umbreon ex Prismatic Evolutions" has no
  // number to split on and returned nothing at all.
  //
  // So when the full set of tokens finds nothing, drop the trailing ones one
  // at a time and try again — and treat what was dropped as a set hint, which
  // scoreCard rewards. "umbreon ex prismatic evolutions" finds nothing, then
  // nothing, then "umbreon ex" finds the card and "prismatic evolutions"
  // becomes the hint that picks the right one out of six. Costs an extra round
  // trip only on a query that was going to fail outright.
  // Retry while there is nothing to OFFER, not merely nothing fetched. Rows can
  // come back and then be scored away entirely — "Latios ex EX Dragon" matched
  // something on latio + ex + dragon, every candidate scored at or below zero,
  // and because the fetch was non-empty the fallback never ran and the query
  // returned nothing at all.
  const rankFor = (rows, p) => rankCards(rows || [], p);

  let usedWords = words;
  let data = await fetchByTokens(tokens);
  // Couldn't look isn't "no such card". Said as one, the page priced the typed words and showed no picture.
  if (data === null) return NextResponse.json({ ok: false, error: "Couldn't look that card up just now." }, { status: 503 });

  let parsedFor = parsed;
  let lastRows = null;
  let ranked = rankFor(data, parsedFor);
  while (!ranked.candidates.length && usedWords.length > 1) {
    usedWords = usedWords.slice(0, -1);
    const retry = await fetchByTokens(tokensOf(usedWords));
    if (retry === null) break;
    const dropped = words.slice(usedWords.length).join(" ");
    lastRows = retry;
    parsedFor = {
      ...parsed,
      name: usedWords.join(" "),
      // A dropped word only becomes a set hint if it could plausibly BE one.
      // "Umbeon ex" trims to "Umbeon" and offered "ex" as the hint, which then
      // matched every EX-era set — "EX Sandstorm", "EX Dragon" — for a bogus
      // +40 and put a 2003 Umbreon above the card actually being searched for.
      setHint: [parsed.setHint, dropped.length >= 3 ? dropped : ""].filter(Boolean).join(" ")
    };
    ranked = rankFor(retry, parsedFor);
  }

  // Trimming assumes the words it drops were a set name. Sometimes they are
  // part of the card's name: "Charizard LV.X" trims to "Charizard", which then
  // matches a plain Charizard EXACTLY and outranks the card actually asked
  // for — LV.X fell to third behind a Skyridge Charizard. So score the same
  // rows against everything that was typed as well, and prefer that reading
  // when it does at least as well. Using all of the query is better evidence
  // than discarding part of it, and it costs no extra round trip.
  if (usedWords.length < words.length && lastRows) {
    const full = rankFor(lastRows, parsed);
    const bestFull = full.candidates[0] ? full.candidates[0].score : -Infinity;
    const bestTrimmed = ranked.candidates[0] ? ranked.candidates[0].score : -Infinity;
    if (full.candidates.length && bestFull >= bestTrimmed) {
      ranked = full;
      parsedFor = parsed;
    }
  }
  // LAST RESORT: trigram similarity. Only reached when nothing matched by
  // substring at any token depth, which is exactly the case a substring filter
  // cannot serve — a typo ("Umbeon"), or a name whose stored form carries
  // punctuation the visitor didn't type ("N's Zoroark ex"). Measured typo
  // tolerance before this existed was 0% of 360 queries.
  //
  // Degrades silently if migration 020 has not been run: the page keeps its
  // previous behaviour rather than erroring.
  // Escalate when the exact path found nothing, and ALSO when what it found is
  // only an incidental substring — otherwise a query that matches two letters
  // of an unrelated set blocks the fallback that would have answered it.
  if (!ranked.candidates.length || looksWeak(ranked.candidates, parsed)) {
    // The ORIGINAL name, not the trimmed one. Trimming is a strategy for the
    // exact path — drop words until something matches — and it is precisely
    // wrong here: "Umbeon ex" had already been cut down to "Umbeon", so the
    // fuzzy search looked for the wrong card and ranked a 2003 Umbreon above
    // the Umbreon ex being searched for. Similarity wants everything typed.
    // A bigger pool than we need, because it is filtered to Pokémon in JS —
    // the RPC has no game parameter, and adding one would mean another
    // migration for a page that only wants the one game.
    let { data: fuzzyRows, error: fuzzyError } = await supabase
      .rpc("search_catalog_fuzzy", { q: parsed.name, lim: 200 });
    if (fuzzyError) {
      if (!warnedNoFuzzy) {
        warnedNoFuzzy = true;
        console.warn("fuzzy catalogue search unavailable (migration 020 not run?):", fuzzyError.message);
      }
    } else if (fuzzyRows && fuzzyRows.length) {
      fuzzyRows = fuzzyRows.filter((r) => (r.game || GAME) === GAME);
      // Scored against the original parse too, for the same reason.
      const fuzzyRanked = rankCards(fuzzyRows.map((r) => ({ ...r, _similarity: r.similarity })), parsed);
      // Only displace the exact result if it actually scores better. A weak
      // exact hit still beats a worse guess.
      const better = fuzzyRanked.candidates.length &&
        (!ranked.candidates.length || fuzzyRanked.candidates[0].score > ranked.candidates[0].score);
      if (better) { ranked = fuzzyRanked; parsedFor = parsed; }
    }
  }

  parsed = parsedFor;

  const { candidates, confident } = ranked;

  return NextResponse.json({
    ok: true,
    parsed,
    confident,
    fuzzy: !!ranked.fuzzy,
    // cardFromRow is shared with /api/suggest, the sitemap and the warmer. The
    // shape it returns is what the card screen is written against, and `name`
    // is CLEANED rather than raw — the query, and so the cache key, is built
    // from it, so a second copy of this mapping would cache-miss forever.
    // (`language` is for the picker: a Japanese print of the same card is a
    // different product at a different price and the set name doesn't say so.
    // `image` is null until the backfill has run and for sets tcgdex doesn't
    // index, so the picker reads fine without it.)
    candidates: candidates.map(({ row, score }) => ({ ...cardFromRow(row), score }))
  });
}
