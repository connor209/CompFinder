"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "./ui";
import SearchField from "./SearchField";
import SetsMenu from "./SetsMenu";

const TABS = [
  ["/", "Search", "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm4.5 10.5L20 20", (p) => p === "/" || p.startsWith("/card")],
  ["/market", "Market", "M4 17l5-6 4 3 7-9M15 5h5v5", (p) => /^\/(market|artist|sealed|japanese|pokemon|item|grading)/.test(p)],
  ["/sets", "Sets", "M5 4h9v13H5zM9 7h10v13H9", (p) => p.startsWith("/set")],
  ["/wishlist", "Wishlist", "M12 20C5 15 3 11.5 3 8.5a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-2 6.5-9 11.5z", (p) => p.startsWith("/wishlist")],
  ["/collection", "Collection", "M4 8h16v11H4zM9 8V5h6v3", (p) => p.startsWith("/collection")]
];

/**
 * The name, the search box and the tabs, on every page.
 *
 * The box is the front door on "/", so it is bigger there. Elsewhere on a phone
 * it sits beside the name, so pricing a pile doesn't go through home each time.
 * /links has a big one of its own.
 * `key` empties the box when you move, or it would keep the last card's name.
 */
export default function SiteNav() {
  // Vercel calls the home page "/index" when it refreshes its saved copy, which
  // sent everyone the small search box and then swapped it.
  const now = usePathname() || "/", path = now === "/index" ? "/" : now;
  const home = path === "/";
  return (
    <div className="topbar" data-home={home || undefined}><div className="topbar-in">
      {/* The splash travels the name to this one. */}
      <Wordmark id="lc-header-mark" />
      {path !== "/links" && <div className="topsearch"><SearchField key={path} home={home} /></div>}
      <nav className="sitenav" aria-label="Main">
        <div className="sitenav-in">
          {TABS.map(([href, label, d, on]) => {
            const inside = <><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{label}</>;
            return href === "/sets" ? <SetsMenu key={href} current={on(path)}>{inside}</SetsMenu>
              : <Link key={href} href={href} aria-current={on(path) ? "page" : undefined}>{inside}</Link>;
          })}
        </div>
      </nav>
    </div></div>
  );
}
