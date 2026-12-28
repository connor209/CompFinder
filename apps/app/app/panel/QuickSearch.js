"use client";

import { useState, useRef, useMemo, useEffect } from "react";
import CompFinderPricing from "@compfinder/core/pricing.js";
import { APP_SETTINGS, appNameTokens, applyNumberGuards, dropForeignPostage, settingsForText } from "@/lib/matching";
import { detectLanguage } from "@compfinder/core/catalog.js";
import { cleanSearchName } from "@compfinder/core/cardname.js";
import { ebaySearchUrl, cardmarketBestUrl } from "@compfinder/core/marketplace.js";
import { epnLink, relFor } from "@compfinder/core/epn.js";
import { createClient } from "@/lib/supabase/client";
import { effectivePence, isOverridden, overrideNote, withOverride } from "@/lib/price-override.js";
import CatalogBrowser from "./CatalogBrowser";
import ListForm from "./ListForm";
import PriceOverride from "./PriceOverride";
import PriceFeedback from "./PriceFeedback";
import { recordFeedback } from "@/lib/feedback-store.js";
import Fold from "./Fold";
import { isPromoCard, promoNumber } from "@/lib/promo.js";
import { VARIANTS, detectVariants, nameWithoutVariants, queryWordsFor, subjectTextFor, variantLabel } from "@/lib/variants.js";
import { prefilterComps, REASON_TEXT } from "@/lib/batch-comps.js";
import { guardFor } from "@/lib/sale-guards.js";

const settings = APP_SETTINGS;

function pounds(pence) {
  return pence == null ? "—" : CompFinderPricing.toPoundsStr(pence);
}
function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: "2-digit", month: "short", day: "numeric" });
}
function median(nums) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Interactive price-trend chart. Sales are grouped by day; each plotted point
 * is that day's median. Hover a point for a callout; click it to list the
 * day's individual sales with links to the actual eBay listings.
 */
function TrendChart({ sales, medianPence }) {
  const [hover, setHover] = useState(-1);
  const [selected, setSelected] = useState(-1);

  const days = useMemo(() => {
    const map = new Map();
    for (const s of sales) {
      if (!s.t) continue;
      const d = new Date(s.t);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (!map.has(key)) map.set(key, { t: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), items: [] });
      map.get(key).items.push(s);
    }
    return [...map.values()]
      .map((d) => ({ t: d.t, items: d.items.slice().sort((a, b) => a.v - b.v), v: Math.round(median(d.items.map((x) => x.v))) }))
      .sort((a, b) => a.t - b.t);
  }, [sales]);

  if (days.length < 2) {
    return <p className="dd-empty">Not enough dated sales to chart a trend yet — need at least two days with sales.</p>;
  }

  const W = 720, H = 260, padL = 46, padR = 16, padT = 16, padB = 30;
  const times = days.map((d) => d.t), vals = days.map((d) => d.v);
  const tMin = Math.min(...times), tMax = Math.max(...times);
  const allV = medianPence != null ? [...vals, medianPence] : vals;
  const vMinRaw = Math.min(...allV), vMaxRaw = Math.max(...allV);
  const pad = (vMaxRaw - vMinRaw) * 0.18 || vMaxRaw * 0.1 || 100;
  const vMin = Math.max(0, vMinRaw - pad), vMax = vMaxRaw + pad;
  const x = (t) => padL + (tMax === tMin ? 0.5 : (t - tMin) / (tMax - tMin)) * (W - padL - padR);
  const y = (v) => padT + (vMax - v) / (vMax - vMin) * (H - padT - padB);
  const line = days.map((d, i) => (i ? "L" : "M") + x(d.t).toFixed(1) + " " + y(d.v).toFixed(1)).join(" ");
  const area = `${line} L ${x(days[days.length - 1].t).toFixed(1)} ${H - padB} L ${x(days[0].t).toFixed(1)} ${H - padB} Z`;
  const grid = [0.2, 0.5, 0.8].map((f) => Math.round(vMin + (vMax - vMin) * f));
  const fmtShort = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  return (
    <div className="trend-wrap">
      <svg className="trend" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sold price trend">
        <defs>
          <linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.20" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {grid.map((gv, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={y(gv)} y2={y(gv)} stroke="currentColor" strokeOpacity="0.10" />
            <text x={padL - 8} y={y(gv) + 4} textAnchor="end" fontSize="12" fill="currentColor" opacity="0.45" fontFamily="var(--font-mono)">{pounds(gv)}</text>
          </g>
        ))}
        {medianPence != null && (
          <line x1={padL} x2={W - padR} y1={y(medianPence)} y2={y(medianPence)} stroke="currentColor" strokeOpacity="0.32" strokeWidth="1.5" strokeDasharray="5 4" />
        )}
        <path d={area} fill="url(#tg)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <text x={x(days[0].t)} y={H - 9} textAnchor="start" fontSize="11.5" fill="currentColor" opacity="0.5">{fmtShort(days[0].t)}</text>
        <text x={x(days[days.length - 1].t)} y={H - 9} textAnchor="end" fontSize="11.5" fill="currentColor" opacity="0.5">{fmtShort(days[days.length - 1].t)}</text>

        {days.map((d, i) => (
          <circle key={"p" + i} cx={x(d.t)} cy={y(d.v)} r={i === hover || i === selected ? 5 : 3.4}
            fill="var(--surface)" stroke="var(--accent)" strokeWidth={i === hover || i === selected ? 2.4 : 1.8} />
        ))}
        {days.map((d, i) => d.items.length > 1 && (
          <circle key={"c" + i} cx={x(d.t)} cy={y(d.v)} r="1.5" fill="var(--accent)" pointerEvents="none" />
        ))}
        {days.map((d, i) => (
          <circle key={"h" + i} cx={x(d.t)} cy={y(d.v)} r="15" fill="transparent" style={{ cursor: "pointer" }}
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(-1)} onClick={() => setSelected(selected === i ? -1 : i)} />
        ))}

        {hover >= 0 && (() => {
          const d = days[hover];
          const px = x(d.t), py = y(d.v);
          const tw = 132, th = 56;
          let tx = Math.max(padL, Math.min(px - tw / 2, W - padR - tw));
          let ty = py - th - 12;
          if (ty < padT) ty = py + 14;
          return (
            <g pointerEvents="none">
              <rect x={tx} y={ty} width={tw} height={th} rx="8" fill="var(--surface)" stroke="var(--line-strong)" />
              <text x={tx + 11} y={ty + 18} fontSize="12" fill="var(--ink-soft)">{fmtShort(d.t)}</text>
              <text x={tx + 11} y={ty + 35} fontSize="14" fontWeight="700" fill="var(--ink)" fontFamily="var(--font-mono)">{pounds(d.v)}{d.items.length > 1 ? " median" : ""}</text>
              <text x={tx + 11} y={ty + 49} fontSize="11" fill="var(--accent-2)">{d.items.length > 1 ? `${d.items.length} sales — click` : "1 sale — click"}</text>
            </g>
          );
        })()}
      </svg>

      <div className="trend-legend">
        <span className="lg-line"><i></i>Daily sold (median)</span>
        {medianPence != null && <span className="lg-med"><i></i>Overall median {pounds(medianPence)}</span>}
        <span className="lg-dot"><b></b>Hover / click a point</span>
      </div>

      {selected >= 0 && (
        <div className="day-sales">
          <div className="day-sales-head">
            <strong>{new Date(days[selected].t).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</strong>
            <span>{days[selected].items.length} sale(s) · median {pounds(days[selected].v)}</span>
            <button className="day-close" onClick={() => setSelected(-1)} aria-label="Close">✕</button>
          </div>
          <div className="day-list">
            {days[selected].items.map((s, i) => (
              <div className="day-item" key={i}>
                <span className="sp">{pounds(s.v)}</span>
                <span className="st">{s.url ? <a href={epnLink(s.url, { customId: "trend-day" })} target="_blank" rel={relFor(s.url, "noopener noreferrer")}>{s.title}</a> : s.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Quick Search's pricing mode -> catalogue game slug for the Cardmarket link.
const MODE_TO_SLUG = { pokemon: "pokemon", mtg: "magic", other: null };

// A card's set code disambiguates same-numbered cards across languages/regions
// (English 151 is "MEW"; Japanese is "SV2a"), so we fold it into the search.
// Cardmarket prefixes some variant sub-sets with a lowercase "x" (xsv2a) that
// no eBay listing uses — strip that so it still matches "sv2a".
function setCodeForSearch(series) {
  return (series || "").trim().replace(/^x(?=[a-z])/, "");
}

export default function QuickSearch({ seed }) {
  const [q, setQ] = useState("");
  const [sugs, setSugs] = useState([]);
  const [openSug, setOpenSug] = useState(false);
  const [activeSug, setActiveSug] = useState(-1);
  const [scope, setScope] = useState("uk");
  const [language, setLanguage] = useState("");
  const [game, setGame] = useState("pokemon");
  // The catalogue game slug behind the current result (pokemon, magic,
  // onepiece…), preserved for the Cardmarket link even though the pricing
  // pipeline collapses everything to pokemon/mtg/other.
  const [sourceGame, setSourceGame] = useState("pokemon");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [activeState, setActiveState] = useState({ loading: false, rec: null });
  const [browsing, setBrowsing] = useState(false);
  const [listing, setListing] = useState(false);
  const [art, setArt] = useState(null);
  const [mine, setMine] = useState({ loading: false, configured: true, error: "", listings: [] });
  const [suggestOn, setSuggestOn] = useState(true);
  // Which printing to price. "auto" reads it off the card's name and what was
  // typed ("Riolu BW33 Cosmos Holo"); "base" forces the plain card; a key
  // forces that variant. The catalogue cleans "(Cosmos Holo)" off a name, so
  // without this a variant picked from suggestions was priced as the base card.
  const [variantChoice, setVariantChoice] = useState("auto");
  const typedRef = useRef("");
  const debounceRef = useRef(null);
  const cacheRef = useRef(new Map());
  const comboRef = useRef(null);

  // Close the suggestions on a genuine outside click, rather than on input
  // blur. A blur-timeout would spuriously fire while the deep dive re-renders
  // (which momentarily steals focus), which is what made the dropdown seem to
  // need "a click somewhere" before it would show.
  useEffect(() => {
    function onDocDown(e) {
      if (comboRef.current && !comboRef.current.contains(e.target)) setOpenSug(false);
    }
    document.addEventListener("pointerdown", onDocDown);
    return () => document.removeEventListener("pointerdown", onDocDown);
  }, []);

  // Restore the "suggest as I type" preference.
  useEffect(() => {
    try { if (localStorage.getItem("cf-suggest") === "off") setSuggestOn(false); } catch { /* ignore */ }
  }, []);

  function onInput(v) {
    setQ(v);
    setActiveSug(-1);
    clearTimeout(debounceRef.current);
    // Suggestions off — free-text search only (type anything, hit Search).
    if (!suggestOn) {
      setSugs([]);
      setOpenSug(false);
      return;
    }
    if (v.trim().length < 2) {
      setSugs([]);
      setOpenSug(false);
      return;
    }
    // "Other TCG" has no catalog to suggest from — price straight from the
    // typed text against eBay comps.
    if (game === "other") {
      setSugs([]);
      setOpenSug(false);
      return;
    }
    const key = `${game}:${v.trim().toLowerCase()}`;
    debounceRef.current = setTimeout(async () => {
      if (cacheRef.current.has(key)) {
        const cards = cacheRef.current.get(key);
        setSugs(cards);
        setOpenSug(cards.length > 0);
        return;
      }
      try {
        const term = encodeURIComponent(v.trim());
        let cards = [];
        if (game === "mtg") {
          // Magic: The Gathering — Scryfall proxy (name, set, number, art).
          const res = await fetch(`/api/mtg/search?q=${term}`).then((r) => r.json());
          if (res.ok) cards = res.cards || [];
        } else {
          // Pokémon: catalog first (full set/language coverage); fall back to
          // the pokemontcg.io lookup if the catalog isn't loaded / has no match.
          const cat = await fetch(`/api/catalog/search?q=${term}`).then((r) => r.json());
          if (cat.ok && cat.available && (cat.cards || []).length) {
            cards = cat.cards;
          } else {
            const res = await fetch(`/api/cards/search?q=${term}`).then((r) => r.json());
            if (res.ok) cards = res.cards || [];
          }
        }
        cacheRef.current.set(key, cards);
        setSugs(cards);
        setOpenSug(cards.length > 0);
      } catch {
        /* typeahead is best-effort */
      }
    }, 180);
  }

  function onKeyDown(e) {
    if (openSug && sugs.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setActiveSug((i) => (i + 1) % sugs.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setActiveSug((i) => (i - 1 + sugs.length) % sugs.length); return; }
      if (e.key === "Escape") { setOpenSug(false); return; }
      if (e.key === "Enter") {
        e.preventDefault();
        if (activeSug >= 0) pickSug(sugs[activeSug]);
        else runFromText();
        return;
      }
    } else if (e.key === "Enter") {
      runFromText();
    }
  }

  function pickSug(card) {
    typedRef.current = "";
    setQ(`${card.name} ${card.number}`.trim());
    setOpenSug(false);
    // Language auto-detection is a Pokémon catalog thing (Chinese/Korean/etc.
    // sets name their language). Other games keep the default.
    const g = card.game || game;
    const lang = g === "pokemon" ? detectLanguage(card.set) : "English";
    const l = lang === "English" ? "" : lang;
    setLanguage(l);
    setSourceGame(MODE_TO_SLUG[g] ?? null);
    // Catalogue suggestions carry their Cardmarket id as "cm-<id>"; keep it for
    // the exact Cardmarket link.
    const cmId = typeof card.id === "string" && card.id.startsWith("cm-") ? card.id.slice(3) : null;
    runDeepDive({ ...card, cardmarketId: card.cardmarketId || cmId }, l, g);
  }

  async function runQuery(text) {
    const trimmed = (text || "").trim();
    if (!trimmed) return;
    typedRef.current = trimmed;
    setOpenSug(false);
    setSourceGame(MODE_TO_SLUG[game] ?? null);

    // Magic: resolve the typed text via Scryfall (best matching printing), so
    // free-text search still gets a set + art. Falls through to a bare price.
    if (game === "mtg") {
      try {
        const res = await fetch(`/api/mtg/search?q=${encodeURIComponent(trimmed)}`).then((r) => r.json());
        if (res.ok && (res.cards || []).length) {
          runDeepDive(res.cards[0], "", "mtg");
          return;
        }
      } catch {
        /* fall through to a plain text price */
      }
      runDeepDive({ name: trimmed, number: "", set: "", series: "", rarity: "", image: null }, "", "mtg");
      return;
    }

    // Other TCG: no catalog — price the typed text directly.
    if (game === "other") {
      runDeepDive({ name: trimmed, number: "", set: "", series: "", rarity: "", image: null }, "", "other");
      return;
    }

    // Pokémon: resolve the typed text to a canonical catalog card first (right
    // set, localised number, language). Fall back to the pokemontcg.io lookup.
    try {
      const rr = await fetch(`/api/catalog/resolve?title=${encodeURIComponent(trimmed)}`).then((r) => r.json());
      if (rr.ok && rr.available && rr.result && rr.result.matched) {
        const r = rr.result;
        const l = r.language === "English" ? "" : r.language;
        const number = r.denominator && !isPromoCard({ number: r.number, set: r.expansion }) ? `${r.number}/${r.denominator}` : r.number;
        setLanguage(l);
        runDeepDive({ name: r.name, number, set: r.expansion, series: r.expansionCode, rarity: "", image: null }, l);
        return;
      }
    } catch {
      /* fall back below */
    }

    const m = trimmed.match(/\b([A-Za-z]{0,3}\d{1,4}\s*\/\s*[A-Za-z]{0,3}\d{1,4})\b/);
    const number = m ? m[1].replace(/\s+/g, "") : "";
    const name = m ? trimmed.slice(0, m.index).trim() : trimmed;
    let card = { name, number, set: "", series: "", rarity: "", image: null };
    try {
      const lk = await fetch(`/api/cards/lookup?name=${encodeURIComponent(name)}&number=${encodeURIComponent(number)}`).then((r) => r.json());
      if (lk.ok && lk.card) card = lk.card;
    } catch {
      /* fall back to what we parsed */
    }
    runDeepDive(card);
  }

  function runFromText() {
    if (loading) return; // Enter can bypass the disabled Search button mid-fetch
    runQuery(q);
  }

  // Deep dive triggered from another stream (e.g. "My listings", Browse or a
  // batch result → Quick Search). The payload is read from the seed prop when it
  // survived navigation, otherwise from sessionStorage (set by deepDiveCard),
  // which is robust to the route re-rendering and losing the prop. Runs once per
  // jump on mount; the nonce dep re-fires it for repeat clicks while mounted.
  useEffect(() => {
    let dd = seed && seed.query ? seed : null;
    if (!dd) {
      try {
        const raw = sessionStorage.getItem("cf-deepdive");
        if (raw) dd = JSON.parse(raw);
      } catch { /* ignore */ }
    }
    if (!dd || !dd.query) return;
    try { sessionStorage.removeItem("cf-deepdive"); } catch { /* ignore */ }

    // Map a catalogue game slug to Quick Search's game modes.
    const mapped = dd.game
      ? dd.game === "pokemon" ? "pokemon" : dd.game === "magic" ? "mtg" : "other"
      : null;
    if (mapped && mapped !== game) setGame(mapped);
    // Keep the real catalogue slug (dd.game) for the Cardmarket link.
    setSourceGame(dd.game || MODE_TO_SLUG[mapped] || null);
    if (dd.card && mapped) {
      setQ(dd.query);
      const g = mapped;
      // runDeepDive cleans the name and folds the number into the query per
      // game, so pass the card through as-is.
      const card = dd.card;
      const lang = g === "pokemon" ? detectLanguage(card.set) : "English";
      const l = lang === "English" ? "" : lang;
      setLanguage(l);
      runDeepDive(card, l, g);
    } else {
      setQ(dd.query);
      runQuery(dd.query);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed?.nonce]);

  async function runDeepDive(card, lang = language, gameArg = game, opts = {}) {
    const choice = opts.variantChoice ?? variantChoice;
    setLoading(true);
    setError("");
    setData(null);
    setScope("uk");
    setActiveState({ loading: true, rec: null });
    setArt(null);
    setListing(false);
    setMine({ loading: true, configured: true, error: "", listings: [] });
    const isPokemon = gameArg === "pokemon";
    // Strip Cardmarket naming noise (Mega prefix, [format] tags, (foil/version)
    // annotations) so the eBay search + header match real listings.
    // The catalogue's own name, kept across re-runs (a language or printing
    // toggle re-prices data.card, whose name has already been cleaned).
    const rawName = card.rawName || card.name;
    card = { ...card, rawName, name: cleanSearchName(card.name, gameArg) };
    // A promo's number is its code: "BW33", never the "BW33/101" the
    // catalogue sometimes carries — nobody titles a promo that way, and the
    // search found nothing at all.
    if (isPokemon && isPromoCard(card)) card = { ...card, number: promoNumber(card.number) };
    // The printing, read BEFORE the name was cleaned (cleaning is what threw
    // "(Cosmos Holo)" away) and from what was typed.
    const variantKeys = !isPokemon
      ? []
      : choice === "base"
        ? []
        : choice !== "auto"
          ? [choice]
          : detectVariants({ name: rawName, set: card.set, title: typedRef.current }).keys;
    card = { ...card, name: nameWithoutVariants(card.name) || card.name, variantKeys };

    // Pokémon catalog cards carry no art — pull the English card image from
    // pokemontcg.io in the background to fill the header (non-English prints
    // keep the placeholder). Magic suggestions already carry Scryfall art;
    // "Other" has no art source.
    if (isPokemon && !card.image && !lang) {
      fetch(`/api/cards/lookup?name=${encodeURIComponent(card.name)}&number=${encodeURIComponent(card.number || "")}&set=${encodeURIComponent(card.set || "")}`)
        .then((r) => r.json())
        .then((lk) => { if (lk.ok && lk.card && lk.card.image) setArt(lk.card.image); })
        .catch(() => {});
    }
    // Query building differs by game. Pokémon: name + English collector number
    // (dropped for non-English prints, which number differently). Magic: name +
    // set name (the same card reprints at very different prices across sets, so
    // the set is what pins the value). Other: just the name/typed text.
    const setCode = setCodeForSearch(card.series);
    let query;
    if (isPokemon) {
      // Include the set code for context — critical for non-English prints,
      // where the number is dropped and the code (e.g. SV2a) is what tells a
      // Japanese 151 card apart from the English one.
      const numberPart = lang ? "" : card.number || "";
      query = `${card.name} ${queryWordsFor(variantKeys)} ${numberPart} ${setCode} ${lang}`.replace(/\s+/g, " ").trim();
    } else if (gameArg === "mtg") {
      query = `${card.name} ${card.set || ""}`.replace(/\s+/g, " ").trim();
    } else {
      // Other games: name + collector number (+ set code) keeps the search
      // specific (e.g. "Luffy OP01-001 OP06") without over-filtering on set.
      query = `${card.name} ${card.number || ""} ${setCode}`.replace(/\s+/g, " ").trim();
    }

    // "Already listed on eBay?" — fire-and-forget, fills in when ready. We pass
    // name + number separately so the server can search by name and interpret
    // the number itself (eBay full-text matching on "15/62" is unreliable).
    const mineName = `${card.name} ${lang}`.replace(/\s+/g, " ").trim();
    fetch(`/api/ebay/my-listings?name=${encodeURIComponent(mineName)}&number=${encodeURIComponent(isPokemon && !lang ? card.number || "" : "")}`)
      .then((r) => r.json())
      .then((res) =>
        setMine({
          loading: false,
          configured: res ? res.configured !== false : true,
          error: res && res.ok === false ? res.error || "" : "",
          listings: (res && res.listings) || []
        })
      )
      .catch(() => setMine({ loading: false, configured: true, error: "eBay check failed.", listings: [] }));
    // The words a comp MUST contain. The variant words are not among them —
    // a variant is required through prefilterComps, which knows "Cosmos" from
    // "cosmo" — and for an English card neither is the set code: "MEW" in the
    // query steers the search, but demanding it in every title threw away
    // every seller who didn't write it. A promo's code isn't either, because
    // sellers write "BW 33" as often as "BW33"; prefilterComps checks it.
    // Non-English prints keep the code, which is what separates them.
    const promo = isPokemon && isPromoCard(card);
    const tokenText = isPokemon
      ? `${card.name} ${lang ? `${setCode} ${lang}` : promo ? "" : card.number || ""}`
      : query;
    const nameTokens = appNameTokens(CompFinderPricing.simplifyTitle(tokenText.replace(/\s+/g, " ").trim(), settings.stripWords));
    const plan = { promo, number: card.number || "", variantKeys, baseName: card.name };
    const subject = `${query} ${subjectTextFor(variantKeys)}`;
    const cardSettings = settingsForText(subject, { promo });
    // prefilterComps reads the subject off the settings: a stamped card keeps
    // its stamped sales, an ordinary one drops them.
    plan.settings = cardSettings;
    plan.guard = guardFor({
      name: card.name, number: card.number, set: card.set, setCode: card.series, language: lang, game: gameArg, gameGiven: gameArg, promo,
      text: `${rawName} ${typedRef.current || ""}`
    });
    // The card database is English-first: a card's English collector number and
    // set name don't map to Japanese/Korean/Chinese prints (different numbering,
    // localised set names). When a language is selected, drop them so comp
    // matching leans on name + language alone instead of over-filtering.
    // Number/set filters are tuned for Pokémon's "032/182" numbering and set
    // naming; they'd over-exclude Magic/other comps, so only apply them for
    // English Pokémon cards.
    const effNumber = isPokemon && !lang ? card.number || null : null;
    const effSet = isPokemon && !lang ? card.set || null : null;
    const options = { ebaySite: "ebay.co.uk", itemLocation: "worldwide", soldAfterDays: 90 };
    const post = (body) =>
      fetch("/api/soldcomps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

    // Fire sold + active in parallel so active listings don't add to the wait.
    const soldPromise = post({ query, options, fresh: !!opts.fresh });
    const activePromise = post({ query, options: { ...options, sold: false }, fresh: !!opts.fresh });

    // Active listings fill in on their own once ready — they don't block the
    // main deep dive from rendering.
    activePromise
      .then((actRes) => {
        if (actRes && actRes.ok) {
          const a = CompFinderPricing.recommend(dropForeignPostage(applyNumberGuards(prefilterComps(plan, actRes.comps || []).kept, promo ? null : effNumber)).comps, cardSettings, nameTokens, "active", effNumber, promo ? null : effSet);
          setActiveState({ loading: false, rec: a });
        } else {
          setActiveState({ loading: false, rec: null });
        }
      })
      .catch(() => setActiveState({ loading: false, rec: null }));

    try {
      const soldRes = await soldPromise;
      if (!soldRes || !soldRes.ok) throw new Error((soldRes && soldRes.error) || "Pricing request failed.");
      const comps = soldRes.comps || [];
      const pre = prefilterComps(plan, comps);
      const rec = CompFinderPricing.recommend(dropForeignPostage(applyNumberGuards(pre.kept, promo ? null : effNumber)).comps, cardSettings, nameTokens, "sold", effNumber, promo ? null : effSet);
      // The variant and promo-number exclusions happen ahead of the engine, so
      // fold them into its list: Recent sales marks every sale with whether it
      // was used, and a sale missing from both lists would look used.
      rec.excluded = [...pre.excluded, ...(rec.excluded || [])];
      // `query` and `lang` are kept on the payload rather than read back out
      // of the form: by the time you correct a price the boxes may have moved
      // on, and a correction has to file itself under the card it was for.
      setData({ card, rec, comps, query, lang, fetchedAt: soldRes.fetchedAt || null, cached: !!soldRes.cached });
      saveHistory(card, query, rec, lang);
    } catch (err) {
      setError(err.message || "Something went wrong pricing that card.");
    } finally {
      setLoading(false);
    }
  }

  // Save a deep dive to the price-check history (fire-and-forget) so the
  // History page covers single searches, not just batch runs.
  async function saveHistory(card, query, rec, lang) {
    try {
      const supabase = createClient();
      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (!user) return;
      const title = `${card.name}${card.number ? ` ${card.number}` : ""}`.trim() + (lang ? ` (${lang})` : "");
      await supabase.from("price_checks").insert({
        user_id: user.id,
        title: title || query,
        sku: null,
        query,
        ebay_site: "ebay.co.uk",
        data_source: rec.dataSource,
        confidence: rec.confidence,
        // The price gone with, yours where you set one — the same rule the
        // batch screen writes under, since stockcheck.js reads this column
        // back as "what did we say last time".
        recommended_pence: effectivePence(rec),
        current_pence: null,
        comps_used: rec.included.length,
        comps_excluded: rec.excluded.length,
        note: [overrideNote(rec), rec.note].filter(Boolean).join(" ") || null
      });
    } catch {
      /* history is best-effort */
    }
  }

  /**
   * Your price for the card on screen.
   *
   * It writes a SECOND history row rather than correcting the one this search
   * just wrote, for the reason spelled out in Panel.js: `price_checks` has no
   * update policy, so an update would silently do nothing — and a correction
   * is genuinely a later decision, which is what the History screen should
   * show.
   */
  /** 👍 / 👎 on the card on screen — evidence, never a price change (lib/price-feedback.js). */
  function voteOnCard(verdict, reason) {
    if (!data) return Promise.resolve({ ok: false, error: "Nothing on screen." });
    const { card, rec, query, lang } = data;
    const title = `${card.name}${card.number ? ` ${card.number}` : ""}`.trim() + (lang ? ` (${lang})` : "");
    return recordFeedback(createClient(), {
      verdict, reason, surface: "quick", rec,
      row: { title: title || query, query, cardNumber: card.number || null, set: card.set || null }
    });
  }

  function setOverride(pence) {
    if (!data) return;
    const rec = withOverride(data.rec, pence);
    // Confirming the box unchanged hands back the same rec, and is not a
    // decision worth a second history row. See the same guard in Panel.js.
    if (rec === data.rec) return;
    setData((d) => (d ? { ...d, rec } : d));
    saveHistory(data.card, data.query, rec, data.lang);
  }

  // ---- derived view data ----
  let view = null;
  if (data) {
    const { card, rec, comps } = data;
    const active = activeState.rec;
    const used = rec.included || [];
    const totals = used.map((c) => c.totalPence);
    const med = totals.length ? Math.round(median(totals)) : null;
    const lo = totals.length ? Math.min(...totals) : null;
    const hi = totals.length ? Math.max(...totals) : null;
    const chartSales = used
      .filter((c) => c._source && c._source.endedAt)
      .map((c) => ({ t: new Date(c._source.endedAt).getTime(), v: c.totalPence, title: c.title, url: c._source.url }))
      .filter((p) => !Number.isNaN(p.t));
    const lastSold = chartSales.length ? chartSales.slice().sort((a, b) => b.t - a.t)[0].v : null;

    // Every sale says whether the price used it and, if not, why — the headline
    // counting one sale while eleven sit underneath it with nothing said is
    // how a promo priced off one comp went unnoticed.
    const compId = (c) => (c._source && (c._source.itemId || c._source.url)) || `${c.title}|${c.itemPricePence}`;
    const usedIds = new Set(used.map(compId));
    const whyNot = new Map((rec.excluded || []).map((c) => [compId(c), c.exclusionReason]));
    const salesAll = comps
      .map((c) => ({
        used: usedIds.has(compId(c)),
        why: whyNot.get(compId(c)) || null,
        price: c.itemPricePence,
        t: c._source && c._source.endedAt ? new Date(c._source.endedAt).getTime() : 0,
        date: c._source && c._source.endedAt,
        title: c.title,
        url: c._source && c._source.url,
        loc: c.itemLocation,
        grade: CompFinderPricing.parseGrade(c.title)
      }))
      .sort((a, b) => b.t - a.t);
    const sales = (scope === "uk" ? salesAll.filter((s) => !s.loc) : salesAll).slice(0, 12);
    // Graded-sale visibility: how many graded comps exist across ALL locations
    // vs how many are actually shown in the current scope — so we can nudge the
    // user to Worldwide when graded slabs (often sold from the US) are hidden.
    const gradedTotal = salesAll.filter((s) => s.grade).length;
    const gradedShown = sales.filter((s) => s.grade).length;

    const confClass = `conf-badge conf-${(rec.confidence || "low").toLowerCase()}`;
    const activePrice = active && active.finalPence != null ? active.finalPence : null;
    // Live, buyable listings. The sold rows say what the card is worth; these
    // say where to get one — and unlike a sold comp (an ended listing nobody
    // can buy) they're the links an affiliate commission can actually come
    // from. Cheapest first: it's the order a buyer wants and the one that
    // converts. The data was already fetched and previously thrown away —
    // only `finalPence` was being rendered from it.
    const activeListings = (active && active.included ? active.included : [])
      .filter((c) => c._source && c._source.url)
      .slice()
      .sort((a, b) => a.totalPence - b.totalPence)
      .slice(0, 6);
    const searchCode = setCodeForSearch(card.series);
    const ebayQuery = `${card.name} ${card.number || ""} ${searchCode} ${language}`.replace(/\s+/g, " ").trim();
    const newestSale = salesAll.find((s) => s.date) || null;
    view = { card, rec, med, lo, hi, lastSold, chartSales, sales, confClass, fetchedAt: data.fetchedAt, cached: data.cached, newestSale, activePrice, active, activeLoading: activeState.loading, usedCount: used.length, graded: rec.graded || [], gradedTotal, gradedShown, activeListings, ebayQuery };
  }

  return (
    <>
      <div className="lang-row">
        <span className="lang-label">Game</span>
        <div className="pills" role="group" aria-label="Trading card game">
          {[
            { v: "pokemon", l: "Pokémon" },
            { v: "mtg", l: "Magic" },
            { v: "other", l: "Other TCG" }
          ].map((opt) => (
            <button
              key={opt.v}
              aria-pressed={game === opt.v}
              onClick={() => {
                if (game === opt.v) return;
                setGame(opt.v);
                setLanguage("");
                setSugs([]);
                setOpenSug(false);
              }}
            >
              {opt.l}
            </button>
          ))}
        </div>
        {game === "other" ? (
          <span className="lang-hint">No catalog — type the card and we price it straight from eBay sold comps.</span>
        ) : null}
      </div>

      {game === "pokemon" ? (
        <div className="lang-row">
          <span className="lang-label">Language</span>
          <div className="pills" role="group" aria-label="Card language">
            {[
              { v: "", l: "English" },
              { v: "Japanese", l: "Japanese" },
              { v: "Korean", l: "Korean" },
              { v: "Chinese", l: "Chinese" }
            ].map((opt) => (
              <button
                key={opt.l}
                aria-pressed={language === opt.v}
                onClick={() => {
                  setLanguage(opt.v);
                  if (data) runDeepDive(data.card, opt.v, "pokemon");
                }}
              >
                {opt.l}
              </button>
            ))}
          </div>
          {language ? (
            <span className="lang-hint">Set number ignored — {language} cards are numbered differently.</span>
          ) : null}
        </div>
      ) : null}

      {game === "pokemon" ? (
        <div className="lang-row">
          <span className="lang-label">Printing</span>
          <select
            value={variantChoice}
            aria-label="Which printing to price"
            onChange={(e) => {
              const v = e.target.value;
              setVariantChoice(v);
              if (data) runDeepDive(data.card, language, "pokemon", { variantChoice: v });
            }}
          >
            <option value="auto">Auto — read it off the name</option>
            <option value="base">Base card (no variant)</option>
            {VARIANTS.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
          </select>
          <span className="lang-hint">A base card excludes every variant&apos;s sales; a variant requires its own.</span>
        </div>
      ) : null}

      <div className="dd-search">
        <div className="dd-combo" ref={comboRef}>
          <div className="dd-inp">
            <span className="mag" aria-hidden="true">🔍</span>
            <input
              value={q}
              onChange={(e) => onInput(e.target.value)}
              onKeyDown={onKeyDown}
              onFocus={() => { if (q.trim().length >= 2) onInput(q); }}
              placeholder={game === "mtg" ? "Search a card — e.g. Ragavan" : game === "other" ? "Type a card — e.g. Blue-Eyes White Dragon LOB-001" : "Search a card — e.g. Charizard 4/102"}
              role="combobox"
              aria-expanded={openSug}
              aria-controls="dd-suggest"
              autoComplete="off"
              aria-label="Search a card"
            />
            {q && (
              <button
                type="button"
                className="dd-clear"
                aria-label="Clear search"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { setQ(""); setSugs([]); setOpenSug(false); }}
              >
                ✕
              </button>
            )}
          </div>
          <div className={`suggest${openSug ? " open" : ""}`} id="dd-suggest" role="listbox">
            {sugs.map((c, i) => (
              <div
                key={c.id || i}
                className="sugg"
                role="option"
                aria-selected={i === activeSug}
                onMouseDown={(e) => { e.preventDefault(); pickSug(c); }}
              >
                {c.image ? <img className="sw" src={c.image} alt="" loading="lazy" /> : <span className="sw" />}
                <span>
                  <div className="nm">{c.name}</div>
                  <div className="mt">{c.set}{c.rarity ? ` · ${c.rarity}` : ""}</div>
                </span>
                <span className="no">{c.number}</span>
              </div>
            ))}
          </div>
        </div>
        <button className="btn btn-primary" onClick={runFromText} disabled={loading}>Search</button>
        {game === "pokemon" ? (
          <button className="btn btn-ghost" onClick={() => setBrowsing((b) => !b)} aria-pressed={browsing}>📚 Browse sets</button>
        ) : null}
        <label className="suggest-toggle" title="Suggest matching cards as you type. Turn off to search any text freely.">
          <input
            type="checkbox"
            checked={suggestOn}
            onChange={(e) => {
              const on = e.target.checked;
              setSuggestOn(on);
              try { localStorage.setItem("cf-suggest", on ? "on" : "off"); } catch { /* ignore */ }
              if (!on) { setSugs([]); setOpenSug(false); }
            }}
          />
          <span>Suggest as I type</span>
        </label>
      </div>
      {!suggestOn ? (
        <p className="hint hint-small" style={{ marginTop: 6 }}>Suggestions off — type anything and press Search to price it from eBay sold comps.</p>
      ) : null}

      {browsing ? (
        <CatalogBrowser
          onClose={() => setBrowsing(false)}
          onPick={(card) => { setBrowsing(false); pickSug(card); }}
        />
      ) : null}

      {loading && <div className="panel"><span className="spinner" /> &nbsp;Pricing from recent sold listings…</div>}
      {error && !loading && <div className="panel compfinder-error">{error}</div>}

      {!data && !loading && !error && (
        <div className="panel">
          <div className="eyebrow">Quick Search</div>
          <p className="hint">Search a single card for a full deep dive — recommended price, an interactive price-trend chart, UK vs worldwide sold listings, and current asking prices. Start typing above and pick a card.</p>
        </div>
      )}

      {view && !loading && (
        <div className="rise-group">
          {mine.listings.length > 0 ? (
            <div className="mine-banner">
              <span className="mine-ic" aria-hidden="true">⚠</span>
              <div>
                <strong>You already have this listed on eBay</strong>
                <div className="mine-list">
                  {mine.listings.slice(0, 3).map((l, i) => (
                    <a key={i} href={l.url} target="_blank" rel="noopener noreferrer">
                      {l.price ? (l.price.currency === "GBP" ? `£${Number(l.price.value).toFixed(2)}` : `${l.price.value} ${l.price.currency}`) : ""} — {l.title}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          ) : mine.loading ? (
            <p className="mine-note"><span className="spinner" /> &nbsp;Checking your eBay listings…</p>
          ) : !mine.configured ? (
            <p className="mine-note">Add your eBay username in <a href="/settings">Settings</a> to flag cards you already have listed.</p>
          ) : mine.error ? (
            <p className="mine-note mine-note-err">eBay check unavailable — {mine.error}</p>
          ) : (
            <p className="mine-note mine-note-ok">✓ Not in your active eBay listings.</p>
          )}
          <div className="dd-hero">
            <div className="dd-card">
              {view.card.image || art ? <img src={view.card.image || art} alt={view.card.name} /> : <span className="ph" aria-hidden="true">🎴</span>}
            </div>
            <div className="dd-meta">
              <span className="dd-set">
                {view.card.set || "Set unknown"}
                {view.card.rarity ? <><span aria-hidden="true">·</span> <span className="rarity">{view.card.rarity}</span></> : null}
              </span>
              <h2 className="dd-title">{view.card.name}</h2>
              <div className="dd-nums">
                {language ? <span className="badge2 badge-lang">{language}</span> : null}
                {view.card.number && !language ? <span className="badge2"># {view.card.number}</span> : null}
                {view.card.number && language ? <span className="badge2 badge-muted">EN&nbsp;#{view.card.number}</span> : null}
                {view.card.series ? <span className="badge2">{view.card.series}</span> : null}
                {(view.card.variantKeys || []).map((k) => <span className="badge2" key={k}>{variantLabel(k)}</span>)}
              </div>
              <div className="dd-headline">
                <div className={`dd-price${isOverridden(view.rec) ? " dd-price-mine" : ""}`}>
                  <span className="cur">£</span>
                  {effectivePence(view.rec) != null ? (effectivePence(view.rec) / 100).toFixed(2) : "—"}
                </div>
                <span className={view.confClass}>{view.rec.confidence} confidence</span>
                <PriceOverride rec={view.rec} onSet={setOverride} showValue={false} />
              </div>
              {overrideNote(view.rec) ? <p className="dd-sub dd-sub-mine">{overrideNote(view.rec)}</p> : null}
              <PriceFeedback key={data.query} send={voteOnCard} />
              <p className="dd-sub">
                {view.usedCount > 0
                  ? `Recency-weighted from ${view.usedCount} UK sold comp(s) over the last 90 days${view.med != null ? ` · median ${pounds(view.med)}` : ""}.`
                  : "No UK sold comps in the last 90 days — try the worldwide view below, or the active-listings read."}
                {view.activePrice != null ? ` Currently listed around ${pounds(view.activePrice)} asking.` : ""}
              </p>
              <p className="dd-sub hint-small">
                {/* Sold data lags: SoldComps sees a sale some hours after it ends, and an
                    answer from the app's cache can be up to a day old. Saying when the
                    data is from is what makes "today's sale isn't here" explicable. */}
                Sold data as of {view.fetchedAt ? new Date(view.fetchedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "just now"}
                {view.cached ? " (cached)" : ""}
                {view.newestSale ? ` · newest sale ${fmtDate(view.newestSale.date)}` : ""}
                {" · "}
                <button
                  type="button"
                  style={{ background: "none", border: 0, padding: 0, color: "var(--accent)", cursor: "pointer", font: "inherit" }}
                  onClick={() => runDeepDive(data.card, language, game, { fresh: true })}
                  title="Ask SoldComps again instead of using the cached answer — costs one request"
                >
                  ↻ Refresh
                </button>
              </p>
              <div className="dd-actions">
                <button className="btn btn-ghost" onClick={() => setListing((v) => !v)} aria-pressed={listing}>🏷️ List on eBay</button>
                {(() => {
                  const code = setCodeForSearch(view.card.series);
                  const baseQ = `${view.card.name} ${view.card.number || ""} ${code}`.replace(/\s+/g, " ").trim();
                  const ebayQ = `${baseQ} ${language}`.replace(/\s+/g, " ").trim();
                  const cmUrl = cardmarketBestUrl({ cardmarketId: view.card.cardmarketId, query: baseQ, gameSlug: sourceGame });
                  return (
                    <>
                      <a className="btn btn-ghost" href={ebaySearchUrl(ebayQ, { customId: "quick-search-sold" })} target="_blank" rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")} title="Open this card's sold listings on eBay">🔍 eBay ↗</a>
                      {cmUrl ? <a className="btn btn-ghost" href={cmUrl} target="_blank" rel="noopener noreferrer" title="Search this card on Cardmarket">🔍 Cardmarket ↗</a> : null}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          {listing ? (
            <ListForm
              card={view.card}
              suggestedPence={effectivePence(view.rec)}
              language={language}
              imageUrl={view.card.image || art}
              onClose={() => setListing(false)}
            />
          ) : null}

          <div className="stat-row">
            <div className="stat"><div className="k">Median (90d)</div><div className="v">{pounds(view.med)}</div></div>
            <div className="stat"><div className="k">Range</div><div className="v">{view.lo != null ? (view.lo === view.hi ? pounds(view.lo) : `${pounds(view.lo)}–${pounds(view.hi)}`) : "—"}</div></div>
            <div className="stat"><div className="k">Last sold</div><div className="v">{pounds(view.lastSold)}</div></div>
            <div className="stat"><div className="k">Sold comps</div><div className="v">{view.usedCount}</div></div>
          </div>

          {(() => {
            const sold = view.usedCount;
            const active = view.active && view.active.included ? view.active.included.length : null;
            if (sold === 0 && !active) return null;
            let tone = "depth-mid";
            let label = "Steady demand";
            let ratio = null;
            if (active != null && sold + active > 0) {
              ratio = sold / (sold + active);
              if (ratio >= 0.6) { tone = "depth-hi"; label = "Sells briskly"; }
              else if (ratio < 0.35) { tone = "depth-lo"; label = "Slow mover — lots of supply"; }
            }
            return (
              <div className={`depth ${tone}`}>
                <span className="depth-dot" aria-hidden="true" />
                <span className="depth-label">{label}</span>
                <span className="depth-detail">
                  {sold} sold in 90d
                  {view.activeLoading
                    ? " · checking current supply…"
                    : active != null
                      ? ` vs ${active} listed now${ratio != null ? ` · ${Math.round(ratio * 100)}% sell-through` : ""}`
                      : ""}
                </span>
              </div>
            );
          })()}

          {view.graded.length > 0 ? (
            <Fold
              id="quick-graded"
              title="Graded values"
              count={view.graded.length}
              defaultOpen={false}
              summary={view.graded.slice(0, 3).map((g) => `${g.company} ${g.grade} ${pounds(g.medianPence)}`).join(" · ")}
              actions={<span className="badge2 badge-muted">raw {pounds(view.rec.finalPence)}</span>}
            >
              <p className="hint hint-small" style={{ marginTop: 0 }}>
                Priced from graded sold listings for this card — separate from the raw price above. Slab premiums vary; treat low-count tiers as a guide.
              </p>
              <div className="grade-grid">
                {view.graded.map((g) => (
                  <div className={`grade-cell grade-${g.company.toLowerCase()}`} key={g.key}>
                    <div className="grade-co">{g.company}</div>
                    <div className="grade-num">{g.grade}</div>
                    <div className="grade-price">{pounds(g.medianPence)}</div>
                    <div className="grade-meta">
                      {g.count} sale{g.count === 1 ? "" : "s"}
                      {g.loPence !== g.hiPence ? ` · ${pounds(g.loPence)}–${pounds(g.hiPence)}` : ""}
                    </div>
                  </div>
                ))}
              </div>
            </Fold>
          ) : null}

          <Fold id="quick-trend" title="Price trend">
            <TrendChart sales={view.chartSales} medianPence={view.med} />
          </Fold>

          <Fold
            id="quick-sales"
            title="Recent sales"
            count={view.sales.length}
            summary={view.sales.length ? `Latest ${pounds(view.sales[0].price)} · ${fmtDate(view.sales[0].date)}` : null}
            actions={
              <div className="scope" role="group" aria-label="Location">
                <button aria-pressed={scope === "uk"} onClick={() => setScope("uk")}>🇬🇧 UK</button>
                <button aria-pressed={scope === "ww"} onClick={() => setScope("ww")}>🌍 Worldwide</button>
              </div>
            }
          >
            {view.gradedTotal > 0 ? (
              <p className="hint hint-small" style={{ marginTop: 0 }}>
                {view.gradedTotal} graded sale{view.gradedTotal === 1 ? "" : "s"} in this data — flagged with a slab chip (e.g. <span className="sale-grade grade-psa">PSA 10</span>).
                {scope === "uk" && view.gradedShown < view.gradedTotal
                  ? ` ${view.gradedTotal - view.gradedShown} ${view.gradedShown === 0 ? "are" : "more are"} international — switch to 🌍 Worldwide to see ${view.gradedShown === 0 ? "them" : "all"}.`
                  : ""}
              </p>
            ) : null}
            {view.sales.length === 0 ? (
              <p className="dd-empty">No {scope === "uk" ? "UK" : ""} sold listings in this window.</p>
            ) : (
              <div className="sales">
                {view.sales.map((s, i) => (
                  <div className="sale" key={i}>
                    <span className="sp">{pounds(s.price)}</span>
                    <span className="sd">{fmtDate(s.date)}</span>
                    <span className="st">
                      {s.grade ? <span className={`sale-grade grade-${s.grade.company.toLowerCase()}`} title={`Graded ${s.grade.company} ${s.grade.grade}`}>{s.grade.company} {s.grade.grade}</span> : null}
                      {s.url ? <a href={epnLink(s.url, { customId: "sold-comp" })} target="_blank" rel={relFor(s.url, "noopener noreferrer")}>{s.title}</a> : s.title}
                    </span>
                    <span className="loc">
                      {s.loc ? s.loc : "🇬🇧 UK"}
                      {" "}
                      {s.used
                        ? <span className="badge2" title="Counted in the price above">used</span>
                        : <span className="badge2 badge-muted" title={s.why ? `Not counted: ${REASON_TEXT[s.why] || s.why}` : "Not counted"}>{s.why ? REASON_TEXT[s.why] || s.why : "not used"}</span>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Fold>

          <Fold
            id="quick-active"
            title={view.activeListings.length > 0 ? "Buy one now" : "Active listings"}
            count={view.active && view.active.included ? view.active.included.length : null}
            summary={view.active && view.active.finalPence != null ? `Median ${pounds(view.active.finalPence)} asking` : null}
            actions={<span className="badge2">live listings</span>}
          >
            {view.activeLoading ? (
              <p className="hint" style={{ marginTop: 0 }}><span className="spinner" /> &nbsp;Checking current asking prices…</p>
            ) : view.active && view.active.included && view.active.included.length > 0 ? (
              <>
                <p className="hint" style={{ marginTop: 0 }}>
                  Currently listed at a median <b>{pounds(view.active.finalPence)}</b> asking ({view.active.included.length} listing(s))
                  {view.rec.finalPence != null && view.active.finalPence != null
                    ? view.active.finalPence > view.rec.finalPence * 1.1
                      ? " — sellers asking above recent sold, a sign demand may be firming."
                      : view.active.finalPence < view.rec.finalPence * 0.95
                        ? " — asking at or below recent sold, market may be softening."
                        : " — roughly in line with recent sold."
                    : "."}
                </p>
                {view.activeListings.length > 0 ? (
                  <div className="sales buy-list">
                    {view.activeListings.map((c, i) => {
                      const url = c._source.url;
                      const under = view.rec.finalPence != null && c.totalPence < view.rec.finalPence * 0.9;
                      return (
                        <div className={`sale buy-row${i === 0 ? " buy-best" : ""}`} key={c._source.itemId || i}>
                          <span className="sp">
                            {pounds(c.totalPence)}
                            {under ? <span className="buy-deal" title="Listed under the recent sold price">under</span> : null}
                          </span>
                          <span className="sd">{c.condition && c.condition !== "Unknown" ? c.condition : "—"}</span>
                          <span className="st">
                            <a href={epnLink(url, { customId: "buy-active" })} target="_blank" rel={relFor(url, "noopener noreferrer")}>{c.title}</a>
                          </span>
                          <span className="loc">{c.itemLocation ? c.itemLocation : "🇬🇧 UK"}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                <div className="buy-foot">
                  <a
                    className="btn btn-ghost"
                    href={ebaySearchUrl(view.ebayQuery, { sold: false, customId: "buy-see-all" })}
                    target="_blank"
                    rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}
                  >
                    See all on eBay ↗
                  </a>
                  <span className="buy-disc">
                    We may earn a commission on eBay purchases made through these links. It never affects the prices shown.
                  </span>
                </div>
              </>
            ) : (
              <p className="dd-empty">No active listings found for this card.</p>
            )}
          </Fold>
        </div>
      )}
    </>
  );
}
