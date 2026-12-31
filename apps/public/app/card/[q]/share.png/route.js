import { ImageResponse } from "next/og";
import { shareFields, drawableArt, DRAWABLE_TYPES } from "@/lib/share-card";
import { conditionFromParam } from "@/lib/condition-ask";
import { gradeAskFrom } from "@/lib/grade-ask";
import { windowFromParam } from "@/lib/windows";
import { serverCard } from "@/lib/card-page";
import { rankedCards } from "@/lib/ranked-store";
import { priceCard } from "@/lib/price";
import { OG as C, OG_FACE, ogFonts } from "@/lib/og";
import { INK, Lockup, Mark } from "../../../Brand";

/**
 * The answer, as a PNG you can paste into a thread.
 *
 * People give price guidance by screenshotting this site, and a snipped
 * rectangle carries no brand, no date and whatever happened to be on screen.
 * This draws the same figures deliberately, at a fixed size, with the mark and
 * the date on it.
 *
 * TWO METHODS, because there are two ways this gets shared, and they cannot be
 * served the same way.
 *
 * POST is the Save-image button, and it is a POST on purpose. The figures come
 * from the client, which already has them — so it works for EVERY card,
 * including the one someone actually needs to price for a customer, which
 * usually isn't one of the 455 we publish. It costs nothing upstream and there
 * is nothing here to scrape, because it renders what you hand it.
 *
 * GET is the OpenGraph image, and it can only be the published set, because a
 * crawler hands us nothing and the only other source is the cache. That is the
 * right limit rather than a sad one: the published cards are exactly the ones
 * whose links get posted, and an unpublished card has no cached price to draw.
 * It READS the cache and never fills it — a crawler must never cost a
 * SoldComps request. Same rule as lib/card-page.js.
 *
 * 1200x630, the size every platform unfurls at.
 */
export const runtime = "nodejs";

const W = 1200;
const H = 630;

/**
 * Card art, inlined. Satori can fetch a remote src itself, but then a slow or
 * missing tcgdex is a 500 on the button rather than an image without a
 * picture on it — and the picture is the least important thing here.
 */
async function artDataUri(src) {
  const url = drawableArt(src);
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    // An ALLOW-LIST, not "starts with image/". WEBP is an image and Satori
    // cannot draw it — it throws inside ImageResponse where no catch of ours
    // can reach, which is exactly how this shipped broken.
    if (!DRAWABLE_TYPES.includes(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 3_000_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/** The picture. Both methods reach the same one, from different data. */
async function render(fields, artSrc) {
  const [art, font] = await Promise.all([artDataUri(artSrc), ogFonts()]);
  return { fields, art, font };
}

/**
 * The OpenGraph image: what a link to this card unfurls as in Discord,
 * WhatsApp, Slack or a Facebook post.
 *
 * A published card with nothing cached still renders — without a figure. A
 * broken image on a shared link is worse than one that says only which card
 * it is, and the warmer usually fills these within the week anyway.
 */
export async function GET(request, { params }) {
  const { q } = await params;
  const query = decodeURIComponent(q || "");
  const windowDays = windowFromParam(new URL(request.url).searchParams.get("days"));

  // Cache read only, published cards only. Null for everything else, and the
  // page doesn't advertise an image it can't draw — see canonicalFor's twin
  // reasoning in page.js.
  // Caught rather than allowed to throw: an unfurler that gets a 500 caches
  // the failure and the link stays plain long after Supabase recovers, where
  // a 404 is simply retried.
  let found = null;
  try {
    found = await serverCard(query, windowDays, (await rankedCards()) || undefined);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (!found) return new Response("Not found", { status: 404 });

  const { card, sold } = found;
  // The SAME function the answer screen's headline comes from, so the unfurl
  // and the page cannot disagree about the number.
  const priced = priceCard(card, sold.comps || []);
  const included = (priced.rec && priced.rec.included) || [];
  const last = included
    .map((c) => ({
      pence: c.totalPence ?? c.itemPricePence,
      endedAt: c._source && c._source.endedAt,
      t: c._source && c._source.endedAt ? new Date(c._source.endedAt).getTime() : 0
    }))
    .sort((a, b) => b.t - a.t)[0] || null;

  const { fields, art, font } = await render(
    shareFields({
      card,
      marketPence: priced.pence,
      used: priced.used,
      uk: priced.ukLeads,
      windowDays,
      lastSale: last,
      now: new Date()
    }),
    card.image
  );

  return await drawOrDropArt(fields, art, font, {
    // Unfurlers re-fetch, and the underlying price only moves when the warmer
    // runs. An hour at the edge keeps a popular link off the function.
    "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400"
  });
}

export async function POST(request) {
  try {
    return await renderFromBody(request);
  } catch (err) {
    // Next's own 500 page told the browser nothing, which cost a round trip
    // of guessing. Say what happened.
    console.error("share.png POST failed", err);
    return new Response(`share.png: ${err && err.message ? err.message : "render failed"}`,
                        { status: 500, headers: { "Content-Type": "text/plain" } });
  }
}

async function renderFromBody(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const card = body && typeof body.card === "object" && body.card ? body.card : {};
  const pence = (v) => (Number.isFinite(v) && v >= 0 && v < 100_000_000 ? Math.round(v) : null);

  const f = shareFields({
    card: {
      name: typeof card.name === "string" ? card.name : "",
      set: typeof card.set === "string" ? card.set : "",
      number: typeof card.number === "string" ? card.number : ""
    },
    marketPence: pence(body.marketPence),
    used: Number.isFinite(body.used) ? Math.max(0, Math.min(9999, Math.round(body.used))) : 0,
    // Through the same allow-list the page and /api/price use, so the image
    // can't caption itself with a window the site doesn't offer.
    uk: body.uk === true,
    windowDays: windowFromParam(body.windowDays == null ? undefined : String(body.windowDays)),
    lastSale: body.lastSale && typeof body.lastSale === "object"
      ? { pence: pence(body.lastSale.pence), endedAt: body.lastSale.endedAt }
      : null,
    // The grade the search asked about, derived HERE from the query the
    // payload already carries — never taken as free text from the body, so
    // nothing a caller writes is drawn onto the image verbatim. gradeAskFrom
    // is the same parser the page priced by, so the image and the screen
    // cannot disagree about whether this was a slab's figure.
    grade: gradeAskFrom(String(body.query || "")),
    condition: conditionFromParam(body.condition),
    now: new Date()
  });

  const { fields, art, font } = await render(f, typeof card.image === "string" ? card.image : null);
  // Drawn from the body, so there is nothing for a shared cache to key on.
  return await drawOrDropArt(fields, art, font, { "Cache-Control": "no-store" });
}

/**
 * Draw, and never 500 over the artwork.
 *
 * Satori raises from INSIDE ImageResponse on anything it can't rasterise, so a
 * try/catch around the fetch is not enough — the first version of this route
 * returned Next's own 500 page on every card that had art, because the
 * catalogue stores WEBP. The art is the least important thing on this image;
 * losing it must cost the picture, not the button.
 */
async function drawOrDropArt(fields, art, font, headers) {
  try {
    return await settled(image(fields, art, font, headers), headers);
  } catch (err) {
    if (!art) throw err;
    console.error("share.png: could not draw the card art, rendering without it", err);
    return await settled(image(fields, null, font, headers), headers);
  }
}

/**
 * Read an ImageResponse to completion so a failure is catchable.
 *
 * Satori raises while the body is being PIPED, not when ImageResponse is
 * constructed — the observed shape is "failed to pipe response / TypeError: u2
 * is not iterable", which arrives after the handler has already returned and
 * kills the connection outright. A try/catch around the constructor sees
 * nothing. Buffering the ~340KB here is what turns that into an error this
 * code can actually handle.
 */
async function settled(response, headers) {
  const buf = Buffer.from(await response.arrayBuffer());
  return new Response(buf, {
    status: 200,
    headers: { "Content-Type": "image/png", ...headers }
  });
}

/**
 * The picture itself, drawn once. GET and POST differ only in where the
 * numbers came from; if they drew different pictures they would eventually
 * disagree about which one is the shareable card.
 */
function image(fields, art, font, headers) {
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.ground, color: C.ink, fontFamily: OG_FACE, fontWeight: 600, padding: "38px 56px 32px" }}>
        {/* Brand first, because the crop that loses it is the reason this exists. */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Lockup size={38} />
          <div style={{ display: "flex", whiteSpace: "nowrap", fontSize: 24 }}>{fields.domain}</div>
        </div>

        <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 62, paddingLeft: 14 }}>
          {art ? (
            <img src={art} width={280} height={391} style={{ borderRadius: 13, objectFit: "cover", transform: "rotate(-4deg)", boxShadow: "0 20px 34px -10px rgba(10,15,25,.5)" }} />
          ) : (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 280, height: 391, borderRadius: 13, background: INK, transform: "rotate(-4deg)" }}>
              <Mark width={170} />
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 54, fontWeight: 900, letterSpacing: -1.9, lineHeight: 1.05 }}>{fields.name}</div>
            <div style={{ display: "flex", fontSize: 25, color: C.soft, marginTop: 6 }}>{fields.setLine}</div>
            <div style={{ display: "flex", fontSize: 26, marginTop: 30 }}>{fields.figureLabel}</div>
            <div style={{ display: "flex", fontSize: 112, fontWeight: 900, letterSpacing: -5, lineHeight: 1, background: INK, color: "#FFFFFF", padding: "0 24px 10px 18px", marginTop: 8 }}>{fields.figure}</div>
            <div style={{ display: "flex", fontSize: 24, color: C.soft, marginTop: 18 }}>{fields.basis}</div>
            {fields.lastSale ? <div style={{ display: "flex", fontSize: 24, color: C.soft, marginTop: 2 }}>{fields.lastSale}</div> : null}
          </div>
        </div>

        {/* display:flex + nowrap on BOTH children, or Satori wraps them into each other. */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 21, color: C.soft }}>
          <span style={{ display: "flex", whiteSpace: "nowrap" }}>{fields.stamp}</span>
          <span style={{ display: "flex", whiteSpace: "nowrap" }}>We show our working</span>
        </div>
      </div>
    ),
    { width: W, height: H, ...font, headers }
  );
}
