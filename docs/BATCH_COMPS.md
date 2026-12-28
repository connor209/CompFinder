# /api/batch-comps — pricing a batch in one call

For Claude driving Comp Finder (the **app**) from a signed-in Chrome tab. The
session cookie authenticates; nothing to paste, no key exposed.

## Call it

From the console of any Comp Finder tab (same origin):

```js
const res = await fetch("/api/batch-comps", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    cards: [
      { sku: "JZ10", name: "Riolu (Cosmos Holo)", number: "BW33", set: "Black and White Promos",
        variant: "Holofoil", condition: "NM", current_price: 2.49 }
    ]
    // or: csv: "<raw CardUploader CSV text>"
  })
}).then((r) => r.json());
```

`GET /api/batch-comps` returns this contract as JSON, including the variant keys.

- **Up to 100 cards per request; send ~50, one request at a time.** Requests
  are paced to SoldComps' 60/minute inside one call; parallel calls share that
  limit and will hit 429s.
- **Speed:** a cold 50-card batch is roughly a minute (one search a card, a
  second without the set when the first finds under four). Anything searched
  in the last 24 hours comes from the cache — a same-day re-run is seconds.
  `summary.soldcomps_requests` and `summary.cache_hits` say which happened.

## Body

| field | |
|---|---|
| `cards` | `[{ sku, name, number, set, variant, condition, language, current_price }]` |
| `csv` | a raw CardUploader export instead of `cards` (finish/speciality columns read for the variant) |
| `variant_keys` (per card) | force the printing: `["cosmos"]`, `[]` for the base card. Otherwise read off name, variant, set and title |
| `mode` | `"price"` (default) or `"check"` — only cards whose suggestion differs from `current_price` by more than `check.abs_pounds` (1) or `check.pct` (30). Unpriced cards are always returned |
| `rules` | override any house rule: `postageCapPence`, `percentile`, `minCompsForPercentile`, `floorPence`, `ladderStepPence`, `conditionMultipliers`, `mpMinLpPence` |
| `fresh` | `true` skips the cache read (costs a request per card) |
| `depth` | `1` for one search a card; `2` (default) adds the no-set retry |
| `format` | `"csv"` returns `sku,suggested_price` as text |

## Each result

`sku`, `query` (and `queries_sent`), `matched` (name, number, set, promo,
variant), `n_comps` (UK, 90 days), `worldwide_comps`, `last_sold`,
`fetched_at` / `from_cache`, `sales[]` (price, postage, total, date, title,
item_id, url), `excluded[]` (same fields + `reason`, `reason_text`), `p40`,
`pricing` (method, basis, lp_price, condition, multiplier), `suggested_price`,
`engine_price`, `confidence`, `flags` and `notes`.

Flags: `few_comps` (<4), `variant_uncertain` (variant text not recognised, or a
base card whose search was mostly a variant), `wide_spread`, `no_uk_comps`
(see `worldwide_comps`), `price_held` (a stamped or graded card with too few
of its own sales — no price, never a fall back to the ordinary copies).

Two reasons to know in `excluded[]` for a Pokémon card. `otherSet` is our number
printed over another set's total: 4/130 when the card is number 4 of Base Set,
which is out of 102. It is only used when the card came with a bare number
("4"); with "4/102" the same sale is `wrongNumber`. `graded` also covers slabs
whose grade isn't straight after the company ("ACE Gem Mint 10"), with
`detail: "names a grading company"`.

`csv` on the response is `sku,suggested_price` for every card. **An unpriced
card is `0.00`, not blank** — eBay refuses it, which is the point; type a price
before uploading. `summary.unpriced_skus` names them.

## Auditing

Every number can be redone by hand from the row: `sales[].total` is price +
postage capped, `p40` is the 40th percentile of those totals (the lowest under
four), `pricing.lp_price` is that rounded up onto .49/.99, and the condition
multiplier is applied to `lp_price` and rounded up again. Read `excluded[]`
before trusting a thin row — the reason is on every sale.

Postage is capped at £4.00 (CardCropper's standard, since 2026-11-24). A sale
marked `put_back` is one the engine left out only for its postage — it counts,
with its postage capped. The floor is the card's `game`'s (`floor_price`):
Pokémon £2.49, Yu-Gi-Oh £1.99, Magic £0.99.

`decision` says what to do with the price: `apply`; `terapeak` — a person
checks first (always for a rise on fewer than four sales, and for a big rise or
drop, a p90/p10 spread over 3, or no sales of this printing); `keep` — nothing
found and the card already has a price; `hold` — the lookup failed.
`decision_reason` says which.

`depth: 3` runs the full search ladder for each card — exact, no set, no
printing words, unpadded number, numerator only, set code, no language word —
merges every rung, each sale once, and returns `search[]`: each rung's query,
how many it fetched and how many it added. Up to seven searches a card, so send
a few cards a request (Add copies sends six). A non-English card only counts
sales whose title shows its language (reason `notThisLanguage`). Send `current_price` for the rise and drop tests
to mean anything. `any_language: true` counts sales in every language.

## The title form: the evidence, no price

For when the caller applies the house rules itself. Send cards as an `id` and a
listing title, and no `name` — that is what selects this form:

```js
const res = await fetch("/api/batch-comps", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    cards: [{ id: "JO28", title: "Kingdra (Cosmos Holo) 032/182 Pokemon" }]
  })
}).then((r) => r.json());
```

- **Up to 50 cards; ~35 is the intended size.** `fresh: true` skips the cache.
- **One SoldComps search per distinct title.** Titles differing only in case
  and spacing share one; two titles that build the same query share one too.
  No no-set retry. A 429 is retried (it returned nothing).
- **Never active listings.** A sold lookup that fails is `status: "timeout"`
  for that card, `sold: []`, with `error`, and the batch carries on. A refused
  key or spent quota is `"error"` and ends the batch (`ok: false`).
- The title is parsed into name / number / set / language (`parsed` on the
  row — check it when a query looks wrong) and then planned and judged by the
  same pipeline as the fields form.

Each result: `id`, `title`, `query`, `parsed`, `status` (`ok` | `no_sales` |
`timeout` | `error`), `n_sold`, `n_kept`, `from_cache`, `page_full`, and
`sold[]` — **every** sold listing fetched, in SoldComps' order:
`{ price, postage, date, title, itemId, url, location, excluded_reason,
excluded_detail }`. `postage` is SoldComps' figure as sold; `location` null is
a UK-domestic sale.

`excluded_reason` is null when kept, otherwise one of `graded`, `bundle`,
`name_mismatch` (includes a different collector number or set),
`variant_mismatch`, `non_uk`, `foreign`, `catalog_mismatch` — plus four the
engine has with no honest home in that list: `not_a_card` (proxy, replica),
`price_outlier`, `high_postage`, `duplicate`. `excluded_detail` is the
engine's own reason, unmapped. **`condition_mismatch` is never emitted**: no
rule excludes a sale on condition (the house rules price conditions with a
multiplier instead).

## For CardCropper: reprice, rule keys, rules and votes

CardCropper's **Price batches** page prices CardUploader jobs through the
fields form above at depth 3, and needs four more things from the app. All of
them reuse the lab's own definitions (`lib/cardcropper-api.js`), so a price,
a rule or a vote from CardCropper means exactly what it means in Add copies.

- **`rule_key` and `rule` on every fields-form answer.** The key a rule for
  that card is saved under (`ruleKeyFor()`), and the rule the card was priced
  with, or null. CardCropper saves rules under this key and never derives one.
- **`{ reprice: [{ id, sales: [{ price, postage }], condition, game }] }`** —
  the house price over sales somebody picked, exactly Add copies' "Use this
  price" (`evidencePrice()`). No SoldComps call, no key needed. Answers
  `{ id, n, method, basis_pence, suggested_pence, suggested_price, floor_pence }`.
- **`GET /api/price-rules`** lists the account's rules and the rule kinds;
  **`POST`** `{ key, label, rule: { kinds, words, note }, row? }` saves one
  (an empty rule removes it). With `row` the rule is also a 👎 "wrong card",
  as in Add copies.
- **`POST /api/price-feedback`** `{ verdict, reason?, comment?, key, row }` —
  👍 / 👎 under surface `cardcropper`. `GET` lists the reasons.

- **`GET /api/ebay/sale-picture?itemId=…`** — a SOLD listing's pictures,
  anybody's, ended within eBay's 90 days, through GetItem with the account's
  own eBay token. SoldComps sends no picture with a sale, and reading the
  listing's page from a desktop app meets eBay's bot check. Read-only, one
  item a call. Answers `{ ok, itemId, picture, pictures }`.

- **`/api/work-claims`** — who is working on which CardUploader job, for
  CardCropper on two computers under one account (migration 051). GET
  `?jobs=<key>,<key>` lists the claims; POST `{ job_key, job_name, stage:
  grading|pricing, state: working|done|released, who, computer, done, total }`
  claims, touches, finishes or releases one. Somebody else's live claim WARNS
  in CardCropper and never refuses; one untouched for two hours is stale.

`row` is CardCropper's batch row: `{ sku, title, number, set, rule_key, price,
comps: { price, confidence, decision, evidence: [{ title, price, postage,
total, counted, reason_code }] } }`. `scripts/check-cardcropper-api.mjs` pins
all four.
