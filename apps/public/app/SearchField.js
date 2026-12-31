"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CardArt } from "./ui";
import { CONDITION_CHOICES } from "@/lib/condition-ask";
import { cardHref } from "@/lib/windows";
import { queryForCard } from "@/lib/card-query";
import { carryGrade } from "@/lib/grade-ask";
import { remember } from "@/lib/card-handoff";
import { readRecent, clearRecent } from "@/lib/recent-searches";

// Examples to tap. No prices on them: these once carried hand-typed figures,
// and "Umbreon VMAX £412" was still up when the card was selling for £1,400.
const SEEDS = [
  { name: "Umbreon VMAX", q: "Umbreon VMAX 215 Evolving Skies" },
  { name: "Charizard ex", q: "Charizard ex 223 Obsidian Flames" },
  { name: "Magikarp", q: "Magikarp 203 Paldea Evolved" }
];

/**
 * One field, and the whole of screen one's job: get a name and a number out of
 * someone who has just found a card.
 *
 * The dropdown is the catalogue, not a guess — /api/suggest ranks with the
 * same scorer the resolver uses, so what Enter does and what the list shows
 * can't diverge. Picking a suggestion navigates to that exact card; typing
 * free text hands the string to the resolver and lets it ask.
 */
export default function SearchField({ home = false }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [condition, setCondition] = useState("");
  const [sugs, setSugs] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState([]);
  const box = useRef(null);
  const timer = useRef(null);

  // Read after mount, never during render: the list lives on the device, the
  // first paint is server HTML, and reading it any earlier is a hydration
  // mismatch waiting to happen.
  useEffect(() => { setRecent(readRecent()); }, []);

  useEffect(() => {
    function onDocClick(e) {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  function go(text) {
    const trimmed = (text || "").trim();
    if (!trimmed) return;
    router.push(cardHref(trimmed, null, "", condition || null));
  }

  /**
   * A card the visitor actually picked. We already hold everything the next
   * screen needs, so hand it over rather than making it ask /api/resolve for
   * the card it was just given — half a second on the critical path.
   * queryForCard rather than joining the fields here: that string is what the
   * cache key hashes, and it wants one definition.
   *
   * carryGrade, because picking from the dropdown must not change the
   * question. Someone who typed "PSA 10 umbreon" and tapped the suggestion has
   * still asked about the slab; navigating with the bare canonical string
   * silently priced the raw card instead — in the largest type on the page.
   */
  function goToCard(card) {
    remember(card);
    go(carryGrade(q, queryForCard(card)));
  }

  /**
   * A card off the recents list. It carries enough of itself to be handed
   * over, so coming back to a card you looked at a minute ago skips the
   * resolve exactly the way picking it from the dropdown does.
   */
  function goToRecent(row) {
    if (row.id || row.number) remember(row);
    go(row.q);
  }

  function onType(value) {
    setQ(value);
    setActive(-1);
    clearTimeout(timer.current);
    if (value.trim().length < 2) { setSugs([]); return; }
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(value.trim())}`).then((r) => r.json());
        const cards = (res && res.cards) || [];
        setSugs(cards);
        setOpen(cards.length > 0);
      } catch { /* the dropdown is best-effort */ }
    }, 180);
  }

  function onKeyDown(e) {
    if (!open || !sugs.length) {
      if (e.key === "Enter") go(q);
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % sugs.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i - 1 + sugs.length) % sugs.length); }
    else if (e.key === "Escape") { setOpen(false); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const pick = active >= 0 ? sugs[active] : null;
      if (pick) goToCard(pick); else go(q);
    }
  }

  return (
    <>
      <div className="searchwrap" ref={box}>
        <div className="searchfield">
          <input
            value={q}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => { setRecent(readRecent()); setOpen(true); }}
            placeholder="Which card?"
            aria-label="Search for a card by name and number"
            autoComplete="off"
            enterKeyHint="search"
          />
          <button type="button" className="go" onClick={() => go(q)}>{home ? <>What&rsquo;s it worth?</> : "Search"}</button>
        </div>
        {/* An empty box offers the cards you looked at last. */}
        {open && q.trim().length < 2 && recent.length > 0 && (
          <div className="sugs">
            <p className="sugs-h">You looked at <button type="button" className="link" onClick={() => setRecent(clearRecent())}>Clear</button></p>
            {recent.map((r) => (
              <button key={r.q} type="button" onClick={() => goToRecent(r)}>
                <CardArt src={r.image} alt="" className="mini" />
                <span className="nm">{r.name}</span>
                <span className="mt">{[r.number, r.set].filter(Boolean).join(" · ")}</span>
              </button>
            ))}
          </div>
        )}
        {open && sugs.length > 0 && (
          <div className="sugs" role="listbox">
            {sugs.map((c, i) => (
              <button
                key={c.id}
                type="button"
                data-active={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => goToCard(c)}
              >
                <CardArt src={c.image} alt="" className="mini" />
                <span className="nm">{c.name}</span>
                <span className="mt">{[c.number, c.set].filter(Boolean).join(" · ")}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {home && (
        <label className="pick"><span>Condition</span>
          <select value={condition} onChange={(e) => setCondition(e.target.value)}>
            <option value="">Any</option>
            {CONDITION_CHOICES.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
      )}
      {home && (
        <p className="tries">
          Real eBay UK sold prices, junk left out. Try{" "}
          {SEEDS.map((c, i) => <span key={c.q}>{i > 0 && (i === SEEDS.length - 1 ? " or " : ", ")}<button type="button" className="link" onClick={() => go(c.q)}>{c.name}</button></span>)}.
        </p>
      )}
    </>
  );
}
