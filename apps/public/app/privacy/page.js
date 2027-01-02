import { PageHead } from "../Brand";

/**
 * Privacy and affiliate disclosure.
 *
 * Its own page rather than a share of the business app's: that one describes
 * accounts, an eBay OAuth connection and per-user history, none of which exist
 * here. A policy listing things the visitor doesn't have reads as boilerplate
 * and buries the parts that are true. The two are separate Vercel projects
 * anyway, so the app's /privacy never served this domain — the footer link
 * simply 404'd.
 *
 * This blocks the EPN application rather than being tidy-up: they review the
 * live site, and a dead affiliate-disclosure link is what a reviewer clicks.
 *
 * Everything below is written off what the code does. If a claim stops
 * matching a route, the claim is the bug.
 */

export const metadata = {
  title: "Privacy & affiliate disclosure",
  description:
    "What Last Comp stores, what it doesn't, and how the eBay affiliate links work. No accounts, no cookies for analytics, no ad tracking.",
  alternates: { canonical: "/privacy" }
};

const UPDATED = "2 January 2027";

export default function PrivacyPage() {
  return (
    <main>
      <PageHead title="Privacy and affiliate links">Last updated: {UPDATED}</PageHead>
      <div className="sheet narrow"><div className="screen prose">

        <p className="body">
          The short version: there are no accounts here, nothing you type is tied to you, and there is no advertising. We
          count visits with Vercel&rsquo;s analytics, which uses no cookies and keeps nothing on your device. Some links to eBay earn us a commission, and that never changes the prices shown or which
          listing appears first.
        </p>

        <h2>What we collect</h2>
        <ul className="body">
          <li>
            <b>Your IP address, briefly.</b> For two things only: counting searches per hour so nobody can run up
            our data bill by scraping the site, and tying an anti-bot check to the visitor who passed it. Those
            hourly counters are deleted after two days. It is never linked to what you searched for.
          </li>
          <li>
            <b>An anti-bot cookie, if a check is shown.</b> Passing a Cloudflare Turnstile check sets one cookie
            (<code>cf_pass</code>) lasting 30 minutes. It is signed, readable only by the server, and holds no
            identifier for you — only a fingerprint tying it to the network address that solved the check, so a pass
            can&rsquo;t be handed around. You are asked only when a search isn&rsquo;t already cached.
          </li>
          <li>
            <b>The card searches themselves.</b> Results are cached in our database so a repeat lookup costs nothing
            and comes back faster. What&rsquo;s stored is the search text and the sold listings that came back — not
            who searched it. The cache is shared by everyone and kept for up to 180 days.
            A card&rsquo;s price and what its copies sold for are kept for longer, so we can see how it has moved.
          </li>
          <li>
            <b>How many times each kind of page is opened.</b> When a page is asked for, our server adds one
            to that day&rsquo;s number for its kind, such as card pages or set pages, and for a page behind one of our
            posts, to that post&rsquo;s number. That number is all we keep. It holds nothing about who opened the page,
            what device they used or which card it was, and it puts nothing on your device.
          </li>
          <li>
            <b>Which pages are visited, through Vercel Web Analytics.</b> Vercel, who host the site, count visits
            for us: the address of each page opened (which for a card page includes the card), the site you came
            from, your country, and whether you are on a phone, tablet or computer, with its browser and operating
            system. It sets no cookie and stores nothing on your device. To count a visitor once a day it works out a
            code from your request that it throws away after 24 hours, so it can&rsquo;t follow you from one day to
            the next, and we never see your IP address. We see totals, never a list of people.
          </li>
        </ul>

        <h2>What stays on your device</h2>
        <ul className="body">
          <li>
            <b>The cards you&rsquo;ve looked at.</b> The last few are kept in your own browser so the
            search box can offer them again. They are never sent to us and we
            have no way to read them &mdash; clearing them, or your browser data, removes them for good.
          </li>
          <li>
            <b>Your wishlist and collection.</b> The cards, which version, how many you have, what you paid and what you&rsquo;d pay
            are kept in your own browser. To show prices, those pages ask us for a list of cards by number, and so does the front page for cards you&rsquo;ve set a price on. They never
            send versions, quantities, costs or your target prices, and we don&rsquo;t record who asked. Which cards we&rsquo;ve told
            you have reached your price is kept in your browser too. Clearing your browser
            data removes both lists, so save a copy from the collection page if you want one.
          </li>
          <li>
            <b>Your Higher or Lower game.</b> Today&rsquo;s picks, how many days in a row you&rsquo;ve played and your
            best run are kept in your own browser. They are never sent to us. Sharing a score sends only the line you
            see, and only where you choose to send it.
          </li>
          <li>
            <b>What your collection was worth last time.</b> The day and each card&rsquo;s price from your last two visits
            to the collection page are kept in your own browser, so it can tell you what moved. They are never sent to
            us, and a card you remove is forgotten here too.
          </li>
          <li>
            <b>What grading costs you.</b> If you change the grading cost or postage on a card page, both figures are
            kept in your own browser so you don&rsquo;t have to type them again. They are never sent to us.
          </li>
          <li>
            <b>A spreadsheet you load into your collection.</b> It is read in your browser and never uploaded. Card names
            in it are looked up in our catalogue one at a time, the same as typing them into the search box.
          </li>
        </ul>

        <h2>What we don&rsquo;t collect</h2>
        <ul className="body">
          <li>No accounts, names, email addresses or payment details. There is nothing to sign up for.</li>
          <li>No cookies or tracking for analytics, and nothing that follows you between days or between sites. The visit counts above are totals.</li>
          <li>
            No advertising, ad cookies or ad networks. If that changes, this page changes first and you will be asked
            for consent before anything is set.
          </li>
          <li>No selling or sharing of data. There is no data about you here to sell.</li>
        </ul>

        <h2>Who else sees a request</h2>
        <ul className="body">
          <li><b>Vercel</b> hosts the site, handles requests and counts visits (see above).</li>
          <li><b>Supabase</b> holds the card catalogue and the shared search cache.</li>
          <li><b>SoldComps</b> is queried for eBay sold-listing data when a search isn&rsquo;t cached.</li>
          <li><b>Cloudflare</b> provides the Turnstile check, where one is shown.</li>
          <li>
            <b>TCGdex</b>, <b>TCGplayer</b> and, for a few, <b>pokemontcg.io</b>, <b>Limitless</b> and the <b>Japanese Pok&eacute;mon card site</b> serve the pictures of cards and boxes straight to your browser, so those
            requests reach them with your IP address, as any image on any website does. Typefaces are served from our own domain rather than a font CDN.
          </li>
        </ul>

        <h2 id="affiliate">Affiliate links</h2>
        <p className="body">
          Some links from this site to eBay carry an eBay Partner Network tracking code. If you buy something on eBay
          after following one, eBay pays us a small commission. <b>It costs you nothing extra</b> — the price on
          eBay is exactly what it would be without the link.
        </p>
        <p className="body">
          More importantly: <b>it never affects what this site tells you.</b> The price, the sold comps behind it and
          the order listings appear in all come from real sold data and the same rules for every card. Market, sealed and
          Japanese prices are Cardmarket&rsquo;s averages, and those pages say so. Nothing is
          ranked, promoted or hidden because of what it might earn, and we have no influence over what a card sells
          for. Where a listing is hidden it is because it is too far below the market to plausibly be the same card —
          and the page says so, and says how many.
        </p>
        <p className="body">
          Following a tagged link sets a cookie on <i>eBay&rsquo;s</i> domain so they can attribute the visit. That
          cookie is theirs and is governed by their privacy notice. We can&rsquo;t read it. If somebody
          buys, eBay can tell us which item sold, when, and which of our links it came through, so that we can check
          our commission. It doesn&rsquo;t tell us who they are.
        </p>
        <p className="body">
          Affiliate links are marked <code>rel=&quot;sponsored&quot;</code> in the page source, and they are
          labelled as ads beside the links themselves.
        </p>

        <h2>Your rights</h2>
        <p className="body">
          Under UK GDPR you can ask to access, correct or erase personal data we hold about you. In practice there is
          almost nothing to act on: no account, and an IP address appears only in an hourly counter that deletes
          itself within two days. Ask anyway if you&rsquo;d like — say roughly when you visited.
        </p>

        <h2>Contact</h2>
        <p className="body">
          <a className="link" href="mailto:privacy@lastcomp.co.uk">privacy@lastcomp.co.uk</a>
        </p>

        <h2>Changes</h2>
        <p className="body">
          This page is updated as the site changes — in particular before any advertising is introduced. The date at
          the top is the one to check.
        </p>
      </div></div>
    </main>
  );
}
