/**
 * Where a picture may come from, and what somebody pasted. No network in here.
 *
 * A short list of sites on purpose: our server and every visitor's browser
 * fetch these, and the privacy page names each one. Add a site there first.
 */
const LIMITLESS = "limitlesstcg.nyc3.cdn.digitaloceanspaces.com";
/** Host to the folder its card pictures live in. */
export const HOSTS = { "assets.tcgdex.net": "/", "images.pokemontcg.io": "/", "tcgplayer-cdn.tcgplayer.com": "/product/", [LIMITLESS]: "/tpc", "www.pokemon-card.com": "/assets/images/card_images/" };

const parse = (v) => { try { const u = new URL(v); return u.protocol === "https:" && !u.port && !u.username ? u : null; } catch { return null; } };
export function allowedPicture(url) {
  const u = typeof url === "string" ? parse(url) : null;
  return u && Object.hasOwn(HOSTS, u.hostname) && u.pathname.startsWith(HOSTS[u.hostname]) ? u : null;
}

export const WHERE = "Use a link from TCGplayer, Limitless or the Japanese Pokémon card site.";
const tcg = (id) => ({ url: `https://tcgplayer-cdn.tcgplayer.com/product/${id}_400w.jpg` });

/**
 * A pasted link as { url }, or { page } for a page whose picture has to be
 * read off it, or { error }. Takes the card's own page as well as the picture,
 * because copying a picture's address is awkward on a phone.
 */
export function pictureFrom(text) {
  const typed = String(text || "").trim().slice(0, 500), u = parse(/^https?:/i.test(typed) ? typed.replace(/^http:/i, "https:") : `https://${typed}`);
  if (!typed || !u) return { error: `That isn't a web address. ${WHERE}` };
  const host = u.hostname.replace(/^(www|m)\./, ""), path = u.pathname;
  let m;
  if (host === "tcgplayer.com") return (m = /^\/product\/(\d{1,9})(?:\/|$)/.exec(path)) ? tcg(m[1]) : { error: "Open the card or box on TCGplayer first, then copy that page's address." };
  if (host === "tcgplayer-cdn.tcgplayer.com") return (m = /^\/product\/(\d{1,9})_/.exec(path)) ? tcg(m[1]) : { error: "That TCGplayer address isn't a product picture." };
  if (host === "limitlesstcg.com") {
    m = /^\/cards\/(?:(en|jp)\/)?([a-z0-9-]{2,12})\/(\w{1,8})\/?$/i.exec(path);
    if (!m) return { error: "Open the card on Limitless first, then copy that page's address." };
    const jp = m[1]?.toLowerCase() === "jp", set = m[2].toUpperCase(), no = jp || !/^\d+$/.test(m[3]) ? m[3] : m[3].padStart(3, "0");
    return { url: `https://${LIMITLESS}/${jp ? "tpc" : "tpci"}/${set}/${set}_${no}_R_${jp ? "JP" : "EN"}_LG.png` };
  }
  if (host === "pokemon-card.com" && (m = /^\/card-search\/details\.php\/card\/(\d{1,9})/.exec(path))) return { page: `https://www.pokemon-card.com/card-search/details.php/card/${m[1]}/` };
  if (u.hostname === "pokemon-card.com") u.hostname = "www.pokemon-card.com";
  u.search = ""; u.hash = "";
  if (!allowedPicture(u.href)) return { error: `We can't use pictures from ${host}. ${WHERE}` };
  if (!/\.(?:jpe?g|png|webp)$/i.test(path)) return { error: "That address isn't a picture." };
  return { url: u.hostname === LIMITLESS ? u.href.replace(/_(EN|JP)(?:_SM)?\.png$/, "_$1_LG.png") : u.href };
}

/** The picture on one of the Japanese site's card pages. */
export function pictureOnPage(html) {
  const m = /\/assets\/images\/card_images\/large\/[\w./-]+\.(?:jpg|png)/.exec(String(html || ""));
  return m && !m[0].includes("..") ? `https://www.pokemon-card.com${m[0]}` : null;
}

export const PAGE = 24;
