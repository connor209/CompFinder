import Link from "next/link";
import { Note, PageHead } from "../Brand";
import Game from "./Game";
import { todaysGame } from "./cached";
import { siteUrl } from "@/lib/indexing";
import { longDate } from "@/lib/market/format";

/** On demand: it is a different page after midnight, and the build must not need a database. */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TITLE = "Higher or Lower: which Pokémon card sells for more?";
const ABOUT = "Five pairs of Pokémon cards a day, the same five for everyone. Pick the one that sells for more on eBay UK, then see the real prices.";

/** A canonical or a noindex, never both: with no game on it this isn't a page for the index. */
export async function generateMetadata() {
  return { title: TITLE, description: ABOUT, openGraph: { title: TITLE, description: ABOUT, url: "/play", siteName: "Last Comp", type: "website" }, twitter: { card: "summary", title: TITLE, description: ABOUT },
    ...((await todaysGame()) ? { alternates: { canonical: "/play" } } : { robots: { index: false, follow: true } }) };
}

export default async function PlayPage() {
  const game = await todaysGame(), days = game?.rounds.flat().map((c) => c.at).sort();
  return (
    <main>
      <PageHead title="Higher or Lower">Two cards, one question: which sells for more on eBay UK? Five pairs a day, the same for everyone.</PageHead>
      <div className="sheet"><div className="screen">
        {!game ? (
          <Note>Today&rsquo;s game isn&rsquo;t ready. We only use prices we&rsquo;d stand behind, and we don&rsquo;t have five fair pairs to show you right now. Try again later, or <Link className="link" href="/sets">see what each set is worth</Link>.</Note>
        ) : (
          <>
            <Game key={game.day} game={game} link={`${siteUrl()}/play`} />
            <p className="micro basis">
              Prices are what each card usually sells for on eBay UK, postage included, from UK sellers over 90 days. We looked them
              up {days[0] === days.at(-1) ? `on ${longDate(days[0])}` : `between ${longDate(days[0])} and ${longDate(days.at(-1))}`} and they stay put for the day, so a card&rsquo;s own page may have moved on.
              Your score stays on this device.
            </p>
          </>
        )}
      </div></div>
    </main>
  );
}
