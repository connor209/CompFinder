import { gbp } from "@/lib/money";
import { cardPath, longDate } from "@/lib/market/format";
import { PRINTINGS } from "@/lib/printings";

/** Every card in the set and what each version of it sells for. Server only, off prices we already keep. */
export default function EveryCard({ name, every }) {
  const cols = PRINTINGS.filter(([k]) => every.cards.some((c) => c.versions.some((v) => v.printing === k)));
  return (
    <section className="setlist every" id="every-card">
      <h2>Every {name} card</h2>
      <p className="body soft">
        {every.priced} of {every.cards.length} cards have a price here, in at least one version. Each is what it sold for on eBay UK, postage included, from three sales or more,
        looked up by {longDate(every.to)}.
        {every.guides && <> A range in grey is a guide and not that card&rsquo;s own price: it&rsquo;s what &ldquo;pick your card&rdquo; listings usually charge for that kind of card in this set.</>}
        {" "}A dash means too few have sold to say.
      </p>
      <div className="ev" style={{ "--n": cols.length }}>
        <div className="ev-r ev-h" aria-hidden="true"><span>Card</span>{cols.map(([k, l]) => <span key={k}>{l}</span>)}</div>
        {every.cards.map((c) => (
          <div className="ev-r" key={c.id}>
            {/* Most of these have no page for Google, so it isn't sent to them. */}
            <a href={cardPath(c.q)} rel={c.page ? undefined : "nofollow"}><i>{c.number}</i> {c.name}</a>
            {cols.map(([k, l]) => {
              const v = c.versions.find((x) => x.printing === k);
              return v ? (
                <span key={k} title={v.pence ? `${v.used} sales` : undefined}>
                  <em>{l}</em>{v.pence ? <b>{gbp(v.pence)}</b> : v.low ? <s>{gbp(v.low)} to {gbp(v.high)}</s> : <s>–</s>}
                </span>
              ) : <span className="ev-0" key={k} />;
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
