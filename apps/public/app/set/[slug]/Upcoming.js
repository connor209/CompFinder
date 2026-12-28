import { Crumb } from "../../ui";
import { PageHead } from "../../Brand";
import { gbp } from "@/lib/money";
import { MIN_SALES } from "@/lib/set-board";
import { fullDate, rowDate } from "@/lib/upcoming";

/** A set's page until it has a ranking: before it's out, and the days after when too little has sold. No eBay links, and no price for any card. */
export function Upcoming({ set: s }) {
  const list = `${s.features.slice(0, -1).join(", ")} and ${s.features.at(-1)}`;
  return (
    <main>
      <Crumb back="/sets" label="All sets" scope={s.out ? "Out now" : "Not out yet"} />
      <PageHead title={s.out ? `${s.name} card prices` : `${s.name} is out on ${fullDate(s.released)}`}>
        {s.out
          ? <>{s.name} came out on {fullDate(s.released)}. We don&rsquo;t have enough eBay UK sales to rank its cards yet. The prices go here as soon as we do.</>
          : <>The next set in Pokémon&rsquo;s {s.series} series. This is what has been confirmed. Card prices start here once the cards really sell.</>}
      </PageHead>
      <div className="sheet narrow"><div className="screen">
        <section>
          <h2>Dates</h2>
          <Rows rows={[
            [s.played ? "Prereleases began" : "Prereleases begin", rowDate(s.prerelease)],
            ["In Pokémon TCG Live", rowDate(s.online)],
            ["In UK shops", rowDate(s.released)]
          ]} />
          <p className="body" style={{ marginTop: 12 }}>Prereleases are at participating Play! Pokémon shops, which can sell the Build &amp; Battle Box from that day.</p>
        </section>

        <section className="setlist">
          <h2>What&rsquo;s in it</h2>
          <p className="body" style={{ marginTop: 6 }}>{s.news} It has {list}.</p>
          <Rows rows={[["Cards in the set", s.size], ...s.counts]} />
        </section>

        <section className="setlist">
          <h2>What it should cost</h2>
          <p className="body" style={{ marginTop: 6 }}>The UK distributor&rsquo;s recommended prices. Shops can charge more or less.</p>
          <Rows rows={s.rrp.map(([what, pence]) => [what, gbp(pence)])} />
        </section>

        <section className="setlist">
          <h2>What the cards are worth</h2>
          <p className="body" style={{ marginTop: 6 }}>
            {s.out ? "It’s too soon to say." : "Nobody knows yet."} We only show what people have paid on eBay UK, and we want at least {MIN_SALES} sales of a card before we rank it.
            {" "}{s.out ? "Until then we leave the space empty." : "We don’t show asking prices or guesses for a set that isn’t out."} The {s.name} cards that sell for most will be listed on this page.
          </p>
        </section>

        <section className="setlist">
          <h2>The Japanese set</h2>
          <p className="body" style={{ marginTop: 6 }}>
            {s.japan.shared} came out in Japan first, on {fullDate(s.japan.released)}, in a set called {s.japan.name}. In English it is often called {s.japan.also}. Japanese cards sell at their own prices, so they don&rsquo;t tell you what the English ones will fetch. We have <a className="link" href="/japanese">Japanese card prices</a> too.
          </p>
        </section>

        <section className="setlist">
          <h2>Where this comes from</h2>
          <p className="body" style={{ marginTop: 6 }}>Read on {fullDate(s.read)}. If we couldn&rsquo;t confirm something, it isn&rsquo;t here.</p>
          <div className="pills">{s.sources.map(([what, url]) => <a className="pill" key={url} href={url} rel="noopener noreferrer" target="_blank"><b>{what}</b></a>)}</div>
        </section>

        <p className="body" style={{ marginTop: 34 }}><a className="link" href="/sets">Prices for sets already out</a>, or <a className="link" href="/">price a single card</a></p>
      </div></div>
    </main>
  );
}

function Rows({ rows }) {
  return <div style={{ marginTop: 8 }}>{rows.map(([what, value]) => <div className="ln" key={what}><span>{what}</span><b style={{ textAlign: "right", flex: "0 1 auto" }}>{value}</b></div>)}</div>;
}
